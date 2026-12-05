import { PageHeader } from "../components/ui/PageHeader";
import { StatePanel } from "../components/ui/StatePanel";
import { LinkButton } from "../components/ui/Button";

// Shown for an unknown route or an unknown job/report ID (via notFound()).
export default function NotFound() {
  return (
    <>
      <PageHeader title="Not found" />
      <StatePanel
        variant="empty"
        title="That page or job does not exist"
        description="The ticket may have been closed, or the address is wrong."
        action={<LinkButton href="/">Back to job board</LinkButton>}
      />
    </>
  );
}
