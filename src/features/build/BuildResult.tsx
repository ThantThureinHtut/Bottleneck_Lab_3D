import type { CheckResult } from "../../domain/result";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { SpecList } from "../../components/ui/PageHeader";
import { formatSen, formatRatio } from "../../components/ui/format";
import { componentSpec } from "./bench";
import { findingGuidance, severityLabel } from "./findings";

// The actionable Check Result report. Pass/fail is shown separately from warnings, each
// finding carries engine evidence plus a next step, and the quote lists every charged
// part. Every value is read from the engine's CheckResult; nothing is recomputed here
// (.kiro/steering/ui.md: results derive from the engine, never recompute in JSX).

const SEVERITY_TONE: Record<string, BadgeTone> = {
  blocking: "danger",
  warning: "warning",
  info: "neutral",
};

export function BuildResult({ result }: { result: CheckResult }) {
  const { quote, workload, findings } = result;
  const blocking = findings.filter((finding) => finding.severity === "blocking");
  const advisory = findings.filter((finding) => finding.severity !== "blocking");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {result.canDeliver ? (
          <Badge tone="success">Ready to deliver</Badge>
        ) : (
          <Badge tone="danger">Not deliverable</Badge>
        )}
        <span className="text-xs text-slate-400">Revision {result.revision}</span>
        <span className="text-xs text-slate-500">
          Boot: {result.bootStatus.status === "stopped"
            ? `stopped at ${result.bootStatus.stage.toUpperCase()}`
            : result.bootStatus.status}
        </span>
      </div>

      <FindingGroup
        title="Must fix"
        emptyLabel="No blocking compatibility, power or budget issues."
        findings={blocking}
      />
      <FindingGroup
        title="Advisories"
        emptyLabel="No warnings."
        findings={advisory}
        hideWhenEmpty
      />

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Quote</h3>
        <ul className="mb-2 flex flex-col gap-1 text-xs text-slate-300" aria-label="Quote line items">
          {quote.parts.map((line) => {
            const spec = componentSpec(line.componentId);
            return (
              <li key={line.instanceId} className="flex justify-between gap-2">
                <span>{spec?.name ?? line.componentId}</span>
                <span className={line.charge === "retained" ? "text-slate-500" : "text-slate-200"}>
                  {line.charge === "retained" ? "retained (RM0.00)" : formatSen(line.amountSen)}
                </span>
              </li>
            );
          })}
        </ul>
        <SpecList
          rows={[
            { label: "Parts", value: formatSen(quote.totalSen - quote.labourSen) },
            { label: "Labour", value: formatSen(quote.labourSen) },
            { label: "Total", value: formatSen(quote.totalSen) },
            { label: "Budget", value: formatSen(quote.budgetSen) },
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
            { label: "Limiting dimension", value: workload.limitingDimension ?? "—" },
            { label: "Limiting ratio", value: formatRatio(workload.limitingRatio) },
          ]}
        />
      </div>
    </div>
  );
}

function FindingGroup({
  title,
  emptyLabel,
  findings,
  hideWhenEmpty = false,
}: {
  title: string;
  emptyLabel: string;
  findings: CheckResult["findings"];
  hideWhenEmpty?: boolean;
}) {
  if (findings.length === 0 && hideWhenEmpty) return null;
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</h3>
      {findings.length === 0 ? (
        <p className="text-sm text-slate-300">{emptyLabel}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {findings.map((finding, index) => (
            <li
              key={`${finding.code}-${index}`}
              className="rounded border border-slate-700/70 bg-slate-950/40 p-2 text-sm text-slate-200"
            >
              <div className="flex items-center gap-2">
                <Badge tone={SEVERITY_TONE[finding.severity]}>{severityLabel(finding.severity)}</Badge>
                <span className="font-mono text-xs text-slate-400">{finding.code}</span>
              </div>
              <p className="mt-1 text-sm text-slate-200">{findingGuidance(finding.code)}</p>
              {finding.partIds.length > 0 ? (
                <p className="mt-0.5 text-xs text-slate-500">Parts: {finding.partIds.join(", ")}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
