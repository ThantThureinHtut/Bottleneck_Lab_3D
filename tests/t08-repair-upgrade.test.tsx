import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { demoBundle } from "../src/data";
import { gameAction, type GameState } from "../src/store/contracts";
import { createGameRuntime, emptyGame } from "../src/store/reducer";
import { selectWorkspace, type WorkspaceView } from "../src/store/selectors";
import { EvidenceLog } from "../src/features/repair/EvidenceLog";
import { RepairActions } from "../src/features/repair/RepairActions";
import { DiagnosisField } from "../src/features/repair/DiagnosisField";
import { Diagnostics } from "../src/features/repair/Diagnostics";
import { RetainedParts } from "../src/features/upgrade/RetainedParts";
import { LabResult } from "../src/features/shared/LabResult";

// T08 Repair + Upgrade. Both views drive the shared engine (createGameRuntime) through
// the common controller; there is no second simulation engine. These tests run one full
// mission per mode through the same reducer path the client hook uses, and render the
// views to confirm the diagnostic log, diagnosis field, repair actions and the
// retained-vs-replacement quote.

function harness() {
  const runtime = createGameRuntime(demoBundle);
  let state: GameState = emptyGame();
  const send = (action: unknown) => {
    const receipt = runtime.reduce(state, gameAction.parse(action));
    if (receipt.ok) state = receipt.state;
    return receipt;
  };
  const expectOk = (action: unknown) => {
    const receipt = send(action);
    if (!receipt.ok) throw new Error(`${JSON.stringify(action).slice(0, 60)} -> ${receipt.code}`);
    return receipt;
  };
  const workspace = () => selectWorkspace(state) as WorkspaceView;
  const check = () => {
    const session = state.save.activeSession!;
    const identity = { jobInstanceId: session.jobInstanceId, revision: session.revision };
    expectOk({ type: "begin-check", check: { ...identity, requestId: "r1" } });
    const evaluated = runtime.check(state);
    if (!evaluated.ok) throw new Error(evaluated.code);
    expectOk({ type: "receive-check", requestId: "r1", result: evaluated.value });
    return workspace().result!;
  };
  return { send, expectOk, workspace, check, runtime, state: () => state };
}

describe("T08 Repair flow", () => {
  it("starts preassembled with hidden faults that POST reveals only after power on", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-repair-no-display", jobInstanceId: "rep-1", seed: 1 });
    // Preassembled: the machine arrives with parts already installed.
    expect(h.workspace().parts.length).toBeGreaterThan(0);
    // Private fault state is never projected to the UI.
    expect(h.workspace()).not.toHaveProperty("faultStates");
    // Diagnostics require power; the engine refuses POST while powered off.
    expect(h.send({ type: "run-diagnostic", tool: "post", target: null })).toMatchObject({ ok: false, code: "powered-off" });
    h.expectOk({ type: "set-power", power: "on" });
    h.expectOk({ type: "run-diagnostic", tool: "post", target: null });
    const post = h.workspace().evidenceLog.at(-1)!;
    expect(post.outcome).toBe("fail");
    expect(post.postStage).toBe("dram");
    // The evidence never names the seeded fault code.
    expect(JSON.stringify(post)).not.toContain("gpu-power-disconnected");
  });

  it("completes inspect → safe power-off repair → retest → diagnosis and clears the fault", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-repair-no-display", jobInstanceId: "rep-2", seed: 1 });
    h.expectOk({ type: "set-power", power: "on" });
    h.expectOk({ type: "run-diagnostic", tool: "post", target: null });
    // The safety interlock blocks a repair while powered on.
    expect(h.send({ type: "repair", operation: "reconnect", target: { kind: "connection", instanceId: "gpu-1", connectionId: "conn-gpu8" } }))
      .toMatchObject({ ok: false, code: "powered-on" });
    h.expectOk({ type: "set-power", power: "off" });
    h.expectOk({ type: "repair", operation: "reseat", target: { kind: "part", instanceId: "ram-1" } });
    h.expectOk({ type: "repair", operation: "reconnect", target: { kind: "connection", instanceId: "gpu-1", connectionId: "conn-gpu8" } });
    h.expectOk({ type: "set-power", power: "on" });
    h.expectOk({ type: "run-diagnostic", tool: "post", target: null });
    h.expectOk({ type: "run-diagnostic", tool: "memory", target: null });
    h.expectOk({ type: "run-diagnostic", tool: "power", target: null });
    h.expectOk({ type: "submit-diagnosis", diagnosis: { selectedCauses: ["loose-ram", "gpu-power-disconnected"], evidenceIds: [] } });
    const result = h.check();
    // The fault is resolved and the diagnosis verified: no repair/diagnosis blockers remain.
    expect(result.bootStatus.status).toBe("passed");
    expect(result.findings.some((f) => f.code === "fault-unresolved")).toBe(false);
    expect(result.findings.some((f) => f.code === "diagnosis-unverified")).toBe(false);
    expect(result.score.procedure).toBeGreaterThan(0);
    expect(result.canDeliver).toBe(true);
  });

  it("renders the evidence log, diagnostics, repair actions and diagnosis field", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-repair-no-display", jobInstanceId: "rep-3", seed: 1 });
    h.expectOk({ type: "set-power", power: "on" });
    h.expectOk({ type: "run-diagnostic", tool: "post", target: null });
    const ws = h.workspace();

    const log = renderToStaticMarkup(<EvidenceLog evidence={ws.evidenceLog} parts={ws.parts} />);
    expect(log).toContain("POST stopped at the DRAM");

    const tools = renderToStaticMarkup(<Diagnostics poweredOn boot={ws.observedBoot} disabled={false} onRun={() => {}} />);
    expect(tools).toContain("Run POST");
    expect(tools).toContain("Memory test");

    const actions = renderToStaticMarkup(
      <RepairActions parts={ws.parts} poweredOn={false} disabled={false} onInspect={() => {}} onRepair={() => {}} />,
    );
    expect(actions).toContain("Inspect");
    expect(actions).toContain("Reconnect");

    const diagnosis = renderToStaticMarkup(
      <DiagnosisField evidence={ws.evidenceLog} parts={ws.parts} current={null} disabled={false} onSubmit={() => {}} />,
    );
    expect(diagnosis).toContain("What caused the problem?");
    expect(diagnosis).toContain("Submit diagnosis");
  });
});

describe("T08 Upgrade flow", () => {
  it("starts with the existing PC and a workload baseline from the engine", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-upgrade-1440p", jobInstanceId: "up-1", seed: 1 });
    const ws = h.workspace();
    expect(ws.mode).toBe("upgrade");
    expect(ws.parts.length).toBeGreaterThan(0);
    // The engine seeds the upgrade baseline; the UI reads it, never recomputes it.
    expect(ws.upgradeBaseline).not.toBeNull();
    expect(typeof ws.upgradeBaseline!.limitingRatio).toBe("number");
    // initialParts marks what was retained vs replaced.
    expect(ws.initialParts.length).toBe(ws.parts.length);
  });

  it("charges only purchased replacements and keeps retained parts at RM0", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-upgrade-1440p", jobInstanceId: "up-2", seed: 1 });
    // Remove the retained GPU to open its slot, then install a replacement.
    h.expectOk({ type: "detach", instanceId: "gpu-1" });
    h.expectOk({ type: "attach", instanceId: "gpu-new", componentId: "gpu-nvidia-rtx-3060", slot: { slotId: "am5-pcie-x16", ownerInstanceId: "board-1" } });
    for (const part of h.workspace().parts) {
      for (const cable of part.connections) {
        h.expectOk({ type: "set-connection", instanceId: part.instanceId, connectionId: cable.id, connected: true });
      }
    }
    const result = h.check();
    const retained = result.quote.parts.filter((line) => line.charge === "retained");
    const purchased = result.quote.parts.filter((line) => line.charge === "purchased");
    expect(retained.every((line) => line.amountSen === 0)).toBe(true);
    expect(purchased.map((line) => line.instanceId)).toEqual(["gpu-new"]);
    // Total is parts plus labour, computed by the engine.
    const partsSum = result.quote.parts.reduce((sum, line) => sum + line.amountSen, 0);
    expect(result.quote.totalSen).toBe(partsSum + result.quote.labourSen);
    // A workload result and a baseline are both present, so the delta can be shown.
    expect(result.workload.limitingRatio).not.toBeNull();
    expect(h.workspace().upgradeBaseline).not.toBeNull();
  });

  it("removing a just-purchased replacement before submission cancels its cost", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-upgrade-1440p", jobInstanceId: "up-3", seed: 1 });
    h.expectOk({ type: "detach", instanceId: "gpu-1" });
    h.expectOk({ type: "attach", instanceId: "gpu-new", componentId: "gpu-nvidia-rtx-3060", slot: { slotId: "am5-pcie-x16", ownerInstanceId: "board-1" } });
    h.expectOk({ type: "detach", instanceId: "gpu-new" });
    const result = h.check();
    // No purchased lines remain after cancelling the replacement.
    expect(result.quote.parts.some((line) => line.charge === "purchased")).toBe(false);
    expect(result.quote.totalSen).toBe(result.quote.labourSen);
  });

  it("renders retained vs replacement parts and the baseline delta in the result", () => {
    const h = harness();
    h.expectOk({ type: "accept-job", templateId: "mission-upgrade-1440p", jobInstanceId: "up-4", seed: 1 });
    h.expectOk({ type: "detach", instanceId: "gpu-1" });
    h.expectOk({ type: "attach", instanceId: "gpu-new", componentId: "gpu-nvidia-rtx-3060", slot: { slotId: "am5-pcie-x16", ownerInstanceId: "board-1" } });
    const ws = h.workspace();
    const original = new Set(ws.initialParts.map((p) => p.instanceId));

    const parts = renderToStaticMarkup(
      <RetainedParts parts={ws.parts} originalInstanceIds={original} disabled={false} onDetach={() => {}} onInspect={() => {}} />,
    );
    expect(parts).toContain("Retained (RM0)");
    expect(parts).toContain("Replacement");

    const result = h.check();
    const html = renderToStaticMarkup(<LabResult result={result} baseline={ws.upgradeBaseline} />);
    expect(html).toContain("Baseline ratio");
    expect(html).toContain("+21 pts");
    expect(html).toContain("Quote");
  });
});
