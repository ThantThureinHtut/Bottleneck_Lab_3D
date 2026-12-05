import type { CheckResult, Finding, Quote, Score } from "../../domain/result";
import type { EngineAdapter, EngineInput } from "../contracts";
import { resolveParts, validateAssembly, type AssemblyPart } from "./assembly";
import { validateCompatibility } from "./compatibility";
import { compareFindings, compareIds, type ReportFinding } from "./findings";
import { validatePower } from "./power";
import { simulateWorkload, validateWorkload } from "./workload";

function makeQuote(
  parts: AssemblyPart[], starting: ReadonlyMap<AssemblyPart["part"]["instanceId"], AssemblyPart["part"]["componentId"]>, mission: EngineInput["mission"],
): Quote {
  const lines = parts.map<Quote["parts"][number]>(({ part: { instanceId, componentId }, spec }) => {
    return mission.mode !== "build" && starting.has(instanceId)
      ? { instanceId, componentId, charge: "retained", amountSen: 0 }
      : { instanceId, componentId, charge: "purchased", amountSen: spec.priceSen };
  });
  const { labourSen, budgetSen } = mission;
  const totalSen = lines.reduce((total, line) => total + line.amountSen, labourSen);
  return { currency: "MYR", priceKind: "demo", parts: lines, labourSen, budgetSen, totalSen, remainingSen: budgetSen - totalSen };
}

function grade(
  input: EngineInput, quote: Quote, assemblyValid: boolean, technicalValid: boolean, targetsMet: boolean, canDeliver: boolean,
): Score {
  const { mission, session } = input;
  const diagnosisOrRequirements = targetsMet ? 30 : 0;
  const technical = technicalValid ? 30 : 0;
  const efficiency = quote.remainingSen >= 0 && technicalValid && targetsMet
    ? (quote.totalSen <= mission.witnessSolution.feasibleCostSen
      ? 20 : Math.floor(20 * (mission.witnessSolution.feasibleCostSen / quote.totalSen)))
    : 0;
  const procedure = assemblyValid ? 10 : 0;
  const evidence = canDeliver && (mission.mode !== "repair" || session.evidenceLog.length > 0) ? 10 : 0;
  return {
    diagnosisOrRequirements, technical, efficiency,
    procedure, evidence,
    totalPoints: diagnosisOrRequirements + technical + efficiency + procedure + evidence,
  };
}

/** Pure Check implementation. T06 owns POST and diagnosis verification. */
export const evaluateBuild: EngineAdapter["check"] = (input) => {
  const { catalog, mission, session, workloadProfile } = input;
  if (session.templateId !== mission.id || workloadProfile.id !== mission.workloadProfileId) {
    return { ok: false, code: "unknown-reference" };
  }
  const starting = new Map(session.initialInstalled.map(({ instanceId, componentId }) => [instanceId, componentId]));
  const ids = new Set(session.installed.map(({ instanceId }) => instanceId));
  if (ids.size !== session.installed.length || starting.size !== session.initialInstalled.length || session.mode !== mission.mode
    || session.installed.some(({ instanceId, componentId }) => starting.has(instanceId) && starting.get(instanceId) !== componentId)) {
    return { ok: false, code: "invalid-transition" };
  }

  const specs = new Map(catalog.components.map((spec) => [spec.id, spec]));
  const parts = resolveParts(session.installed, specs);
  const baselineParts = mission.mode === "upgrade" ? resolveParts(session.initialInstalled, specs) : [];
  if (!parts || !baselineParts) return { ok: false, code: "unknown-reference" };

  const findings: Finding[] = [];
  const report: ReportFinding = (code, rule, partIds, evidence = {}, severity = "blocking") => {
    findings.push({ code, severity, partIds: [...partIds].sort(compareIds), messageKey: `validation.${rule}`, evidence });
  };
  const hasBlocker = () => findings.some(({ severity }) => severity === "blocking");

  validateAssembly(parts, catalog.slots, report);
  const assemblyValid = !hasBlocker();
  validateCompatibility(parts, workloadProfile.targetIndexByDimension.gpu !== undefined, report);
  validatePower(parts, report);
  const technicalValid = !hasBlocker();

  const workload = simulateWorkload(parts, workloadProfile);
  validateWorkload(parts, workload, mission.requirements, report);
  const workloadMet = !findings.some(({ code }) => code === "workload-target-unmet");

  if (mission.mode === "repair") {
    if (session.faultStates.some(({ status }) => status !== "verified")) report("fault-unresolved", "repair.unverified", []);
    if (!session.diagnosis) report("diagnosis-unverified", "repair.missing-diagnosis", []);
  }
  const targetsMet = workloadMet && !findings.some(({ code }) => code === "diagnosis-unverified"
    || (code === "fault-unresolved" && mission.mode === "repair"));

  const quote = makeQuote(parts, starting, mission);
  if (!Number.isSafeInteger(quote.totalSen)) return { ok: false, code: "invalid-transition" };
  if (quote.remainingSen < 0) {
    report("over-budget", "quote.over-budget", [], {
      actual: { unit: "sen", value: quote.totalSen },
      budget: { unit: "sen", value: quote.budgetSen },
    });
  }

  const canDeliver = !hasBlocker();
  const value: CheckResult = {
    jobInstanceId: session.jobInstanceId, revision: session.revision,
    bootStatus: { status: "not-tested" }, findings: findings.sort(compareFindings), quote,
    workload, upgradeBaseline: mission.mode === "upgrade" ? simulateWorkload(baselineParts, workloadProfile) : null,
    score: grade(input, quote, assemblyValid, technicalValid, targetsMet, canDeliver),
    canDeliver,
  };
  return { ok: true, value };
};
