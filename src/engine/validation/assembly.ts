import type { EngineInput } from "../contracts";
import { compareIds, type ReportFinding } from "./findings";

type Spec = EngineInput["catalog"]["components"][number];
type Installed = EngineInput["session"]["installed"][number];
export type AssemblyPart<Kind extends Spec["kind"] = Spec["kind"]> = {
  part: Installed;
  spec: Spec & { readonly kind: Kind };
};

export function resolveParts(
  installed: EngineInput["session"]["installed"],
  catalog: ReadonlyMap<Spec["id"], Spec>,
): AssemblyPart[] | null {
  const parts: AssemblyPart[] = [];
  for (const part of installed) {
    const spec = catalog.get(part.componentId);
    if (!spec) return null;
    parts.push({ part, spec });
  }
  return parts.sort((left, right) => compareIds(left.part.instanceId, right.part.instanceId));
}

export function partsOf<Kind extends Spec["kind"]>(parts: readonly AssemblyPart[], kind: Kind): AssemblyPart<Kind>[] {
  return parts.filter((entry): entry is AssemblyPart<Kind> => entry.spec.kind === kind);
}

const requiredKinds = ["case", "motherboard", "cpu", "ram", "psu", "storage", "cooler"] as const;

export function validateAssembly(parts: AssemblyPart[], slots: EngineInput["catalog"]["slots"], report: ReportFinding) {
  const definitions = new Map(slots.map((slot) => [slot.id, slot]));
  const entries = new Map(parts.map(({ part }) => [part.instanceId, part]));
  const occupied = new Map<string, Installed["instanceId"]>();

  for (const kind of requiredKinds) {
    if (!parts.some(({ spec }) => spec.kind === kind)) {
      report("incomplete-build", "assembly.required-part", [], { kind: { unit: "text", value: kind } });
    }
  }

  const singlePartKinds = ["case", "motherboard", "cpu", "gpu", "psu", "cooler"] as const;
  for (const kind of singlePartKinds) {
    const matching = partsOf(parts, kind);
    if (matching.length > 1) {
      report("wrong-slot", "assembly.single-part", matching.map(({ part }) => part.instanceId), {
        kind: { unit: "text", value: kind },
      });
    }
  }

  for (const { part, spec } of parts) {
    const { ownerInstanceId, slotId } = part.slot;
    const definition = definitions.get(slotId);
    const ownerId = ownerInstanceId === null ? null : entries.get(ownerInstanceId)?.componentId;
    const reference = { slot: { unit: "text", value: slotId } } as const;
    if (!definition || definition.ownerComponentId !== ownerId || definition.accepts !== spec.kind) {
      report("wrong-slot", "assembly.slot", [part.instanceId], reference);
    }
    const address = `${ownerInstanceId ?? ""}/${slotId}`;
    const previous = occupied.get(address);
    if (previous) report("occupied-slot", "assembly.occupied", [previous, part.instanceId], reference);
    else occupied.set(address, part.instanceId);

    const ancestors = new Set([part.instanceId]);
    let parent = ownerInstanceId;
    while (parent !== null) {
      if (ancestors.has(parent)) {
        report("wrong-slot", "assembly.cyclic-owner", [part.instanceId], reference);
        break;
      }
      ancestors.add(parent);
      parent = entries.get(parent)?.slot.ownerInstanceId ?? null;
    }

    if (!part.seated) report("incomplete-build", "assembly.unseated", [part.instanceId]);
    if (part.condition === "faulty") report("fault-unresolved", "assembly.faulty-part", [part.instanceId]);
  }
}
