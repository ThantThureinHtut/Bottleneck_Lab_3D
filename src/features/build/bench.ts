import type { ComponentSpec, Slot } from "../../domain/catalog";
import { demoBundle } from "../../data";
import type { WorkspaceView } from "../../store/selectors";

// Pure catalog projections for the Build Lab. These enumerate the slot graph and the
// parts list; they make no compatibility, fit, power, budget or scoring decision. Every
// attach the UI offers is still validated and may be rejected by the shared engine
// (src/store/hardware, src/engine/validation). This file must not encode any rule.

export type InstalledView = WorkspaceView["parts"][number];

const specs: ReadonlyMap<string, ComponentSpec> =
  new Map(demoBundle.catalog.components.map((part) => [part.id, part]));

export function componentSpec(id: string): ComponentSpec | undefined {
  return specs.get(id);
}

export const catalogComponents: readonly ComponentSpec[] = demoBundle.catalog.components;

// A slot is addressable once its owner instance is on the bench (or it is a bench-root
// slot). The engine rejects a wrong kind or an occupied slot; here we only pair each
// open slot with the instance that owns it so the UI can present install targets.
export type OpenSlot = {
  slot: Slot;
  ownerInstanceId: InstalledView["instanceId"] | null;
  accepts: ComponentSpec["kind"];
};

export function openSlots(parts: readonly InstalledView[]): OpenSlot[] {
  const occupied = new Set(parts.map((part) => `${part.slot.slotId}@${part.slot.ownerInstanceId ?? "bench"}`));
  const result: OpenSlot[] = [];
  for (const slot of demoBundle.catalog.slots) {
    const owners = slot.ownerComponentId === null
      ? [null]
      : parts.filter((part) => part.componentId === slot.ownerComponentId).map((part) => part.instanceId);
    for (const ownerInstanceId of owners) {
      if (occupied.has(`${slot.id}@${ownerInstanceId ?? "bench"}`)) continue;
      result.push({ slot, ownerInstanceId, accepts: slot.accepts });
    }
  }
  return result;
}

// Open slots that accept a given component kind, so the inventory can show whether a
// candidate part has anywhere to go before the engine checks fit.
export function slotsForKind(parts: readonly InstalledView[], kind: ComponentSpec["kind"]): OpenSlot[] {
  return openSlots(parts).filter((entry) => entry.accepts === kind);
}

// A deterministic, readable instance ID for a newly purchased Build part. Build starts
// empty and every part is bought, so a kind-and-sequence ID stays unique within the job.
export function nextInstanceId(parts: readonly InstalledView[], kind: ComponentSpec["kind"], start = 1): string {
  const taken = new Set<string>(parts.map((part) => part.instanceId));
  for (let index = start; ; index += 1) {
    const candidate = `${kind}-${index}`;
    if (!taken.has(candidate)) return candidate;
  }
}
