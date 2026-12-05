import { createHash, timingSafeEqual } from "node:crypto";
import { createCoachAuthority, type Bundle } from "./authority";
import {
  coachRequest, generationTimeoutMs, maxBodyBytes, maxOutputBytes, output,
  type FallbackReason, type Generate, type Purpose,
} from "./contracts";
import { instructions, promptData, scriptedReply } from "./copy";

type Env = Partial<Record<"AI_ENABLED" | "GEMINI_MODEL" | "GEMINI_API_KEY" | "DEMO_AI_TOKEN" | "NODE_ENV" | "VERCEL", string>>;
const attemptsPerPurpose = { mission: 1, customer: 3, feedback: 1 };
const localJobLimit = 32;
const bodyTimeoutMs = 2_000;

function json(value: object, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function untilAborted<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    void operation.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

async function readBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; error: string; status: number }> {
  const tooLarge = { ok: false, error: "body-too-large", status: 413 } as const;
  const invalid = { ok: false, error: "invalid-json", status: 400 } as const;
  if (Number(request.headers.get("content-length")) > maxBodyBytes) return tooLarge;
  if (!request.body) return invalid;
  const reader = request.body.getReader();
  const deadline = AbortSignal.timeout(bodyTimeoutMs);
  const signal = AbortSignal.any([request.signal, deadline]);
  const bytes = new Uint8Array(maxBodyBytes);
  let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await untilAborted(reader.read(), signal);
      if (done) break;
      if (size + value.byteLength > maxBodyBytes) return tooLarge;
      bytes.set(value, size);
      size += value.byteLength;
    }
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))) as unknown };
  } catch {
    return signal.aborted ? { ok: false, error: "body-interrupted", status: 408 } : invalid;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

const digest = (value: string) => createHash("sha256").update(value).digest();

function acceptsToken(request: Request, expected: string) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ") || header.length > 263) return false;
  return timingSafeEqual(digest(header.slice(7)), digest(expected));
}

function localLiveToken(env: Env, url: URL) {
  if (env.NODE_ENV !== "development" || env.VERCEL || env.AI_ENABLED !== "true"
    || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return null;
  const token = env.DEMO_AI_TOKEN;
  return token && token !== env.GEMINI_API_KEY?.trim() && /^[A-Za-z0-9_-]{32,256}$/.test(token) ? token : null;
}

// Optional live calls exist only in a token-protected local dev process.
// This bookkeeping is deliberately local and plays no role in production access control.
function localAllowance() {
  const jobs = new Map<string, { busy: boolean; counts: Record<Purpose, number> }>();
  return (jobId: string, purpose: Purpose) => {
    const job = jobs.get(jobId) ?? { busy: false, counts: { mission: 0, customer: 0, feedback: 0 } };
    if (job.busy) return { ok: false, reason: "busy" } as const;
    if (job.counts[purpose] >= attemptsPerPurpose[purpose] || (!jobs.has(jobId) && jobs.size >= localJobLimit)) {
      return { ok: false, reason: "job-budget" } as const;
    }
    job.busy = true;
    job.counts[purpose]++;
    jobs.set(jobId, job);
    return { ok: true, release: () => { job.busy = false; } } as const;
  };
}

function providerReason(error: unknown): FallbackReason {
  if (typeof error === "object" && error !== null && "status" in error) {
    if (error.status === 429) return "quota";
    if (error.status === 404) return "model-unavailable";
    if (error.status === 408 || error.status === 504) return "timeout";
  }
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return "timeout";
  return "provider-error";
}

function parseOutput(purpose: Purpose, text: string | undefined) {
  if (!text || Buffer.byteLength(text, "utf8") > maxOutputBytes) return null;
  try {
    const parsed = output[purpose].safeParse(JSON.parse(text) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function createCoachHandler({ bundle, generate, env, timeoutMs = generationTimeoutMs }: {
  bundle: Bundle; generate: Generate; env: Env; timeoutMs?: number;
}) {
  const authority = createCoachAuthority(bundle);
  const reserve = localAllowance();

  return async function post(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    // Next can normalize the route URL to localhost even when the browser used 127.0.0.1.
    const host = request.headers.get("host") ?? url.host;
    const requestOrigin = URL.parse(`${url.protocol}//${host}`)?.origin;
    if (origin !== null && origin !== requestOrigin) return json({ error: "cross-origin" }, 403);
    const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    if (contentType !== "application/json") return json({ error: "unsupported-media-type" }, 415);
    const token = localLiveToken(env, url);
    if (token !== null && !acceptsToken(request, token)) return json({ error: "unauthorized" }, 401);

    const body = await readBody(request);
    if (!body.ok) return json({ error: body.error }, body.status);
    const parsed = coachRequest.safeParse(body.value);
    if (!parsed.success) return json({ error: "invalid-request" }, 400);
    const input = parsed.data;
    const { templateId, jobInstanceId, revision, requestId, purpose } = input;
    const ticket = authority.ticket(templateId);
    if (!ticket) return json({ error: "unknown-ticket" }, 404);

    const result = input.purpose === "feedback" ? authority.submittedResult(input) : null;
    if (input.purpose === "feedback" && !result) return json({ error: "invalid-submission" }, 422);
    const identity = { templateId, jobInstanceId, revision, requestId, purpose };
    const fallback = (reason: FallbackReason) => json({
      ...identity, source: "local", reason, ...scriptedReply(input, ticket, result),
    });

    if (purpose === "mission" && !authority.hasWitness(templateId)) return fallback("unverified-mission");
    if (token === null) return fallback("offline");
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!apiKey) return fallback("missing-key");
    const model = env.GEMINI_MODEL?.trim() || "gemini-3.6-flash";
    if (!/^gemini-[a-z0-9.-]{1,100}$/.test(model)) return fallback("model-unavailable");
    if (request.signal.aborted) return fallback("cancelled");

    const allowance = reserve(jobInstanceId, purpose);
    if (!allowance.ok) return fallback(allowance.reason);
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = AbortSignal.any([request.signal, deadline]);
    try {
      const generation = Promise.resolve().then(() => {
        signal.throwIfAborted();
        return generate({
          apiKey, model, purpose, signal, systemInstruction: instructions[purpose], contents: promptData(input, ticket, result),
        });
      });
      // A timed-out response does not unlock the job while the local transport is still pending.
      void generation.then(allowance.release, allowance.release);
      const text = await untilAborted(generation, signal);
      const value = parseOutput(purpose, text);
      return value ? json({ ...identity, source: "gemini", ...value }) : fallback("invalid-output");
    } catch (error) {
      return fallback(request.signal.aborted ? "cancelled" : deadline.aborted ? "timeout" : providerReason(error));
    }
  };
}
