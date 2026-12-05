# Reusable task prompt
Execute [Txx] only from .kiro/specs/bottleneck-mvp/tasks.md. Read AGENTS.md, relevant contract and STATUS. Confirm dependency commits and allowed files. Implement smallest complete solution, no architecture or dependency change, no unassigned files. Run listed acceptance checks and report task, changed paths, actual commands/results, unresolved issue. Stop after completion; do not start next task.

# Recovery prompt
Task [Txx] failed at [command]. Error: [first meaningful stderr]. Already tried: [two attempts max]. Reproduce only this issue, trace real owner and identify root cause. Change smallest relevant code; do not disable tests or rewrite unrelated files. Run focused check, then gate. If blocked by external dependency, report fallback and stop.

# Final verification prompt
Review T11/T12 against docs/QA.md and docs/DEPLOY.md. Run actual full checks and production build. Test all 3 modes including fallback and stale state. Record console/network/performance evidence. Do not claim results you didn't observe; no production deploy until preview passes and owner approves. Clean only your known scratch files.
