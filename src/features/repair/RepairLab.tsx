"use client";

import { useState } from "react";
import type { PublicTicket } from "../../domain/mission";
import { LabWorkbench } from "../shared/LabWorkbench";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { SidePanel } from "../../components/ui/SidePanel";
import { StatePanel } from "../../components/ui/StatePanel";
import { useGameController, type DispatchResult } from "../shared/useGameController";
import { LabResult } from "../shared/LabResult";
import { NextAction } from "../shared/NextAction";
import { Diagnostics } from "./Diagnostics";
import { EvidenceLog } from "./EvidenceLog";
import { RepairActions } from "./RepairActions";
import { DiagnosisField } from "./DiagnosisField";
import { useToast } from "../../components/ui/Toast";
import { useResultToast } from "../shared/useActionToast";
import { evidenceLine, outcomeTone } from "../shared/diagnostics-copy";

// Repair Lab: a preassembled machine arrives with hidden faults. The technician powers
// on, runs POST and the diagnostic tools to gather evidence, powers off to reseat,
// reconnect, remount or replace, retests, submits a diagnosis, then re-checks and hands
// over. All verdicts come from the shared engine; this view only dispatches the contract
// actions and renders the public projection. No fault state is shown directly.

const ERROR_MESSAGE: Record<string, string> = {
  "powered-on": "Power the machine off before this repair.",
  "powered-off": "Power the machine on to run this test.",
  "invalid-transition": "That action is not allowed right now.",
  "unknown-reference": "That part, cable or slot is not recognised.",
  "stale-check": "The build changed. Run Check Result again.",
  "already-completed": "This job is already delivered.",
};

const TOOL_LABEL: Record<string, string> = {
  inspect: "Inspection",
  post: "POST",
  memory: "Memory test",
  storage: "Storage check",
  power: "Power check",
  thermal: "Thermal check",
  workload: "Workload run",
};

const REPAIR_LABEL: Record<string, string> = {
  reseat: "Reseat",
  remount: "Remount",
  reconnect: "Reconnect",
  replace: "Replace",
};

export function RepairLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useGameController(ticket.id, jobInstanceId);
  const { workspace, check, completed } = controller;
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();
  useResultToast(workspace?.result ?? null);

  if (!workspace || workspace.mode !== "repair") {
    return (
      <StatePanel
        variant="error"
        title="Repair Lab unavailable"
        description="This job is not a repair job, or it could not be opened against the shared engine."
      />
    );
  }

  const poweredOn = workspace.power === "on";
  const report = (receipt: DispatchResult) => setError(receipt.ok ? null : ERROR_MESSAGE[receipt.code] ?? receipt.code);
  const result = workspace.result;

  // Run an action, then pop a toast so the technician sees the outcome immediately
  // instead of hunting for a new line in the evidence log. Diagnostics report the
  // engine's newest finding; failed actions report why; other actions confirm the step.
  const act = (receipt: DispatchResult, fallbackTitle: string) => {
    report(receipt);
    if (!receipt.ok) {
      toast.show({ tone: "danger", title: "Can't do that yet", description: ERROR_MESSAGE[receipt.code] ?? receipt.code });
      return;
    }
    toast.show({ tone: "success", title: fallbackTitle });
  };

  const runDiagnostic = (tool: Parameters<typeof controller.runDiagnostic>[0], target: Parameters<typeof controller.runDiagnostic>[1]) => {
    const receipt = controller.runDiagnostic(tool, target);
    report(receipt);
    if (!receipt.ok) {
      toast.show({ tone: "danger", title: "Can't run that yet", description: ERROR_MESSAGE[receipt.code] ?? receipt.code });
      return;
    }
    const log = controller.getWorkspace()?.evidenceLog ?? [];
    const latest = log[log.length - 1];
    if (latest) {
      toast.show({
        tone: outcomeTone(latest.outcome),
        title: `${TOOL_LABEL[latest.tool] ?? latest.tool}: ${latest.outcome}`,
        description: evidenceLine(latest),
      });
    } else {
      toast.show({ tone: "accent", title: `${TOOL_LABEL[tool] ?? tool} done` });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <NextAction workspace={workspace} />

      {error ? (
        <div role="alert" aria-live="assertive" className="rounded-md border border-rose-800 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row">
        <SidePanel title="Customer & symptoms" width="narrow">
          <p className="text-sm font-medium text-slate-100">{ticket.customerFacts.title}</p>
          <p className="mt-1 text-sm text-slate-300">{ticket.customerFacts.summary}</p>
          <h3 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Evidence log</h3>
          <EvidenceLog evidence={workspace.evidenceLog} />
        </SidePanel>

        <section aria-label="Machine" className="flex min-h-80 flex-1 flex-col rounded-md border border-slate-800 bg-slate-950/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Machine</span>
            <div className="flex items-center gap-2">
              <Badge tone={poweredOn ? "warning" : "neutral"}>{poweredOn ? "Powered on" : "Powered off"}</Badge>
              <Button type="button" variant="secondary" disabled={completed}
                onClick={() => act(controller.setPower(poweredOn ? "off" : "on"), poweredOn ? "Machine powered off" : "Machine powered on")}>
                {poweredOn ? "Power off" : "Power on"}
              </Button>
            </div>
          </div>
          <div className="flex-1 p-4">
            <LabWorkbench controller={controller} workspace={workspace} templateId={ticket.id} onReset={report} />
            <RepairActions
              parts={workspace.parts}
              poweredOn={poweredOn}
              disabled={completed}
              onInspect={(target) => runDiagnostic("inspect", target)}
              onRepair={(operation, target) => act(controller.repair(operation, target), `${REPAIR_LABEL[operation]} done`)}
            />
          </div>
        </section>

        <SidePanel title="Diagnostics & diagnosis" width="wide">
          <Diagnostics
            poweredOn={poweredOn}
            disabled={completed}
            onRun={(tool) => runDiagnostic(tool, null)}
          />
          <hr className="my-4 border-slate-800" />
          <DiagnosisField
            key={`${workspace.jobInstanceId}/${JSON.stringify(workspace.diagnosis)}`}
            evidence={workspace.evidenceLog}
            current={workspace.diagnosis}
            disabled={completed}
            onSubmit={(input) => act(controller.submitDiagnosis(input), "Diagnosis saved")}
          />
        </SidePanel>
      </div>

      <section aria-label="Quote and check result" className="rounded-md border border-slate-800 bg-slate-900/60 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Check result</h2>
          {workspace.checking ? <Badge tone="accent">Checking…</Badge> : null}
          <Button type="button" variant="primary" disabled={completed} onClick={check} className="ml-auto">
            {result ? "Re-check" : "Check Result"}
          </Button>
          {result?.canDeliver ? (
            <Button type="button" variant="secondary" disabled={completed}
              onClick={() => act(controller.deliver(workspace.jobInstanceId, workspace.revision), "Job delivered to the customer")}>
              {completed ? "Delivered" : "Hand over"}
            </Button>
          ) : null}
        </div>
        {result ? (
          <LabResult result={result} />
        ) : (
          <StatePanel
            variant="empty"
            title="No result yet"
            description="Gather evidence, repair the fault, submit a diagnosis, then run Check Result."
          />
        )}
      </section>
    </div>
  );
}
