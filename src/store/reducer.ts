import type { z } from "zod";
import type { fixtureBundle } from "../domain/fixtures";
import type { Mission } from "../domain/mission";
import type { Session } from "../domain/session";
import type { EngineInput } from "../engine/contracts";
import { createFaultEngine } from "../engine/faults";
import { afterHardwareEdit, bindFaults, seedBuild } from "../engine/faults/state";
import { evaluateBuild } from "../engine/validation";
import { canReceiveCheck, type ActionReceipt, type GameReducer, type GameState } from "./contracts";
import { editHardware } from "./hardware";

type Bundle = z.infer<typeof fixtureBundle>;
type JobId = Session["jobInstanceId"];
type Identity = Pick<Session, "jobInstanceId" | "revision">;
type LoggedAction = Session["actionLog"][number]["action"];

export function emptyGame(): GameState {
  return { save: { schemaVersion: 1, activeSession: null, completedIds: [], xp: 0 }, pending: null };
}

function sameRevision(left: Identity, right: Identity) {
  return left.jobInstanceId === right.jobInstanceId && left.revision === right.revision;
}

export function createGameRuntime({ catalog, missions, workloadProfiles, faultTemplates }: Bundle) {
  const engine = createFaultEngine(faultTemplates);
  const tickets = new Map(missions.map((mission) => [mission.id, mission]));
  const profiles = new Map(workloadProfiles.map((profile) => [profile.id, profile]));

  function inputFor(session: Session): EngineInput | null {
    const mission = tickets.get(session.templateId);
    const workloadProfile = mission && profiles.get(mission.workloadProfileId);
    return mission && workloadProfile ? { catalog, mission, workloadProfile, session } : null;
  }

  function check(state: GameState): ReturnType<typeof engine.adapter.check> {
    const session = state.save.activeSession;
    if (!session) return { ok: false, code: "invalid-transition" };
    const input = inputFor(session);
    return input ? engine.adapter.check(input) : { ok: false, code: "unknown-reference" };
  }

  function open(state: GameState, mission: Mission, jobInstanceId: JobId, seed: number): ActionReceipt {
    if (state.save.completedIds.includes(jobInstanceId)) return { ok: false, state, code: "already-completed" };
    if (state.save.activeSession?.jobInstanceId === jobInstanceId) return { ok: false, state, code: "invalid-transition" };
    const seeded = seedBuild(mission, catalog, engine.templates);
    if (!seeded) return { ok: false, state, code: "invalid-transition" };
    const session: Session = {
      schemaVersion: 1, jobInstanceId, templateId: mission.id, mode: mission.mode, seed,
      revision: 0, power: "off", installed: seeded.installed, initialInstalled: seeded.installed,
      faultStates: seeded.faultStates, evidenceLog: [], actionLog: [], diagnosis: null, result: null, upgradeBaseline: null,
    };
    if (mission.mode === "upgrade") {
      const input = inputFor(session);
      if (!input) return { ok: false, state, code: "unknown-reference" };
      const baseline = evaluateBuild(input);
      if (!baseline.ok) return { ok: false, state, code: baseline.code };
      session.upgradeBaseline = baseline.value.workload;
    }
    return { ok: true, state: { save: { ...state.save, activeSession: session }, pending: null } };
  }

  const reduce: GameReducer = (state, action) => {
    const session = state.save.activeSession;
    const reject = (code: Extract<ActionReceipt, { ok: false }>["code"]): ActionReceipt => ({ ok: false, state, code });
    if (action.type === "accept-job") {
      const mission = tickets.get(action.templateId);
      return mission ? open(state, mission, action.jobInstanceId, action.seed) : reject("unknown-reference");
    }
    if (!session) return reject("invalid-transition");
    if (action.type === "reset-job") {
      const mission = tickets.get(session.templateId);
      return mission ? open(state, mission, action.jobInstanceId, session.seed) : reject("unknown-reference");
    }
    if (state.save.completedIds.includes(session.jobInstanceId)) return reject("already-completed");

    const advance = (patch: Partial<Session>, event: LoggedAction): ActionReceipt => {
      const revision = session.revision + 1;
      if (!Number.isSafeInteger(revision)) return reject("invalid-transition");
      return { ok: true, state: { pending: null, save: { ...state.save, activeSession: {
        ...session, ...patch, revision, actionLog: [...session.actionLog, { revision, action: structuredClone(event) }], result: null,
      } } } };
    };

    switch (action.type) {
      case "attach":
      case "detach":
      case "set-connection":
      case "repair": {
        const updated = editHardware(session, catalog, action);
        if (!updated.ok) return reject(updated.code);
        if (updated.value === session.installed) return { ok: true, state };
        const faults = bindFaults(session, engine.templates);
        if (!faults) return reject("unknown-reference");
        const next = { ...session, installed: updated.value };
        return advance({ installed: next.installed, faultStates: afterHardwareEdit(next, faults) }, action);
      }
      case "set-power":
        return action.power === session.power ? { ok: true, state } : advance({ power: action.power }, action);
      case "run-diagnostic": {
        const input = inputFor(session);
        if (!input) return reject("unknown-reference");
        const outcome = engine.diagnose(input, action);
        if (!outcome.ok) return reject(outcome.code);
        const { evidence, statuses } = outcome.value;
        return advance({
          evidenceLog: [...session.evidenceLog, evidence],
          faultStates: session.faultStates.map((fault, index) => ({ ...fault, status: statuses[index] })),
        }, action);
      }
      case "submit-diagnosis": {
        if (session.mode !== "repair") return reject("invalid-transition");
        const { diagnosis } = action;
        if (diagnosis.evidenceIds.some((id) => !session.evidenceLog.some((item) => item.id === id))) return reject("unknown-reference");
        const normalized = {
          selectedCauses: [...new Set(diagnosis.selectedCauses)].sort(), evidenceIds: [...new Set(diagnosis.evidenceIds)].sort(),
        };
        if (JSON.stringify(session.diagnosis) === JSON.stringify(normalized)) return { ok: true, state };
        return advance({ diagnosis: normalized }, { ...action, diagnosis: normalized });
      }
      case "begin-check":
        if (!sameRevision(session, action.check)) return reject("stale-check");
        if (state.pending) return state.pending.requestId === action.check.requestId
          ? { ok: true, state } : reject("invalid-transition");
        return { ok: true, state: { ...state, pending: { ...action.check } } };
      case "cancel-check":
        if (!state.pending || state.pending.requestId !== action.check.requestId
          || !sameRevision(state.pending, action.check) || !sameRevision(session, action.check)) return reject("stale-check");
        return { ok: true, state: { ...state, pending: null } };
      case "receive-check": {
        if (!canReceiveCheck(state, action)) return reject("stale-check");
        const current = check(state);
        if (!current.ok) return reject(current.code);
        // The response identifies a request. The reducer derives the verdict from its own snapshot.
        return { ok: true, state: { pending: null, save: { ...state.save, activeSession: { ...session, result: current.value } } } };
      }
      case "deliver": {
        if (!sameRevision(session, action)) return reject("stale-check");
        if (state.pending || !session.result?.canDeliver || !sameRevision(session, session.result)) return reject("invalid-transition");
        const current = check(state);
        if (!current.ok || !current.value.canDeliver) return reject("invalid-transition");
        const xp = state.save.xp + current.value.score.totalPoints;
        if (!Number.isSafeInteger(xp)) return reject("invalid-transition");
        return { ok: true, state: { pending: null, save: { ...state.save, xp,
          completedIds: [...state.save.completedIds, session.jobInstanceId], activeSession: { ...session, result: current.value },
        } } };
      }
    }
  };

  return { reduce, check, engine: engine.adapter };
}
