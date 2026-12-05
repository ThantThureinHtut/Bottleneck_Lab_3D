import type { Quote } from "../../domain/result";
import { SpecList } from "../../components/ui/PageHeader";
import { formatSen } from "../../components/ui/format";
import { componentName } from "./catalog-lookup";

// The engine's quote, rendered line by line. Retained parts show RM0, purchased
// replacements show their charge, and the totals (parts, labour, total, budget,
// remaining) are read straight from the Quote. Repair and Upgrade charge only purchased
// parts; retained parts are free (docs/DOMAIN.md money rules). Nothing is summed in JSX
// beyond displaying the engine's own figures.
export function QuotePanel({ quote }: { quote: Quote }) {
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Quote</h3>
      <ul className="mb-2 flex flex-col gap-1 text-xs" aria-label="Quote line items">
        {quote.parts.map((line) => (
          <li key={line.instanceId} className="flex justify-between gap-2">
            <span className="text-slate-300">{componentName(line.componentId)}</span>
            {line.charge === "retained" ? (
              <span className="text-slate-500">retained (RM0.00)</span>
            ) : (
              <span className="text-slate-200">{formatSen(line.amountSen)}</span>
            )}
          </li>
        ))}
        {quote.parts.length === 0 ? <li className="text-slate-500">No parts charged.</li> : null}
      </ul>
      <SpecList
        rows={[
          { label: "New parts", value: formatSen(quote.totalSen - quote.labourSen) },
          { label: "Labour", value: formatSen(quote.labourSen) },
          { label: "Total", value: formatSen(quote.totalSen) },
          { label: "Budget", value: formatSen(quote.budgetSen) },
          {
            label: "Remaining",
            value: (
              <span className={quote.remainingSen < 0 ? "text-rose-300" : "text-emerald-300"}>
                {formatSen(quote.remainingSen)}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
