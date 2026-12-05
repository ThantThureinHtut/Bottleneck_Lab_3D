import type { Score } from "../../domain/result";
import { Icon } from "./Icon";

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
      <h3 className="panel-heading mb-2"><Icon name="trophy" size={18} />Score breakdown
        <span className="ml-auto text-sm">{score.totalPoints} / 100</span>
      </h3>
      <ul className="grid gap-1.5">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center justify-between gap-2 text-sm">
            <span className="text-slate-300">{row.label}</span>
            <strong className="whitespace-nowrap">{score[row.key]} <span className="text-xs font-normal text-slate-400">/ {row.max}</span></strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
