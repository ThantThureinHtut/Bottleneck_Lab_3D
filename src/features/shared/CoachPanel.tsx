"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/Button";
import type { WorkspaceView } from "../../store/selectors";
import type { GameController } from "./useGameController";

type Reply = { revision: number; source: "local" | "gemini"; reason?: string; text: string; suggestions: string[] };

// Turn the server's fallback reason code into one plain sentence. The reply itself is
// always a usable offline answer, so each note just explains why live AI was not used.
function fallbackNote(reason: string): string {
  switch (reason) {
    case "offline": return "Live AI is turned off. This is the built-in offline reply.";
    case "quota": return "Live AI hit its usage limit. Showing the built-in offline reply.";
    case "timeout": return "Live AI took too long to answer. Showing the built-in offline reply.";
    case "missing-key":
    case "model-unavailable":
    case "provider-error": return "Live AI is not available right now. Showing the built-in offline reply.";
    case "unverified-mission": return "This job uses its scripted brief.";
    default: return "Showing the built-in offline reply.";
  }
}

export function CoachPanel({ workspace, templateId, getWorkspace, getSubmission }: {
  workspace: WorkspaceView; templateId: string;
  getWorkspace: GameController["getWorkspace"]; getSubmission: GameController["getSubmission"];
}) {
  const { jobInstanceId, revision } = workspace;
  const [question, setQuestion] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [reply, setReply] = useState<Reply | null>(null);
  const [failed, setFailed] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const inFlight = useRef<{ revision: number; abort: AbortController } | null>(null);

  useEffect(() => () => {
    if (inFlight.current?.revision === revision) {
      inFlight.current.abort.abort();
      inFlight.current = null;
    }
  }, [revision]);

  async function ask(purpose: "mission" | "customer" | "feedback") {
    if (inFlight.current || (purpose === "customer" && !question.trim())) return;
    const submission = purpose === "feedback" ? getSubmission() : null;
    if (purpose === "feedback" && !submission) return;
    const requestId = `coach-${crypto.randomUUID()}`;
    const call = { revision, abort: new AbortController() };
    inFlight.current = call;
    setPending(revision);
    setFailed(null);
    try {
      const response = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(accessToken.trim() ? { Authorization: `Bearer ${accessToken.trim()}` } : {}) },
        signal: call.abort.signal,
        body: JSON.stringify({ purpose, templateId, jobInstanceId, revision, requestId,
          ...(purpose === "customer" ? { question: question.trim() } : purpose === "feedback" ? { submission } : {}),
        }),
      });
      if (!response.ok) throw new Error("Coach unavailable");
      const data: Record<string, unknown> = await response.json();
      const current = getWorkspace();
      if (call.abort.signal.aborted || current?.jobInstanceId !== jobInstanceId || current.revision !== revision
        || data.requestId !== requestId || data.jobInstanceId !== jobInstanceId || data.revision !== revision || data.purpose !== purpose) return;
      const text = purpose === "customer" ? data.reply : purpose === "mission" ? data.customerText : data.summary;
      if ((data.source !== "local" && data.source !== "gemini") || typeof text !== "string") throw new Error("Invalid coach reply");
      const suggestions = purpose === "feedback" && Array.isArray(data.suggestions)
        ? data.suggestions.filter((item: unknown): item is string => typeof item === "string").slice(0, 3) : [];
      setReply({ source: data.source, reason: typeof data.reason === "string" ? data.reason : undefined, text, suggestions, revision });
    } catch {
      if (!call.abort.signal.aborted && getWorkspace()?.revision === revision) setFailed(revision);
    } finally {
      if (inFlight.current === call) {
        inFlight.current = null;
        setPending(null);
      }
    }
  }

  const busy = pending === revision;
  return (
    <section aria-label="Customer and coach" className="mb-3 rounded-md border border-slate-700 p-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Talk to the customer (optional)</h3>
      <p className="mt-1 mb-3 text-xs text-slate-400">
        These helpers are optional. The game plays fully offline; replies are scripted unless live AI is on.
      </p>

      <div className="flex flex-col gap-1">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => { void ask("mission"); }}>Hear customer brief</Button>
        <p className="mb-2 text-xs text-slate-500">Reads the customer&rsquo;s job request in their own words.</p>
      </div>

      <form onSubmit={(event) => { event.preventDefault(); void ask("customer"); }} className="flex flex-wrap items-end gap-2">
        <label className="flex grow flex-col gap-1 text-sm">Question for the customer
          <input className="rounded border border-slate-600 bg-slate-950 px-2 py-1" value={question} maxLength={400}
            placeholder="e.g. What is your budget?"
            onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <Button type="submit" variant="secondary" disabled={busy || !question.trim()}>Ask customer</Button>
      </form>
      <p className="mt-1 text-xs text-slate-500">Asks the customer for a detail. It never gives away the answer.</p>

      {workspace.result ? (
        <div className="mt-2 flex flex-col gap-1">
          <Button type="button" variant="secondary" disabled={busy}
            onClick={() => { void ask("feedback"); }}>Explain Check result</Button>
          <p className="text-xs text-slate-500">Explains your last Check Result in plain words. It does not change your score.</p>
        </div>
      ) : null}

      <details className="mt-3 text-sm">
        <summary>Local Gemini access</summary>
        <p className="mt-1 text-xs text-slate-400">
          Live AI is off by default. A tester can paste the local access token to try Gemini replies.
        </p>
        <label className="mt-2 flex flex-col gap-1">Local AI access token
          <input type="password" autoComplete="off" value={accessToken} maxLength={256}
            className="rounded border border-slate-600 bg-slate-950 px-2 py-1"
            onChange={(event) => setAccessToken(event.target.value)} />
        </label>
      </details>

      <div role="status" className="mt-2 text-sm text-slate-300">
        {busy ? "Waiting for reply…" : null}
        {failed === revision ? "Could not reach the customer right now. You can keep playing; the game works offline." : null}
        {reply?.revision === revision ? (
          <>
            <p className="font-medium">{reply.source === "local" ? "Offline · scripted reply" : "Gemini · optional guidance"}</p>
            {reply.source === "local" && reply.reason ? <p className="text-xs text-slate-400">{fallbackNote(reply.reason)}</p> : null}
            <p>{reply.text}</p>
            {reply.suggestions.length > 0 ? <ul className="list-disc pl-5">
              {reply.suggestions.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
            </ul> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
