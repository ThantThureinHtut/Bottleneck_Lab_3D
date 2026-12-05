import { demoBundle } from "../../data";
import { selectTicket } from "../../store/selectors";
import type { PublicTicket } from "../../domain/mission";

// Public ticket projection for the demo routes.
export const demoTickets: PublicTicket[] = demoBundle.missions.map(selectTicket);

export function findTicket(id: string): PublicTicket | undefined {
  return demoTickets.find((ticket) => ticket.id === id);
}
