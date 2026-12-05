import type { Catalog } from "../domain/catalog";
import type { Mission, diagnosticEvidence, diagnosticTool, faultTarget, workloadProfile } from "../domain/mission";
import type { ActionErrorCode, CheckResult } from "../domain/result";
import type { Session } from "../domain/session";
import type { z } from "zod";

type ReadonlySnapshot<T> = T extends string | number | boolean | null ? T
  : { readonly [Key in keyof T]: ReadonlySnapshot<T[Key]> };

export type EngineInput = ReadonlySnapshot<{
  catalog: Catalog;
  mission: Mission;
  workloadProfile: z.infer<typeof workloadProfile>;
  session: Session;
}>;

export type EngineResponse<Value> = { ok: true; value: Value } | { ok: false; code: ActionErrorCode };

// Evaluation is deterministic and leaves the input snapshot untouched.
export interface EngineAdapter {
  check(input: EngineInput): EngineResponse<CheckResult>;
  diagnose(input: EngineInput, command: {
    tool: z.infer<typeof diagnosticTool>;
    target: z.infer<typeof faultTarget> | null;
  }): EngineResponse<z.infer<typeof diagnosticEvidence>>;
}
