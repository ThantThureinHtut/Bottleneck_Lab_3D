import type { CheckResult, WorkloadResult } from "../../domain/result";
import { Badge } from "../../components/ui/Badge";
import { SpecList } from "../../components/ui/PageHeader";
import { formatRatio } from "../../components/ui/format";
import { ResultFindings } from "./ResultFindings";
import { QuotePanel } from "./QuotePanel";

// A Check Result for Repair and Upgrade: boot status, the categorised findings, the
// quote (retained vs purchased), and the simulated workload. When a baseline is given
// (Upgrade), the limiting-ratio delta against the original build is shown so the
// improvement is visible. Every value is read from the engine result; the delta is a
// straight subtraction of two engine-provided ratios, not a recomputed score.
export function LabResult({
  result,
  baseline,
}: {
  result: CheckResult;
  baseline?: WorkloadResult | null;
}) {
  const { workload, bootStatus } = result;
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
          Boot: {bootStatus.status === "stopped" ? `stopped at ${bootStatus.stage.toUpperCase()}` : bootStatus.status}
        </span>
      </div>

      <ResultFindings result={result} />

      <QuotePanel quote={result.quote} />

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Workload <span className="font-normal normal-case text-slate-500">(simulated)</span>
        </h3>
        <SpecList
          rows={[
            { label: "Limiting dimension", value: workload.limitingDimension ?? "—" },
            { label: "Limiting ratio", value: formatRatio(workload.limitingRatio) },
            ...(baseline
              ? [
                  { label: "Baseline ratio", value: formatRatio(baseline.limitingRatio) },
                  { label: "Change", value: <DeltaValue current={workload.limitingRatio} baseline={baseline.limitingRatio} /> },
                ]
              : []),
          ]}
        />
      </div>
    </div>
  );
}

function DeltaValue({ current, baseline }: { current: number | null; baseline: number | null }) {
  if (current === null || baseline === null) return <span className="text-slate-400">—</span>;
  const delta = Math.round((current - baseline) * 100);
  const tone = delta > 0 ? "text-emerald-300" : delta < 0 ? "text-rose-300" : "text-slate-300";
  return <span className={tone}>{delta > 0 ? `+${delta}` : delta} pts</span>;
}
