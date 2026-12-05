import type { ReactNode } from "react";

// One component for the three non-content states the UI rules require: loading,
// error and empty (.kiro/steering/ui.md). Loading announces politely; error
// announces assertively. A status region keeps screen readers informed after a
// semantic change without a visual-only spinner.
type Variant = "loading" | "error" | "empty";

const COPY: Record<Variant, { role: "status" | "alert"; live: "polite" | "assertive"; tone: string }> = {
  loading: { role: "status", live: "polite", tone: "text-slate-300" },
  error: { role: "alert", live: "assertive", tone: "text-rose-200" },
  empty: { role: "status", live: "polite", tone: "text-slate-300" },
};

export function StatePanel({
  variant,
  title,
  description,
  action,
}: {
  variant: Variant;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const { role, live, tone } = COPY[variant];
  return (
    <div
      role={role}
      aria-live={live}
      className="flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-slate-700 bg-slate-800/30 px-6 py-12 text-center"
    >
      <p className={`text-sm font-medium ${tone}`}>{title}</p>
      {description ? (
        <p className="max-w-sm text-xs text-slate-400">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
