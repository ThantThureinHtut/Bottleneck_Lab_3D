import { connectionId, connectorKind, instanceId, type Catalog, type ComponentSpec } from "../domain/catalog";
import type { InstalledPart } from "../domain/mission";
import type { Session } from "../domain/session";
import type { EngineResponse } from "../engine/contracts";
import { sameSlot, targetPart } from "../engine/faults/state";
import { resolveParts } from "../engine/validation/assembly";
import { validateCompatibility } from "../engine/validation/compatibility";
import type { GameAction } from "./contracts";

export type HardwareAction = Extract<GameAction, { type: "attach" | "detach" | "set-connection" | "repair" }>;
type Parts = InstalledPart[];
type Specs = ReadonlyMap<ComponentSpec["id"], ComponentSpec>;
type Reply = EngineResponse<Parts>;

function connectableParts(installed: Parts, specs: Specs): Parts {
  const psu = installed.find(({ componentId }) => specs.get(componentId)?.kind === "psu");
  const board = installed.find(({ componentId }) => specs.get(componentId)?.kind === "motherboard");

  return installed.map((part) => {
    const spec = specs.get(part.componentId);
    const counts = spec?.kind === "gpu" || spec?.kind === "motherboard" ? spec.requiredPower
      : spec?.kind === "storage" && spec.interface === "sata" && spec.form != null && spec.form !== "m2-2280"
        ? { "sata-power": 1, "sata-data": 1 } : null;
    if (!counts) return part;
    const cables = [...part.connections];
    for (const kind of connectorKind.options) {
      const source = kind === "sata-data" ? board : psu;
      const needed = counts[kind] ?? 0;
      if (!source || !needed || source.instanceId === part.instanceId) continue;
      const existing = cables.filter((cable) => cable.kind === kind && cable.fromInstanceId === source.instanceId).length;
      for (let index = existing, suffix = 1; index < needed; index++) {
        while (cables.some(({ id }) => id === `port-${kind}-${suffix}`)) suffix++;
        cables.push({ kind, id: connectionId.parse(`port-${kind}-${suffix}`), fromInstanceId: source.instanceId, connected: false });
      }
    }
    return cables.length === part.connections.length ? part : { ...part, connections: cables };
  });
}

function detach(parts: Parts, id: InstalledPart["instanceId"]): Reply {
  if (!parts.some(({ instanceId }) => instanceId === id)) return { ok: false, code: "unknown-reference" };
  if (parts.some(({ slot }) => slot.ownerInstanceId === id)) return { ok: false, code: "invalid-transition" };
  return { ok: true, value: parts.filter(({ instanceId }) => instanceId !== id).map((part) => {
    const connections = part.connections.filter(({ fromInstanceId }) => fromInstanceId !== id);
    return connections.length === part.connections.length ? part : { ...part, connections };
  }) };
}

const impossibleMating = new Set(["socket-mismatch", "ddr-mismatch", "storage-incompatible", "case-clearance", "cooler-incompatible"]);

function attach(session: Session, catalog: Catalog, specs: Specs, action: Extract<GameAction, { type: "attach" }>): Reply {
  const { installed } = session;
  const spec = specs.get(action.componentId);
  if (!spec) return { ok: false, code: "unknown-reference" };
  const definition = catalog.slots.find(({ id }) => id === action.slot.slotId);
  const owner = installed.find(({ instanceId }) => instanceId === action.slot.ownerInstanceId);
  if (!definition || definition.accepts !== spec.kind || definition.ownerComponentId !== (action.slot.ownerInstanceId === null ? null : owner?.componentId)) {
    return { ok: false, code: "wrong-slot" };
  }
  if (installed.some(({ slot }) => sameSlot(slot, action.slot))) return { ok: false, code: "occupied-slot" };
  if (installed.some(({ instanceId }) => instanceId === action.instanceId)) return { ok: false, code: "invalid-transition" };
  if (["case", "motherboard", "cpu", "gpu", "psu", "cooler"].includes(spec.kind)
    && installed.some(({ componentId }) => specs.get(componentId)?.kind === spec.kind)) return { ok: false, code: "wrong-slot" };

  const original = session.initialInstalled.find(({ instanceId }) => instanceId === action.instanceId);
  const previous = session.actionLog.find(({ action: event }) => event.type === "attach" && event.instanceId === action.instanceId)?.action;
  if ((original && original.componentId !== action.componentId)
    || (previous?.type === "attach" && previous.componentId !== action.componentId)) return { ok: false, code: "invalid-transition" };
  const part: InstalledPart = {
    instanceId: action.instanceId, componentId: action.componentId, slot: { ...action.slot },
    condition: original?.condition ?? "working", seated: true,
    connections: original?.connections.filter(({ fromInstanceId }) => installed.some(({ instanceId }) => instanceId === fromInstanceId))
      .map((connection) => ({ ...connection, connected: false })) ?? [],
  };
  const parts = [...installed, part];
  const assembly = resolveParts(parts, specs);
  if (!assembly) return { ok: false, code: "unknown-reference" };
  let fits = true;
  validateCompatibility(assembly, false, (code, rule, ids) => {
    if ((impossibleMating.has(code) || rule === "ram.slots") && ids.includes(part.instanceId)) fits = false;
  });
  return fits ? { ok: true, value: connectableParts(parts, specs) } : { ok: false, code: "incompatible-attachment" };
}

function setConnection(parts: Parts, action: Extract<GameAction, { type: "set-connection" }>): Reply {
  const part = parts.find(({ instanceId }) => instanceId === action.instanceId);
  const cable = part?.connections.find(({ id }) => id === action.connectionId);
  if (!part || !cable || !parts.some(({ instanceId }) => instanceId === cable.fromInstanceId)) return { ok: false, code: "unknown-reference" };
  if (cable.connected === action.connected) return { ok: true, value: parts };
  return { ok: true, value: parts.map((entry) => entry === part ? {
    ...part, connections: part.connections.map((connection) => connection === cable
      ? { ...cable, connected: action.connected } : connection),
  } : entry) };
}

export function editHardware(session: Session, catalog: Catalog, action: HardwareAction): Reply {
  if (session.power === "on") return { ok: false, code: "powered-on" };
  const { installed } = session;
  const specs = new Map(catalog.components.map((spec) => [spec.id, spec]));
  switch (action.type) {
    case "attach": return attach(session, catalog, specs, action);
    case "detach": return detach(installed, action.instanceId);
    case "set-connection": return setConnection(installed, action);
  }
  if (session.mode !== "repair") return { ok: false, code: "invalid-transition" };
  const { operation, target } = action;
  const current = targetPart(installed, target);
  const part = installed.find((entry) => entry === current);
  if (!part) return { ok: false, code: "unknown-reference" };
  if (operation === "reconnect") {
    if (target.kind !== "connection") return { ok: false, code: "invalid-transition" };
    return setConnection(installed, { type: "set-connection", connected: true, instanceId: part.instanceId, connectionId: target.connectionId });
  }
  if (operation === "replace") {
    // A concrete instance ID keeps a repeated request from replacing the new part.
    // Empty slots and different SKUs use the standard attach action.
    if (target.kind !== "part") return { ok: false, code: "invalid-transition" };
    const removed = detach(installed, part.instanceId);
    if (!removed.ok) return removed;
    const ids = new Set([...installed, ...session.initialInstalled].map(({ instanceId }) => instanceId));
    const retired = new Set(session.actionLog.flatMap(({ action }) => "instanceId" in action ? [action.instanceId] : []));
    let suffix = session.revision + 1;
    let id = instanceId.parse(`replacement-${session.seed}-${suffix}`);
    while (ids.has(id) || retired.has(id)) id = instanceId.parse(`replacement-${session.seed}-${++suffix}`);
    return attach({ ...session, installed: removed.value }, catalog, specs, {
      type: "attach", instanceId: id, componentId: part.componentId, slot: part.slot,
    });
  }
  const kind = specs.get(part.componentId)?.kind;
  if (target.kind === "connection" || (operation === "remount" ? kind !== "cooler" : kind !== "ram")) {
    return { ok: false, code: "invalid-transition" };
  }
  if (part.seated) return { ok: true, value: installed };
  return { ok: true, value: installed.map((entry) => entry === part ? { ...part, seated: true } : entry) };
}
