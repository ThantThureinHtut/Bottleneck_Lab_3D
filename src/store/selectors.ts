import type { PublicTicket } from "../domain/mission";
import type { Session } from "../domain/session";
import type { GameState } from "./contracts";

export function selectTicket(mission: PublicTicket): PublicTicket {
  const { id, mode, budgetSen, requirements, customerFacts, workloadProfileId } = mission;
  return { id, mode, budgetSen, requirements, customerFacts, workloadProfileId };
}

// Condition is private simulation truth. Reveal it only through diagnostic evidence.
function publicPart({ instanceId, componentId, slot, connections }: Session["installed"][number]) {
  return {
    instanceId, componentId, slot: { ...slot },
    connections: connections.map(({ id, kind, fromInstanceId }) => ({ id, kind, fromInstanceId })),
  };
}

export function selectWorkspace(state: GameState) {
  const active = state.save.activeSession;
  if (!active) return null;
  const { jobInstanceId, mode, revision, power, installed, initialInstalled, evidenceLog, diagnosis, result, upgradeBaseline } = active;
  return {
    jobInstanceId, mode, revision, power, parts: installed.map(publicPart), initialParts: initialInstalled.map(publicPart),
    evidenceLog, diagnosis, upgradeBaseline,
    result: result?.jobInstanceId === jobInstanceId && result.revision === revision ? result : null,
    checking: state.pending?.jobInstanceId === jobInstanceId && state.pending.revision === revision,
    completed: state.save.completedIds.includes(jobInstanceId),
  };
}
export type WorkspaceView = NonNullable<ReturnType<typeof selectWorkspace>>;
