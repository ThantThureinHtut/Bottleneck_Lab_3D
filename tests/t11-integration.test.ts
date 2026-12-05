import { readFile } from "node:fs/promises";
import { Box3, Texture, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import assetManifest from "../assets/manifest.json";
import { demoBundle } from "../src/data";
import { jobId, missionId } from "../src/domain/catalog";
import type { SaveDataV1, Session } from "../src/domain/session";
import { createLabSession } from "../src/features/shared/lab-session";
import { loadSave, persistSave, SAVE_STORAGE_KEY } from "../src/features/report/persistence";
import { gameAction } from "../src/store/contracts";
import { createGameRuntime, emptyGame } from "../src/store/reducer";
import { buildLayout, manifestEntries, mountMatrix } from "../src/workbench/assets";

const build = demoBundle.missions.find(({ mode }) => mode === "build")!;
const repair = demoBundle.missions.find(({ mode }) => mode === "repair")!;
const upgrade = demoBundle.missions.find(({ mode }) => mode === "upgrade")!;

function storage() {
  const data = new Map<string, string>();
  let id = 0;
  const browser: Storage = {
    get length() { return data.size; }, clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); },
    key: (index) => [...data.keys()][index] ?? null, removeItem: (key) => { data.delete(key); },
  };
  return {
    browser, load: () => loadSave(browser), persist: (save: SaveDataV1) => persistSave(save, browser),
    freshJob: () => jobId.parse(`t11-reset-${++id}`),
  };
}

type Lab = ReturnType<typeof createLabSession>;

function attach(lab: Lab, part: Session["installed"][number]) {
  expect(lab.dispatch({ type: "attach", instanceId: part.instanceId, componentId: part.componentId, slot: part.slot })).toEqual({ ok: true });
}

function connect(lab: Lab) {
  for (const part of lab.getWorkspace()!.parts) for (const cable of part.connections) {
    expect(lab.dispatch({ type: "set-connection", instanceId: part.instanceId, connectionId: cable.id, connected: true })).toEqual({ ok: true });
  }
}

describe("T11 production data and integration", () => {
  it.each(assetManifest.assets.filter(({ status }) => status === "ready"))(
    "matches the measured metre-scale geometry for $id",
    async ({ path, dimensionsMm }) => {
      const data = await readFile(new URL(`../public${path}`, import.meta.url));
      // The geometry check runs in Node. The browser suite checks texture uploads.
      const loader = new GLTFLoader();
      loader.register(() => ({ name: "t11-node-texture-stub", loadTexture: async () => new Texture() }));
      const { scene } = await loader.parseAsync(new Uint8Array(data).buffer, "");
      const bounds = new Box3().setFromObject(scene, true);
      expect(bounds.isEmpty()).toBe(false);
      const measuredMm = bounds.getSize(new Vector3()).multiplyScalar(1_000).toArray();
      measuredMm.forEach((size, axis) => expect(size).toBeCloseTo(dimensionsMm![axis], 3));
    },
  );

  it.each([build, repair, upgrade])("positions reviewed models in $mode", (mission) => {
    const lab = createLabSession(mission.id, mission.id, storage());
    const workspace = { ...lab.getWorkspace()!, parts: mission.witnessSolution.installed };
    const { parts, slots } = buildLayout(demoBundle.catalog, workspace, manifestEntries, false, true);
    for (const kind of ["case", "motherboard", "cpu", "ram", "gpu", "psu", "storage", "cooler"]) {
      expect(parts.find(({ spec }) => spec.kind === kind)?.world).toBeTruthy();
    }
    const path = (kind: string) => parts.find(({ spec }) => spec.kind === kind)?.asset?.path;
    expect(path("case")).toBe("/models/case-atx.v1.glb");
    expect(path("psu")).toBe("/models/psu-atx.v1.glb");
    expect(path("motherboard")).toBe(mission.mode === "build" ? "/models/board-am4.v1.glb" : "/models/board-am5.v1.glb");
    const gpuPaths = { build: "/models/gpu-rx6600.v1.glb", repair: "/models/gpu-rtx4060.v1.glb", upgrade: "/models/gpu-dual.v1.glb" };
    expect(path("gpu")).toBe(gpuPaths[mission.mode]);

    for (const { id, world, asset } of parts) {
      const { slot } = workspace.parts.find(({ instanceId }) => instanceId === id)!;
      const target = slots.find(({ address }) => address.slotId === slot.slotId && address.ownerInstanceId === slot.ownerInstanceId)!;
      const mount = world!.clone().multiply(mountMatrix(asset));
      mount.elements.forEach((value, index) => expect(value).toBeCloseTo(target.world.elements[index], 8));
    }
  });

  it.each(demoBundle.missions.slice(3))("completes the new job $id using normal lab actions", (mission) => {
    const lab = createLabSession(mission.id, mission.id, storage());
    const perform = (action: unknown) => expect(lab.dispatch(action)).toEqual({ ok: true });
    const diagnostic = (tool: string) => perform({ type: "run-diagnostic", tool, target: null });
    if (mission.mode === "repair") {
      const [fault] = mission.faults;
      const template = demoBundle.faultTemplates.find(({ id }) => id === fault.templateId)!;
      perform({ type: "set-power", power: "on" });
      diagnostic("post");
      diagnostic(template.verifyWith);
      expect(lab.getWorkspace()!.evidenceLog.at(-1)?.outcome).toBe("fail");
      perform({ type: "set-power", power: "off" });
      perform({ type: "repair", operation: template.allowedRepairs[0], target: fault.target });
      perform({ type: "set-power", power: "on" });
      diagnostic("post");
      diagnostic(template.verifyWith);
      expect(lab.getWorkspace()!.evidenceLog.at(-1)?.outcome).toBe("pass");
      perform({ type: "submit-diagnosis", diagnosis: { selectedCauses: [template.code], evidenceIds: [] } });
    } else {
      const witness = mission.witnessSolution.installed;
      if (mission.mode === "upgrade") {
        lab.check();
        const blockers = lab.getWorkspace()?.result?.findings.filter(({ severity }) => severity === "blocking");
        expect(blockers?.length).toBeGreaterThan(0);
        expect(blockers?.every(({ code }) => code === "workload-target-unmet")).toBe(true);
        for (const { instanceId } of mission.startingBuild) {
          if (!witness.some((part) => part.instanceId === instanceId)) perform({ type: "detach", instanceId });
        }
      }
      const retained = new Set(lab.getWorkspace()!.parts.map(({ instanceId }) => instanceId));
      for (const part of witness) if (!retained.has(part.instanceId)) attach(lab, part);
      connect(lab);
    }

    lab.check();
    const finished = lab.getWorkspace()!;
    expect(finished.result?.findings.filter(({ severity }) => severity === "blocking")).toEqual([]);
    expect(finished.result).toMatchObject({
      canDeliver: true, quote: { totalSen: mission.witnessSolution.feasibleCostSen },
    });
    perform({ type: "deliver", jobInstanceId: finished.jobInstanceId, revision: finished.revision });
    expect(lab.getWorkspace()?.completed).toBe(true);
  });

  it("passes the Build, charges RM 3,412, and preserves progress and once-only XP across reload and ten resets", () => {
    const browser = storage();
    const lab = createLabSession(build.id, build.id, browser);
    for (const part of build.witnessSolution.installed) attach(lab, part);
    connect(lab);
    lab.check();
    const { jobInstanceId, revision, result } = lab.getWorkspace()!;
    expect(result).toMatchObject({ canDeliver: true, quote: { totalSen: 341200, remainingSen: 18800 } });
    expect(lab.dispatch({ type: "deliver", jobInstanceId, revision })).toEqual({ ok: true });
    const earned = lab.getSnapshot().save.xp;
    expect(earned).toBe(result?.score.totalPoints);
    expect(earned).toBeGreaterThan(0);

    const reopened = createLabSession(build.id, build.id, browser);
    const unsubscribe = reopened.subscribe(() => {});
    expect(reopened.getWorkspace()).toMatchObject({ jobInstanceId, completed: true, revision, result });
    expect(reopened.dispatch({ type: "deliver", jobInstanceId, revision })).toMatchObject({ ok: false, code: "already-completed" });
    const resetIds = new Set<string>();
    for (let attempt = 0; attempt < 10; attempt++) {
      expect(reopened.reset()).toEqual({ ok: true });
      const current = reopened.getWorkspace()!;
      expect(current).toMatchObject({ revision: 0, power: "off", parts: [], result: null, completed: false });
      expect(reopened.getSnapshot().save.xp).toBe(earned);
      resetIds.add(current.jobInstanceId);
    }
    expect(resetIds.size).toBe(10);
    expect(resetIds.has(jobInstanceId)).toBe(false);
    const switched = createLabSession(repair.id, repair.id, browser);
    const stop = switched.subscribe(() => {});
    expect(switched.getWorkspace()).toMatchObject({ mode: "repair", power: "off" });
    expect(switched.getSnapshot().save.completedIds).toEqual([jobInstanceId]);
    expect(switched.getSnapshot().save.xp).toBe(earned);
    stop();
    unsubscribe();
  });

  it("rejects the socket mismatch and separates a real over-budget Build from a synthetic low PSU", () => {
    const lab = createLabSession(build.id, build.id, storage());
    const plan = build.witnessSolution.installed;
    for (const part of plan) {
      if (part.instanceId === "b-cpu") {
        const before = lab.getSnapshot();
        expect(lab.dispatch({ type: "attach", instanceId: "invalid-cpu", componentId: "cpu-amd-r5-7600", slot: part.slot }))
          .toEqual({ ok: false, code: "incompatible-attachment" });
        expect(lab.getSnapshot()).toBe(before);
      }
      attach(lab, part.instanceId === "b-gpu" ? {
        ...part, componentId: demoBundle.catalog.components.find(({ id }) => id === "gpu-nvidia-rtx-4060")!.id,
      } : part);
    }
    connect(lab);
    lab.check();
    expect(lab.getWorkspace()?.result).toMatchObject({
      canDeliver: false, quote: { totalSen: 381200, remainingSen: -21200 },
      findings: [expect.objectContaining({ code: "over-budget" })],
    });

    const simulated = structuredClone(demoBundle);
    const low = simulated.catalog.components.find(({ id }) => id === "psu-corsair-rm650e")!;
    if (low.kind !== "psu") throw new Error("Missing PSU");
    low.capacityW = 300;
    low.provenance = { synthetic: true };
    const runtime = createGameRuntime(simulated);
    const opened = runtime.reduce(emptyGame(), gameAction.parse({
      type: "accept-job", templateId: build.id, jobInstanceId: "t11-low-psu", seed: 1,
    }));
    if (!opened.ok) throw new Error(opened.code);
    const base = opened.state.save.activeSession!;
    const state = { ...opened.state, save: { ...opened.state.save, activeSession: { ...base, installed: plan } } };
    expect(runtime.check(state)).toMatchObject({
      ok: true, value: { canDeliver: false, findings: expect.arrayContaining([expect.objectContaining({
        code: "psu-insufficient", severity: "blocking", evidence: {
          available: { unit: "W", value: 300 }, estimatedLoad: { unit: "W", value: 255 },
          overhead: { unit: "W", value: 50 }, required: { unit: "W", value: 319 },
        },
      })]) },
    });
  });

  it("upgrades the simulated graphics memory target and quotes only the replacement", () => {
    const lab = createLabSession(upgrade.id, upgrade.id, storage());
    lab.check();
    expect(lab.getWorkspace()?.result?.canDeliver).toBe(false);
    expect(lab.getWorkspace()?.upgradeBaseline?.limitingRatio).toBeCloseTo(55 / 70);
    expect(lab.dispatch({ type: "detach", instanceId: "gpu-1" })).toEqual({ ok: true });
    attach(lab, upgrade.witnessSolution.installed.find(({ instanceId }) => instanceId === "gpu-2")!);
    connect(lab);
    lab.check();
    const result = lab.getWorkspace()?.result;
    expect(result).toMatchObject({
      canDeliver: true,
      quote: { totalSen: 125900, labourSen: 6000 },
      workload: { limitingRatio: 1 },
    });
    expect(result?.quote.parts.filter(({ charge }) => charge === "purchased")).toEqual([
      expect.objectContaining({ amountSen: 119900, instanceId: "gpu-2" }),
    ]);
  });

  it("recovers an invalid browser save and retains a partly assembled job on refresh", () => {
    const browser = storage();
    browser.browser.setItem(SAVE_STORAGE_KEY, "{broken");
    const id = missionId.parse("mission-build-esports");
    const lab = createLabSession(id, id, browser);
    attach(lab, build.witnessSolution.installed[0]);
    expect(browser.load()).toMatchObject({ ok: true, save: { activeSession: { revision: 1 } } });
    const refreshed = createLabSession(id, id, browser);
    const stop = refreshed.subscribe(() => {});
    expect(refreshed.getWorkspace()).toMatchObject({ revision: 1, parts: [
      expect.objectContaining({ componentId: "case-meshify2-compact" }),
    ] });
    stop();
  });
});
