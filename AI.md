# Agent operating system
## Models and ownership
Kiro: Auto for every task. No premium manual switching. Codex: GPT-6.2 Sol (or GPT-6.2 in installed picker); Medium by default, High for contract/3D/rules/faults/integration, Extra High only for unresolved release blocker if available. Actual model selection is user-controlled in app; a markdown rule cannot force the host model. Optional reviewer agents do not write. Limit to one reviewer when needed; no swarm or nested agents. Do not create agents for trivial tasks.

| Task | Owner | Model/effort |
|---|---|---|
| T00 scaffold | Codex | Medium |
| T01 contracts + fixture strategy | Codex | High |
| T02 catalog / verified data | Kiro Auto | Auto |
| T03 shell | Kiro Auto | Auto |
| T04 rule engine | Codex | High |
| T05 3D interaction | Codex | High |
| T06 hidden faults / state | Codex | High |
| T07 Build UI | Kiro Auto | Auto |
| T08 Repair/Upgrade UI | Kiro Auto | Auto |
| T09 Gemini | Codex | Medium |
| T10 report & polish | Kiro Auto | Auto |
| T11 assets / integration | Codex + human | High |
| T12 deploy | Codex | Medium; High if failing |

## Token/credit discipline
- One task per conversation; attach exact task ID, allowed paths, failure output. Use rg and bounded reads; never read GLB binary, node_modules, .next or entire repo logs. Read targeted docs only. Reuse current contracts; no redundant proposals.
- Short prompts, no repeated full requirements, no giant transcript. Prefer 5-line handoff. No routine multi-agent calls or repeated web searches; use SOURCES.md and version-specific docs only when needed.
- At most two focused attempts per failure, then escalation with smallest reproducer and actual stderr. Never keep retrying failed API/billing calls.
- Check actual Kiro remaining credits in UI. Proposed cap: spend <=60% of remaining on day 1, <=20% day 2, preserve 20% for blockers. Not an estimated bill. Codex limits are separate; use medium where possible.
- Gemini runtime: per job one mission request, up to 3 customer replies, one final feedback request. 300 output tokens each as initial cap; send compact allowed facts and last 2 exchanges only. No calls on render, polling, drag, or every check. Local scripted fallback; never silent fake AI.

## Git lanes
After T01 merge: `git worktree add -b codex/core ../bottleneck-core main` and `git worktree add -b kiro/ui ../bottleneck-ui main`. Open the two worktrees separately. Codex lead merges sequentially after gates; do not run worktrees with conflicting edits on contracts. Kiro UI can use frozen typed fixture adapter while engine develops; fixture must be removed from production path at T11. Kiro owns src/components/ui, src/features, src/app pages (not API), src/data; Codex owns src/domain, src/engine, src/store, src/workbench, src/app/api, config, scripts, shared adapters. Tests follow corresponding lane. Shared docs/STATUS updated only by lead. Merge after checking diffs and clean status; no force/reset. Start next work from latest main; no unreviewed conflict resolution. For a solo developer, sequential tasks in one branch is simpler.

## Escalation and handoff
Record `task, commit, actual failing command, first meaningful error, tried fixes, files, next step`. Do not switch model mid-write; finish or checkpoint, then open next session. Pause if external API fails; complete demo offline. Use reviewer only on high-risk boundaries. Root AGENTS is canonical; AI.md is manual. Kiro steering auto-load only small scoped rules; do not duplicate specs.
