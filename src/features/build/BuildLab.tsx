"use client";

import type { PublicTicket } from "../../domain/mission";
import { Icon } from "../../components/ui/Icon";
import { StatePanel } from "../../components/ui/StatePanel";
import { useToast } from "../../components/ui/Toast";
import { LabWorkbench } from "../shared/LabWorkbench";
import { BenchParts } from "./BenchParts";
import { BuildResult } from "./BuildResult";
import { Inventory } from "./Inventory";
import { useBuildController } from "./store";

export function BuildLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useBuildController(ticket.id, jobInstanceId);
  const { workspace, completed } = controller;
  const toast = useToast();

  if (!workspace) return <StatePanel variant="error" title="Build Lab unavailable" description="Try opening the job again." />;
  const locked = workspace.power === "on" || completed;

  return (
    <LabWorkbench controller={controller} workspace={workspace} ticket={ticket}
      sidebar={(actions) => (
        <section className="ui-panel lab-section" aria-labelledby="inventory-heading" data-mobile-order="early">
          <h2 id="inventory-heading" className="panel-heading mb-3"><Icon name="boxes" size={18} />Parts inventory</h2>
          <Inventory key={workspace.jobInstanceId} parts={workspace.parts} disabled={locked} actions={actions}
            lockMessage={completed ? "Job delivered" : "Power off to install parts."}
            onInstall={({ part, target }) => actions.install(part, { slotId: target.slot.id, ownerInstanceId: target.ownerInstanceId })} />
        </section>
      )}
      renderResult={() => workspace.result && <BuildResult result={workspace.result} />}
      renderParts={(detach, highlight) => (
        <section className="ui-panel lab-section" aria-labelledby="installed-heading" data-mobile-order="parts">
          <h2 id="installed-heading" className="panel-heading mb-2"><Icon name="chip" size={18} />Installed parts
            <span className="ml-auto text-xs text-slate-400">{workspace.parts.length} installed</span>
          </h2>
          <BenchParts parts={workspace.parts} disabled={locked} highlight={highlight} onDetach={detach}
            onSetConnection={(id, cableId, connected) => {
              const receipt = controller.setConnection(id, cableId, connected);
              toast.show(receipt.ok
                ? { tone: "success", title: connected ? "Cable connected" : "Cable disconnected" }
                : { tone: "danger", title: "Cable could not be changed", description: "Power off and check that the part is installed." });
            }} />
        </section>
      )}
    />
  );
}
