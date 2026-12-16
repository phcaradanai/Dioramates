# Canopy/cloud-modulated sun shafts from directional light visibility

**Registry id:** `canopy-modulated-sun-shafts` · **Status:** `studied` (backlog RND-B02, no prototype) · **Category:** lighting-shadows-ao · **Version:**1 · **Updated:**2026-12-16 · **Owner:** lead/R&D with rendering/VFX.

## Source evidence

`A few of you asked how the sun rays in NOSTRA work, so this time I explain them completely.Every.mp4` (V52),72.64 s,720×1280. Contact sheet+full frames at10.70,21.19,27.24,28.13,33.29,34.50,40.83,45.40,51.45,57.51,63.56 s; see [P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md). Top-down illustrated forest has warm soft shafts through pine canopies, time-lapse stamps14:20 and17:51 with changed direction/coverage; presenter covers parts of captions. Visible fragments FROM THE SUN, CLOUDS4× SPEED, DUST ONLY/AROUND IT, DRIFT THE FASTEST, ALL OF THIS RUNS. At27.24 split view shows final lit forest over dark/gold light-coverage buffer. At21.19 code overlay NeoEngine_FieldAtmosphere.js shows32-step march `wp - uM.xy*t`, `hAt(...)-t/uM.z`, max accumulation, `uOcc`/`uMapPx`, `shCloud(wp)`; exact role in final shafts not shown end-to-end. Confirmed visible frames/captions/excerpt; shafts caused by directional visibility/occlusion and cloud gaps inferred; cost/full pipeline not verified; audio not transcribed. No code copied.

## Principle

Compute light visibility toward sun through height/occlusion field; tree gaps form soft warm volumetric beams, clouds open/close coverage, suspended dust reveals lit volumes. Directional/physically motivated rather than arbitrary screen-space streaks.

## Dioramates fit, risks, next gate

Existing sky/lighting already covers gradient backdrop, stars, clouds, cloud-shadow patches, time-key light mood, fireflies. Dioramates orthographic World Camera skips composer; post standard is AO-only; transparent desktop makes additive beam overdraw especially risky. Art direction soft matte/pastel may drift under dramatic beams. **Expected benefit:** richer golden-hour/dusk Studio atmosphere; possibly subtle depth cues between trees in orthographic view. **Not applicable as a drop-in:** needs visibility/occlusion buffer or baked canopy light data, time/weather coupling, alpha budgeting. **Required skills if explored:** threejs-visual-validation, threejs-materials, continuous-technique-learning. **Gate:** architectural review before any prototype; must preserve orthographic camera/transparent background and prove frame cost. No runtime hook built. Related RND backlog: RND-B02.
