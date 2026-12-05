"use client";

import type { WorkspaceView } from "../../store/selectors";
import { Badge } from "../../components/ui/Badge";
import { evidenceLine, outcomeTone } from "../shared/diagnostics-copy";

// The diagnostic evidence log, newest last, read from the public workspace projection.
// Each entry is one engine-produced observation (tool, outcome, message, affected parts);
// the UI adds no interpretation of its own. Evidence IDs are shown so the technician can
// cite specific findings in the diagnosis.
export function EvidenceLog({ evidence }: { evidence: WorkspaceView["evidenceLog"] }) {
  if (evidence.length === 0) {
    return (
      <p role="status" className="text-sm text-slate-400">
        No diagnostics run yet. Power on and run POST to start gathering evidence.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-2" aria-label="Diagnostic evidence log">
      {evidence.map((entry) => (
        <li key={entry.id} className="rounded border border-slate-700/70 bg-slate-950/40 p-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={outcomeTone(entry.outcome)}>{entry.outcome}</Badge>
            <span className="font-mono text-xs text-slate-400">{entry.tool}</span>
            <span className="ml-auto font-mono text-[11px] text-slate-600">{entry.id}</span>
          </div>
          <p className="mt-1 text-slate-200">{evidenceLine(entry)}</p>
          {entry.partIds.length > 0 ? (
            <p className="mt-0.5 text-xs text-slate-500">Parts: {entry.partIds.join(", ")}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
