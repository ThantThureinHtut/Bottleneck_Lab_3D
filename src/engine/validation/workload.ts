import { workloadDimension } from "../../domain/catalog";
import type { WorkloadResult } from "../../domain/result";
import type { EngineInput } from "../contracts";
import { partsOf, type AssemblyPart } from "./assembly";
import type { ReportFinding } from "./findings";

type Dimension = NonNullable<WorkloadResult["limitingDimension"]>;

export function simulateWorkload(parts: AssemblyPart[], profile: EngineInput["workloadProfile"]): WorkloadResult {
  const cpu = partsOf(parts, "cpu");
  const gpu = partsOf(parts, "gpu");
  const graphics = gpu.length ? gpu : cpu.filter(({ spec }) => spec.hasIntegratedGraphics === true);
  const sources: Record<Dimension, AssemblyPart[]> = {
    cpu, gpu: graphics, vram: graphics, ram: partsOf(parts, "ram"), storage: partsOf(parts, "storage"),
  };
  const ratioByDimension: WorkloadResult["ratioByDimension"] = {};
  let limitingDimension: Dimension | null = null;
  let limitingRatio: number | null = null;
  let unknownDimension: Dimension | null = null;

  for (const dimension of workloadDimension.options) {
    const target = profile.targetIndexByDimension[dimension];
    if (target === undefined) continue;

    // Use the best curated index in each dimension. Capacities are checked separately.
    const indices = sources[dimension].map(({ spec }) => spec.workloadIndices.indexByDimension[dimension]);
    if (indices.some((index) => index == null)) {
      ratioByDimension[dimension] = null;
      unknownDimension ??= dimension;
      continue;
    }
    const best = indices.reduce<number>((max, index) => Math.max(max, index ?? 0), 0);
    const ratio = Math.min(1, best / target);
    ratioByDimension[dimension] = ratio;
    if (limitingRatio === null || ratio < limitingRatio) {
      limitingDimension = dimension;
      limitingRatio = ratio;
    }
  }

  return {
    provenance: "simulated", ratioByDimension,
    limitingDimension: unknownDimension ?? limitingDimension,
    limitingRatio: unknownDimension === null ? limitingRatio : null,
  };
}

export function validateWorkload(
  parts: AssemblyPart[], workload: WorkloadResult, requirements: EngineInput["mission"]["requirements"], report: ReportFinding,
) {
  const ram = partsOf(parts, "ram");
  const gpu = partsOf(parts, "gpu");
  const storage = partsOf(parts, "storage");
  const capacityChecks = [
    { dimension: "ram", entries: ram, capacities: ram.map(({ spec }) => spec.capacityGb), minimum: requirements.minimumRamGb },
    { dimension: "vram", entries: gpu, capacities: gpu.map(({ spec }) => spec.vramGb), minimum: requirements.minimumVramGb },
    {
      dimension: "storage", entries: storage, capacities: storage.map(({ spec }) => spec.capacityGb),
      minimum: requirements.minimumStorageGb,
    },
  ] as const;

  for (const { dimension, entries, capacities, minimum } of capacityChecks) {
    if (!minimum) continue;
    const actual = capacities.some((capacity) => capacity === null)
      ? null : capacities.reduce<number>((total, capacity) => total + (capacity ?? 0), 0);
    if (actual === null || actual < minimum) {
      report("workload-target-unmet", `workload.${dimension}-capacity`, entries.map(({ part }) => part.instanceId), {
        actual: actual === null ? { unit: "unknown", value: null } : { unit: "GB", value: actual },
        required: { unit: "GB", value: minimum },
      });
    }
  }
  const { limitingRatio, limitingDimension } = workload;
  if (limitingDimension !== null && (limitingRatio === null || limitingRatio < requirements.minimumWorkloadRatio)) {
    report("workload-target-unmet", "workload.simulated-target", [], {
      dimension: { unit: "text", value: limitingDimension },
      actual: limitingRatio === null ? { unit: "unknown", value: null } : { unit: "ratio", value: limitingRatio },
      required: { unit: "ratio", value: requirements.minimumWorkloadRatio },
    });
  }
}
