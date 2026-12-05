"use client";

import type { WorkspaceView } from "../../store/selectors";
import { Button, IconButton } from "../../components/ui/Button";
import { Icon, partIcon } from "../../components/ui/Icon";
import { kindLabel } from "../../components/ui/format";
import { componentSpec } from "../shared/catalog-lookup";
import type { FaultTarget, RepairAction } from "../shared/useGameController";

export function RepairActions({ parts, poweredOn, disabled, onInspect, onRepair }: {
  parts: WorkspaceView["parts"];
  poweredOn: boolean;
  disabled: boolean;
  onInspect: (target: FaultTarget | null) => void;
  onRepair: (operation: RepairAction, target: FaultTarget) => void;
}) {
  if (parts.length === 0) return <p className="finding-caption">No parts in this PC.</p>;
  const repairDisabled = disabled || poweredOn;

  return (
    <>
      {poweredOn && <p className="finding-caption">Power off to make repairs.</p>}
      <ul aria-label="Parts and repairs">
        {parts.map((part) => {
          const spec = componentSpec(part.componentId);
          const kind = spec?.kind;
          const target = { kind: "part", instanceId: part.instanceId } as const;
          return (
            <li key={part.instanceId} className="part-row">
              <span className="icon-tile"><Icon name={kind ? partIcon[kind] : "boxes"} size={18} /></span>
              <div>
                <p className="text-sm font-semibold">{spec?.name ?? part.componentId}</p>
                <p className="text-xs text-slate-400">{kind ? kindLabel(kind) : "Part"}</p>
              </div>
              <div className="inline-actions">
                <IconButton icon="scan" label={`Inspect ${kind ? kindLabel(kind).toLowerCase() : "part"}`} disabled={disabled} onClick={() => onInspect(target)} />
                <IconButton icon="compare" label="Replace with same part" disabled={repairDisabled} onClick={() => onRepair("replace", target)} />
              </div>
              {kind === "ram" || kind === "cooler" ? (
                <div className="part-row-details">
                  <Button variant="secondary" disabled={repairDisabled} onClick={() => onRepair(kind === "ram" ? "reseat" : "remount", target)}>
                    <Icon name="wrench" size={16} />{kind === "ram" ? "Reseat" : "Remount"}
                  </Button>
                </div>
              ) : null}

              {part.connections.length > 0 && (
                <ul className="part-row-details" aria-label={`Cables for ${part.instanceId}`}>
                  {part.connections.map((cable) => {
                    const target = { kind: "connection", instanceId: part.instanceId, connectionId: cable.id } as const;
                    return (
                      <li key={cable.id} className="cable-row">
                        <span>{cable.kind.toUpperCase()}</span>
                        <IconButton icon="scan" label={`Inspect ${cable.kind} cable`} disabled={disabled} onClick={() => onInspect(target)} />
                        <Button variant="secondary" disabled={repairDisabled} onClick={() => onRepair("reconnect", target)}>
                          <Icon name="plug" size={15} />Reconnect
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
