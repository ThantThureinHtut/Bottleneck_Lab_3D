import { z } from "zod";
import { jobId, missionId, requestId, uint } from "../domain/catalog";
import { checkIdentity } from "../domain/mission";
import { actionErrorCode, checkResult } from "../domain/result";
import { type SaveDataV1, workspaceEdits } from "../domain/session";

export const pendingCheck = z.strictObject({ ...checkIdentity.shape, requestId });
export type GameState = { save: SaveDataV1; pending: z.infer<typeof pendingCheck> | null };

export const gameAction = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("accept-job"), templateId: missionId, jobInstanceId: jobId, seed: uint }),
  z.strictObject({ type: z.literal("reset-job"), jobInstanceId: jobId }),
  ...workspaceEdits,
  z.strictObject({ type: z.literal("begin-check"), check: pendingCheck }),
  z.strictObject({ type: z.literal("receive-check"), requestId, result: checkResult }),
  z.strictObject({ type: z.literal("cancel-check"), check: pendingCheck }),
  z.strictObject({ type: z.literal("deliver"), ...checkIdentity.shape }),
]);
export type GameAction = z.infer<typeof gameAction>;
export type ActionReceipt =
  | { ok: true; state: GameState }
  | { ok: false; state: GameState; code: z.infer<typeof actionErrorCode> };
export type GameReducer = (state: GameState, action: GameAction) => ActionReceipt;

// A response can outlive a cancellation, an edit, or a switch to a different job.
export function canReceiveCheck(state: GameState, action: Extract<GameAction, { type: "receive-check" }>): boolean {
  const { pending, save: { activeSession } } = state;
  const { requestId, result } = action;
  return pending !== null && activeSession !== null &&
    pending.requestId === requestId &&
    pending.jobInstanceId === result.jobInstanceId && pending.revision === result.revision &&
    activeSession.jobInstanceId === result.jobInstanceId && activeSession.revision === result.revision;
}
