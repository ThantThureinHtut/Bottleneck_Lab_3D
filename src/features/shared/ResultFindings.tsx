import type { CheckResult } from "../../domain/result";
import { Badge, type BadgeTone } from "../../components/ui/Badge";
import { findingGuidance, severityLabel } from "./findings-copy";

// Shared findings list for Build, Repair and Upgrade results. Blocking issues are shown
// separately from advisories, each with the engine's code, affected parts and an
// actionable next step. Values are read from the engine CheckResult; nothing is
// recomputed here (.kiro/steering/ui.md).

const SEVERITY_TONE: Record<string, BadgeTone> = {
  blocking: "danger",
  warning: "warning",
  info: "neutral",
};

export function ResultFindings({ result }: { result: CheckResult }) {
  const blocking = result.findings.filter((finding) => finding.severity === "blocking");
  const advisory = result.findings.filter((finding) => finding.severity !== "blocking");
  return (
    <>
      <FindingGroup title="Must fix" emptyLabel="No blocking issues." findings={blocking} />
      <FindingGroup title="Advisories" emptyLabel="No warnings." findings={advisory} hideWhenEmpty />
    </>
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
