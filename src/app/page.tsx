import { Icon } from "../components/ui/Icon";
import { TicketCard } from "../components/ui/TicketCard";
import { demoTickets } from "../components/ui/mock-shell-data";

export default function JobBoardPage() {
  return (
    <>
      <section className="job-hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title"><Icon name="jobs" size={16} />Job board</h1>
          <p>Learn PC hardware<br />by doing.</p>
          <p>Pick a job to build, repair, or upgrade a PC in 3D.</p>
        </div>
      </section>
      <section aria-labelledby="jobs-title">
        <div className="job-board-heading"><h2 id="jobs-title">Choose a job</h2></div>
        <ul className="jobs-grid">
          {demoTickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} />)}
        </ul>
      </section>
    </>
  );
}
