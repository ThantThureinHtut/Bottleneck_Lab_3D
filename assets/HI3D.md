# Hi3D asset operator guide (human owns generation)
Do not block coding while generating. T05 uses primitive placeholders with same logical slot graph. Start P0, stop after one asset per category if time/credits limited; P1 only after gates. Queue includes proposed subjects, not verified SKU specs. Prefer licensed reference images or own photos; record permission, origin and exact SKU. Generic visual asset may represent multiple SKUs but label as representative, never claim exact mesh.

## Manual route (recommended, no API setup)
Open https://www.hi3d.ai/ or https://platform.hi3d.ai/ and sign in. Use Image to 3D, upload one clean image (or supported multi-view if available). Choose textured GLB output and economical settings based on account credit cost. Generate one motherboard and GPU first, download, inspect before spending on batch. If UI doesn't offer a text prompt, create the reference image first using REFERENCE_PROMPTS.md; Hi3D image input is the source. Export downloaded GLB to `assets/raw/<asset_id>.glb`. No automated batch generation without credit approval. Do not store keys in repo.

## Optional API route (only if you have credits and keys)
Official quickstart: https://docs.hi3d.ai/en/api/getting-started/quickstart . No fictional `hi3d generate` CLI. Commands below use curl + jq, run from root. `brew install jq` if absent. Set credentials in current shell securely (macOS zsh `read -rs 'HI3D_ACCESS_KEY?Access key: '; export HI3D_ACCESS_KEY` similarly secret; do not echo). Use official dashboard and confirm credit cost before submit. The example high-quality profile in docs costs 45 credits; choose manually if budget lower.

```sh
mkdir -p assets/raw assets/references
# put reference at assets/references/gpu-dual.png first
export HI3D_TOKEN=$(curl -fsS -X POST 'https://api.hitem3d.ai/open-api/v1/auth/token' -u "$HI3D_ACCESS_KEY:$HI3D_SECRET_KEY" -H 'Content-Type: application/json' | jq -er 'select((.code|tostring)=="200") | .data.accessToken')
# ONE paid request, do not repeat on timeout without checking task history
curl -fsS -X POST 'https://api.hitem3d.ai/open-api/v1/submit-task' -H "Authorization: Bearer $HI3D_TOKEN" -F 'images=@assets/references/gpu-dual.png' -F 'request_type=3' -F 'model=hi3dv3.0' -F 'resolution=2048quality' -F 'format=2' -F 'pbr=1' > assets/gpu-dual.task.json
export HI3D_TASK_ID=$(jq -er 'select((.code|tostring)=="200") | .data.task_id' assets/gpu-dual.task.json)
# repeat query manually every several seconds while processing; no new submit
curl -fsS -G 'https://api.hitem3d.ai/open-api/v1/query-task' -H "Authorization: Bearer $HI3D_TOKEN" --data-urlencode "task_id=$HI3D_TASK_ID" > assets/gpu-dual.result.task.json
jq -r '.data.state' assets/gpu-dual.result.task.json
# only on success, download before result URL expires
export HI3D_RESULT_URL=$(jq -er 'select((.code|tostring)=="200" and .data.state=="success") | .data.url' assets/gpu-dual.result.task.json)
curl -fsSL "$HI3D_RESULT_URL" -o assets/raw/gpu-dual.glb
unset HI3D_TOKEN HI3D_ACCESS_KEY HI3D_SECRET_KEY HI3D_RESULT_URL HI3D_TASK_ID
```
If state failed inspect message; if local timeout query original ID or task history, never blindly resubmit. No API use during gameplay. These commands have not been run with your credentials.

## Blender calibration (critical)
1. Import raw GLB. Remove platform/background/fused stray geometry; keep one component. Confirm use rights. Set real dimensions from verified SKU or documented representative geometry. Blender Z-up -> glTF Y-up export; check after import in Three.js. Use meters in scene, mm in catalog. Apply rotation/scale; never arbitrary scale mismatch. Use target orientation consistent with board coordinate system, not camera view.
2. Reduce mesh while preserving connectors, use single/few materials, bake or resize textures to <=1024 where sensible. Target 1.5 MiB, max 3 MiB; use glTF compression only if loader configured/tested. Export GLB with selected objects and embedded textures. Avoid exporting cameras/lights. Save versioned final path `public/models/<id>.v1.glb` (increment version on change).
3. In asset preview inspect geometry and coordinates. Define `mount` transform for each insertable component and named slot transforms on motherboard/case in manifest, in glTF local coordinates [x,y,z], quaternion [x,y,z,w]. Board slots CPU, DIMM(s), PCIe x16, M.2, etc. Case slots motherboard, PSU. Mark only physically relevant anchors. Do NOT invent numeric positions: measure in Blender/preview and test. Compute target world = slot world * inverse(part mount local), then convert to current parent local; interpolate translation and quaternion to target. Keep scale consistent; no negative scale. Test each pair, rotate camera, snap, detach, repeat. Cables can be simple authored geometry and logical connection nodes; no need Hi3D cable mesh.
4. Edit manifest status `ready`, source/reference/license, dimensions and anchors only after visual inspection. Run `node scripts/check-assets.mjs`; before release `node scripts/check-assets.mjs --strict`. Validator checks structure/bytes/basic metadata, not visual correctness or actual triangle counts; manual alignment and runtime metrics required. If P0 missing, show explicit primitive fallback; strict gate fails until required P0 approved or lead records reduced P0 scope. Keep raw files ignored; commit optimized GLB only. Do not substitute generated shape for verified electrical spec.
