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
      <p className={`rounded-md border px-2.5 py-1.5 text-xs ${poweredOn ? "border-emerald-800/60 bg-emerald-950/30 text-emerald-200" : "border-amber-800/60 bg-amber-950/30 text-amber-200"}`}>
        {poweredOn ? "Powered on — tests are ready." : "Power on the machine to run these tests."}
      </p>
      <ul className="flex flex-col gap-1.5" aria-label="Diagnostic tools">
        {SYSTEM_TOOLS.map(({ tool, label, hint }) => {
          const locked = disabled || !poweredOn;
          return (
            <li key={tool} className="flex items-center justify-between gap-3 rounded-md border border-slate-800 bg-slate-900/40 px-2.5 py-2">
              <span className="min-w-0">
                <span className="block text-sm text-slate-100">{label}</span>
                <span className="block text-[11px] text-slate-500" title={hint}>{hint}</span>
              </span>
              <Button type="button" variant="secondary" disabled={locked} onClick={() => onRun(tool)}>
                Run
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
