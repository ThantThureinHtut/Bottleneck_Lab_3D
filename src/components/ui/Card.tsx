import type { ReactNode } from "react";

// A plain content surface. Restrained border and charcoal fill, no gradient or
// oversized decoration (docs/UX.md). Renders as <article> when it stands alone,
// or an arbitrary element via `as` for list semantics.
export function Card({
  children,
  as: Tag = "article",
  className = "",
}: {
  children: ReactNode;
  as?: "article" | "li" | "div" | "section";
  className?: string;
}) {
  return (
    <Tag
      className={`rounded-md border border-slate-700 bg-slate-800/60 p-4 ${className}`}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  meta,
  badge,
}: {
  title: ReactNode;
  meta?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-semibold text-slate-100">{title}</h3>
        {meta ? <p className="mt-0.5 text-xs text-slate-400">{meta}</p> : null}
      </div>
      {badge ? <div className="shrink-0">{badge}</div> : null}
    </div>
  );
}
