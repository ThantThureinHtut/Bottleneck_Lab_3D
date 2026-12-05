import { evidenceId } from "../../domain/catalog";
import type { DiagnosticEvidence, FaultState } from "../../domain/mission";
import type { CheckResult } from "../../domain/result";
import type { EngineAdapter, EngineInput, EngineResponse } from "../contracts";
import { evaluateBuild } from "../validation";
import { currentPart, physicallyFixed, sameSlot, targetPart, type BoundFault, type FaultTarget, type Snapshot } from "./state";

type Command = Parameters<EngineAdapter["diagnose"]>[1];
type Boot = CheckResult["bootStatus"];
type Observation = Pick<DiagnosticEvidence, "outcome" | "postStage" | "messageKey" | "partIds">;
const stages = ["cpu", "dram", "vga", "boot"] as const;

function hardwareChanged(action: Snapshot["actionLog"][number]["action"]) {
  return action.type === "attach" || action.type === "detach" || action.type === "set-connection" || action.type === "repair";
}

export function observedBoot(session: Snapshot): Boot {
  const lastChange = session.actionLog.findLast(({ action }) => hardwareChanged(action) || action.type === "set-power")?.revision ?? -1;
  const post = session.evidenceLog.findLast(({ tool, revision }) => tool === "post" && revision > lastChange);
  if (session.power !== "on" || !post) return { status: "not-tested" };
  if (post.outcome === "pass") return { status: "passed" };
  return post.postStage ? { status: "stopped", stage: post.postStage } : { status: "not-tested" };
}

function observed(outcome: Observation["outcome"], messageKey: string, partIds: Observation["partIds"] = [],
  postStage: Observation["postStage"] = null): Observation {
  return { outcome, messageKey: `diagnostics.${messageKey}`, partIds: [...new Set(partIds)].sort(), postStage };
}

function observe(input: EngineInput, result: CheckResult, faults: BoundFault[], command: Command): Observation {
  const { session, catalog } = input;
  const byKind = (kind: string) => session.installed.filter(({ componentId }) =>
    catalog.components.some((spec) => spec.id === componentId && spec.kind === kind));
  const instanceIds = (parts: Snapshot["installed"]) => parts.map(({ instanceId }) => instanceId);
  const unready = (parts: Snapshot["installed"]) => parts.filter((part) => !part.seated || part.condition !== "working");
  const failed = (codes: string[], ids?: Observation["partIds"]) => result.findings.some((finding) =>
    finding.severity === "blocking" && codes.includes(finding.code) && (!ids || finding.partIds.some((id) => ids.includes(id))));
  const [cpu] = byKind("cpu");
  const board = byKind("motherboard");
  const psu = byKind("psu");
  const ram = byKind("ram");
  const gpu = byKind("gpu");
  const storage = byKind("storage");
  const cooler = byKind("cooler");
  const requested = command.target ? targetPart(session.installed, command.target) : undefined;
  const active = faults.filter((fault) => !physicallyFixed(session, fault));
  const bootIssue = active.some(({ template }) => template.code === "boot-drive-missing");

  if (command.tool === "inspect") {
    if (command.target?.kind === "slot" && !requested
      || command.target === null && bootIssue && active.some(({ state }) => state.target.kind === "slot")) {
      return observed("fail", "inspect.empty-slot");
    }
    const cableId = command.target?.kind === "connection" ? command.target.connectionId : null;
    if (cableId && !requested?.connections.find(({ id }) => id === cableId)?.connected) {
      return observed("fail", "inspect.link", requested ? [requested.instanceId] : []);
    }
    if (requested && !requested.seated) return observed("fail", "inspect.seating", [requested.instanceId]);
    return observed("pass", "inspect.clear", requested ? [requested.instanceId] : []);
  }

  if (command.tool === "post") {
    const system = [...board, ...psu, ...(cpu ? [cpu] : [])];
    const cpuSpec = catalog.components.find(({ id }) => id === cpu?.componentId);
    const unseatedRam = ram.filter((part) => !part.seated);
    const gpuIds = instanceIds(gpu);
    const badStorage = failed(["storage-incompatible"], instanceIds(storage));
    let stage: typeof stages[number] | null = null;
    let ids: Observation["partIds"] = [];
    if (!cpu || !board.length || !psu.length || unready(system).length || failed(["socket-mismatch", "unsupported-cpu", "bios-incompatible"])
      || failed(["power-connector-missing"], instanceIds(board))) {
      stage = "cpu"; ids = instanceIds(system);
    } else if (!ram.length || unseatedRam.length || failed(["ddr-mismatch", "occupied-slot"], instanceIds(ram))) {
      stage = "dram"; ids = instanceIds(unseatedRam.length ? unseatedRam : ram);
    } else if (unready(gpu).length || failed(["power-connector-missing"], gpuIds)
      || (!gpu.length && (cpuSpec?.kind !== "cpu" || cpuSpec.hasIntegratedGraphics !== true))) {
      stage = "vga"; ids = gpuIds;
    } else if (bootIssue || !storage.length || unready(storage).length || badStorage) {
      stage = "boot"; ids = instanceIds(storage);
    }
    return stage ? observed("fail", `post.${stage}`, ids, stage) : observed("pass", "post.passed");
  }

  const boot = observedBoot(session);
  const reached = (stage: typeof stages[number]) => boot.status === "passed"
    || (boot.status === "stopped" && stages.indexOf(boot.stage) >= stages.indexOf(stage));
  const passed = (stage: typeof stages[number]) => boot.status === "passed"
    || (boot.status === "stopped" && stages.indexOf(boot.stage) > stages.indexOf(stage));
  if (boot.status === "not-tested") return observed("inconclusive", "awaiting-post");
  const blocked = () => observed("inconclusive", `${command.tool}.prerequisite`);

  switch (command.tool) {
    case "memory": {
      if (!passed("dram")) return blocked();
      const selected = command.target ? ram.filter((part) => part === requested) : ram;
      if (!selected.length) return blocked();
      const bad = unready(selected);
      return bad.length ? observed("fail", "memory.errors", instanceIds(bad))
        : observed("pass", "memory.passed", instanceIds(selected));
    }
    case "storage": {
      if (!reached("boot")) return blocked();
      if (command.target?.kind === "slot" && !requested) return observed("fail", "storage.unavailable");
      const selected = command.target ? storage.filter((part) => part === requested) : storage;
      if (!selected.length) return command.target ? blocked() : observed("fail", "storage.unavailable");
      const bad = selected.filter((part) => !part.seated || part.condition === "faulty"
        || failed(["storage-incompatible", "power-connector-missing"], [part.instanceId]));
      return bad.length ? observed("fail", "storage.unavailable", instanceIds(bad))
        : observed("pass", "storage.passed", instanceIds(selected));
    }
    case "power": {
      if (!reached("vga")) return blocked();
      const selected = requested ? (gpu.includes(requested) ? [requested] : []) : gpu;
      const links = selected.filter((part) => failed(["power-connector-missing"], [part.instanceId])
        || active.some((fault) => fault.template.code === "gpu-power-disconnected" && currentPart(session, fault.state.target) === part));
      if (links.length) return observed("fail", "power.link", instanceIds(links));
      if (requested && gpu.includes(requested) || !requested && boot.status === "stopped" && selected.length) {
        return observed("pass", "power.passed", instanceIds(selected));
      }
      if (boot.status !== "passed" || !psu.length || requested && !psu.includes(requested)) return blocked();
      if (active.some(({ template }) => template.code === "psu-under-load") || failed(["psu-insufficient"])) {
        return observed("fail", "power.unstable", instanceIds(psu));
      }
      if (result.findings.some(({ messageKey }) => ["validation.unknown.power-draw", "validation.unknown.psu-watts",
        "validation.unknown.psu-connectors", "validation.unknown.required-power"].includes(messageKey))) return blocked();
      return observed("pass", "power.passed", instanceIds([...psu, ...selected]));
    }
    case "thermal": {
      if (boot.status !== "passed" || requested && !cooler.includes(requested)) return blocked();
      const bad = !cooler.length || unready(cooler).length || failed(["cooler-incompatible"], instanceIds(cooler));
      return bad ? observed("fail", "thermal.heat", instanceIds(cooler)) : observed("pass", "thermal.passed", instanceIds(cooler));
    }
    case "workload":
      if (boot.status !== "passed") return blocked();
      if (active.some(({ template }) => template.code === "psu-under-load") || failed(["psu-insufficient"])) {
        return observed("fail", "workload.interrupted");
      }
      return failed(["workload-target-unmet"]) ? observed("fail", "workload.target") : observed("pass", "workload.passed");
  }
}

function matchesTarget(fault: BoundFault, commandTarget: FaultTarget | null) {
  if (!commandTarget) return true;
  const target = fault.state.target;
  if (target.kind === "slot") return commandTarget.kind === "slot" && sameSlot(target.slot, commandTarget.slot);
  if (commandTarget.kind === "slot" || commandTarget.instanceId !== target.instanceId) return false;
  return target.kind !== "connection" || commandTarget.kind !== "connection" || target.connectionId === commandTarget.connectionId;
}

export function supportsDiagnosis(fault: BoundFault, evidence: Observation & { tool: DiagnosticEvidence["tool"] },
  commandTarget: FaultTarget | null) {
  if (evidence.outcome !== "fail" || evidence.tool !== fault.template.revealWith || !matchesTarget(fault, commandTarget)) return false;
  const { target } = fault.state;
  if (target.kind !== "slot" && !evidence.partIds.includes(target.instanceId)) return false;
  if (evidence.tool === "post") return evidence.postStage === fault.template.postStopsAt;
  switch (evidence.messageKey) {
    case "diagnostics.memory.errors": return fault.template.code === "faulty-ram";
    case "diagnostics.power.unstable": return fault.template.code === "psu-under-load";
    case "diagnostics.power.link": return fault.template.code === "gpu-power-disconnected";
    case "diagnostics.thermal.heat": return fault.template.code === "cooler-issue";
    case "diagnostics.storage.unavailable": return fault.template.code === "boot-drive-missing";
    case "diagnostics.inspect.empty-slot": return fault.template.code === "boot-drive-missing" && target.kind === "slot";
    case "diagnostics.inspect.link": return fault.template.code === "boot-drive-missing" || fault.template.code === "gpu-power-disconnected";
    case "diagnostics.inspect.seating": return fault.template.code === "loose-ram" || fault.template.code === "cooler-issue";
    default: return false;
  }
}

export function runDiagnostic(
  input: EngineInput, faults: BoundFault[], command: Command,
): EngineResponse<{ evidence: DiagnosticEvidence; statuses: FaultState["status"][] }> {
  const { session, catalog } = input;
  if (command.tool !== "inspect" && session.power !== "on") return { ok: false, code: "powered-off" };
  if (command.target && (command.tool === "post" || command.tool === "workload")) return { ok: false, code: "invalid-transition" };
  if (command.target?.kind === "slot") {
    const { slotId, ownerInstanceId } = command.target.slot;
    const slot = catalog.slots.find(({ id }) => id === slotId);
    const ownerId = ownerInstanceId === null ? null : session.installed.find(({ instanceId }) => instanceId === ownerInstanceId)?.componentId;
    if (!slot || slot.ownerComponentId !== ownerId) return { ok: false, code: "unknown-reference" };
  } else if (command.target) {
    const part = targetPart(session.installed, command.target);
    const connectionId = command.target.kind === "connection" ? command.target.connectionId : null;
    if (!part || (connectionId && !part.connections.some(({ id }) => id === connectionId))) return { ok: false, code: "unknown-reference" };
  }
  const result = evaluateBuild(input);
  if (!result.ok) return result;
  const evidence: DiagnosticEvidence = {
    ...observe(input, result.value, faults, command), tool: command.tool,
    revision: session.revision + 1, id: evidenceId.parse(`evidence-${session.seed}-${session.revision + 1}`),
  };
  const statuses = faults.map((fault) => {
    const { state, template } = fault;
    if (!physicallyFixed(session, fault) && supportsDiagnosis(fault, evidence, command.target)) return "revealed";
    if (state.status !== "repaired" || evidence.outcome !== "pass" || command.tool !== template.verifyWith
      || !physicallyFixed(session, fault)) return state.status;
    const part = currentPart(session, state.target);
    const wholeSystem = command.tool === "post" || command.tool === "workload";
    if (part && (wholeSystem || evidence.partIds.includes(part.instanceId))) return "verified";
    return state.status;
  });
  return { ok: true, value: { evidence, statuses } };
}
