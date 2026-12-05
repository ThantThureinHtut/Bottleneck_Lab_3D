import type { PublicTicket } from "../domain/mission";
import type { Session } from "../domain/session";
import { observedBoot } from "../engine/faults/diagnostics";
import type { GameState } from "./contracts";

export function selectTicket(mission: PublicTicket): PublicTicket {
  const { id, mode, budgetSen, requirements, customerFacts, workloadProfileId } = mission;
  return { id, mode, budgetSen, requirements, customerFacts, workloadProfileId };
}

// Condition is private simulation truth. Reveal it only through diagnostic evidence.
function publicPart({ instanceId, componentId, slot, connections }: Session["installed"][number], revealConnection: boolean) {
  return {
    instanceId, componentId, slot: { ...slot },
    connections: connections.map(({ id, kind, fromInstanceId, connected }) => ({ id, kind, fromInstanceId, ...(revealConnection ? { connected } : {}) })),
  };
}

export function selectWorkspace(state: GameState) {
  const active = state.save.activeSession;
  if (!active) return null;
  const { jobInstanceId, mode, revision, power, installed, initialInstalled, evidenceLog, diagnosis, result, upgradeBaseline } = active;
  return {
    jobInstanceId, mode, revision, power, parts: installed.map((part) => publicPart(part, mode !== "repair")),
    initialParts: initialInstalled.map((part) => publicPart(part, mode !== "repair")),
    evidenceLog, diagnosis, upgradeBaseline,
    observedBoot: observedBoot(active),
    lastRepairRevision: active.actionLog.findLast(({ action }) => action.type === "repair" || action.type === "attach" || action.type === "detach" || action.type === "set-connection")?.revision ?? null,
    result: result?.jobInstanceId === jobInstanceId && result.revision === revision ? result : null,
    checking: state.pending?.jobInstanceId === jobInstanceId && state.pending.revision === revision,
    completed: state.save.completedIds.includes(jobInstanceId),
  };
}
export type WorkspaceView = NonNullable<ReturnType<typeof selectWorkspace>>;
