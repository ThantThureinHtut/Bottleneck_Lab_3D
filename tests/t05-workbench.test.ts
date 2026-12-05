import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Matrix4, Mesh, MeshBasicMaterial, Quaternion, Raycaster, SphereGeometry, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import type { CheckIdentity } from "../src/domain/mission";
import { instanceId, jobId } from "../src/domain/catalog";
import { previewFixtures, previewInput } from "../src/engine/fixture-adapter";
import { Workbench } from "../src/workbench/Workbench";
import { ModelResources } from "../src/workbench/models";
import { triangleGlb } from "./workbench-fixture/triangle-glb";
import { buildLayout, raycastSlot, readyAssets, type ManifestEntry } from "../src/workbench/assets";
import { attachmentProblem, performEdit, slotTargets, type WorkbenchEdit, type Workspace } from "../src/workbench/edits";

const catalog = previewFixtures.catalog;
const session = previewInput("build").session;
const empty: Workspace = {
  jobInstanceId: session.jobInstanceId, revision: 0, power: "off", parts: [],
};
const assembled: Workspace = { ...empty, parts: previewFixtures.missions[0].witnessSolution.installed };
const enclosure = catalog.components.find(({ kind }) => kind === "case")!;
const cpu = catalog.components.find(({ kind }) => kind === "cpu")!;
const rack = slotTargets(catalog, empty)[0];
const installCase: WorkbenchEdit = {
  type: "attach", instanceId: instanceId.parse("new-case"), componentId: enclosure.id, slot: rack,
};

describe("T05 workbench boundary", () => {
  it("blocks wrong, occupied and known impossible mating before making a write", () => {
    const cpuSlot = assembled.parts.find(({ componentId }) => componentId === cpu.id)!.slot;
    const boardOnly = { ...assembled, parts: assembled.parts.slice(0, 2) };
    expect(attachmentProblem(catalog, empty, cpu, rack)).toMatch(/does not fit/);
    expect(attachmentProblem(catalog, assembled, enclosure, rack)).toMatch(/occupied/);
    expect(cpu.kind === "cpu" && attachmentProblem(catalog, boardOnly, { ...cpu, socket: "am5" }, cpuSlot)).toMatch(/socket/);

    const commit = vi.fn();
    expect(performEdit(catalog, empty, installCase, () => assembled, commit)).toMatchObject({ ok: false });
    expect(commit).not.toHaveBeenCalled();
  });

  it("checks the latest job, revision, power and dependant parts before dispatch", () => {
    const commit = vi.fn();
    for (const current of [
      { ...empty, revision: 4 }, { ...empty, jobInstanceId: jobId.parse("another-job") }, { ...empty, power: "on" as const },
    ]) {
      expect(performEdit(catalog, empty, installCase, () => current, commit).ok).toBe(false);
    }
    const detachCase = { type: "detach", instanceId: assembled.parts[0].instanceId } as const;
    expect(performEdit(catalog, assembled, detachCase, () => assembled, commit)).toMatchObject({
      ok: false, message: expect.stringMatching(/mounted/),
    });
    expect(commit).not.toHaveBeenCalled();
  });

  it("dispatches exactly one edit per valid attach and detach across repeated cycles", () => {
    let latest = empty;
    const commit = vi.fn((expected: CheckIdentity, edit: WorkbenchEdit) => {
      expect(expected.revision).toBe(latest.revision);
      const parts = edit.type === "detach" ? [] : [{
        instanceId: edit.instanceId, componentId: edit.componentId, slot: edit.slot, connections: [],
      }];
      latest = { ...latest, revision: latest.revision + 1, parts };
      return { ok: true as const, workspace: latest };
    });
    const dispatch = (edit: WorkbenchEdit) => performEdit(catalog, latest, edit, () => latest, commit);
    for (let cycle = 0; cycle < 3; cycle++) {
      expect(dispatch(installCase).ok).toBe(true);
      expect(dispatch(installCase).ok).toBe(false);
      expect(dispatch({ type: "detach", instanceId: installCase.instanceId }).ok).toBe(true);
    }
    expect(commit).toHaveBeenCalledTimes(6);
    expect(latest.parts).toEqual([]);
  });

  it("uses millimetres for catalog fallback only and places the rotated GLB mount exactly on the reviewed target", () => {
    const procedural = buildLayout(catalog, assembled, [], true);
    expect(new Vector3().setFromMatrixPosition(procedural.slots.find(({ key }) => key === "/bench")!.world).y).toBeCloseTo(0.025);
    const quarterTurn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2).toArray();
    const entries: ManifestEntry[] = [
      { id: "case-atx", status: "ready", path: "/models/case-atx.v2.glb", anchors: {
        mount: { position: [0, 0.012, 0], quaternion: [0, 0, 0, 1] },
        "board-tray": { position: [0.05, 0.1, 0], quaternion: quarterTurn },
      } },
      { id: "board-am4", status: "ready", path: "/models/board-am4.v3.glb", anchors: {
        mount: { position: [0.01, 0, 0], quaternion: quarterTurn },
      } },
    ];
    const reviewed = buildLayout(catalog, assembled, entries, false);
    const board = reviewed.parts.find(({ spec }) => spec.kind === "motherboard")!.world!;
    const boardMount = new Matrix4().compose(new Vector3(0.01, 0, 0),
      new Quaternion().fromArray(quarterTurn), new Vector3(1, 1, 1));
    const target = reviewed.slots.find(({ address }) => address.slotId === "board-tray")!.world;
    const positionedMount = board.clone().multiply(boardMount);
    target.elements.forEach((value, index) => expect(positionedMount.elements[index]).toBeCloseTo(value, 8));
    expect(new Vector3().setFromMatrixPosition(target).toArray()).toEqual([0.05, 0.113, 0]);
    expect(reviewed.slots.some(({ address }) => address.slotId === "cpu-socket")).toBe(false);
  });

  it("fetches only ready local paths with valid mount anchors and suppresses unreviewed owner positions in production", () => {
    const entry = { id: "case-atx", status: "pending", path: "/models/case-atx.v1.glb", anchors: {} };
    expect(readyAssets([entry, { ...entry, status: "ready" }, { ...entry, path: "https://example.com/case.glb" }]).size).toBe(0);
    const production = buildLayout(catalog, assembled, [entry], false);
    expect(production.slots.map(({ key }) => key)).toEqual(["/bench"]);
    expect(production.parts.every(({ asset }) => !asset)).toBe(true);
  });

  it("raycasts a compatible slot behind an overlapping occupied marker", () => {
    const stage = buildLayout(catalog, assembled, [], true);
    const cpu = stage.slots.find(({ address }) => address.slotId === "cpu-socket")!.address;
    const cooler = stage.slots.find(({ address }) => address.slotId === "cooler-mount")!.address;
    const shape = new SphereGeometry(0.02);
    const material = new MeshBasicMaterial();
    const occupied = new Mesh(shape, material);
    const open = new Mesh(shape, material);
    occupied.position.z = 0.1;
    occupied.updateMatrixWorld();
    open.updateMatrixWorld();
    const ray = new Raycaster(new Vector3(0, 0, 1), new Vector3(0, 0, -1));
    const markers = new Map([[occupied, cpu], [open, cooler]]);
    expect(raycastSlot(ray, markers, (slot) => slot === cooler)).toMatchObject({ target: cooler, valid: true });
    expect(raycastSlot(ray, markers, () => false)).toMatchObject({ target: cpu, valid: false });
    ray.ray.origin.x = 1;
    expect(raycastSlot(ray, markers, () => true)).toBeNull();
    shape.dispose();
    material.dispose();
  });

  it("renders keyboard controls on the server without creating a canvas", () => {
    const markup = renderToString(createElement(Workbench, {
      catalog, workspace: empty, getWorkspace: () => empty, commit: vi.fn(),
    }));
    expect(markup).toContain("Target slot");
    expect(markup).toContain("Loading 3D workbench");
    expect(markup).not.toContain("<canvas");
  });

  it("parses a synthetic GLB, shares the load, and disposes it after the last canvas user", async () => {
    const bytes = new Uint8Array(triangleGlb());
    const load = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockImplementation(function (this: GLTFLoader) {
      return this.parseAsync(bytes.buffer, "");
    });
    try {
      const cache = new ModelResources();
      const release = cache.mount();
      const first = cache.request("/models/case-atx.v1.glb");
      expect(cache.request("/models/case-atx.v1.glb")).toBe(first);
      const model = await first;
      const mesh = model.children.find((child) => child instanceof Mesh);
      expect(mesh).toBeInstanceOf(Mesh);
      expect(load).toHaveBeenCalledTimes(1);
      const disposed = vi.spyOn(mesh!.geometry, "dispose");
      const releaseSecond = cache.mount();
      release();
      await Promise.resolve();
      expect(disposed).not.toHaveBeenCalled();
      releaseSecond();
      await Promise.resolve();
      expect(disposed).toHaveBeenCalledOnce();
    } finally {
      load.mockRestore();
    }
  });

  it("shares a failed asset request without retrying on repeated mounts within a canvas", async () => {
    const load = vi.spyOn(GLTFLoader.prototype, "loadAsync").mockRejectedValue(new Error("404"));
    const resources = new ModelResources();
    const release = resources.mount();
    try {
      const request = resources.request("/models/case-atx.v1.glb");
      await expect(request).rejects.toThrow("404");
      expect(resources.request("/models/case-atx.v1.glb")).toBe(request);
      expect(load).toHaveBeenCalledOnce();
    } finally {
      release();
      load.mockRestore();
    }
  });
});
