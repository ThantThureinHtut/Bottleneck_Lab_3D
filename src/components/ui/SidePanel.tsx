import type { ReactNode } from "react";

// A labelled side region for the lab layout. On narrow screens panels stack and the
// fixed width relaxes to full width (docs/UX.md). Each panel is a titled <section>
// so assistive tech can navigate between the customer, catalog and diagnostics areas.
export function SidePanel({
  title,
  width = "wide",
  children,
}: {
  title: string;
  width?: "narrow" | "wide";
  children: ReactNode;
}) {
  const basis = width === "narrow" ? "lg:w-60" : "lg:w-80";
  return (
    <section
      aria-label={title}
      className={`w-full shrink-0 rounded-md border border-slate-800 bg-slate-900/60 ${basis}`}
    >
      <h2 className="border-b border-slate-800 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h2>
      <div className="p-4">{children}</div>
    </section>
  );
}
