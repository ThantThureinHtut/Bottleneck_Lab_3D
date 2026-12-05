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
