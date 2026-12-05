"use client";

import { useState } from "react";
import type { PublicTicket } from "../../domain/mission";
import { Icon } from "../../components/ui/Icon";
import { StatePanel } from "../../components/ui/StatePanel";
import { useToast } from "../../components/ui/Toast";
import { LabWorkbench } from "../shared/LabWorkbench";
import { LabResult } from "../shared/LabResult";
import { useGameController, type DispatchResult, type DiagnosticTool, type RepairAction, type FaultTarget } from "../shared/useGameController";
import { Diagnostics } from "./Diagnostics";
import { EvidenceLog, evidenceLabel } from "./EvidenceLog";
import { RepairActions } from "./RepairActions";
import { DiagnosisField } from "./DiagnosisField";
import { evidenceLine, outcomeTone } from "../shared/diagnostics-copy";

const repairMessage: Record<RepairAction, string> = {
  reseat: "Memory reseated", remount: "Cooler remounted", reconnect: "Cable reconnected", replace: "Part replaced",
};

export function RepairLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useGameController(ticket.id, jobInstanceId);
  const { workspace, completed } = controller;
  const toast = useToast();
  const [repairFlight, setRepairFlight] = useState<Parameters<typeof LabWorkbench>[0]["repairFlight"]>(null);

  if (!workspace || workspace.mode !== "repair") return <StatePanel variant="error" title="Repair Lab unavailable" description="Try opening the job again." />;
  const poweredOn = workspace.power === "on";

  function act(receipt: DispatchResult, title: string) {
    toast.show(receipt.ok ? { tone: "success", title } : {
      tone: "danger", title: "Action unavailable",
      description: receipt.code === "powered-on" ? "Power off before making a repair." : "Check the part and try again.",
    });
  }

  function runDiagnostic(tool: DiagnosticTool, target: FaultTarget | null) {
    const receipt = controller.runDiagnostic(tool, target);
    const updated = controller.getWorkspace();
    const entry = updated?.evidenceLog.at(-1);
    if (!receipt.ok || !entry || !updated) {
      toast.show({ tone: "danger", title: "Test unavailable", description: "Check the power and try again." });
      return;
    }
    const status = entry.outcome === "inconclusive" ? "waiting" : entry.outcome;
    toast.show({ tone: outcomeTone(entry.outcome), title: `${evidenceLabel(entry, updated.parts)} · ${status}`, description: evidenceLine(entry) });
  }

  return (
    <LabWorkbench controller={controller} workspace={workspace} ticket={ticket} manualEdits repairFlight={repairFlight}
      onInspectPart={completed ? undefined : (id) => {
        const part = workspace.parts.find(({ instanceId }) => instanceId === id);
        if (part) runDiagnostic("inspect", { kind: "part", instanceId: part.instanceId });
      }}
      sidebar={() => (
        <>
          <section className="ui-panel lab-section" aria-labelledby="diagnostics-heading" data-mobile-order="early">
            <h2 id="diagnostics-heading" className="panel-heading mb-3"><Icon name="activity" size={18} />Diagnostics</h2>
            <Diagnostics poweredOn={poweredOn} disabled={completed} boot={workspace.observedBoot} onRun={(tool) => runDiagnostic(tool, null)} />
          </section>
          <section className="ui-panel lab-section" aria-labelledby="clues-heading" data-mobile-order="early">
            <h2 id="clues-heading" className="panel-heading mb-2"><Icon name="search" size={17} />Evidence
              <span className="ml-auto text-xs text-slate-400">{workspace.evidenceLog.length} {workspace.evidenceLog.length === 1 ? "clue" : "clues"}</span>
            </h2>
            <EvidenceLog evidence={workspace.evidenceLog} parts={workspace.parts} />
          </section>
          <section className="ui-panel lab-section" aria-labelledby="diagnosis-heading">
            <h2 id="diagnosis-heading" className="panel-heading mb-2"><Icon name="report" size={18} />Diagnosis</h2>
            <DiagnosisField key={`${workspace.jobInstanceId}:${JSON.stringify(workspace.diagnosis)}`}
              evidence={workspace.evidenceLog} current={workspace.diagnosis} parts={workspace.parts}
              disabled={completed} onSubmit={(input) => act(controller.submitDiagnosis(input), "Diagnosis saved")} />
          </section>
        </>
      )}
      renderParts={() => (
        <section className="ui-panel lab-section" aria-labelledby="repairs-heading" data-mobile-order="parts">
          <h2 id="repairs-heading" className="panel-heading mb-2"><Icon name="wrench" size={18} />Inspect and repair</h2>
          <RepairActions parts={workspace.parts} poweredOn={poweredOn} disabled={completed}
            onInspect={(target) => runDiagnostic("inspect", target)}
            onRepair={(operation, target) => {
              const receipt = controller.repair(operation, target);
              const updated = controller.getWorkspace();
              const changed = updated && updated.revision !== workspace.revision;
              if (receipt.ok && changed && target.kind === "part" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                const original = workspace.parts.find(({ instanceId }) => instanceId === target.instanceId);
                const replacement = updated.parts.find(({ slot }) => slot.slotId === original?.slot.slotId && slot.ownerInstanceId === original.slot.ownerInstanceId);
                if (replacement) setRepairFlight({
                  kind: operation === "replace" ? "attach" : "reseat",
                  id: replacement.instanceId, expected: { jobInstanceId: updated.jobInstanceId, revision: updated.revision },
                });
              }
              act(receipt, changed ? repairMessage[operation] : operation === "reconnect" ? "Cable already connected" : "Part already in place");
            }} />
        </section>
      )}
      renderResult={() => workspace.result && <LabResult result={workspace.result} />}
    />
  );
}
