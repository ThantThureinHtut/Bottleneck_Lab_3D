"use client";

import { useMemo, useState } from "react";
import type { PublicTicket } from "../../domain/mission";
import { LabWorkbench } from "../shared/LabWorkbench";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { SidePanel } from "../../components/ui/SidePanel";
import { SpecList } from "../../components/ui/PageHeader";
import { StatePanel } from "../../components/ui/StatePanel";
import { formatRatio, formatSen } from "../../components/ui/format";
import { useGameController, type DispatchResult } from "../shared/useGameController";
import { LabResult } from "../shared/LabResult";
import { NextAction } from "../shared/NextAction";
import { componentSpec } from "../shared/catalog-lookup";
import { specRows } from "../build/spec-rows";
import { Inventory, type InstallRequest } from "../build/Inventory";
import { nextInstanceId } from "../build/bench";
import { RetainedParts } from "./RetainedParts";
import { useActionToast, useResultToast } from "../shared/useActionToast";

// Upgrade Lab: a working PC arrives with a workload target. The technician inspects the
// retained parts and the baseline, removes a part to free its slot, installs a stronger
// replacement from the inventory, and checks the workload delta, budget and quote.
// Retained parts cost RM0; only purchased replacements are charged. The engine owns the
// baseline, the quote and the score for retained-vs-replaced; this view only dispatches
// contract actions and renders the public projection.

const ERROR_MESSAGE: Record<string, string> = {
  "powered-on": "Power the machine off before changing parts.",
  "wrong-slot": "That part does not fit this slot.",
  "occupied-slot": "That slot is already taken. Remove the current part first.",
  "incompatible-attachment": "That part is physically incompatible with this build.",
  "invalid-transition": "That action is not allowed right now.",
  "unknown-reference": "That part or slot is not recognised.",
  "stale-check": "The build changed. Run Check Result again.",
  "already-completed": "This job is already delivered.",
};

export function UpgradeLab({ ticket, jobInstanceId }: { ticket: PublicTicket; jobInstanceId: string }) {
  const controller = useGameController(ticket.id, jobInstanceId);
  const { workspace, check, completed } = controller;
  const [error, setError] = useState<string | null>(null);
  const [inspectId, setInspectId] = useState<string | null>(null);
  const toast = useActionToast(ERROR_MESSAGE);
  useResultToast(workspace?.result ?? null);

  const originalIds = useMemo(
    () => new Set((workspace?.initialParts ?? []).map((part) => part.instanceId)),
    [workspace?.initialParts],
  );

  if (!workspace || workspace.mode !== "upgrade") {
    return (
      <StatePanel
        variant="error"
        title="Upgrade Lab unavailable"
        description="This job is not an upgrade job, or it could not be opened against the shared engine."
      />
    );
  }

  const poweredOn = workspace.power === "on";
  const report = (receipt: DispatchResult) => setError(receipt.ok ? null : ERROR_MESSAGE[receipt.code] ?? receipt.code);
  const act = (receipt: DispatchResult, successTitle: string, successDescription?: string) => {
    report(receipt);
    return toast(receipt, successTitle, successDescription);
  };
  const result = workspace.result;
  const inspected = inspectId ? workspace.parts.find((part) => part.instanceId === inspectId) : undefined;
  const inspectedSpec = inspected ? componentSpec(inspected.componentId) : undefined;

  const onInstall = ({ part, target }: InstallRequest) => {
    act(controller.attach({
      instanceId: nextInstanceId(workspace.parts, part.kind, workspace.revision + 1),
      componentId: part.id,
      slotId: target.slot.id,
      ownerInstanceId: target.ownerInstanceId,
    }), `Installed ${part.name}`);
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
        <SidePanel title="Customer & target" width="narrow">
          <p className="text-sm font-medium text-slate-100">{ticket.customerFacts.title}</p>
          <p className="mt-1 text-sm text-slate-300">{ticket.customerFacts.summary}</p>
          <h3 className="mt-4 mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Target & baseline</h3>
          <SpecList
            rows={[
              { label: "Budget", value: formatSen(ticket.budgetSen) },
              { label: "Workload target", value: formatRatio(ticket.requirements.minimumWorkloadRatio) },
              { label: "Min RAM", value: `${ticket.requirements.minimumRamGb} GB` },
              { label: "Min VRAM", value: `${ticket.requirements.minimumVramGb} GB` },
              {
                label: "Baseline ratio",
                value: formatRatio(workspace.upgradeBaseline?.limitingRatio ?? null),
              },
              {
                label: "Baseline limit",
                value: workspace.upgradeBaseline?.limitingDimension ?? "—",
              },
            ]}
          />
          {inspected ? (
            <div className="mt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {inspectedSpec?.name ?? inspected.componentId}
              </h3>
              {inspectedSpec ? <SpecList rows={specRows(inspectedSpec)} /> : null}
            </div>
          ) : null}
        </SidePanel>

        <section aria-label="Machine" className="flex min-h-80 flex-1 flex-col rounded-md border border-slate-800 bg-slate-950/40">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Current machine</span>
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
            <RetainedParts
              parts={workspace.parts}
              originalInstanceIds={originalIds}
              disabled={poweredOn || completed}
              onDetach={(instanceId) => {
                setInspectId((current) => (current === instanceId ? null : current));
                act(controller.detach(instanceId), "Part removed");
              }}
              onInspect={(instanceId) => setInspectId((current) => {
                const next = current === instanceId ? null : instanceId;
                if (next) {
                  const spec = componentSpec(workspace.parts.find((p) => p.instanceId === next)?.componentId ?? "");
                  toast({ ok: true }, "Inspecting part", spec?.name ? `Specs shown for ${spec.name}.` : "Specs shown on the left.");
                }
                return next;
              })}
              onConnect={(instanceId, cableId) => act(controller.setConnection(instanceId, cableId, true), "Cable connected")}
            />
          </div>
        </section>

        <SidePanel title="Replacement parts & compare" width="wide">
          <Inventory parts={workspace.parts} onInstall={onInstall} disabled={poweredOn || completed} />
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
              onClick={() => act(controller.deliver(workspace.jobInstanceId, workspace.revision), "Upgrade handed over to the customer")}>
              {completed ? "Delivered" : "Hand over"}
            </Button>
          ) : null}
        </div>
        {result ? (
          <LabResult result={result} baseline={workspace.upgradeBaseline} />
        ) : (
          <StatePanel
            variant="empty"
            title="No result yet"
            description="Swap in stronger parts to beat the baseline, then run Check Result for the delta, budget and quote."
          />
        )}
      </section>
    </div>
  );
}
