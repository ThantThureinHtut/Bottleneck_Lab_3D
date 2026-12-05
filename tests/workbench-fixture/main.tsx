import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { previewFixtures, previewInput } from "../../src/engine/fixture-adapter";
import { Workbench } from "../../src/workbench/Workbench";
import { sameRevision, type CommitEdit, type Workspace } from "../../src/workbench/edits";
import type { ManifestEntry } from "../../src/workbench/assets";

const mode = new URLSearchParams(location.search).get("assets");
const entry: ManifestEntry = {
  id: "case-atx", path: "/models/case-atx.v1.glb", status: "ready",
  anchors: {
    mount: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] },
    "board-tray": { position: [0, 0.1, 0], quaternion: [0, 0, 0, 1] },
  },
};
const initial: Workspace = { jobInstanceId: previewInput("repair").session.jobInstanceId, revision: 0, power: "off", parts: [] };
const inventory = previewFixtures.catalog.components.filter(({ id }) => id !== "fixture-ram-large").map(({ id }) => id);

function TestWorkbench() {
  const [workspace, setWorkspace] = useState(initial);
  const current = useRef<Workspace>(initial);
  function save(workspace: Workspace) {
    current.current = workspace;
    setWorkspace(workspace);
  }
  const commit: CommitEdit = (expected, edit) => {
    const previous = current.current;
    if (!sameRevision(previous, expected) || previous.power === "on") return { ok: false, message: "Edit rejected by fixture." };
    const parts = edit.type === "attach" ? [...previous.parts, {
      instanceId: edit.instanceId, componentId: edit.componentId, slot: edit.slot, connections: [],
    }] : previous.parts.filter(({ instanceId }) => instanceId !== edit.instanceId);
    const workspace = { ...previous, revision: previous.revision + 1, parts };
    save(workspace);
    return { ok: true, workspace };
  };
  return (
    <>
      <Workbench catalog={previewFixtures.catalog} workspace={workspace} getWorkspace={() => current.current}
        commit={commit} inventory={inventory} manifest={mode ? [entry] : []} />
      <button type="button" onClick={() => save({ ...current.current, power: current.current.power === "off" ? "on" : "off",
        revision: current.current.revision + 1 })}>Fixture power</button>
      <button type="button" onClick={() => save({ ...current.current, revision: current.current.revision + 1 })}>Fixture edit</button>
      <output aria-label="Committed part count">{workspace.parts.length}</output>
      <output aria-label="Current revision">{workspace.revision}</output>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<TestWorkbench />);
