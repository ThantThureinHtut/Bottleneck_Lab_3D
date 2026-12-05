import type { ComponentSpec } from "../../domain/catalog";
import { Card, CardHeader } from "./Card";
import { Badge } from "./Badge";
import { SpecList } from "./PageHeader";
import { formatSen, formatOptional, kindLabel } from "./format";

// Per-kind spec rows. Only contract fields are read; unknown numeric specs stay
// "Unknown" rather than zero (docs/DOMAIN.md). No separate 3D canvas per card — the
// workbench is a single shared mount owned by a later task.
function specRows(part: ComponentSpec): { label: string; value: string }[] {
  switch (part.kind) {
    case "case":
      return [
        { label: "Board forms", value: part.boardForms?.join(", ") ?? "Unknown" },
        { label: "Max GPU length", value: formatOptional(part.maxGpuLengthMm, " mm") },
        { label: "Max cooler height", value: formatOptional(part.maxCoolerHeightMm, " mm") },
      ];
    case "motherboard":
      return [
        { label: "Socket", value: part.socket ?? "Unknown" },
        { label: "Memory", value: part.memoryType ?? "Unknown" },
        { label: "DIMM slots", value: formatOptional(part.dimmSlots) },
        { label: "PCIe", value: part.pcie ? `Gen ${part.pcie.generation} x${part.pcie.lanes}` : "Unknown" },
      ];
    case "cpu":
      return [
        { label: "Socket", value: part.socket ?? "Unknown" },
        { label: "Integrated graphics", value: part.hasIntegratedGraphics === null ? "Unknown" : part.hasIntegratedGraphics ? "Yes" : "No" },
        { label: "Cooling requirement", value: formatOptional(part.coolingRequirementW, " W") },
      ];
    case "gpu":
      return [
        { label: "VRAM", value: formatOptional(part.vramGb, " GB") },
        { label: "Board power", value: formatOptional(part.boardPowerW, " W") },
        { label: "Rec. system PSU", value: formatOptional(part.recommendedSystemPsuW, " W") },
        { label: "Power connectors", value: part.requiredPower ? Object.keys(part.requiredPower).join(", ") : "Unknown" },
      ];
    case "ram":
      return [
        { label: "Type", value: part.memoryType ?? "Unknown" },
        { label: "Capacity", value: formatOptional(part.capacityGb, " GB") },
        { label: "Modules", value: formatOptional(part.modules) },
      ];
    case "psu":
      return [
        { label: "Capacity", value: formatOptional(part.capacityW, " W") },
        { label: "Connectors", value: part.connectors ? Object.keys(part.connectors).join(", ") : "Unknown" },
      ];
    case "storage":
      return [
        { label: "Form factor", value: part.form ?? "Unknown" },
        { label: "Interface", value: part.interface ?? "Unknown" },
        { label: "Capacity", value: formatOptional(part.capacityGb, " GB") },
      ];
    case "cooler":
      return [
        { label: "Sockets", value: part.sockets?.join(", ") ?? "Unknown" },
        { label: "Height", value: formatOptional(part.heightMm, " mm") },
        { label: "Cooling capacity", value: formatOptional(part.coolingCapacityW, " W") },
      ];
  }
}

export function ComponentCard({ part }: { part: ComponentSpec }) {
  const { provenance } = part;
  return (
    <Card as="li" className="flex flex-col gap-3">
      <CardHeader
        title={part.name}
        meta={kindLabel(part.kind)}
        badge={
          provenance.synthetic ? (
            <Badge tone="neutral">Synthetic</Badge>
          ) : (
            <Badge tone="success">Verified SKU</Badge>
          )
        }
      />
      <SpecList rows={specRows(part)} />
      <div className="mt-auto flex items-center justify-between border-t border-slate-700/60 pt-3 text-xs">
        <span className="font-medium text-slate-100">
          {formatSen(part.priceSen)}{" "}
          <span className="font-normal text-slate-500">demo price</span>
        </span>
        {provenance.synthetic ? (
          <span className="text-slate-500">No manufacturer source</span>
        ) : (
          <a
            href={provenance.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sky-300 underline underline-offset-2 hover:text-sky-200"
          >
            {provenance.sku}
          </a>
        )}
      </div>
    </Card>
  );
}
