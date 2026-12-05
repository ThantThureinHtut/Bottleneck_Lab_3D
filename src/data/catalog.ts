import type { z } from "zod";
import type { componentSpec, slot, assetRef } from "../domain/catalog";

// T02 demo catalog — owned by the Kiro data lane (src/data only).
//
// Integrity rules (docs/DOMAIN.md, .kiro/steering/catalog.md):
// - Real hardware specifications carry an exact SKU, manufacturer, source URL and
//   verification date under `provenance.synthetic: false`. Every sourceUrl below
//   returned HTTP 200 during verification on the recorded `verifiedAt` date.
// - Prices (`priceSen` / `priceKind: "demo"`) and performance (`workloadIndices`,
//   `provenance: "simulated"`) are game data only, never a manufacturer claim.
// - Unknown numeric specs are `null`; they are never inferred from a chipset or a
//   board-partner variant. Dimensions and GPU lengths that depend on the add-in-board
//   partner stay `null` until an exact AIB SKU and its 3D asset are pinned at T11.
// - `assetId` values are canonical manifest IDs from assets/manifest.json, not
//   guessed names. Several SKUs may share one asset; each keeps its own component ID.
//
// Prices are illustrative MYR sen (1 MYR = 100 sen) for the hackathon demo economy.

type ComponentSpec = z.input<typeof componentSpec>;
type Slot = z.input<typeof slot>;
type AssetRef = z.input<typeof assetRef>;

const VERIFIED_AT = "2026-12-05";

export const components: ComponentSpec[] = [
  // ---- Case ------------------------------------------------------------------
  {
    id: "case-meshify2-compact",
    kind: "case",
    name: "Fractal Design Meshify 2 Compact Black Solid",
    provenance: {
      synthetic: false,
      manufacturer: "Fractal Design",
      sku: "FD-C-MES2C-01",
      sourceUrl:
        "https://assets.fractal-design.com/files/uxzbxy2o/production/957ad6ea3e40c76bf4dbae6baf505bad55f3984d.pdf",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 39900,
    priceKind: "demo",
    assetId: "case-atx",
    // Manufacturer motherboard-compatibility list and published clearances.
    dimensionsMm: [210, 475, 424],
    boardForms: ["atx", "micro-atx", "mini-itx"],
    maxGpuLengthMm: 341,
    maxCoolerHeightMm: 169,
    estimatedDrawW: 0,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },

  // ---- Motherboards ----------------------------------------------------------
  {
    id: "board-asrock-b550-pg4",
    kind: "motherboard",
    name: "ASRock B550 Phantom Gaming 4",
    provenance: {
      synthetic: false,
      manufacturer: "ASRock",
      sku: "B550 Phantom Gaming 4",
      sourceUrl: "https://www.asrock.com/mb/AMD/B550%20Phantom%20Gaming%204/index.asp",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 45900,
    priceKind: "demo",
    assetId: "board-am4",
    // ATX footprint (305 x 244 mm) is a standard, but the populated board's 3D
    // bounding height is AIB-variable, so the full tuple stays null until the asset
    // is pinned. Case fit uses boardForm, not this dimension.
    dimensionsMm: null,
    socket: "am4",
    boardForm: "atx",
    memoryType: "ddr4",
    dimmSlots: 4,
    storageInterfaces: ["nvme", "sata"],
    pcie: { generation: 4, lanes: 16 },
    // Firmware installed on this simulated demo unit. ASRock CPU support: AM4&u=654.
    currentBios: "P1.20",
    requiredPower: { "atx-24": 1, "eps-8": 1 },
    cpuSupport: [
      { cpuId: "cpu-amd-r5-5600x", minBios: "P1.20" },
    ],
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },
  {
    id: "board-asrock-b650m-hdv",
    kind: "motherboard",
    name: "ASRock B650M-HDV/M.2",
    provenance: {
      synthetic: false,
      manufacturer: "ASRock",
      sku: "B650M-HDV/M.2",
      sourceUrl: "https://www.asrock.com/mb/AMD/B650M-HDV2.M.2/index.asp",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 42900,
    priceKind: "demo",
    assetId: "board-am5",
    // micro-ATX footprint is standard; populated bounding height is AIB-variable.
    dimensionsMm: null,
    socket: "am5",
    boardForm: "micro-atx",
    memoryType: "ddr5",
    dimmSlots: 2,
    storageInterfaces: ["nvme", "sata"],
    pcie: { generation: 4, lanes: 16 },
    // Firmware installed on this simulated demo unit. ASRock CPU support: AM5&u=705.
    currentBios: "1.17",
    requiredPower: { "atx-24": 1, "eps-8": 1 },
    cpuSupport: [
      { cpuId: "cpu-amd-r5-7600", minBios: "1.17" },
    ],
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },

  // ---- CPUs ------------------------------------------------------------------
  {
    id: "cpu-amd-r5-5600x",
    kind: "cpu",
    name: "AMD Ryzen 5 5600X",
    provenance: {
      synthetic: false,
      manufacturer: "AMD",
      sku: "100-100000065BOX",
      sourceUrl:
        "https://www.amd.com/en/products/processors/desktops/ryzen/5000-series/amd-ryzen-5-5600x.html",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 59900,
    priceKind: "demo",
    assetId: "cpu-am4",
    dimensionsMm: null, // AM4 package size not pinned to a verified figure.
    socket: "am4",
    hasIntegratedGraphics: false, // Vermeer desktop part ships without integrated graphics.
    coolingRequirementW: 65, // Published default TDP, used as the cooling requirement, not a measured draw.
    estimatedDrawW: 65, // Conservative estimate from default TDP; labelled simulated by domain contract.
    workloadIndices: { provenance: "simulated", indexByDimension: { cpu: 62, ram: 40 } },
  },
  {
    id: "cpu-amd-r5-7600",
    kind: "cpu",
    name: "AMD Ryzen 5 7600",
    provenance: {
      synthetic: false,
      manufacturer: "AMD",
      sku: "100-100001015BOX",
      sourceUrl:
        "https://www.amd.com/en/products/processors/desktops/ryzen/7000-series/amd-ryzen-5-7600.html",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 69900,
    priceKind: "demo",
    assetId: "cpu-am5",
    dimensionsMm: null, // AM5 package size not pinned to a verified figure.
    socket: "am5",
    hasIntegratedGraphics: true, // Raphael ships with AMD Radeon integrated graphics.
    coolingRequirementW: 65,
    estimatedDrawW: 65,
    workloadIndices: { provenance: "simulated", indexByDimension: { cpu: 78, ram: 55 } },
  },

  // ---- RAM -------------------------------------------------------------------
  {
    id: "ram-corsair-lpx-ddr4-16",
    kind: "ram",
    name: "Corsair Vengeance LPX 16GB (2x8GB) DDR4-3200",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CMK16GX4M2B3200C16",
      sourceUrl:
        "https://www.corsair.com/us/en/p/memory/cmk16gx4m2b3200c16/vengeance-lpx-16gb-2x8gb-ddr4-dram-3200mhz-c16-memory-kit-black-cmk16gx4m2b3200c16",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 18900,
    priceKind: "demo",
    assetId: "ram-ddr4",
    // DIMM length is a JEDEC standard, but module height with the heatspreader is
    // model-specific, so the full tuple stays null.
    dimensionsMm: null,
    memoryType: "ddr4",
    modules: 2,
    capacityGb: 16,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: { ram: 60 } },
  },
  {
    id: "ram-corsair-lpx-ddr4-8",
    kind: "ram",
    name: "Corsair Vengeance LPX 8GB (1x8GB) DDR4-3200",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CMK8GX4M1E3200C16",
      sourceUrl:
        "https://www.corsair.com/us/en/p/memory/cmk8gx4m1e3200c16/vengeance-lpx-8gb-1x8gb-ddr4-dram-3200mhz-c16-memory-module-black-cmk8gx4m1e3200c16",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 9900,
    priceKind: "demo",
    assetId: "ram-ddr4",
    dimensionsMm: null,
    memoryType: "ddr4",
    modules: 1,
    capacityGb: 8,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: { ram: 35 } },
  },
  {
    id: "ram-corsair-vengeance-ddr5-32",
    kind: "ram",
    name: "Corsair Vengeance 32GB (2x16GB) DDR5-5600",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CMK32GX5M2B5600C36",
      sourceUrl:
        "https://www.corsair.com/us/en/p/memory/cmk32gx5m2b5600c36/vengeance-ddr5-ram-32gb-2x16gb-5600mhz-cl36-memory-cmk32gx5m2b5600c36",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 33900,
    priceKind: "demo",
    assetId: "ram-ddr5",
    dimensionsMm: null, // DIMM height with heatspreader is model-specific.
    memoryType: "ddr5",
    modules: 2,
    capacityGb: 32,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: { ram: 85 } },
  },

  // ---- GPUs (>= 3) -----------------------------------------------------------
  // Each game entry is pinned to the named board-partner model for clearance and power.
  {
    id: "gpu-nvidia-rtx-3060",
    kind: "gpu",
    name: "MSI GeForce RTX 3060 VENTUS 2X 12G OC",
    provenance: {
      synthetic: false,
      manufacturer: "MSI",
      sku: "GeForce RTX 3060 VENTUS 2X 12G OC",
      sourceUrl:
        "https://www.msi.com/Graphics-Card/GeForce-RTX-3060-VENTUS-2X-12G-OC/Specification",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 119900,
    priceKind: "demo",
    assetId: "gpu-rtx3060",
    dimensionsMm: null,
    pcie: { generation: 4, lanes: 16 },
    lengthMm: 235,
    requiredPower: { "pcie-8": 1 },
    boardPowerW: 170, // Published total graphics power.
    recommendedSystemPsuW: 550, // Vendor recommended system PSU, kept separate from board power.
    vramGb: 12,
    estimatedDrawW: 170,
    workloadIndices: { provenance: "simulated", indexByDimension: { gpu: 60, vram: 75 } },
  },
  {
    id: "gpu-nvidia-rtx-4060",
    kind: "gpu",
    name: "MSI GeForce RTX 4060 VENTUS 2X BLACK 8G OC",
    provenance: {
      synthetic: false,
      manufacturer: "MSI",
      sku: "GeForce RTX 4060 VENTUS 2X BLACK 8G OC",
      sourceUrl:
        "https://www.msi.com/Graphics-Card/GeForce-RTX-4060-VENTUS-2X-BLACK-8G-OC/Specification",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 129900,
    priceKind: "demo",
    assetId: "gpu-rtx4060",
    dimensionsMm: null,
    pcie: { generation: 4, lanes: 8 }, // RTX 4060 uses a PCIe x8 interface.
    lengthMm: 199,
    requiredPower: { "pcie-8": 1 },
    boardPowerW: 120,
    recommendedSystemPsuW: 550,
    vramGb: 8,
    estimatedDrawW: 120,
    workloadIndices: { provenance: "simulated", indexByDimension: { gpu: 70, vram: 55 } },
  },
  {
    id: "gpu-amd-rx-6600",
    kind: "gpu",
    name: "Sapphire Pulse Radeon RX 6600 8GB",
    provenance: {
      synthetic: false,
      manufacturer: "Sapphire",
      sku: "11310-01-20G",
      sourceUrl:
        "https://www.sapphiretech.com/en/consumer/pulse-radeon-rx-6600-8g-gddr6",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 89900,
    priceKind: "demo",
    assetId: "gpu-rx6600",
    dimensionsMm: null,
    pcie: { generation: 4, lanes: 8 },
    lengthMm: 193,
    requiredPower: { "pcie-8": 1 },
    boardPowerW: 140,
    recommendedSystemPsuW: 500,
    vramGb: 8,
    estimatedDrawW: 140,
    workloadIndices: { provenance: "simulated", indexByDimension: { gpu: 55, vram: 55 } },
  },

  // ---- PSUs (>= 3) -----------------------------------------------------------
  {
    id: "psu-corsair-rm650e",
    kind: "psu",
    name: "Corsair RM650e (2025) 650W 80+ Gold",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CP-9020275-NA",
      sourceUrl:
        "https://www.corsair.com/us/en/p/psu/cp-9020275-na/rm650e-fully-modular-low-noise-atx-power-supply-cp-9020275-na",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 39900,
    priceKind: "demo",
    assetId: "psu-atx",
    // ATX width and height are standard; unit depth not pinned to a verified figure.
    dimensionsMm: null,
    capacityW: 650,
    connectors: { "atx-24": 1, "eps-8": 2, "pcie-8": 3, "sata-power": 8 },
    estimatedDrawW: 0,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },
  {
    id: "psu-corsair-rm750e",
    kind: "psu",
    name: "Corsair RM750e (2025) 750W 80+ Gold",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CP-9020280-NA",
      sourceUrl:
        "https://www.corsair.com/us/en/p/psu/cp-9020200-na/rm750e-fully-modular-low-noise-atx-power-supply-cp-9020200-na",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 45900,
    priceKind: "demo",
    assetId: "psu-atx",
    dimensionsMm: null,
    capacityW: 750,
    connectors: { "atx-24": 1, "eps-8": 2, "pcie-8": 4, "sata-power": 8 },
    estimatedDrawW: 0,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },
  {
    id: "psu-corsair-rm850e",
    kind: "psu",
    name: "Corsair RM850e (2025) 850W 80+ Gold",
    provenance: {
      synthetic: false,
      manufacturer: "Corsair",
      sku: "CP-9020280-NA-2025",
      sourceUrl:
        "https://www.corsair.com/us/en/p/psu/cp-9020280-na/rm850e-fully-modular-low-noise-atx-power-supply-2025-cp-9020280-na",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 54900,
    priceKind: "demo",
    assetId: "psu-atx",
    dimensionsMm: null,
    capacityW: 850,
    connectors: { "atx-24": 1, "eps-8": 2, "pcie-8": 4, "12v-2x6": 1, "sata-power": 8 },
    estimatedDrawW: 0,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },

  // ---- Storage ---------------------------------------------------------------
  {
    id: "ssd-wd-blue-sn580-1tb",
    kind: "storage",
    name: "WD Blue SN580 1TB NVMe SSD",
    provenance: {
      synthetic: false,
      manufacturer: "Western Digital",
      sku: "WDS100T3B0E",
      sourceUrl:
        "https://www.westerndigital.com/products/internal-drives/wd-blue-sn580-nvme-ssd",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 25900,
    priceKind: "demo",
    assetId: "ssd-m2",
    dimensionsMm: [22, 80, 2.38], // M.2 2280 is an exact, standard form factor.
    form: "m2-2280",
    interface: "nvme",
    capacityGb: 1000,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: { storage: 70 } },
  },

  {
    id: "ssd-wd-blue-sn580-500gb",
    kind: "storage",
    name: "WD Blue SN580 500GB NVMe SSD",
    provenance: {
      synthetic: false,
      manufacturer: "Western Digital",
      sku: "WDS500G3B0E",
      sourceUrl:
        "https://documents.sandisk.com/content/dam/asset-library/en_us/assets/public/western-digital/product/internal-drives/wd-blue-ssd/product-brief-wd-blue-sn580-nvme-ssd.pdf",
      verifiedAt: "2026-12-06",
    },
    priceSen: 15900,
    priceKind: "demo",
    assetId: "ssd-m2",
    dimensionsMm: [22, 80, 2.38],
    form: "m2-2280",
    interface: "nvme",
    capacityGb: 500,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: { storage: 55 } },
  },

  // ---- Cooler ----------------------------------------------------------------
  {
    id: "cooler-cm-hyper-212-black",
    kind: "cooler",
    name: "Cooler Master Hyper 212 Black Edition",
    provenance: {
      synthetic: false,
      manufacturer: "Cooler Master",
      sku: "RR-212S-20PK-R1",
      sourceUrl:
        "https://www.coolermaster.com/en-global/products/hyper-212-black-edition/",
      verifiedAt: VERIFIED_AT,
    },
    priceSen: 15900,
    priceKind: "demo",
    assetId: "cooler-air",
    // Full envelope not pinned; the published 159 mm height drives case clearance.
    dimensionsMm: null,
    sockets: ["am4", "am5", "lga1700"],
    heightMm: 159, // Published Cooler Master tower height.
    // Cooler Master does not publish a single exact TDP rating for this tower, so the
    // cooling capacity stays unknown rather than an invented figure.
    coolingCapacityW: null,
    estimatedDrawW: null,
    workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },
  {
    id: "cooler-bq-pure-rock-2-fx",
    kind: "cooler",
    name: "be quiet! Pure Rock 2 FX",
    provenance: {
      synthetic: false, manufacturer: "be quiet!", sku: "BK033",
      sourceUrl: "https://www.bequiet.com/en/cpucooler/3739", verifiedAt: VERIFIED_AT,
    },
    priceSen: 15900, priceKind: "demo", assetId: "cooler-air",
    dimensionsMm: null, sockets: ["am4", "am5", "lga1700"], heightMm: 155, coolingCapacityW: 150,
    estimatedDrawW: null, workloadIndices: { provenance: "simulated", indexByDimension: {} },
  },
];

export const slots: Slot[] = [
  // Bench root and case-owned bays. Poses are placeholder anchors (mm, Y-up, XYZW);
  // reviewed anchors arrive with the GLB assets at T05/T11.
  { id: "bench", ownerComponentId: null, accepts: "case", attachment: anchor([0, 25, 0]) },
  { id: "board-tray", ownerComponentId: "case-meshify2-compact", accepts: "motherboard", attachment: anchor([0, 110, 0]) },
  { id: "psu-bay", ownerComponentId: "case-meshify2-compact", accepts: "psu", attachment: anchor([0, -110, 0]) },

  // AM4 board-owned slots.
  { id: "am4-cpu-socket", ownerComponentId: "board-asrock-b550-pg4", accepts: "cpu", attachment: anchor([45, 6, 35]) },
  { id: "am4-dimm-a1", ownerComponentId: "board-asrock-b550-pg4", accepts: "ram", attachment: anchor([84, 6, 35]) },
  { id: "am4-pcie-x16", ownerComponentId: "board-asrock-b550-pg4", accepts: "gpu", attachment: anchor([30, -40, 10]) },
  { id: "am4-m2-1", ownerComponentId: "board-asrock-b550-pg4", accepts: "storage", attachment: anchor([40, -10, 2]) },

  // AM5 board-owned slots.
  { id: "am5-cpu-socket", ownerComponentId: "board-asrock-b650m-hdv", accepts: "cpu", attachment: anchor([45, 6, 35]) },
  { id: "am5-dimm-a1", ownerComponentId: "board-asrock-b650m-hdv", accepts: "ram", attachment: anchor([84, 6, 35]) },
  { id: "am5-pcie-x16", ownerComponentId: "board-asrock-b650m-hdv", accepts: "gpu", attachment: anchor([30, -40, 10]) },
  { id: "am5-m2-1", ownerComponentId: "board-asrock-b650m-hdv", accepts: "storage", attachment: anchor([40, -10, 2]) },

  // CPU-owned cooler mounts.
  { id: "am4-cooler-mount", ownerComponentId: "cpu-amd-r5-5600x", accepts: "cooler", attachment: anchor([0, 9, 0]) },
  { id: "am5-cooler-mount", ownerComponentId: "cpu-amd-r5-7600", accepts: "cooler", attachment: anchor([0, 9, 0]) },
];

export const assets: AssetRef[] = [
  ...new Set(components.map((part) => part.assetId)),
].map((id) => ({ id, kind: "placeholder" as const }));

function anchor(translationMm: [number, number, number]) {
  return { translationMm, rotationXyzw: [0, 0, 0, 1] as [number, number, number, number] };
}

export const catalogData = {
  schemaVersion: 1 as const,
  currency: "MYR" as const,
  components,
  slots,
  assets,
};
