import { connectorKind } from "../../domain/catalog";
import { partsOf, type AssemblyPart } from "./assembly";
import type { ReportFinding } from "./findings";

type Connection = AssemblyPart["part"]["connections"][number];
type Connector = Connection["kind"];
type Requirements = NonNullable<AssemblyPart<"psu">["spec"]["connectors"]>;

const systemOverheadW = 50;
// Covers unlisted minor draw from the board, fans, RAM and drives. Add any explicit
// per-part estimates, then require 25% headroom. PSU capacity and vendor advice are separate.
const headroomMultiplier = 1.25;

function countConnections(entry: AssemblyPart, kind: Connector, source: Connection["fromInstanceId"]): number {
  return new Set(entry.part.connections.filter((connection) =>
    connection.kind === kind && connection.fromInstanceId === source && connection.connected,
  ).map(({ id }) => id)).size;
}

function validateConnectorSupply(parts: AssemblyPart[], psu: AssemblyPart<"psu">, report: ReportFinding) {
  const psuId = psu.part.instanceId;
  const [board] = partsOf(parts, "motherboard");
  const demand = new Map<Connector, number>();
  const connectors = psu.spec.connectors;

  for (const entry of parts) {
    const { part, spec } = entry;
    if (new Set(part.connections.map(({ id }) => id)).size < part.connections.length) {
      report("power-connector-missing", "power.duplicate-connection-id", [part.instanceId]);
    }
    let required: Requirements = {};
    if (spec.kind === "motherboard" || spec.kind === "gpu") {
      if (spec.requiredPower === null) report("unknown-spec", "unknown.required-power", [part.instanceId]);
      else required = spec.requiredPower;
    }
    if (spec.kind === "storage" && spec.interface === "sata" && spec.form !== null && spec.form !== "m2-2280") {
      required = { "sata-power": 1, "sata-data": 1 };
    }

    for (const kind of connectorKind.options) {
      const needed = required[kind];
      if (needed === undefined) continue;
      const isData = kind === "sata-data";
      const source = isData ? board?.part.instanceId : psuId;
      const connected = source ? countConnections(entry, kind, source) : 0;
      if (connected < needed) {
        report(isData ? "storage-incompatible" : "power-connector-missing",
          isData ? "storage.data-connected" : "power.connected", [part.instanceId], {
            connector: { unit: "text", value: kind },
            connected: { unit: "index", value: connected },
            required: { unit: "index", value: needed },
          });
      }
      if (!isData) demand.set(kind, (demand.get(kind) ?? 0) + needed);
    }
  }

  if (connectors === null) {
    report("unknown-spec", "unknown.psu-connectors", [psuId]);
    return;
  }
  for (const [kind, required] of demand) {
    const available = connectors[kind] ?? 0;
    if (available < required) {
      report("power-connector-missing", "power.available", [psuId], {
        connector: { unit: "text", value: kind },
        available: { unit: "index", value: available },
        required: { unit: "index", value: required },
      });
    }
  }
}

export function validatePower(parts: AssemblyPart[], report: ReportFinding) {
  const [psu] = partsOf(parts, "psu");
  if (!psu) return;
  validateConnectorSupply(parts, psu, report);

  const psuId = psu.part.instanceId;
  const { capacityW } = psu.spec;
  if (capacityW === null) report("unknown-spec", "unknown.psu-watts", [psuId]);

  let estimatedLoadW = systemOverheadW;
  let completeEstimate = true;
  for (const { part, spec } of parts) {
    if (spec.kind === "psu") continue;
    if (spec.estimatedDrawW !== null) estimatedLoadW += spec.estimatedDrawW;
    else if (spec.kind === "cpu" || spec.kind === "gpu") {
      report("unknown-spec", "unknown.power-draw", [part.instanceId]);
      completeEstimate = false;
    }
  }
  const requiredW = Math.ceil(estimatedLoadW * headroomMultiplier);
  if (completeEstimate && capacityW !== null && capacityW < requiredW) {
    report("psu-insufficient", "power.estimate", [psuId], {
      estimatedLoad: { unit: "W", value: estimatedLoadW },
      overhead: { unit: "W", value: systemOverheadW },
      required: { unit: "W", value: requiredW },
      available: { unit: "W", value: capacityW },
    });
  }

  for (const gpu of partsOf(parts, "gpu")) {
    const recommendedW = gpu.spec.recommendedSystemPsuW;
    if (capacityW !== null && recommendedW !== null && capacityW < recommendedW) {
      report("vendor-psu-recommendation", "power.vendor-recommendation", [psuId, gpu.part.instanceId], {
        recommended: { unit: "W", value: recommendedW },
        available: { unit: "W", value: capacityW },
      }, "warning");
    }
  }
}
