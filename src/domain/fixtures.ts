import { z } from "zod";
import { catalog, type Catalog } from "./catalog";
import { faultTemplate, mission, workloadProfile, type faultTarget, type InstalledPart, type SlotAddress } from "./mission";

export const fixtureBundle = z.strictObject({
  catalog, missions: z.array(mission).min(1), workloadProfiles: z.array(workloadProfile).min(1),
  faultTemplates: z.array(faultTemplate),
}).superRefine((bundle, ctx) => {
  const { catalog, missions, workloadProfiles, faultTemplates } = bundle;
  const fail = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  const index = <T extends { id: string }>(items: T[], path: string[]) => {
    const entries = new Map<string, T>();
    for (const [position, item] of items.entries()) {
      if (entries.has(item.id)) fail([...path, position, "id"], `Duplicate ID: ${item.id}`);
      entries.set(item.id, item);
    }
    return entries;
  };
  const assets = index(catalog.assets, ["catalog", "assets"]);
  const components = index(catalog.components, ["catalog", "components"]);
  const slots = index(catalog.slots, ["catalog", "slots"]);
  const profiles = index(workloadProfiles, ["workloadProfiles"]);
  const faults = index(faultTemplates, ["faultTemplates"]);
  index(missions, ["missions"]);

  for (const [position, part] of catalog.components.entries()) {
    const path = ["catalog", "components", position];
    if (!assets.has(part.assetId)) fail([...path, "assetId"], "Unknown asset ID");
    if (part.kind === "motherboard" && part.cpuSupport) {
      const ids = part.cpuSupport.map(({ cpuId }) => cpuId);
      if (new Set(ids).size !== ids.length || ids.some((id) => components.get(id)?.kind !== "cpu")) {
        fail([...path, "cpuSupport"], "Expected unique CPU references");
      }
    }
  }
  for (const [position, slot] of catalog.slots.entries()) {
    if (slot.ownerComponentId !== null && !components.has(slot.ownerComponentId)) {
      fail(["catalog", "slots", position, "ownerComponentId"], "Unknown slot owner");
    }
  }

  for (const [position, job] of missions.entries()) {
    const path = ["missions", position];
    if (!profiles.has(job.workloadProfileId)) fail([...path, "workloadProfileId"], "Unknown workload profile");
    const starting = validateAssembly(job.startingBuild, components, slots, [...path, "startingBuild"], fail);
    validateAssembly(job.witnessSolution.installed, components, slots, [...path, "witnessSolution", "installed"], fail);
    const witnessCostSen = job.witnessSolution.installed.reduce((total, part) => {
      const initial = starting.get(part.instanceId);
      if (initial?.componentId === part.componentId) return total;
      if (initial) fail([...path, "witnessSolution", "installed"], "A replacement must use a new instance ID");
      return total + (components.get(part.componentId)?.priceSen ?? 0);
    }, job.labourSen);
    if (job.witnessSolution.feasibleCostSen !== witnessCostSen || witnessCostSen > job.budgetSen) {
      fail([...path, "witnessSolution", "feasibleCostSen"], "Witness cost must match purchased parts plus labour and fit the budget");
    }
    const faultIds = new Set<string>();
    for (const [faultIndex, fault] of job.faults.entries()) {
      const faultPath = [...path, "faults", faultIndex];
      if (faultIds.has(fault.id)) fail([...faultPath, "id"], "Duplicate fault ID");
      faultIds.add(fault.id);
      if (!faults.has(fault.templateId)) fail([...faultPath, "templateId"], "Unknown fault template");
      const { target } = fault;
      if (!targetExists(target, starting, slots)) fail([...faultPath, "target"], "Unknown fault target");
    }
  }
});

type Parts = Map<string, InstalledPart>;
type Slots = Map<string, Catalog["slots"][number]>;
type Components = Map<string, Catalog["components"][number]>;

function slotExists(address: SlotAddress, parts: Parts, slots: Slots): boolean {
  const definition = slots.get(address.slotId);
  if (!definition) return false;
  return address.ownerInstanceId === null
    ? definition.ownerComponentId === null
    : parts.get(address.ownerInstanceId)?.componentId === definition.ownerComponentId;
}

function targetExists(target: z.infer<typeof faultTarget>, parts: Parts, slots: Slots): boolean {
  if (target.kind === "slot") return slotExists(target.slot, parts, slots);
  const part = parts.get(target.instanceId);
  return target.kind === "part" ? !!part : !!part?.connections.some((item) => item.id === target.connectionId);
}

function validateAssembly(
  assembly: InstalledPart[], components: Components, slots: Slots, path: (string | number)[],
  fail: (path: (string | number)[], message: string) => void,
): Parts {
  const parts: Parts = new Map(assembly.map((part) => [part.instanceId, part]));
  const occupied = new Set<string>();
  if (parts.size !== assembly.length) fail(path, "Duplicate component instance ID");
  for (const [position, part] of assembly.entries()) {
    const key = `${part.slot.ownerInstanceId ?? ""}/${part.slot.slotId}`;
    if (occupied.has(key)) fail([...path, position, "slot"], "Slot is already occupied");
    occupied.add(key);
    const component = components.get(part.componentId);
    if (!component) fail([...path, position, "componentId"], "Unknown component ID");
    if (!slotExists(part.slot, parts, slots) || slots.get(part.slot.slotId)?.accepts !== component?.kind) {
      fail([...path, position, "slot"], "Invalid slot owner or component kind");
    }
    const ancestors = new Set<string>([part.instanceId]);
    let parentId = part.slot.ownerInstanceId;
    while (parentId !== null) {
      if (ancestors.has(parentId)) {
        fail([...path, position, "slot"], "Cyclic slot ownership");
        break;
      }
      ancestors.add(parentId);
      parentId = parts.get(parentId)?.slot.ownerInstanceId ?? null;
    }
    const connectionIds = new Set<string>();
    for (const [index, item] of part.connections.entries()) {
      if (connectionIds.has(item.id) || !parts.has(item.fromInstanceId) || item.fromInstanceId === part.instanceId) {
        fail([...path, position, "connections", index], "Duplicate connection or invalid source instance");
      }
      connectionIds.add(item.id);
    }
  }
  return parts;
}
