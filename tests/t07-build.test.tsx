import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { demoBundle } from "../src/data";
import { gameAction, type GameState } from "../src/store/contracts";
import { createGameRuntime, emptyGame } from "../src/store/reducer";
import { selectWorkspace } from "../src/store/selectors";
import { Inventory } from "../src/features/build/Inventory";
import { BenchParts } from "../src/features/build/BenchParts";
import { BuildResult } from "../src/features/build/BuildResult";
import { openSlots, slotsForKind, nextInstanceId } from "../src/features/build/bench";

// T07 Build Lab. The feature owns no rules: it drives the shared engine
// (createGameRuntime) and renders what it returns. These tests exercise the three
// acceptance areas — keyboard/select install, result categories, and retry state —
// through the same reducer path the client hook uses, plus the presentation.

const BUILD = "mission-build-esports";

// A representative valid-shape AM4 build. Test data only; the UI never ships an answer.
const PLAN = [
  ["case-1", "case-meshify2-compact", "bench", null],
  ["psu-1", "psu-corsair-rm650e", "psu-bay", "case-1"],
  ["board-1", "board-asrock-b550-pg4", "board-tray", "case-1"],
  ["cpu-1", "cpu-amd-r5-5600x", "am4-cpu-socket", "board-1"],
  ["cooler-1", "cooler-cm-hyper-212-black", "am4-cooler-mount", "cpu-1"],
  ["ram-1", "ram-corsair-lpx-ddr4-16", "am4-dimm-a1", "board-1"],
  ["ssd-1", "ssd-wd-blue-sn580-1tb", "am4-m2-1", "board-1"],
  ["gpu-1", "gpu-amd-rx-6600", "am4-pcie-x16", "board-1"],
] as const;

function runtimeHarness() {
  const runtime = createGameRuntime(demoBundle);
  let state: GameState = emptyGame();
  const dispatch = (action: unknown) => {
    const receipt = runtime.reduce(state, gameAction.parse(action));
    if (receipt.ok) state = receipt.state;
    return receipt;
  };
  return {
    dispatch,
    runtime,
    get state() {
      return state;
    },
    workspace: () => selectWorkspace(state),
    check: () => {
      const session = state.save.activeSession!;
      const identity = { jobInstanceId: session.jobInstanceId, revision: session.revision };
      dispatch({ type: "begin-check", check: { ...identity, requestId: `r-${session.revision}` } });
      const evaluated = runtime.check(state);
      if (!evaluated.ok) throw new Error(evaluated.code);
      dispatch({ type: "receive-check", requestId: `r-${session.revision}`, result: evaluated.value });
      return selectWorkspace(state)!.result;
    },
  };
}

function openBuild() {
  const harness = runtimeHarness();
  harness.dispatch({ type: "accept-job", templateId: BUILD, jobInstanceId: "t07-build-1", seed: 1 });
  return harness;
}

function assemble(harness: ReturnType<typeof runtimeHarness>) {
  for (const [instanceId, componentId, slotId, owner] of PLAN) {
    harness.dispatch({ type: "attach", instanceId, componentId, slot: { slotId, ownerInstanceId: owner } });
  }
  for (const part of harness.workspace()!.parts) {
    for (const cable of part.connections) {
      harness.dispatch({ type: "set-connection", instanceId: part.instanceId, connectionId: cable.id, connected: true });
    }
  }
}

describe("T07 keyboard/select install", () => {
  it("offers an open target slot for a part kind and the engine accepts a valid attach", () => {
    const harness = openBuild();
    // No board yet: a CPU has no socket to go into.
    expect(slotsForKind(harness.workspace()!.parts, "cpu")).toHaveLength(0);
    harness.dispatch({ type: "attach", instanceId: "case-1", componentId: "case-meshify2-compact", slot: { slotId: "bench", ownerInstanceId: null } });
    harness.dispatch({ type: "attach", instanceId: "board-1", componentId: "board-asrock-b550-pg4", slot: { slotId: "board-tray", ownerInstanceId: "case-1" } });
    // Now the board's CPU socket is an addressable target.
    const cpuTargets = slotsForKind(harness.workspace()!.parts, "cpu");
    expect(cpuTargets.map((entry) => entry.slot.id)).toContain("am4-cpu-socket");
    const receipt = harness.dispatch({ type: "attach", instanceId: nextInstanceId(harness.workspace()!.parts, "cpu"), componentId: "cpu-amd-r5-5600x", slot: { slotId: "am4-cpu-socket", ownerInstanceId: "board-1" } });
    expect(receipt.ok).toBe(true);
  });

  it("the engine rejects an incompatible attach without changing state", () => {
    const harness = openBuild();
    harness.dispatch({ type: "attach", instanceId: "case-1", componentId: "case-meshify2-compact", slot: { slotId: "bench", ownerInstanceId: null } });
    harness.dispatch({ type: "attach", instanceId: "board-1", componentId: "board-asrock-b550-pg4", slot: { slotId: "board-tray", ownerInstanceId: "case-1" } });
    const before = harness.workspace()!.revision;
    // AM5 CPU into an AM4 socket is a socket mismatch; the engine refuses it.
    const receipt = harness.dispatch({ type: "attach", instanceId: "cpu-1", componentId: "cpu-amd-r5-7600", slot: { slotId: "am4-cpu-socket", ownerInstanceId: "board-1" } });
    expect(receipt.ok).toBe(false);
    expect(harness.workspace()!.revision).toBe(before);
  });

  it("renders a keyboard-reachable search field, target select and Install control", () => {
    const html = renderToStaticMarkup(
      <Inventory parts={[]} onInstall={() => {}} disabled={false} />,
    );
    expect(html).toContain('type="search"');
    expect(html).toContain("Search inventory");
    // Every demo part is listed and offers the Compare and Install actions.
    expect(html).toContain("Install");
    expect(html).toContain("Compare");
    expect(html).toContain(demoBundle.catalog.components[0].name);
  });
});

describe("T07 Check Result categories", () => {
  it("reports an incomplete build as a blocking finding, not a pass", () => {
    const harness = openBuild();
    const result = harness.check();
    expect(result).not.toBeNull();
    expect(result!.canDeliver).toBe(false);
    expect(result!.findings.some((f) => f.severity === "blocking" && f.code === "incomplete-build")).toBe(true);
  });

  it("separates blocking from advisory findings and quotes every installed part", () => {
    const harness = openBuild();
    assemble(harness);
    const result = harness.check()!;
    // The engine categorises findings by severity; the report groups them accordingly.
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.quote.parts).toHaveLength(PLAN.length);
    // Build charges every newly purchased part; the total includes labour.
    const partsTotal = result.quote.parts.reduce((sum, line) => sum + line.amountSen, 0);
    expect(result.quote.totalSen).toBe(partsTotal + result.quote.labourSen);

    const html = renderToStaticMarkup(<BuildResult result={result} />);
    expect(html).toContain("Must fix");
    expect(html).toContain("Quote");
    expect(html).toContain("Workload");
    // Severity is shown with a text label, never colour alone.
    expect(html).toMatch(/Blocking|Warning|Info/);
  });
});

describe("T07 retry state", () => {
  it("clears a stale result after an edit and re-checks at the new revision", () => {
    const harness = openBuild();
    assemble(harness);
    const first = harness.check()!;
    expect(harness.workspace()!.result).not.toBeNull();

    // Any accepted edit bumps the revision and drops the old verdict (docs/UX.md).
    harness.dispatch({ type: "detach", instanceId: "gpu-1" });
    expect(harness.workspace()!.result).toBeNull();
    expect(harness.workspace()!.revision).toBeGreaterThan(first.revision);

    const second = harness.check()!;
    expect(second.revision).toBe(harness.workspace()!.revision);
    expect(second.revision).toBeGreaterThan(first.revision);
  });

  it("a response bound to a stale revision cannot land on the current build", () => {
    const harness = openBuild();
    assemble(harness);
    const session = harness.state.save.activeSession!;
    const identity = { jobInstanceId: session.jobInstanceId, revision: session.revision };
    harness.dispatch({ type: "begin-check", check: { ...identity, requestId: "stale" } });
    const evaluated = harness.runtime.check(harness.state);
    expect(evaluated.ok).toBe(true);
    // Edit between request and response: the revision moves on.
    harness.dispatch({ type: "detach", instanceId: "ssd-1" });
    const receipt = harness.dispatch({ type: "receive-check", requestId: "stale", result: evaluated.ok ? evaluated.value : undefined });
    expect(receipt.ok).toBe(false);
    expect(harness.workspace()!.result).toBeNull();
  });
});

describe("T07 bench actions", () => {
  it("lists installed parts with detach and connector controls", () => {
    const harness = openBuild();
    assemble(harness);
    const html = renderToStaticMarkup(
      <BenchParts parts={harness.workspace()!.parts} disabled={false} onDetach={() => {}} onSetConnection={() => {}} />,
    );
    expect(html).toContain("Detach");
    expect(html).toContain("Connect");
  });

  it("enumerates an open child slot once its owner is on the bench, none before", () => {
    const harness = openBuild();
    // Empty bench: only the bench-root case slot is open.
    expect(openSlots(harness.workspace()!.parts).map((s) => s.slot.id)).toEqual(["bench"]);
    harness.dispatch({ type: "attach", instanceId: "case-1", componentId: "case-meshify2-compact", slot: { slotId: "bench", ownerInstanceId: null } });
    // The case opens its board and PSU bays; the bench slot is now taken.
    const ids = openSlots(harness.workspace()!.parts).map((s) => s.slot.id);
    expect(ids).toContain("board-tray");
    expect(ids).toContain("psu-bay");
    expect(ids).not.toContain("bench");
  });
});
