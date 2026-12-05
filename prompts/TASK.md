# Reusable task prompt
Execute [Txx] only from .kiro/specs/bottleneck-mvp/tasks.md. Read AGENTS.md, relevant contract and STATUS. Confirm dependency commits and allowed files. Implement smallest complete solution, no architecture or dependency change, no unassigned files. Run listed acceptance checks and report task, changed paths, actual commands/results, unresolved issue. Stop after completion; do not start next task.

# UI shell prompt · T03 only · Kiro Auto

Read AGENTS.md, T03 and docs/UX.md. Build the shared shell and job board using the public selectors and synthetic preview data from T01. Show the three ticket types, empty workspace, installed part placeholders, blocked checks, and a Repair diagnostic clue. Maintain the slot addresses and asset IDs from the contract. Keep hidden faults and witness solutions out of UI props. Preview the workflow without GLBs or network calls. Report tested navigation, keyboard access, and empty/loading/error states. Stop at T03.

# Workbench prompt · T05 only · Codex

Use one client-only workbench with labelled primitive placeholders. Use stable slot and component instance IDs for pointer and keyboard actions. Use T01's asset-boundary conversion for placeholder scale and attachment translation. Keep semantic state in the store and preserve the same interaction when a GLB replaces its placeholder. Verify placement, rejection, cancellation, detach, and fallback. Stop at T05.

# Recovery prompt
Task [Txx] failed at [command]. Error: [first meaningful stderr]. Already tried: [two attempts max]. Reproduce only this issue, trace real owner and identify root cause. Change smallest relevant code; do not disable tests or rewrite unrelated files. Run focused check, then gate. If blocked by external dependency, report fallback and stop.

# Final verification prompt
Review T11/T12 against docs/QA.md and docs/DEPLOY.md. Run actual full checks and production build. Test all 3 modes including fallback and stale state. Record console/network/performance evidence. Do not claim results you didn't observe; no production deploy until preview passes and owner approves. Clean only your known scratch files.
