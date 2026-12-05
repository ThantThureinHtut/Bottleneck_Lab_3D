"use client";

import { IconButton } from "../../components/ui/Button";
import { Icon, partIcon } from "../../components/ui/Icon";
import { kindLabel } from "../../components/ui/format";
import { componentSpec, type InstalledView } from "./bench";

export function BenchParts({ parts, disabled, highlight, onDetach, onSetConnection }: {
  parts: readonly InstalledView[];
  disabled: boolean;
  highlight?: string | null;
  onDetach: (instanceId: string) => void;
  onSetConnection: (instanceId: string, connectionId: string, connected: boolean) => void;
}) {
  if (parts.length === 0) return <p className="finding-caption">Install a case to start the build.</p>;

  return (
    <ul aria-label="Installed parts">
      {parts.map((part) => {
        const spec = componentSpec(part.componentId);
        return (
          <li key={part.instanceId} className="part-row" data-recent={highlight === part.instanceId || undefined}>
            <span className="icon-tile"><Icon name={spec ? partIcon[spec.kind] : "boxes"} size={18} /></span>
            <div>
              <p className="text-sm font-semibold">{spec?.name ?? part.componentId}</p>
              <p className="text-xs text-slate-400">{spec ? kindLabel(spec.kind) : "Part"}</p>
            </div>
            <IconButton icon="remove" label="Detach" disabled={disabled} onClick={() => onDetach(part.instanceId)} />

            {part.connections.length > 0 && (
              <ul className="part-row-details" aria-label={`Power connectors for ${part.instanceId}`}>
                {part.connections.map((cable) => (
                  <li key={cable.id} className="cable-row">
                    <span>{cable.kind.toUpperCase()}</span>
                    <span className={cable.connected ? "text-emerald-300" : "text-amber-200"}>{cable.connected ? "Connected" : "Unplugged"}</span>
                    <IconButton icon={cable.connected ? "unplug" : "plug"} label={cable.connected ? "Disconnect" : "Connect"}
                      disabled={disabled} onClick={() => onSetConnection(part.instanceId, cable.id, !cable.connected)} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}
