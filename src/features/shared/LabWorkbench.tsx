"use client";

import { demoBundle } from "../../data";
import { Workbench } from "../../workbench/Workbench";
import { Button, LinkButton } from "../../components/ui/Button";
import type { WorkspaceView } from "../../store/selectors";
import type { GameController, DispatchResult } from "./useGameController";
import { CoachPanel } from "./CoachPanel";

export function LabWorkbench({ controller, workspace, templateId, onReset }: {
  controller: Pick<GameController, "getWorkspace" | "getSubmission" | "reset" | "completed" | "commitWorkbench">; workspace: WorkspaceView; templateId: string; onReset: (receipt: DispatchResult) => void;
}) {
  return (
    <>
      <Workbench catalog={demoBundle.catalog} workspace={workspace}
        getWorkspace={() => controller.getWorkspace() ?? workspace}
        commit={controller.commitWorkbench} readOnly={controller.completed} />
      <div className="my-3 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" onClick={() => onReset(controller.reset())}>Reset job</Button>
        {controller.completed ? <LinkButton href={`/report/${templateId}`} variant="secondary">Open handover report</LinkButton> : null}
      </div>
      <CoachPanel key={workspace.jobInstanceId} workspace={workspace} templateId={templateId}
        getWorkspace={controller.getWorkspace} getSubmission={controller.getSubmission} />
    </>
  );
}
