import type { ComponentSpec } from "../../domain/catalog";
import { demoBundle } from "../../data";

// Read-only catalog lookups shared across the lab features. Pure presentation: these
// resolve a component ID to its spec or display name and make no compatibility decision.
const SPECS: ReadonlyMap<string, ComponentSpec> =
  new Map(demoBundle.catalog.components.map((part) => [part.id, part]));

export function componentSpec(id: string): ComponentSpec | undefined {
  return SPECS.get(id);
}

export function componentName(id: string): string {
  return SPECS.get(id)?.name ?? id;
}
