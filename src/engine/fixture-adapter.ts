import { fixtureBundle } from "../domain/fixtures";
import { diagnosticEvidence } from "../domain/mission";
import { checkResult } from "../domain/result";
import { session } from "../domain/session";
import type { EngineAdapter, EngineInput } from "./contracts";

function demoPart(id: string, kind: string, assetId: string) {
  return {
    id, kind, name: `Synthetic ${kind}`, provenance: { synthetic: true },
    priceSen: 1000, priceKind: "demo", assetId, dimensionsMm: null, estimatedDrawW: 0,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  };
}

function demoSlot(id: string, accepts: string, ownerComponentId: string | null, translationMm: number[]) {
  return { id, accepts, ownerComponentId, attachment: { translationMm, rotationXyzw: [0, 0, 0, 1] } };
}

function demoInstance(instanceId: string, componentId: string, slotId: string, ownerInstanceId: string | null) {
  return { instanceId, componentId, slot: { slotId, ownerInstanceId }, condition: "working", seated: true, connections: [] };
}

const components = [
  { ...demoPart("fixture-case", "case", "case-atx"), dimensionsMm: [200, 440, 400],
    boardForms: ["atx"], maxGpuLengthMm: 300, maxCoolerHeightMm: 155 },
  { ...demoPart("fixture-board", "motherboard", "board-am4"), socket: "am4", boardForm: "atx",
    memoryType: "ddr4", dimmSlots: 1, storageInterfaces: ["nvme"], pcie: { generation: 3, lanes: 16 },
    currentBios: "1.0", requiredPower: { "atx-24": 1, "eps-8": 1 }, cpuSupport: [{ cpuId: "fixture-cpu", minBios: "1.0" }] },
  { ...demoPart("fixture-cpu", "cpu", "cpu-am4"), socket: "am4", hasIntegratedGraphics: true,
    coolingRequirementW: 45, estimatedDrawW: 45,
    workloadIndices: { provenance: "simulated", indexByDimension: { cpu: 100 } } },
  { ...demoPart("fixture-ram", "ram", "ram-ddr4"), memoryType: "ddr4", modules: 1, capacityGb: 8 },
  { ...demoPart("fixture-ram-large", "ram", "ram-ddr4"), memoryType: "ddr4", modules: 1, capacityGb: 16 },
  { ...demoPart("fixture-psu", "psu", "psu-atx"), capacityW: 400, connectors: { "atx-24": 1, "eps-8": 1 } },
  { ...demoPart("fixture-storage", "storage", "ssd-m2"), form: "m2-2280", interface: "nvme", capacityGb: 128 },
  { ...demoPart("fixture-cooler", "cooler", "cooler-air"), sockets: ["am4"], heightMm: 90, coolingCapacityW: 65 },
];
const installed = [
  demoInstance("case-1", "fixture-case", "bench", null),
  {
    ...demoInstance("board-1", "fixture-board", "board-tray", "case-1"),
    connections: ["atx-24", "eps-8"].map((kind) => ({ id: kind, kind, fromInstanceId: "psu-1", connected: true })),
  },
  demoInstance("cpu-1", "fixture-cpu", "cpu-socket", "board-1"),
  demoInstance("ram-1", "fixture-ram", "dimm-a1", "board-1"),
  demoInstance("psu-1", "fixture-psu", "psu-bay", "case-1"),
  demoInstance("ssd-1", "fixture-storage", "m2-1", "board-1"),
  demoInstance("cooler-1", "fixture-cooler", "cooler-mount", "cpu-1"),
];
const missionBase = {
  budgetSen: 15000, labourSen: 1000, workloadProfileId: "fixture-office",
  requirements: { minimumRamGb: 8, minimumVramGb: 0, minimumStorageGb: 128, minimumWorkloadRatio: 0.5 },
  customerFacts: { title: "Placeholder ticket", summary: "Preview a ticket before importing models." },
};

export const previewFixtures = fixtureBundle.parse({
  catalog: {
    schemaVersion: 1, currency: "MYR", components,
    assets: [...new Set(components.map((part) => part.assetId))].map((id) => ({ id, kind: "placeholder" })),
    slots: [
      demoSlot("bench", "case", null, [0, 25, 0]),
      demoSlot("board-tray", "motherboard", "fixture-case", [0, 100, 0]),
      demoSlot("cpu-socket", "cpu", "fixture-board", [45, 5, 35]),
      demoSlot("dimm-a1", "ram", "fixture-board", [82, 4, 35]),
      demoSlot("psu-bay", "psu", "fixture-case", [0, -100, 0]),
      demoSlot("m2-1", "storage", "fixture-board", [70, 10, 0]),
      demoSlot("cooler-mount", "cooler", "fixture-cpu", [0, 8, 0]),
    ],
  },
  workloadProfiles: [{ id: "fixture-office", label: "Office preview", targetIndexByDimension: { cpu: 100 } }],
  faultTemplates: [{
    id: "fixture-missing-drive", code: "boot-drive-missing", revealWith: "inspect", postStopsAt: "boot",
    allowedRepairs: ["replace"], verifyWith: "storage", clueKey: "preview.drive-inspection",
  }],
  missions: [
    {
      ...missionBase, id: "fixture-build", mode: "build", startingBuild: [], faults: [],
      witnessSolution: { installed, feasibleCostSen: 8000 },
    },
    {
      ...missionBase, id: "fixture-repair", mode: "repair",
      startingBuild: installed.filter((part) => part.instanceId !== "ssd-1"),
      faults: [{ id: "fixture-fault-1", templateId: "fixture-missing-drive",
        target: { kind: "slot", slot: { slotId: "m2-1", ownerInstanceId: "board-1" } } }],
      witnessSolution: { installed, feasibleCostSen: 2000 },
    },
    {
      ...missionBase, id: "fixture-upgrade", mode: "upgrade", startingBuild: installed, faults: [],
      requirements: { ...missionBase.requirements, minimumRamGb: 16 },
      witnessSolution: {
        installed: installed.map((part) => part.instanceId === "ram-1"
          ? demoInstance("ram-2", "fixture-ram-large", "dimm-a1", "board-1") : part),
        feasibleCostSen: 2000,
      },
    },
  ],
});

const previewWorkload = {
  provenance: "simulated", limitingDimension: null, ratioByDimension: { cpu: null }, limitingRatio: null,
};
const previewBaseline = {
  provenance: "simulated", limitingDimension: "cpu", ratioByDimension: { cpu: 1 }, limitingRatio: 1,
};

export function previewInput(mode: EngineInput["mission"]["mode"]): EngineInput {
  const mission = previewFixtures.missions.find((item) => item.mode === mode);
  if (!mission) throw new Error("Preview mission missing");
  return {
    catalog: previewFixtures.catalog,
    mission,
    workloadProfile: previewFixtures.workloadProfiles[0],
    session: session.parse({
      schemaVersion: 1, jobInstanceId: `preview-${mode}-1`, templateId: mission.id, mode,
      seed: 1, revision: 0, power: "off", installed: mission.startingBuild, initialInstalled: mission.startingBuild,
      faultStates: mission.faults.map((fault) => ({ ...fault, status: "hidden" })),
      evidenceLog: [], actionLog: [], diagnosis: null, result: null,
      upgradeBaseline: mode === "upgrade" ? previewBaseline : null,
    }),
  };
}

function isPreview(input: EngineInput): boolean {
  return JSON.stringify(input) === JSON.stringify(previewInput(input.mission.mode));
}

// Scripted shapes for T03. Previews cover blocked states and stay outside production gameplay.
export const previewAdapter: EngineAdapter = {
  check(input) {
    if (!isPreview(input)) return { ok: false, code: "fixture-input-unsupported" };
    const { session, mission } = input;
    return { ok: true, value: checkResult.parse({
      jobInstanceId: session.jobInstanceId, revision: session.revision,
      bootStatus: { status: "not-tested" },
      findings: [{
        code: mission.mode === "upgrade" ? "workload-target-unmet" : "incomplete-build",
        severity: "blocking", partIds: [],
        messageKey: mission.mode === "upgrade" ? "preview.ram-target" : "preview.incomplete", evidence: {},
      }],
      quote: {
        currency: "MYR", priceKind: "demo",
        parts: session.installed.map(({ instanceId, componentId }) => ({ instanceId, componentId, charge: "retained", amountSen: 0 })),
        labourSen: mission.labourSen, totalSen: mission.labourSen, budgetSen: mission.budgetSen,
        remainingSen: mission.budgetSen - mission.labourSen,
      },
      workload: session.upgradeBaseline ?? previewWorkload, upgradeBaseline: session.upgradeBaseline,
      score: { diagnosisOrRequirements: 0, technical: 0, efficiency: 0, procedure: 0, evidence: 0, totalPoints: 0 },
      canDeliver: false,
    }) };
  },
  diagnose(input, command) {
    if (!isPreview(input) || input.mission.mode !== "repair" || command.tool !== "inspect" || command.target !== null) {
      return { ok: false, code: "fixture-input-unsupported" };
    }
    return { ok: true, value: diagnosticEvidence.parse({
      id: "preview-inspection", revision: input.session.revision, tool: "inspect",
      outcome: "fail", postStage: null, partIds: [], messageKey: "preview.drive-inspection",
    }) };
  },
};
