"use client";

import { useGameController, type GameController } from "../shared/useGameController";
import type { WorkspaceView } from "../../store/selectors";

// The Build Lab drives the shared deterministic engine through the common controller
// (src/features/shared/useGameController → createGameRuntime). It never reimplements any
// compatibility, quote or scoring rule (docs/DOMAIN.md, tasks.md T07 "Do not implement
// own rules"). The build view exposes only the actions a Build job uses; the underlying
// public projection withholds the witness solution so no optimal build leaks.

export type BuildController = {
  workspace: WorkspaceView | null;
  xp: number;
  completed: boolean;
  attach: GameController["attach"];
  detach: GameController["detach"];
  setConnection: GameController["setConnection"];
  setPower: GameController["setPower"];
  deliver: GameController["deliver"];
  check: () => void;
  reset: GameController["reset"];
  getWorkspace: GameController["getWorkspace"];
  getSubmission: GameController["getSubmission"];
  commitWorkbench: GameController["commitWorkbench"];
};

export function useBuildController(templateId: string, jobInstanceId: string): BuildController {
  return useGameController(templateId, jobInstanceId);
}
