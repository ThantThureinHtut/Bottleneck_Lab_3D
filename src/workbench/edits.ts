import type { Catalog, ComponentSpec } from "../domain/catalog";
import type { CheckIdentity, SlotAddress } from "../domain/mission";
import type { GameAction } from "../store/contracts";
import type { WorkspaceView } from "../store/selectors";

export type Workspace = Pick<WorkspaceView, "jobInstanceId" | "revision" | "power" | "parts">;
export type WorkbenchEdit = Extract<GameAction, { type: "attach" | "detach" }>;
export type WorkbenchReceipt = { ok: true; workspace: Workspace } | { ok: false; message: string };

/** Apply synchronously through the authoritative reducer, comparing the expected version at dispatch. */
export type CommitEdit = (expected: CheckIdentity, edit: WorkbenchEdit) => WorkbenchReceipt;

export function sameRevision(left: CheckIdentity, right: CheckIdentity): boolean {
  return left.jobInstanceId === right.jobInstanceId && left.revision === right.revision;
}

export function addressKey({ slotId, ownerInstanceId }: SlotAddress) {
  return `${ownerInstanceId ?? ""}/${slotId}`;
}

export function slotTargets(catalog: Catalog, workspace: Workspace) {
  return catalog.slots.flatMap<SlotAddress>((slot) =>
    slot.ownerComponentId === null
      ? [{ slotId: slot.id, ownerInstanceId: null } satisfies SlotAddress]
      : workspace.parts.filter(({ componentId }) => componentId === slot.ownerComponentId)
        .map(({ instanceId }) => ({ slotId: slot.id, ownerInstanceId: instanceId } satisfies SlotAddress)),
  );
}

function exceeds(actual: number | null, limit: number | null) {
  return actual !== null && limit !== null && actual > limit;
}

/** Known mating constraints for drop feedback. The session reducer remains authoritative. */
export function attachmentProblem(catalog: Catalog, workspace: Workspace, component: ComponentSpec, target: SlotAddress) {
  if (workspace.power === "on") return "Power off before changing parts.";
  const owner = workspace.parts.find(({ instanceId }) => instanceId === target.ownerInstanceId);
  const slot = catalog.slots.find(({ id }) => id === target.slotId);
  const ownerComponentId = target.ownerInstanceId === null ? null : owner?.componentId;
  if (!slot || slot.ownerComponentId !== ownerComponentId || slot.accepts !== component.kind) {
    return "This part does not fit that slot.";
  }
  if (workspace.parts.some(({ slot }) => addressKey(slot) === addressKey(target))) return "That slot is occupied.";

  const parent = catalog.components.find(({ id }) => id === ownerComponentId);
  const caseInstance = workspace.parts.find(({ slot }) => slot.ownerInstanceId === null);
  const enclosure = catalog.components.find(({ id }) => id === caseInstance?.componentId);
  if ((component.kind === "cpu" && parent?.kind === "motherboard" && component.socket && parent.socket
      && component.socket !== parent.socket)
    || (component.kind === "cooler" && parent?.kind === "cpu" && parent.socket && component.sockets
      && !component.sockets.includes(parent.socket))) return "The CPU socket does not match.";
  if (component.kind === "ram" && parent?.kind === "motherboard" && component.memoryType && parent.memoryType
    && component.memoryType !== parent.memoryType) return "The memory generation does not match.";
  if (component.kind === "storage" && parent?.kind === "motherboard" && component.interface && parent.storageInterfaces
    && !parent.storageInterfaces.includes(component.interface)) return "The board does not support this storage interface.";
  if (component.kind === "motherboard" && parent?.kind === "case" && component.boardForm && parent.boardForms
    && !parent.boardForms.includes(component.boardForm)) return "The board does not fit this case.";
  if (enclosure?.kind === "case" && ((component.kind === "gpu" && exceeds(component.lengthMm, enclosure.maxGpuLengthMm))
    || (component.kind === "cooler" && exceeds(component.heightMm, enclosure.maxCoolerHeightMm)))) {
    return "There is not enough clearance in this case.";
  }
  return null;
}

export function detachProblem(workspace: Workspace, id: WorkbenchEdit["instanceId"]) {
  if (workspace.power === "on") return "Power off before changing parts.";
  if (!workspace.parts.some(({ instanceId }) => instanceId === id)) return "That part is no longer installed.";
  if (workspace.parts.some(({ slot }) => slot.ownerInstanceId === id)) return "Remove the parts mounted to this part first.";
  return null;
}

export function performEdit(
  catalog: Catalog, expected: CheckIdentity, edit: WorkbenchEdit, getWorkspace: () => Workspace, commit: CommitEdit,
): WorkbenchReceipt {
  const current = getWorkspace();
  if (!sameRevision(current, expected)) return { ok: false, message: "The workbench changed. Try the edit again." };
  if (current.power === "on") return { ok: false, message: "Power off before changing parts." };
  let problem: string | null;
  if (edit.type === "attach") {
    const component = catalog.components.find(({ id }) => id === edit.componentId);
    if (!component) return { ok: false, message: "That component is unavailable." };
    if (current.parts.some(({ instanceId }) => instanceId === edit.instanceId)) {
      return { ok: false, message: "That part is already installed." };
    }
    problem = attachmentProblem(catalog, current, component, edit.slot);
  } else {
    problem = detachProblem(current, edit.instanceId);
  }
  return problem ? { ok: false, message: problem } : commit(expected, edit);
}
