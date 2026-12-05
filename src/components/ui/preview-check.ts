import { previewAdapter, previewInput } from "../../engine/fixture-adapter";
import type { CheckResult } from "../../domain/result";
import type { Mission } from "../../domain/mission";

// T03 shell preview. The frozen fixture adapter (src/engine/fixture-adapter) returns
// scripted verdicts only for its own preview snapshots, so an edited build can never
// receive a scripted pass. The shell asks it for the mode's preview and shows the
// blocked result, clearly labelled, until the real engine (T04) and store wiring land.
export function previewCheckFor(mode: Mission["mode"]): CheckResult | null {
  const response = previewAdapter.check(previewInput(mode));
  return response.ok ? response.value : null;
}
