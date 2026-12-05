import type { CheckResult, WorkloadResult } from "../../domain/result";
import { Icon } from "../../components/ui/Icon";
import { ScoreBreakdown } from "../../components/ui/ScoreBreakdown";
import { formatRatio, formatSen } from "../../components/ui/format";
import { QuotePanel } from "../shared/QuotePanel";
import { ResultFindings } from "../shared/ResultFindings";
import { levelForXp } from "./levels";

export function HandoverReport({ result, mode, baseline, xpAfter }: {
  result: CheckResult; mode: "build" | "repair" | "upgrade"; baseline?: WorkloadResult | null; xpAfter: number;
}) {
  const { workload, bootStatus, score, quote } = result;
  const progress = levelForXp(xpAfter);

  return (
    <div className="report-layout">
      <section className="ui-panel report-award" aria-labelledby="award-heading">
        <span className="icon-tile"><Icon name="trophy" size={23} /></span>
        <div>
          <h2 id="award-heading">Job delivered</h2>
          <p className="finding-caption">Technician level {progress.level}</p>
        </div>
        <strong>+{score.totalPoints} XP</strong>
        <label className="col-span-full grid gap-1 text-xs text-slate-300">
          Progress to next level · {progress.xpIntoLevel} / {progress.xpForLevel} XP
          <progress value={progress.xpIntoLevel} max={progress.xpForLevel} />
        </label>
      </section>
      <section className="ui-panel lab-section"><ScoreBreakdown score={score} mode={mode} /></section>
      <section className="ui-panel lab-section" aria-label="Job totals">
        <h3 className="panel-heading mb-2"><Icon name="report" size={18} />Job totals</h3>
        <div className="baseline-metrics">
          <div><span>Quote (demo pricing)</span><strong>{formatSen(quote.totalSen)}</strong></div>
          <div>
            <span>Workload (simulated)</span><strong>{formatRatio(workload.limitingRatio)}</strong>
            {baseline && <span>Before {formatRatio(baseline.limitingRatio)}</span>}
          </div>
        </div>
        {bootStatus.status === "passed" && <p className="mt-2 finding-caption">POST passed</p>}
      </section>
      <div className="report-details grid gap-3">
        {result.findings.length > 0 && <ResultFindings result={result} />}
        <details className="disclosure">
          <summary>Quote breakdown <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <div className="px-3 pb-3"><QuotePanel quote={quote} /></div>
        </details>
      </div>
    </div>
  );
}
