# Reference-image prompts for Hi3D

## Shared style

Use the fourth RAM image, with exposed chips on a blue or graphite board, as the guide for colors, edge detail and lighting. Use the exact component's reference photos for its shape and hardware layout. Use the subject for each asset below followed by this shared prompt.

```text
Stylized low-poly 3D with clean isometric product styling. Use matte blue and graphite surfaces, crisp color blocks, shallow bevels and soft directional light. Give thin boards visible edge thickness. Keep exposed chips and mechanical parts as simple raised blocks where the real part has them. Show gold edge contacts and pale label details where present.

Preserve the same-SKU silhouette and proportions. Match the side, count, orientation and spacing of ports, sockets, edge contacts, key notches and mounting holes. Keep functional openings visible and physically open. Simplify surface texture and tiny marks. Keep only legible markings from the exact part reference.

Show one complete isolated component in a near-orthographic three-quarter view on a plain light background with even diffuse light. Exclude floor geometry, cast shadows, props, exploded parts, graphic outlines and watermarks.
```

## One asset at a time

1. Start with a bare-board `ram-ddr4` style pilot based on the [Kingston ValueRAM mechanical drawing](https://www.kingston.com/datasheets/KVR32N22S8_8.pdf#page=2). Treat the pilot as a representative DDR4 visual. Check the latch cutouts, connector edge and key notch against the drawing.
2. Generate one GPU and one motherboard in separate jobs. Check the PCIe edge and bracket against the slot and mounting points before working through the rest of the P0 queue.
3. Start Hi3D on General v2.1 Fast at 1536³ with geometry plus texture and PBR off. Use General v2.0 at 1536³ if Fast is unavailable. Check the credit cost shown for your account before each job. Use a clearer reference or fix simple mechanical details in Blender before changing tiers.
4. Export each inspected result as a textured GLB. Save the raw export under `assets/raw/<asset_id>.glb` and use the existing manifest ID for calibration.

| Asset | Subject prefix (append suffix) |
|---|---|
| board-am4 | Generic ATX AM4 motherboard, PGA socket, four DDR4 slots, PCIe x16 slot, M.2 connector, rear IO; based on chosen licensed reference. |
| board-am5 | Generic ATX AM5 motherboard, LGA socket, DDR5 slots, PCIe x16, M.2, rear IO; match chosen reference. |
| cpu-am4 | AM4 square desktop CPU, metal heat spreader and green substrate, bottom reference optional. |
| cpu-am5 | AM5 desktop CPU, distinctive heat spreader, flat land contacts; separate underside view optional. |
| gpu-dual | Mid-range dual-fan desktop graphics card with PCIe gold edge, metal bracket, auxiliary connector as reference. |
| gpu-triple | Long triple-fan GPU, PCIe edge, accurate bracket, connector as reference. |
| ram-ddr4 | Draw one full-size bare-board DDR4 desktop UDIMM based on Kingston ValueRAM KVR32N22S8/8. Use a thin blue PCB, eight low charcoal memory chips in two groups of four, small board markings and one small blank cream sticker clear of the chips. Keep the side latch cutouts, two lower corner holes and the open off-center DDR4 key notch as shown in the Kingston mechanical drawing. Show both gold contact banks and the slight contour of the contact edge. Leave the chips exposed. |
| ram-ddr5 | One full-size Corsair Vengeance DDR5 desktop UDIMM based on CMK32GX5M2B5600C36. Show the heat spreader and both gold contact banks. Place the DDR5 key notch and latch cutouts as shown in the DDR5 reference photo. |
| psu-atx | Rectangular ATX power supply, fan grille and modular connector panel; no loose cables. |
| ssd-m2 | Single M.2 2280 NVMe SSD bare PCB, connector and screw notch. |
| cooler-air | One CPU tower heatsink and attached fan, mounting base visible. |
| case-atx | Empty ATX computer case with open side panel removed, rear expansion slots and PSU bay visible; no installed hardware. |

Use permitted product photos or your own photos as geometry references. For multiview, supply separate views of the same exact part with consistent colors and proportions. Use a near-front view that clearly shows the functional edges. Measure dimensions and attachment points before importing any result into the workbench. Save the reference PNG by asset ID and review usage rights before publishing.
