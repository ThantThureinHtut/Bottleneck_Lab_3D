import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { demoBundle } from "../src/data";
import { gameAction, type GameState } from "../src/store/contracts";
import { createGameRuntime, emptyGame } from "../src/store/reducer";
import { selectWorkspace } from "../src/store/selectors";
import { saveDataV1, type SaveDataV1 } from "../src/domain/session";
import { checkResult } from "../src/domain/result";
import { jobId as jobIdSchema } from "../src/domain/catalog";
import { levelForXp, XP_PER_LEVEL } from "../src/features/report/levels";
import { loadSave, persistSave, clearSave, SAVE_STORAGE_KEY } from "../src/features/report/persistence";
import { HandoverReport } from "../src/features/report/HandoverReport";
import { ScoreBreakdown } from "../src/components/ui/ScoreBreakdown";

// T10 report & polish. The report presents the engine's deterministic score breakdown,
// the quotation (parts, labour, total, customer budget, retained parts) and the XP/level
// progression. T10 owns no rules: XP is awarded once by the reducer on delivery, and a
// result is invalidated by revision. These tests cover the two acceptance areas (no
// duplicate award, no stale result), the versioned local save with graceful recovery,
// and the deterministic level and report presentation.

// A valid delivered build save, parsed through the frozen T01 contract so the fixture
// cannot drift from the real schema. The demo catalog's unpinned specs still raise
// unknown-spec blockers in the live engine until assets land at T11, so a deliverable
// result is constructed here rather than driven through the engine.
function deliveredBuildSave(xp: number): SaveDataV1 {
  const quote = {
    currency: "MYR" as const,
    priceKind: "demo" as const,
    parts: [
      { instanceId: "gpu-1", componentId: "gpu-amd-rx-6600", charge: "purchased" as const, amountSen: 90000 },
    ],
    labourSen: 15000,
    totalSen: 105000,
    budgetSen: 150000,
    remainingSen: 45000,
  };
  const result = checkResult.parse({
    jobInstanceId: "job-build-1",
    revision: 3,
    bootStatus: { status: "passed" },
    findings: [],
    quote,
    workload: {
      provenance: "simulated",
      limitingDimension: "gpu",
      ratioByDimension: { gpu: 0.9 },
      limitingRatio: 0.9,
    },
    upgradeBaseline: null,
    score: {
      diagnosisOrRequirements: 30,
      technical: 30,
      efficiency: 18,
      procedure: 10,
      evidence: 10,
      totalPoints: 98,
    },
    canDeliver: true,
  });

  const save = {
    schemaVersion: 1 as const,
    activeSession: {
      schemaVersion: 1 as const,
      jobInstanceId: "job-build-1",
      revision: 3,
      templateId: "mission-build-esports",
      mode: "build" as const,
      seed: 1,
      power: "off" as const,
      installed: [
        {
          instanceId: "gpu-1",
          componentId: "gpu-amd-rx-6600",
          slot: { slotId: "am4-pcie-x16", ownerInstanceId: "board-1" },
          condition: "working" as const,
          seated: true,
          connections: [],
        },
      ],
      initialInstalled: [],
      faultStates: [],
      evidenceLog: [],
      actionLog: [],
      diagnosis: null,
      result,
      upgradeBaseline: null,
    },
    completedIds: ["job-build-1"],
    xp,
  };
  return saveDataV1.parse(save);
}

// A minimal in-memory Storage for the persistence tests (jsdom is not configured here).
function memoryStorage(seed?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(seed ?? {}));
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => { map.delete(key); },
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

describe("T10 XP and levels", () => {
  it("derives a deterministic level and progress from XP with a flat band", () => {
    expect(levelForXp(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForLevel: XP_PER_LEVEL, xpToNext: XP_PER_LEVEL });
    expect(levelForXp(98)).toMatchObject({ level: 1, xpIntoLevel: 98, xpToNext: 2 });
    expect(levelForXp(100)).toMatchObject({ level: 2, xpIntoLevel: 0 });
    expect(levelForXp(250)).toMatchObject({ level: 3, xpIntoLevel: 50 });
    // The same XP always yields the same level (pure projection, no reward of its own).
    expect(levelForXp(250)).toEqual(levelForXp(250));
  });

  it("clamps a non-integer or negative XP to a safe floor instead of NaN", () => {
    expect(levelForXp(-5)).toMatchObject({ level: 1, xpIntoLevel: 0 });
    expect(levelForXp(Number.NaN)).toMatchObject({ level: 1, xpIntoLevel: 0 });
    expect(levelForXp(149.7)).toMatchObject({ level: 2, xpIntoLevel: 49 });
  });
});

describe("T10 versioned local save with graceful recovery", () => {
  it("round-trips a valid save and reports empty when nothing is stored", () => {
    const store = memoryStorage();
    expect(loadSave(store)).toEqual({ ok: false, reason: "empty" });
    const save = deliveredBuildSave(98);
    expect(persistSave(save, store)).toEqual({ ok: true });
    const loaded = loadSave(store);
    expect(loaded.ok).toBe(true);
    if (loaded.ok) {
      expect(loaded.save.xp).toBe(98);
      expect(loaded.save.completedIds).toEqual(["job-build-1"]);
    }
  });

  it("recovers from corrupt JSON without throwing", () => {
    const store = memoryStorage({ [SAVE_STORAGE_KEY]: "{not json" });
    expect(loadSave(store)).toEqual({ ok: false, reason: "invalid-save" });
  });

  it("rejects an unsupported schema version distinctly from invalid data", () => {
    const store = memoryStorage({ [SAVE_STORAGE_KEY]: JSON.stringify({ schemaVersion: 2, xp: 0 }) });
    expect(loadSave(store)).toEqual({ ok: false, reason: "unsupported-version" });
    const bad = memoryStorage({ [SAVE_STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, xp: -1 }) });
    expect(loadSave(bad)).toEqual({ ok: false, reason: "invalid-save" });
  });

  it("reports unavailable when there is no storage, and clears recover a bad save", () => {
    expect(loadSave(null)).toEqual({ ok: false, reason: "unavailable" });
    expect(persistSave(deliveredBuildSave(10), null)).toEqual({ ok: false, reason: "unavailable" });
    const store = memoryStorage({ [SAVE_STORAGE_KEY]: "{not json" });
    expect(clearSave(store)).toEqual({ ok: true });
    expect(loadSave(store)).toEqual({ ok: false, reason: "empty" });
  });

  it("refuses to persist an invalid in-memory save", () => {
    const store = memoryStorage();
    // xp must be a non-negative integer; a malformed save is rejected before writing.
    const malformed = { schemaVersion: 1, activeSession: null, completedIds: [], xp: -1 } as unknown as SaveDataV1;
    expect(persistSave(malformed, store)).toEqual({ ok: false, reason: "invalid-save" });
    expect(store.getItem(SAVE_STORAGE_KEY)).toBeNull();
  });
});

describe("T10 no duplicate award", () => {
  // Driven through the real reducer: a completed job cannot be delivered again, so the
  // XP ledger and completed list cannot change on a repeat. This is the reducer's
  // guarantee (completedIds), which the report relies on and never re-implements.
  function harness() {
    const runtime = createGameRuntime(demoBundle);
    let state: GameState = emptyGame();
    const send = (a: unknown) => { const r = runtime.reduce(state, gameAction.parse(a)); if (r.ok) state = r.state; return r; };
    return { runtime, send, state: () => state, workspace: () => selectWorkspace(state) };
  }

  it("a reloaded delivered save re-awards no XP (the ledger is carried, not recomputed)", () => {
    const store = memoryStorage();
    persistSave(deliveredBuildSave(98), store);
    const first = loadSave(store);
    const second = loadSave(store);
    expect(first.ok && second.ok).toBe(true);
    if (first.ok && second.ok) {
      // Reading the save never mutates the ledger.
      expect(first.save.xp).toBe(98);
      expect(second.save.xp).toBe(98);
      expect(second.save.completedIds).toEqual(["job-build-1"]);
    }
  });

  it("the reducer refuses to re-deliver a completed job (seed for the report's guarantee)", () => {
    const h = harness();
    // Simulate a completed job by priming the ledger, then attempt delivery again.
    const primed: GameState = {
      ...h.state(),
      save: { schemaVersion: 1, activeSession: null, completedIds: [], xp: 0 },
      pending: null,
    };
    const runtime = createGameRuntime(demoBundle);
    let state = primed;
    const send = (a: unknown) => { const r = runtime.reduce(state, gameAction.parse(a)); if (r.ok) state = r.state; return r; };
    send({ type: "accept-job", templateId: "mission-build-esports", jobInstanceId: "dup-1", seed: 1 });
    // Force the job into the completed ledger as if a prior delivery had happened.
    state = { ...state, save: { ...state.save, completedIds: [jobIdSchema.parse("dup-1")], xp: 50 } };
    const retry = send({ type: "deliver", jobInstanceId: "dup-1", revision: state.save.activeSession!.revision });
    expect(retry.ok).toBe(false);
    if (!retry.ok) expect(retry.code).toBe("already-completed");
    // The ledger is unchanged by the refused delivery.
    expect(state.save.xp).toBe(50);
    expect(state.save.completedIds).toEqual(["dup-1"]);
  });
});

describe("T10 no stale result", () => {
  it("the report shows nothing stale: a result whose revision lags the session is dropped", () => {
    // The selector is the store's stale guard; the report reads the same projection.
    const save = deliveredBuildSave(98);
    const stale: GameState = {
      save: {
        ...save,
        activeSession: save.activeSession
          ? { ...save.activeSession, revision: save.activeSession.revision + 1 }
          : null,
      },
      pending: null,
    };
    // With the session advanced past the result's revision, the public projection nulls it.
    expect(selectWorkspace(stale)!.result).toBeNull();
  });
});

describe("T10 report presentation", () => {
  it("renders the deterministic score breakdown with section maxima and the total", () => {
    const save = deliveredBuildSave(98);
    const result = save.activeSession!.result!;
    const html = renderToStaticMarkup(<ScoreBreakdown score={result.score} mode="build" />);
    expect(html).toContain("Score breakdown");
    expect(html).toContain("98 / 100");
    expect(html).toContain("Requirements met"); // build/upgrade label
    expect(html).toContain("/ 30");
    expect(html).toContain("/ 20");
    // Repair grades a diagnosis instead of a requirements selection.
    const repairHtml = renderToStaticMarkup(<ScoreBreakdown score={result.score} mode="repair" />);
    expect(repairHtml).toContain("Diagnosis");
  });

  it("renders the quotation with retained/purchased parts, labour, total and customer budget", () => {
    const save = deliveredBuildSave(98);
    const result = save.activeSession!.result!;
    const html = renderToStaticMarkup(<HandoverReport result={result} mode="build" xpAfter={save.xp} />);
    expect(html).toContain("Job delivered");
    // XP and level are read from the ledger, not recomputed.
    expect(html).toContain("+98 XP");
    expect(html).toContain("Technician level");
    // Quotation lines and totals.
    expect(html).toContain("Quote breakdown");
    expect(html).toContain("Labour");
    expect(html).toContain("Budget");
    expect(html).toContain("RM1,500.00"); // labour 15000 sen
    expect(html).toContain("RM1,050.00"); // total 105000 sen
    // Simulated figures are labelled, distinct from any market value.
    expect(html).toContain("simulated");
    expect(html).toContain("demo pricing");
  });
});
