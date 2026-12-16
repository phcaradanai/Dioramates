# Experiment — procedural caustic light network in the existing water shader (V58)

Date: 2026-12-16 (Asia/Bangkok). Branch `research/technique-rnd`, worktree `C:\Users\phcar\Dioramates-worktrees\technique-rnd`. Owner: lead. Status at run time: **experimental trial on the original research branch, provisional, NOT validated, NOT art-approved**. **Final single-main cleanup status (2026-12-16):** the branch/worktree is retired; this report, raw data and evidence are preserved on main as archival research knowledge only. The prototype code is in the verified external recovery bundle and is NOT present in the active main runtime. Main's Technique Library records `procedural-caustic-light-network` as `studied` archived-research metadata only (never `trial`/implemented on main, never `validated`).

## 1. Question and source

Can the visual idea in `Fake underwater caustics in blender_mp4.mp4` (V58) — a greyscale caustic pattern projected and scrolled as light — improve Dioramates' shallow water read without adding a render pass, texture asset or material, and at what cost in one habitat and in the four-habitat connected world?

Source evidence is in [the P0/P1 analysis](../analyses/2026-12-16-p0-p1-rendering-water.md#v58--fake-underwater-caustics-in-blender_mp4mp4). The video used `caustic_01.jpg` from a web image search as a lamp's Emission texture and animated a Mapping node's location/scale. That image's licence is unknown and **was not downloaded, copied or used**. Only the engineering principle — animated light network projected on surfaces — was re-implemented procedurally from Dioramates' own water shader primitives. The first-party project skill `continuous-technique-learning` governed the workflow. The `threejs-visual-validation` skill's fixed-input, isolation and quantitative-ROI discipline guided the evidence below; its full production-grade layer-isolation/flicker protocol was **not** completed, so this is not a validated graphics sign-off.

## 2. Prototype (only production-path file touched)

File: `src/render/water.ts` (worktree only, uncommitted-to-main). Default behaviour is unchanged when the new uniform is zero.

- Added uniform `uRndCaustic` (default `0`) to each `WaterSurface.uniforms`.
- Added `rndCaustic(vec2 p, float t)` in the existing fragment common block: a slow noise domain warp displaces two value-noise layers; each layer contributes bright lines on the iso-contour `1 - abs(2n - 1)`, sharpened by `smoothstep(0.60, 0.97, …)`; squared layer lines plus their cross-product form a soft network, clamped to `1.4`. It reuses existing `wNoise`/`wHash`.
- In the existing shallow-water colour pass, when `uRndCaustic > 0`, adds `(uReflect*0.75 + vec3(0.25,0.23,0.18)) * uRndCaustic * rnC * (1-depthT) * (1-foam*0.9)` to `wcol` before foam mixing. Existing depth fade, foam, ripples, wind, reflection sheen and transparency remain in place.
- No new pass, render target, texture, sampler, material or draw call. No content/schema/Studio control was added. The uniform was toggled only from the benchmark harness through `window.pb.world.waters.forEach(w => w.uniforms.uRndCaustic.value = s)`.

**Not done in the first compile attempt:** the block was initially placed before GLSL declared `foam`, so the fragment shader failed to compile (`'foam' : undeclared identifier`) and screenshots did not update. The block was moved below foam computation. Failed captures (`proto1`/`proto2`/`proto3`/diagnostic files in local recovery) and the first cold world run (`bench-caustic-world.json`) are invalid for comparison and are not used below; valid evidence is `proto4-strength-*.png`, `zoom4-*.png`, `bench-caustic-solo.json`, `bench-caustic-world-warm.json`, and composite sheets in `docs/techniques/evidence/`.

## 3. Harness and protocol

- Real shared `PocketWorld` running in Studio through Vite from the research worktree, rendered by the locally installed ego-browser Chromium and driven with `ego-browser nodejs` scripts (raw scripts in local recovery `20261216-0030-technique-rnd`). Not a standalone fake/synthetic scene and not Electron Desktop.
- Viewport override 1440×1080 DPR1. One habitat: Autumn Hollow solo, default habitat camera (target [0.5636,0,-0.4317], view height 11.623 m, 88.79 px/m, orthographic yaw 45°/pitch33°), quality High, canvas 976×1032, pixelRatio1. Four habitats: World Lab “4 connected habitats · 36 tiles” button in Studio, world overview (target [3.8259,0,3.0729], view height 28.099 m, 36.73 px/m), High, canvas 736×1032, pixelRatio0.9, adaptive overview: shadows/post off, particleScale 0.225, vegetationScale 0.18, 30 LOD0 + 159 LOD1 props at probe time.
- Clock fixed to 14:00 with weather autumn/clear; live simulation running to render every frame, GPU timer explicitly enabled via `world.gpu.enable(true)` (EXT_disjoint_timer_query_webgl2 supported). For each phase the harness set strength on every visible water surface, waited ~1 s settle, then sampled `runtimeProbe()` and `world.stats` about every 100 ms for ~4.2 s. Solo water surfaces: 3; world: 10.
- Alternating OFF (`uRndCaustic=0`) / ON (`uRndCaustic=0.5`) phases: solo 6 phases OFF/ON/OFF/ON/OFF/ON. World run after 20 s warm-up also 6 alternating phases. A first world run with only 8 s warm-up showed lazy program/geometry growth and long scheduler hitches in early phases; it is kept local as discarded raw evidence, not used for conclusions.
- Raw result JSON committed beside this report: [solo raw](data/bench-caustic-solo.json), [world warm raw](data/bench-caustic-world-warm.json).

## 4. Visual review and ROI measurements

**Agent visual review (provisional, not human art judgement).** Against the OFF frame, strength 0.25 adds a faint warm ripple/sheen in the open pond; 0.50 shows a readable soft warm-white filament web following the shallow areas while outlines, foam, lotus leaves and props stay legible; 1.00 becomes a broad marbled brightening that competes with foam and leaf reflections. **0.25–0.50 is the range worth art review; 0.50 is the clearest candidate but not approved.** At the four-habitat overview the water pixels are much smaller; no claim of improved readability at that distance is made. Evidence sheets (our own renders, committed):

![Autumn Hollow solo OFF vs ON 0.50](../evidence/2026-12-16-caustic-autumn-off-vs-on.jpg)

![Pond strength sweep](../evidence/2026-12-16-caustic-pond-strength-sweep.jpg)

The captures were taken at different real times seconds apart while particles/creature moved, so the full-frame composites are visual evidence only, not pixel-exact A/B. For a cleaner descriptive measurement, a fixed 22×15 px rectangle (left 318, top 687 in the 976×1032 canvas, placed over open water in the left pond) was extracted from the valid single-frame strength sweep (`proto4-strength-*.png`). Luminance = 0.2126R+0.7152G+0.0722B on 8-bit sRGB; gradient = neighbouring-pixel luminance difference magnitude. These are single-frame descriptive numbers, not a repeated-sample or perceptual-quality score.

| uRndCaustic | ROI mean RGB | Mean luminance | Luminance SD | Mean gradient | Gradient p95 |
|---:|---|---:|---:|---:|---:|
| 0 (OFF) | 112.3, 181.2, 193.4 | 167.5 | 6.94 | 5.78 | 21.16 |
| 0.25 | 112.4, 181.6, 193.4 | 167.7 | 9.59 | 7.29 | 24.40 |
| 0.50 | 133.9, 189.0, 196.8 | 177.8 | 16.28 | 14.44 | 34.47 |
| 0.75 | 137.2, 190.6, 198.2 | 179.8 | 16.53 | 17.79 | 39.46 |
| 1.00 | 124.4, 187.4, 197.4 | 174.7 | 12.58 | 9.62 | 33.69 |

OFF→0.50: mean luminance +6.1%, luminance SD +135%, mean local gradient +150%. 0.25 is deliberately subtle (+1.1 mean lum, SD +38%, gradient +26%). The 1.0 gradient being lower than 0.75 reflects both pattern phase and saturation/brightening, not a monotonic quality curve. No flicker sweep, temporal stability metric, reduced-motion check, other time-of-day/weather capture or human preference study was done.

## 5. Performance results

Sampling ≈100 ms; n = number of probe samples. `frameMs` is CPU frame time in ms from runtimeProbe/world.stats (≈ simMs + renderMs submission), `gpuMs` is the GPU timer's latest completed frame in ms, FPS is the runtime's smoothed value on a 60 Hz capped/VSync Studio display. Percentiles are nearest-rank over raw samples. Draw calls/triangles are whole-world dynamic values (particles, creatures, LOD states move), not isolated water counters.

### 5.1 One habitat — Autumn Hollow solo, High, habitat view

| Metric | OFF (0) | ON (0.5) | OFF−ON reading |
|---|---:|---:|---|
| Samples n | 114 (3 phases) | 113 (3 phases) | |
| FPS mean | 59.979 | 59.991 | both at display cadence; no difference claim |
| CPU frame ms mean / p50 / p95 | 4.733 / 4.718 / 5.044 | 4.666 / 4.610 / 5.116 | difference −0.067 ms within sample spread |
| sim ms mean / render ms mean | 1.371 / 3.291 | 1.245 / 3.351 | scene activity noise |
| GPU ms mean / p50 / p95 | 3.991 / 3.776 / 6.545 | 3.874 / 3.576 / 6.511 | difference −0.117 ms (≈−2.9% of mean) not a speedup claim; spread overlaps |
| GPU ms min / max | 2.225 / 7.888 | 2.135 / 8.608 | |
| Renderer draw calls mean (phase range) | 831.8 (825.6–843.4) | 834.1 (825.9–845.6) | dynamic scene, shader adds no call |
| Renderer triangles mean | 1,048,650 | 1,056,135 | dynamic scene |
| JS heap mean MB (`performance.memory.usedJSHeapSize`) | 103.20 | 103.39 | +0.19 MB noise, not leak evidence |
| JS-side GPU resource estimate MB | 27.78–27.79 | 27.78–27.79 | no new geometry/texture counted |
| Textures / programs observed | 11 / 31–32 | 11 / 32 | program count grew toward steady state in both states |

Per-phase solo GPU means (ms): OFF 4.188, ON 3.647, OFF 4.081, ON 4.303, OFF 3.704, ON 3.665. The direction flips between pairs, supporting “no measurable difference” rather than improvement.

### 5.2 Four connected habitats — 36 tiles, High, world overview

| Metric | OFF (0) | ON (0.5) | Reading |
|---|---:|---:|---|
| Samples n | 117 (3 phases) | 118 (3 phases) | after 20 s warm-up |
| FPS mean (min) | 60.465 (58.70) | 60.613 (59.45) | nominal 60 Hz; values above 60 are timer jitter |
| CPU frame ms mean / p50 / p95 | 9.124 / 9.136 / 10.159 | 8.560 / 8.602 / 9.438 | no ON overhead; OFF first phase was slightly colder |
| sim ms mean / render ms mean | 1.802 / 6.415 | 1.553 / 6.193 | scene activity noise |
| GPU ms mean / p50 / p95 | 8.613 / 8.007 / 13.394 | 8.443 / 7.926 / 11.646 | difference −0.170 ms (~−2%); not a speedup claim |
| GPU ms min / max | 6.429 / 14.642 | 6.479 / 14.927 | same spread |
| Renderer draw calls mean | 1,273.0 | 1,268.4 | dynamic props/particles; no added call |
| Renderer triangles mean | 3,400,424 | 3,411,502 | dynamic scene |
| JS heap mean MB | 183.39 | 183.89 | ≈ +0.5 MB, short run only |
| JS-side GPU resource estimate MB | 459.20–459.23 | 459.20–459.23 | unchanged; estimate only |
| Textures / programs observed | 21 / 57–59 | 21 / 58–59 | lazy program growth in both |

Steady-state sensitivity after the first ON phase (phases 2–5): OFF n78 CPU 8.796 ms / GPU 8.504 ms; ON n79 CPU 8.657 ms / GPU 8.471 ms. Whole warm-run phase GPU means (ms): OFF 8.832, ON 8.387, OFF 8.643, ON 8.535, OFF 8.365, ON 8.406. All alternating values overlap; conclusion is **no measurable regression in this Studio sample, no speedup claimed**.

Renderer breakdown at the probe (warm meta): total main 3,321,256 triangles + 54,300 shadow triangles, 1,216 draw calls/meshes; props 3,058,738 triangles and 892 calls; terrain+water 124,762 triangles and 118 calls; scatter 31,064 triangles and 13 calls. Water's cost is tiny fragment work inside the existing terrain/water count; this prototype changes only that fragment branch.

## 6. What this does and does not establish

**Established (real execution):** the opt-in procedural term compiles in the real shared water material, becomes visible only on positive strength, produces a controlled warm filament network on shallow pond pixels, and in this Studio Chromium setup adds no measurable frame-time/GPU-time/memory/draw-call regression at strength 0.50 on one habitat and on the four-habitat overview. Default ships effectively OFF (uniform 0).

**Not established / open risks:**
- Not a controlled with/without validation of visual quality; no human art review; all images provisional. `trial`, not `validated`.
- Only Studio Chromium automation, not the Electron Desktop shell, transparent desktop compositor, packaged exe, or real player profile. No OS-level process working set, real CPU utilization percentage or driver VRAM measurement; JS heap and JS-side resource estimate are proxies. FPS is VSync-capped at ~60 so a small GPU-time delta cannot be resolved as FPS.
- The extra uniform branch is compiled even at zero; overhead of the dormant branch versus untouched main was not isolated. A production adoption should compile a dedicated opt-in material variant or content flag instead of always including dead shader text.
- Not coupled to daytime/weather/clouds: adding warm light at night or under heavy overcast would be physically/semantically wrong. No temporal fade or reduced-motion option. The additive tint is a hardcoded warm approximation using existing `uReflect`; not yet palette/content-driven or OKLCH-audited.
- It is an in-shader stylised surface network, not real underwater caustics projected on pond bed, plants or fish as in the source. At high strengths it may read as marbling/over-bright foam rather than caustic light. Only Autumn Hollow High at 14:00 was reviewed; rain, snow, dusk/night, other three habitats and close-up framing not reviewed.
- Short alternating runs only; no soak/leak conclusion. World warm run still had lazy program/geometry count drift and timer jitter. Raw evidence is local; committed raw JSON is the verifiable copy.

## 7. Next safe checkpoint (proposal only)

1. Art/creative owner reviews stills and motion for strengths 0.25–0.50 in Autumn Hollow and at least one cool-palette habitat; reject if the extra shimmer disturbs matte cozy calm.
2. If wanted, expose as an optional content-driven water look, gated by daylight/cloud/weather and palette-resolved tint, compiled only when enabled; keep default unchanged for existing scenes.
3. Re-run fixed-view off/on in real Electron Desktop with one and four habitats (including transparent window and min/eco tiers), check temporal stability, then decide whether to promote beyond `trial`. No production integration or validation is claimed now.
