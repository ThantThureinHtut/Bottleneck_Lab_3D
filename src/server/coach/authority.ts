import { jobId } from "../../domain/catalog";
import type { Mission } from "../../domain/mission";
import type { CheckResult } from "../../domain/result";
import { afterHardwareEdit, bindFaults, currentPart } from "../../engine/faults/state";
import { type GameAction, type GameState } from "../../store/contracts";
import { createGameRuntime, emptyGame } from "../../store/reducer";
import { selectTicket } from "../../store/selectors";
import type { CoachRequest } from "./contracts";

export type Bundle = Parameters<typeof createGameRuntime>[0];
type Runtime = ReturnType<typeof createGameRuntime>;
type FeedbackRequest = Extract<CoachRequest, { purpose: "feedback" }>;

function open(runtime: Runtime, templateId: Mission["id"], jobInstanceId: FeedbackRequest["jobInstanceId"], seed: number) {
  const result = runtime.reduce(emptyGame(), { type: "accept-job", templateId, jobInstanceId, seed });
  return result.ok ? result.state : null;
}

function validateWitness(runtime: Runtime, bundle: Bundle, mission: Mission) {
  const opened = open(runtime, mission.id, jobId.parse("coach-witness"), 1);
  const initial = opened?.save.activeSession;
  if (!opened || !initial) return false;
  if (mission.mode === "upgrade") {
    const baseline = runtime.check(opened);
    if (!baseline.ok || !baseline.value.findings.some(({ code }) => code === "workload-target-unmet")
      || baseline.value.findings.some(({ code, severity }) => severity === "blocking" && code !== "workload-target-unmet")) {
      return false;
    }
  }

  // This scratch session checks an authored witness. It never becomes player state.
  const installed = structuredClone(mission.witnessSolution.installed);
  // A defective physical instance cannot become healthy without being replaced.
  const defective = new Set(initial.initialInstalled.filter(({ condition }) => condition === "faulty").map(({ instanceId }) => instanceId));
  if (installed.some(({ instanceId, condition }) => defective.has(instanceId) && condition === "working")) return false;
  const witness = { ...initial, installed };
  const templates = new Map(bundle.faultTemplates.map((template) => [template.id, template]));
  const faults = bindFaults(witness, templates);
  if (!faults) return false;
  witness.faultStates = afterHardwareEdit(witness, faults);
  let state: GameState = { ...opened, save: { ...opened.save, activeSession: witness } };
  if (mission.mode === "repair") {
    const actions: GameAction[] = [
      { type: "set-power", power: "on" },
      { type: "run-diagnostic", tool: "post", target: null },
      ...[...new Set(faults.map(({ template }) => template.verifyWith))]
        .filter((tool) => tool !== "post" && tool !== "inspect")
        .map((tool) => ({ type: "run-diagnostic" as const, tool, target: null })),
      ...faults.flatMap(({ state, template }): GameAction[] => {
        if (template.verifyWith !== "inspect") return [];
        const part = currentPart(witness, state.target);
        return part ? [{ type: "run-diagnostic", tool: "inspect", target: { kind: "part", instanceId: part.instanceId } }] : [];
      }),
      { type: "submit-diagnosis", diagnosis: { selectedCauses: faults.map(({ template }) => template.code), evidenceIds: [] } },
    ];
    for (const action of actions) {
      const next = runtime.reduce(state, action);
      if (!next.ok) return false;
      state = next.state;
    }
  }
  const result = runtime.check(state);
  return result.ok && result.value.canDeliver && result.value.quote.totalSen === mission.witnessSolution.feasibleCostSen;
}

export function createCoachAuthority(bundle: Bundle) {
  const runtime = createGameRuntime(bundle);
  const tickets = new Map(bundle.missions.map((mission) => [mission.id, mission]));
  const solvable = new Map<Mission["id"], boolean>();

  return {
    ticket(id: Mission["id"]) {
      const mission = tickets.get(id);
      if (!mission) return null;
      const { mode, budgetSen, requirements, customerFacts, workloadProfileId } = selectTicket(mission);
      const workload = bundle.workloadProfiles.find(({ id }) => id === workloadProfileId);
      if (!workload) return null;
      return { mode, budgetSen, requirements, title: customerFacts.title, summary: customerFacts.summary, workload: workload.label };
    },
    hasWitness(id: Mission["id"]) {
      const cached = solvable.get(id);
      if (cached !== undefined) return cached;
      const mission = tickets.get(id);
      const passes = mission !== undefined && validateWitness(runtime, bundle, mission);
      solvable.set(id, passes);
      return passes;
    },
    submittedResult(request: FeedbackRequest): CheckResult | null {
      const { jobInstanceId, revision, requestId, templateId, submission } = request;
      const initial = open(runtime, templateId, jobInstanceId, submission.seed);
      if (!initial) return null;
      let state = initial;
      for (const edit of submission.edits) {
        const next = runtime.reduce(state, edit);
        if (!next.ok || next.state === state) return null;
        state = next.state;
      }
      const begun = runtime.reduce(state, { type: "begin-check", check: { jobInstanceId, revision, requestId } });
      if (!begun.ok) return null;
      const check = runtime.check(begun.state);
      if (!check.ok) return null;
      const received = runtime.reduce(begun.state, { type: "receive-check", requestId, result: check.value });
      return received.ok ? received.state.save.activeSession?.result ?? null : null;
    },
  };
}

export type VisibleTicket = NonNullable<ReturnType<ReturnType<typeof createCoachAuthority>["ticket"]>>;
