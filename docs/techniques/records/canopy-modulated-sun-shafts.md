# Canopy/cloud-modulated sun shafts from directional light visibility

**Registry id:** `canopy-modulated-sun-shafts` · **Status:** `trial` · **Category:** lighting-shadows-ao · **Version:** 4 · **Updated:** 2026-12-19 · **Owner:** lead with rendering/VFX.

## Source evidence

`A few of you asked how the sun rays in NOSTRA work, so this time I explain them completely.Every.mp4` (V52), 72.64 s, 720×1280. Contact sheet and full frames at 10.70, 21.19, 27.24, 28.13, 33.29, 34.50, 40.83, 45.40, 51.45, 57.51 and 63.56 s; see the [P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md). The top-down illustrated forest shows warm soft shafts threading through pine canopies, with time-lapse stamps 14:20 and 17:51 showing changed direction and coverage. Readable caption fragments include FROM THE SUN, CLOUDS 4× SPEED, DUST ONLY / AROUND IT, DRIFT THE FASTEST and ALL OF THIS RUNS. At 27.24 s a split view shows the lit forest above a dark/gold light-coverage buffer. At 21.19 s the NeoEngine_FieldAtmosphere.js excerpt shows a 32-step march `wp - uM.xy*t`, height `hAt(...)-t/uM.z`, max accumulation, `uOcc`/`uMapPx` and `shCloud(wp)`; its exact role in the final rays is not shown end to end. **Confirmed:** visible frames/captions/code excerpt. **Inferred:** directional visibility/occlusion and cloud gaps form the shafts, with dust revealed mainly in lit volumes. **Not verified:** full pipeline, GPU cost, narration (audio not transcribed). No code was copied. Source unchanged in the local study cache; reused as study material only.

## Principle

Make shafts caused by geometry visible in warm air: gaps become soft overlapping beams, cloud cover opens and closes light, and suspended motes reveal the volume.

## Shared 3D shadow-map trial, version 4

An invisible time-driven orbit supplies one directional key for the entire world, with an independent moon state at night. The current path integrates sun visibility through bounded habitat volumes against the PCF comparison depth map and terminates at opaque scene depth. Geometry or existing light-space proxies determine the gaps. The shared cloud field shapes both the surface lighting and the volume. Profiles are under the environment atmosphere section and connected habitats resolve their source scene IDs. Quality follows the existing graphics tiers. The launch harness covers the actual Electron canvas and preserves existing coverage for desktop capture.

See [ADR 0073](../../../bible/decisions/0073-shadow-map-atmospheric-sunlight.md) and the [Electron QA report](../../production/QA/ATMOSPHERIC-SUNLIGHT.md). The version 3 record below describes the historical renderer.

## Historical Forest Glade trial, version 3 — silken rays (2026-12-18)

The shared renderer draws one depth-tested instanced batch of ribbons from authored apertures anchored to resolved canopy bounds. Each ribbon is a single quad whose fragment profile layers a wide breath of warm mist, a softer inner veil, a diffuse luminous heart and two thin silk strands. Strands drift slowly along the length and breathe in brightness. A warm amber root (`glade_ray_gold`) dissolves into pale champagne (`glade_ray_champagne`). Optional `shimmer` and `sway` deform brightness and tip position continuously with fixed-time uniforms; no CPU particle allocation or per-frame geometry update is needed.

Forest Glade authors five lanes at two horizontal levels inside the crown: two airy upper streams beside the right of the sakura, and three grounded golden lanes descending through the lower canopy onto the bush, right meadow and foreground clearing. Grounded lanes may use offsets beyond one crown radius as deliberate painted light spill. Optional `motes`: eight emissive analytic points per beam (40 total, one draw call) ride inside the same ribbon profile, fade at both ends, drift slowly along the sun direction and twinkle. They exist only inside lit ribbons, dim with cloud shade and cast no shadows. They are not particles simulating true dust dynamics.

The sun sets direction and intensity. Shared cloud shadows now shade each ribbon fragment and each mote position against the same field used for ground shadows. Heavy rain or snow and night hide both batches. The custom blend is still additive proportional to destination alpha: RGB adds with `DstAlpha, One`, alpha writes nothing with `Zero, One`, so transparent desktop pixels remain transparent. Only Forest Glade opts in (solo habitats); connected worlds omit it.

### Parameters

All values live in `content/scenes/forest-glade.json → scene.atmosphere.sunShafts` and are validated by the [scene schema](../../../schemas/scene.schema.json):

| Field | Meaning | Forest Glade |
| --- | --- | --- |
| `color`, `tipColor`, `strength` | Warm root/tip palette refs; overall brightness per unit direct sunlight | `glade_ray_gold`, `glade_ray_champagne`, `0.12` |
| `maxLength`, `canopyHeight` | Reach in metres; default aperture height through canopy bounds | `4.8`, `0.62` |
| `shimmer`, `sway` | Brightness breathing depth 0..1; tip sway in metres 0..0.35 | `0.6`, `0.085` |
| `beams[]` | `offset` cross-sun in radii (−1.8..1.8), `width` tip half-width in radii, `gain`, optional `reach` and per-beam `height` | two airy at heights 0.64/0.62, three grounded at 0.35/0.35/0.34 |
| `motes` | Optional `perBeam` 0..16, largest `size` in metres, `brightness`, optional colour ref | 8 per beam, maximum 0.125 m, brightness 1.45, `glade_ray_mote` |

Omitting the new optional fields leaves a static, single-draw, single-tint ribbon batch without motes; it is compatible schema-wise but still uses the v3 layered shading and is not pixel-identical to the old v2 look. Setting `strength` to zero removes the effect.

## Evidence

- [Native Electron QA report](../../../docs/production/QA/ART-GLADE-SUN-RAYS.md) and [raw result JSON](../../../reports/production/art-glade/sun-rays-polish/result.json)
- Before refinement on prior main, 960×720 sky mode: [golden](../../../reports/production/art-glade/sun-rays-polish/before/studio-golden.png) · [afternoon](../../../reports/production/art-glade/sun-rays-polish/before/studio-afternoon.png) · [morning](../../../reports/production/art-glade/sun-rays-polish/before/studio-morning.png)
- Refined sky-backdrop frames: [golden](../../../reports/production/art-glade/sun-rays-polish/studio/golden.png) · [afternoon](../../../reports/production/art-glade/sun-rays-polish/studio/afternoon.png) · [morning](../../../reports/production/art-glade/sun-rays-polish/studio/morning.png) · [sunset](../../../reports/production/art-glade/sun-rays-polish/studio/sunset.png)
- Transparent desktop frames (raw RGBA): [golden](../../../reports/production/art-glade/sun-rays-polish/desktop/golden.png) · [golden shafts off](../../../reports/production/art-glade/sun-rays-polish/desktop/golden-off.png) · [afternoon](../../../reports/production/art-glade/sun-rays-polish/desktop/afternoon.png) · [morning](../../../reports/production/art-glade/sun-rays-polish/desktop/morning.png)
- [Tool: `tools/evidence/sun-shafts-e2e.mjs`](../../../tools/evidence/sun-shafts-e2e.mjs) · [Regression tests](../../../tests/sunShafts.test.ts)

### Measured on the native shared renderer (Electron 45.7.0, High, Max 960×720, local machine)

| Check | Result |
| --- | --- |
| Draws when lit (transparent desktop) | **2 added**: ribbons 1 batch / 5 instances / 10 triangles; motes 1 batch / 40 points |
| Night and heavy rain | **0 added draws, 0 changed pixels** |
| Desktop alpha across eight states | **0 changed alpha pixels**; clear pixels unchanged at ~547.6k |
| Golden-hour contribution vs same-frame shafts-off | **23,123 changed pixels**, **21,336 warm-dominant**, mean lift RGB (35.5, 25.4, 15.0), peak channel lift 171/255; 111 highlights pushed past 253 |
| Other lit phases | morning 6,930 changed / peak 124; noon 8,651 / peak 161; afternoon 13,468 / peak 136; sunset 20,306 / peak 100 |
| Moving cloud cover at golden hour | peak lift falls **171 → 69**, rays remain visible over 20,412 pixels |
| Temporal smoothness, 30 consecutive frames at 60 Hz | ribbons only: max per-frame channel delta **6/255**, mean abs ~1/255; with motes: max **25/255**; 4 s endpoint changes 23,884 pixels — motion present, no per-frame full-swing jump |
| Steady-state High sample, 180 frames/hour | noon 60.02 fps, GPU P50/P95 5.486/6.040 ms, 158 calls; golden hour 60.03 fps, GPU P50/P95 5.838/7.151 ms, 160 calls. Short sanity sample only (run-to-run GPU spread observed), not an A/B claim |

**Interpretation.** The v2 baseline's narrow hard highlight had only 8,395 changed pixels at Standard desktop golden hour (max lift 101) and read white at the core. v3 spreads the light into a much broader soft footprint with warm-dominant lift across five lanes, adds visible slow motes and holds gentle per-frame motion. All ratings are technical evidence and agent visual review; there is no human art approval.

## Limitations and next gates

- Authored lanes approximate gaps in a toy canopy; there is no height-field visibility, per-leaf occlusion or volume self-shadowing. Upper airy ribbons rely on opaque sky-backdrop or other coverage and are absent over transparent pixels by design; the transparent desktop is carried by grounded lanes and motes.
- Motes are stylised emissive terms inside the analytic ribbon envelope, not a dust simulation or real light. Shader motion is continuous and deterministic, but reduced-motion coupling is not yet implemented.
- Trial/provisional art only. Short native performance sample on one GPU/DPR does not substitute for a formal alternating A/B benchmark, other hardware, low-tier or long soak evidence. Human visual approval is required before any promotion or validated status.
- The earlier review-queue candidate remains the historical v2 snapshot; the refined look is working-candidate content on the task branch until integrated.

[ADR 0062](../../../bible/decisions/0062-silken-sun-rays.md) · [original ADR 0061](../../../bible/decisions/0061-forest-glade-sun-shafts.md)
