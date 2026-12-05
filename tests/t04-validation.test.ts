import { describe, expect, it } from "vitest";
import { demoBundle } from "../src/data";
import { componentSpec, instanceId, slot, workloadId } from "../src/domain/catalog";
import { installedPart, workloadProfile } from "../src/domain/mission";
import { checkResult } from "../src/domain/result";
import type { EngineInput } from "../src/engine/contracts";
import { previewFixtures, previewInput } from "../src/engine/fixture-adapter";
import { evaluateBuild } from "../src/engine/validation";

const build = previewFixtures.missions[0];
const witness = build.witnessSolution.installed;
const gpu = componentSpec.parse({
  id: "fixture-gpu", kind: "gpu", name: "Synthetic GPU", provenance: { synthetic: true },
  assetId: "fixture-gpu", priceSen: 1000, priceKind: "demo", dimensionsMm: null,
  pcie: { generation: 4, lanes: 8 }, lengthMm: 300, requiredPower: { "pcie-8": 1 },
  boardPowerW: 100, estimatedDrawW: 100, recommendedSystemPsuW: 300, vramGb: 8,
  workloadIndices: { provenance: "simulated", indexByDimension: { gpu: 80, vram: 90 } },
});
const gpuSlot = slot.parse({
  id: "gpu-slot", ownerComponentId: "fixture-board", accepts: "gpu",
  attachment: { translationMm: [0, 0, 0], rotationXyzw: [0, 0, 0, 1] },
});
const graphics = installedPart.parse({
  instanceId: "gpu-1", componentId: gpu.id, slot: { slotId: gpuSlot.id, ownerInstanceId: "board-1" },
  condition: "working", seated: true,
  connections: [{ id: "gpu-power", kind: "pcie-8", fromInstanceId: "psu-1", connected: true }],
});

function setup() {
  return {
    catalog: structuredClone(previewFixtures.catalog),
    mission: structuredClone(build),
    workloadProfile: structuredClone(previewFixtures.workloadProfiles[0]),
    session: {
      ...structuredClone(previewInput("build").session),
      installed: structuredClone(witness),
      revision: 7,
    },
  };
}

function spec<T extends ReturnType<typeof componentSpec.parse>["kind"]>(input: ReturnType<typeof setup>, kind: T) {
  const part = input.catalog.components.find((part): part is Extract<typeof part, { kind: T }> => part.kind === kind);
  if (!part) throw new Error(`Missing fixture for ${kind}`);
  return part;
}

function withGraphics() {
  const input = setup();
  input.catalog.components.push(structuredClone(gpu));
  input.catalog.slots.push(structuredClone(gpuSlot));
  input.session.installed.push(structuredClone(graphics));
  spec(input, "psu").connectors = { "atx-24": 1, "eps-8": 1, "pcie-8": 1 };
  input.workloadProfile = workloadProfile.parse({
    id: "fixture-gaming", label: "Graphics", targetIndexByDimension: { cpu: 100, gpu: 100, vram: 85 },
  });
  input.mission.workloadProfileId = workloadId.parse("fixture-gaming");
  return input;
}

function evaluate(input: EngineInput) {
  const response = evaluateBuild(input);
  expect(response.ok).toBe(true);
  if (!response.ok) throw new Error(response.code);
  expect(checkResult.safeParse(response.value).success).toBe(true);
  return response.value;
}

function freeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

describe("T04 deterministic hardware evaluation", () => {
  it("accepts two compatible builds and produces stable, independent results from a frozen snapshot", () => {
    const input = setup();
    const largerMemory = structuredClone(input);
    largerMemory.session.installed[3].componentId = previewFixtures.catalog.components.find(
      (part) => part.id === "fixture-ram-large",
    )!.id;
    const frozen = freeze(input);
    const first = evaluate(frozen);
    expect(first).toMatchObject({
      revision: 7, canDeliver: true, findings: [],
      quote: { totalSen: 8000, remainingSen: 7000 },
      workload: { provenance: "simulated", limitingDimension: "cpu", limitingRatio: 1 },
      score: { totalPoints: 100 },
    });
    expect(evaluate(largerMemory).canDeliver).toBe(true);
    expect(evaluate(frozen)).toEqual(first);
    expect(evaluate({ ...frozen, session: { ...frozen.session, installed: [...frozen.session.installed].reverse() } })).toEqual(first);
    first.quote.parts.pop();
    expect(evaluate(frozen).quote.parts).toHaveLength(witness.length);
  });

  it("blocks an incomplete build and rejects missing catalog references and duplicate instance IDs", () => {
    const input = setup();
    input.session.installed = witness.filter((part) => part.componentId !== "fixture-storage");
    expect(evaluate(input)).toMatchObject({
      canDeliver: false, findings: expect.arrayContaining([expect.objectContaining({ code: "incomplete-build", severity: "blocking" })]),
    });
    input.session.installed.push(input.session.installed[0]);
    expect(evaluateBuild(input)).toEqual({ ok: false, code: "invalid-transition" });
    expect(evaluateBuild({ ...input, catalog: { ...input.catalog, components: [] } })).toEqual({ ok: false, code: "invalid-transition" });
    expect(evaluateBuild({ ...setup(), catalog: { ...input.catalog, components: [] } })).toEqual({ ok: false, code: "unknown-reference" });
  });

  it("reports slot occupancy, CPU socket, DDR, storage interface, and physical fit errors", () => {
    const input = setup();
    spec(input, "cpu").socket = "am5";
    spec(input, "ram").memoryType = "ddr5";
    spec(input, "motherboard").storageInterfaces = ["sata"];
    spec(input, "case").maxCoolerHeightMm = 89;
    input.session.installed.push({
      ...input.session.installed[3], instanceId: instanceId.parse("ram-2"),
    });
    const result = evaluate(input);
    expect(result.canDeliver).toBe(false);
    expect(result.findings.map(({ code }) => code)).toEqual(expect.arrayContaining([
      "occupied-slot", "socket-mismatch", "ddr-mismatch", "storage-incompatible", "case-clearance", "cooler-incompatible",
    ]));
    expect(result.findings).toContainEqual(expect.objectContaining({ messageKey: "validation.ram.slots" }));
    expect(result.findings.every(({ severity }) => severity === "blocking")).toBe(true);
  });

  it("requires the exact CPU support entry and compares numeric BIOS revisions without string ordering", () => {
    const input = setup();
    const board = spec(input, "motherboard");
    board.cpuSupport = [];
    expect(evaluate(input).findings.map(({ code }) => code)).toContain("unsupported-cpu");
    board.cpuSupport = [{ cpuId: spec(input, "cpu").id, minBios: "1.9" }];
    board.currentBios = "1.10";
    expect(evaluate(input).canDeliver).toBe(true);
    board.currentBios = "1.8";
    expect(evaluate(input).findings.map(({ code }) => code)).toContain("bios-incompatible");
    board.currentBios = "1.10-beta";
    expect(evaluate(input).findings.map(({ code }) => code)).toContain("unknown-spec");
    board.currentBios = null;
    board.cpuSupport[0].minBios = null;
    expect(evaluate(input).canDeliver).toBe(false);
  });

  it("allows exact fit, exact budget and PSU headroom while warning on PCIe fallback and vendor advice", () => {
    const input = withGraphics();
    // CPU 45 W + GPU 100 W + 50 W overhead, with 25% headroom rounded up.
    spec(input, "psu").capacityW = 244;
    input.mission.budgetSen = 9000;
    input.mission.requirements.minimumWorkloadRatio = 0.8;
    const result = evaluate(input);
    expect(result).toMatchObject({
      canDeliver: true, quote: { remainingSen: 0 },
      workload: { provenance: "simulated", limitingDimension: "gpu", limitingRatio: 0.8 },
    });
    expect(result.findings.map(({ code, severity }) => [code, severity])).toEqual([
      ["pcie-bandwidth", "warning"], ["vendor-psu-recommendation", "warning"],
    ]);
    spec(input, "psu").capacityW = 243;
    spec(input, "case").maxGpuLengthMm = 299;
    expect(evaluate(input).findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "psu-insufficient", evidence: expect.objectContaining({ required: { unit: "W", value: 244 } }) }),
      expect.objectContaining({ code: "case-clearance", severity: "blocking" }),
    ]));
    input.workloadProfile.targetIndexByDimension = { cpu: 100 };
    expect(evaluate(input).findings.map(({ code }) => code)).not.toContain("pcie-bandwidth");
  });

  it("detects disconnected cables, wrong sources, and insufficient shared PSU connectors", () => {
    const input = withGraphics();
    const board = spec(input, "motherboard");
    board.requiredPower = { ...board.requiredPower, "pcie-8": 1 };
    input.session.installed[1].connections.push({
      ...graphics.connections[0], connected: true,
    });
    input.session.installed[1].connections[1].id = input.session.installed[1].connections[0].id;
    const installedGpu = input.session.installed.at(-1)!;
    installedGpu.connections[0].fromInstanceId = instanceId.parse("board-1");
    expect(evaluate(input).findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ messageKey: "validation.power.connected", partIds: [graphics.instanceId] }),
      expect.objectContaining({ messageKey: "validation.power.available" }),
      expect.objectContaining({ messageKey: "validation.power.duplicate-connection-id" }),
    ]));
    installedGpu.connections[0].fromInstanceId = instanceId.parse("psu-1");
    installedGpu.connections[0].connected = false;
    expect(evaluate(input).findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ messageKey: "validation.power.connected", partIds: [graphics.instanceId] }),
    ]));
  });

  it("requires data and power from the correct sources for a cabled SATA drive", () => {
    const input = setup();
    const drive = spec(input, "storage");
    drive.interface = "sata";
    drive.form = "2-5-inch";
    spec(input, "motherboard").storageInterfaces = ["sata"];
    spec(input, "psu").connectors = { "atx-24": 1, "eps-8": 1, "sata-power": 1 };
    const installedDrive = input.session.installed.find(({ componentId }) => componentId === drive.id)!;
    const driveBay = slot.parse({
      id: "sata-bay", ownerComponentId: spec(input, "case").id, accepts: "storage",
      attachment: { translationMm: [0, 0, 0], rotationXyzw: [0, 0, 0, 1] },
    });
    input.catalog.slots.push(driveBay);
    installedDrive.slot = { slotId: driveBay.id, ownerInstanceId: instanceId.parse("case-1") };
    expect(evaluate(input).findings.map(({ code }) => code)).toEqual([
      "power-connector-missing", "storage-incompatible",
    ]);
    installedDrive.connections = installedPart.parse({
      ...installedDrive,
      connections: [
        { id: "drive-power", kind: "sata-power", fromInstanceId: "psu-1", connected: true },
        { id: "drive-data", kind: "sata-data", fromInstanceId: "board-1", connected: true },
      ],
    }).connections;
    expect(evaluate(input).canDeliver).toBe(true);
  });

  it("blocks a CPU with no display path or without a configured power estimate", () => {
    const input = setup();
    spec(input, "cpu").hasIntegratedGraphics = false;
    spec(input, "cpu").estimatedDrawW = null;
    expect(evaluate(input).findings.map(({ code }) => code)).toEqual(["no-display-path", "unknown-spec"]);
  });

  it("separates over-budget and workload target failures from compatible hardware", () => {
    const input = withGraphics();
    input.mission.budgetSen = 8999;
    input.mission.requirements.minimumRamGb = 16;
    input.mission.requirements.minimumVramGb = 12;
    input.mission.requirements.minimumStorageGb = 500;
    input.mission.requirements.minimumWorkloadRatio = 0.81;
    const result = evaluate(input);
    expect(result.canDeliver).toBe(false);
    expect(result.quote.remainingSen).toBe(-1);
    expect(result.score.technical).toBe(30);
    expect(result.findings.filter(({ severity }) => severity === "blocking").map(({ code }) => code)).toEqual([
      "over-budget", "workload-target-unmet", "workload-target-unmet", "workload-target-unmet", "workload-target-unmet",
    ]);
    spec(input, "gpu").workloadIndices.indexByDimension.gpu = null;
    expect(evaluate(input).workload).toMatchObject({ limitingRatio: null, ratioByDimension: { gpu: null } });
  });

  it("quotes only installed purchases and labour, and computes an upgrade baseline from the same profile", () => {
    const initial = previewInput("upgrade");
    const profile = workloadProfile.parse({
      ...initial.workloadProfile, targetIndexByDimension: { ram: 80 },
    });
    const catalog = structuredClone(previewFixtures.catalog);
    const small = catalog.components.find((part) => part.id === "fixture-ram")!;
    const large = catalog.components.find((part) => part.id === "fixture-ram-large")!;
    small.workloadIndices.indexByDimension.ram = 40;
    large.workloadIndices.indexByDimension.ram = 80;
    const input = { ...initial, workloadProfile: profile, catalog, session: {
      ...initial.session, installed: initial.mission.witnessSolution.installed,
    } };
    const result = evaluate(input);
    expect(result).toMatchObject({
      canDeliver: true, upgradeBaseline: { limitingDimension: "ram", limitingRatio: 0.5 },
      workload: { limitingDimension: "ram", limitingRatio: 1 },
      quote: { totalSen: 2000, labourSen: 1000 },
    });
    expect(result.quote.parts.filter(({ charge }) => charge === "purchased")).toEqual([
      expect.objectContaining({ instanceId: "ram-2", amountSen: 1000 }),
    ]);
    expect(evaluate({ ...input, session: { ...input.session, installed: input.session.initialInstalled } })).toMatchObject({
      canDeliver: false, quote: { totalSen: 1000 },
    });
  });

  it("quotes Repair labour and purchases once, and leaves unverified faults blocked", () => {
    const initial = previewInput("repair");
    const input = { ...initial, session: {
      ...initial.session, installed: initial.mission.witnessSolution.installed,
    } };
    const result = evaluate(input);
    expect(result).toMatchObject({
      canDeliver: false, quote: { totalSen: 2000 }, bootStatus: { status: "not-tested" },
    });
    expect(result.quote.parts.filter(({ charge }) => charge === "purchased")).toEqual([
      expect.objectContaining({ instanceId: "ssd-1", amountSen: 1000 }),
    ]);
    expect(result.findings.map(({ code }) => code)).toEqual(["diagnosis-unverified", "fault-unresolved"]);
  });

  it("blocks missing BIOS, GPU length, and cooling data in an otherwise valid catalog Build", () => {
    const mission = demoBundle.missions.find(({ mode }) => mode === "build")!;
    const profile = demoBundle.workloadProfiles.find(({ id }) => id === mission.workloadProfileId)!;
    const catalog = structuredClone(demoBundle.catalog);
    for (const part of catalog.components) {
      if (part.kind === "motherboard") part.currentBios = null;
      if (part.kind === "gpu") part.lengthMm = null;
      if (part.kind === "cooler") part.coolingCapacityW = null;
    }
    const result = evaluate({
      catalog, mission, workloadProfile: profile,
      session: { ...previewInput("build").session, templateId: mission.id, installed: mission.witnessSolution.installed },
    });
    expect(result.canDeliver).toBe(false);
    expect(result.quote.totalSen).toBe(mission.witnessSolution.feasibleCostSen);
    expect(result.findings.map(({ messageKey }) => messageKey)).toEqual(expect.arrayContaining([
      "validation.unknown.bios", "validation.unknown.gpu-length", "validation.unknown.cooling-capacity",
    ]));
  });
});
