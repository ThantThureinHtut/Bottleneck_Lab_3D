// Shared presentation helpers for the shell. No business logic lives here; these
// format already-computed domain values (integer MYR sen, workload ratios) for display.

// Catalog prices and quotes are integer MYR sen (1 MYR = 100 sen). Render as RM.
export function formatSen(amountSen: number): string {
  const sign = amountSen < 0 ? "-" : "";
  const ringgit = Math.abs(amountSen) / 100;
  return `${sign}RM${ringgit.toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// Workload ratios are 0–1 from the engine. Present as a whole-number percentage.
export function formatRatio(ratio: number | null): string {
  return ratio === null ? "—" : `${Math.round(ratio * 100)}%`;
}

// Unknown numeric specs are null by contract; never render them as zero.
export function formatOptional(value: number | null, unit = ""): string {
  return value === null ? "Unknown" : `${value.toLocaleString("en-MY")}${unit}`;
}

const MODE_LABEL: Record<string, string> = {
  build: "Build Lab",
  repair: "Repair Lab",
  upgrade: "Upgrade Lab",
};
export function modeLabel(mode: string): string {
  return MODE_LABEL[mode] ?? mode;
}

const KIND_LABEL: Record<string, string> = {
  case: "Case",
  motherboard: "Motherboard",
  cpu: "CPU",
  gpu: "Graphics card",
  ram: "Memory",
  psu: "Power supply",
  storage: "Storage",
  cooler: "Cooler",
};
export function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind;
}
