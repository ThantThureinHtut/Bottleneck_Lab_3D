"use client";

import { Button, IconButton } from "../../components/ui/Button";
import { Icon, type IconName } from "../../components/ui/Icon";
import type { WorkspaceView } from "../../store/selectors";
import type { DiagnosticTool } from "../shared/useGameController";

const tools: { tool: DiagnosticTool; label: string; icon: IconName; hint: string }[] = [
  { tool: "memory", label: "Memory test", icon: "memory", hint: "POST must pass memory" },
  { tool: "storage", label: "Storage check", icon: "drive", hint: "POST must reach storage" },
  { tool: "power", label: "Power check", icon: "bolt", hint: "POST must reach graphics" },
  { tool: "thermal", label: "Thermal check", icon: "heat", hint: "POST must pass" },
  { tool: "workload", label: "Workload run", icon: "activity", hint: "POST must pass" },
];

const stages = [
  { id: "cpu", label: "CPU" }, { id: "dram", label: "Memory" },
  { id: "vga", label: "Graphics" }, { id: "boot", label: "Boot" },
] as const;

export function Diagnostics({ poweredOn, disabled, boot, onRun }: {
  poweredOn: boolean;
  disabled: boolean;
  boot: WorkspaceView["observedBoot"];
  onRun: (tool: DiagnosticTool) => void;
}) {
  const locked = disabled || !poweredOn;
  const stopped = boot.status === "stopped" ? stages.findIndex(({ id }) => id === boot.stage) : -1;

  return (
    <ul className="diagnostic-tools" aria-label="Diagnostic tools">
      <li className="post-console">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-sm font-bold">Startup check</p><p className="finding-caption">Power-on self-test</p></div>
          <Button disabled={locked} onClick={() => onRun("post")}><Icon name="play" size={15} />Run POST</Button>
        </div>
        <ol className="post-stages" aria-label="Startup stages">
          {stages.map(({ id, label }, index) => {
            const state = boot.status === "passed" || (stopped >= 0 && index < stopped) ? "Passed" : index === stopped ? "Stopped" : "Waiting";
            return <li key={id} data-stage={state}><span /><strong>{label}</strong><small>{state}</small></li>;
          })}
        </ol>
        {!poweredOn && <p className="finding-caption">Power on to run tests.</p>}
      </li>
      <li>
        <details className="disclosure">
          <summary>More tests <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <ul className="grid gap-1 px-2 pb-2">
            {tools.map(({ tool, label, icon, hint }) => (
              <li key={tool} className="diagnostic-row">
                <Icon name={icon} size={18} />
                <span><strong className="block text-sm">{label}</strong><small className="finding-caption">{hint}</small></span>
                <IconButton icon="play" label={`Run ${label.toLowerCase()}`} disabled={locked} onClick={() => onRun(tool)} />
              </li>
            ))}
          </ul>
        </details>
      </li>
    </ul>
  );
}
