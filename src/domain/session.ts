import { z } from "zod";
import { componentId, connectionId, instanceId, jobId, missionId, uint } from "./catalog";
import {
  checkIdentity, diagnosis, diagnosticEvidence, diagnosticTool, faultState, faultTarget,
  installedPart, repairAction, slotAddress,
} from "./mission";
import { checkResult, workloadResult } from "./result";

export const powerState = z.enum(["off", "on"]);
export const workspaceEdits = [
  z.strictObject({ type: z.literal("attach"), instanceId, componentId, slot: slotAddress }),
  z.strictObject({ type: z.literal("detach"), instanceId }),
  z.strictObject({ type: z.literal("set-connection"), instanceId, connectionId, connected: z.boolean() }),
  z.strictObject({ type: z.literal("repair"), operation: repairAction, target: faultTarget }),
  z.strictObject({ type: z.literal("set-power"), power: powerState }),
  z.strictObject({ type: z.literal("run-diagnostic"), tool: diagnosticTool, target: faultTarget.nullable() }),
  z.strictObject({ type: z.literal("submit-diagnosis"), diagnosis }),
] as const;

const actionLogEntry = z.strictObject({
  revision: uint,
  action: z.discriminatedUnion("type", workspaceEdits),
});

export const session = z.strictObject({
  schemaVersion: z.literal(1),
  ...checkIdentity.shape,
  templateId: missionId,
  mode: z.enum(["build", "repair", "upgrade"]),
  seed: uint,
  power: powerState,
  installed: z.array(installedPart),
  initialInstalled: z.array(installedPart),
  faultStates: z.array(faultState),
  evidenceLog: z.array(diagnosticEvidence),
  actionLog: z.array(actionLogEntry),
  diagnosis: diagnosis.nullable(),
  result: checkResult.nullable(),
  upgradeBaseline: workloadResult.nullable(),
}).superRefine((value, ctx) => {
  const { result, revision, jobInstanceId, mode } = value;
  if (result && (result.revision !== revision || result.jobInstanceId !== jobInstanceId)) {
    ctx.addIssue({ code: "custom", path: ["result"], message: "Result must match current job and revision" });
  }
  if ((mode === "upgrade") !== (value.upgradeBaseline !== null)) {
    ctx.addIssue({ code: "custom", path: ["upgradeBaseline"], message: "Only Upgrade requires a baseline" });
  }
  const validStart = mode === "build" ? value.initialInstalled.length === 0 : value.initialInstalled.length > 0;
  const validFaults = mode === "repair"
    ? value.faultStates.length >= 1 && value.faultStates.length <= 2
    : value.faultStates.length === 0;
  if (!validStart || !validFaults || (mode !== "repair" && value.diagnosis !== null)) {
    ctx.addIssue({ code: "custom", message: "Starting build, faults or diagnosis do not match the mode" });
  }
  for (const key of ["installed", "initialInstalled"] as const) {
    const parts = value[key];
    if (new Set(parts.map((part) => part.instanceId)).size !== parts.length) {
      ctx.addIssue({ code: "custom", path: [key], message: "Duplicate component instance ID" });
    }
  }
  if (new Set(value.faultStates.map((fault) => fault.id)).size !== value.faultStates.length) {
    ctx.addIssue({ code: "custom", path: ["faultStates"], message: "Duplicate fault ID" });
  }
  const evidenceIds = new Set(value.evidenceLog.map((entry) => entry.id));
  if (evidenceIds.size !== value.evidenceLog.length || value.diagnosis?.evidenceIds.some((id) => !evidenceIds.has(id))) {
    ctx.addIssue({ code: "custom", path: ["evidenceLog"], message: "Evidence IDs must be unique and diagnosis references must resolve" });
  }
  if ([...value.evidenceLog, ...value.actionLog].some((entry) => entry.revision > revision)) {
    ctx.addIssue({ code: "custom", message: "A log entry cannot reference a future revision" });
  }
});
export type Session = z.infer<typeof session>;

export const saveDataV1 = z.strictObject({
  schemaVersion: z.literal(1),
  activeSession: session.nullable(),
  completedIds: z.array(jobId).refine((ids) => new Set(ids).size === ids.length, "Duplicate completion ID"),
  xp: uint,
});
export type SaveDataV1 = z.infer<typeof saveDataV1>;
export function decodeSave(input: unknown):
  | { ok: true; save: SaveDataV1 }
  | { ok: false; reason: "unsupported-version" | "invalid-save" } {
  if (typeof input === "object" && input !== null && Object.hasOwn(input, "schemaVersion") &&
    "schemaVersion" in input && typeof input.schemaVersion === "number" && input.schemaVersion !== 1) {
    return { ok: false, reason: "unsupported-version" };
  }
  const parsed = saveDataV1.safeParse(input);
  return parsed.success ? { ok: true, save: parsed.data } : { ok: false, reason: "invalid-save" };
}
