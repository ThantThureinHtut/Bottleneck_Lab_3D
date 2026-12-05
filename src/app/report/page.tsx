import { PageHeader } from "../../components/ui/PageHeader";
import { demoTickets } from "../../components/ui/mock-shell-data";
import { ReportsIndex } from "../../features/report/ReportsIndex";

// Reports index: one entry per delivered job, resolved from the versioned local save
// (ReportsIndex, client side). The public tickets supply the display names; completion
// comes from saved progress, so the list reflects what the player actually delivered.
export default function ReportsPage() {
  return (
    <>
      <PageHeader
        title="Reports"
        description="Delivered jobs and their service reports. Each report records the result, quote and evidence for one completed ticket."
      />
      <ReportsIndex tickets={demoTickets} />
    </>
  );
}
