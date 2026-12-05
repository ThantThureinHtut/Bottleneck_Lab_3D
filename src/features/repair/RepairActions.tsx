"use client";

import type { WorkspaceView } from "../../store/selectors";
import { Button } from "../../components/ui/Button";
import { kindLabel } from "../../components/ui/format";
import { componentSpec } from "../shared/catalog-lookup";
import type { FaultTarget, RepairAction } from "../shared/useGameController";

// Inspect and repair the parts already in the machine. Inspection is a diagnostic and
// works with the power on or off; reseat / remount / reconnect / replace are physical
// repairs the engine only allows with the power off (safety interlock). The engine
// decides what each action does and whether it clears a fault; this component just
// offers the contract-valid operations for each part and cable.

type Part = WorkspaceView["parts"][number];

export function RepairActions({
  parts,
  poweredOn,
  disabled,
  onInspect,
  onRepair,
}: {
  parts: readonly Part[];
  poweredOn: boolean;
  disabled: boolean;
  onInspect: (target: FaultTarget | null) => void;
  onRepair: (operation: RepairAction, target: FaultTarget) => void;
}) {
  if (parts.length === 0) {
    return <p role="status" className="text-sm text-slate-400">No parts in this machine.</p>;
  }
  const repairDisabled = disabled || poweredOn;
  return (
    <>
    <p className="mb-2 text-xs text-slate-400">
      <span className="font-medium text-sky-300">Inspect</span> works any time. Fixes (reseat, reconnect, remount, replace) need the power <span className="font-medium text-amber-300">off</span>.
    </p>
    <ul className="flex flex-col gap-2" aria-label="Parts and repairs">
      {parts.map((part) => {
        const spec = componentSpec(part.componentId);
        const kind = spec?.kind;
        return (
          <li key={part.instanceId} className="rounded-md border border-slate-700 bg-slate-800/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-100">{spec?.name ?? part.componentId}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {kind ? kindLabel(kind) : "Part"} · slot {part.slot.slotId} · {part.instanceId}
                </p>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap gap-1">
              <Button
                type="button"
                variant="accent"
                disabled={disabled}
                onClick={() => onInspect({ kind: "part", instanceId: part.instanceId })}
              >
                🔍 Inspect
              </Button>
              {kind === "ram" ? (
                <Button type="button" variant="secondary" disabled={repairDisabled}
                  onClick={() => onRepair("reseat", { kind: "part", instanceId: part.instanceId })}>
                  Reseat
                </Button>
              ) : null}
              {kind === "cooler" ? (
                <Button type="button" variant="secondary" disabled={repairDisabled}
                  onClick={() => onRepair("remount", { kind: "part", instanceId: part.instanceId })}>
                  Remount
                </Button>
              ) : null}
              <Button type="button" variant="secondary" disabled={repairDisabled}
                onClick={() => onRepair("replace", { kind: "part", instanceId: part.instanceId })}>
                Replace (same part)
              </Button>
            </div>

            {part.connections.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1" aria-label={`Cables for ${part.instanceId}`}>
                {part.connections.map((cable) => (
                  <li key={cable.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="font-mono">{cable.kind}</span>
                    <span className="text-slate-500">from {cable.fromInstanceId}</span>
                    <span className="ml-auto flex gap-1">
                      <Button type="button" variant="accent" disabled={disabled}
                        onClick={() => onInspect({ kind: "connection", instanceId: part.instanceId, connectionId: cable.id })}>
                        🔍 Inspect
                      </Button>
                      <Button type="button" variant="secondary" disabled={repairDisabled}
                        onClick={() => onRepair("reconnect", { kind: "connection", instanceId: part.instanceId, connectionId: cable.id })}>
                        Reconnect
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
    </>
  );
}
