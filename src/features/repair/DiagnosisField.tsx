"use client";

import { useState } from "react";
import type { WorkspaceView } from "../../store/selectors";
import { Button } from "../../components/ui/Button";
import { CAUSE_LABELS, evidenceLine, type FaultCode } from "../shared/diagnostics-copy";
import type { DiagnosisInput } from "../shared/useGameController";

// The technician's diagnosis: one or more suspected causes, optionally backed by cited
// evidence from the log. The engine checks the diagnosis against the seeded faults and
// the cited evidence (docs/DOMAIN.md: correct diagnosis needs submitted evidence or a
// selected cause, not brute-force repair). Offering the full cause list avoids hinting
// which fault is present. The submit is gated on at least one cause or one citation.
export function DiagnosisField({
  evidence,
  current,
  disabled,
  onSubmit,
}: {
  evidence: WorkspaceView["evidenceLog"];
  current: WorkspaceView["diagnosis"];
  disabled: boolean;
  onSubmit: (input: DiagnosisInput) => void;
}) {
  const [causes, setCauses] = useState<FaultCode[]>(current?.selectedCauses ?? []);
  const [citations, setCitations] = useState<string[]>(current?.evidenceIds ?? []);

  const toggle = <T,>(set: (fn: (prev: T[]) => T[]) => void, value: T) =>
    set((prev) => (prev.includes(value) ? prev.filter((entry) => entry !== value) : [...prev, value]));

  const canSubmit = !disabled && (causes.length > 0 || citations.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1">
        <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400">Suspected cause</legend>
        {CAUSE_LABELS.map(({ code, label }) => (
          <label key={code} className="flex items-center gap-2 text-sm text-slate-200">
            <input
              type="checkbox"
              checked={causes.includes(code)}
              disabled={disabled}
              onChange={() => toggle<FaultCode>(setCauses, code)}
              className="h-4 w-4 accent-sky-500"
            />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-1">
        <legend className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cite evidence (optional)</legend>
        {evidence.length === 0 ? (
          <p className="text-xs text-slate-500">Run diagnostics to cite supporting evidence.</p>
        ) : (
          evidence.map((entry) => (
            <label key={entry.id} className="flex items-start gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={citations.includes(entry.id)}
                disabled={disabled}
                onChange={() => toggle<string>(setCitations, entry.id)}
                className="mt-0.5 h-4 w-4 accent-sky-500"
              />
              <span>
                <span className="font-mono text-[11px] text-slate-500">{entry.tool}/{entry.outcome}</span>{" "}
                {evidenceLine(entry)}
              </span>
            </label>
          ))
        )}
      </fieldset>

      <Button
        type="button"
        variant="primary"
        disabled={!canSubmit}
        onClick={() => onSubmit({ selectedCauses: causes, evidenceIds: citations })}
      >
        Submit diagnosis
      </Button>
      {current ? (
        <p className="text-xs text-emerald-300" role="status">
          Diagnosis submitted. Re-check to confirm it is verified.
        </p>
      ) : null}
    </div>
  );
}
