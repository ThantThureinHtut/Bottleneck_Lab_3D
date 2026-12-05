import type { Finding } from "../../domain/result";

export type PartId = Finding["partIds"][number];

export type ReportFinding = (
  code: Finding["code"],
  rule: string,
  partIds: PartId[],
  evidence?: Finding["evidence"],
  severity?: Finding["severity"],
) => void;

export function compareIds(left: string, right: string): number {
  return left < right ? -1 : Number(left > right);
}

export function compareFindings(left: Finding, right: Finding): number {
  return compareIds(left.code, right.code)
    || compareIds(left.partIds.join("/"), right.partIds.join("/"))
    || compareIds(left.messageKey, right.messageKey);
}
