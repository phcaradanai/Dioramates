# 11 · Technique Library

The Technique Library is the project's memory of *how* things are made well. It lives in
`content/techniques.json` (validated by `src/core/schema.ts`), is browsable and searchable in the Studio
(**Techniques** workspace) and is mirrored here by generated blocks. Every agent, human or AI, reads it
before building a rendering, animation, vegetation, behaviour or performance system, and **reuses the
recorded implementation instead of writing a second one**.

## What a technique record holds

| Field | Meaning |
|---|---|
| `category` | One of eight: rounded geometry · materials and gradients · lighting, shadows and AO · vegetation and placement · creature expression and animation · water, wind and VFX · behaviour and environment · performance and optimisation |
| `status` | `studied` (read about, not used) · `trial` (implemented, still being judged) · `validated` (measurably improved this project, evidence attached) · `rejected` (tried or reviewed and not adopted) |
| `sources` | Where the idea came from, its licence and how it was used: `adapted` (code or API used under its licence), `idea-only` (re-implemented from scratch), `study-only` (look, never copy), `not-reviewed` (listed but never read), `first-party` |
| `implementation` | Files in this repo and how to call them. Required for `validated` |
| `parameters` | What can be adjusted and where (a content path or a Studio control) |
| `evidence` | Example images in `reports/screenshots/` |
| `measured` | Before/after numbers with the method that produced them |
| `limitations` | Where it does not apply or what it costs |
| `version` | Bumped whenever the implementation or its parameters change |

## Promotion rules

1. **A technique is `validated` only when it demonstrably improved the real project**: a before/after
   image or a measurement taken with the same camera, scene, size and quality settings. The validator
   rejects `validated` without an implementation, an example image, limitations and a source.
2. **Reuse over reinvention.** If a validated technique covers the need, call its implementation. If it
   almost covers it, extend the shared code and bump the technique's version; never fork a copy.
3. **Failures are knowledge.** A technique that was tried and did not help is recorded as `rejected`
   with the reason, so nobody tries it again blind.
4. **Approval is separate.** `validated` is an evidence state. Whether the *library as a standard* is
   approved follows the same rule as every section: a human, in the Review workspace.

## Source policy

* Third-party repositories, skills, datasets and sites are **study material**. Their ideas are
  re-implemented from scratch against this codebase and credited in `sources`; no text, code or design is
  copied. A source marked `educational-only` or `unknown` may be studied but never `adapted`
  (the validator enforces this).
* Outside sources are study material unless the owner has named them for installation. Seven skill
  repositories were named in the Milestone 03 brief: their skills are installed at project scope, text only, pinned and
  registered ([chapter 13](13-hybrid-pipeline-and-skills.md), ADR 0021). Their installers, plugin manifests, demos and
  vendored libraries are never copied, and no script is run before it has been read in full. Everything else (the other
  rows of the research log below) stays study material: nothing installed, nothing run.
* Summaries that came second-hand (for example from a reading assistant rather than the primary source)
  are marked as such in the record's note. Verify before relying on a detail.
* A source that could not be read is recorded as `not-reviewed`, never described from guesswork.

<!-- bible:begin technique-index -->
> Generated from `content/techniques.json` (provisional, v4). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Technique | Category | Status | v | Sources |
|---|---|---|---|---|
| `autumn-leaf-lifecycle` | behavior-environment | trial | 1 | Winter in my game uses the same map and the same objects as summer — game-learning/technic V43 (2026-12-14, 74.2 s) (study-only); The water in my game mirrors the trees and the characters next to it — game-learning/technic V41 (2026-12-14, 50.9 s) (study-only); Your game’s rain is just grey lines. 7 weather effects — game-learning/technic V48 (2026-12-12, 90.7 s) (study-only); Dioramates reactive-surface-memory, shared wind field, leaf pool, floating-debris, ripples and water (first-party) |
| `creature-weather-state` | behavior-environment | trial | 1 | P03 brief WP5: creature wetness/snow, shake-off, environment-driven reactions (first-party) |
| `modular-kit-diorama-composition` | behavior-environment | trial | 2 | Shrine procedural generative model in Niwa — game-learning/technic V37 (2026-12-14, 67.5 s) (study-only); Dioramates scene schema, Sakura builders and owner-tree policy (first-party) |
| `personality-and-sleep-hysteresis` | behavior-environment | studied | 1 | paulrobello/small-world (idea-only) |
| `reactive-surface-memory` | behavior-environment | trial | 3 | Three.js compute rain (idea-only); Penev interactive grass (idea-only) |
| `sand-footprint-wet-surface` | behavior-environment | trial | 1 | Dioramates reactive-surface-memory, precipitation coupling and SurfaceView (first-party) |
| `seasonal-habitat-atmosphere` | behavior-environment | trial | 2 | Dioramates PocketWorld, terrain waterParams, shared environment.vfx defaults (first-party); Winter in my game uses the same map and the same objects as summer — game-learning/technic V43 (2026-12-14, 74.2 s) (study-only); Shrine procedural generative model in Niwa — game-learning/technic V37 (2026-12-14, 67.5 s) (study-only) |
| `snow-footprint-refill` | behavior-environment | trial | 1 | Pocket Biomes reactive surface memory (first-party) |
| `stimulus-driven-reactions` | behavior-environment | trial | 2 | paulrobello/small-world (personality and sleepiness hysteresis, second-hand summary) (idea-only) |
| `trodden-meadow-memory` | behavior-environment | trial | 1 |  |
| `wind-scoured-dry-sand-footprints` | behavior-environment | trial | 1 | Dioramates reactive-surface-memory, H04 sand kind and existing dust bursts (first-party) |
| `anticipation-double-take` | creature-expression-animation | trial | 1 |  |
| `body-form-signature` | creature-expression-animation | trial | 1 |  |
| `core-volume-face-projection` | creature-expression-animation | trial | 1 | Dioramates shared creature rigs and designer-toy standards (first-party) |
| `creature-portrait-from-real-rig` | creature-expression-animation | trial | 1 |  |
| `cursor-eye-contact` | creature-expression-animation | trial | 1 |  |
| `friend-greeting-exchange` | creature-expression-animation | trial | 2 |  |
| `gait-foot-lock` | creature-expression-animation | validated | 1 | Milestone 02 gait and inertia design (first-party; the spring is the standard damped spring) (first-party) |
| `shared-attention-follow` | creature-expression-animation | trial | 1 |  |
| `spring-secondary-motion` | creature-expression-animation | trial | 3 | Classic animation principles (anticipation, follow-through, settle) (first-party) |
| `telegraphed-anticipation-hold-feedback` | creature-expression-animation | trial | 2 | how to make hatching egg — game-learning/technic V26 (2026-12-14, 51.0 s) (study-only); How do games make a level up feel satisfying — V13 (45.0 s) & How to make level ups feel good (5 steps) — V29 (40.5 s) (study-only); How to make spin wheels feel good (5 steps) — V31 (45.6 s) & How do games make mining feel satisfying — V16 (41.2 s) (study-only); Rare Pull Part 1 — game-learning/technic V68 (study-only); Your player pulls a legendary item — game-learning/technic V73 (study-only); How do games make In-App purchases feel worth it — game-learning/technic V15 (study-only) |
| `world-moment-wonder` | creature-expression-animation | trial | 1 |  |
| `ao-gbuffer-filter` | lighting-shadows-ao | validated | 2 | three.js GTAOPass (examples/jsm/postprocessing, r187) (adapted); scottstts/Threejs-Awesome-Graphics-Agent-Skills (idea-only); Milestone 02 isolation experiments (AO output switched to its normal buffer) (first-party) |
| `canopy-modulated-sun-shafts` | lighting-shadows-ao | trial | 6 | A few of you asked how the sun rays in NOSTRA work, so this time I explain them completely.Every.mp4 — game-learning/technic V52 (2026-12-15, 72.64 s) (study-only); General Solar Position Calculations — NOAA Global Monitoring Division (idea-only); Custom clouds and day–night cycle — local game-learning environment video V50 (study-only) |
| `dawn-ground-mist` | lighting-shadows-ao | trial | 1 |  |
| `firefly-light-pools` | lighting-shadows-ao | trial | 1 |  |
| `ground-shade-bake` | lighting-shadows-ao | trial | 1 | three.js docs: DataTexture (idea-only); Milestone 02 static-shadow-bake study (see static-shadow-bake) (first-party) |
| `habitat-light-arc` | lighting-shadows-ao | trial | 1 |  |
| `shadow-proxy-silhouette-bodies` | lighting-shadows-ao | studied | 1 | A sprite has no height, so NOSTRA gives every object an invisible body and casts its shadow from.mp4 — game-learning/technic V54 (2026-12-15, 60.82 s) (study-only); Dioramates Three.js GLB prop shadows, baked-depth-impostor trial and live render diagnostics (first-party) |
| `soft-day-grade-hero-exempt` | lighting-shadows-ao | trial | 1 |  |
| `toy-inner-contour` | lighting-shadows-ao | trial | 1 |  |
| `baked-depth-impostor` | materials-gradients | trial | 2 | Octahedral and multi-view impostors, a widely used real-time technique (idea-only) |
| `creature-focus-cutaway` | materials-gradients | trial | 1 | Ordered (Bayer) dithering, a textbook technique (idea-only) |
| `restrained-vertex-gradients` | materials-gradients | studied | 1 | three.js docs: color management (idea-only); Pocket Biomes geometry.bakeAO (first-party) |
| `world-space-terrain-finishes` | materials-gradients | trial | 2 | Dioramates ground-shade-bake and vertex-gradient techniques (adapted); Stylized environment (V50), How 2D Games Get Depth (V18), and How to make 2D to 3D with layer face (V19) (study-only); 8 palettes color is answome (V51) and the Fawndell trailer (V38) (study-only) |
| `alternating-ab-desktop-perf` | performance-optimization | validated | 1 | Milestone 02 measurements (a stored baseline that was not reproducible, and a first A/B that did not reproduce) (first-party) |
| `gpu-timer-query` | performance-optimization | validated | 1 | WebGL extension registry: EXT_disjoint_timer_query_webgl2 (idea-only) |
| `grass-horizon-occlusion-culling` | performance-optimization | rejected | 1 | how to make look at how many blades it skips..mp4 — game-learning/technic V61 (2026-12-15, 39.49 s) (study-only); Dioramates live runtimeProbe and render diagnostics on research/technique-rnd (2026-12-16) (first-party) |
| `prewarm-first-use` | performance-optimization | trial | 1 | Milestone 02 dusk profiling (frame spike at the first dusk of every session) (first-party) |
| `static-shadow-bake` | performance-optimization | studied | 1 | three.js manual: Optimize lots of objects / shadows (idea-only); scottstts/Threejs-Awesome-Graphics-Agent-Skills (idea-only) |
| `tessellation-by-size` | performance-optimization | validated | 1 | Milestone 02 scene census (world.diagnostics) and the in-page alternating A/B (first-party); three.js docs: SphereGeometry, InstancedMesh (idea-only) |
| `alpine-snow-terrace-kit` | rounded-geometry | trial | 1 | Dioramates shared level/tile, reactive surface, PB_WEATHER snow accumulation and owner tree library (first-party); Owner Frostveil Village reference brief and artistic concept (mood only; not copied into assets) (first-party) |
| `bevel-every-visible-edge` | rounded-geometry | studied | 1 | scottstts/Threejs-Awesome-Graphics-Agent-Skills (idea-only); Pocket Biomes geometry standard (first-party) |
| `lagoon-sand-basin-kit` | rounded-geometry | trial | 1 | Dioramates shared runtime, H04 Coral Lagoon scene and first-party procedural builder (first-party); Owner tree library and mandatory reuse policy (15 GLBs; hybrid_tree_coconut / hybrid_tree_grape) (first-party) |
| `metric-scale-validation` | rounded-geometry | trial | 2 | Pocket Biomes World Scale Standard (ADR 0022) (first-party); Dioramates World Scale & Proportion Correction and Spatial Integrity (ADR 0044) (first-party) |
| `nimbus-cloud-shell` | rounded-geometry | trial | 1 | Nimbus body form 05 and collection catalog (first-party) |
| `noctule-rounded-cube` | rounded-geometry | trial | 1 | Noctule catalog and lavender cube reference (first-party) |
| `sunbloom-desert-geology-kit` | rounded-geometry | trial | 1 | Dioramates existing tile/level, PB materials, shared water/wind/sway and owner tree runtime library (first-party); Owner H06 Sunbloom Desert directive and Desert Fantasy Diorama Grid concept (mood only, no copied geometry) (first-party) |
| `crown-lobe-foliage-cloud` | vegetation-placement | rejected | 1 | How to make those fluffy trees #gamedev #procedural #treeWishlist Waterfall Dreams on Steam!http.mp4 — game-learning/technic V62 (2026-12-15, 26.86 s) (study-only) |
| `instanced-vegetation-clusters` | vegetation-placement | trial | 3 | three.js docs: InstancedMesh (idea-only); paulrobello/small-world (idea-only); Milestone 02 scatter experiments (uniform vs clumped, same seed, same camera) (first-party) |
| `locked-camera-habitat-composition` | vegetation-placement | trial | 4 | Dioramates environment composition skill and shared placement resolver (first-party) |
| `object-local-accumulation` | vegetation-placement | trial | 2 | P03 local weather breakdown, video 17 (idea-only) |
| `spatial-integrity-placement-validation` | vegetation-placement | trial | 1 | Dioramates P0 Global Object Placement & Spatial Integrity + World Scale & Proportion Correction (ADR 0044) (first-party) |
| `ambient-marine-silhouette-school` | water-wind-vfx | trial | 2 | Dioramates WaterSurface rects, AdaptiveRuntime effectScale/overview and shared Rng (first-party) |
| `bounded-hearth-firelight` | water-wind-vfx | trial | 1 | Dioramates World presentation tick, adaptive effect/particle scales, shared wind vector, palette and HearthSchema (first-party) |
| `connected-fluid-bodies` | water-wind-vfx | trial | 2 | Dioramates tile resolver, water and terrain modules (first-party) (first-party) |
| `floating-debris` | water-wind-vfx | trial | 3 | Pocket Biomes pond and shared wind (first-party) |
| `layered-waterfall-sheet` | water-wind-vfx | trial | 3 | So many layers go into making good VFX — waterfall breakdown (Unreal, @JangaFX) — game-learning/technic V39 (2026-12-14, 28.2 s) (study-only); Dioramates waterfall_sheet shader path and water surface (first-party) |
| `matte-ceramic-frozen-lake` | water-wind-vfx | trial | 1 | Dioramates shared WaterSurface, terrain waterParams and palette refs (first-party) |
| `moving-lake-cells` | water-wind-vfx | trial | 2 |  |
| `owner-material-snow-catch` | water-wind-vfx | trial | 2 | Winter in my game uses the same map and the same objects as summer — game-learning/technic V43 (2026-12-14, 74.2 s) (study-only); Your game’s rain is just grey lines. 7 weather effects — game-learning/technic V48 (2026-12-12, 90.7 s) (study-only); Dioramates reactive-surface-memory, snowCatch materials and nightEmissive (first-party) |
| `procedural-caustic-light-network` | water-wind-vfx | studied | 1 | Fake underwater caustics in blender_mp4.mp4 — game-learning/technic V58 (2026-12-15, 34.56 s) (study-only); Dioramates existing water shader pb-water-v4 and base-noise primitives (src/render/water.ts) (first-party) |
| `rain-ripple-field` | water-wind-vfx | trial | 2 | P03 local weather breakdown, video 17 (idea-only) |
| `ripple-on-contact` | water-wind-vfx | trial | 4 | Pocket Biomes water shader (uRipples) (first-party) |
| `shallow-water-caustic-network` | water-wind-vfx | trial | 1 | Dioramates shared runtime, H04 Coral Lagoon scene and first-party procedural builder (first-party); Prior first-party R&D procedural caustic note on research/technique-rnd (first-party) |
| `shared-wind-field` | water-wind-vfx | trial | 3 | Project vertex wind (materials.ts) before P03 (idea-only); This grass knows where you are, and it only takes five tiny rules… — game-learning/technic V70 (2026-12-15, 61.72 s) (study-only) |
| `storm-flash-and-rainbow` | water-wind-vfx | trial | 1 |  |
| `stylized-planar-reflection` | water-wind-vfx | studied | 2 | The water in my game mirrors the trees and the characters next to it — game-learning/technic V41 (2026-12-14, 50.9 s) (study-only) |
| `stylized-water-reflection-sheen` | water-wind-vfx | trial | 1 | The water in my game mirrors the trees and the characters next to it — game-learning/technic V41 (2026-12-14, 50.9 s) (study-only); Dioramates water shader, terrain waterParams and shared ripples/debris (first-party) |
| `visible-breeze` | water-wind-vfx | trial | 1 |  |
| `wind-driven-sand-field` | water-wind-vfx | trial | 1 | Dioramates shared World wind vector, ground queries, AdaptiveRuntime, marine pool pattern and Particles dust bursts (first-party) |
<!-- bible:end technique-index -->

## Research log

Every outside reference that was considered, how far it was actually read, and what came of it. `review` says how
much can be stood behind: `read` (the primary source was read here), `second-hand` (relayed by a reading assistant,
not verified) or `not-reviewed` (never read, so nothing may be claimed). `installed` is `yes` only for a source whose
skills are registered in `content/skills.json` (ADR 0021); the validator rejects any other `yes`.

<!-- bible:begin research-log -->
> Generated from `content/techniques.json` (provisional, v4). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Source | Licence | Review | Installed | Outcome |
|---|---|---|---|---|
| [three.js r187 (installed package: GTAOPass, EffectComposer, RoomEnvironment)](https://github.com/mrdoob/three.js) | MIT | read | no | Read directly. GTAOPass.render() is where the AO artifact came from; PbGTAOPass subclasses it. Already a dependency, nothing new installed. |
| [three.js docs and manual (InstancedMesh, BatchedMesh, transparency, color management, optimize lots of objects)](https://threejs.org/manual/) | MIT | second-hand | no | Checklist recorded as studied techniques (instancing, static shadows, alphaTest over transparency, linear working colour space). Adopted only where measured. |
| [scottstts/Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) | MIT (its rain example is GPL-3.0: never copied, never read) | read | yes | Milestone 02: second-hand, not installed; ideas kept as studied records (bevel every visible edge, static shadow bake, AO on indirect light only, per-scope vegetation wind). Milestone 03 (ADR 0021, the owner's brief names it): read at commit 9384ecd, 4 skills installed text-only at project scope (reference reading, visual validation, precipitation surfaces, camera direction). Its installer is not run, and its GPL example and textures are not copied. |
| [emiliodominguez/threejs-skills](https://github.com/emiliodominguez/threejs-skills) | MIT | read | yes | Milestone 02: second-hand; install.sh installs user-wide, so nothing was installed. Milestone 03 (ADR 0021): read at commit ac4464c; 3 skills installed text-only (scene doctor, model inspect, model optimize). install.sh is not copied or run, and its scripts are read in full before any run. |
| [paulrobello/small-world](https://github.com/paulrobello/small-world) | MIT (its music is unlicensed: never used) | second-hand | no | Ideas only: personality presets, sleepiness hysteresis, instanced grass with a count control, per-tier pixel-ratio caps. Re-implemented against our own brain. Its README addresses AI agents directly; that text was not acted on. |
| [gltf-transform](https://gltf-transform.dev) | MIT | second-hand | no | Not added for one small authored hero asset. Evaluate mesh or texture compression when transfer size or decode time is measured as a bottleneck. |
| [moments.epic.net](https://moments.epic.net) | educational-only | second-hand | no | Study reference only; its source is published for educational use and the page text could not be verified. No technique extracted, nothing copied. |
| [huggingface.co/datasets/liumindmind/Fable-Kawaii-3D-ThreeJS](https://huggingface.co/datasets/liumindmind/Fable-Kawaii-3D-ThreeJS) | MIT | second-hand | no | Only the dataset card was read; no rows were read. Nothing extracted. Individual rows would be studied, never loaded in bulk. |
| [brunosimon/folio-2025 and bruno-simon.com](https://github.com/brunosimon/folio-2025) | unknown | not-reviewed | no | NOT REVIEWED. The request to read it was declined by the permission system and was not retried or worked around. No claim is made about it. If you want it studied, allow that step explicitly. |
| [Three.js Compute Rain](https://threejs.org/examples/webgpu_compute_particles_rain.html) | MIT | read | no | Study only. Uses an overhead position texture and GPU particle collision. Kept the idea of an overhead query, using the shared CPU surface field and compact object proxies instead of a WebGPU migration. |
| [Rain puddles, splashes, ripples and lightning](https://discourse.threejs.org/t/puddles-with-rain-splashes-ripples-and-lightning/84260) | GPL-3.0 (linked project) | read | no | Localized wet gloss and impact rings are useful visual cues. No GPL source was copied. |
| [Penev interactive grass](https://penev.tech/labs/grass) | unknown | read | no | Study only. Implemented recoverable contact pressure in the shared ground field; existing instanced grass samples it. |
| [AbelSanzDev/grass](https://github.com/AbelSanzDev/grass) | unknown | read | no | Read the project overview as study material. No implementation was adopted. |
| [mqnc/cheapwater](https://github.com/mqnc/cheapwater) | MIT | read | no | Height-derived surface normals are useful for continuous bodies of water. Existing pond waves and bounded ripple stamps avoid another simulation pass for miniature puddles. |
| [Three.js Journey: Snow](https://threejs-journey.com/lessons/webgpu-tsl/snow) | educational-only | read | no | Public lesson preview only. Adopted no source. Coverage and compression come from the shared WebGL ground field, not a separate TSL pipeline. |
| [Three.js DecalGeometry](https://threejs.org/docs/pages/DecalGeometry.html) | MIT | read | no | Projecting mesh triangles is useful for arbitrary static surfaces. Footprints in this ground plane use pooled instanced marks instead of allocating a mesh per step. |
| [three.quarks](https://github.com/Alchemist0823/three.quarks) | MIT | read | no | The batched WebGL particle engine is suitable for authoring effects. Retained the existing fixed pools: the essential weather requirement is surface-hit routing, rather than a different emitter. |
| [three.quarks editor](https://github.com/Alchemist0823/three.quarks-editor) | MIT | read | no | The linked repository is archived. Kept parameter editing in Studio against the shared runtime instead of importing an editor asset format. |
| [Playwright](https://github.com/microsoft/playwright) | Apache-2.0 | read | no | Browser automation is useful for visual and interaction checks; use the installed Chromium browser controller and the existing Electron self-test rather than adding another browser dependency. |
| Dioramates local technique video library — game-learning/technic (74 MP4s, 681,075,783 bytes; 48 studied 2026-12-15 + 26 new 2026-12-16) | unknown (third-party short-form study material; no code copied) | read | no | Indexed by tools/learning/technic-index.mjs. Run1 2026-12-15:48 new,692 keyframes/48 contact sheets inspected,3 trial+2 studied records added. Run2 2026-12-16 with stable Vxx IDs:74 files scanned=48 unchanged(reused cache, learning preserved)+26 new extracted(398 keyframes,26 sheets),0 modified,0 duplicates by hash; all26 new inspected from sheets/frames by lead(V52,V54,V58,V61,V62,V70) and3 analysts(P1 art/colour/light V50,V51,V55,V57,V64,V65,V67,V72; P2 VFX/weather V49,V53,V56,V59,V63,V66,V69,V71; P3/P4 V60,V68,V73,V74). Audio extracted/transcription blocked. +1 research-only caustic prototype (archived on the original research branch; main registry records procedural-caustic-light-network as studied metadata only — no implementation in main), +2 studied(shadow-proxy-silhouette-bodies,canopy-modulated-sun-shafts), +2 rejected(grass-horizon-occlusion-culling,crown-lobe-foliage-cloud); existing shared-wind-field extended with V70. No new trial implementation, no new validated and no human approval on main. Reports:reports/learning/technic/ and docs/techniques/. |
<!-- bible:end research-log -->

## Validated techniques

<!-- bible:begin technique-validated -->
> Generated from `content/techniques.json` (provisional, v4). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

#### Foot lock: where a foot is follows the body's real speed (`gait-foot-lock`, v1, creature-expression-animation)

The walk clip decides WHEN each foot lifts; a stateless gait function decides WHERE it is along the walking direction. In stance the foot slides back under the body at exactly the body's speed, so its world position holds; in swing it comes forward to where it will land. The reach follows speed x period x stance share, so the lock holds at every speed and vanishes at rest. Body springs (lean into a start, squash on a brake or a landing) and a short anticipation crouch add the weight.

- **Code:** `src/core/gait.ts`, `src/core/anim.ts`, `src/world/agent.ts`, `src/studio/captures.ts`, `tests/motion.test.ts`
- **Use:** gaitReach(def, speed, period) is the half stance travel; footReach(phase, swingWindow, reach) is a foot's offset from home along the walking direction; inSwing() says whether it is in the air. The animator applies them to the foot meshes and runs the lean, squash and anticipation springs. captures.motionStrip() photographs a real start, walk and stop from the side and measures the planted-foot drift.
- **Parameters:**
  - `gait` at `animation.procedural.gait (Studio → Animation → Procedural layers)`: enabled, per-foot swing windows (must match the walk clip), maxReach, startPhase
  - `inertia` at `animation.procedural.inertia`: lean and squash springs (stiffness, damping, response), braking and landing squash, anticipation time, squash, lean
  - `breath` at `animation.procedural.breath`: rate and depth, how much they drift (variation, skew), the occasional deeper breath
- **Examples:** [m02-after-motion-strip.png](../reports/screenshots/m02-after-motion-strip.png)
- **Measured:**
  - Planted-foot movement as a share of the body's own step (real foot meshes, real agent): 110 % (Milestone 01 sine walk: the feet skated) → 11 % (ADR 0016 measurement; captures.motionStrip() repeats it and prints it in the Review note)
  - Start delay (the crouch before setting off): 0 s, an instantaneous start → 0.18 s (motionStrip start delay)
- **Limitations:**
  - Below 0.4 x walking speed a planted foot can creep up to 0.01 u per frame.
  - Turning on the spot does not step the feet.
  - There is no explicit "feet together" settle after a stop.
  - There is no skeleton or IK: the reach is closed-form, which is the point (ADR 0006) and also the limit for rough terrain.

#### AO that only sees solid occluders (`ao-gbuffer-filter`, v2, lighting-shadows-ao)

three's GTAOPass re-renders the scene with an override material and hides only Points and Lines, so billboards, clip-space quads, glows and overlays become solid walls in the AO buffer. PbGTAOPass keeps everything that is not a solid occluder out of that pass. The ground scatter (grass, flower heads, pebbles) is flagged out as well: blades two pixels wide cannot occlude anything.

- **Code:** `src/render/ao.ts`, `src/world/world.ts`, `src/render/creature.ts`, `src/render/sky.ts`, `tests/ao.test.ts`
- **Use:** Build AO with new PbGTAOPass(scene, camera, w, h), never GTAOPass. A mesh enters the AO G-buffer only if it is opaque, writes depth and uses a non-Shader material; setAoRole(obj, 'skip' | 'caster') overrides that either way. world.setAoDebug('normal' | 'depth' | 'ao') shows the buffers and world.aoReport() lists what is skipped and why.
- **Parameters:**
  - `userData.ao` at `any Object3D: 'skip' | 'caster'`: Explicit override of the default rule
  - `AO output mode` at `world.setAoDebug(mode)`: off | normal | depth | ao; diagnostics only
- **Examples:** [m02-before-creature-turntable-night.png](../reports/screenshots/m02-before-creature-turntable-night.png), [m02-after-creature-turntable-night.png](../reports/screenshots/m02-after-creature-turntable-night.png), [m02-before-ao-phantom-wall.png](../reports/screenshots/m02-before-ao-phantom-wall.png), [m02-after-ao-phantom-wall.png](../reports/screenshots/m02-after-ao-phantom-wall.png)
- **Measured:**
  - Non-occluder meshes drawn into the AO G-buffer (Studio, high tier, Golden Scene): every one of the 42 meshes the filter now skips (backdrop, water, 27 contact-shadow blobs, splash, 12 overlay boxes, plus the halo when lit); the stock pass hides only Points and Lines → 0 (the 42 are skipped) (world.aoReport() after the fix lists the 42 skipped meshes and why; that the stock pass draws all of them is read from its source and pinned by tests/ao.test.ts, not counted on a separate run)
  - Solid wall in the AO normal buffer with the night halo forced on: 2 m × 2 m plane through the creature's body → none; normal buffer and AO term identical with the halo on and off (captures.aoProbeShots(), panels C/D and E/F)
- **Limitations:**
  - Only the AO pass is affected. The desktop window has no AO pass (transparent canvas), so it never showed the artifact; the Studio's high tier did.
  - The default rule skips every transparent mesh. A transparent object that must occlude (glass) needs userData.ao = 'caster'.
  - Relies on two private GTAOPass hooks (_overrideVisibility, _restoreVisibility); tests/ao.test.ts fails loudly if a three upgrade renames them.
  - The scatter skip is a Studio-only gain: the transparent desktop window never runs AO.

#### Alternating A/B for desktop performance (`alternating-ab-desktop-perf`, v1, performance-optimization)

Compare two builds by running them alternately (A B A B A B) in the same minutes with the same protocol and report medians; compare two content or geometry variants inside one page the same way. A stored report from another day is not a baseline.

- **Code:** `tools/perf-compare.ts`, `tests/perfcompare.test.ts`, `electron/main.cjs`
- **Use:** Cross-process: run `electron . --selftest=15 --out=run.json` for each build, alternating, three or more rounds; then `node tools/perf-compare.ts --a a1.json,a2.json,a3.json --b b1.json,b2.json,b3.json --label-a … --label-b …`. In-page: setContent(variant) → warm-up discarded → drain the GPU timer, with the order reversed on odd cycles (the Studio page, sim paused).
- **Parameters:**
  - `--tiers / --phases / --out` at `electron . --selftest=N`: a focused run of one tier or phase writes to the file named by --out
  - `rounds / cycles` at `the runner scripts`: three rounds cross-process, six cycles in-page
- **Examples:** [m02-after-gpu-chart.png](../reports/screenshots/m02-after-gpu-chart.png)
- **Measured:**
  - Milestone 01 frame time, stored baseline against a same-day alternating run: 2.5 ms in the stored baseline report (another day) → 4.2 to 5.4 ms when the Milestone 01 build was run alternately with Milestone 02 on a loaded machine, 2.1 to 2.2 ms on a quiet one (interleaved self-tests, medium tier (reports/m02/ab/before-diet, fin-*, tri-*))
  - A first alternating set that did not reproduce: Milestone 02 before the diet at +47 % GPU time (medium) against Milestone 01 (loaded machine, 30 s active-only sets) → the same content with the diet off, three builds alternated on a quiet machine: −10 % (medium) (reports/m02/ab/before-diet vs tri-*; the lesson: repeat a surprising result under a second protocol before acting on it)
  - Spread of one build's GPU time: cross-process, between three runs of one build: median 10 %, worst 27 % (active phase); worst 22 % idle and 36 % background → in-page: 4 to 9 % between six cycles of one variant (reports/m02/gpu-diet-ab.json and the A/B runs)
- **Limitations:**
  - The machine must be quiet: the Studio tabs parked on a static page, nothing else on the GPU.
  - Three rounds resolve effects of roughly 10 % or more on the iGPU; smaller ones need more rounds or the in-page method.
  - In-page runs measure the Studio canvas, not the transparent desktop window.

#### GPU time per frame from a timer query (`gpu-timer-query`, v1, performance-optimization)

The GPU's own time for one frame, read two or three frames late from a small ring of EXT_disjoint_timer_query_webgl2 queries. It is the number that shows what a render change costs the GPU; the wall-clock frame time of the page is mostly the driver waiting.

- **Code:** `src/render/gpuTimer.ts`, `tests/gputimer.test.ts`, `src/world/world.ts`, `src/desktop/main.ts`, `src/studio/panels/system.ts`
- **Use:** world.gpu.enable(true) switches it on (nothing is issued while it is off); world.render() brackets itself with begin/end; world.gpu.drain() returns { meanMs, maxMs, samples } since the last drain; world.stats.gpuMs is the latest sample. The desktop self-test writes gpuMs and gpuMaxMs per tier and phase; Studio → Performance shows it live (the page must be visible: a hidden page does not render).
- **Parameters:**
  - `enable` at `world.gpu.enable(true) · the self-test · Studio → Performance`: off by default; a disjoint event discards the samples in flight
- **Examples:** [m02-after-gpu-chart.png](../reports/screenshots/m02-after-gpu-chart.png)
- **Measured:**
  - What it shows that the wall-clock frame time cannot: wall-clock frame ms at the medium tier: 2.18 (Milestone 01) vs 2.21 (this branch), "no change" → GPU ms at the same tier and moment: 1.97 → 1.24 ms (−37 %) (set 1); 1.84 → 1.31 (−29 %) in set 2 (3 alternating rounds of the desktop self-test, Milestone 01 head vs this branch, medians (reports/m02/perf-comparison.md))
- **Limitations:**
  - Chromium-family only (needs the extension); gpu.supported is false elsewhere and the report shows a dash.
  - Results lag by two or three frames; a disjoint event discards the samples in flight.
  - On this integrated GPU the GPU time of one build varies between cross-process runs by a median of 10 % and at worst 27 % in the active phase (22 % idle, 36 % background): alternate and take medians (alternating-ab-desktop-perf).
  - It counts the time the GPU spends on other processes' work between its two markers: a loaded machine inflates it (the first A/B of Milestone 02, +47 % GPU, did not reproduce on a quiet one).

#### Polygon density follows on-screen size (`tessellation-by-size`, v1, performance-optimization)

Segment counts scale with the square root of a part's size, and the instanced scatter has its own segment budget, so a 2 cm petal stops costing what a 70 cm crown costs. Same picture, 68 % fewer triangles per frame, 21 to 39 % less GPU time in the desktop window (by tier), 18 to 26 % in the Studio page.

- **Code:** `src/render/geometry.ts`, `src/render/scatter.ts`, `src/render/diagnostics.ts`, `src/render/props.ts`, `tests/tessellation.test.ts`, `tests/meadow.test.ts`
- **Use:** tessellationScale(extent, std.tessellation) in geometry.ts is the share of the standard segments for a part of that half-extent; shapeGeo() applies it to spheres, lathes and discs (partExtent() reads the part). scatter.ts reads tiles.scatter.detail for blades, petals and pebbles. world.diagnostics() (Studio → Performance → Scene diagnostics) counts where the triangles are before and after.
- **Parameters:**
  - `enabled` at `standards.geometry.tessellation.enabled`: off = every part at the full sphere and lathe segments (the Milestone 01 segment counts)
  - `fullAt` at `standards.geometry.tessellation.fullAt`: the largest half-extent (u) that still gets the full counts; smaller parts get sqrt(extent / fullAt) of them
  - `floor` at `standards.geometry.tessellation.floor`: the least share of the segments any part keeps
  - `grassBlade / petal / pebble` at `tiles.scatter.detail`: segments of the instanced scatter blades, flower petals and pebbles
  - `seg` at `objects.json part params.seg`: a per-part multiplier on top of the size rule, for a part that is looked at closely
- **Examples:** [m02-after-diet-closeups.png](../reports/screenshots/m02-after-diet-closeups.png), [m02-after-diet-scene.png](../reports/screenshots/m02-after-diet-scene.png)
- **Measured:**
  - Triangles per frame, all passes (medium / high tier, Studio page): 1 182 k / 2 034 k → 379 k / 656 k (−68 % at both) (renderer.info after one frame at each tier; the before is the same build with the standard off and the Milestone 01 scatter detail (reports/m02/gpu-diet-ab.json))
  - GPU ms per frame (medium / high tier, Studio page): 4.56 / 5.94 → 3.37 / 4.85 (−26 % / −18 %) (in-page alternating A/B, 6 cycles, GPU timer, sim paused, medians)
  - GPU ms per frame in the desktop window (eco / low / medium / high, active phase): the same build with the diet switched off: 1.05 / 1.60 / 1.66 / 1.75 → 0.65 / 1.15 / 1.31 / 1.25 (−39 % / −28 % / −21 % / −29 %) (three builds alternated, three rounds, GPU timer (reports/m02/ab/tri-*.json, perf-comparison.md set 2))
  - Picture difference on one frozen 1280 × 800 hero frame: diet off → mean absolute difference 0.35 of 255; 0.53 % of the pixels differ by more than 16 and 0.23 % by more than 48 (blade tips and petal rims) (pixel diff of two captures of the same frame with the creature and the ambient life hidden (m02-after-diet-scene.png); close-ups of flowers, lilies and mushrooms in m02-after-diet-closeups.png)
- **Limitations:**
  - The GPU time that remains is fragment, shadow-map and overdraw work: the diet does not touch it (GPU time fell 21 to 39 % for 68 % fewer triangles).
  - extent is the largest half-extent of a part, so a long thin part (a trunk) counts as large: tune fullAt for the silhouette you care about, not for the part.
  - At 1 to 1.35 u from the camera the lean petals and the mushroom-cap rims are visibly faceted (m02-after-diet-closeups.png); the desktop and hero cameras never come that close. A part that is looked at closely gets a seg multiplier, not a higher global count.
  - The triangle budget in standards.performance (220 000) is still exceeded (379 k at the medium tier): see ADR 0020 "Not decided here".
<!-- bible:end technique-validated -->

## Adding or changing a technique

1. Open **Techniques** in the Studio (or edit `content/techniques.json`; `npm run format` keeps it canonical).
2. Start at `studied` or `trial`. Add sources with their real licence and the `use` that is true.
3. When the implementation exists and the before/after is captured, fill `implementation`, `evidence`,
   `measured` and `limitations`, then set `validated` and bump `updated`.
4. `npm run check` validates the record and regenerates this chapter.
5. Record the reasoning behind a larger choice as an ADR in `decisions/` and name it in `decision`.
