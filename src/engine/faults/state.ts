import type { z } from "zod";
import type { Catalog, ComponentSpec } from "../../domain/catalog";
import type { FaultState, InstalledPart, Mission, SlotAddress, faultTarget, faultTemplate } from "../../domain/mission";
import type { Session } from "../../domain/session";
import type { EngineInput } from "../contracts";

export type FaultTemplate = z.infer<typeof faultTemplate>;
export type FaultTarget = z.infer<typeof faultTarget>;
export type Snapshot = EngineInput["session"];
export type BoundFault = { state: Snapshot["faultStates"][number]; template: FaultTemplate };

export function sameSlot(left: SlotAddress, right: SlotAddress) {
  return left.slotId === right.slotId && left.ownerInstanceId === right.ownerInstanceId;
}

type Parts = Snapshot["installed"];
type Part = Parts[number];

export function targetPart(parts: Parts, target: FaultTarget): Part | undefined {
  return target.kind === "slot" ? parts.find((part) => sameSlot(part.slot, target.slot))
    : parts.find((part) => part.instanceId === target.instanceId);
}

export function targetSlot(session: Snapshot, target: FaultTarget): SlotAddress | undefined {
  return target.kind === "slot" ? target.slot : targetPart(session.initialInstalled, target)?.slot;
}

export function currentPart(session: Snapshot, target: FaultTarget) {
  const slot = targetSlot(session, target);
  return targetPart(session.installed, target) ??
    (slot ? targetPart(session.installed, { kind: "slot", slot }) : undefined);
}

export function currentCable(session: Snapshot, target: Extract<FaultTarget, { kind: "connection" }>) {
  const original = targetPart(session.initialInstalled, target)?.connections.find(({ id }) => id === target.connectionId);
  const part = currentPart(session, target);
  if (part?.instanceId === target.instanceId) {
    return part.connections.find(({ id }) => id === target.connectionId)
      ?? (original && part.connections.find(({ kind }) => kind === original.kind));
  }
  return original && part?.connections.find(({ kind, connected }) => kind === original.kind && connected);
}

const targetKinds = {
  "loose-ram": "ram", "faulty-ram": "ram", "gpu-power-disconnected": "gpu",
  "boot-drive-missing": "storage", "cooler-issue": "cooler", "psu-under-load": "psu",
} satisfies Record<FaultTemplate["code"], ComponentSpec["kind"]>;

/** The mission chooses the exact locations. Apply those seeds to a private copy of the opening PC. */
export function seedBuild(mission: Mission, catalog: Catalog, templates: ReadonlyMap<FaultTemplate["id"], FaultTemplate>) {
  let installed: InstalledPart[] = mission.startingBuild.map((part) => ({
    ...part, slot: { ...part.slot }, connections: part.connections.map((connection) => ({ ...connection })),
  }));
  const faultStates: FaultState[] = [];
  for (const seed of mission.faults) {
    const template = templates.get(seed.templateId);
    const { target } = seed;
    if (!template) return null;
    const part = targetPart(installed, target);
    const definition = target.kind === "slot" ? catalog.slots.find(({ id }) => id === target.slot.slotId) : undefined;
    const kind = part ? catalog.components.find(({ id }) => id === part.componentId)?.kind : definition?.accepts;
    if (kind !== targetKinds[template.code]) return null;

    if (target.kind === "connection") {
      const cable = part?.connections.find(({ id }) => id === target.connectionId);
      if (!part || !cable) return null;
      const gpuCable = template.code === "gpu-power-disconnected" && ["pcie-6", "pcie-8", "12v-2x6"].includes(cable.kind);
      const driveCable = template.code === "boot-drive-missing" && (cable.kind === "sata-power" || cable.kind === "sata-data");
      if (!gpuCable && !driveCable) return null;
      installed = installed.map((entry) => entry.instanceId === part.instanceId
        ? { ...entry, connections: entry.connections.map((cable) => cable.id === target.connectionId ? { ...cable, connected: false } : cable) }
        : entry);
    } else if (target.kind === "slot") {
      if (template.code !== "boot-drive-missing") return null;
      installed = installed.filter((entry) => entry.instanceId !== part?.instanceId);
    } else {
      if (!part || template.code === "gpu-power-disconnected") return null;
      installed = installed.map((entry) => entry.instanceId !== part.instanceId ? entry : {
        ...entry,
        seated: template.code === "loose-ram" || template.code === "cooler-issue" ? false : entry.seated,
        condition: template.code === "faulty-ram" || template.code === "boot-drive-missing" ? "faulty" : entry.condition,
      });
    }
    faultStates.push({ ...seed, target: structuredClone(target), status: "hidden" });
  }
  return { installed, faultStates };
}

export function bindFaults(
  session: Snapshot, templates: ReadonlyMap<FaultTemplate["id"], FaultTemplate>,
): BoundFault[] | null {
  const bound: BoundFault[] = [];
  for (const state of session.faultStates) {
    const template = templates.get(state.templateId);
    if (!template) return null;
    bound.push({ state, template });
  }
  return bound;
}

export function physicallyFixed(session: Snapshot, { state, template }: BoundFault) {
  const { target } = state;
  const part = currentPart(session, target);
  if (!part?.seated || part.condition !== "working") return false;
  if (target.kind === "connection") return currentCable(session, target)?.connected === true;
  if (template.code === "psu-under-load" && target.kind === "part") return part.instanceId !== target.instanceId;
  return true;
}

export function afterHardwareEdit(session: Session, faults: BoundFault[]): FaultState[] {
  return session.faultStates.map((state, index) => {
    if (physicallyFixed(session, faults[index])) return { ...state, status: "repaired" };
    if (state.status === "repaired" || state.status === "verified") return { ...state, status: "revealed" };
    return state;
  });
}
