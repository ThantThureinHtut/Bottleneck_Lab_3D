"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconButton } from "./Button";
import { Icon, type IconName } from "./Icon";
import type { BadgeTone } from "./Badge";

export type ToastTone = Extract<BadgeTone, "success" | "danger" | "warning" | "accent" | "neutral">;
type ToastInput = { title: string; description?: string; tone: ToastTone };
type Toast = ToastInput & { id: number };
type ToastContextValue = { show: (toast: ToastInput) => void };

const ToastContext = createContext<ToastContextValue>({ show: () => {} });
const icons: Record<ToastTone, IconName> = { success: "check", danger: "warning", warning: "warning", accent: "info", neutral: "info" };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [announcement, setAnnouncement] = useState<{id: number; text: string} | null>(null);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  const show = useCallback((toast: ToastInput) => {
    const id = nextId.current++;
    setAnnouncement({ id, text: [toast.title, toast.description].filter(Boolean).join(" ") });
    setToasts((current) => [...current.slice(-1), { ...toast, id }]);
  }, []);
  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-atomic="true">{announcement && <span key={announcement.id}>{announcement.text}</span>}</div>
      <div className="toast-list" aria-label="Notifications">
        {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />)}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => onDismiss(toast.id), toast.tone === "danger" ? 6500 : 4500);
    return () => window.clearTimeout(timer);
  }, [toast.id, toast.tone, onDismiss, paused]);

  return (
    <div className="toast-item" data-tone={toast.tone}
      onMouseEnter={() => setPaused(true)} onMouseLeave={(event) => setPaused(event.currentTarget.contains(document.activeElement))}
      onFocus={() => setPaused(true)} onBlur={(event) => setPaused(event.currentTarget.matches(":hover") || event.currentTarget.contains(event.relatedTarget))}>
      <Icon name={icons[toast.tone]} size={19} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{toast.title}</p>
        {toast.description ? <p className="mt-0.5 text-xs text-slate-300">{toast.description}</p> : null}
      </div>
      <IconButton icon="close" label="Dismiss notification" onClick={() => onDismiss(toast.id)} />
    </div>
  );
}

export function useToast() { return useContext(ToastContext); }
