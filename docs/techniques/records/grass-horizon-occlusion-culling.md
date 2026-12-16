# Terrain-horizon occlusion culling for instanced grass

**Registry id:** `grass-horizon-occlusion-culling` · **Status:** `rejected` for current Dioramates scope · **Category:** performance-optimization · **Version:**1 · **Updated:**2026-12-16 · **Owner:** lead/R&D.

## Source

`how to make look at how many blades it skips..mp4` (V61), 39.49 s,1080×1920. Contact sheet + full frames at11.52,18.10,27.97 s; details in [P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md). Real-time grass island demo shows HUD HORIZON CULLING ON/OFF and a terrain horizon debug diagram: test blades against the terrain horizon from the view; a compute pass skips grass hidden behind hills. HUD ON at18.10 s:147,691 drawn /269,990 skipped; at27.97 s:61,221 drawn /355,740 skipped. Captions state flat terrain gives no gain. Confirmed captions/HUD; GPU compute mechanism inferred; cost and exact algorithm not verified; audio not transcribed.

## Principle

Occluded ground-cover instances below the terrain horizon need not be drawn. Savings scale with relief, camera pitch, coverage; flat ground saves nothing.

## Dioramates fit and measured rejection

The fixed orthographic World Camera looks over modular flat2m tile caps on a9-type tile kit; live chunk bounds show no hill horizon. Live probes in Studio Chromium on2026-12-16:

- **One habitat Autumn Hollow solo High:** grass29 instances, flowers0, pebbles0; ground scatter **8,352 triangles /1 draw call** vs renderer.info total1,005,078 triangles /826 calls → removing *all* scatter saves at most **0.83% triangles /0.12% calls**. Props dominate.
- **Four connected habitats,36 tiles, High world overview:** adaptive density0.18, raw grass546 instances; drawn grass44+35+10+9 plus tiny flowers/pebbles; ground scatter **31,064 triangles /13 draw calls** vs breakdown3,297,332 triangles /1,212 calls → at most **0.94% triangles /1.07% calls**. Props=**3,058,738 triangles /892 calls**.

Raw probes: [solo](../experiments/data/probe-studio.json), [four](../experiments/data/probe-studio-four.json). No prototype/runtime hook was built because measured headroom ceiling is under1% and the terrain prerequisite is absent. GPU compute/readback/sync cost could exceed saved raster work; horizon margin errors could pop blades. **Decision:** rejected for current Dioramates; revisit only if scatter becomes material or elevated terrain is introduced. Not a verdict against the technique on hilly games. Required skills if revisited: `threejs-visual-validation` and renderer diagnostics; benchmark against matched control first.
