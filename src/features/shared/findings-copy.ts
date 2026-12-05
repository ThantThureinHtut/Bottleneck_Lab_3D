import type { Finding } from "../../domain/result";

// Actionable, human-readable guidance per finding code. The engine owns the verdict and
// the evidence; this map only turns a code into a next step for the technician. It adds
// no rule and never changes pass/fail. Codes come from domain/result findingCode.
const GUIDANCE: Record<Finding["code"], string> = {
  "incomplete-build": "The build is missing required parts. Add the remaining components.",
  "wrong-slot": "A part is in a slot that does not accept it. Move it to a matching slot.",
  "occupied-slot": "Two parts target the same slot. Remove one before installing the other.",
  "socket-mismatch": "The CPU socket does not match the motherboard. Pick a matching pair.",
  "unsupported-cpu": "The motherboard does not list this CPU as supported.",
  "bios-incompatible": "The board BIOS is below the minimum this CPU needs.",
  "ddr-mismatch": "The memory generation does not match the board. Match DDR4/DDR5.",
  "storage-incompatible": "The drive interface or form factor does not fit this board.",
  "case-clearance": "A part exceeds the case clearance. Choose a shorter GPU or cooler, or a larger case.",
  "cooler-incompatible": "The cooler does not mount on this CPU socket.",
  "no-display-path": "No display output path. Add a GPU or use a CPU with integrated graphics.",
  "power-connector-missing": "A required power cable is not connected. Connect it before powering on.",
  "psu-insufficient": "The PSU capacity is below the estimated system load. Fit a larger PSU.",
  "vendor-psu-recommendation": "The PSU is below the GPU vendor's recommended system wattage.",
  "pcie-bandwidth": "The PCIe link negotiates below the card's preferred width for this workload.",
  "unknown-spec": "A required specification is unknown for a selected part, so it cannot be verified.",
  "over-budget": "The quote exceeds the customer's budget. Choose cheaper parts or fewer extras.",
  "workload-target-unmet": "The build does not reach the customer's workload target. Strengthen the limiting part.",
  "fault-unresolved": "A fault is still present. Repair it and re-check.",
  "diagnosis-unverified": "The submitted diagnosis is not backed by verifying evidence.",
};

export function findingGuidance(code: Finding["code"]): string {
  return GUIDANCE[code];
}

const SEVERITY_LABEL: Record<Finding["severity"], string> = {
  blocking: "Blocking",
  warning: "Warning",
  info: "Info",
};

export function severityLabel(severity: Finding["severity"]): string {
  return SEVERITY_LABEL[severity];
}
