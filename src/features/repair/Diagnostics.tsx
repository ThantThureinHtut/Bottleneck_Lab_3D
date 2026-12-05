"use client";

import { Button } from "../../components/ui/Button";
import type { DiagnosticTool } from "../shared/useGameController";

// Diagnostic tools. POST and workload scan the whole system (no target); the per-part
// checks (memory, storage, power, thermal) and inspect run against the current build.
// The engine applies each tool's prerequisites and powered-on requirement; the UI only
// dispatches the request and surfaces the resulting evidence. No instant answer: the
// technician must actually run the checks (docs/UX.md).

const SYSTEM_TOOLS: { tool: DiagnosticTool; label: string; hint: string }[] = [
  { tool: "post", label: "Run POST", hint: "Power-on self test (CPU → DRAM → VGA → BOOT)" },
  { tool: "memory", label: "Memory test", hint: "Needs POST past DRAM" },
  { tool: "storage", label: "Storage check", hint: "Needs POST to reach BOOT" },
  { tool: "power", label: "Power check", hint: "Needs POST to reach VGA" },
  { tool: "thermal", label: "Thermal check", hint: "Needs POST to pass" },
  { tool: "workload", label: "Workload run", hint: "Needs POST to pass" },
];

export function Diagnostics({
  poweredOn,
  disabled,
  onRun,
}: {
  poweredOn: boolean;
  disabled: boolean;
  onRun: (tool: DiagnosticTool) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-slate-400">
        {poweredOn
          ? "System is powered on. Run tests to gather evidence."
          : "Power the system on to run POST and the active tests. Inspection works with power off."}
      </p>
      <ul className="flex flex-col gap-1" aria-label="Diagnostic tools">
        {SYSTEM_TOOLS.map(({ tool, label, hint }) => (
          <li key={tool} className="flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300">
              {label}
              <span className="ml-1 text-slate-500">· {hint}</span>
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={disabled || !poweredOn}
              onClick={() => onRun(tool)}
            >
              Run
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
