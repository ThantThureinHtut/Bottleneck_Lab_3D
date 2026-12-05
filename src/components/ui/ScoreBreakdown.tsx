import type { Score } from "../../domain/result";
import { SpecList } from "./PageHeader";

// The deterministic score breakdown (docs/DOMAIN.md Scoring: 100 points split across
// diagnosis/requirements 30, technical 30, cost efficiency 20, procedure 10, verified
// evidence 10). Every figure is read straight from the engine's Score; nothing is
// recomputed or re-weighted here (.kiro/steering/ui.md). The label for the first
// section depends on the mode: Repair grades a diagnosis, Build and Upgrade grade the
// requirements selection.

type ScoreRow = { key: keyof Omit<Score, "totalPoints">; label: string; max: number };

const SECTION_MAX: Record<ScoreRow["key"], number> = {
  diagnosisOrRequirements: 30,
  technical: 30,
  efficiency: 20,
  procedure: 10,
  evidence: 10,
};

export function ScoreBreakdown({
  score,
  mode,
}: {
  score: Score;
  mode: "build" | "repair" | "upgrade";
}) {
  const rows: ScoreRow[] = [
    {
      key: "diagnosisOrRequirements",
      label: mode === "repair" ? "Diagnosis" : "Requirements met",
      max: SECTION_MAX.diagnosisOrRequirements,
    },
    { key: "technical", label: "Valid technical solution", max: SECTION_MAX.technical },
    { key: "efficiency", label: "Cost efficiency", max: SECTION_MAX.efficiency },
    { key: "procedure", label: "Procedure & assembly", max: SECTION_MAX.procedure },
    { key: "evidence", label: "Verified evidence", max: SECTION_MAX.evidence },
  ];

  return (
    <div>
      <h3 className="mb-2 flex items-baseline justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
        <span>Score breakdown</span>
        <span className="text-sm font-semibold normal-case tracking-normal text-slate-100">
          {score.totalPoints} / 100
        </span>
      </h3>
      <SpecList
        rows={rows.map((row) => ({
          label: row.label,
          value: (
            <span className="text-slate-100">
              {score[row.key]}
              <span className="text-slate-500"> / {row.max}</span>
            </span>
          ),
        }))}
      />
    </div>
  );
}
