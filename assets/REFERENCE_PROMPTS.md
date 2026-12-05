# Reference-image generation prompts (not Hi3D API text prompts)
Use one object per image. Common suffix: "Single isolated real-world PC component, clean neutral studio background, three-quarter orthographic product view, even diffuse light, realistic materials, no shadows attached to floor, no hands, no packaging, no text overlays, no exploded pieces, entire object visible, true proportions, clear connector edge. Do not invent ports."

| Asset | Subject prefix (append suffix) |
|---|---|
| board-am4 | Generic ATX AM4 motherboard, PGA socket, four DDR4 slots, PCIe x16 slot, M.2 connector, rear IO; based on chosen licensed reference. |
| board-am5 | Generic ATX AM5 motherboard, LGA socket, DDR5 slots, PCIe x16, M.2, rear IO; match chosen reference. |
| cpu-am4 | AM4 square desktop CPU, metal heat spreader and green substrate, bottom reference optional. |
| cpu-am5 | AM5 desktop CPU, distinctive heat spreader, flat land contacts; separate underside view optional. |
| gpu-dual | Mid-range dual-fan desktop graphics card with PCIe gold edge, metal bracket, auxiliary connector as reference. |
| gpu-triple | Long triple-fan GPU, PCIe edge, accurate bracket, connector as reference. |
| ram-ddr4 / ram-ddr5 | One full length desktop DIMM, keyed notch and edge contacts visible, accurate reference. |
| psu-atx | Rectangular ATX power supply, fan grille and modular connector panel; no loose cables. |
| ssd-m2 | Single M.2 2280 NVMe SSD bare PCB, connector and screw notch. |
| cooler-air | One CPU tower heatsink and attached fan, mounting base visible. |
| case-atx | Empty ATX computer case with open side panel removed, rear expansion slots and PSU bay visible; no installed hardware. |

For P1 exact product meshes, use licensed manufacturer/user photo rather than asking AI to invent exact branding. Use same lighting/angle and multiple supported views only if Hi3D accepts them. Do not assume AI dimensions are accurate. Save reference PNG by queue ID. Raw source stays local; model license reviewed before publish.
