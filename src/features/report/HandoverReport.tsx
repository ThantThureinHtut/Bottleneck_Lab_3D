import type { CheckResult, WorkloadResult } from "../../domain/result";
import { Badge } from "../../components/ui/Badge";
import { SpecList } from "../../components/ui/PageHeader";
import { ScoreBreakdown } from "../../components/ui/ScoreBreakdown";
import { formatRatio } from "../../components/ui/format";
import { QuotePanel } from "../shared/QuotePanel";
import { ResultFindings } from "../shared/ResultFindings";
import { levelForXp } from "./levels";

// The handover report for one delivered job: the deterministic score breakdown, the
// quotation (parts, labour, total, customer budget, retained parts), the simulated
// workload, the categorised findings and evidence, and the XP the delivery earned with
// the resulting level. Every number is read from the engine's CheckResult or the save
// ledger; nothing is recomputed or re-scored in JSX (.kiro/steering/ui.md).
//
// Simulated vs market: the workload figures carry an explicit "(simulated)" label and
// the quote is "(demo pricing)" — the catalog's priceKind is `demo`, never a live
// market price (AGENTS.md: all simulated outputs labelled; quote.priceKind is "demo").
//
// This component is shown only for a delivered job whose result matches the delivered
// revision; a stale result is filtered out by the caller before it reaches here, so the
// report never presents a verdict that no longer describes the build.

export function HandoverReport({
  result,
  mode,
  baseline,
  xpAfter,
}: {
  result: CheckResult;
  mode: "build" | "repair" | "upgrade";
  baseline?: WorkloadResult | null;
  // Total XP in the ledger after this delivery. The score it awarded is result.score.
  xpAfter: number;
}) {
  const { workload, bootStatus } = result;
  const awarded = result.score.totalPoints;
  const progress = levelForXp(xpAfter);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="success">Delivered</Badge>
        <span className="text-xs text-slate-400">Revision {result.revision}</span>
        <span className="text-xs text-slate-500">
          Boot: {bootStatus.status === "stopped" ? `stopped at ${bootStatus.stage.toUpperCase()}` : bootStatus.status}
        </span>
      </div>

      <div className="rounded border border-slate-700/70 bg-slate-950/40 p-3">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Reward</h3>
        <SpecList
          rows={[
            { label: "Score awarded as XP", value: `+${awarded} XP` },
            { label: "Technician level", value: progress.level },
            {
              label: "Progress to next level",
              value: `${progress.xpIntoLevel} / ${progress.xpForLevel} XP`,
            },
          ]}
        />
      </div>

      <ScoreBreakdown score={result.score} mode={mode} />

      <ResultFindings result={result} />

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Quotation <span className="font-normal normal-case text-slate-500">(demo pricing)</span>
        </h3>
        <QuotePanel quote={result.quote} />
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Workload <span className="font-normal normal-case text-slate-500">(simulated, not a measured benchmark)</span>
        </h3>
        <SpecList
          rows={[
            { label: "Limiting dimension", value: workload.limitingDimension ?? "—" },
            { label: "Limiting ratio", value: formatRatio(workload.limitingRatio) },
            ...(baseline
              ? [{ label: "Baseline ratio", value: formatRatio(baseline.limitingRatio) }]
              : []),
          ]}
        />
      </div>
    </div>
  );
}
