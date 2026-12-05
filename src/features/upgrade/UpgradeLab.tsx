"use client";

import type { PublicTicket } from "../../domain/mission";
import { Icon } from "../../components/ui/Icon";
import { StatePanel } from "../../components/ui/StatePanel";
import { formatRatio } from "../../components/ui/format";
import { useToast } from "../../components/ui/Toast";
import { useGameController } from "../shared/useGameController";
import { LabWorkbench } from "../shared/LabWorkbench";
import { LabResult } from "../shared/LabResult";
import { Inventory } from "../build/Inventory";
import { RetainedParts } from "./RetainedParts";

export function UpgradeLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useGameController(ticket.id, jobInstanceId);
  const { workspace, completed } = controller;
  const toast = useToast();

  if (!workspace || workspace.mode !== "upgrade") return <StatePanel variant="error" title="Upgrade Lab unavailable" description="Try opening the job again." />;

  const locked = workspace.power === "on" || completed;
  const originalIds = new Set(workspace.initialParts.map(({ instanceId }) => instanceId));
  return (
    <LabWorkbench controller={controller} workspace={workspace} ticket={ticket}
      sidebar={(actions) => (
        <>
          <section className="ui-panel lab-section" aria-labelledby="baseline-heading">
            <h2 id="baseline-heading" className="panel-heading mb-2"><Icon name="activity" size={18} />Workload target</h2>
            <div className="baseline-metrics">
              <div><span>Before</span><strong>{formatRatio(workspace.upgradeBaseline?.limitingRatio ?? null)}</strong></div>
              <div><span>Goal</span><strong>{formatRatio(ticket.requirements.minimumWorkloadRatio)}</strong></div>
            </div>
            <p className="finding-caption mt-2">Simulated workload{workspace.upgradeBaseline?.limitingDimension ? ` · Limited by ${workspace.upgradeBaseline.limitingDimension}` : ""}</p>
          </section>
          <section className="ui-panel lab-section" aria-labelledby="inventory-heading" data-mobile-order="early">
            <h2 id="inventory-heading" className="panel-heading mb-3"><Icon name="boxes" size={18} />Replacement parts</h2>
            <Inventory key={workspace.jobInstanceId} parts={workspace.parts} disabled={locked} actions={actions}
            lockMessage={completed ? "Job delivered" : "Power off to install parts."}
              onInstall={({ part, target }) => actions.install(part, { slotId: target.slot.id, ownerInstanceId: target.ownerInstanceId })} />
          </section>
        </>
      )}
      renderParts={(detach, highlight) => (
        <section className="ui-panel lab-section" aria-labelledby="installed-heading" data-mobile-order="parts">
          <h2 id="installed-heading" className="panel-heading mb-2"><Icon name="chip" size={18} />Current parts
            <span className="ml-auto text-xs text-slate-400">{workspace.parts.length} installed</span>
          </h2>
          <RetainedParts key={workspace.jobInstanceId} parts={workspace.parts} originalInstanceIds={originalIds} disabled={locked}
            highlight={highlight} onDetach={detach}
            onConnect={(id, cableId) => {
              const receipt = controller.setConnection(id, cableId, true);
              toast.show(receipt.ok ? { tone: "success", title: "Cable connected" }
                : { tone: "danger", title: "Cable could not be connected", description: "Power off and check that the part is installed." });
            }} />
        </section>
      )}
      renderResult={() => workspace.result && <LabResult result={workspace.result} baseline={workspace.upgradeBaseline} />}
    />
  );
}
