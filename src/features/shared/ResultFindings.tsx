import type { CheckResult } from "../../domain/result";
import { Icon } from "../../components/ui/Icon";
import { findingGuidance, severityLabel } from "./findings-copy";

export function ResultFindings({ result }: { result: CheckResult }) {
  const blocking = result.findings.filter((finding) => finding.severity === "blocking");
  const advisory = result.findings.filter((finding) => finding.severity !== "blocking");
  return (
    <div className="grid gap-2">
      {blocking.length > 0 && (
        <div>
          <h3 className="panel-heading mb-2">Must fix <span className="finding-caption">({blocking.length})</span></h3>
          <FindingList findings={blocking} />
        </div>
      )}
      {advisory.length > 0 && (
        <details className="disclosure">
          <summary>Advisories ({advisory.length}) <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
          <div className="px-2 pb-2"><FindingList findings={advisory} /></div>
        </details>
      )}
    </div>
  );
}

function FindingList({ findings }: { findings: CheckResult["findings"] }) {
  return (
    <ul className="grid gap-2">
      {findings.map((finding, index) => (
        <li key={`${finding.code}-${index}`} className="finding-row" data-severity={finding.severity}>
          <Icon name={finding.severity === "info" ? "info" : "warning"} size={17} />
          <p><span className="sr-only">{severityLabel(finding.severity)}. </span>{findingGuidance(finding.code)}</p>
        </li>
      ))}
    </ul>
  );
}
