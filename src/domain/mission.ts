import { z } from "zod";
import {
  componentId, connectionId, connectorKind, evidenceId, faultId, faultTemplateId,
  instanceId, jobId, missionId, positiveInt, ratio, sen, slotId, uint, workloadDimension, workloadId,
} from "./catalog";

export const slotAddress = z.strictObject({ slotId, ownerInstanceId: instanceId.nullable() });
export type SlotAddress = z.infer<typeof slotAddress>;
const connection = z.strictObject({ id: connectionId, kind: connectorKind, fromInstanceId: instanceId, connected: z.boolean() });
export const installedPart = z.strictObject({
  instanceId, componentId, slot: slotAddress,
  condition: z.enum(["working", "faulty"]),
  seated: z.boolean(),
  connections: z.array(connection),
});
export type InstalledPart = z.infer<typeof installedPart>;

export const postStage = z.enum(["cpu", "dram", "vga", "boot"]);
export const diagnosticTool = z.enum(["inspect", "post", "memory", "storage", "power", "thermal", "workload"]);
export const repairAction = z.enum(["reseat", "reconnect", "replace", "remount"]);
export const faultCode = z.enum([
  "loose-ram", "gpu-power-disconnected", "faulty-ram", "boot-drive-missing", "cooler-issue", "psu-under-load",
]);
export const faultTemplate = z.strictObject({
  id: faultTemplateId, code: faultCode,
  revealWith: diagnosticTool, postStopsAt: postStage.nullable(),
  allowedRepairs: z.array(repairAction).min(1),
  verifyWith: diagnosticTool,
  clueKey: z.string().min(1),
});
export const faultTarget = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("part"), instanceId }),
  z.strictObject({ kind: z.literal("connection"), instanceId, connectionId }),
  z.strictObject({ kind: z.literal("slot"), slot: slotAddress }),
]);
export const faultSeed = z.strictObject({ id: faultId, templateId: faultTemplateId, target: faultTarget });
export const faultState = z.strictObject({
  ...faultSeed.shape,
  status: z.enum(["hidden", "revealed", "repaired", "verified"]),
});
export type FaultState = z.infer<typeof faultState>;
export const diagnosticEvidence = z.strictObject({
  id: evidenceId, revision: uint, tool: diagnosticTool,
  outcome: z.enum(["pass", "fail", "inconclusive"]),
  postStage: postStage.nullable(), partIds: z.array(instanceId), messageKey: z.string().min(1),
});
export type DiagnosticEvidence = z.infer<typeof diagnosticEvidence>;
export const diagnosis = z.strictObject({ selectedCauses: z.array(faultCode), evidenceIds: z.array(evidenceId) })
  .refine((value) => value.selectedCauses.length + value.evidenceIds.length > 0, "Select a cause or cite evidence");

export const workloadProfile = z.strictObject({
  id: workloadId, label: z.string().min(1),
  targetIndexByDimension: z.partialRecord(workloadDimension, positiveInt),
}).refine((value) => Object.keys(value.targetIndexByDimension).length > 0, "Expected at least one workload target");
const requirements = z.strictObject({
  minimumRamGb: uint, minimumVramGb: uint, minimumStorageGb: uint,
  minimumWorkloadRatio: ratio,
});
const missionBase = {
  id: missionId, budgetSen: sen, labourSen: sen, workloadProfileId: workloadId,
  requirements,
  customerFacts: z.strictObject({ title: z.string().min(1), summary: z.string().min(1) }),
  witnessSolution: z.strictObject({ installed: z.array(installedPart).min(1), feasibleCostSen: sen }),
};
export const mission = z.discriminatedUnion("mode", [
  z.strictObject({ ...missionBase, mode: z.literal("build"), startingBuild: z.tuple([]), faults: z.tuple([]) }),
  z.strictObject({ ...missionBase, mode: z.literal("repair"), startingBuild: z.array(installedPart).min(1),
    faults: z.array(faultSeed).min(1).max(2) }),
  z.strictObject({ ...missionBase, mode: z.literal("upgrade"), startingBuild: z.array(installedPart).min(1),
    faults: z.tuple([]) }),
]);
export type Mission = z.infer<typeof mission>;
export type PublicTicket = Pick<Mission, "id" | "mode" | "budgetSen" | "requirements" | "customerFacts" | "workloadProfileId">;

export const checkIdentity = z.strictObject({ jobInstanceId: jobId, revision: uint });
export type CheckIdentity = z.infer<typeof checkIdentity>;
