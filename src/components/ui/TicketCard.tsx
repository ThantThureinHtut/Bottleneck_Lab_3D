import type { PublicTicket } from "../../domain/mission";
import { Icon, type IconName } from "./Icon";
import { LinkButton } from "./Button";
import { formatSen, formatRatio, modeLabel } from "./format";

const modes = {
  build: "chip",
  repair: "wrench",
  upgrade: "upgrade",
} satisfies Record<PublicTicket["mode"], IconName>;

export function ModeLabel({ mode }: { mode: PublicTicket["mode"] }) {
  return <span className="job-mode" data-mode={mode}><span className="icon-tile"><Icon name={modes[mode]} /></span>{modeLabel(mode)}</span>;
}

export function TicketTargets({ requirements }: Pick<PublicTicket, "requirements">) {
  return (
    <ul className="job-targets" aria-label="Minimum job requirements">
      <li>{requirements.minimumRamGb} GB RAM</li>
      {requirements.minimumVramGb > 0 && <li>{requirements.minimumVramGb} GB VRAM</li>}
      <li>{requirements.minimumStorageGb} GB storage</li>
      <li>{formatRatio(requirements.minimumWorkloadRatio)} workload</li>
    </ul>
  );
}

export function TicketCard({ ticket }: { ticket: PublicTicket }) {
  return (
    <li className="ui-panel job-card" data-mode={ticket.mode}>
      <div className="flex items-center justify-between gap-3">
        <ModeLabel mode={ticket.mode} />
        <span className="job-budget"><small>Budget</small>{formatSen(ticket.budgetSen)}</span>
      </div>
      <h3>{ticket.customerFacts.title}</h3>
      <p>{ticket.customerFacts.summary}</p>
      <TicketTargets requirements={ticket.requirements} />
      <div className="job-card-footer">
        <LinkButton href={`/lab/${ticket.id}`} className="w-full justify-between">Open lab <Icon name="arrow" size={17} /></LinkButton>
      </div>
    </li>
  );
}
