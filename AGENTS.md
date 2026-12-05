# Always-on contract (both coding tools)
Product: Bottleneck Lab 3D, two-day noncommercial hackathon demo. Three modes, one engine/workbench. Build, Repair, Upgrade. No scope expansion without owner approval.

Before editing: read only the current task in `.kiro/specs/bottleneck-mvp/tasks.md`, its relevant contract in `docs/`, and `docs/STATUS.md`. Confirm dependency commits, owned paths, and acceptance checks. Do not regenerate the whole plan. If ambiguity is minor choose the simplest reversible solution; document it. If a contract change is required stop and request lead approval.

- Codex owns engine, contracts, 3D workbench, server AI, integration and release. Kiro Auto owns shell/UI, catalog presentation, missions content, reports. Never edit the other lane without explicit handoff. See AI.md.
- Pure deterministic simulation is authoritative; AI narrates/explains, never controls hardware, price, pass/fail or XP. No fake benchmarks or universal bottleneck percent. All simulated outputs labelled. Real specifications require exact SKU and source; unknown is unknown.
- Separate geometry from specs and installed state. One canvas; snap transforms from reviewed anchors. No physics engine or runtime Hi3D. No WebGL access in SSR. Keep pointer/frame updates outside React state; semantic changes only.
- No secret in client, Git, logs, prompts or screenshots. Gemini key server-only. AI optional; offline fallback always playable. No DB, auth, payment, remote catalog or extra dependencies unless approved.
- No destructive Git, broad rewrites, unrelated formatting, test deletion, hidden test skips, fake success, or cleanup outside your own scratch files. Preserve user changes. Use exact dependencies and one npm lockfile.
- Implement one task; run focused tests, then required gate. If two targeted fixes fail, stop, record repro, escalate. Do not loop installs or retry paid calls blindly.
- Report task ID, changed files, checks actually run, remaining blockers. Update STATUS only after merge by lead. Never mark incomplete work done.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
