"use client";

import { useState } from "react";
import type { WorkspaceView } from "../../store/selectors";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { CAUSE_LABELS, evidenceLine, type FaultCode } from "../shared/diagnostics-copy";
import type { DiagnosisInput } from "../shared/useGameController";
import { evidenceLabel } from "./EvidenceLog";

export function DiagnosisField({ evidence, current, parts, disabled, onSubmit }: {
  evidence: WorkspaceView["evidenceLog"];
  current: WorkspaceView["diagnosis"];
  parts: WorkspaceView["parts"];
  disabled: boolean;
  onSubmit: (input: DiagnosisInput) => void;
}) {
  const [causes, setCauses] = useState<FaultCode[]>(current?.selectedCauses ?? []);
  const [citations, setCitations] = useState<string[]>(current?.evidenceIds ?? []);
  const toggle = <T,>(set: (fn: (prev: T[]) => T[]) => void, value: T) =>
    set((prev) => prev.includes(value) ? prev.filter((entry) => entry !== value) : [...prev, value]);
  const dirty = !current || causes.length !== current.selectedCauses.length || citations.length !== current.evidenceIds.length
    || causes.some((cause) => !current.selectedCauses.includes(cause)) || citations.some((id) => !current.evidenceIds.some((previous) => previous === id));

  return (
    <div className="grid gap-3">
      <fieldset className="diagnosis-options" disabled={disabled}>
        <legend className="mb-2 finding-caption">What caused the problem?</legend>
        {CAUSE_LABELS.map(({ code, label }) => (
          <label key={code} className="text-sm">
            <input type="checkbox" checked={causes.includes(code)} onChange={() => toggle<FaultCode>(setCauses, code)} />
            {label}
          </label>
        ))}
      </fieldset>

      {evidence.length > 0 && (
        <details className="disclosure">
          <summary>Cite a clue {citations.length ? `(${citations.length})` : "(optional)"}<span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <fieldset className="diagnosis-options max-h-64 overflow-auto px-2 pb-2" disabled={disabled}>
            <legend className="sr-only">Choose supporting evidence</legend>
            {evidence.slice().reverse().map((entry) => (
              <label key={entry.id} className="text-xs">
                <input type="checkbox" checked={citations.includes(entry.id)} onChange={() => toggle<string>(setCitations, entry.id)} />
                <span><strong className="block">{evidenceLabel(entry, parts)}</strong>{evidenceLine(entry)}</span>
              </label>
            ))}
          </fieldset>
        </details>
      )}

      <Button disabled={disabled || !dirty || causes.length + citations.length === 0}
        onClick={() => onSubmit({ selectedCauses: causes, evidenceIds: citations })}>
        <Icon name="check" size={16} />{current && !dirty ? "Diagnosis saved" : "Submit diagnosis"}
      </Button>
    </div>
  );
}
