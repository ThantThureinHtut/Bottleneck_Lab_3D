"use client";

import { useId, useMemo, useRef, useState } from "react";
import type { ComponentSpec } from "../../domain/catalog";
import { componentKind } from "../../domain/catalog";
import { Badge } from "../../components/ui/Badge";
import { Button, IconButton } from "../../components/ui/Button";
import { Icon, partIcon } from "../../components/ui/Icon";
import type { WorkbenchInventoryActions } from "../../workbench/Workbench";
import { SpecList } from "../../components/ui/PageHeader";
import { formatSen, kindLabel } from "../../components/ui/format";
import { catalogComponents, slotsForKind, type InstalledView, type OpenSlot } from "./bench";
import { specRows } from "./spec-rows";

// Searchable parts inventory with side-by-side spec comparison and a keyboard-reachable
// Install action. Selecting a part and a target slot dispatches an attach; the shared
// engine decides whether it fits (docs/UX.md: keyboard select + target, no forced drag).
// The customer's budget and the optimal build are never surfaced here.

export type InstallRequest = { part: ComponentSpec; target: OpenSlot };

function matches(part: ComponentSpec, query: string): boolean {
  if (query.trim() === "") return true;
  const needle = query.trim().toLowerCase();
  return (
    part.name.toLowerCase().includes(needle) ||
    kindLabel(part.kind).toLowerCase().includes(needle) ||
    part.id.toLowerCase().includes(needle)
  );
}

const slotPrerequisite: Record<ComponentSpec["kind"], string> = {
  case: "Clear the case bench first",
  motherboard: "Install a case first",
  psu: "Install a case first",
  cpu: "Install a motherboard first",
  gpu: "Install a motherboard first",
  ram: "Install a motherboard first",
  storage: "Install a motherboard first",
  cooler: "Install a CPU first",
};

export function Inventory({
  parts,
  onInstall,
  disabled,
  actions,
  lockMessage,
}: {
  parts: readonly InstalledView[];
  onInstall: (request: InstallRequest) => void;
  disabled: boolean;
  actions?: WorkbenchInventoryActions;
  lockMessage?: string;
}) {
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<ComponentSpec["kind"] | "all">("all");
  const [compare, setCompare] = useState<string[]>([]);
  // Track the manually-opened row. Null means "none chosen yet"; the first visible row is
  // then shown expanded so a new player immediately sees the specs and Install control.
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(
    () =>
      catalogComponents.filter(
        (part) => (kindFilter === "all" || part.kind === kindFilter) && matches(part, query),
      ),
    [query, kindFilter],
  );

  const effectiveOpenId = openId === "" ? null : openId !== null && visible.some(({ id }) => id === openId) ? openId : visible[0]?.id ?? null;

  const compared = compare
    .map((id) => catalogComponents.find((part) => part.id === id))
    .filter((part): part is ComponentSpec => Boolean(part));

  function toggleCompare(id: string) {
    setCompare((current) => {
      if (current.includes(id)) return current.filter((entry) => entry !== id);
      return [...current.slice(-1), id]; // keep at most two for a clear side-by-side
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <div className="relative">
          <label className="sr-only" htmlFor={searchId}>Search parts</label>
          <span className="pointer-events-none absolute top-3 left-3 text-slate-400"><Icon name="search" size={16} /></span>
          <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Search parts" className="ui-input inventory-search"
          />
        </div>
        <div className="inventory-filters">
          <label className="sr-only" htmlFor={`${searchId}-kind`}>Filter by part type</label>
          <select id={`${searchId}-kind`} className="ui-input" value={kindFilter}
            onChange={(event) => setKindFilter(event.target.value as ComponentSpec["kind"] | "all")}>
            <option value="all">All part types</option>
            {componentKind.options.map((kind) => <option key={kind} value={kind}>{kindLabel(kind)}</option>)}
          </select>
          <span className="finding-caption">{visible.length} {visible.length === 1 ? "part" : "parts"}</span>
        </div>
      </div>
      {disabled && lockMessage ? <p className="finding-caption">{lockMessage}</p> : null}

      {compared.length > 0 ? (
        <ComparePanel parts={compared} onClear={() => setCompare([])} />
      ) : null}

      {visible.length === 0 ? (
        <p role="status" className="text-sm text-slate-400">
          No parts match this search.
        </p>
      ) : (
        <ul className="inventory-list" aria-label="Inventory results">
          {visible.map((part) => (
            <InventoryRow
              key={part.id}
              part={part}
              targets={slotsForKind(parts, part.kind)}
              compared={compare.includes(part.id)}
              open={effectiveOpenId === part.id}
              onToggleOpen={() => {
                const next = effectiveOpenId === part.id ? null : part;
                setOpenId(next?.id ?? "");
                actions?.select(next);
              }}
              actions={actions}
              installed={parts.some(({ componentId }) => componentId === part.id)}
              kindInstalled={parts.some(({ componentId }) => catalogComponents.some(({ id, kind }) => id === componentId && kind === part.kind))}
              onToggleCompare={() => toggleCompare(part.id)}
              onInstall={(target) => onInstall({ part, target })}
              disabled={disabled}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function InventoryRow({
  part,
  targets,
  compared,
  open,
  onToggleOpen,
  onToggleCompare,
  onInstall,
  disabled,
  actions,
  installed,
  kindInstalled,
}: {
  part: ComponentSpec;
  targets: OpenSlot[];
  compared: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onToggleCompare: () => void;
  onInstall: (target: OpenSlot) => void;
  disabled: boolean;
  actions?: WorkbenchInventoryActions;
  installed: boolean;
  kindInstalled: boolean;
}) {
  const [targetKey, setTargetKey] = useState("");
  const dragged = useRef(false);
  const selected = targets.find((entry) => slotKey(entry) === targetKey) ?? targets[0];
  const problem = selected && actions?.problem(part, { slotId: selected.slot.id, ownerInstanceId: selected.ownerInstanceId });
  const canInstall = !disabled && Boolean(selected) && !problem;
  const detailId = `inv-detail-${part.id}`;

  return (
    <li className="inventory-item" data-open={open || undefined}>
      <button type="button" aria-expanded={open} aria-controls={open ? detailId : undefined} aria-label={part.name}
        onClick={(event) => { if (!dragged.current || event.detail === 0) onToggleOpen(); dragged.current = false; }} className="inventory-row" data-draggable={actions?.canDrag || undefined}
        onPointerDown={(event) => {
          dragged.current = false;
          if (actions?.canDrag) actions.startDrag(event, part);
        }}
        onPointerMove={actions?.moveDrag}
        onPointerUp={(event) => { dragged.current = actions?.finishDrag(event) ?? false; }}
        onPointerCancel={actions?.interrupt} onLostPointerCapture={actions?.interrupt}>
        <span className="icon-tile"><Icon name={partIcon[part.kind]} size={18} /></span>
        <span>
          <span className="block text-sm leading-snug font-semibold">{part.name}</span>
          <span className="block text-xs text-slate-400">{kindLabel(part.kind)} · {formatSen(part.priceSen)}</span>
        </span>
        <Icon name="chevron" size={16} />
      </button>
      {open ? (
        <div id={detailId} className="inventory-detail">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <span className="min-w-0 text-xs text-slate-300">
              {installed && !selected ? "Installed" : problem ?? (selected ? "Slot available"
                : kindInstalled ? `Remove the current ${kindLabel(part.kind).toLowerCase()} first` : slotPrerequisite[part.kind])}
            </span>
            <span className="text-xs whitespace-nowrap text-slate-400">Demo price</span>
          </div>
          <div className="inline-actions">
            {selected && (
              <label className="min-w-0 flex-1">
                <span className="sr-only">{actions ? "Target slot" : `Install target for ${part.name}`}</span>
                <select className="ui-input text-xs" value={slotKey(selected)}
                  onChange={(event) => setTargetKey(event.target.value)}>
                  {targets.map((entry) => <option key={slotKey(entry)} value={slotKey(entry)}>{slotLabel(entry)}</option>)}
                </select>
              </label>
            )}
            <Button variant="primary" disabled={!canInstall} onClick={() => selected && onInstall(selected)}>
              <Icon name="plus" size={16} />Install
            </Button>
            <IconButton icon="compare" label={compared ? "Remove from comparison" : "Compare"}
              aria-pressed={compared} onClick={onToggleCompare} />
          </div>
          <details className="disclosure">
            <summary>Specifications <span className="chevron"><Icon name="chevron" size={15} /></span></summary>
            <div className="px-3 pb-3">
              <Badge tone={part.provenance.synthetic ? "neutral" : "success"}>{part.provenance.synthetic ? "Synthetic" : "Verified SKU"}</Badge>
              <div className="mt-2"><SpecList rows={specRows(part)} /></div>
            </div>
          </details>
        </div>
      ) : null}
    </li>
  );
}

function ComparePanel({ parts, onClear }: { parts: ComponentSpec[]; onClear: () => void }) {
  const columns = parts.map((part) => new Map([["Price", formatSen(part.priceSen)], ...specRows(part).map(({ label, value }) => [label, value] as const)]));
  const labels = [...new Set(columns.flatMap((column) => [...column.keys()]))];

  return (
    <section aria-label="Specification comparison" className="disclosure p-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="panel-heading"><Icon name="compare" size={16} />Compare parts</h3>
        <IconButton icon="close" label="Clear comparison" onClick={onClear} />
      </div>
      {parts.length === 1 && <p className="mb-2 finding-caption">Choose another part to compare.</p>}
      <table className="comparison-table">
        <thead>
          <tr><th scope="col">Spec</th>{parts.map((part) => <th key={part.id} scope="col">{part.name}</th>)}</tr>
        </thead>
        <tbody>
          {labels.map((label) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {columns.map((column, index) => <td key={parts[index].id}>{column.get(label) ?? "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function slotKey(slot: OpenSlot): string {
  return `${slot.slot.id}@${slot.ownerInstanceId ?? "bench"}`;
}

// Readable slot names, matching the 3D workbench labels so the player sees the same
// words in both places. Platform-prefixed IDs (am4-/am5-) show the platform in brackets.
const SLOT_NAMES: Record<string, string> = {
  bench: "Case bench",
  "board-tray": "Motherboard tray",
  "psu-bay": "Power supply bay",
  "cpu-socket": "CPU socket",
  "dimm-a1": "Memory slot A1",
  "pcie-x16": "Graphics card slot",
  "m2-1": "M.2 storage slot",
  "cooler-mount": "Cooler mount",
};

function slotLabel(slot: OpenSlot): string {
  const id = slot.slot.id;
  const platform = /^(am[45])-(.+)$/.exec(id);
  const base = SLOT_NAMES[platform?.[2] ?? id] ?? id;
  return platform ? `${base} (${platform[1].toUpperCase()})` : base;
}
