import type { CheckResult } from "../../domain/result";
import { Badge, type BadgeTone } from "./Badge";
import { SpecList } from "./PageHeader";
import { formatSen, formatRatio } from "./format";

// Renders an engine-produced CheckResult. Values are read straight from the result;
// nothing is recomputed in JSX (.kiro/steering/ui.md). Pass/fail is shown separately
// from warnings, with the quote and limiting workload dimension.
const SEVERITY_TONE: Record<string, BadgeTone> = {
  blocking: "danger",
  warning: "warning",
  info: "neutral",
};

export function CheckResultPanel({ result }: { result: CheckResult }) {
  const { quote, workload } = result;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        {result.canDeliver ? (
          <Badge tone="success">Ready to deliver</Badge>
        ) : (
          <Badge tone="danger">Not deliverable</Badge>
        )}
        <span className="text-xs text-slate-400">Revision {result.revision}</span>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Findings
        </h3>
        {result.findings.length === 0 ? (
          <p className="text-sm text-slate-300">No compatibility or budget issues.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {result.findings.map((finding, index) => (
              <li
                key={`${finding.code}-${index}`}
                className="flex items-start gap-2 text-sm text-slate-200"
              >
                <Badge tone={SEVERITY_TONE[finding.severity]}>{finding.severity}</Badge>
                <span className="font-mono text-xs text-slate-400">{finding.code}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Quote
        </h3>
        <SpecList
          rows={[
            { label: "Parts", value: formatSen(quote.totalSen - quote.labourSen) },
            { label: "Labour", value: formatSen(quote.labourSen) },
            { label: "Total", value: formatSen(quote.totalSen) },
            {
              label: "Remaining",
              value: (
                <span className={quote.remainingSen < 0 ? "text-rose-300" : "text-emerald-300"}>
                  {formatSen(quote.remainingSen)}
                </span>
              ),
            },
          ]}
        />
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Workload <span className="font-normal normal-case text-slate-500">(simulated)</span>
        </h3>
        <SpecList
          rows={[
            {
              label: "Limiting dimension",
              value: workload.limitingDimension ?? "—",
            },
            { label: "Limiting ratio", value: formatRatio(workload.limitingRatio) },
          ]}
        />
      </div>
    </div>
  );
}
