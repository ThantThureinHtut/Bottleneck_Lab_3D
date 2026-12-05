import { PageHeader } from "../../components/ui/PageHeader";
import { ComponentCard } from "../../components/ui/ComponentCard";
import { StatePanel } from "../../components/ui/StatePanel";
import { demoBundle } from "../../data";
import { componentKind } from "../../domain/catalog";
import { kindLabel } from "../../components/ui/format";

// Catalog: browse verified and synthetic parts grouped by kind. Prices and workload
// indices are demo/simulated and labelled as such; real specs link to their source.
export default function CatalogPage() {
  const components = demoBundle.catalog.components;
  const groups = componentKind.options
    .map((kind) => ({ kind, parts: components.filter((part) => part.kind === kind) }))
    .filter((group) => group.parts.length > 0);

  if (components.length === 0) {
    return (
      <>
        <PageHeader title="Catalog" />
        <StatePanel
          variant="empty"
          title="No parts in the catalog"
          description="The demo catalog has not loaded any components."
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Catalog"
        description="Every selectable part, with manufacturer sources where the specification is verified. Prices and performance indices are demo values, never manufacturer claims."
      />
      <div className="flex flex-col gap-8">
        {groups.map((group) => (
          <section key={group.kind} aria-labelledby={`cat-${group.kind}`}>
            <h2
              id={`cat-${group.kind}`}
              className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400"
            >
              {kindLabel(group.kind)}
              <span className="ml-2 font-normal text-slate-600">
                {group.parts.length}
              </span>
            </h2>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {group.parts.map((part) => (
                <ComponentCard key={part.id} part={part} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
