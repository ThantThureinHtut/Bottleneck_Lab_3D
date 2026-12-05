"use client";

import { useRef, useState, type ReactNode } from "react";
import type { PublicTicket } from "../../domain/mission";
import { demoBundle } from "../../data";
import { Workbench, type WorkbenchInventoryActions } from "../../workbench/Workbench";
import { Button, IconButton, LinkButton } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { ModeLabel, TicketTargets } from "../../components/ui/TicketCard";
import { formatSen } from "../../components/ui/format";
import { useToast } from "../../components/ui/Toast";
import type { WorkspaceView } from "../../store/selectors";
import type { GameController, DispatchResult } from "./useGameController";
import { CoachPanel } from "./CoachPanel";
import { NextAction } from "./NextAction";

export function LabWorkbench({ controller, workspace, ticket, sidebar, renderParts, renderResult, manualEdits, onInspectPart, repairFlight }: {
  controller: Pick<GameController, "getWorkspace" | "getSubmission" | "reset" | "completed" | "commitWorkbench" | "check" | "setPower" | "deliver">;
  workspace: WorkspaceView;
  ticket: PublicTicket;
  sidebar: (actions: WorkbenchInventoryActions) => ReactNode;
  renderParts: (detach: (id: string) => void, highlight: string | null) => ReactNode;
  renderResult: () => ReactNode;
  manualEdits?: boolean;
  onInspectPart?: (id: string) => void;
  repairFlight?: Parameters<typeof Workbench>[0]["repairFlight"];
}) {
  const { completed, checking, result, jobInstanceId, revision } = workspace;
  const poweredOn = workspace.power === "on";
  const toast = useToast();
  const resultPanel = useRef<HTMLElement>(null);
  const [lastCheck, setLastCheck] = useState<string | null>(null);

  function confirm(receipt: DispatchResult, title: string, description?: string) {
    if (receipt.ok) toast.show({ tone: "success", title, description });
    else toast.show({ tone: "danger", title: "Action unavailable", description: "The job changed. Try again." });
  }

  function check() {
    controller.check();
    const checked = controller.getWorkspace()?.result;
    if (!checked) {
      toast.show({ tone: "warning", title: "Check unavailable", description: "Try running the check again." });
      return;
    }
    setLastCheck(checked.jobInstanceId);
    const problems = checked.findings.filter((finding) => finding.severity === "blocking").length;
    if (checked.canDeliver) toast.show({ tone: "success", title: "Check passed", description: "The PC is ready to hand over." });
    else toast.show({ tone: "danger", title: "Check failed",
      description: problems ? `${problems} ${problems === 1 ? "issue" : "issues"} to fix. See the result.` : "See the result for the next step." });
    requestAnimationFrame(() => {
      resultPanel.current?.focus({ preventScroll: true });
      resultPanel.current?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div className="lab-layout">
      <section className="ui-panel lab-brief" aria-label="Customer ticket">
        <ModeLabel mode={ticket.mode} />
        <details className="job-brief-details">
          <summary>Customer ticket</summary>
          <p>{ticket.customerFacts.summary}</p>
        </details>
        <strong className="job-budget">{formatSen(ticket.budgetSen)}</strong>
        <TicketTargets requirements={ticket.requirements} />
      </section>
      <NextAction workspace={workspace} needsGpu={ticket.requirements.minimumVramGb > 0} />

      <Workbench catalog={demoBundle.catalog} workspace={workspace}
        getWorkspace={() => controller.getWorkspace() ?? workspace}
        commit={controller.commitWorkbench} readOnly={completed}
        sidebar={sidebar} manualEdits={manualEdits} onInspectPart={onInspectPart} repairFlight={repairFlight}
        onFeedback={(title, success, description) => toast.show({ title, tone: success ? "success" : "danger", description })}
        header={
          <div className="bench-header">
            <h2 className="panel-heading"><Icon name="boxes" size={19} />Workbench</h2>
            <div className="bench-actions">
              <span className="power-state" data-on={poweredOn || undefined}>{poweredOn ? "Power on" : "Power off"}</span>
              <IconButton icon="power" label={poweredOn ? "Power off" : "Power on"} aria-pressed={poweredOn}
                className="power-button" disabled={completed}
                onClick={() => confirm(controller.setPower(poweredOn ? "off" : "on"), poweredOn ? "PC powered off" : "PC powered on")} />
              {completed ? (
                <LinkButton href={`/report/${ticket.id}`}><Icon name="report" size={17} />Open handover report</LinkButton>
              ) : (
                <Button onClick={check} disabled={checking} aria-controls="lab-result"><Icon name="activity" size={17} />
                  {checking ? "Checking…" : "Check Result"}
                </Button>
              )}
            </div>
          </div>
        }
        renderParts={(detach, highlight) => (
          <>
            <section ref={resultPanel} tabIndex={-1} id="lab-result" aria-labelledby="result-heading" className="ui-panel">
              <div className="result-summary">
                <h2 id="result-heading" className="panel-heading"><Icon name="activity" size={18} />Result</h2>
                {!result ? <span className="finding-caption">{lastCheck === jobInstanceId ? "PC changed · Check again" : "No result yet"}</span> : null}
                {result?.canDeliver && (
                  <span className="result-actions">
                    {completed ? <span className="text-sm font-semibold text-emerald-300"><Icon name="trophy" size={16} /> Delivered · +{result.score.totalPoints} XP</span> : (
                      <Button onClick={() => confirm(controller.deliver(jobInstanceId, revision), "Job delivered", `+${result.score.totalPoints} XP`)}>
                        <Icon name="check" size={17} />Hand over
                      </Button>
                    )}
                  </span>
                )}
              </div>
              {result && <div className="result-details">{renderResult()}</div>}
            </section>
            {renderParts(detach, highlight)}
          </>
        )}
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <CoachPanel key={jobInstanceId} workspace={workspace} templateId={ticket.id}
          getWorkspace={controller.getWorkspace} getSubmission={controller.getSubmission} />
        <Button variant="secondary" onClick={() => confirm(controller.reset(), "Job reset")}>
          <Icon name="rotate" size={17} />Reset job
        </Button>
      </div>
    </div>
  );
}
