import { notFound } from "next/navigation";
import { PageHeader } from "../../../components/ui/PageHeader";
import { LinkButton } from "../../../components/ui/Button";
import { Icon } from "../../../components/ui/Icon";
import { findTicket } from "../../../components/ui/mock-shell-data";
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
        title={ticket.customerFacts.title}
        description="Service report"
        actions={
          <>
            <LinkButton href="/report" variant="secondary">
              <Icon name="back" size={16} />Reports
            </LinkButton>
          </>
        }
      />
      <section
        aria-label="Service report"
        className="grid gap-3"
      >
        <ReportView jobId={ticket.id} mode={ticket.mode} />
      </section>
    </>
  );
}
