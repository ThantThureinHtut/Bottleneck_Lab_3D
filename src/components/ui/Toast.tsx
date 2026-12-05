"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BadgeTone } from "./Badge";

// Transient on-screen feedback. Every semantic action (inspect, repair, diagnostic,
// power) raises a toast so the technician sees the result where they are looking,
// not only in a side log they have to notice (docs/UX.md: status after a semantic
// change, with text + colour, never colour alone). Toasts stack, auto-dismiss, and
// are read out through an aria-live region so keyboard and screen-reader users get
// the same feedback.

export type ToastTone = Extract<BadgeTone, "success" | "danger" | "warning" | "accent" | "neutral">;

export type Toast = {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
};

type ToastInput = Omit<Toast, "id">;

type ToastContextValue = {
  show: (toast: ToastInput) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const AUTO_DISMISS_MS = 4200;

const TONE_STYLE: Record<ToastTone, { border: string; bar: string; label: string }> = {
  success: { border: "border-emerald-700/70 bg-emerald-950/90", bar: "bg-emerald-400", label: "text-emerald-300" },
  danger: { border: "border-rose-700/70 bg-rose-950/90", bar: "bg-rose-400", label: "text-rose-300" },
  warning: { border: "border-amber-700/70 bg-amber-950/90", bar: "bg-amber-400", label: "text-amber-300" },
  accent: { border: "border-sky-700/70 bg-sky-950/90", bar: "bg-sky-400", label: "text-sky-300" },
  neutral: { border: "border-slate-600/70 bg-slate-900/95", bar: "bg-slate-400", label: "text-slate-300" },
};

const TONE_ICON: Record<ToastTone, string> = {
  success: "✓",
  danger: "✕",
  warning: "!",
  accent: "i",
  neutral: "•",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((toast: ToastInput) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-3), { ...toast, id }]);
  }, []);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="assertive"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-4 sm:bottom-4 sm:right-4 sm:left-auto sm:items-end sm:px-0 sm:pb-0"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(toast.id), AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const style = TONE_STYLE[toast.tone];

  return (
    <div
      role="status"
      className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-lg border ${style.border} p-3 shadow-xl shadow-black/40`}
    >
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950 ${style.bar}`}>
        {TONE_ICON[toast.tone]}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm font-semibold ${style.label}`}>{toast.title}</p>
        {toast.description ? <p className="mt-0.5 text-sm text-slate-200">{toast.description}</p> : null}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 rounded px-1 text-slate-400 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
      >
        ✕
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    // A no-op fallback keeps components usable in tests / outside the provider.
    return { show: () => {} };
  }
  return context;
}
