import { notFound } from "next/navigation";
import { PageHeader } from "../../../components/ui/PageHeader";
import { LinkButton } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { findTicket } from "../../../components/ui/mock-shell-data";
import { modeLabel } from "../../../components/ui/format";
import { ReportView } from "../../../features/report/ReportView";

// Handover report for one job. The report reads the delivered result from the versioned
// local save (ReportView, client side) and presents the deterministic score breakdown,
// the quotation and the simulated workload. Scoring and XP are the engine's; this route
// only renders them. A job that was never delivered (or whose delivered session is no
// longer the active one) shows the empty state rather than a stale or invented verdict.
export default async function ReportPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  const ticket = findTicket(jobId);
  if (!ticket) notFound();

  return (
    <>
      <PageHeader
        title={`Report — ${ticket.customerFacts.title}`}
        description={ticket.customerFacts.summary}
        actions={
          <>
            <Badge tone="accent">{modeLabel(ticket.mode)}</Badge>
            <LinkButton href="/report" variant="secondary">
              All reports
            </LinkButton>
          </>
        }
      />
      <section
        aria-label="Service report"
        className="rounded-md border border-slate-800 bg-slate-900/60 p-4"
      >
        <ReportView jobId={ticket.id} mode={ticket.mode} />
      </section>
    </>
  );
}
