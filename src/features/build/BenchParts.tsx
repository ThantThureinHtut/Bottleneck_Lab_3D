"use client";

import { Button } from "../../components/ui/Button";
import { formatSen, kindLabel } from "../../components/ui/format";
import { componentSpec, type InstalledView } from "./bench";

// The parts currently on the bench, with keyboard-reachable Detach and connector
// toggles. These dispatch the shared engine's edit actions; the engine enforces the
// power-off interlock and rejects anything that is not a valid change.

export function BenchParts({
  parts,
  disabled,
  onDetach,
  onSetConnection,
}: {
  parts: readonly InstalledView[];
  disabled: boolean;
  onDetach: (instanceId: string) => void;
  onSetConnection: (instanceId: string, connectionId: string, connected: boolean) => void;
}) {
  if (parts.length === 0) {
    return (
      <p role="status" className="text-sm text-slate-400">
        The bench is empty. Install parts from the inventory to start the build.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2" aria-label="Installed parts">
      {parts.map((part) => {
        const spec = componentSpec(part.componentId);
        return (
          <li key={part.instanceId} className="rounded-md border border-slate-700 bg-slate-800/60 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-100">{spec?.name ?? part.componentId}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {spec ? kindLabel(spec.kind) : "Part"} · slot {part.slot.slotId}
                  {spec ? <> · {formatSen(spec.priceSen)}</> : null}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => onDetach(part.instanceId)}
              >
                Detach
              </Button>
            </div>

            {part.connections.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1" aria-label={`Power connectors for ${part.instanceId}`}>
                {part.connections.map((cable) => (
                  <li key={cable.id} className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="font-mono">{cable.kind}</span>
                    <span className="text-slate-500">from {cable.fromInstanceId}</span>
                    <span className="ml-auto flex gap-1">
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => onSetConnection(part.instanceId, cable.id, true)}
                      >
                        Connect
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        disabled={disabled}
                        onClick={() => onSetConnection(part.instanceId, cable.id, false)}
                      >
                        Disconnect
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
  );
}
