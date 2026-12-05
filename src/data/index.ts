import { fixtureBundle } from "../domain/fixtures";
import { catalogData } from "./catalog";
import { missions, workloadProfiles, faultTemplates } from "./missions";

// The demo data bundle for T02. Validation is the T01 contract's, not reimplemented
// here: `fixtureBundle.parse` enforces schema shapes, unique IDs, foreign keys, slot
// occupancy and witness-cost arithmetic. The deterministic engine verifies mission
// solvability at integration (T04/T11). Parsing at module load fails fast if the
// authored data drifts from the frozen contracts.
export const demoBundle = fixtureBundle.parse({
  catalog: catalogData,
  missions,
  workloadProfiles,
  faultTemplates,
});

export type DemoBundle = typeof demoBundle;
export { catalogData } from "./catalog";
export { missions, workloadProfiles, faultTemplates } from "./missions";
