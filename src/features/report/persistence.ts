import { decodeSave, type SaveDataV1 } from "../../domain/session";

// Versioned local save with graceful recovery. The envelope the player carries between
// sessions is SaveDataV1 (active session, previously completed job IDs and XP). Decoding
// is the frozen T01 contract's (`decodeSave`), not reimplemented here. No database, no
// account, no payment (AGENTS.md): the only store is the browser's localStorage, and a
// corrupt, unsupported or absent save never throws — the caller is handed a reason and
// is free to start a fresh session.
//
// The key is versioned so a future schema can migrate rather than silently overwrite.
// A schemaVersion mismatch inside the payload is reported as "unsupported-version" by
// the contract; a parse or shape failure is "invalid-save"; a missing key is "empty".

export const SAVE_STORAGE_KEY = "bottleneck-lab-3d/save/v1";
export const SAVE_CHANGE_EVENT = "bottleneck-lab-save-change";

export type LoadOutcome =
  | { ok: true; save: SaveDataV1 }
  | { ok: false; reason: "empty" | "unavailable" | "unsupported-version" | "invalid-save" };

// localStorage is unavailable during SSR and can throw in private-mode browsers or when
// a security policy blocks it. Resolve it defensively; a null result means persistence
// is simply off for this environment and the game stays fully playable in memory.
function storage(): Storage | null {
  try {
    if (typeof globalThis === "undefined") return null;
    const candidate = (globalThis as { localStorage?: Storage }).localStorage;
    return candidate ?? null;
  } catch {
    return null;
  }
}

export function loadSave(store: Storage | null = storage()): LoadOutcome {
  if (!store) return { ok: false, reason: "unavailable" };
  let raw: string | null;
  try {
    raw = store.getItem(SAVE_STORAGE_KEY);
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (raw === null) return { ok: false, reason: "empty" };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Corrupt JSON is recoverable: report it, leave the bad value in place for the
    // caller to decide, and never throw into the render path.
    return { ok: false, reason: "invalid-save" };
  }
  return decodeSave(parsed);
}

export type SaveOutcome = { ok: true } | { ok: false; reason: "unavailable" | "invalid-save" };

// Persisting validates the envelope through the same contract before writing, so a
// malformed in-memory state can never be written back as a "valid" save.
export function persistSave(save: SaveDataV1, store: Storage | null = storage()): SaveOutcome {
  const decoded = decodeSave(save);
  if (!decoded.ok) return { ok: false, reason: "invalid-save" };
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.setItem(SAVE_STORAGE_KEY, JSON.stringify(decoded.save));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(SAVE_CHANGE_EVENT));
    return { ok: true };
  } catch {
    // A full or blocked quota is non-fatal: the session continues in memory.
    return { ok: false, reason: "unavailable" };
  }
}

// Clearing a save is how the caller recovers from an unrecoverable payload before
// starting fresh. A failure to clear is non-fatal for the same reason as above.
export function clearSave(store: Storage | null = storage()): SaveOutcome {
  if (!store) return { ok: false, reason: "unavailable" };
  try {
    store.removeItem(SAVE_STORAGE_KEY);
    if (typeof window !== "undefined") window.dispatchEvent(new Event(SAVE_CHANGE_EVENT));
    return { ok: true };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
