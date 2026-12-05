# Paste into Codex first (GPT-6.2 Medium)
Read AGENTS.md, AI.md, task T00 in .kiro/specs/bottleneck-mvp/tasks.md and docs/DEPLOY.md. Implement T00 only. Preserve all existing instructions/assets. Check installed Node/npm and compatible dependency versions before installing. Use the smallest Next.js scaffold, strict TypeScript, lockfile and scripts as specified. Run the actual gate commands. Do not implement game features, deploy, or change another project. Report changed paths, results and blockers in <=10 lines. Stop at T00; I will assign T01 separately.

# Next: Codex GPT-6.2 High
Implement T01 only using AGENTS.md, docs/DOMAIN.md and docs/ARCHITECTURE.md. Freeze typed public contracts and fixture adapter; do not implement UI or add scope. Tests and evidence before handoff. Stop after T01.

# Kiro Auto after T01
Read AGENTS.md and only your assigned task in .kiro/specs/bottleneck-mvp/tasks.md. Use Auto. Follow the frozen domain adapter, own only assigned paths, use the relevant steering rule. Do not run all spec tasks or modify engine/config. Run focused checks, report evidence and stop. First assign T02 or T03 separately.
