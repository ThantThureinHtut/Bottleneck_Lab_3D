"use client";

import { useEffect, useRef, useState } from "react";
import { Button, IconButton } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import type { WorkspaceView } from "../../store/selectors";
import type { GameController } from "./useGameController";

type Reply = { revision: number; source: "local" | "gemini"; reason?: string; text: string; suggestions: string[] };

// Turn the server's fallback reason code into one plain sentence. The reply itself is
// always a usable offline answer, so each note just explains why live AI was not used.
function fallbackNote(reason: string): string {
  switch (reason) {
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
    <details className="disclosure grow" aria-label="Customer and coach">
      <summary><Icon name="chat" size={18} />Customer and coach <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
      <div className="grid gap-3 px-3 pb-3">
        <div className="inline-actions">
          <Button variant="secondary" disabled={busy} onClick={() => { void ask("mission"); }}>
            <Icon name="report" size={16} />Read customer brief
          </Button>
          {workspace.result ? (
            <Button variant="secondary" disabled={busy} onClick={() => { void ask("feedback"); }}>
              <Icon name="info" size={16} />Explain Check result
            </Button>
          ) : null}
        </div>
        <form onSubmit={(event) => { event.preventDefault(); void ask("customer"); }} className="flex items-center gap-2">
          <label className="min-w-0 grow">
            <span className="sr-only">Question for the customer</span>
            <input type="text" className="ui-input" value={question} maxLength={400} placeholder="Ask the customer…"
              onChange={(event) => setQuestion(event.target.value)} />
          </label>
          <IconButton type="submit" icon="arrow" label="Ask customer" disabled={busy || !question.trim()} />
        </form>
        <div role="status" className="text-sm text-slate-300">
          {busy ? "Waiting for reply…" : null}
          {failed === revision ? "Reply unavailable. You can keep playing." : null}
          {reply?.revision === revision ? (
            <div className="rounded-lg bg-slate-950 p-3">
              <p className="text-xs font-semibold text-slate-300">{reply.source === "local" ? "Offline · scripted reply" : "Gemini · optional guidance"}</p>
              <p className="mt-1">{reply.text}</p>
              {reply.source === "local" && reply.reason && reply.reason !== "offline" ? <p className="text-xs text-slate-400">{fallbackNote(reply.reason)}</p> : null}
              {reply.suggestions.length > 0 ? <ul className="list-disc pl-5">
                {reply.suggestions.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
              </ul> : null}
            </div>
          ) : null}
        </div>
        <details className="disclosure">
          <summary>Live AI settings <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <label className="grid gap-2 px-3 pb-3 text-sm">Local AI access token
            <input type="password" autoComplete="off" value={accessToken} maxLength={256} className="ui-input"
              onChange={(event) => setAccessToken(event.target.value)} />
          </label>
        </details>
      </div>
    </details>
  );
}
