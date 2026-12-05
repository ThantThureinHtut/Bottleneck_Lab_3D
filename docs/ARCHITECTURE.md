# Architecture / dependency rules
Modular monolith, single Next.js app; no microservices. Routes `/` (job board), `/lab/[jobId]` (shared workspace), `/catalog`, `/report/[jobId]`. Route names may be revised only before T01 freeze. Client canvas lazily loaded via client component with SSR disabled. Server owns AI route only. No cross-user data.

```mermaid
flowchart TD
  U[Job board / Lab / Report] --> S[Zustand session store]
  W[Three.js workbench] --> S
  S --> D[Pure domain / actions]
  D --> E[Validation / fault / quote / scoring]
  E --> C[Versioned catalog + mission templates]
  W --> A[Local GLB and audio]
  S --> P[Versioned LocalStorage]
  U --> R[Server API /api/coach]
  R --> G[Gemini Flash]
  R --> F[Validated response or scripted fallback]
  F --> U
```

`src/domain`: types/schema + IDs; no React/Three/network. `src/engine`: pure validation, diagnostics, quotes, scoring, mission generation; imports domain only. `src/store`: state/actions + selectors; calls engine, no Three/DOM. `src/workbench`: one Canvas, assets and pointer semantics; emits typed store actions; no business validation except rendering feedback. `src/features`: orchestration and UI; depends on public store API; never duplicates engine. `src/data`: static vetted catalog, missions, assets mapping; no secrets. `src/server`: Gemini adapter and input limits, not imported from client. `src/app/api/coach/route.ts`: validates requests, calls adapter. `public/models`: self-contained versioned GLBs; `public/audio`: licensed click. `tests`: domain unit + e2e.

## State flow
Job accept -> inspect requirements -> edit (power off) -> submit Check -> immutable result for revision -> report -> complete once. Repair: power on -> POST -> inspect/test -> power off -> fix -> power on -> verify -> report. Upgrade baseline captured at job start. Each action increments `revision` for meaningful edits; check result stores revision. Mutations invalidate result; reject delayed result if jobId/revision/requestId differs. XP idempotency key = job instance ID, not template ID. Persist only versioned serializable domain data, not 3D objects or AI promises. Reset creates fresh instance and cancels in-flight work. Browser localStorage can be tampered with; no secure exam claim.

## Freeze after T01
Public TypeScript interfaces and action names in domain are the source of truth. Additive changes only with lead approval, tests and migration note. No dual stores, duplicated compatibility calculators or implicit effect loops. Reuse one slot graph, one asset loader and one result renderer.
