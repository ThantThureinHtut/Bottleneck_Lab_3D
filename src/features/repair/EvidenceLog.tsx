import type { WorkspaceView } from "../../store/selectors";
import type { DiagnosticEvidence } from "../../domain/mission";
import { Badge } from "../../components/ui/Badge";
import { Icon } from "../../components/ui/Icon";
import { kindLabel } from "../../components/ui/format";
import { componentSpec } from "../shared/catalog-lookup";
import { evidenceLine, outcomeTone } from "../shared/diagnostics-copy";

const toolNames = {
  inspect: "Inspection", post: "POST", memory: "Memory test", storage: "Storage check",
  power: "Power check", thermal: "Thermal check", workload: "Workload run",
} satisfies Record<DiagnosticEvidence["tool"], string>;

export function evidenceLabel(entry: DiagnosticEvidence, parts: WorkspaceView["parts"]) {
  const kinds = entry.partIds.flatMap((id) => {
    const part = parts.find(({ instanceId }) => instanceId === id);
    const spec = part ? componentSpec(part.componentId) : null;
    return spec ? [kindLabel(spec.kind)] : [id];
  });
  return [toolNames[entry.tool], ...new Set(kinds)].join(" · ");
}

export function EvidenceLog({ evidence, parts }: { evidence: WorkspaceView["evidenceLog"]; parts: WorkspaceView["parts"] }) {
  const latest = evidence.at(-1);
  if (!latest) return <p className="finding-caption">Run POST or inspect a part to collect a clue.</p>;
  return (
    <>
      <ol aria-label="Diagnostic evidence log">
        <EvidenceItem entry={latest} parts={parts} />
      </ol>
      {evidence.length > 1 && (
        <details className="disclosure mt-2">
          <summary>Earlier clues ({evidence.length - 1})<span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <ol className="grid max-h-56 gap-2 overflow-auto px-2 pb-2" aria-label="Earlier diagnostic evidence">
            {evidence.slice(0, -1).reverse().map((entry) => <EvidenceItem key={entry.id} entry={entry} parts={parts} />)}
          </ol>
        </details>
      )}
    </>
  );
}

function EvidenceItem({ entry, parts }: { entry: DiagnosticEvidence; parts: WorkspaceView["parts"] }) {
  return (
    <li className="rounded-lg bg-slate-950 px-2.5 py-2">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-medium text-slate-300">{evidenceLabel(entry, parts)}</span>
        <Badge tone={outcomeTone(entry.outcome)}>{entry.outcome}</Badge>
      </div>
      <p className="mt-1 text-sm">{evidenceLine(entry)}</p>
    </li>
  );
}
