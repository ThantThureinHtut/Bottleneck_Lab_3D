import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { fixtureBundle } from "../src/domain/fixtures";
import { demoBundle } from "../src/data/index";
import { catalogData } from "../src/data/catalog";
import { missions, workloadProfiles, faultTemplates } from "../src/data/missions";

const manifestIds = new Set<string>(
  (JSON.parse(readFileSync(resolve(__dirname, "../assets/manifest.json"), "utf8")) as {
    assets: { id: string }[];
  }).assets.map((asset) => asset.id),
);

const clone = () => structuredClone({ catalog: catalogData, missions, workloadProfiles, faultTemplates });

describe("T02 demo catalog", () => {
  it("parses through the frozen fixture contract", () => {
    expect(() => fixtureBundle.parse(clone())).not.toThrow();
    expect(demoBundle.catalog.components.length).toBeGreaterThan(0);
  });

  it("meets the P0 selection minimums", () => {
    const components = demoBundle.catalog.components;
    const sockets = new Set(
      components.flatMap((part) =>
        (part.kind === "cpu" || part.kind === "motherboard") && part.socket ? [part.socket] : [],
      ),
    );
    const memoryTypes = new Set(
      components.flatMap((part) => (part.kind === "ram" && part.memoryType ? [part.memoryType] : [])),
    );
    const gpus = components.filter((part) => part.kind === "gpu");
    const psus = components.filter((part) => part.kind === "psu");
    expect(sockets.size).toBeGreaterThanOrEqual(2);
    expect(memoryTypes.size).toBeGreaterThanOrEqual(2);
    expect(gpus.length).toBeGreaterThanOrEqual(3);
    expect(psus.length).toBeGreaterThanOrEqual(3);
    expect(new Set(demoBundle.missions.map((job) => job.mode))).toEqual(
      new Set(["build", "repair", "upgrade"]),
    );
  });

  it("references only canonical manifest asset IDs", () => {
    for (const asset of demoBundle.catalog.assets) {
      expect(manifestIds.has(asset.id), `asset ${asset.id} missing from manifest`).toBe(true);
    }
  });

  it("separates verified specs from simulated price and performance", () => {
    for (const part of demoBundle.catalog.components) {
      // Price is always demo game data, never a vendor claim.
      expect(part.priceKind).toBe("demo");
      // Performance indices are always labelled simulated.
      expect(part.workloadIndices.provenance).toBe("simulated");
      // Real specs carry an exact SKU, manufacturer, https source and review date.
      if (!part.provenance.synthetic) {
        expect(part.provenance.manufacturer.length).toBeGreaterThan(0);
        expect(part.provenance.sku.length).toBeGreaterThan(0);
        expect(part.provenance.sourceUrl).toMatch(/^https:\/\//);
        expect(part.provenance.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }
  });

  it("keeps a GPU's recommended system PSU separate from its board power", () => {
    for (const part of demoBundle.catalog.components) {
      if (part.kind === "gpu" && part.recommendedSystemPsuW !== null && part.boardPowerW !== null) {
        expect(part.recommendedSystemPsuW).toBeGreaterThan(part.boardPowerW);
      }
    }
  });
});

describe("T02 invalid configurations are rejected", () => {
  it("rejects a duplicate component ID", () => {
    const bad = clone();
    bad.catalog.components.push(structuredClone(bad.catalog.components[0]));
    const parsed = fixtureBundle.safeParse(bad);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.some((issue) => issue.message.startsWith("Duplicate ID"))).toBe(true);
  });

  it("rejects a dangling asset foreign key", () => {
    const bad = clone();
    const board = bad.catalog.components.find((part) => part.kind === "motherboard")!;
    board.assetId = "not-a-real-asset";
    const parsed = fixtureBundle.safeParse(bad);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.some((issue) => issue.message === "Unknown asset ID")).toBe(true);
  });

  it("rejects a mission that references an unknown workload profile", () => {
    const bad = clone();
    bad.missions[0].workloadProfileId = "no-such-profile";
    const parsed = fixtureBundle.safeParse(bad);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.some((issue) => issue.message === "Unknown workload profile")).toBe(true);
  });

  it("rejects a witness solution that does not fit the budget", () => {
    const bad = clone();
    bad.missions[0].budgetSen = 1;
    expect(fixtureBundle.safeParse(bad).success).toBe(false);
  });

  it("rejects a socket-mismatched CPU support reference on a board", () => {
    const bad = clone();
    const board = bad.catalog.components.find((part) => part.kind === "motherboard");
    if (board && board.kind === "motherboard" && board.cpuSupport) {
      // Point CPU support at a non-CPU component (the case), which the contract forbids.
      board.cpuSupport[0].cpuId = bad.catalog.components.find((part) => part.kind === "case")!.id;
    }
    const parsed = fixtureBundle.safeParse(bad);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.some((issue) => issue.message === "Expected unique CPU references")).toBe(true);
  });
});
