import type { ComponentSpec } from "../../domain/catalog";
import { formatOptional } from "../../components/ui/format";

// Per-kind spec rows for inventory detail and side-by-side comparison. Only frozen
// contract fields are read; unknown numeric specs stay "Unknown", never zero
// (docs/DOMAIN.md). This is presentation, not a rule: it never decides compatibility.
export function specRows(part: ComponentSpec): { label: string; value: string }[] {
  switch (part.kind) {
    case "case":
      return [
        { label: "Board forms", value: part.boardForms?.join(", ") ?? "Unknown" },
        { label: "Max GPU length", value: formatOptional(part.maxGpuLengthMm, " mm") },
        { label: "Max cooler height", value: formatOptional(part.maxCoolerHeightMm, " mm") },
      ];
    case "motherboard":
      return [
        { label: "Socket", value: part.socket?.toUpperCase() ?? "Unknown" },
        { label: "Memory", value: part.memoryType?.toUpperCase() ?? "Unknown" },
        { label: "DIMM slots", value: formatOptional(part.dimmSlots) },
        { label: "PCIe", value: part.pcie ? `Gen ${part.pcie.generation} x${part.pcie.lanes}` : "Unknown" },
      ];
    case "cpu":
      return [
        { label: "Socket", value: part.socket?.toUpperCase() ?? "Unknown" },
        {
          label: "Integrated graphics",
          value: part.hasIntegratedGraphics === null ? "Unknown" : part.hasIntegratedGraphics ? "Yes" : "No",
        },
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
        { label: "Type", value: part.memoryType?.toUpperCase() ?? "Unknown" },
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
        { label: "Sockets", value: part.sockets?.map((socket) => socket.toUpperCase()).join(", ") ?? "Unknown" },
        { label: "Height", value: formatOptional(part.heightMm, " mm") },
        { label: "Cooling capacity", value: formatOptional(part.coolingCapacityW, " W") },
      ];
  }
}
