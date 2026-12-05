"use client";

import type { WorkspaceView } from "../../store/selectors";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { formatSen, kindLabel } from "../../components/ui/format";
import { componentSpec } from "../shared/catalog-lookup";

// The parts currently in the machine. A part kept from the original build is marked
// "Retained (RM0)"; a part the technician bought in this session is a replacement and is
// charged in the quote. Detaching a retained part opens its slot so the inventory can
// offer a replacement; detaching a just-purchased part cancels its cost before
// submission (docs/DOMAIN.md money rules). The engine owns the actual charge; the badge
// here reflects whether the instance came from the original build.
export function RetainedParts({
  parts,
  originalInstanceIds,
  disabled,
  onDetach,
  onInspect,
  onConnect,
}: {
  parts: readonly WorkspaceView["parts"][number][];
  originalInstanceIds: ReadonlySet<string>;
  disabled: boolean;
  onDetach: (instanceId: string) => void;
  onInspect: (instanceId: string) => void;
  onConnect?: (instanceId: string, cableId: string) => void;
}) {
  if (parts.length === 0) {
    return <p role="status" className="text-sm text-slate-400">No parts in this machine.</p>;
  }
  return (
    <ul className="flex flex-col gap-2" aria-label="Current parts">
      {parts.map((part) => {
        const spec = componentSpec(part.componentId);
        const retained = originalInstanceIds.has(part.instanceId);
        return (
          <li key={part.instanceId} className="rounded-md border border-slate-700 bg-slate-800/60 p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-100">{spec?.name ?? part.componentId}</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {spec ? kindLabel(spec.kind) : "Part"} · slot {part.slot.slotId}
                  {spec ? <> · lists {formatSen(spec.priceSen)}</> : null}
                </p>
              </div>
              {retained ? <Badge tone="success">Retained (RM0)</Badge> : <Badge tone="accent">Replacement</Badge>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Button type="button" variant="secondary" disabled={disabled} onClick={() => onInspect(part.instanceId)}>
                Inspect specs
              </Button>
              <Button type="button" variant="secondary" disabled={disabled} onClick={() => onDetach(part.instanceId)}>
                {retained ? "Remove to replace" : "Cancel replacement"}
              </Button>
            </div>
            {onConnect && part.connections.map((cable) => (
              <Button key={cable.id} type="button" variant="secondary" disabled={disabled}
                onClick={() => onConnect(part.instanceId, cable.id)}>
                Connect {cable.kind}
              </Button>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
