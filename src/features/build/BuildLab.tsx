"use client";

import { useState } from "react";
import type { PublicTicket } from "../../domain/mission";
import { LabWorkbench } from "../shared/LabWorkbench";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { SidePanel } from "../../components/ui/SidePanel";
import { SpecList } from "../../components/ui/PageHeader";
import { StatePanel } from "../../components/ui/StatePanel";
import { formatRatio, formatSen } from "../../components/ui/format";
import { NextAction } from "../shared/NextAction";
import { BenchParts } from "./BenchParts";
import { BuildResult } from "./BuildResult";
import { Inventory, type InstallRequest } from "./Inventory";
import { nextInstanceId } from "./bench";
import { useBuildController } from "./store";
import { useActionToast, useResultToast } from "../shared/useActionToast";
import type { DispatchResult } from "../shared/useGameController";

// Build Lab: customer ticket + requirements, searchable inventory with spec compare,
// the bench, a live quote/Check Result and an actionable pass/fail report. All of the
// verdict logic lives in the shared engine (useBuildController → createGameRuntime);
// this component only dispatches contract actions and renders what the engine returns.
// The customer's optimal build is never shown — the public projection withholds it.

const ERROR_MESSAGE: Record<string, string> = {
  "powered-on": "Power the bench off before changing parts.",
  "powered-off": "Power the bench on first.",
  "wrong-slot": "That part does not fit this slot.",
  "occupied-slot": "That slot is already taken.",
  "incompatible-attachment": "That part is physically incompatible with the current build.",
  "unknown-reference": "That part or slot is not recognised.",
  "stale-check": "The build changed. Run Check Result again.",
  "invalid-transition": "That action is not allowed right now.",
  "already-completed": "This job is already delivered.",
};

export function BuildLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useBuildController(ticket.id, jobInstanceId);
  const { workspace, check, completed } = controller;
  const [error, setError] = useState<string | null>(null);
  const toast = useActionToast(ERROR_MESSAGE);
  useResultToast(workspace?.result ?? null);

  if (!workspace) {
    return (
      <StatePanel
        variant="error"
        title="Build Lab unavailable"
        description="The job could not be opened against the shared engine."
      />
    );
  }

  const poweredOn = workspace.power === "on";
  const report = (receipt: { ok: true } | { ok: false; code: string }) =>
    setError(receipt.ok ? null : ERROR_MESSAGE[receipt.code] ?? receipt.code);
  // report() keeps the inline banner; act() also raises a toast for the same receipt.
  const act = (receipt: DispatchResult, successTitle: string, successDescription?: string) => {
    report(receipt);
    return toast(receipt, successTitle, successDescription);
  };

  const onInstall = ({ part, target }: InstallRequest) => {
    act(controller.attach({
      instanceId: nextInstanceId(workspace.parts, part.kind, workspace.revision + 1),
      componentId: part.id,
      slotId: target.slot.id,
      ownerInstanceId: target.ownerInstanceId,
    }), `Installed ${part.name}`);
  };

  const result = workspace.result;

  return (
    <div className="flex flex-col gap-4">
      <NextAction workspace={workspace} />

      {error ? (
        <div role="alert" aria-live="assertive" className="rounded-md border border-rose-800 bg-rose-950/40 px-3 py-2 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      <div className="flex flex-col gap-4 lg:flex-row">
        <SidePanel title="Customer ticket" width="narrow">
          <p className="text-sm font-medium text-slate-100">{ticket.customerFacts.title}</p>
          <p className="mt-1 text-sm text-slate-300">{ticket.customerFacts.summary}</p>
          <h3 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Requirements
          </h3>
          <SpecList
            rows={[
              { label: "Budget", value: formatSen(ticket.budgetSen) },
              { label: "Min RAM", value: `${ticket.requirements.minimumRamGb} GB` },
              { label: "Min VRAM", value: `${ticket.requirements.minimumVramGb} GB` },
              { label: "Min storage", value: `${ticket.requirements.minimumStorageGb} GB` },
              { label: "Workload target", value: formatRatio(ticket.requirements.minimumWorkloadRatio) },
            ]}
          />
        </SidePanel>

        <section
          aria-label="Bench"
          className="flex min-h-80 flex-1 flex-col rounded-md border border-slate-800 bg-slate-950/40"
        >
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Bench (3D build area)</span>
            <div className="flex items-center gap-2">
              <Badge tone={poweredOn ? "warning" : "neutral"}>{poweredOn ? "Powered on" : "Powered off"}</Badge>
              <Button
                type="button"
                variant="secondary"
                disabled={completed}
                onClick={() => act(controller.setPower(poweredOn ? "off" : "on"), poweredOn ? "Bench powered off" : "Bench powered on")}
                title={poweredOn ? "Turn the PC off so you can change parts" : "Turn the PC on"}
              >
                {poweredOn ? "Power off" : "Power on"}
              </Button>
            </div>
          </div>
          <div className="flex-1 p-4">
            <LabWorkbench controller={controller} workspace={workspace} templateId={ticket.id} onReset={report} />
            <BenchParts
              parts={workspace.parts}
              disabled={poweredOn || completed}
              onDetach={(instanceId) => act(controller.detach(instanceId), "Part removed")}
              onSetConnection={(instanceId, connectionId, connected) =>
                act(controller.setConnection(instanceId, connectionId, connected), connected ? "Cable connected" : "Cable disconnected")
              }
            />
          </div>
        </section>

        <SidePanel title="Parts to buy" width="wide">
          <p className="mb-3 text-xs text-slate-400">
            Pick a part, check its specs, then press Install. Use Compare to put two parts side by side.
          </p>
          <Inventory parts={workspace.parts} onInstall={onInstall} disabled={poweredOn || completed} />
        </SidePanel>
      </div>

      <section
        aria-label="Quote and check result"
        className="rounded-md border border-slate-800 bg-slate-900/60 p-4"
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Check the PC &amp; hand over</h2>
          {workspace.checking ? <Badge tone="accent">Checking…</Badge> : null}
          <Button type="button" variant="primary" disabled={completed} onClick={check} className="ml-auto">
            {result ? "Re-check build" : "Check Result"}
          </Button>
          {result?.canDeliver ? (
            <Button
              type="button"
              variant="secondary"
              disabled={completed}
              onClick={() => act(controller.deliver(workspace.jobInstanceId, workspace.revision), "PC handed over to the customer")}
            >
              {completed ? "Delivered" : "Hand over"}
            </Button>
          ) : null}
        </div>
        {result ? (
          <BuildResult result={result} />
        ) : (
          <StatePanel
            variant="empty"
            title="No result yet"
            description="Build the PC, then run Check Result for compatibility, workload, budget and the quote."
          />
        )}
      </section>
    </div>
  );
}
