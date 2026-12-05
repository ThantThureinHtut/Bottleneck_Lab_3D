"use client";

import {
  Component, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState,
  useSyncExternalStore, type PointerEvent, type ReactNode,
} from "react";
import type { Matrix4 } from "three";
import { IconButton } from "../components/ui/Button";
import { Icon, partIcon } from "../components/ui/Icon";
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
type RevisionFlight = Flight & { expected: CheckIdentity };

function PartsPanel({ render, onDetach, highlight }: {
  render: NonNullable<WorkbenchProps["renderParts"]>;
  onDetach: (id: string) => void;
  highlight: string | null;
}) {
  return render(onDetach, highlight);
}

function Sidebar({ render, actions }: {
  render: NonNullable<WorkbenchProps["sidebar"]>;
  actions: WorkbenchInventoryActions;
}) {
  return <div className={styles.sidebar}>{render(actions)}</div>;
}

export type WorkbenchInventoryActions = {
  select: (part: ComponentSpec | null) => void;
  startDrag: (event: PointerEvent<HTMLButtonElement>, part: ComponentSpec) => void;
  moveDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  finishDrag: (event: PointerEvent<HTMLButtonElement>) => boolean;
  interrupt: () => void;
  install: (part: ComponentSpec, slot: SlotAddress) => void;
  problem: (part: ComponentSpec, slot: SlotAddress) => string | null;
  canDrag: boolean;
};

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
  sidebar?: (actions: WorkbenchInventoryActions) => ReactNode;
  header?: ReactNode;
  renderParts?: (detach: (id: string) => void, highlight: string | null) => ReactNode;
  manualEdits?: boolean;
  onFeedback?: (message: string, success: boolean, detail?: string) => void;
  onInspectPart?: (id: string) => void;
  repairFlight?: RevisionFlight | null;
};

export function Workbench({
  catalog, workspace, getWorkspace, commit, readOnly = false, inventory, manifest = manifestEntries,
  sidebar, header, renderParts, manualEdits, onFeedback, onInspectPart, repairFlight,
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
  const [status, setStatus] = useState<{ message: string; success: boolean } | null>(null);
  const [lastChanged, setLastChanged] = useState<{ id: string; revision: number } | null>(null);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [muted, setMuted] = useState(false);
  const [viewReady, setViewReady] = useState(false);
  const [hideCase, setHideCase] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const [dragSpec, setDragSpec] = useState<ComponentSpec | null>(null);
  const [flight, setFlight] = useState<RevisionFlight | null>(null);
  const [finishedRepairFlight, setFinishedRepairFlight] = useState<Flight | null>(null);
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
  // Keep occupied markers reachable during a drag so it can report the exact rejection.
  const target = targets.length === 1 ? targets[0] : targets.find((address) => addressKey(address) === targetKey);
  const locked = readOnly || workspace.power === "on";
  const requestedFlight = repairFlight !== finishedRepairFlight && repairFlight && sameRevision(workspace, repairFlight.expected)
    ? repairFlight : flight;
  const activeFlight = requestedFlight && sameRevision(workspace, requestedFlight.expected) ? requestedFlight : null;

  const finishFlight = useCallback((finished: Flight) => {
    setFlight((current) => current === finished ? null : current);
    if (finished === repairFlight) setFinishedRepairFlight(finished);
  }, [repairFlight]);
  const undoEdit = undo && sameRevision(workspace, undo.expected) ? undo.edit : null;

  useLayoutEffect(() => {
    const viewport = stage.current;
    if (!activeFlight || !viewReady || !viewport) return;
    const bounds = viewport.getBoundingClientRect();
    const visibleHeight = Math.min(bounds.bottom, window.innerHeight) - Math.max(bounds.top, 0);
    if (visibleHeight < Math.min(160, bounds.height / 2)) viewport.scrollIntoView({ block: "center" });
  }, [activeFlight, viewReady]);

  // Reset job controls in place so the renderer and its model cache stay mounted.
  if (currentJob !== workspace.jobInstanceId) {
    setCurrentJob(workspace.jobInstanceId);
    setSelectedId(null);
    setPartSearch("");
    setTargetKey("");
    setDetachId(null);
    setStatus(null);
    setUndo(null);
    setLastChanged(null);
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
    setStatus({ message: "Drag canceled.", success: false });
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
        setStatus({ success: false, message: readOnly ? "This job is delivered." : locked ? "Power off before changing parts." : "The workbench changed. Try the edit again." });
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

  function feedback(message: string, success: boolean, detail?: string) {
    setStatus({ message: detail ? `${message} ${detail}` : message, success });
    onFeedback?.(message, success, detail);
  }

  function apply(expected: CheckIdentity, edit: WorkbenchEdit, from: Matrix4 | null = null, isUndo = false) {
    const before = getWorkspace().parts.find((part) => part.instanceId === edit.instanceId);
    const result = performEdit(catalog, expected, edit, getWorkspace, commit);
    if (!result.ok) { feedback(result.message, false); return; }
    const identity = { jobInstanceId: result.workspace.jobInstanceId, revision: result.workspace.revision };
    if (edit.type === "attach") {
      setFlight(viewReady && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? { kind: "attach", id: edit.instanceId, from: from ?? undefined, expected: identity } : null);
      if (!muted) {
        try {
          audio.current ??= new AttachAudio();
          audio.current.play();
        } catch { /* Audio can be disabled by the browser or device. */ }
      }
    } else {
      const removed = layout.parts.find(({ id }) => id === edit.instanceId);
      setFlight(viewReady && removed?.world && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? { kind: "detach", id: edit.instanceId, part: { ...removed, world: removed.world }, expected: identity } : null);
      setDetachId(null);
    }
    const inverse = edit.type === "attach" ? { type: "detach" as const, instanceId: edit.instanceId }
      : before && { type: "attach" as const, instanceId: before.instanceId, componentId: before.componentId, slot: before.slot };
    setUndo(isUndo || !inverse ? null : { expected: identity, edit: inverse });
    setInspectedId(null);
    setLastChanged({ id: edit.instanceId, revision: identity.revision });
    const part = catalog.components.find(({ id }) => id === (edit.type === "attach" ? edit.componentId : before?.componentId));
    feedback(isUndo ? "Last change undone." : edit.type === "attach" ? "Part installed." : "Part removed.", true, sidebar ? part?.name : undefined);
  }

  function install(expected: CheckIdentity, part: ComponentSpec, slot: SlotAddress, from?: Matrix4 | null) {
    const id = instanceId.parse(`part-${crypto.randomUUID()}`);
    apply(expected, { type: "attach", instanceId: id, componentId: part.id, slot }, from);
  }

  function selectPart(part: ComponentSpec | null) {
    setInspectedId(null);
    if ((part?.id ?? null) === selectedId) return;
    setSelectedId(part?.id ?? null);
    setTargetKey("");
    setStatus(null);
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
    if (!active || active.pointer !== event.pointerId) return false;
    const current = getWorkspace();
    const hit = active.moved ? viewport.current?.move(event.clientX, event.clientY,
      (slot) => !attachmentProblem(catalog, current, active.part, slot)) : null;
    const from = hit?.from?.clone();
    releaseDrag();
    if (!active.moved) return false;
    if (!sameRevision(current, active.expected)) feedback("The workbench changed. Try the edit again.", false);
    else if (current.power === "on") feedback("Power off before changing parts.", false);
    else if (!hit?.target) feedback("Drop the part on a slot marker.", false);
    else install(active.expected, active.part, hit.target, from);
    return true;
  }

  const manifestMissing = (!schematics && layout.assets.size === 0) || layout.parts.some(({ asset, world }) =>
    !asset || !world || modelStatuses[asset.id] === "unavailable");
  const manifestLoading = layout.parts.some(({ asset, world }) => world && asset
    && (!modelStatuses[asset.id] || modelStatuses[asset.id] === "loading"));
  const credits = [...new Set(layout.parts.flatMap(({ asset, world }) =>
    world && asset?.credit && modelStatuses[asset.id] === "ready" ? [asset.credit] : [],
  ))];
  const detachReason = detachId ? detachProblem(workspace, detachId) : null;
  const highlighted = lastChanged?.revision === workspace.revision ? lastChanged.id : null;
  const inventoryActions: WorkbenchInventoryActions = {
    select: selectPart, startDrag, moveDrag, finishDrag, interrupt,
    install: (part, slot) => install(workspace, part, slot),
    problem: (part, slot) => attachmentProblem(catalog, { ...workspace, power: "off" }, part, slot),
    canDrag: viewReady && !locked,
  };

  function removePart(id: string) {
    apply(workspace, { type: "detach", instanceId: instanceId.parse(id) });
  }

  const editor = (!sidebar || manualEdits) && (
    <div className={styles.editor}>
      {!locked && <p className="finding-caption">{viewReady ? "Select a part or drag it to a slot." : "Select a part and slot to install."}</p>}
      <fieldset disabled={locked} className={styles.parts}>
        <legend className="sr-only">Available parts</legend>
        <label htmlFor={`${formId}-search`}>Search parts</label>
        <input className="ui-input" id={`${formId}-search`} type="search" value={partSearch} onChange={(event) => setPartSearch(event.target.value)} />
        <div className={styles.partList}>
          {visibleParts.map((part) => (
            <button className="ui-button ui-button-secondary" type="button" key={part.id} aria-pressed={part.id === selectedId}
              onClick={() => selectPart(part)} onPointerDown={(event) => startDrag(event, part)}
              onPointerMove={moveDrag} onPointerUp={finishDrag} onPointerCancel={interrupt} onLostPointerCapture={interrupt}>
              <Icon name={partIcon[part.kind]} size={15} />{part.name}
            </button>
          ))}
          {visibleParts.length === 0 && <p>No matching parts.</p>}
        </div>
      </fieldset>
      <div className={styles.tools}>
        <label htmlFor={`${formId}-slot`}>Target slot</label>
        <select className="ui-input w-auto" id={`${formId}-slot`} value={target ? addressKey(target) : ""} disabled={locked || targets.length === 0}
          onChange={(event) => setTargetKey(event.target.value)}>
          {targets.length !== 1 && (
            <option value="">{!selected ? "Select a part first" : targets.length === 0 ? "No open slot for this part" : "Choose a slot"}</option>
          )}
          {targets.map((address) => {
            const key = addressKey(address);
            return <option key={key} value={key}>{slotLabel(address.slotId)}</option>;
          })}
        </select>
        <button className="ui-button ui-button-primary" type="button" disabled={locked || !selected || !target}
          onClick={() => { if (selected && target) install(workspace, selected, target); }}><Icon name="plus" size={16} />Install</button>
      </div>
      <div className={styles.tools}>
        <label htmlFor={`${formId}-installed`}>Installed part</label>
        <select className="ui-input w-auto" id={`${formId}-installed`} value={workspace.parts.some(({ instanceId }) => instanceId === detachId) ? detachId ?? "" : ""}
          disabled={locked} onChange={(event) => setDetachId(workspace.parts.find(({ instanceId }) => instanceId === event.target.value)?.instanceId ?? null)}>
          <option value="">Choose a part</option>
          {workspace.parts.map((part) => (
            <option key={part.instanceId} value={part.instanceId}>
              {catalog.components.find(({ id }) => id === part.componentId)?.name ?? part.componentId} · {slotLabel(part.slot.slotId)}
            </option>
          ))}
        </select>
        <IconButton icon="remove" label="Remove" disabled={locked || !detachId || !!detachReason}
          onClick={() => { if (detachId) removePart(detachId); }} />
      </div>
      {!locked && detachReason && <p>{detachReason}</p>}
    </div>
  );

  return (
    <section className={`${styles.workbench} ${sidebar ? styles.withSidebar : ""}`} aria-label="PC workbench">
      <div className={styles.mainColumn}>
        <div className={`ui-panel ${styles.stagePanel}`}>
          {header}
          <div ref={stage} className={styles.viewport} data-workbench-viewport="" data-part-motion={activeFlight?.kind}>
            {client ? (
              <ViewportBoundary>
                <Suspense fallback={loadingView}>
                  <Viewport jobInstanceId={workspace.jobInstanceId} register={register} layout={layout} dragSpec={dragSpec} dev={dev} schematics={schematics}
                    hideCase={hideCase && !activeFlight} inspectedId={activeFlight ? null : inspectedId} activeSlotIds={locked ? [] : targets.map(({ slotId }) => slotId)}
                    flight={activeFlight} onFlightEnd={finishFlight}
                    reportModel={reportModel} />
                </Suspense>
              </ViewportBoundary>
            ) : loadingView}
            <div className={styles.viewTools} aria-label="3D view controls" role="group">
              <IconButton icon="plus" label="Zoom in" disabled={!viewReady} onClick={() => viewport.current?.zoom(0.8)} />
              <IconButton icon="minus" label="Zoom out" disabled={!viewReady} onClick={() => viewport.current?.zoom(1.25)} />
              <IconButton icon="focus" label="Reset view" disabled={!viewReady} onClick={() => { setInspectedId(null); viewport.current?.resetView(); }} />
              <IconButton icon="layers" label={hideCase ? "Show case" : "Hide case"} aria-pressed={hideCase} disabled={!viewReady}
                onClick={() => { setInspectedId(null); setHideCase(!hideCase); }} />
              <IconButton icon={expanded ? "shrink" : "expand"} label={expanded ? "Close expanded view" : "Expand view"}
                disabled={client && !document.fullscreenEnabled}
                onClick={() => {
                  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
                  else void stage.current?.requestFullscreen?.().catch(() => {});
                }} />
              <IconButton icon={muted ? "mute" : "sound"} label={muted ? "Unmute click" : "Mute click"} aria-pressed={muted}
                onClick={() => setMuted(!muted)} />
            </div>
            {activeFlight && (
              <div className={styles.motionLabel} aria-hidden="true">
                <Icon name={activeFlight.kind === "detach" ? "minus" : "activity"} size={16} />
                {activeFlight.kind === "attach" ? "Installing" : activeFlight.kind === "detach" ? "Removing" : "Reseating"}
              </div>
            )}
            {inspectedId && !activeFlight && <p className={styles.inspectionLabel}>{layout.parts.find(({ id }) => id === inspectedId)?.spec.name}</p>}
            {viewReady && workspace.parts.length === 0 && !dragSpec && !activeFlight && (
              <div className={styles.emptyStage}><Icon name="boxes" size={27} /><span>Empty bench</span><small>Install a case to get started</small></div>
            )}
            {viewReady && manifestLoading && <p className={styles.loadingModels} role="status">Loading part models…</p>}
          </div>
          <div className={styles.stageFooter}>
            <span className={styles.stageStatus} role="status" aria-live="polite" aria-atomic="true">
              {status ? <><Icon name={status.success ? "check" : "info"} size={16} /><span>{status.message}</span></> : viewReady ? "Drag the view to rotate" : "3D workbench"}
            </span>
            <IconButton icon="undo" label="Undo" disabled={locked || !undoEdit || !undo}
              onClick={() => { if (undo && undoEdit) apply(undo.expected, undoEdit, null, true); }} />
          </div>
        </div>
        {workspace.parts.length > 0 && (
          <details className="disclosure">
            <summary><Icon name="scan" size={17} />Inspect a component <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
            <div className={`${styles.inspectList} px-3 pb-3`}>
              {layout.parts.map(({ id, spec }) => (
                <button className="ui-button ui-button-secondary" type="button" key={id} disabled={!viewReady && !onInspectPart}
                  aria-pressed={inspectedId === id} aria-label={`${kindLabel(spec.kind)} · ${spec.name}`} onClick={() => {
                    viewport.current?.inspect(id);
                    setHideCase(false);
                    setInspectedId(id);
                    setStatus({ message: `Inspecting ${spec.name}.`, success: true });
                    onInspectPart?.(id);
                  }}><Icon name={partIcon[spec.kind]} size={16} />{kindLabel(spec.kind)}</button>
              ))}
            </div>
          </details>
        )}
        {renderParts && <PartsPanel render={renderParts} onDetach={removePart} highlight={highlighted} />}
        {sidebar && manualEdits ? (
          <details className="disclosure">
            <summary><Icon name="wrench" size={17} />Manual hardware changes <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
            {editor}
          </details>
        ) : !sidebar ? editor : null}
        {manifestMissing || credits.length > 0 ? (
          <details className={styles.modelNotes} open={!sidebar || undefined}>
            <summary>About the 3D models</summary>
            {manifestMissing && <p>{schematics ? "Some parts use schematic 3D models."
              : dev ? "Some parts use development placeholders." : "Some 3D models are unavailable. Use the workbench controls."}</p>}
            {credits.length > 0 && <p>Representative 3D parts · {credits.join(" · ")}</p>}
          </details>
        ) : null}
      </div>
      {sidebar ? <Sidebar render={sidebar} actions={inventoryActions} /> : null}
    </section>
  );
}
