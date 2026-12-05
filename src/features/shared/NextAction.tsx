"use client";

import type { WorkspaceView } from "../../store/selectors";

// A plain-English guide shown at the top of every lab. It reads the real public
// workspace projection and tells the player which step they are on and what to do next.
// It never decides hardware, price, pass/fail or XP; those come from the engine. It only
// summarises visible state (parts on the bench, power, evidence, diagnosis, the last
// Check Result) into one short instruction, so a first-time player always knows the
// next click.

type Step = { key: string; label: string };

const STEPS: Record<WorkspaceView["mode"], Step[]> = {
  build: [
    { key: "read", label: "Read the order" },
    { key: "pick", label: "Pick parts" },
    { key: "install", label: "Install & connect" },
    { key: "check", label: "Check the PC" },
    { key: "handover", label: "Hand over" },
  ],
  repair: [
    { key: "read", label: "Read symptoms" },
    { key: "diagnose", label: "Power on & test" },
    { key: "repair", label: "Power off & fix" },
    { key: "submit", label: "Submit diagnosis" },
    { key: "handover", label: "Check & hand over" },
  ],
  upgrade: [
    { key: "read", label: "Read the target" },
    { key: "inspect", label: "Inspect the PC" },
    { key: "install", label: "Swap parts" },
    { key: "check", label: "Compare & price" },
    { key: "handover", label: "Hand over" },
  ],
};

// The expected component kinds a finished Build needs, used only to word a friendly hint
// about what is still missing. The engine remains the authority on completeness.
const BUILD_KINDS: { kind: string; label: string }[] = [
  { kind: "case", label: "a case" },
  { kind: "motherboard", label: "a motherboard" },
  { kind: "cpu", label: "a CPU" },
  { kind: "cooler", label: "a cooler" },
  { kind: "ram", label: "memory" },
  { kind: "storage", label: "storage" },
  { kind: "psu", label: "a power supply" },
  { kind: "gpu", label: "a graphics card" },
];

function kindOf(componentId: string): string {
  // Instance component IDs are prefixed with their kind in this catalog
  // (for example "cpu-am4", "board-...", "gpu-...").
  const prefix = componentId.split("-")[0];
  if (prefix === "board") return "motherboard";
  return prefix;
}

type Guide = { stepKey: string; message: string };

function buildGuide(workspace: WorkspaceView): Guide {
  const result = workspace.result;
  if (workspace.completed) return { stepKey: "handover", message: "Done. This PC is handed over to the customer." };
  if (result?.canDeliver) return { stepKey: "handover", message: "The PC passed every check. Press Hand over to finish the job." };
  if (result) {
    const blocking = result.findings.filter((f) => f.severity === "blocking").length;
    if (blocking > 0) {
      return { stepKey: "install", message: `The check found ${blocking} problem${blocking === 1 ? "" : "s"} to fix. Read the red findings below, power off, then change the parts.` };
    }
    return { stepKey: "check", message: "Fix the remaining findings below, then run Check the PC again." };
  }
  if (workspace.power === "on") return { stepKey: "install", message: "Power the bench off before you change any parts." };
  if (workspace.parts.length === 0) return { stepKey: "pick", message: "The bench is empty. Pick a case from Inventory on the right and press Install." };
  const present = new Set(workspace.parts.map((p) => kindOf(p.componentId)));
  const missing = BUILD_KINDS.filter(({ kind }) => !present.has(kind)).map(({ label }) => label);
  if (missing.length > 0) {
    const list = missing.length > 2 ? `${missing.slice(0, 2).join(", ")} and more` : missing.join(" and ");
    return { stepKey: "install", message: `Still to add: ${list}. Install parts from Inventory, then connect the power cables.` };
  }
  return { stepKey: "check", message: "All the main parts are in. Connect the power cables, then press Check the PC." };
}

function repairGuide(workspace: WorkspaceView): Guide {
  const result = workspace.result;
  if (workspace.completed) return { stepKey: "handover", message: "Done. The repaired PC is handed over to the customer." };
  if (result?.canDeliver) return { stepKey: "handover", message: "The repair passed. Press Hand over to finish the job." };
  if (result) return { stepKey: "repair", message: "The check still fails. Read the findings below, power off, and fix the fault before checking again." };
  const ranTest = workspace.evidenceLog.length > 0;
  const hasDiagnosis = workspace.diagnosis !== null;
  if (workspace.power === "on") {
    return { stepKey: "diagnose", message: ranTest
      ? "Tests are running. When you know the fault, power off to repair it."
      : "The PC is on. Run POST and the tests on the right to gather evidence." };
  }
  if (!ranTest) return { stepKey: "diagnose", message: "Power the PC on, then run POST to see where it stops." };
  if (!hasDiagnosis) return { stepKey: "repair", message: "Power off and fix the fault (reseat, reconnect, remount or replace). Then submit your diagnosis." };
  return { stepKey: "submit", message: "Diagnosis submitted. Press Check Result to confirm the repair, then hand over." };
}

function upgradeGuide(workspace: WorkspaceView): Guide {
  const result = workspace.result;
  if (workspace.completed) return { stepKey: "handover", message: "Done. The upgraded PC is handed over to the customer." };
  if (result?.canDeliver) return { stepKey: "handover", message: "The upgrade beats the target and fits the budget. Press Hand over to finish." };
  if (result) {
    const overBudget = result.quote.remainingSen < 0;
    return { stepKey: "install", message: overBudget
      ? "The quote is over budget. Keep more original parts or pick cheaper replacements, then check again."
      : "The target is not met yet. Swap in a stronger part, then run Check Result again." };
  }
  if (workspace.power === "on") return { stepKey: "install", message: "Power the machine off before you swap any parts." };
  const changed = workspace.parts.some((p) => !workspace.initialParts.some((o) => o.instanceId === p.instanceId));
  if (!changed) return { stepKey: "inspect", message: "Inspect the current parts and baseline, then remove the part you want to replace." };
  return { stepKey: "check", message: "A new part is installed. Connect its power if needed, then press Check Result to compare." };
}

function guideFor(workspace: WorkspaceView): Guide {
  if (workspace.mode === "repair") return repairGuide(workspace);
  if (workspace.mode === "upgrade") return upgradeGuide(workspace);
  return buildGuide(workspace);
}

export function NextAction({ workspace }: { workspace: WorkspaceView }) {
  const steps = STEPS[workspace.mode];
  const guide = guideFor(workspace);
  const activeIndex = Math.max(0, steps.findIndex((step) => step.key === guide.stepKey));

  return (
    <section
      aria-label="What to do next"
      className="rounded-md border border-sky-800/60 bg-sky-950/30 p-3"
    >
      <ol className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1" aria-label="Job steps">
        {steps.map((step, index) => {
          const state = index < activeIndex ? "done" : index === activeIndex ? "current" : "upcoming";
          return (
            <li key={step.key} className="flex items-center gap-2">
              <span
                aria-current={state === "current" ? "step" : undefined}
                className={
                  state === "current"
                    ? "rounded-full bg-sky-600 px-2 py-0.5 text-xs font-semibold text-white"
                    : state === "done"
                      ? "rounded-full bg-emerald-900/60 px-2 py-0.5 text-xs font-medium text-emerald-200"
                      : "rounded-full bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-400"
                }
              >
                {state === "done" ? "✓ " : `${index + 1}. `}
                {step.label}
              </span>
              {index < steps.length - 1 ? <span aria-hidden className="text-slate-600">›</span> : null}
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-slate-100" role="status" aria-live="polite">
        <span className="font-semibold text-sky-300">Next: </span>
        {guide.message}
      </p>
    </section>
  );
}
