"use client";

import { useMemo, useState } from "react";
import type { ComponentSpec } from "../../domain/catalog";
import { componentKind } from "../../domain/catalog";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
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

export function Inventory({
  parts,
  onInstall,
  disabled,
}: {
  parts: readonly InstalledView[];
  onInstall: (request: InstallRequest) => void;
  disabled: boolean;
}) {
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

  const effectiveOpenId = openId ?? visible[0]?.id ?? null;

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
        <label className="text-xs font-medium text-slate-400" htmlFor="inventory-search">
          Search inventory
        </label>
        <input
          id="inventory-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, type or part ID"
          className="w-full rounded-md border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by part type">
          {(["all", ...componentKind.options] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={kindFilter === kind}
              onClick={() => setKindFilter(kind)}
              className={`rounded border px-2 py-0.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                kindFilter === kind
                  ? "border-sky-600 bg-sky-900/50 text-sky-100"
                  : "border-slate-700 bg-slate-800/60 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {kind === "all" ? "All" : kindLabel(kind)}
            </button>
          ))}
        </div>
      </div>

      {compared.length > 0 ? (
        <ComparePanel parts={compared} onClear={() => setCompare([])} />
      ) : null}

      {visible.length === 0 ? (
        <p role="status" className="text-sm text-slate-400">
          No parts match this search.
        </p>
      ) : (
        <ul className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto pr-1" aria-label="Inventory results">
          {visible.map((part) => (
            <InventoryRow
              key={part.id}
              part={part}
              targets={slotsForKind(parts, part.kind)}
              compared={compare.includes(part.id)}
              open={effectiveOpenId === part.id}
              onToggleOpen={() => setOpenId((current) => ((current ?? visible[0]?.id) === part.id ? "" : part.id))}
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
}: {
  part: ComponentSpec;
  targets: OpenSlot[];
  compared: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onToggleCompare: () => void;
  onInstall: (target: OpenSlot) => void;
  disabled: boolean;
}) {
  const [targetKey, setTargetKey] = useState("");
  const selected = targets.find((entry) => slotKey(entry) === targetKey) ?? targets[0];
  const canInstall = !disabled && Boolean(selected);
  const detailId = `inv-detail-${part.id}`;

  return (
    <li className="rounded-md border border-slate-700 bg-slate-800/60">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={onToggleOpen}
        className="flex w-full items-center justify-between gap-2 rounded-md px-3 py-2 text-left hover:bg-slate-700/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-slate-100">{part.name}</span>
          <span className="mt-0.5 block text-xs text-slate-400">
            {kindLabel(part.kind)} · {formatSen(part.priceSen)}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {targets.length === 0 ? (
            <span className="text-[11px] text-slate-500">No slot</span>
          ) : (
            <span className="text-[11px] text-emerald-300">Fits</span>
          )}
          <span aria-hidden className="text-slate-500">{open ? "▾" : "▸"}</span>
        </span>
      </button>

      {open ? (
        <div id={detailId} className="border-t border-slate-700/70 px-3 py-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">demo price</span>
            {part.provenance.synthetic ? (
              <Badge tone="neutral">Synthetic</Badge>
            ) : (
              <Badge tone="success">Verified SKU</Badge>
            )}
          </div>

          <SpecList rows={specRows(part)} />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {targets.length === 0 ? (
              <span className="text-xs text-slate-500">
                No open {kindLabel(part.kind).toLowerCase()} slot yet. Install what it needs first.
              </span>
            ) : (
              <label className="flex items-center gap-2 text-xs text-slate-400">
                <span className="sr-only">Install target for {part.name}</span>
                <select
                  value={slotKey(selected ?? targets[0])}
                  onChange={(event) => setTargetKey(event.target.value)}
                  className="rounded border border-slate-700 bg-slate-950/60 px-2 py-1 text-xs text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  {targets.map((entry) => (
                    <option key={slotKey(entry)} value={slotKey(entry)}>
                      {slotLabel(entry)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Button
              type="button"
              variant="primary"
              disabled={!canInstall}
              onClick={() => selected && onInstall(selected)}
            >
              Install
            </Button>
            <Button
              type="button"
              variant="secondary"
              aria-pressed={compared}
              onClick={onToggleCompare}
            >
              {compared ? "Comparing" : "Compare"}
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function ComparePanel({ parts, onClear }: { parts: ComponentSpec[]; onClear: () => void }) {
  return (
    <section
      aria-label="Specification comparison"
      className="rounded-md border border-sky-800/60 bg-slate-900/60 p-3"
    >
      <div className="mb-2 flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          Compare specifications
        </h4>
        <Button type="button" variant="secondary" onClick={onClear}>
          Clear
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {parts.map((part) => (
          <div key={part.id}>
            <p className="mb-1 text-sm font-medium text-slate-100">{part.name}</p>
            <SpecList rows={[{ label: "Price", value: formatSen(part.priceSen) }, ...specRows(part)]} />
          </div>
        ))}
      </div>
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
