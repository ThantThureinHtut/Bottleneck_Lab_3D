"use client";

import {
  Component, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  useSyncExternalStore, type PointerEvent, type ReactNode,
} from "react";
import type { Matrix4 } from "three";
import { kindLabel } from "../components/ui/format";
import { instanceId, type Catalog, type ComponentSpec } from "../domain/catalog";
import type { CheckIdentity, SlotAddress } from "../domain/mission";
import { AttachAudio } from "./audio";
import { buildLayout, manifestEntries, type ManifestEntry } from "./assets";
import {
  addressKey, attachmentProblem, detachProblem, performEdit, sameRevision, slotTargets,
  type CommitEdit, type WorkbenchEdit, type Workspace,
} from "./edits";
import type { Flight, ViewportHandle } from "./viewport";
import styles from "./workbench.module.css";

const Viewport = lazy(() => import("./viewport"));
const clientOnly = () => () => {};
const loadingView = <p role="status">Loading 3D workbench…</p>;
const unavailableView = <p role="status">3D unavailable. Use the workbench controls below.</p>;

class ViewportBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? unavailableView : this.props.children; }
}

type Drag = { pointer: number; source: HTMLButtonElement; part: ComponentSpec; expected: CheckIdentity; x: number; y: number; moved: boolean };
type Undo = { expected: CheckIdentity; edit: WorkbenchEdit };

const slotLabels: Record<string, string | undefined> = {
  bench: "Case bench",
  "board-tray": "Motherboard tray",
  "psu-bay": "Power supply bay",
  "cpu-socket": "CPU socket",
  "dimm-a1": "Memory slot A1",
  "pcie-x16": "Graphics card slot",
  "m2-1": "M.2 storage slot",
  "cooler-mount": "Cooler mount",
};

function slotLabel(id: string) {
  const platform = /^(am[45])-(.+)$/.exec(id);
  const label = slotLabels[platform?.[2] ?? id] ?? id;
  return platform ? `${label} (${platform[1].toUpperCase()})` : label;
}

export type WorkbenchProps = {
  catalog: Catalog;
  workspace: Workspace;
  /** Returns the latest public snapshot, including changes between render and pointer release. */
  getWorkspace: () => Workspace;
  commit: CommitEdit;
  readOnly?: boolean;
  /** The mode UI may narrow the inventory without changing the shared catalog. */
  inventory?: readonly ComponentSpec["id"][];
  /** Supply a validated local manifest for fixtures or per-mission asset packs. */
  manifest?: readonly ManifestEntry[];
};

export function Workbench({
  catalog, workspace, getWorkspace, commit, readOnly = false, inventory, manifest = manifestEntries,
}: WorkbenchProps) {
  const dev = process.env.NODE_ENV === "development";
  const schematics = manifest === manifestEntries;
  const client = useSyncExternalStore(clientOnly, () => true, () => false);
  const formId = useId();
  const [currentJob, setCurrentJob] = useState(workspace.jobInstanceId);
  const [selectedId, setSelectedId] = useState<ComponentSpec["id"] | null>(null);
  const [partSearch, setPartSearch] = useState("");
  const [targetKey, setTargetKey] = useState("");
  const [detachId, setDetachId] = useState<WorkbenchEdit["instanceId"] | null>(null);
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState<Undo | null>(null);
  const [muted, setMuted] = useState(false);
  const [viewReady, setViewReady] = useState(false);
  const [hideCase, setHideCase] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const [dragSpec, setDragSpec] = useState<ComponentSpec | null>(null);
  const [flight, setFlight] = useState<(Flight & { expected: CheckIdentity }) | null>(null);
  const [modelStatuses, setModelStatuses] = useState<Record<string, string>>({});
  const audio = useRef<AttachAudio | null>(null);
  const viewport = useRef<ViewportHandle | null>(null);
  const drag = useRef<Drag | null>(null);
  const layout = useMemo(() => buildLayout(catalog, workspace, manifest, dev, schematics), [catalog, workspace, manifest, dev, schematics]);
  const selected = catalog.components.find(({ id }) => id === selectedId);
  const search = partSearch.trim().toLowerCase();
  const visibleParts = catalog.components.filter(({ id, name, kind }) =>
    (!inventory || inventory.includes(id)) && `${name} ${kindLabel(kind)} ${kind}`.toLowerCase().includes(search));
  const matchingSlots = new Set(catalog.slots.filter(({ accepts }) => accepts === selected?.kind).map(({ id }) => id));
  const occupiedSlots = new Set(workspace.parts.map(({ slot }) => addressKey(slot)));
  const targets = slotTargets(catalog, workspace).filter((slot) => matchingSlots.has(slot.slotId) && !occupiedSlots.has(addressKey(slot)));
  const target = targets.length === 1 ? targets[0] : targets.find((address) => addressKey(address) === targetKey);
  const locked = readOnly || workspace.power === "on";
  const undoEdit = undo && sameRevision(workspace, undo.expected) ? undo.edit : null;

  // Reset job controls in place so the renderer and its model cache stay mounted.
  if (currentJob !== workspace.jobInstanceId) {
    setCurrentJob(workspace.jobInstanceId);
    setSelectedId(null);
    setPartSearch("");
    setTargetKey("");
    setDetachId(null);
    setStatus("");
    setUndo(null);
    setMuted(false);
    setDragSpec(null);
    setFlight(null);
    setInspectedId(null);
  }

  useEffect(() => () => audio.current?.dispose(), []);

  const reportModel = useCallback((id: string, next: string) => {
    setModelStatuses((previous) => previous[id] === next ? previous : { ...previous, [id]: next });
  }, []);

  const releaseDrag = useCallback(() => {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    if (active.source.hasPointerCapture(active.pointer)) active.source.releasePointerCapture(active.pointer);
    viewport.current?.release();
    if (active.moved) setDragSpec(null);
  }, []);

  const interrupt = useCallback(() => {
    if (!drag.current) return;
    releaseDrag();
    setStatus("Drag canceled.");
  }, [releaseDrag]);

  const register = useCallback((handle: ViewportHandle | null) => {
    if (!handle) interrupt();
    viewport.current = handle;
    setViewReady(!!handle);
  }, [interrupt]);

  useLayoutEffect(() => {
    if (drag.current && (locked || !sameRevision(workspace, drag.current.expected))) {
      const sameJob = drag.current.expected.jobInstanceId === workspace.jobInstanceId;
      releaseDrag();
      if (sameJob) {
        setStatus(readOnly ? "This job is delivered." : locked ? "Power off before changing parts." : "The workbench changed. Try the edit again.");
      }
    }
  }, [locked, readOnly, releaseDrag, workspace]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      interrupt();
      if (document.fullscreenElement === stage.current) void document.exitFullscreen().catch(() => {});
    };
    const resized = () => setExpanded(document.fullscreenElement === stage.current);
    window.addEventListener("keydown", escape);
    window.addEventListener("blur", interrupt);
    document.addEventListener("fullscreenchange", resized);
    return () => {
      window.removeEventListener("keydown", escape);
      window.removeEventListener("blur", interrupt);
      document.removeEventListener("fullscreenchange", resized);
    };
  }, [interrupt]);

  function apply(expected: CheckIdentity, edit: WorkbenchEdit, from: Matrix4 | null = null, isUndo = false) {
    const before = getWorkspace().parts.find((part) => part.instanceId === edit.instanceId);
    const result = performEdit(catalog, expected, edit, getWorkspace, commit);
    if (!result.ok) { setStatus(result.message); return; }
    const identity = { jobInstanceId: result.workspace.jobInstanceId, revision: result.workspace.revision };
    if (edit.type === "attach") {
      setFlight(from ? { id: edit.instanceId, from, expected: identity } : null);
      if (!muted) {
        try {
          audio.current ??= new AttachAudio();
          audio.current.play();
        } catch { /* Audio can be disabled by the browser or device. */ }
      }
    } else {
      setFlight(null);
      setDetachId(null);
    }
    const inverse = edit.type === "attach" ? { type: "detach" as const, instanceId: edit.instanceId }
      : before && { type: "attach" as const, instanceId: before.instanceId, componentId: before.componentId, slot: before.slot };
    setUndo(isUndo || !inverse ? null : { expected: identity, edit: inverse });
    setStatus(isUndo ? "Last change undone." : edit.type === "attach" ? "Part installed." : "Part removed.");
  }

  function install(expected: CheckIdentity, part: ComponentSpec, slot: SlotAddress, from?: Matrix4 | null) {
    const id = instanceId.parse(`part-${crypto.randomUUID()}`);
    apply(expected, { type: "attach", instanceId: id, componentId: part.id, slot }, from);
  }

  function selectPart(part: ComponentSpec) {
    setInspectedId(null);
    if (part.id === selectedId) return;
    setSelectedId(part.id);
    setTargetKey("");
    setStatus("");
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, part: ComponentSpec) {
    if (event.button !== 0 || event.pointerType === "touch" || !viewport.current || drag.current) return;
    const current = getWorkspace();
    if (current.power === "on" || !sameRevision(current, workspace)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId, source: event.currentTarget, part,
      expected: { jobInstanceId: current.jobInstanceId, revision: current.revision },
      x: event.clientX, y: event.clientY, moved: false,
    };
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (!active.moved) {
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < 5) return;
      active.moved = true;
      selectPart(active.part);
      setDragSpec(active.part);
    }
    const current = getWorkspace();
    viewport.current?.move(event.clientX, event.clientY, (slot) => sameRevision(current, active.expected)
      && !attachmentProblem(catalog, current, active.part, slot));
  }

  function finishDrag(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const current = getWorkspace();
    const hit = active.moved ? viewport.current?.move(event.clientX, event.clientY,
      (slot) => !attachmentProblem(catalog, current, active.part, slot)) : null;
    const from = hit?.from?.clone();
    releaseDrag();
    if (!active.moved) return;
    if (!sameRevision(current, active.expected)) { setStatus("The workbench changed. Try the edit again."); return; }
    if (current.power === "on") { setStatus("Power off before changing parts."); return; }
    if (!hit?.target) { setStatus("Drop the part on a slot marker."); return; }
    install(active.expected, active.part, hit.target, from);
  }

  const manifestMissing = (!schematics && layout.assets.size === 0) || layout.parts.some(({ asset, world }) =>
    !asset || !world || modelStatuses[asset.id] === "unavailable");
  const manifestLoading = layout.parts.some(({ asset, world }) => world && asset
    && (!modelStatuses[asset.id] || modelStatuses[asset.id] === "loading"));
  const credit = layout.parts.find(({ asset, world }) => world && asset?.credit && modelStatuses[asset.id] === "ready")?.asset?.credit;
  const detachReason = detachId ? detachProblem(workspace, detachId) : null;
  return (
    <section className={styles.workbench} aria-label="PC workbench">
      <div ref={stage} className={styles.viewport} data-workbench-viewport="">
        {client ? (
          <ViewportBoundary>
            <Suspense fallback={loadingView}>
              <Viewport jobInstanceId={workspace.jobInstanceId} register={register} layout={layout} dragSpec={dragSpec} dev={dev} schematics={schematics}
                hideCase={hideCase} inspectedId={inspectedId} activeSlotIds={[...matchingSlots]}
                flight={flight && sameRevision(workspace, flight.expected) ? flight : null}
                reportModel={reportModel} />
            </Suspense>
          </ViewportBoundary>
        ) : loadingView}
        <div className={styles.viewTools}>
          <button type="button" disabled={!viewReady} onClick={() => { setInspectedId(null); setHideCase(!hideCase); }}>{hideCase ? "Show case" : "Hide case"}</button>
          <button type="button" onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void stage.current?.requestFullscreen?.().catch(() => {});
          }}>{expanded ? "Close expanded view" : "Expand view"}</button>
          <button type="button" disabled={!viewReady} onClick={() => { setInspectedId(null); viewport.current?.resetView(); }}>Show all parts</button>
        </div>
        {inspectedId && <p className={styles.inspectionLabel}>{layout.parts.find(({ id }) => id === inspectedId)?.spec.name}</p>}
      </div>
      {workspace.parts.length > 0 && (
        <details className={styles.parts}>
          <summary>Inspect a component</summary>
          <div className={styles.partList}>
            {layout.parts.map(({ id, spec }) => (
              <button type="button" key={id} disabled={!viewReady} onClick={() => {
                viewport.current?.inspect(id);
                setHideCase(false);
                setInspectedId(id);
                setStatus(`Inspecting ${spec.name}. Drag the view slowly to rotate.`);
              }}>{kindLabel(spec.kind)} · {spec.name}</button>
            ))}
          </div>
        </details>
      )}
      <div className={styles.tools}>
        <button type="button" aria-label="Zoom in" disabled={!viewReady} onClick={() => viewport.current?.zoom(0.8)}>+</button>
        <button type="button" aria-label="Zoom out" disabled={!viewReady} onClick={() => viewport.current?.zoom(1.25)}>−</button>
        <button type="button" disabled={!viewReady} onClick={() => { setInspectedId(null); viewport.current?.resetView(); }}>Reset view</button>
        <label><input type="checkbox" checked={muted} onChange={(event) => setMuted(event.target.checked)} /> Mute click</label>
      </div>
      {manifestMissing && (
        <p role="status">{schematics ? "Some parts use schematic 3D models."
          : dev ? "Some parts use development placeholders." : "Some 3D models are unavailable. Use the workbench controls below."}</p>
      )}
      {credit && <p>Representative 3D parts. {credit}.</p>}
      {manifestLoading && <p role="status">Loading part models…</p>}
      {workspace.power === "on" && !readOnly && <p role="status">Power off before changing parts.</p>}
      {!locked && (
        <p>{viewReady && <span className={styles.dragHelp}>Drag a part onto a glowing slot marker, or use the controls below. </span>}
          <span className={viewReady ? styles.touchHelp : undefined}>Select a part and slot, then tap or press Install.</span>
        </p>
      )}
      {!locked && <p className={styles.sectionHead}>Add parts with keyboard or touch (same as dragging)</p>}
      <fieldset disabled={locked} className={styles.parts}>
        <legend>Available parts</legend>
        <label htmlFor={`${formId}-search`}>Search parts</label>
        <input id={`${formId}-search`} type="search" value={partSearch} onChange={(event) => setPartSearch(event.target.value)} />
        <div className={styles.partList}>
          {visibleParts.map((part) => (
            <button type="button" key={part.id} aria-pressed={part.id === selectedId}
              onClick={() => selectPart(part)} onPointerDown={(event) => startDrag(event, part)}
              onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={interrupt} onLostPointerCapture={interrupt}>
              {part.name}
            </button>
          ))}
          {visibleParts.length === 0 && <p>No matching parts.</p>}
        </div>
      </fieldset>
      {selected && !locked && <p className={styles.selectedPart}>Selected part · {selected.name}</p>}
      <div className={styles.tools}>
        <label htmlFor={`${formId}-slot`}>Target slot</label>
        <select id={`${formId}-slot`} value={target ? addressKey(target) : ""} disabled={locked || targets.length === 0}
          onChange={(event) => setTargetKey(event.target.value)}>
          {targets.length !== 1 && (
            <option value="">{!selected ? "Select a part first" : targets.length === 0 ? "No open slot for this part" : "Choose a slot"}</option>
          )}
          {targets.map((address) => {
            const key = addressKey(address);
            return <option key={key} value={key}>{slotLabel(address.slotId)}</option>;
          })}
        </select>
        <button type="button" disabled={locked || !selected || !target}
          onClick={() => { if (selected && target) install(workspace, selected, target); }}>Install</button>
      </div>
      <p role="status" aria-live="polite" aria-atomic="true">{status}</p>
      <div className={styles.tools}>
        <label htmlFor={`${formId}-installed`}>Installed part</label>
        <select id={`${formId}-installed`} value={workspace.parts.some(({ instanceId }) => instanceId === detachId) ? detachId ?? "" : ""}
          disabled={locked} onChange={(event) => setDetachId(workspace.parts.find(({ instanceId }) => instanceId === event.target.value)?.instanceId ?? null)}>
          <option value="">Choose a part</option>
          {workspace.parts.map((part) => (
            <option key={part.instanceId} value={part.instanceId}>
              {catalog.components.find(({ id }) => id === part.componentId)?.name ?? part.componentId} · {slotLabel(part.slot.slotId)}
            </option>
          ))}
        </select>
        <button type="button" disabled={locked || !detachId || !!detachReason}
          onClick={() => { if (detachId) apply(workspace, { type: "detach", instanceId: detachId }); }}>Remove</button>
        <button type="button" disabled={locked || !undoEdit || !undo}
          onClick={() => { if (undo && undoEdit) apply(undo.expected, undoEdit, null, true); }}>Undo</button>
      </div>
      {!locked && detachReason && <p>{detachReason}</p>}
    </section>
  );
}
