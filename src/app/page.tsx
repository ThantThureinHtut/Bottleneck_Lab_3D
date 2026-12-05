import { PageHeader } from "../components/ui/PageHeader";
import { TicketCard } from "../components/ui/TicketCard";
import { StatePanel } from "../components/ui/StatePanel";
import { demoTickets } from "../components/ui/mock-shell-data";

// Job board: the three job types with the customer's symptom/goal, budget and
// requirements. Accepting a ticket opens the shared workbench (docs/UX.md).
export default function JobBoardPage() {
  return (
    <>
      <PageHeader
        title="Job board"
        description="Accept a ticket to open the shared lab. Each job states the customer's goal, budget and the targets your build must meet."
      />
      {demoTickets.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No open tickets"
          description="New service jobs appear here when customers drop off their machines."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {demoTickets.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </ul>
      )}
    </>
  );
}
