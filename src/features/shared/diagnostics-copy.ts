import type { DiagnosticEvidence, faultCode } from "../../domain/mission";
import type { z } from "zod";

// Human-readable copy for diagnostic evidence and diagnosis causes. This is presentation
// only: it never decides an outcome. The engine owns the evidence `messageKey` and
// outcome; this map turns them into a log line a technician can read. Unknown keys fall
// back to the raw key so nothing is silently dropped.

export type FaultCode = z.infer<typeof faultCode>;

const EVIDENCE_COPY: Record<string, string> = {
  "diagnostics.inspect.clear": "Inspection: no visible issue at this location.",
  "diagnostics.inspect.empty-slot": "Inspection: a slot that should hold a part is empty.",
  "diagnostics.inspect.link": "Inspection: a cable is not connected.",
  "diagnostics.inspect.seating": "Inspection: a part is not fully seated.",
  "diagnostics.post.cpu": "POST stopped at the CPU stage.",
  "diagnostics.post.dram": "POST stopped at the DRAM (memory) stage.",
  "diagnostics.post.vga": "POST stopped at the VGA (graphics) stage.",
  "diagnostics.post.boot": "POST stopped at the BOOT (storage) stage.",
  "diagnostics.post.passed": "POST completed: the system reaches boot.",
  "diagnostics.memory.errors": "Memory test reported errors.",
  "diagnostics.memory.passed": "Memory test passed.",
  "diagnostics.storage.unavailable": "No usable boot drive was detected.",
  "diagnostics.storage.passed": "Storage check passed.",
  "diagnostics.power.link": "A GPU power cable is not delivering power.",
  "diagnostics.power.unstable": "Power delivery is unstable under load.",
  "diagnostics.power.passed": "Power delivery check passed.",
  "diagnostics.thermal.heat": "Thermals are out of range; the cooler is not mounted correctly.",
  "diagnostics.thermal.passed": "Thermal check passed.",
  "diagnostics.workload.interrupted": "The workload run was interrupted by instability.",
  "diagnostics.workload.target": "The workload run did not reach the customer's target.",
  "diagnostics.workload.passed": "Workload run met the target.",
  "diagnostics.awaiting-post": "Run POST first: this tool needs the system powered on and posted.",
  "diagnostics.memory.prerequisite": "Memory test needs POST to pass the DRAM stage first.",
  "diagnostics.storage.prerequisite": "Storage check needs POST to reach the boot stage first.",
  "diagnostics.power.prerequisite": "Power check needs POST to reach the graphics stage first.",
  "diagnostics.thermal.prerequisite": "Thermal check needs POST to pass first.",
  "diagnostics.workload.prerequisite": "Workload run needs POST to pass first.",
};

export function evidenceLine(evidence: DiagnosticEvidence): string {
  return EVIDENCE_COPY[evidence.messageKey] ?? evidence.messageKey;
}

const OUTCOME_TONE: Record<DiagnosticEvidence["outcome"], "success" | "danger" | "warning"> = {
  pass: "success",
  fail: "danger",
  inconclusive: "warning",
};

export function outcomeTone(outcome: DiagnosticEvidence["outcome"]) {
  return OUTCOME_TONE[outcome];
}

// The full diagnosis vocabulary. Offering every cause keeps the UI from hinting which
// fault is actually seeded; the engine decides whether the submitted cause is correct.
export const CAUSE_LABELS: { code: FaultCode; label: string }[] = [
  { code: "loose-ram", label: "Loose / unseated memory" },
  { code: "faulty-ram", label: "Faulty memory module" },
  { code: "gpu-power-disconnected", label: "Disconnected GPU power" },
  { code: "boot-drive-missing", label: "Missing or dead boot drive" },
  { code: "cooler-issue", label: "Cooler not mounted / thermal issue" },
  { code: "psu-under-load", label: "Insufficient PSU under load" },
];
