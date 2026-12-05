"use client";

import type { PublicTicket } from "../../domain/mission";
import { Card, CardHeader } from "../../components/ui/Card";
import { StatePanel } from "../../components/ui/StatePanel";
import { LinkButton } from "../../components/ui/Button";
import { Badge } from "../../components/ui/Badge";
import { modeLabel } from "../../components/ui/format";
import { useSavedGame } from "./useSavedGame";

// Reports index. One entry per delivered job, read from the versioned local save. XP is
// awarded once on delivery, so a completed job owns a report; with no deliveries the
// empty state guides the player back to the job board. A corrupt or unsupported save is
// treated as "no reports" here — the per-job report route handles recovery with the
// explicit message and fresh-start action.
export function ReportsIndex({ tickets }: { tickets: PublicTicket[] }) {
  const outcome = useSavedGame();
  const session = outcome.ok ? outcome.save.activeSession : null;
  const completed = session?.result && outcome.ok && outcome.save.completedIds.includes(session.jobInstanceId)
    ? tickets.filter(({ id }) => id === session.templateId) : [];

  if (completed.length === 0) {
    return (
      <StatePanel
        variant="empty"
        title="No reports yet"
        description="Accept a job and deliver a passing result to generate its service report."
        action={<LinkButton href="/">Go to job board</LinkButton>}
      />
    );
  }

  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {completed.map((ticket) => (
        <Card key={ticket.id} as="li" className="flex flex-col gap-3">
          <CardHeader
            title={ticket.customerFacts.title}
            badge={<Badge tone="accent">{modeLabel(ticket.mode)}</Badge>}
          />
          <LinkButton href={`/report/${ticket.id}`} variant="secondary" className="mt-auto">
            View report
          </LinkButton>
        </Card>
      ))}
    </ul>
  );
}
