"use client";

import { StatePanel } from "../../components/ui/StatePanel";
import { LinkButton } from "../../components/ui/Button";
import { HandoverReport } from "./HandoverReport";
import { useSavedGame } from "./useSavedGame";

// Client report reader for one job. The handover report is produced by the engine at
// delivery and carried in the versioned local save; this view reads that save (with
// graceful recovery) and renders the stored result. It never recomputes a score or a
// quote and never awards XP — delivery already did both, once, in the reducer.
//
// Staleness guard: a result is shown only when it belongs to this job, its revision
// matches the saved session's current revision, and the job is recorded as completed.
// A result that no longer matches the build is treated as absent, so the report can
// never present a verdict for an edited-but-undelivered state.

export function ReportView({
  jobId,
  mode,
}: {
  jobId: string;
  mode: "build" | "repair" | "upgrade";
}) {
  const outcome = useSavedGame();

  // A corrupt or unsupported save is recoverable: report it and offer a fresh start
  // rather than crashing the report route. An empty or unavailable store simply means
  // nothing has been delivered yet in this browser.
  if (!outcome.ok) {
    if (outcome.reason === "invalid-save" || outcome.reason === "unsupported-version") {
      const description =
        outcome.reason === "unsupported-version"
          ? "The saved progress is from a different version and cannot be read. Start a fresh session from the job board."
          : "The saved progress could not be read. Start a fresh session from the job board.";
      return (
        <StatePanel
          variant="error"
          title="Saved progress unavailable"
          description={description}
          action={<LinkButton href="/">Go to job board</LinkButton>}
        />
      );
    }
    return <NoReport />;
  }

  const { save } = outcome;
  const session = save.activeSession;
  const delivered =
    session !== null &&
    session.templateId === jobId &&
    save.completedIds.includes(session.jobInstanceId) &&
    session.result !== null &&
    // Staleness guard: the stored result must still describe the delivered revision.
    session.result.revision === session.revision;

  if (!delivered || session === null || session.result === null) {
    return <NoReport />;
  }

  return (
    <HandoverReport
      result={session.result}
      mode={mode}
      baseline={session.upgradeBaseline}
      xpAfter={save.xp}
    />
  );
}

function NoReport() {
  return (
    <StatePanel
      variant="empty"
      title="No handover report yet"
      description="Accept this job and deliver a passing result to generate its service report."
      action={<LinkButton href="/">Go to job board</LinkButton>}
    />
  );
}
