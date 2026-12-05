# Bottleneck Lab 3D | Engineering starter
**Status: planning repository, not a built website.** Start with T00. The included asset validator can run before npm installation. No generated meshes or verified real hardware catalog yet.

## Start on macOS
1. Unzip in your chosen workspace. Open this folder in Codex and Kiro.
2. `cd bottleneck-lab-3d` then `git init -b main`, `git add .`, `git commit -m "chore: lock hackathon blueprint"`.
3. `node --version` (use Node 22 LTS, or another Vercel-supported compatible LTS), `npm --version`, `git --version`.
4. Codex: select GPT-6.2 / Sol, Medium. Paste the T00 prompt in `prompts/START.md`. Do not let Kiro build concurrently until T00 and T01 are committed.
5. Kiro: choose Auto, open the spec `.kiro/specs/bottleneck-mvp/` and execute only the assigned task. Do not run all tasks.
6. Generate Hi3D assets following `assets/HI3D.md` and `assets/queue.csv` in parallel; start with P0.
7. Follow `.kiro/specs/bottleneck-mvp/tasks.md` in dependency order. See `AI.md` for handoff procedure.

## What is in this repo
- `AGENTS.md`: short always-on contract for both agents.
- `AI.md`: model routing, token budget, branch and recovery protocol.
- `.kiro/`: scoped steering and the single authoritative task/spec set.
- `.agents/skills/`: on-demand Codex skills; `.codex/agents/`: optional read-only reviewers.
- `docs/`: architecture, hardware and UX contract, QA, deploy and sources.
- `assets/`: exact generation queue, prompt template, calibration workflow, manifest.
- `scripts/check-assets.mjs`: offline checks for manifest and GLB structure/size.
- `prompts/`: copy-paste start, task and handoff prompts.

No framework dependencies are installed yet; T00 creates and locks them. Do not run npm commands that rely on package.json before T00. All target paths in the architecture are planned until implemented. No zero-bug or FPS guarantee; verify on the actual demo machine.
