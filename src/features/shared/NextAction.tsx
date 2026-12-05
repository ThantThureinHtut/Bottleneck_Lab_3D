import type { WorkspaceView } from "../../store/selectors";
import { Icon, type IconName } from "../../components/ui/Icon";
import { componentSpec } from "./catalog-lookup";

const steps = {
  build: [
    { label: "Install", icon: "plus" }, { label: "Connect", icon: "plug" },
    { label: "Check", icon: "activity" }, { label: "Hand over", icon: "trophy" },
  ],
  repair: [
    { label: "Test", icon: "activity" }, { label: "Repair", icon: "wrench" },
    { label: "Diagnose", icon: "report" }, { label: "Hand over", icon: "trophy" },
  ],
  upgrade: [
    { label: "Inspect", icon: "scan" }, { label: "Swap", icon: "compare" },
    { label: "Check", icon: "activity" }, { label: "Hand over", icon: "trophy" },
  ],
} satisfies Record<WorkspaceView["mode"], { label: string; icon: IconName }[]>;

function next(workspace: WorkspaceView, needsGpu: boolean): { step: number; text: string } {
  const { completed, result, parts, power } = workspace;
  if (completed) return { step: 3, text: "Job complete. Open the service report to review your work." };
  if (result?.canDeliver) return { step: 3, text: "Check passed. Hand over the PC to finish the job." };

  if (workspace.mode === "repair") {
    const lastFailure = workspace.evidenceLog.findLast(({ outcome }) => outcome === "fail");
    const needsRepair = lastFailure && lastFailure.revision > (workspace.lastRepairRevision ?? -1);
    if (result) return { step: 1, text: "Review Must fix in the result, then check again." };
    if (needsRepair && (workspace.observedBoot.status !== "passed" || lastFailure.tool !== "post")) return {
      step: 1, text: power === "on" ? "Read the latest clue, then power off before making a repair." : "Inspect or repair the part named in the latest clue.",
    };
    if (workspace.observedBoot.status === "passed") return workspace.diagnosis
      ? { step: 3, text: "Run Check Result to verify the repair." }
      : { step: 2, text: "POST passed. Run a test for the customer’s symptom, then submit your diagnosis." };
    if (workspace.observedBoot.status === "stopped") return { step: 1, text: "Read the latest clue, then power off before making a repair." };
    return { step: 0, text: power === "on" ? "Run POST to check how far the PC starts." : "Power on, then run POST." };
  }

  if (result) return { step: 2, text: "Review Must fix in the result, then check the PC again." };
  if (power === "on") return { step: 0, text: "Power off before changing parts or cables." };
  if (workspace.mode === "build") {
    if (!parts.length) return { step: 0, text: "Start with a case from Parts inventory." };
    const kinds = new Set(parts.map(({ componentId }) => componentSpec(componentId)?.kind));
    if (kinds.size - Number(!needsGpu && kinds.has("gpu")) < (needsGpu ? 8 : 7)) return { step: 0, text: "Choose another part. The inventory shows where it can go." };
  } else {
    const installed = parts.some(({ instanceId }) => !workspace.initialParts.some((part) => part.instanceId === instanceId));
    if (!installed) return parts.length < workspace.initialParts.length
      ? { step: 1, text: "Choose a replacement for the open slot." }
      : { step: 0, text: "Inspect the current parts and compare them to the workload target." };
  }
  if (parts.some(({ connections }) => connections.some(({ connected }) => !connected))) {
    return { step: workspace.mode === "build" ? 1 : 2, text: "Connect the unplugged power cables below the bench." };
  }
  return { step: 2, text: "Run Check Result to see how the PC meets the job targets." };
}

export function NextAction({ workspace, needsGpu }: { workspace: WorkspaceView; needsGpu: boolean }) {
  const guide = next(workspace, needsGpu);
  return (
    <section className="ui-panel lab-progress" aria-label="What to do next">
      <ol className="lab-steps" aria-label="Job steps">
        {steps[workspace.mode].map(({ label, icon }, index) => {
          const done = workspace.completed || index < guide.step;
          return <li key={label} className="lab-step" data-done={done || undefined}
            aria-current={!done && index === guide.step ? "step" : undefined}>
            <Icon name={done ? "check" : icon} size={15} />{label}
          </li>;
        })}
      </ol>
      <p className="next-line" role="status"><Icon name="arrow" size={17} />{guide.text}</p>
    </section>
  );
}
