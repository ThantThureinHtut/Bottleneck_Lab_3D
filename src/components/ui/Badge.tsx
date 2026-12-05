import type { ReactNode } from "react";

// Status tone carries meaning, so each tone pairs colour with text — never colour
// alone (docs/UX.md: amber warning, red error, green success, blue accent).
export type BadgeTone = "neutral" | "accent" | "success" | "warning" | "danger";

const TONE: Record<BadgeTone, string> = {
  neutral: "border-slate-600 bg-slate-700/50 text-slate-200",
  accent: "border-sky-700 bg-sky-900/40 text-sky-200",
  success: "border-emerald-700 bg-emerald-900/40 text-emerald-200",
  warning: "border-amber-700 bg-amber-900/40 text-amber-200",
  danger: "border-rose-700 bg-rose-900/40 text-rose-200",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}
    >
      {children}
    </span>
  );
}
