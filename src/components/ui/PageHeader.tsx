import type { ReactNode } from "react";

// A consistent page heading block. The <h1> is the single top heading per route,
// below the shell's app title, which keeps the heading outline predictable.
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-white">{title}</h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-slate-400">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}

// Key/value spec rows shared by catalog detail and report summaries. Unknown values
// are passed through pre-formatted by the caller (never silently coerced to zero).
export function SpecList({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-slate-400">{row.label}</dt>
          <dd className="text-right text-slate-100">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
