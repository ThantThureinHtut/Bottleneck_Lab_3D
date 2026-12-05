# T11 GLB calibration

The 13 unedited Hi3D downloads are in `assets/raw/`. Ten measured workbench models are in `public/models/`. They total 7,352,048 bytes (7.01 MiB), including 5,662,596 bytes (5.40 MiB) of P0 assets. Embedded textures are 1024 × 1024. These models use representative geometry calibrated in metres. The catalog supplies compatibility and electrical specifications.

| Final asset | Export suffix | Measured local bounds X × Y × Z (mm) | Triangles | Bytes |
|---|---:|---:|---:|---:|
| `board-am4` | 222533 | 244.216 × 305.196 × 64.059 | 22,490 | 673,236 |
| `cpu-am4` | 231145 | 39.996 × 40 × 6.256 | 13,950 | 808,568 |
| `gpu-dual` | 233001 | 235 × 120 × 44 | 16,876 | 712,000 |
| `gpu-triple` | 231501 | 300 × 125 × 50 | 16,690 | 858,324 |
| `psu-atx` | 234312 | 150 × 86 × 140 | 16,924 | 645,108 |
| `ssd-m2` | 232844 | 79.987 × 22 × 2.364 | 9,980 | 512,276 |
| `cooler-air` | 230021 | 80 × 120 × 158 | 18,930 | 813,804 |
| `case-atx` | 224218 | 210 × 475 × 424 | 21,996 | 639,280 |
| `gpu-rtx4060` | 235008 | 199 × 120 × 41.04 | 20,822 | 839,896 |
| `board-lga1700` | 234332 | 244 × 305 × 41.446 | 16,850 | 849,556 |

## Mount measurements

The [manifest](manifest.json) records the measured attachment poses in glTF-local metres and XYZW quaternions. Orthographic previews and surface intersections were used to identify the CPU socket, DIMM channel, PCIe contacts, M.2 connector, cooler contact plate, motherboard tray and PSU bay. The right-side workbench view shows the open chassis and a cutaway exposing the PSU. The case tray has a 6.5 mm standoff offset from the sampled tray surface.

The AM4 board comes from the MSI B550-A PRO export and the CPU from the Ryzen 5 5600 export. They represent the AM4 platform in the workbench. The logical M.2 slot is shown at the visible lower connector of this board mesh. The dual-fan GeForce visual represents the RTX 3060 during Upgrade. The RTX 4060 uses the supplied Ventus export. The remaining Radeon RX 6600 view is schematic. Reference layouts and scale targets came from the catalog and manufacturer documents. [MSI B550-A PRO manual](https://download.msi.com/archive/mnu_exe/mb/B550-APRO_EN.pdf) · [MSI RTX 4060 dimensions](https://www.msi.com/Graphics-Card/GeForce-RTX-4060-VENTUS-2X-BLACK-8G-OC/Specification) · [Corsair RM650e dimensions](https://www.corsair.com/ww/cf/explorer/diy-builder/power-supply-units/corsair-rme-series-2025/) · [WD Blue SN580 dimensions](https://documents.sandisk.com/content/dam/asset-library/en_us/assets/public/western-digital/product/internal-drives/wd-blue-ssd/product-brief-wd-blue-sn580-nvme-ssd.pdf)

## Environment lighting (added 2026-12-06)

The single workbench canvas now applies a shared image-based environment on top of the existing hemisphere and two directional lights. The map is Poly Haven's CC0 "Studio Small 08" 1k HDRI (`public/env/studio_small_08_1k.hdr`, 1,508,872 bytes, verified md5 `de3ba64222895aca876b1d1c2e0cf81a`). It is loaded once with `RGBELoader`, prefiltered through `PMREMGenerator`, applied as `scene.environment` at `environmentIntensity` 0.55, and disposed on unmount (`src/workbench/environment.tsx`). The charcoal `scene.background` is unchanged, and the analytic light intensities were eased down (hemisphere 2.4→1.9, key 3→2.4, fill 2→1.6) to keep exposure balanced. CC0 requires no attribution; see docs/SOURCES.md. This adds no geometry and no per-frame cost. A 30-second Chromium orbit on the Apple M1 ANGLE Metal backend with the HDRI active measured median 59.88 FPS, p95 frame time 17.7 ms, maximum frame gap 17.8 ms, zero idle redraw frames, and a 1,153 ms workbench-ready time; the browser logged zero console errors and zero 404s.

The Z790 is calibrated as a standalone visual for the existing optional manifest entry. The unconfirmed blue motherboard, alternate SSD and Intel i9-12900K are preserved as raw exports. The AM5 motherboard, AM5 CPU, DDR4 and DDR5 P0 models are still pending and use clearly marked schematic geometry. The workbench and GLBs display Hi3D credit. Public use depends on the project owner's Hi3D plan and source permissions. [Hi3D terms](https://www.hi3d.ai/legal/terms-of-use.html)

## Verification

- `npm run check` passed lint, type checking, 130 unit and integration tests, draft asset validation and the production build on Node 24.14.1. The integration tests check mount alignment in all three modes, valid Build, invalid socket, low PSU, budget, Upgrade and ten resets. Existing tests also cover two-fault Repair and offline AI.
- Three.js parsed all ten GLBs and their embedded images decoded. Geometry bounds matched the manifest. The built Next.js router returned HTTP 200 and matching bytes for all ten GLBs in an in-process test. Build, Repair and Upgrade routes also returned HTTP 200. Offline renders showed the fitted case, board, CPU, GPU, SSD, cooler and PSU.
- `node scripts/check-assets.mjs --strict` failed on the four pending P0 assets.
- `npm run test:e2e` stopped before running tests. Next.js could not bind to `127.0.0.1:3100` in this session (`listen EPERM`). Browser console, live WebGL timing, pointer and touch interaction, and browser resource use across resets remain unmeasured.

### Demo laptop failure follow-up — 6 December 2026 (Malaysia)

The original `test-results/t11-demo-laptop.json` recorded four passes and three failures. Keyboard Build, invalid socket, budget, and touch installation passed. The Repair test reached handover and then found 11 workbenches after 10 resets. Upgrade reached the simulated workload target and then showed “Coach unavailable.” Repair orbit drew 432 frames in 30.424 seconds, with median 19.97 FPS, p95 frame time 133.3 ms, and zero idle draw frames. The browser reported no console errors or 404s during that orbit. Five GLBs loaded with 3,450,364 decoded bytes and 2,959,308 transfer bytes. Their recorded loading times ranged from 26.9 to 41.1 ms.

The fix keeps the canvas and its model cache mounted during job resets. The coach checks the browser origin against the incoming HTTP host, which can differ from the hostname in Next.js's internal route URL. The workbench now renders at DPR 1 with MSAA disabled. The orbit test drives input at browser frame cadence after a two-second warmup, records the graphics backend, and keeps the 45 FPS median, 33 ms p95, and zero-idle-frame targets.

- On Node 24.14.1, lint, typecheck, all 141 unit and integration tests, draft asset validation, and the production build passed. The engine tests include the simulated low-PSU case (300 W available, 319 W required), both Repair faults, Upgrade, and save/reset behavior.
- The rebuilt production router returned HTTP 200 with matching bytes for all ten calibrated GLBs (7,352,048 bytes) in-process. All three lab routes returned HTTP 200. The customer and mentor returned HTTP 200 with scripted offline replies for `http://127.0.0.1:3100`. A different origin returned HTTP 403.
- Strict validation still fails for `board-am5`, `cpu-am5`, `ram-ddr4`, and `ram-ddr5`. The new Playwright run stopped at `listen EPERM` before running any tests. Updated laptop FPS, browser console and network results, and canvas reuse across ten resets still need a browser run.

### T11 workbench usability retest — 6 December 2026 (Malaysia)

The workbench now has a searchable, scrollable part list, readable slot names, and a shorter view with larger controls on touch screens. The install control selects the slot automatically when one open slot matches the part type. The engine still checks sockets and all other compatibility rules against catalog data. The page accepts wheel and vertical touch scrolling over the canvas. The camera has its own zoom buttons and a reset button.

Changed files are `src/workbench/Workbench.tsx`, `src/workbench/viewport.tsx`, `src/workbench/workbench.module.css`, `tests/e2e/t11-demo.spec.ts`, `tests/e2e/t11-performance.spec.ts`, `tests/workbench-fixture/workbench.spec.ts`, and this record.

- `npm run check` passed on Node 24.14.1, including lint, typecheck, 141 unit and integration tests, draft asset validation, and a production build. The low-PSU integration test blocked the Build with 300 W available and 319 W required.
- `npm run test:e2e -- --reporter=line,json --workers=1 --output=test-results/t11-ui-verified-runs` passed all seven tests. The browser completed the RM 3,412 Build, rejected the invalid AM4 socket attempt and an over-budget build, repaired both faults, upgraded graphics memory, and received local scripted customer and mentor replies. Keyboard install, a real touch scroll gesture, tap-to-install, and refresh persistence passed. The production job board served `/favicon.ico` with HTTP 200. The normal browser flows logged zero console errors and zero HTTP 404s. [Playwright report](../test-results/t11-ui-verified.json)
- The focused Playwright workbench suite passed six tests covering mouse drag, cancel, undo, camera reset, WebGL context loss, and missing-model fallback. The Repair browser test preserved the original canvas across ten resets. A separate Chromium probe counted 30 live buffers, 13 textures, 5 programs, 8 vertex arrays, 3 framebuffers, and 0 renderbuffers before and after each reset. All three labs fit the checked 1280 px desktop and 390 px mobile layouts without horizontal overflow. [Browser probe](../test-results/t11-ui-probe.json) · [Desktop repair](../test-results/t11-ui-desktop-repair.png) · [Mobile build](../test-results/t11-ui-mobile-build.png)
- Three.js parsed all ten shipping GLBs and matched their measured geometry bounds to the table above. Mount and target transforms aligned in the three integration tests. Local production HTTP responses matched all ten files byte-for-byte, totaling 7,352,048 bytes. Strict validation failed because `board-am5`, `cpu-am5`, `ram-ddr4`, and `ram-ddr5` remain pending and the app shows labelled schematic models for them.
- Headed Playwright Chromium on the Apple M1 used the ANGLE Metal renderer with a 596 × 345 canvas. A 30.016-second Repair orbit drew 1,801 frames. Median FPS was 59.88, average draw rate was 60.00 FPS, p95 frame time was 17.6 ms, and the largest interval between draws was 18.1 ms. The test recorded draws in all 30 one-second buckets and zero idle draws. The workbench was ready after 1,355.3 ms. Its five GLBs took 69.8–86.4 ms each on loopback, with 3,450,364 decoded bytes and 2,959,308 transfer bytes. [WebGL and asset measurements](../test-results/t11-ui-verified.json)

### Clearer graphics, slower controls and live Gemini — 6 December 2026

The workbench uses antialiasing, a pixel ratio capped at 1.5, a brighter background, hemisphere lighting and two directional lights. Inspect a component opens a labelled close-up with the other parts hidden. Show all parts restores the assembly view. Hide case exposes the interior, and Expand view opens a fullscreen inspection view. Rotation speed is 0.35 with damping 0.14. Zoom, inspection and reset ease toward their camera positions. Reduced-motion preference disables easing and damping.

The drop target accepts a valid part within 38 screen pixels of its attachment marker. Its preview moves to the reviewed attachment transform and the committed part eases into place over 300 ms. Compatibility still comes from the catalog and reducer. Only markers for the selected part type are visible in the production scene. The six focused browser tests passed, including an actual drag released 24 pixels away from the target, cancellation, wrong and occupied slots, pointer capture, sound after commit, camera reset, and fallback after context loss.

The supplied Gemini key is saved in ignored, mode-600 `.env.local`. The key and local access token were absent from all 34 files checked in `.next/static`. Local Gemini access uses the existing separate demo token. The tester enters `DEMO_AI_TOKEN` from `.env.local` under Local Gemini access. The UI keeps it in memory. Hear customer brief requests mission narration, Ask customer sends a question, and Explain Check result sends the engine-verified submission.

Google's model-list endpoint returned HTTP 200 and included `gemini-3.6-flash`. The first generation attempt exposed Google's minimum 10-second transport deadline. The SDK transport now uses 10 seconds while the route retains its 8-second abort signal and one-attempt limit. A live browser test then received a real Gemini mission brief and customer answer with HTTP 200 and `source: gemini`. Feedback returned HTTP 200 with `source: local` and `reason: quota`. The game showed its scripted explanation of the 11 blockers in the empty Build. Live calls stopped after that quota response. [Live Gemini responses](../test-results/t11-live-gemini.json)

The live customer answer used a dollar sign for the correct numerical budget. The shared instruction now explicitly requires RM and explains conversion from sen. That instruction passed the local checks. Another live currency check remains unverified after the quota response. The engine's displayed RM budget remains authoritative.

Other changed files for this follow-up include `src/features/shared/CoachPanel.tsx`, `src/server/coach/google.ts`, `src/server/coach/copy.ts`, and `tests/t09-google-sdk.test.ts`. The workbench and browser tests listed in the previous record also changed. `npm run check` passed lint, typecheck, 141 tests, draft assets and build on Node 24.14.1. Strict assets still fails for the same four pending P0 models. [Lit assembly](../test-results/t11-clear-case.png) · [Isolated GPU](../test-results/t11-clear-gpu.png)

The final production E2E run passed seven tests in 55.6 seconds, including switching between isolated GPU and PSU inspection, both Repair faults, ten resets, Build, budget/socket rejection, Upgrade, offline coaching, touch scrolling and keyboard installation. On the M1's ANGLE Metal backend, the Retina context rendered at 894 × 518 pixels with antialiasing enabled. The 30.0165-second orbit drew 1,804 frames, with median 59.88 FPS, average 60.10 draws/second, p95 interval 17.7 ms and maximum interval 33.4 ms. All 30 seconds had recorded draws. After two seconds for damping to settle, idle draws were zero. The workbench was ready in 970.8 ms and the five GLBs took 37.2–88.0 ms each on loopback. The run logged zero console errors and 404s. [Final production measurements](../test-results/t11-clear-smooth-final.json)

A subsequent fullscreen check found that synthetic Escape did not trigger the browser's native exit. The app now handles Escape explicitly and labels the fullscreen button Close expanded view. After this change, `npm run check` passed again and all four production mission tests passed in 22.6 seconds, including fullscreen entry and keyboard exit. [Camera exit regression](../test-results/t11-camera-exit.json)
