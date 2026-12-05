"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { PublicTicket } from "../../domain/mission";
import { useSavedGame } from "../report/useSavedGame";
import { Icon } from "../../components/ui/Icon";

export function SessionProgress({ tickets }: { tickets: PublicTicket[] }) {
  const pathname = usePathname();
  const saved = useSavedGame();
  const session = saved.ok ? saved.save.activeSession : null;
  const xp = saved.ok ? saved.save.xp : 0;
  const ticket = tickets.find(({ id }) => id === session?.templateId);
  const completed = saved.ok && session && saved.save.completedIds.includes(session.jobInstanceId);
  const href = ticket ? `/lab/${ticket.id}` : null;

  return (
    <div className="site-progress">
      {href && pathname !== href && !completed ? (
        <Link className="site-resume" href={href} title={ticket?.customerFacts.title}>Resume job</Link>
      ) : null}
      <span className="site-xp" aria-label={`Experience: ${xp} XP`}><Icon name="bolt" size={15} />{xp} XP</span>
    </div>
  );
}
