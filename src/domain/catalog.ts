import { z } from "zod";

const stableId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const componentId = stableId.brand<"ComponentId">();
export const assetId = stableId.brand<"AssetId">();
export const slotId = stableId.brand<"SlotId">();
export const instanceId = stableId.brand<"InstanceId">();
export const missionId = stableId.brand<"MissionId">();
export const jobId = stableId.brand<"JobInstanceId">();
export const faultTemplateId = stableId.brand<"FaultTemplateId">();
export const faultId = stableId.brand<"FaultId">();
export const evidenceId = stableId.brand<"EvidenceId">();
export const connectionId = stableId.brand<"ConnectionId">();
export const workloadId = stableId.brand<"WorkloadProfileId">();
export const requestId = stableId.brand<"RequestId">();

export const uint = z.number().int().nonnegative();
export const positiveInt = uint.positive();
export const sen = uint;
export const points = (max: number) => uint.max(max);
export const ratio = z.number().min(0).max(1);
const positive = z.number().positive();
const xyz = z.tuple([z.number(), z.number(), z.number()]);
export const dimensionsMm = z.tuple([positive, positive, positive]);

// Slot pose relative to its owner component pivot, or the workbench origin. Y-up, right-handed, unit quaternion in XYZW order.
export const attachmentTransformMm = z.strictObject({
  translationMm: xyz,
  rotationXyzw: z.tuple([z.number(), z.number(), z.number(), z.number()])
    .refine((rotation) => Math.abs(Math.hypot(...rotation) - 1) <= 1e-6, "Expected a unit quaternion"),
});
export type AttachmentTransformMm = z.infer<typeof attachmentTransformMm>;
export type AttachmentTransformM = {
  translationM: [number, number, number];
  rotationXyzw: AttachmentTransformMm["rotationXyzw"];
};

export function millimetresToMetres([x, y, z]: readonly [number, number, number]): [number, number, number] {
  return [x / 1000, y / 1000, z / 1000];
}

export function toAssetTransform(transform: AttachmentTransformMm): AttachmentTransformM {
  return {
    translationM: millimetresToMetres(transform.translationMm),
    rotationXyzw: [...transform.rotationXyzw],
  };
}

export const componentKind = z.enum(["case", "motherboard", "cpu", "gpu", "ram", "psu", "storage", "cooler"]);
const socket = z.enum(["am4", "am5", "lga1700"]);
const memoryType = z.enum(["ddr4", "ddr5"]);
const boardForm = z.enum(["atx", "micro-atx", "mini-itx"]);
const storageForm = z.enum(["m2-2280", "2-5-inch", "3-5-inch"]);
const storageInterface = z.enum(["nvme", "sata"]);
export const connectorKind = z.enum(["atx-24", "eps-8", "pcie-6", "pcie-8", "12v-2x6", "sata-power", "sata-data"]);
const connectorCounts = z.partialRecord(connectorKind, positiveInt);
const pcie = z.strictObject({ generation: positiveInt, lanes: z.literal([1, 2, 4, 8, 16]) });
export const workloadDimension = z.enum(["cpu", "gpu", "ram", "vram", "storage"]);
const provenance = z.discriminatedUnion("synthetic", [
  z.strictObject({ synthetic: z.literal(true) }),
  z.strictObject({
    synthetic: z.literal(false),
    manufacturer: z.string().trim().min(1),
    sku: z.string().trim().min(1),
    sourceUrl: z.url({ protocol: /^https?$/ }),
    verifiedAt: z.iso.date(),
  }),
]);

const base = {
  id: componentId,
  name: z.string().trim().min(1),
  provenance,
  priceSen: sen,
  priceKind: z.literal("demo"),
  assetId,
  dimensionsMm: dimensionsMm.nullable(),
  workloadIndices: z.strictObject({
    provenance: z.literal("simulated"),
    indexByDimension: z.partialRecord(workloadDimension, uint.nullable()),
  }),
  estimatedDrawW: uint.nullable(),
};

export const componentSpec = z.discriminatedUnion("kind", [
  z.strictObject({ ...base, kind: z.literal("case"), boardForms: z.array(boardForm).nullable(),
    maxGpuLengthMm: positive.nullable(), maxCoolerHeightMm: positive.nullable() }),
  z.strictObject({ ...base, kind: z.literal("motherboard"), socket: socket.nullable(),
    boardForm: boardForm.nullable(), memoryType: memoryType.nullable(), dimmSlots: positiveInt.nullable(),
    storageInterfaces: z.array(storageInterface).nullable(), pcie: pcie.nullable(),
    currentBios: z.string().min(1).nullable(), requiredPower: connectorCounts.nullable(),
    cpuSupport: z.array(z.strictObject({ cpuId: componentId, minBios: z.string().min(1).nullable() })).nullable() }),
  z.strictObject({ ...base, kind: z.literal("cpu"), socket: socket.nullable(),
    hasIntegratedGraphics: z.boolean().nullable(), coolingRequirementW: positiveInt.nullable() }),
  z.strictObject({ ...base, kind: z.literal("gpu"), pcie: pcie.nullable(),
    lengthMm: positive.nullable(), requiredPower: connectorCounts.nullable(), boardPowerW: positiveInt.nullable(),
    recommendedSystemPsuW: positiveInt.nullable(), vramGb: positiveInt.nullable() }),
  z.strictObject({ ...base, kind: z.literal("ram"), memoryType: memoryType.nullable(),
    modules: positiveInt.nullable(), capacityGb: positiveInt.nullable() }),
  z.strictObject({ ...base, kind: z.literal("psu"), capacityW: positiveInt.nullable(), connectors: connectorCounts.nullable() }),
  z.strictObject({ ...base, kind: z.literal("storage"), form: storageForm.nullable(),
    interface: storageInterface.nullable(), capacityGb: positiveInt.nullable() }),
  z.strictObject({ ...base, kind: z.literal("cooler"), sockets: z.array(socket).nullable(),
    heightMm: positive.nullable(), coolingCapacityW: positiveInt.nullable() }),
]);
export type ComponentSpec = z.infer<typeof componentSpec>;

export const slot = z.strictObject({
  id: slotId,
  ownerComponentId: componentId.nullable(),
  accepts: componentKind,
  attachment: attachmentTransformMm,
});
export type Slot = z.infer<typeof slot>;

export const assetRef = z.discriminatedUnion("kind", [
  z.strictObject({ id: assetId, kind: z.literal("placeholder") }),
  z.strictObject({ id: assetId, kind: z.literal("glb"), path: z.string().regex(/^\/models\/[a-z0-9-]+\.v[1-9][0-9]*\.glb$/) }),
]);
export const catalog = z.strictObject({
  schemaVersion: z.literal(1),
  currency: z.literal("MYR"),
  components: z.array(componentSpec),
  slots: z.array(slot),
  assets: z.array(assetRef),
});
export type Catalog = z.infer<typeof catalog>;
