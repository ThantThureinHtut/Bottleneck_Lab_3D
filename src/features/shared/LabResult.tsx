import type { CheckResult, WorkloadResult } from "../../domain/result";
import { Badge } from "../../components/ui/Badge";
import { Icon } from "../../components/ui/Icon";
import { formatRatio, formatSen } from "../../components/ui/format";
import { ResultFindings } from "./ResultFindings";
import { QuotePanel } from "./QuotePanel";

export function LabResult({ result, baseline }: { result: CheckResult; baseline?: WorkloadResult | null }) {
  const { workload, bootStatus, quote } = result;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={result.canDeliver ? "success" : "danger"}>{result.canDeliver ? "Ready to deliver" : "Not deliverable"}</Badge>
        {bootStatus.status !== "not-tested" && (
          <span className="finding-caption">{bootStatus.status === "passed" ? "POST passed" : `POST stopped at ${bootStatus.stage.toUpperCase()}`}</span>
        )}
      </div>
      <div className="baseline-metrics">
        <div>
          <span>Workload (simulated)</span><strong>{formatRatio(workload.limitingRatio)}</strong>
          {baseline && <div className="finding-caption">Baseline ratio {formatRatio(baseline.limitingRatio)} <DeltaValue current={workload.limitingRatio} baseline={baseline.limitingRatio} /></div>}
        </div>
        <div>
          <span>Quote (demo)</span><strong>{formatSen(quote.totalSen)}</strong>
          <p className={quote.remainingSen < 0 ? "text-xs text-rose-300" : "finding-caption"}>
            {formatSen(Math.abs(quote.remainingSen))} {quote.remainingSen < 0 ? "over budget" : "left in budget"}
          </p>
        </div>
      </div>
      <ResultFindings result={result} />
      <details className="disclosure">
        <summary>Quote breakdown <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
        <div className="px-3 pb-3"><QuotePanel quote={quote} /></div>
      </details>
    </div>
  );
}

function DeltaValue({ current, baseline }: { current: number | null; baseline: number | null }) {
  if (current === null || baseline === null) return null;
  const delta = Math.round((current - baseline) * 100);
  const tone = delta > 0 ? "text-emerald-300" : delta < 0 ? "text-rose-300" : "text-slate-300";
  return <strong className={`!text-xs ${tone}`}>{delta > 0 ? "+" : ""}{delta} pts</strong>;
}
