"use client";

import { useSyncExternalStore } from "react";
import { loadSave, SAVE_CHANGE_EVENT, SAVE_STORAGE_KEY, type LoadOutcome } from "./persistence";

// A client-only subscription to the versioned local save. useSyncExternalStore gives the
// report views an SSR-safe snapshot (the server has no localStorage, so it reports
// "unavailable") and re-reads on the client after hydration and on cross-tab `storage`
// events. This is the external-store pattern the React rules point to, instead of a
// setState-in-effect, so there is no hydration mismatch and no cascading render.
//
// getSnapshot must return a stable reference for identical reads, or React loops. The
// save is read as a JSON string first; only a changed string recomputes the decoded
// outcome, which is then cached by that string.

const SERVER_OUTCOME: LoadOutcome = { ok: false, reason: "unavailable" };

let cachedKey: string | null = null;
let cachedOutcome: LoadOutcome = SERVER_OUTCOME;

function readRaw(): string | null {
  try {
    const store = (globalThis as { localStorage?: Storage }).localStorage;
    return store ? store.getItem(SAVE_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function getSnapshot(): LoadOutcome {
  const raw = readRaw();
  const key = raw ?? "\u0000empty";
  if (key !== cachedKey) {
    cachedKey = key;
    cachedOutcome = loadSave();
  }
  return cachedOutcome;
}

function getServerSnapshot(): LoadOutcome {
  return SERVER_OUTCOME;
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(SAVE_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(SAVE_CHANGE_EVENT, onChange);
  };
}

export function useSavedGame(): LoadOutcome {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
