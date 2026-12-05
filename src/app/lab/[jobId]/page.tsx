import { notFound } from "next/navigation";
import { PageHeader } from "../../../components/ui/PageHeader";
import { LinkButton } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { findTicket } from "../../../components/ui/mock-shell-data";
import { modeLabel } from "../../../components/ui/format";
import { BuildLab } from "../../../features/build/BuildLab";
import { RepairLab } from "../../../features/repair/RepairLab";
import { UpgradeLab } from "../../../features/upgrade/UpgradeLab";

const labs = { build: BuildLab, repair: RepairLab, upgrade: UpgradeLab };

export default async function LabPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const ticket = findTicket(jobId);
  if (!ticket) notFound();
  const Lab = labs[ticket.mode];

  return (
    <>
      <PageHeader title={ticket.customerFacts.title} description={ticket.customerFacts.summary}
        actions={<>
          <Badge tone="accent">{modeLabel(ticket.mode)}</Badge>
          <LinkButton href="/" variant="secondary">Back to job board</LinkButton>
        </>} />
      <Lab key={ticket.id} ticket={ticket} jobInstanceId={ticket.id} />
    </>
  );
}
