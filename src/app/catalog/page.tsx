import { Icon, partIcon } from "../../components/ui/Icon";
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
        description="Explore PC parts, compare specs, and see what fits your build."
      />
      <nav className="catalog-nav" aria-label="Part categories">
        {groups.map(({ kind }) => (
          <a className="ui-button ui-button-secondary" key={kind} href={`#cat-${kind}`}>
            <Icon name={partIcon[kind]} size={16} />{kindLabel(kind)}
          </a>
        ))}
      </nav>
      <div className="grid gap-6">
        {groups.map((group) => (
          <section key={group.kind} aria-labelledby={`cat-${group.kind}`}>
            <h2 id={`cat-${group.kind}`} className="panel-heading mb-3">
              <Icon name={partIcon[group.kind]} size={19} />{kindLabel(group.kind)}
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
