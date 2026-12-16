# Procedural caustic light network in the existing water shader

**Registry id:** `procedural-caustic-light-network` · **Status on archived R&D branch:** `trial` (experimental, isolated, provisional) · **Final main registry status:** `studied` — archived-research knowledge only, no implementation in the active main runtime · **Category:** water-wind-vfx · **Version:** 1 · **Updated:** 2026-12-16 · **Owner:** lead; original run on the now-retired `research/technique-rnd` branch (code preserved only in the verified recovery bundle).

## Source evidence

- **File:** `Fake underwater caustics in blender_mp4.mp4` (V58), game-learning/technic, 34.56 s, 720×1280, SHA-256 in [video-index.json](../../../reports/learning/technic/video-index.json). Observed from contact sheet and full frames at 10.40, 12.96, 18.72, 21.60, 25.20 s (more in [analysis](../analyses/2026-12-16-p0-p1-rendering-water.md)).
- **Observed:** Blender clay/final underwater scene; Image Texture `caustic_01.jpg` → Emission strength1.000 → Light Output; Mapping Generated coordinates scale3.2→2.5, locationY animated 0→0.583m; projected bright web scrolls over architecture/plants. Source looked up the texture in a web image search; its licence is unknown.
- **Confirmed / inferred / not verified:** UI/nodes/projection confirmed; fake scrolling lamp gobo inferred; full engine/cost/licence not verified. Audio not transcribed.

## Principle and Dioramates adaptation

Projected moving light gives surfaces a readable animated "wet light" network without simulating optics. Dioramates is a true 3D orthographic cozy diorama with opaque-looking shallow water and an existing `pb-water-v4` fragment extension. The texture was **not copied**. The smallest adaptation is a procedural fragment term inside existing water material: domain-warped two-layer value-noise iso-contours form bright soft filaments; they scroll/evolve in world XZ; shallow/foam mask limits them to lit shallows. This is a stylised water-surface light network, not physical underwater caustics on bed/plants/fish. **Required skills/tools actually used:** `continuous-technique-learning`, project `pocket-biomes-techniques`, registered `threejs-visual-validation` (fixed-input/ROI discipline), ego-browser CLI, Node/sharp, Vite. No new skill installed.

## Archived implementation (original R&D branch only — not present in main)

- File: `src/render/water.ts` on the archived research branch only: uniform `uRndCaustic` default **0**, function `rndCaustic`, guarded additive block in `COLOR` after foam computation. Default look was unchanged there; no content field, UI, save or production runtime wiring. **This hook was not integrated into main** — active main `src/render/water.ts` is the newer production shader and has no `uRndCaustic`. Parameters below are preserved as archived research metadata in `content/techniques.json` under status `studied`.
- **Compatibility:** existing Three.js MeshStandardMaterial water, no renderer migration, no pass/texture/sampler/material/draw call. Uniform toggled from harness for trial only.
- **Evidence:** [experiment + raw data](../experiments/2026-12-16-procedural-caustic-light-network.md); own-render sheets [off vs on](../evidence/2026-12-16-caustic-autumn-off-vs-on.jpg), [strength sweep](../evidence/2026-12-16-caustic-pond-strength-sweep.jpg).

## Measured result (provisional)

Studio Chromium automation, real shared PocketWorld, 2026-12-16. One habitat Autumn Hollow High: alternating OFF/ON strength0.5, 114/113 samples over three phases each. GPU timer mean **3.991→3.874 ms**, CPU frame mean **4.733→4.666 ms**, FPS **59.979→59.991**, calls means831.8/834.1 (dynamic scene), triangles means1,048,650/1,056,135, JS heap103.20/103.39 MB, resource estimate27.78–27.79 MB unchanged. Four connected habitats High world overview, after warmup,117/118 samples: GPU mean **8.613→8.443 ms**, CPU mean **9.124→8.560 ms**, FPS60.465/60.613, calls means1,273.0/1,268.4, triangles3,400,424/3,411,502, JS heap183.39/183.89 MB, estimate459.20–459.23 MB unchanged. Differences overlap phase spread; **no regression measured, no speedup claimed**. Single-frame open-water ROI OFF→0.50: mean luminance167.5→177.8 (+6.1%), luminance SD6.94→16.28, mean local gradient5.78→14.44. 0.25 subtle,0.50 clearest candidate,0.75–1.0 busy/over-bright risk (agent visual review only).

## Required skills, risks, expected benefit, gate

- **Expected benefit:** softer, more sunlit clear-water read in shallow ponds at near-zero structural cost; purely aesthetic, not yet proven player-visible value.
- **Risks/limitations:** art approval absent; hardcoded warm tint not palette/daylight/weather-coupled (would glow at night if enabled); extra branch always compiled even at zero; only Autumn Hollow at14h clear visually reviewed; no Desktop transparent-window test, no process working-set/VRAM or CPU% measurement; VSync near60 masks small deltas; no flicker/temporal sweep or soak; first compile error during development was fixed and invalid captures discarded.
- **Gate:** human art review of stills+motion at0.25–0.50 on autumn and one cool palette; content-driven opt-in compiled variant; real Electron Desktop one/four habitat timings and temporal checks. Until then the archived branch record remained `trial`, not `validated`, not approved, never cherry-pick standalone without its evidence and review. **Final main cleanup decision:** the active main Technique Library records this as `studied` research knowledge only; the prototype code stays in the external archive and must not be presented as implemented, validated or approved.
