import { Matrix4, Quaternion, Vector3, type Mesh, type Raycaster } from "three";
import manifest from "../../assets/manifest.json";
import { toAssetTransform, type Catalog, type ComponentSpec, type Slot } from "../domain/catalog";
import type { SlotAddress } from "../domain/mission";
import { addressKey, slotTargets, type Workspace } from "./edits";

// Manifest anchors are in glTF-local metres. Named slot entries use the catalog slot ID.
type Anchor = { position: number[]; quaternion: number[] };
export type ManifestEntry = {
  id: string; status: string; path: string; credit?: string; anchors: Record<string, Anchor | undefined>;
};
export const manifestEntries: readonly ManifestEntry[] = manifest.assets.map((entry) => ({
  id: entry.id, status: entry.status, path: entry.path, credit: "credit" in entry ? entry.credit : undefined, anchors: entry.anchors,
}));

function compose(position: readonly number[], rotation: readonly number[]) {
  return new Matrix4().compose(
    new Vector3(position[0], position[1], position[2]),
    new Quaternion(rotation[0], rotation[1], rotation[2], rotation[3]).normalize(),
    new Vector3(1, 1, 1),
  );
}

function readAnchor(anchor: Anchor | undefined) {
  if (!anchor || anchor.position.length !== 3 || anchor.quaternion.length !== 4
    || !anchor.position.every(Number.isFinite) || !anchor.quaternion.every(Number.isFinite)
    || Math.abs(Math.hypot(...anchor.quaternion) - 1) > 0.01) return null;
  return compose(anchor.position, anchor.quaternion);
}

export function readyAssets(entries: readonly ManifestEntry[]) {
  return new Map(entries.filter((entry) => entry.status === "ready"
    && /^\/models\/[a-z0-9-]+\.v[1-9][0-9]*\.glb$/.test(entry.path)
    && readAnchor(entry.anchors.mount)).map((entry) => [entry.id, entry]));
}

export function mountMatrix(asset?: ManifestEntry): Matrix4 {
  return readAnchor(asset?.anchors.mount) ?? new Matrix4();
}

export function snapMatrix(targetWorld: Matrix4, asset?: ManifestEntry) {
  return targetWorld.clone().multiply(mountMatrix(asset).invert());
}

const identityRotation = [0, 0, 0, 1];
const quarterTurn = Math.SQRT1_2;

// These poses belong to the schematic geometry in models.tsx. Real assets
// always use their measured local anchors, even in a mixed scene.
const schematicSlots: Readonly<Record<string, Anchor | undefined>> = {
  "am5-cpu-socket": { position: [-0.008, 0.084, 0.01], quaternion: identityRotation },
  "am5-dimm-a1": { position: [0.058, 0.079, 0.01], quaternion: identityRotation },
  "am5-pcie-x16": { position: [-0.069, 0.006, 0.012], quaternion: [quarterTurn, 0, 0, quarterTurn] },
  "am5-m2-1": { position: [0.016, 0.035, 0.007], quaternion: [0, 0, 1, 0] },
  "am5-cooler-mount": { position: [0, 0, 0.005], quaternion: identityRotation },
};

function localSlot(slot: Slot, ownerAsset: ManifestEntry | undefined, dev: boolean, schematics: boolean) {
  if (ownerAsset) {
    const reviewed = readAnchor(ownerAsset.anchors[slot.id]);
    if (reviewed || !dev || schematics) return reviewed;
  } else if (slot.ownerComponentId !== null) {
    const schematic = schematics ? readAnchor(schematicSlots[slot.id]) : null;
    if (schematic || !dev) return schematic;
  }

  const fallback = toAssetTransform(slot.attachment);
  return compose(fallback.translationM, fallback.rotationXyzw);
}

export type SceneLayout = ReturnType<typeof buildLayout>;

export function buildLayout(
  catalog: Catalog, workspace: Workspace, entries: readonly ManifestEntry[], dev: boolean, schematics = false,
) {
  const assets = readyAssets(entries);
  // Preserve the RTX family visual while the 3060-specific mesh is pending.
  const dualFan = schematics && assets.get("gpu-dual");
  if (dualFan && !assets.has("gpu-rtx3060")) {
    assets.set("gpu-rtx3060", { ...dualFan, id: "gpu-rtx3060" });
  }
  const specs = new Map(catalog.components.map((part) => [part.id, part]));
  const definitions = new Map(catalog.slots.map((slot) => [slot.id, slot]));
  const installed = new Map(workspace.parts.map((part) => [part.instanceId, part]));
  const matrices = new Map<Workspace["parts"][number]["instanceId"], Matrix4 | null>();
  const resolving = new Set<Workspace["parts"][number]["instanceId"]>();

  function targetMatrix(address: SlotAddress): Matrix4 | null {
    const slot = definitions.get(address.slotId);
    if (!slot) return null;
    if (address.ownerInstanceId === null) return slot.ownerComponentId === null ? localSlot(slot, undefined, dev, schematics) : null;
    const owner = installed.get(address.ownerInstanceId);
    if (!owner || owner.componentId !== slot.ownerComponentId) return null;
    const world = partMatrix(owner);
    const asset = specs.get(owner.componentId)?.assetId;
    const anchor = localSlot(slot, asset ? assets.get(asset) : undefined, dev, schematics);
    return world && anchor ? world.clone().multiply(anchor) : null;
  }

  function partMatrix(part: Workspace["parts"][number]): Matrix4 | null {
    if (matrices.has(part.instanceId)) return matrices.get(part.instanceId) ?? null;
    if (resolving.has(part.instanceId)) return null;
    resolving.add(part.instanceId);
    const spec = specs.get(part.componentId);
    const slot = definitions.get(part.slot.slotId);
    const target = spec && slot?.accepts === spec.kind ? targetMatrix(part.slot) : null;
    const result = target && spec ? snapMatrix(target, assets.get(spec.assetId)) : null;
    resolving.delete(part.instanceId);
    matrices.set(part.instanceId, result);
    return result;
  }

  const parts = workspace.parts.flatMap((part) => {
    const spec = specs.get(part.componentId);
    if (!spec) return [];
    const owner = part.slot.ownerInstanceId ? installed.get(part.slot.ownerInstanceId) : null;
    const ownerWorld = owner && partMatrix(owner);
    const outward = ownerWorld ? new Vector3(0, 0, 1).transformDirection(ownerWorld)
      : new Vector3(0, 1, 0);
    return [{ id: part.instanceId, spec, asset: assets.get(spec.assetId), world: partMatrix(part), outward }];
  });
  const slots = slotTargets(catalog, workspace).flatMap((address) => {
    const world = targetMatrix(address);
    return world ? [{ address, key: addressKey(address), world }] : [];
  });
  return { parts, slots, assets };
}

export function raycastSlot(ray: Raycaster, markers: ReadonlyMap<Mesh, SlotAddress>, accepts: (slot: SlotAddress) => boolean) {
  let nearest: { mesh: Mesh; target: SlotAddress; valid: boolean } | null = null;
  for (const { object } of ray.intersectObjects([...markers.keys()], false)) {
    const mesh = object as Mesh;
    const target = markers.get(mesh);
    if (!target) continue;
    if (accepts(target)) return { mesh, target, valid: true };
    nearest ??= { mesh, target, valid: false };
  }
  return nearest;
}

export const markerColors: Record<ComponentSpec["kind"], string> = {
  case: "#50677d", motherboard: "#3b8769", cpu: "#b6bdc5", gpu: "#6b82a2",
  ram: "#7190c5", psu: "#565e71", storage: "#719d86", cooler: "#96a5bb",
};
