import type { ComponentSpec } from "../../domain/catalog";
import { specRows } from "../../features/build/spec-rows";
import { Card } from "./Card";
import { Badge } from "./Badge";
import { Icon, partIcon } from "./Icon";
import { SpecList } from "./PageHeader";
import { formatSen } from "./format";

export function ComponentCard({ part }: { part: ComponentSpec }) {
  const { provenance } = part;
  return (
    <Card as="li" className="flex flex-col justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="icon-tile"><Icon name={partIcon[part.kind]} /></span>
        <div className="min-w-0">
          <h3 className="text-sm leading-snug font-semibold">{part.name}</h3>
          <p className="mt-1 text-sm text-slate-300">{formatSen(part.priceSen)} <span className="finding-caption">demo price</span></p>
        </div>
      </div>
      <details className="disclosure mt-auto">
        <summary>Specifications <span className="chevron"><Icon name="chevron" size={16} /></span></summary>
        <div className="grid gap-2 px-3 pb-3">
          <SpecList rows={specRows(part)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={provenance.synthetic ? "neutral" : "success"}>{provenance.synthetic ? "Synthetic" : "Verified SKU"}</Badge>
            {!provenance.synthetic && (
              <a href={provenance.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-sky-300 underline underline-offset-2">
                {provenance.sku}
              </a>
            )}
          </div>
        </div>
      </details>
    </Card>
  );
}
