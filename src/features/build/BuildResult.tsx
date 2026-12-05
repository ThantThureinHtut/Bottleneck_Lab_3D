import type { CheckResult } from "../../domain/result";
import { LabResult } from "../shared/LabResult";

export function BuildResult({ result }: { result: CheckResult }) {
  return <LabResult result={result} />;
}
