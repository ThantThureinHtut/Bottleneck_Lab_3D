import { z } from "zod";
import { componentId, instanceId, points, ratio, sen, workloadDimension } from "./catalog";
import { checkIdentity, postStage } from "./mission";

export const findingCode = z.enum([
  "incomplete-build", "wrong-slot", "occupied-slot", "socket-mismatch", "unsupported-cpu",
  "bios-incompatible", "ddr-mismatch", "storage-incompatible", "case-clearance",
  "cooler-incompatible", "no-display-path", "power-connector-missing", "psu-insufficient",
  "vendor-psu-recommendation", "pcie-bandwidth", "unknown-spec", "over-budget",
  "workload-target-unmet", "fault-unresolved", "diagnosis-unverified",
]);
const evidenceValue = z.discriminatedUnion("unit", [
  z.strictObject({ unit: z.enum(["mm", "W", "GB", "index"]), value: z.number() }),
  z.strictObject({ unit: z.literal("sen"), value: sen }),
  z.strictObject({ unit: z.literal("ratio"), value: ratio }),
  z.strictObject({ unit: z.literal("text"), value: z.string() }),
  z.strictObject({ unit: z.literal("unknown"), value: z.null() }),
]);
export const finding = z.strictObject({
  code: findingCode, severity: z.enum(["blocking", "warning", "info"]),
  partIds: z.array(instanceId), messageKey: z.string().min(1),
  evidence: z.record(z.string(), evidenceValue),
});
export type Finding = z.infer<typeof finding>;

const quoteLineBase = { instanceId, componentId };
export const quote = z.strictObject({
  currency: z.literal("MYR"), priceKind: z.literal("demo"),
  parts: z.array(z.discriminatedUnion("charge", [
    z.strictObject({ ...quoteLineBase, charge: z.literal("retained"), amountSen: z.literal(0) }),
    z.strictObject({ ...quoteLineBase, charge: z.literal("purchased"), amountSen: sen }),
  ])),
  labourSen: sen, totalSen: sen, budgetSen: sen,
  // Negative remainder represents a budget overrun.
  remainingSen: z.number().int(),
}).refine((value) => new Set(value.parts.map((line) => line.instanceId)).size === value.parts.length,
  { path: ["parts"], message: "Each part instance can be charged only once" })
  .refine((value) => value.parts.reduce((total, line) => total + line.amountSen, value.labourSen) === value.totalSen,
    { path: ["totalSen"], message: "Total must equal parts plus labour" })
  .refine((value) => value.budgetSen - value.totalSen === value.remainingSen,
    { path: ["remainingSen"], message: "Remainder must equal budget minus total" });
export type Quote = z.infer<typeof quote>;

const scoreWeights = {
  diagnosisOrRequirements: 30, technical: 30, efficiency: 20, procedure: 10, evidence: 10,
};
export const score = z.strictObject({
  diagnosisOrRequirements: points(scoreWeights.diagnosisOrRequirements),
  technical: points(scoreWeights.technical), efficiency: points(scoreWeights.efficiency),
  procedure: points(scoreWeights.procedure), evidence: points(scoreWeights.evidence), totalPoints: points(100),
}).refine(({ totalPoints, ...sections }) => Object.values(sections).reduce((sum, value) => sum + value, 0) === totalPoints,
  { path: ["totalPoints"], message: "Score must equal the section sum" });
export type Score = z.infer<typeof score>;

export const workloadResult = z.strictObject({
  provenance: z.literal("simulated"), limitingDimension: workloadDimension.nullable(),
  ratioByDimension: z.partialRecord(workloadDimension, ratio.nullable()), limitingRatio: ratio.nullable(),
});
export type WorkloadResult = z.infer<typeof workloadResult>;

export const bootStatus = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("not-tested") }),
  z.strictObject({ status: z.literal("passed") }),
  z.strictObject({ status: z.literal("stopped"), stage: postStage }),
]);
export const checkResult = z.strictObject({
  ...checkIdentity.shape,
  bootStatus, findings: z.array(finding), quote, workload: workloadResult,
  upgradeBaseline: workloadResult.nullable(), score, canDeliver: z.boolean(),
}).refine((value) => !value.canDeliver ||
  (value.quote.remainingSen >= 0 && value.bootStatus.status !== "stopped" &&
    !value.findings.some((item) => item.severity === "blocking")),
{ path: ["canDeliver"], message: "A blocked result cannot be delivered" });
export type CheckResult = z.infer<typeof checkResult>;

export const actionErrorCode = z.enum([
  "powered-on", "powered-off", "wrong-slot", "occupied-slot", "incompatible-attachment",
  "unknown-reference", "stale-check", "invalid-transition", "already-completed", "fixture-input-unsupported",
]);
export type ActionErrorCode = z.infer<typeof actionErrorCode>;
