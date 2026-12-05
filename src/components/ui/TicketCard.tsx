import type { PublicTicket } from "../../domain/mission";
import { Card, CardHeader } from "./Card";
import { Badge, type BadgeTone } from "./Badge";
import { LinkButton } from "./Button";
import { formatSen, formatRatio, modeLabel } from "./format";

// Job type colours/tone derive only from the mode (a contract field), not a
// fabricated difficulty score. The label reads as a job category.
const MODE_TONE: Record<string, BadgeTone> = {
  build: "accent",
  repair: "warning",
  upgrade: "success",
};

export function TicketCard({ ticket }: { ticket: PublicTicket }) {
  const { requirements, customerFacts, mode } = ticket;
  return (
    <Card as="li" className="flex flex-col gap-4">
      <CardHeader
        title={customerFacts.title}
        meta={`Budget ${formatSen(ticket.budgetSen)}`}
        badge={<Badge tone={MODE_TONE[mode]}>{modeLabel(mode)}</Badge>}
      />
      <p className="text-sm text-slate-300">{customerFacts.summary}</p>
      <ul className="flex flex-wrap gap-2 text-xs text-slate-300">
        <li className="rounded bg-slate-700/40 px-2 py-1">
          Min RAM {requirements.minimumRamGb} GB
        </li>
        <li className="rounded bg-slate-700/40 px-2 py-1">
          Min VRAM {requirements.minimumVramGb} GB
        </li>
        <li className="rounded bg-slate-700/40 px-2 py-1">
          Min storage {requirements.minimumStorageGb} GB
        </li>
        <li className="rounded bg-slate-700/40 px-2 py-1">
          Workload target {formatRatio(requirements.minimumWorkloadRatio)}
        </li>
      </ul>
      <div className="mt-auto flex items-center justify-between pt-1">
        <span className="text-xs text-slate-500">Ticket {ticket.id}</span>
        <LinkButton href={`/lab/${ticket.id}`}>
          Accept &amp; open lab
        </LinkButton>
      </div>
    </Card>
  );
}
