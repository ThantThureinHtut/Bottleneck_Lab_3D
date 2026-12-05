"use client";

import { useState } from "react";
import type { WorkspaceView } from "../../store/selectors";
import { Badge } from "../../components/ui/Badge";
import { IconButton } from "../../components/ui/Button";
import { Icon, partIcon } from "../../components/ui/Icon";
import { SpecList } from "../../components/ui/PageHeader";
import { kindLabel } from "../../components/ui/format";
import { componentSpec } from "../shared/catalog-lookup";
import { specRows } from "../build/spec-rows";

export function RetainedParts({ parts, originalInstanceIds, disabled, highlight, onDetach, onInspect, onConnect }: {
  parts: WorkspaceView["parts"];
  originalInstanceIds: ReadonlySet<string>;
  disabled: boolean;
  highlight?: string | null;
  onDetach: (instanceId: string) => void;
  onInspect?: (instanceId: string) => void;
  onConnect?: (instanceId: string, cableId: string) => void;
}) {
  const [inspectId, setInspectId] = useState<string | null>(null);

  if (parts.length === 0) return <p className="finding-caption">No parts in this PC.</p>;
  return (
    <ul aria-label="Current parts">
      {parts.map((part) => {
        const spec = componentSpec(part.componentId);
        const retained = originalInstanceIds.has(part.instanceId);
        const inspecting = inspectId === part.instanceId;
        return (
          <li key={part.instanceId} className="part-row" data-recent={highlight === part.instanceId || undefined}>
            <span className="icon-tile"><Icon name={spec ? partIcon[spec.kind] : "boxes"} size={18} /></span>
            <div>
              <p className="text-sm font-semibold">{spec?.name ?? part.componentId}</p>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                {spec ? kindLabel(spec.kind) : "Part"}
                {retained ? <Badge tone="success">Retained (RM0)</Badge> : <Badge tone="accent">Replacement</Badge>}
              </div>
            </div>
            <div className="inline-actions">
              <IconButton icon="scan" label="Inspect specs" aria-expanded={inspecting} disabled={!spec} onClick={() => {
                setInspectId(inspecting ? null : part.instanceId);
                onInspect?.(part.instanceId);
              }} />
              <IconButton icon="remove" label={retained ? "Remove to replace" : "Cancel replacement"} disabled={disabled}
                onClick={() => onDetach(part.instanceId)} />
            </div>
            {inspecting && spec && <div className="part-row-details rounded-lg bg-slate-950 p-2"><SpecList rows={specRows(spec)} /></div>}
            {part.connections.length > 0 && (
              <ul className="part-row-details" aria-label={`Power connectors for ${part.instanceId}`}>
                {part.connections.map((cable) => (
                  <li key={cable.id} className="cable-row">
                    <span>{cable.kind.toUpperCase()}</span>
                    <span className={cable.connected ? "text-emerald-300" : "text-amber-200"}>{cable.connected ? "Connected" : "Unplugged"}</span>
                    {onConnect && !cable.connected && (
                      <IconButton icon="plug" label={`Connect ${cable.kind}`} disabled={disabled}
                        onClick={() => onConnect(part.instanceId, cable.id)} />
                    )}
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
