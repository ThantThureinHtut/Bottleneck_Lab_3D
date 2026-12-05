import { z } from "zod";
import { jobId, missionId, requestId, uint } from "../../domain/catalog";
import { workspaceEdits } from "../../domain/session";

export const maxBodyBytes = 8 * 1024;
export const maxOutputTokens = 300;
export const maxOutputBytes = 4 * 1024;
export const generationTimeoutMs = 8_000;

const shortId = (value: string) => value.length <= 96;
const id = {
  jobInstanceId: jobId.refine(shortId), templateId: missionId.refine(shortId), revision: uint, requestId: requestId.refine(shortId),
};
const question = z.string().trim().min(1).max(400);
const exchange = z.strictObject({ question, reply: z.string().trim().min(1).max(400) });

export const coachRequest = z.discriminatedUnion("purpose", [
  z.strictObject({ ...id, purpose: z.literal("mission") }),
  z.strictObject({ ...id, purpose: z.literal("customer"), question, recent: z.array(exchange).max(2).default([]) }),
  z.strictObject({
    ...id, purpose: z.literal("feedback"),
    submission: z.strictObject({
      seed: uint,
      edits: z.array(z.discriminatedUnion("type", workspaceEdits)).max(64),
    }),
  }),
]);

function plainText(max: number) {
  return z.string().trim().min(1).max(max).refine((text) =>
    !/[<>]/u.test(text) && [...text].every((char) => char.charCodeAt(0) >= 32 || char === "\n" || char === "\t"),
  "Expected plain text");
}

export const output = {
  mission: z.strictObject({ title: plainText(80), customerText: plainText(400) }),
  customer: z.strictObject({ reply: plainText(400) }),
  feedback: z.strictObject({ summary: plainText(320), suggestions: z.array(plainText(120)).max(3) }),
};

const textField = { type: "string" } as const;
const jsonSchemas = {
  mission: { title: textField, customerText: textField },
  customer: { reply: textField },
  feedback: { summary: textField, suggestions: { type: "array", items: textField, maxItems: 3 } },
};

export type CoachRequest = z.infer<typeof coachRequest>;
export type Purpose = CoachRequest["purpose"];
export type FallbackReason = "offline" | "missing-key" | "quota" | "timeout" | "cancelled" | "invalid-output"
  | "model-unavailable" | "provider-error" | "busy" | "job-budget" | "unverified-mission";

export function responseSchema(purpose: Purpose) {
  const properties = jsonSchemas[purpose];
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

export type Generate = (options: {
  apiKey: string;
  model: string;
  purpose: Purpose;
  systemInstruction: string;
  contents: string;
  signal: AbortSignal;
}) => Promise<string | undefined>;
