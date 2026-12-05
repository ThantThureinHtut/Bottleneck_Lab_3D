import { describe, expect, expectTypeOf, it } from "vitest";
import { attachmentTransformMm, componentId, componentSpec, instanceId, toAssetTransform } from "../src/domain/catalog";
import { fixtureBundle } from "../src/domain/fixtures";
import { checkResult, quote, score } from "../src/domain/result";
import { decodeSave, saveDataV1 } from "../src/domain/session";
import { previewAdapter, previewFixtures, previewInput } from "../src/engine/fixture-adapter";
import { canReceiveCheck, gameAction, pendingCheck, type GameAction, type GameState } from "../src/store/contracts";
import { selectTicket, selectWorkspace } from "../src/store/selectors";

function previewState(mode: "build" | "repair" | "upgrade" = "build"): GameState {
  return {
    save: saveDataV1.parse({ schemaVersion: 1, activeSession: previewInput(mode).session, completedIds: [], xp: 0 }),
    pending: null,
  };
}

describe("T01 catalog and fixture contracts", () => {
  it("keeps identifier namespaces distinct in TypeScript and rejects unstable formats", () => {
    expectTypeOf(componentId.parse("fixture-case")).not.toEqualTypeOf(instanceId.parse("case-1"));
    expect(componentId.safeParse("Display Name").success).toBe(false);
    type AttachId = Extract<GameAction, { type: "attach" }>["instanceId"];
    expectTypeOf<AttachId>().not.toBeNever();
    expectTypeOf<AttachId>().toExtend<ReturnType<typeof instanceId.parse>>();
    expect(gameAction.safeParse({ type: "attach", instanceId: "case-1" }).success).toBe(false);
  });

  it("converts only the translation at the asset boundary", () => {
    const pose = attachmentTransformMm.parse({ translationMm: [-25, 125, 250], rotationXyzw: [0, 0, 0, 1] });
    expect(toAssetTransform(pose)).toEqual({ translationM: [-0.025, 0.125, 0.25], rotationXyzw: [0, 0, 0, 1] });
    expect(pose.translationMm).toEqual([-25, 125, 250]);
    expect(attachmentTransformMm.safeParse({ ...pose, rotationXyzw: [0, 0, 0, 2] }).success).toBe(false);
  });

  it("round-trips all three fixture modes and their placeholder references", () => {
    const parsed = fixtureBundle.parse(JSON.parse(JSON.stringify(previewFixtures)));
    expect(parsed.missions.map(({ mode }) => mode)).toEqual(["build", "repair", "upgrade"]);
    expect(parsed.catalog.assets.every(({ kind }) => kind === "placeholder")).toBe(true);
    const withGlb = structuredClone(parsed);
    const [asset] = withGlb.catalog.assets;
    withGlb.catalog.assets[0] = { id: asset.id, kind: "glb", path: "/models/case-atx.v1.glb" };
    expect(fixtureBundle.parse(withGlb).catalog.slots).toEqual(parsed.catalog.slots);
  });

  it("rejects fractional sen, missing real SKU provenance and malformed units", () => {
    const part = previewFixtures.catalog.components[0];
    expect(componentSpec.safeParse({ ...part, priceSen: 1.5 }).success).toBe(false);
    expect(componentSpec.safeParse({ ...part, provenance: { synthetic: false, manufacturer: "Vendor" } }).success).toBe(false);
    expect(componentSpec.safeParse({ ...part, dimensionsMm: [0, 1, 2] }).success).toBe(false);
    expect(componentSpec.safeParse({ ...part, dimensionsMm: null }).success).toBe(true);
  });

  it("rejects duplicate IDs, dangling references and occupied slots", () => {
    const bad = structuredClone(previewFixtures);
    const [component] = bad.catalog.components;
    bad.catalog.components.push({ ...component, assetId: previewFixtures.catalog.assets[0].id });
    bad.catalog.assets = [];
    const repair = bad.missions.find((job) => job.mode === "repair")!;
    repair.faults[0].target = { kind: "part", instanceId: instanceId.parse("missing-1") };
    const [part] = repair.startingBuild;
    repair.startingBuild.push({ ...part, instanceId: instanceId.parse("case-2") });
    const parsed = fixtureBundle.safeParse(bad);
    expect(parsed.error?.issues.map((issue) => issue.message)).toEqual(expect.arrayContaining([
      "Duplicate ID: fixture-case", "Unknown asset ID", "Unknown fault target", "Slot is already occupied",
    ]));
  });

  it("rejects invalid witness costs and a fault on the Build ticket", () => {
    const bad = structuredClone(previewFixtures);
    bad.missions[0].witnessSolution.feasibleCostSen = 0;
    expect(fixtureBundle.safeParse(bad).success).toBe(false);
    expect(fixtureBundle.safeParse({
      ...previewFixtures,
      missions: [{ ...previewFixtures.missions[0], faults: previewFixtures.missions[1].faults }],
    }).success).toBe(false);
  });
});

describe("T01 store and engine boundaries", () => {
  it("supports all preview modes deterministically and rejects edited snapshots", () => {
    for (const mode of ["build", "repair", "upgrade"] as const) {
      const input = previewInput(mode);
      const before = JSON.stringify(input);
      const first = previewAdapter.check(input);
      expect(previewAdapter.check(input)).toEqual(first);
      expect(first).toMatchObject({ ok: true, value: { canDeliver: false, revision: 0 } });
      expect(JSON.stringify(input)).toBe(before);
      expect(previewAdapter.check({ ...input, session: { ...input.session, revision: 1 } }))
        .toEqual({ ok: false, code: "fixture-input-unsupported" });
    }
  });

  it("projects public UI data without fault state or solutions", () => {
    const input = previewInput("repair");
    const workspace = selectWorkspace(previewState("repair"))!;
    expect(selectTicket(input.mission)).not.toHaveProperty("witnessSolution");
    expect(selectTicket(input.mission)).not.toHaveProperty("faults");
    expect(workspace).not.toHaveProperty("faultStates");
    expect(workspace.parts[0]).not.toHaveProperty("condition");
    expect(workspace.parts[0]).not.toHaveProperty("seated");
    expect(workspace.parts.flatMap((part) => part.connections)[0]).not.toHaveProperty("connected");
    expect(previewAdapter.diagnose(input, { tool: "inspect", target: null }))
      .toMatchObject({ ok: true, value: { tool: "inspect", messageKey: "preview.drive-inspection" } });
  });

  it("round-trips v1 progress and rejects invalid versions and completion IDs", () => {
    const state = previewState("repair");
    const active = state.save.activeSession!;
    const save = { ...state.save, completedIds: [active.jobInstanceId], xp: 25 };
    expect(decodeSave(JSON.parse(JSON.stringify(save)))).toEqual({ ok: true, save });
    expect(decodeSave({ ...save, schemaVersion: 2 })).toEqual({ ok: false, reason: "unsupported-version" });
    expect(decodeSave({ ...save, completedIds: [active.jobInstanceId, active.jobInstanceId] }))
      .toEqual({ ok: false, reason: "invalid-save" });
    expect(decodeSave(null)).toEqual({ ok: false, reason: "invalid-save" });
  });

  it("rejects a stale saved result and hides a stale live result", () => {
    const check = previewAdapter.check(previewInput("build"));
    if (!check.ok) throw new Error("Missing preview result");
    const state = previewState();
    const active = state.save.activeSession!;
    state.save.activeSession = { ...active, revision: 1, result: check.value };
    expect(selectWorkspace(state)?.result).toBeNull();
    expect(decodeSave(state.save)).toEqual({ ok: false, reason: "invalid-save" });
  });

  it("accepts only the current job, revision and request together", () => {
    const check = previewAdapter.check(previewInput("build"));
    if (!check.ok) throw new Error("Missing preview result");
    const { jobInstanceId, revision } = check.value;
    const pending = pendingCheck.parse({ jobInstanceId, revision, requestId: "check-1" });
    const response = gameAction.parse({ type: "receive-check", requestId: pending.requestId, result: check.value });
    if (response.type !== "receive-check") throw new Error("Expected a check response");
    const state = { ...previewState(), pending };
    expect(canReceiveCheck(state, response)).toBe(true);
    expect(canReceiveCheck({ ...state, pending: null }, response)).toBe(false);
    expect(canReceiveCheck(state, { ...response, requestId: pendingCheck.parse({ ...pending, requestId: "check-2" }).requestId })).toBe(false);
    expect(canReceiveCheck(state, { ...response, result: { ...check.value, revision: 1 } })).toBe(false);
    expect(canReceiveCheck(state, { ...response, result: { ...check.value, jobInstanceId: previewInput("repair").session.jobInstanceId } })).toBe(false);
  });

  it("checks quote arithmetic, unique charges, score limits and blocked delivery", () => {
    const preview = previewAdapter.check(previewInput("upgrade"));
    if (!preview.ok) throw new Error("Missing preview result");
    const result = preview.value;
    expect(quote.safeParse({ ...result.quote, totalSen: 1 }).success).toBe(false);
    expect(quote.safeParse({ ...result.quote, parts: [...result.quote.parts, result.quote.parts[0]] }).success).toBe(false);
    expect(score.safeParse({ ...result.score, technical: 31, totalPoints: 31 }).success).toBe(false);
    expect(score.safeParse({ ...result.score, totalPoints: 1 }).success).toBe(false);
    expect(checkResult.safeParse({ ...result, canDeliver: true }).success).toBe(false);
  });
});
