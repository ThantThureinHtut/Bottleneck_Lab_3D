import type { z } from "zod";
import type { workloadProfile, faultTemplate, mission, installedPart } from "../domain/mission";
import { components } from "./catalog";

// T02 demo missions, workload profiles and fault templates (src/data lane).
// Shapes match the frozen T01 contracts; the deterministic engine verifies at T04/T11
// that every witness solution actually solves its mission. Witness solutions are
// developer/test data and are never projected to public UI (see store/selectors).

type WorkloadProfile = z.input<typeof workloadProfile>;
type FaultTemplate = z.input<typeof faultTemplate>;
type Mission = z.input<typeof mission>;
type InstalledPart = z.input<typeof installedPart>;

const priceOf = (id: string): number => {
  const part = components.find((component) => component.id === id);
  if (!part) throw new Error(`Unknown component price: ${id}`);
  return part.priceSen;
};

export const workloadProfiles: WorkloadProfile[] = [
  {
    id: "wp-office",
    label: "Office and web productivity",
    targetIndexByDimension: { cpu: 45, ram: 40, storage: 50 },
  },
  {
    id: "wp-esports-1080p",
    label: "1080p esports gaming",
    targetIndexByDimension: { cpu: 55, gpu: 55, ram: 55, vram: 55, storage: 60 },
  },
  {
    id: "wp-content-1440p",
    label: "Memory-heavy 1440p gaming and content creation",
    targetIndexByDimension: { cpu: 70, gpu: 60, ram: 70, vram: 70, storage: 70 },
  },
  {
    id: "wp-multitasking",
    label: "Research and multitasking",
    targetIndexByDimension: { cpu: 55, ram: 65, storage: 55 },
  },
  {
    id: "wp-media-library",
    label: "Large local media library",
    targetIndexByDimension: { cpu: 55, ram: 50, storage: 70 },
  },
];

export const faultTemplates: FaultTemplate[] = [
  {
    id: "ft-loose-ram",
    code: "loose-ram",
    revealWith: "post",
    postStopsAt: "dram",
    allowedRepairs: ["reseat"],
    verifyWith: "memory",
    clueKey: "fault.loose-ram.clue",
  },
  {
    id: "ft-gpu-power-disconnected",
    code: "gpu-power-disconnected",
    revealWith: "post",
    postStopsAt: "vga",
    allowedRepairs: ["reconnect"],
    verifyWith: "power",
    clueKey: "fault.gpu-power-disconnected.clue",
  },
  {
    id: "ft-boot-drive-missing",
    code: "boot-drive-missing",
    revealWith: "inspect",
    postStopsAt: "boot",
    allowedRepairs: ["replace"],
    verifyWith: "storage",
    clueKey: "fault.boot-drive-missing.clue",
  },
  {
    id: "ft-cooler-issue",
    code: "cooler-issue",
    revealWith: "thermal",
    postStopsAt: null,
    allowedRepairs: ["remount"],
    verifyWith: "thermal",
    clueKey: "fault.cooler-issue.clue",
  },
];

// ---------------------------------------------------------------------------
// Reusable assemblies. Instance IDs name one physical part in a job.
// ---------------------------------------------------------------------------

function part(
  instanceId: string,
  componentId: string,
  slotId: string,
  ownerInstanceId: string | null,
  connections: InstalledPart["connections"] = [],
): InstalledPart {
  return {
    instanceId,
    componentId,
    slot: { slotId, ownerInstanceId },
    condition: "working",
    seated: true,
    connections,
  };
}

// A complete, compatible AM5 build used by the Repair and Upgrade missions.
function am5BaseBuild(): InstalledPart[] {
  return [
    part("case-1", "case-meshify2-compact", "bench", null),
    part("psu-1", "psu-corsair-rm650e", "psu-bay", "case-1"),
    part("board-1", "board-asrock-b650m-hdv", "board-tray", "case-1", [
      { id: "conn-atx24", kind: "atx-24", fromInstanceId: "psu-1", connected: true },
      { id: "conn-eps8", kind: "eps-8", fromInstanceId: "psu-1", connected: true },
    ]),
    part("cpu-1", "cpu-amd-r5-7600", "am5-cpu-socket", "board-1"),
    part("cooler-1", "cooler-bq-pure-rock-2-fx", "am5-cooler-mount", "cpu-1"),
    part("ram-1", "ram-corsair-vengeance-ddr5-32", "am5-dimm-a1", "board-1"),
    part("ssd-1", "ssd-wd-blue-sn580-1tb", "am5-m2-1", "board-1"),
    part("gpu-1", "gpu-nvidia-rtx-4060", "am5-pcie-x16", "board-1", [
      { id: "conn-gpu8", kind: "pcie-8", fromInstanceId: "psu-1", connected: true },
    ]),
  ];
}

// ---------------------------------------------------------------------------
// Build mission: empty bench, customer wants a compatible 1080p esports PC.
// Witness buys every part in the assembly plus labour; must fit the budget.
// ---------------------------------------------------------------------------

const buildWitnessInstalled: InstalledPart[] = [
  part("b-case", "case-meshify2-compact", "bench", null),
  part("b-psu", "psu-corsair-rm650e", "psu-bay", "b-case"),
  part("b-board", "board-asrock-b550-pg4", "board-tray", "b-case", [
    { id: "b-atx24", kind: "atx-24", fromInstanceId: "b-psu", connected: true },
    { id: "b-eps8", kind: "eps-8", fromInstanceId: "b-psu", connected: true },
  ]),
  part("b-cpu", "cpu-amd-r5-5600x", "am4-cpu-socket", "b-board"),
  part("b-cooler", "cooler-bq-pure-rock-2-fx", "am4-cooler-mount", "b-cpu"),
  part("b-ram", "ram-corsair-lpx-ddr4-16", "am4-dimm-a1", "b-board"),
  part("b-ssd", "ssd-wd-blue-sn580-1tb", "am4-m2-1", "b-board"),
  part("b-gpu", "gpu-amd-rx-6600", "am4-pcie-x16", "b-board", [
    { id: "b-gpu8", kind: "pcie-8", fromInstanceId: "b-psu", connected: true },
  ]),
];

const buildLabourSen = 5000;
const buildWitnessCostSen =
  buildWitnessInstalled.reduce((total, line) => total + priceOf(line.componentId), buildLabourSen);

// ---------------------------------------------------------------------------
// Repair starts from the known-good assembly. The engine seeds both faults.
const repairStartingBuild = am5BaseBuild();

const repairLabourSen = 8000;
// Reconnecting a retained cable buys nothing, so the feasible cost is labour only.
const repairWitnessCostSen = repairLabourSen;

// ---------------------------------------------------------------------------
// Upgrade mission: a complete, compatible AM5 build that struggles at 1440p.
// The baseline carries the RTX 4060 (8GB); the witness swaps in the RTX 3060
// (12GB) to meet this mission's simulated graphics-memory target. The starting
// build is mechanically valid and the indices are specific to the chosen workload.
// Retained parts cost zero; only the newly purchased GPU is charged.
// ---------------------------------------------------------------------------

const upgradeBaselineBuild: InstalledPart[] = am5BaseBuild();

const upgradeWitnessInstalled: InstalledPart[] = upgradeBaselineBuild.map((line) =>
  line.instanceId === "gpu-1"
    ? part("gpu-2", "gpu-nvidia-rtx-3060", "am5-pcie-x16", "board-1", [
        { id: "conn-gpu8-2", kind: "pcie-8", fromInstanceId: "psu-1", connected: true },
      ])
    : line,
);

const upgradeLabourSen = 6000;
// Only the newly purchased RTX 3060 (12GB) is charged; every retained part is zero.
const upgradeWitnessCostSen = priceOf("gpu-nvidia-rtx-3060") + upgradeLabourSen;

const officeBuild = am5BaseBuild().filter(({ instanceId }) => instanceId !== "gpu-1").map((line) =>
  line.instanceId === "ssd-1" ? { ...line, componentId: "ssd-wd-blue-sn580-500gb" } : line,
);
const bootDriveRepair = am5BaseBuild().map((line) =>
  line.instanceId === "ssd-1" ? { ...line, instanceId: "ssd-replacement" } : line,
);
const multitaskingBase = buildWitnessInstalled.map((line) =>
  line.instanceId === "b-ram" ? { ...line, componentId: "ram-corsair-lpx-ddr4-8" } : line,
);
const multitaskingUpgrade = multitaskingBase.map((line) =>
  line.instanceId === "b-ram" ? { ...line, instanceId: "b-ram-upgrade", componentId: "ram-corsair-lpx-ddr4-16" } : line,
);
const mediaLibraryBase = am5BaseBuild().map((line) =>
  line.instanceId === "ssd-1" ? { ...line, componentId: "ssd-wd-blue-sn580-500gb" } : line,
);
const mediaLibraryUpgrade = mediaLibraryBase.map((line) =>
  line.instanceId === "ssd-1" ? { ...line, instanceId: "ssd-upgrade", componentId: "ssd-wd-blue-sn580-1tb" } : line,
);
const officeRequirements = { minimumRamGb: 16, minimumVramGb: 0, minimumStorageGb: 500, minimumWorkloadRatio: 0.9 };

export const missions: Mission[] = [
  {
    id: "mission-build-esports",
    mode: "build",
    budgetSen: 360000,
    labourSen: buildLabourSen,
    workloadProfileId: "wp-esports-1080p",
    requirements: {
      minimumRamGb: 16,
      minimumVramGb: 8,
      minimumStorageGb: 500,
      minimumWorkloadRatio: 0.9,
    },
    customerFacts: {
      title: "First gaming PC on a budget",
      summary:
        "Customer wants a reliable 1080p esports build. Needs at least 16GB RAM, an 8GB GPU and a 500GB+ drive, all within budget.",
    },
    startingBuild: [],
    faults: [],
    witnessSolution: { installed: buildWitnessInstalled, feasibleCostSen: buildWitnessCostSen },
  },
  {
    id: "mission-repair-no-display",
    mode: "repair",
    budgetSen: 50000,
    labourSen: repairLabourSen,
    workloadProfileId: "wp-esports-1080p",
    requirements: {
      minimumRamGb: 16,
      minimumVramGb: 8,
      minimumStorageGb: 500,
      minimumWorkloadRatio: 0.9,
    },
    customerFacts: {
      title: "No display after moving the PC",
      summary:
        "The PC powers on with fans spinning but shows no image. It worked before a house move. Diagnose and repair within budget.",
    },
    startingBuild: repairStartingBuild,
    faults: [
      { id: "fault-ram-seating", templateId: "ft-loose-ram", target: { kind: "part", instanceId: "ram-1" } },
      {
        id: "fault-gpu-power",
        templateId: "ft-gpu-power-disconnected",
        target: { kind: "connection", instanceId: "gpu-1", connectionId: "conn-gpu8" },
      },
    ],
    witnessSolution: { installed: am5BaseBuild(), feasibleCostSen: repairWitnessCostSen },
  },
  {
    id: "mission-upgrade-1440p",
    mode: "upgrade",
    budgetSen: 150000,
    labourSen: upgradeLabourSen,
    workloadProfileId: "wp-content-1440p",
    requirements: {
      minimumRamGb: 16,
      minimumVramGb: 12,
      minimumStorageGb: 500,
      minimumWorkloadRatio: 0.9,
    },
    customerFacts: {
      title: "More graphics memory for 1440p",
      summary:
        "A working PC needs at least 12 GB of graphics memory for 1440p textures and content work. Keep the rest of the PC if possible.",
    },
    startingBuild: upgradeBaselineBuild,
    faults: [],
    witnessSolution: { installed: upgradeWitnessInstalled, feasibleCostSen: upgradeWitnessCostSen },
  },
  {
    id: "mission-build-office",
    mode: "build",
    budgetSen: 270000,
    labourSen: buildLabourSen,
    workloadProfileId: "wp-office",
    requirements: officeRequirements,
    customerFacts: {
      title: "An office PC on a tight budget",
      summary: "Build a PC for browsing and documents. A CPU with built-in graphics can save money.",
    },
    startingBuild: [],
    faults: [],
    witnessSolution: {
      installed: officeBuild,
      feasibleCostSen: officeBuild.reduce((total, line) => total + priceOf(line.componentId), buildLabourSen),
    },
  },
  {
    id: "mission-repair-boot-drive",
    mode: "repair",
    budgetSen: 38000,
    labourSen: repairLabourSen,
    workloadProfileId: "wp-office",
    requirements: { ...officeRequirements, minimumStorageGb: 1000 },
    customerFacts: {
      title: "The PC can’t find its boot drive",
      summary: "The display works, but the PC won’t start the operating system. Find the cause and restore startup.",
    },
    startingBuild: am5BaseBuild(),
    faults: [{ id: "fault-drive", templateId: "ft-boot-drive-missing", target: { kind: "part", instanceId: "ssd-1" } }],
    witnessSolution: { installed: bootDriveRepair, feasibleCostSen: priceOf("ssd-wd-blue-sn580-1tb") + repairLabourSen },
  },
  {
    id: "mission-repair-overheating",
    mode: "repair",
    budgetSen: 10000,
    labourSen: repairLabourSen,
    workloadProfileId: "wp-office",
    requirements: officeRequirements,
    customerFacts: {
      title: "The PC overheats after cleaning",
      summary: "The PC starts normally, then overheats. Find the cause and fix it without replacing working parts.",
    },
    startingBuild: am5BaseBuild(),
    faults: [{ id: "fault-cooler", templateId: "ft-cooler-issue", target: { kind: "part", instanceId: "cooler-1" } }],
    witnessSolution: { installed: am5BaseBuild(), feasibleCostSen: repairLabourSen },
  },
  {
    id: "mission-upgrade-memory",
    mode: "upgrade",
    budgetSen: 25000,
    labourSen: 4000,
    workloadProfileId: "wp-multitasking",
    requirements: { ...officeRequirements, minimumVramGb: 8 },
    customerFacts: {
      title: "Too many tabs, too little memory",
      summary: "Upgrade an older PC for smoother multitasking. Keep the current motherboard and choose memory that fits.",
    },
    startingBuild: multitaskingBase,
    faults: [],
    witnessSolution: { installed: multitaskingUpgrade, feasibleCostSen: priceOf("ram-corsair-lpx-ddr4-16") + 4000 },
  },
  {
    id: "mission-upgrade-storage",
    mode: "upgrade",
    budgetSen: 35000,
    labourSen: 5000,
    workloadProfileId: "wp-media-library",
    requirements: { ...officeRequirements, minimumStorageGb: 1000 },
    customerFacts: {
      title: "Make room for a media library",
      summary: "The drive is full. Upgrade it to at least 1 TB and keep the rest of the PC within budget.",
    },
    startingBuild: mediaLibraryBase,
    faults: [],
    witnessSolution: { installed: mediaLibraryUpgrade, feasibleCostSen: priceOf("ssd-wd-blue-sn580-1tb") + 5000 },
  },
];
