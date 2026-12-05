import { demoBundle } from "../../data";
import { jobId, requestId } from "../../domain/catalog";
import type { PublicTicket } from "../../domain/mission";
import type { SaveDataV1, Session } from "../../domain/session";
import { gameAction, type GameAction, type GameState } from "../../store/contracts";
import { createGameRuntime, emptyGame } from "../../store/reducer";
import { selectWorkspace } from "../../store/selectors";
import { loadSave, persistSave } from "../report/persistence";

const runtime = createGameRuntime(demoBundle);
const freshJob = () => jobId.parse(`job-${globalThis.crypto.randomUUID()}`);

function restoreMatches(session: Session, templateId: PublicTicket["id"]) {
  const mission = demoBundle.missions.find(({ id }) => id === templateId);
  return session.templateId === templateId && mission !== undefined
    && session.faultStates.length === mission.faults.length
    && session.faultStates.every((fault) => mission.faults.some(({ id, templateId }) => id === fault.id && templateId === fault.templateId));
}

export function createLabSession(
  templateId: PublicTicket["id"], initialId: string,
  storage = { load: loadSave, persist: persistSave, freshJob },
) {
  function open(save?: SaveDataV1) {
    const base = emptyGame();
    if (save) base.save = { ...save, activeSession: null };
    const defaultId = jobId.parse(initialId);
    const instanceId = base.save.completedIds.includes(defaultId) ? storage.freshJob() : defaultId;
    const opened = runtime.reduce(base, { type: "accept-job", templateId, jobInstanceId: instanceId, seed: 1 });
    return opened.state;
  }

  const serverState = open();
  let state = serverState;
  let hydrated = false;
  let sequence = 0;
  const listeners = new Set<() => void>();

  function publish(next: GameState) {
    if (next === state) return;
    const saveChanged = state.save !== next.save;
    state = next;
    if (hydrated && saveChanged) storage.persist(next.save);
    listeners.forEach((notify) => notify());
  }

  function hydrate() {
    if (hydrated) return;
    hydrated = true;
    const existing = storage.load();
    const saved = existing.ok ? existing.save : undefined;
    const session = saved?.activeSession;
    if (saved && session && restoreMatches(session, templateId)) {
      state = { save: saved, pending: null };
    } else {
      state = open(saved);
      storage.persist(state.save);
    }
  }

  function dispatch(input: unknown) {
    hydrate();
    const parsed = gameAction.safeParse(input);
    if (!parsed.success) return { ok: false, code: "invalid-transition" } as const;
    const receipt = runtime.reduce(state, parsed.data);
    if (!receipt.ok) return { ok: false, code: receipt.code } as const;
    publish(receipt.state);
    return { ok: true } as const;
  }

  function reset() {
    return dispatch({ type: "reset-job", jobInstanceId: storage.freshJob() });
  }

  function check() {
    hydrate();
    const session = state.save.activeSession;
    if (!session) return;
    const request = requestId.parse(`check-${session.revision}-${++sequence}`);
    const check = { jobInstanceId: session.jobInstanceId, revision: session.revision, requestId: request };
    const begun = runtime.reduce(state, { type: "begin-check", check });
    if (!begun.ok) return;
    const evaluated = runtime.check(begun.state);
    if (!evaluated.ok) return;
    const action: GameAction = { type: "receive-check", requestId: request, result: evaluated.value };
    const received = runtime.reduce(begun.state, action);
    if (received.ok) publish(received.state);
  }

  return {
    getSnapshot: () => state,
    getServerSnapshot: () => serverState,
    subscribe(notify: () => void) {
      hydrate();
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    getWorkspace: () => selectWorkspace(state),
    getSubmission() {
      const session = state.save.activeSession;
      return session?.result ? { seed: session.seed, edits: session.actionLog.map(({ action }) => action) } : null;
    },
    dispatch, reset, check,
  };
}
