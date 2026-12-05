import type { ReactNode } from "react";
import { Icon } from "./Icon";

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
      className="ui-panel flex flex-col items-center justify-center gap-3 px-5 py-10 text-center"
    >
      <span className="icon-tile"><Icon name={variant === "error" ? "warning" : variant === "loading" ? "activity" : "report"} /></span>
      <p className={`text-base font-semibold ${tone}`}>{title}</p>
      {description ? (
        <p className="max-w-sm text-xs text-slate-400">{description}</p>
      ) : null}
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
