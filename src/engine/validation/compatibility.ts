import { partsOf, type AssemblyPart } from "./assembly";
import type { PartId, ReportFinding } from "./findings";

// Exact strings match. Only dotted numeric revisions have a catalog-independent ordering.
function compareBios(current: string, minimum: string): number | null {
  if (current === minimum) return 0;
  const numericVersion = /^\d+(?:\.\d+)*$/;
  if (!numericVersion.test(current) || !numericVersion.test(minimum)) return null;
  const actual = current.split(".").map(BigInt);
  const required = minimum.split(".").map(BigInt);
  for (let index = 0; index < Math.max(actual.length, required.length); index++) {
    const left = actual[index] ?? BigInt(0);
    const right = required[index] ?? BigInt(0);
    if (left !== right) return left < right ? -1 : 1;
  }
  return 0;
}

type Pair = [PartId, PartId];

function validateCpu(board: AssemblyPart<"motherboard">, cpu: AssemblyPart<"cpu">, report: ReportFinding) {
  const ids: Pair = [board.part.instanceId, cpu.part.instanceId];
  const { socket, cpuSupport, currentBios } = board.spec;
  if (socket === null || cpu.spec.socket === null) {
    report("unknown-spec", "unknown.socket", ids);
  } else if (socket !== cpu.spec.socket) {
    report("socket-mismatch", "cpu.socket", ids, {
      actual: { unit: "text", value: cpu.spec.socket },
      required: { unit: "text", value: socket },
    });
  }

  if (cpuSupport === null) {
    report("unknown-spec", "unknown.cpu-support", ids);
    return;
  }
  const supported = cpuSupport.find(({ cpuId }) => cpuId === cpu.spec.id);
  if (!supported) {
    report("unsupported-cpu", "cpu.support", ids, { cpu: { unit: "text", value: cpu.spec.id } });
    return;
  }
  const { minBios } = supported;
  const order = currentBios === null || minBios === null ? null : compareBios(currentBios, minBios);
  if (order === null) {
    report("unknown-spec", "unknown.bios", ids, {
      actual: currentBios === null ? { unit: "unknown", value: null } : { unit: "text", value: currentBios },
      required: minBios === null ? { unit: "unknown", value: null } : { unit: "text", value: minBios },
    });
  } else if (order < 0 && currentBios !== null && minBios !== null) {
    report("bios-incompatible", "cpu.bios", ids, {
      actual: { unit: "text", value: currentBios },
      required: { unit: "text", value: minBios },
    });
  }
}

function checkLimit(
  actual: number | null,
  limit: number | null,
  unit: "mm" | "W",
  code: "case-clearance" | "cooler-incompatible",
  rule: string,
  field: string,
  ids: Pair,
  report: ReportFinding,
) {
  if (actual === null || limit === null) {
    report("unknown-spec", `unknown.${field}`, ids, {
      actual: actual === null ? { unit: "unknown", value: null } : { unit, value: actual },
      limit: limit === null ? { unit: "unknown", value: null } : { unit, value: limit },
    });
  } else if (actual > limit) {
    report(code, rule, ids, { actual: { unit, value: actual }, limit: { unit, value: limit } });
  }
}

function validateFit(
  enclosure: AssemblyPart<"case"> | undefined,
  board: AssemblyPart<"motherboard"> | undefined,
  gpu: AssemblyPart<"gpu"> | undefined,
  cooler: AssemblyPart<"cooler"> | undefined,
  cpu: AssemblyPart<"cpu"> | undefined,
  report: ReportFinding,
) {
  if (enclosure && board) {
    const ids: Pair = [enclosure.part.instanceId, board.part.instanceId];
    const { boardForms } = enclosure.spec;
    const { boardForm } = board.spec;
    if (boardForm === null || boardForms === null) report("unknown-spec", "unknown.board-form", ids);
    else if (!boardForms.includes(boardForm)) {
      report("case-clearance", "case.board-form", ids, { actual: { unit: "text", value: boardForm } });
    }
  }
  if (enclosure && gpu) {
    checkLimit(gpu.spec.lengthMm, enclosure.spec.maxGpuLengthMm, "mm", "case-clearance", "case.gpu-length",
      "gpu-length", [enclosure.part.instanceId, gpu.part.instanceId], report);
  }
  if (enclosure && cooler) {
    checkLimit(cooler.spec.heightMm, enclosure.spec.maxCoolerHeightMm, "mm", "case-clearance", "case.cooler-height",
      "cooler-height", [enclosure.part.instanceId, cooler.part.instanceId], report);
  }
  if (cpu && cooler) {
    const ids: Pair = [cpu.part.instanceId, cooler.part.instanceId];
    const { sockets, coolingCapacityW } = cooler.spec;
    const { socket, coolingRequirementW } = cpu.spec;
    if (sockets === null || socket === null) report("unknown-spec", "unknown.cooler-socket", ids);
    else if (!sockets.includes(socket)) {
      report("cooler-incompatible", "cooler.socket", ids, { required: { unit: "text", value: socket } });
    }
    checkLimit(coolingRequirementW, coolingCapacityW, "W", "cooler-incompatible", "cooler.capacity",
      "cooling-capacity", ids, report);
  }
}

function validateMemory(board: AssemblyPart<"motherboard">, memory: AssemblyPart<"ram">[], report: ReportFinding) {
  const { dimmSlots, memoryType } = board.spec;
  const ids = [board.part.instanceId, ...memory.map(({ part }) => part.instanceId)];
  let modules = 0;

  for (const { part, spec } of memory) {
    const pair: Pair = [board.part.instanceId, part.instanceId];
    if (memoryType === null || spec.memoryType === null) report("unknown-spec", "unknown.ddr", pair);
    else if (memoryType !== spec.memoryType) {
      report("ddr-mismatch", "ram.generation", pair, {
        actual: { unit: "text", value: spec.memoryType },
        required: { unit: "text", value: memoryType },
      });
    }
    if (spec.modules === null) report("unknown-spec", "unknown.ram-modules", [part.instanceId]);
    else modules += spec.modules;
  }

  if (dimmSlots === null && memory.length) report("unknown-spec", "unknown.dimm-slots", ids);
  else if (dimmSlots !== null && modules > dimmSlots) {
    report("occupied-slot", "ram.slots", ids, {
      modules: { unit: "index", value: modules },
      slots: { unit: "index", value: dimmSlots },
    });
  }
}

function validateStorage(
  board: AssemblyPart<"motherboard">, storage: AssemblyPart<"storage">[], report: ReportFinding,
) {
  const { storageInterfaces } = board.spec;
  for (const { part, spec } of storage) {
    const ids: Pair = [board.part.instanceId, part.instanceId];
    if (storageInterfaces === null || spec.interface === null || spec.form === null) {
      report("unknown-spec", "unknown.storage-interface", ids);
    } else if (!storageInterfaces.includes(spec.interface)) {
      report("storage-incompatible", "storage.interface", ids, { actual: { unit: "text", value: spec.interface } });
    }
  }
}

function validatePcie(
  board: AssemblyPart<"motherboard">, gpu: AssemblyPart<"gpu">, graphicsTargeted: boolean, report: ReportFinding,
) {
  const host = board.spec.pcie;
  const card = gpu.spec.pcie;
  const ids: Pair = [board.part.instanceId, gpu.part.instanceId];
  if (host === null || card === null) {
    report("unknown-spec", "unknown.pcie", ids);
  } else if (graphicsTargeted && (host.generation < card.generation || host.lanes < card.lanes)) {
    report("pcie-bandwidth", "gpu.pcie-fallback", ids, {
      negotiatedGeneration: { unit: "index", value: Math.min(host.generation, card.generation) },
      negotiatedLanes: { unit: "index", value: Math.min(host.lanes, card.lanes) },
      cardGeneration: { unit: "index", value: card.generation },
      cardLanes: { unit: "index", value: card.lanes },
    }, "warning");
  }
}

export function validateCompatibility(parts: AssemblyPart[], graphicsTargeted: boolean, report: ReportFinding) {
  const [board] = partsOf(parts, "motherboard");
  const [cpu] = partsOf(parts, "cpu");
  const [gpu] = partsOf(parts, "gpu");
  const [enclosure] = partsOf(parts, "case");
  const [cooler] = partsOf(parts, "cooler");

  if (board && cpu) validateCpu(board, cpu, report);
  if (board) {
    validateMemory(board, partsOf(parts, "ram"), report);
    validateStorage(board, partsOf(parts, "storage"), report);
    if (gpu) validatePcie(board, gpu, graphicsTargeted, report);
  }
  if (cpu && !gpu) {
    if (cpu.spec.hasIntegratedGraphics === null) report("unknown-spec", "unknown.integrated-graphics", [cpu.part.instanceId]);
    else if (!cpu.spec.hasIntegratedGraphics) report("no-display-path", "gpu.display-path", [cpu.part.instanceId]);
  }
  validateFit(enclosure, board, gpu, cooler, cpu, report);
}
