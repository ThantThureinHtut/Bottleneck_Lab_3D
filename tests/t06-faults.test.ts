import { describe, expect, it } from "vitest";
import { demoBundle } from "../src/data";
import { componentSpec, instanceId } from "../src/domain/catalog";
import { fixtureBundle } from "../src/domain/fixtures";
import { decodeSave } from "../src/domain/session";
import { previewFixtures } from "../src/engine/fixture-adapter";
import { createGameRuntime, emptyGame } from "../src/store/reducer";
import { gameAction, type GameAction, type GameState } from "../src/store/contracts";
import { selectWorkspace } from "../src/store/selectors";

const good = structuredClone(previewFixtures.missions[0].witnessSolution.installed);
const storage = good.find(({ instanceId }) => instanceId === "ssd-1")!;
const gpu = {
  instanceId: "gpu-1", componentId: "test-gpu", slot: { slotId: "gpu-slot", ownerInstanceId: "board-1" },
  seated: true, condition: "working",
  connections: [{ id: "gpu-power", kind: "pcie-8", connected: true, fromInstanceId: "psu-1" }],
};
const board = previewFixtures.catalog.components.find(({ kind }) => kind === "motherboard")!;
const boardSlots = previewFixtures.catalog.slots;
const psu = previewFixtures.catalog.components.find(({ kind }) => kind === "psu")!;
const gpuSpec = componentSpec.parse({
  id: "test-gpu", kind: "gpu", name: "Synthetic GPU", assetId: "test-gpu-asset", provenance: { synthetic: true },
  priceKind: "demo", priceSen: 1000, dimensionsMm: null, estimatedDrawW: 50, pcie: { generation: 3, lanes: 8 },
  lengthMm: 150, requiredPower: { "pcie-8": 1 }, boardPowerW: 50, recommendedSystemPsuW: 200, vramGb: 8,
  workloadIndices: { provenance: "simulated", indexByDimension: { gpu: 100, vram: 100 } },
});
const settings = [
  { code: "loose-ram", tool: "post", verify: "memory", stage: "dram", operation: "reseat", target: { kind: "part", instanceId: "ram-1" } },
  { code: "gpu-power-disconnected", tool: "post", verify: "power", stage: "vga", operation: "reconnect",
    target: { kind: "connection", instanceId: "gpu-1", connectionId: "gpu-power" } },
  { code: "faulty-ram", tool: "memory", verify: "memory", stage: null, operation: "replace", target: { kind: "part", instanceId: "ram-1" } },
  { code: "boot-drive-missing", tool: "inspect", verify: "storage", stage: "boot", operation: "replace",
    target: { kind: "slot", slot: storage.slot } },
  { code: "cooler-issue", tool: "thermal", verify: "thermal", stage: null, operation: "remount", target: { kind: "part", instanceId: "cooler-1" } },
  { code: "psu-under-load", tool: "power", verify: "power", stage: null, operation: "replace", target: { kind: "part", instanceId: "psu-1" } },
] as const;
type Code = typeof settings[number]["code"];

function setup(codes: Code[], drive: "missing" | "legacy" | "failed" = "missing") {
  const legacy = drive === "legacy";
  const cases = settings.filter(({ code }) => codes.includes(code));
  const build = previewFixtures.missions[0];
  const catalog = {
    ...previewFixtures.catalog,
    components: [
      ...previewFixtures.catalog.components.filter(({ id }) => id !== psu.id),
      { ...psu, connectors: { "atx-24": 1, "eps-8": 1, "pcie-8": 1 } },
      { ...psu, id: "test-weak-psu", capacityW: 80, connectors: { "atx-24": 1, "eps-8": 1, "pcie-8": 1 } },
      gpuSpec,
    ],
    slots: [...boardSlots, {
      id: "gpu-slot", ownerComponentId: board.id, accepts: "gpu", attachment: boardSlots[0].attachment,
    }],
    assets: [...previewFixtures.catalog.assets, { id: gpuSpec.assetId, kind: "placeholder" }],
  };
  const withGpu = [...good, gpu];
  const startingBuild = legacy ? withGpu.filter(({ instanceId }) => instanceId !== "ssd-1") : withGpu;
  const expectedCost = build.labourSen + (codes.includes("psu-under-load") ? psu.priceSen : 0)
    + (codes.includes("boot-drive-missing") || codes.includes("faulty-ram") ? 1000 : 0);
  const witness = withGpu.map((part) => {
    if (part.instanceId === "psu-1" && codes.includes("psu-under-load")) return { ...part, instanceId: "new-psu" };
    if (part.instanceId === "ram-1" && codes.includes("faulty-ram")) return { ...part, instanceId: "new-ram" };
    if (part.instanceId === "ssd-1" && codes.includes("boot-drive-missing") && !legacy) return { ...part, instanceId: "new-ssd" };
    if (!codes.includes("psu-under-load")) return part;
    return { ...part, connections: part.connections.map((connection) => ({ ...connection, fromInstanceId: "new-psu" })) };
  });
  const mission = codes.length ? {
    ...build, id: "t06-repair", mode: "repair",
    startingBuild,
    faults: cases.map(({ code, target }) => ({
      id: `seed-${code}`, templateId: `t-${code}`,
      target: code === "boot-drive-missing" && drive === "failed" ? { kind: "part", instanceId: "ssd-1" } : target,
    })),
    witnessSolution: { installed: witness, feasibleCostSen: expectedCost },
  } : build;
  const bundle = fixtureBundle.parse({
    catalog, missions: [mission], workloadProfiles: previewFixtures.workloadProfiles,
    faultTemplates: cases.map(({ code, tool, verify, stage, operation }) => ({
      id: `t-${code}`, code, revealWith: code === "boot-drive-missing" && drive === "failed" ? "storage" : tool,
      verifyWith: verify, postStopsAt: stage,
      allowedRepairs: [operation], clueKey: `private.${code}`,
    })),
  });
  const runtime = createGameRuntime(bundle);
  let state = emptyGame();
  function action(edit: unknown) {
    return runtime.reduce(state, gameAction.parse(edit));
  }
  function dispatch(edit: unknown) {
    const receipt = action(edit);
    if (!receipt.ok) throw new Error(receipt.code);
    state = receipt.state;
    return active();
  }
  function active() {
    if (!state.save.activeSession) throw new Error("Missing session");
    return state.save.activeSession;
  }
  function evidence(tool: string, target: unknown = null) {
    return dispatch({ type: "run-diagnostic", tool, target }).evidenceLog.at(-1)!;
  }
  function identity() {
    const { jobInstanceId, revision } = active();
    return { jobInstanceId, revision };
  }
  function result() {
    const response = runtime.check(state);
    if (!response.ok) throw new Error(response.code);
    return response.value;
  }
  function check(requestId = "check-1") {
    dispatch({ type: "begin-check", check: { ...identity(), requestId } });
    const value = result();
    dispatch({ type: "receive-check", requestId, result: value });
    return value;
  }
  dispatch({ type: "accept-job", templateId: mission.id, jobInstanceId: "repair-1", seed: 927 });
  return {
    state: () => state, restore: (save: GameState["save"]) => { state = { save, pending: null }; },
    active, action, dispatch, evidence, result, check, identity, runtime,
    on: () => dispatch({ type: "set-power", power: "on" }), off: () => dispatch({ type: "set-power", power: "off" }),
    diagnose: (selectedCauses: Code[], evidenceIds: string[] = []) =>
      dispatch({ type: "submit-diagnosis", diagnosis: { selectedCauses, evidenceIds } }),
  };
}

describe("T06 fault and job lifecycle", () => {
  it("seeds loose RAM privately and verifies a retained repair with relevant evidence", () => {
    const job = setup(["loose-ram"]);
    expect(job.active().installed.find(({ instanceId }) => instanceId === "ram-1")?.seated).toBe(false);
    expect(selectWorkspace(job.state())).not.toHaveProperty("faultStates");
    expect(job.result().findings).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ partIds: [instanceId.parse("ram-1")] }),
    ]));
    expect(job.action({ type: "run-diagnostic", tool: "post", target: null })).toMatchObject({ ok: false, code: "powered-off" });
    job.on();
    const first = job.evidence("post");
    expect(first).toMatchObject({ outcome: "fail", postStage: "dram", messageKey: "diagnostics.post.dram" });
    expect(JSON.stringify(first)).not.toContain("loose-ram");
    expect(job.active().faultStates[0].status).toBe("revealed");
    expect(job.action({ type: "repair", operation: "reseat", target: settings[0].target })).toMatchObject({ ok: false, code: "powered-on" });
    job.off();
    job.dispatch({ type: "repair", operation: "reseat", target: settings[0].target });
    expect(job.active().faultStates[0].status).toBe("repaired");
    const repaired = job.state();
    job.dispatch({ type: "repair", operation: "reseat", target: settings[0].target });
    expect(job.state()).toBe(repaired);
    job.on();
    expect(job.evidence("memory").outcome).toBe("inconclusive");
    expect(job.evidence("post").outcome).toBe("pass");
    expect(job.evidence("memory").outcome).toBe("pass");
    expect(job.active().faultStates[0].status).toBe("verified");
    job.diagnose([], [first.id]);
    expect(job.check()).toMatchObject({ canDeliver: true, bootStatus: { status: "passed" }, quote: { totalSen: 1000 } });
  });

  it("reveals DRAM before VGA and requires fresh verification for both after a second hardware edit", () => {
    const job = setup(["loose-ram", "gpu-power-disconnected"]);
    job.on();
    expect(job.evidence("post").postStage).toBe("dram");
    expect(job.active().faultStates.map(({ status }) => status)).toEqual(["revealed", "hidden"]);
    expect(job.evidence("power").outcome).toBe("inconclusive");
    job.off();
    job.dispatch({ type: "repair", operation: "reseat", target: settings[0].target });
    job.on();
    expect(job.evidence("post").postStage).toBe("vga");
    expect(job.evidence("memory").outcome).toBe("pass");
    expect(job.active().faultStates.map(({ status }) => status)).toEqual(["verified", "revealed"]);
    job.off();
    job.dispatch({ type: "set-connection", instanceId: "gpu-1", connectionId: "gpu-power", connected: true });
    expect(job.active().faultStates.map(({ status }) => status)).toEqual(["repaired", "repaired"]);
    job.on();
    job.evidence("post");
    job.evidence("power");
    job.diagnose(["loose-ram", "gpu-power-disconnected"]);
    expect(job.result().canDeliver).toBe(false);
    job.evidence("memory");
    expect(job.check().canDeliver).toBe(true);
  });

  it("uses a memory test for faulty RAM and rejects reusing the broken physical instance as a replacement", () => {
    const job = setup(["faulty-ram"]);
    job.on();
    expect(job.evidence("post").outcome).toBe("pass");
    expect(job.evidence("memory").messageKey).toBe("diagnostics.memory.errors");
    job.off();
    const part = job.active().installed.find(({ instanceId }) => instanceId === "ram-1")!;
    job.dispatch({ type: "detach", instanceId: part.instanceId });
    job.dispatch({ type: "attach", instanceId: part.instanceId, componentId: part.componentId, slot: part.slot });
    expect(job.active().installed.find(({ instanceId }) => instanceId === part.instanceId)?.condition).toBe("faulty");
    job.dispatch({ type: "detach", instanceId: part.instanceId });
    job.dispatch({ type: "attach", instanceId: "ram-replacement", componentId: part.componentId, slot: part.slot });
    job.on();
    job.evidence("post");
    job.evidence("memory");
    job.diagnose(["faulty-ram"]);
    expect(job.check()).toMatchObject({ canDeliver: true, quote: { totalSen: 2000 } });
  });

  it.each(["missing", "legacy"] as const)("handles a %s boot drive and quotes one replacement", (drive) => {
    const job = setup(["boot-drive-missing"], drive);
    const clue = job.evidence("inspect", settings[3].target);
    expect(clue.messageKey).toBe("diagnostics.inspect.empty-slot");
    job.on();
    expect(job.evidence("post").postStage).toBe("boot");
    job.off();
    job.dispatch({ type: "attach", instanceId: "ssd-replacement", componentId: storage.componentId, slot: storage.slot });
    job.on();
    job.evidence("post");
    job.evidence("storage");
    job.diagnose([], [clue.id]);
    expect(job.check()).toMatchObject({ canDeliver: true, quote: { totalSen: 2000 } });
  });

  it("diagnoses an installed failed boot drive and replaces the physical instance once", () => {
    const job = setup(["boot-drive-missing"], "failed");
    const target = { kind: "part", instanceId: "ssd-1" };
    job.on();
    expect(job.evidence("post").postStage).toBe("boot");
    const clue = job.evidence("storage", target);
    expect(clue.messageKey).toBe("diagnostics.storage.unavailable");
    job.off();
    const replace = { type: "repair", operation: "replace", target };
    job.dispatch(replace);
    expect(job.active().installed.find(({ componentId }) => componentId === storage.componentId)?.instanceId).not.toBe("ssd-1");
    const state = job.state();
    expect(job.action(replace)).toMatchObject({ ok: false, code: "unknown-reference" });
    expect(job.state()).toBe(state);
    job.on();
    job.evidence("post");
    job.evidence("storage");
    job.diagnose([], [clue.id]);
    expect(job.check()).toMatchObject({ canDeliver: true, quote: { totalSen: 2000 } });
  });

  it("reports cooler trouble only after boot and confirms a remount", () => {
    const job = setup(["cooler-issue"]);
    job.on();
    expect(job.evidence("post").outcome).toBe("pass");
    expect(job.evidence("thermal").messageKey).toBe("diagnostics.thermal.heat");
    job.off();
    job.dispatch({ type: "repair", operation: "remount", target: settings[4].target });
    job.on();
    job.evidence("post");
    expect(job.evidence("thermal").outcome).toBe("pass");
    job.diagnose(["cooler-issue"]);
    expect(job.check().canDeliver).toBe(true);
  });

  it("finds PSU instability under load and rejects a lower-rated replacement", () => {
    const job = setup(["psu-under-load"]);
    job.on();
    expect(job.evidence("post").outcome).toBe("pass");
    expect(job.evidence("power").messageKey).toBe("diagnostics.power.unstable");
    const installed = job.active().installed.find(({ instanceId }) => instanceId === "psu-1")!;
    function replace(previous: string, id: string, componentId: string) {
      job.off();
      job.dispatch({ type: "detach", instanceId: previous });
      job.dispatch({ type: "attach", instanceId: id, componentId, slot: installed.slot });
      for (const part of job.active().installed) for (const cable of part.connections) {
        if (!cable.connected) job.dispatch({ type: "set-connection", instanceId: part.instanceId, connectionId: cable.id, connected: true });
      }
      job.on();
      expect(job.evidence("post").outcome).toBe("pass");
    }
    replace("psu-1", "weak-psu", "test-weak-psu");
    expect(job.evidence("power").outcome).toBe("fail");
    expect(job.active().faultStates[0].status).not.toBe("verified");
    replace("weak-psu", "good-psu", installed.componentId);
    expect(job.evidence("power").outcome).toBe("pass");
    job.diagnose(["psu-under-load"]);
    expect(job.check()).toMatchObject({ canDeliver: true, quote: { totalSen: 2000 } });
  });

  it("blocks a wrong diagnosis and scores an unnecessary replacement lower", () => {
    function fix(extra: boolean) {
      const job = setup(["loose-ram"]);
      if (extra) {
        job.dispatch({ type: "detach", instanceId: "ssd-1" });
        job.dispatch({ type: "attach", instanceId: "extra-ssd", componentId: storage.componentId, slot: storage.slot });
      }
      job.dispatch({ type: "repair", operation: "reseat", target: settings[0].target });
      job.on();
      const post = job.evidence("post");
      job.evidence("memory");
      job.diagnose(["faulty-ram"], [post.id]);
      expect(job.result().canDeliver).toBe(false);
      job.diagnose(["loose-ram"]);
      return job.check();
    }
    const baseline = fix(false);
    const unnecessary = fix(true);
    expect(baseline.canDeliver && unnecessary.canDeliver).toBe(true);
    expect(unnecessary.quote.totalSen).toBe(baseline.quote.totalSen + 1000);
    expect(unnecessary.score.totalPoints).toBeLessThan(baseline.score.totalPoints);
  });

  it("restores a plain JSON save, rejects stale results, resets deterministically, and awards XP once", () => {
    const job = setup(["gpu-power-disconnected"]);
    job.on();
    job.evidence("post");
    job.dispatch({ type: "begin-check", check: { ...job.identity(), requestId: "delayed" } });
    const stale = job.result();
    job.off();
    const before = job.state();
    expect(job.action({ type: "receive-check", requestId: "delayed", result: stale })).toMatchObject({ ok: false, code: "stale-check" });
    expect(job.state()).toBe(before);
    const decoded = decodeSave(JSON.parse(JSON.stringify(job.state().save)));
    if (!decoded.ok) throw new Error(decoded.reason);
    job.restore(decoded.save);
    job.dispatch({ type: "repair", operation: "reconnect", target: settings[1].target });
    job.on();
    job.evidence("post");
    job.evidence("power");
    job.diagnose(["gpu-power-disconnected"]);
    const passing = job.check();
    const deliver: GameAction = gameAction.parse({ type: "deliver", ...job.identity() });
    job.dispatch(deliver);
    expect(job.state().save.xp).toBe(passing.score.totalPoints);
    expect(job.action(deliver)).toMatchObject({ ok: false, code: "already-completed" });
    const reset = job.dispatch({ type: "reset-job", jobInstanceId: "repair-2" });
    expect(reset).toMatchObject({ seed: 927, revision: 0, power: "off", evidenceLog: [], faultStates: [{ status: "hidden" }] });
    expect(reset.installed).toEqual(setup(["gpu-power-disconnected"]).active().installed);
    expect(job.state().save.xp).toBe(passing.score.totalPoints);
  });

  it("ignores a forged passing check and blocks each hardware action while powered", () => {
    const job = setup(["gpu-power-disconnected"]);
    job.on();
    for (const action of [
      { type: "detach", instanceId: "gpu-1" },
      { type: "attach", instanceId: "other-drive", componentId: storage.componentId, slot: storage.slot },
      { type: "set-connection", instanceId: "gpu-1", connectionId: "gpu-power", connected: true },
      { type: "repair", operation: "reconnect", target: settings[1].target },
    ]) {
      const before = job.state();
      expect(job.action(action)).toMatchObject({ ok: false, code: "powered-on" });
      expect(job.state()).toBe(before);
    }
    const post = job.evidence("post");
    const unrelated = job.evidence("inspect", { kind: "part", instanceId: "ram-1" });
    job.off();
    job.dispatch({ type: "repair", operation: "reconnect", target: settings[1].target });
    job.on();
    job.evidence("post");
    job.evidence("power");
    job.diagnose([], [unrelated.id]);
    expect(job.result().findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: "diagnosis-unverified" })]));
    job.dispatch({ type: "begin-check", check: { ...job.identity(), requestId: "forged" } });
    job.dispatch({ type: "receive-check", requestId: "forged", result: { ...job.result(), findings: [], canDeliver: true } });
    expect(job.active().result?.canDeliver).toBe(false);
    expect(job.action({ type: "deliver", ...job.identity() })).toMatchObject({ ok: false, code: "invalid-transition" });
    job.diagnose([], [post.id]);
    expect(job.check().canDeliver).toBe(true);
  });

  it("runs both production Repair faults through POST, verification and delivery eligibility", () => {
    const runtime = createGameRuntime(demoBundle);
    let state = emptyGame();
    function send(action: unknown) {
      const receipt = runtime.reduce(state, gameAction.parse(action));
      if (!receipt.ok) throw new Error(receipt.code);
      state = receipt.state;
      return state.save.activeSession!;
    }
    send({ type: "accept-job", templateId: "mission-repair-no-display", jobInstanceId: "demo-t06", seed: 1 });
    send({ type: "set-power", power: "on" });
    expect(send({ type: "run-diagnostic", tool: "post", target: null }).evidenceLog.at(-1)?.postStage).toBe("dram");
    send({ type: "set-power", power: "off" });
    send({ type: "repair", operation: "reseat", target: { kind: "part", instanceId: "ram-1" } });
    send({ type: "set-power", power: "on" });
    expect(send({ type: "run-diagnostic", tool: "post", target: null }).evidenceLog.at(-1)?.postStage).toBe("vga");
    send({ type: "set-power", power: "off" });
    send({ type: "set-connection", instanceId: "gpu-1", connectionId: "conn-gpu8", connected: true });
    send({ type: "set-power", power: "on" });
    send({ type: "run-diagnostic", tool: "post", target: null });
    send({ type: "run-diagnostic", tool: "memory", target: null });
    expect(send({ type: "run-diagnostic", tool: "power", target: null }).faultStates.map(({ status }) => status)).toEqual(["verified", "verified"]);
    send({ type: "submit-diagnosis", diagnosis: { selectedCauses: ["loose-ram", "gpu-power-disconnected"], evidenceIds: [] } });
    expect(runtime.check(state)).toMatchObject({ ok: true, value: { canDeliver: true, quote: { totalSen: 8000 }, score: { totalPoints: 100 } } });
  });

  it("runs a complete no-fault Build without Repair evidence or diagnosis", () => {
    const job = setup([]);
    for (const part of good) job.dispatch({ type: "attach", instanceId: part.instanceId, componentId: part.componentId, slot: part.slot });
    for (const part of job.active().installed) for (const cable of part.connections) {
      job.dispatch({ type: "set-connection", instanceId: part.instanceId, connectionId: cable.id, connected: true });
    }
    expect(job.active().faultStates).toEqual([]);
    job.on();
    expect(job.evidence("post")).toMatchObject({ outcome: "pass", postStage: null });
    expect(job.evidence("memory").outcome).toBe("pass");
    expect(job.check().canDeliver).toBe(true);
    job.off();
    expect(job.action({ type: "repair", operation: "reseat", target: settings[0].target })).toMatchObject({ ok: false, code: "invalid-transition" });
  });
});
