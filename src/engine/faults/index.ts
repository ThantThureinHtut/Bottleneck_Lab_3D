import type { CheckResult, Finding } from "../../domain/result";
import type { EngineAdapter, EngineInput } from "../contracts";
import { evaluateBuild } from "../validation";
import { compareFindings } from "../validation/findings";
import { observedBoot, runDiagnostic, supportsDiagnosis } from "./diagnostics";
import { bindFaults, currentPart, sameSlot, targetPart, targetSlot, type BoundFault, type FaultTemplate, type Snapshot } from "./state";

function diagnosisIsCorrect(session: Snapshot, faults: BoundFault[]) {
  const submitted = session.diagnosis;
  if (!submitted || submitted.selectedCauses.some((cause) => !faults.some(({ template }) => template.code === cause))) return false;
  const evidence = session.evidenceLog.filter(({ id }) => submitted.evidenceIds.includes(id));
  const clueSupports = (clue: Snapshot["evidenceLog"][number], fault: BoundFault) => {
    const action = session.actionLog.find(({ revision }) => revision === clue.revision)?.action;
    if (action?.type !== "run-diagnostic") return false;
    return supportsDiagnosis(fault, { ...clue, partIds: [...clue.partIds] }, action.target);
  };
  return faults.every((fault) => submitted.selectedCauses.includes(fault.template.code) || evidence.some((clue) => clueSupports(clue, fault)));
}

function unnecessaryReplacements(session: Snapshot, faults: BoundFault[]) {
  return session.initialInstalled.filter((original) => {
    const replaced = session.installed.some(({ slot, instanceId }) => sameSlot(slot, original.slot) && instanceId !== original.instanceId);
    if (!replaced) return false;
    return !faults.some(({ state, template }) => template.allowedRepairs.includes("replace") && (
      targetPart(session.initialInstalled, state.target)?.instanceId === original.instanceId
      || (state.target.kind === "slot" && sameSlot(state.target.slot, original.slot))
    ));
  }).length;
}

const leaksHiddenCondition = new Set(["fault-unresolved", "incomplete-build", "power-connector-missing", "psu-insufficient"]);

function reviewRepair(input: EngineInput, base: CheckResult, faults: BoundFault[]): CheckResult {
  const { session } = input;
  const bootStatus = observedBoot(session);
  const unverified = faults.some(({ state }) => state.status !== "verified") || bootStatus.status !== "passed";
  const diagnosed = diagnosisIsCorrect(session, faults);
  const hidden = faults.filter(({ state }) => state.status === "hidden");
  const hiddenParts = new Set(hidden.flatMap(({ state }) => {
    const part = currentPart(session, state.target);
    return part ? [part.instanceId] : [];
  }));
  const hiddenEmptySlot = hidden.some(({ state }) => targetSlot(session, state.target) && !currentPart(session, state.target));
  const findings = base.findings.filter(({ code, messageKey, partIds }) =>
    messageKey !== "validation.repair.unverified" && messageKey !== "validation.repair.missing-diagnosis"
    && !((leaksHiddenCondition.has(code) || messageKey === "validation.storage.data-connected")
      && (partIds.some((id) => hiddenParts.has(id))
      || (code === "incomplete-build" && hiddenEmptySlot && partIds.length === 0))));
  const block = (code: Finding["code"], messageKey: string) => {
    findings.push({ code, messageKey, severity: "blocking", partIds: [], evidence: {} });
  };
  if (unverified) block("fault-unresolved", "diagnostics.verification-required");
  if (!diagnosed) block("diagnosis-unverified", "diagnostics.diagnosis-required");
  findings.sort(compareFindings);
  const canDeliver = base.canDeliver && !unverified && diagnosed;
  const sections = {
    diagnosisOrRequirements: canDeliver ? base.score.diagnosisOrRequirements : 0,
    technical: unverified ? 0 : base.score.technical,
    efficiency: canDeliver ? Math.max(0, base.score.efficiency - 5 * unnecessaryReplacements(session, faults)) : 0,
    procedure: unverified ? 0 : base.score.procedure,
    evidence: canDeliver ? base.score.evidence : 0,
  };
  const score = { ...sections, totalPoints: Object.values(sections).reduce((sum, points) => sum + points, 0) };
  return { ...base, bootStatus, findings, canDeliver, score };
}

export function createFaultEngine(faultTemplates: readonly FaultTemplate[]) {
  const templates = new Map(faultTemplates.map((template) => [template.id, template]));
  function diagnose(input: EngineInput, command: Parameters<EngineAdapter["diagnose"]>[1]) {
    const faults = bindFaults(input.session, templates);
    if (!faults) return { ok: false, code: "unknown-reference" } as const;
    return runDiagnostic(input, faults, command);
  }
  const adapter: EngineAdapter = {
    check(input) {
      const base = evaluateBuild(input);
      if (!base.ok) return base;
      if (input.session.mode !== "repair") {
        const bootStatus = observedBoot(input.session);
        return { ok: true, value: { ...base.value, bootStatus, canDeliver: base.value.canDeliver && bootStatus.status !== "stopped" } };
      }
      const faults = bindFaults(input.session, templates);
      return faults ? { ok: true, value: reviewRepair(input, base.value, faults) } : { ok: false, code: "unknown-reference" };
    },
    diagnose(input, command) {
      const result = diagnose(input, command);
      if (!result.ok) return result;
      return { ok: true, value: result.value.evidence };
    },
  };
  return { adapter, diagnose, templates };
}
