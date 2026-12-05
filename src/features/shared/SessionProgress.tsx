"use client";

import type { PublicTicket } from "../../domain/mission";
import { useSavedGame } from "../report/useSavedGame";
import { Badge } from "../../components/ui/Badge";
import { modeLabel } from "../../components/ui/format";

export function SessionProgress({ tickets }: { tickets: PublicTicket[] }) {
  const saved = useSavedGame();
  const session = saved.ok ? saved.save.activeSession : null;
  const xp = saved.ok ? saved.save.xp : 0;
  const ticket = tickets.find(({ id }) => id === session?.templateId);
  return (
    <div className="ml-auto flex items-center gap-3 text-xs">
      <span className="text-slate-400">
        Current ticket{" "}
        {ticket ? <span className="text-slate-100">{ticket.customerFacts.title}{" "}<Badge tone="accent">{modeLabel(ticket.mode)}</Badge></span>
          : <span className="text-slate-500">None</span>}
      </span>
      <span className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-slate-200" aria-label={`Experience: ${xp} XP`}>
        {xp} XP
      </span>
    </div>
  );
}
