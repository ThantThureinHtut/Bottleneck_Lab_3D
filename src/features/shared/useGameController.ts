"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  componentId as componentIdSchema, connectionId as connectionIdSchema, instanceId as instanceIdSchema,
  jobId as jobIdSchema, missionId, slotId as slotIdSchema,
} from "../../domain/catalog";
import { diagnosticTool, faultCode, faultTarget, repairAction } from "../../domain/mission";
import { selectWorkspace, type WorkspaceView } from "../../store/selectors";
import { createLabSession } from "./lab-session";
import type { CommitEdit } from "../../workbench/edits";
import type { z } from "zod";

// The one React wrapper around the shared deterministic engine (createGameRuntime). Build
// (T07), Repair and Upgrade (T08) all drive this; there is no second simulation engine.
// The hook only dispatches the frozen contract actions and reads back the public
// workspace projection, which withholds private fault state, seating, connection truth
// and the witness solution. Every verdict, quote and score comes from the engine.

export type DispatchResult = { ok: true } | { ok: false; code: string };
export type DiagnosticTool = z.infer<typeof diagnosticTool>;
export type RepairAction = z.infer<typeof repairAction>;
export type FaultTarget = z.infer<typeof faultTarget>;
export type FaultCode = z.infer<typeof faultCode>;
// The UI supplies plain strings for causes and evidence IDs; the contract parse brands
// and validates them (unknown causes or dangling evidence references are rejected).
export type DiagnosisInput = { selectedCauses: FaultCode[]; evidenceIds: string[] };

export type GameController = {
  workspace: WorkspaceView | null;
  xp: number;
  completed: boolean;
  attach: (input: { instanceId: string; componentId: string; slotId: string; ownerInstanceId: string | null }) => DispatchResult;
  detach: (instanceId: string) => DispatchResult;
  setConnection: (instanceId: string, connectionId: string, connected: boolean) => DispatchResult;
  repair: (operation: RepairAction, target: FaultTarget) => DispatchResult;
  runDiagnostic: (tool: DiagnosticTool, target: FaultTarget | null) => DispatchResult;
  submitDiagnosis: (input: DiagnosisInput) => DispatchResult;
  setPower: (power: "on" | "off") => DispatchResult;
  deliver: (jobInstanceId: string, revision: number) => DispatchResult;
  check: () => void;
  reset: () => DispatchResult;
  getWorkspace: () => WorkspaceView | null;
  getSubmission: ReturnType<typeof createLabSession>["getSubmission"];
  commitWorkbench: CommitEdit;
};

export function useGameController(templateId: string, jobInstanceId: string): GameController {
  const session = useMemo(() => createLabSession(missionId.parse(templateId), jobInstanceId), [templateId, jobInstanceId]);
  const state = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getServerSnapshot);
  const workspace = useMemo(() => selectWorkspace(state), [state]);
  const { dispatch } = session;

  const commitWorkbench = useCallback<CommitEdit>((expected, edit) => {
    const current = session.getWorkspace();
    if (!current || current.jobInstanceId !== expected.jobInstanceId || current.revision !== expected.revision) {
      return { ok: false, message: "The workbench changed. Try the edit again." };
    }
    const receipt = dispatch(edit);
    const next = session.getWorkspace();
    return receipt.ok && next ? { ok: true, workspace: next }
      : { ok: false, message: receipt.ok ? "The workbench is unavailable." : receipt.code.replaceAll("-", " ") };
  }, [dispatch, session]);

  const attach: GameController["attach"] = useCallback((input) => dispatch({
    type: "attach",
    instanceId: instanceIdSchema.parse(input.instanceId),
    componentId: componentIdSchema.parse(input.componentId),
    slot: {
      slotId: slotIdSchema.parse(input.slotId),
      ownerInstanceId: input.ownerInstanceId === null ? null : instanceIdSchema.parse(input.ownerInstanceId),
    },
  }), [dispatch]);

  const detach: GameController["detach"] = useCallback(
    (id) => dispatch({ type: "detach", instanceId: instanceIdSchema.parse(id) }), [dispatch]);

  const setConnection: GameController["setConnection"] = useCallback((id, connection, connected) => dispatch({
    type: "set-connection", instanceId: instanceIdSchema.parse(id),
    connectionId: connectionIdSchema.parse(connection), connected,
  }), [dispatch]);

  const repair: GameController["repair"] = useCallback(
    (operation, target) => dispatch({ type: "repair", operation, target }), [dispatch]);

  const runDiagnostic: GameController["runDiagnostic"] = useCallback(
    (tool, target) => dispatch({ type: "run-diagnostic", tool, target }), [dispatch]);

  const submitDiagnosis: GameController["submitDiagnosis"] = useCallback(
    (input) => dispatch({ type: "submit-diagnosis", diagnosis: input }), [dispatch]);

  const setPower: GameController["setPower"] = useCallback(
    (power) => dispatch({ type: "set-power", power }), [dispatch]);

  const deliver: GameController["deliver"] = useCallback((job, revision) => dispatch({
    type: "deliver", jobInstanceId: jobIdSchema.parse(job), revision,
  }), [dispatch]);

  return {
    workspace, xp: state.save.xp, completed: workspace?.completed ?? false,
    attach, detach, setConnection, repair, runDiagnostic, submitDiagnosis, setPower, deliver,
    check: session.check, reset: session.reset, getWorkspace: session.getWorkspace,
    getSubmission: session.getSubmission, commitWorkbench,
  };
}
