# P03 "Living & Reactive Environment" — Technical Lead Plan

TASK-ID `p03-lead-plan` · author `P03LeadSonnet` (character-motion-artist acting as Technical Lead) · status **provisional** (nothing here is approved; approval stays a human action in the Studio).
Evidence directory: `reports/p03/reference/` (frames, timestamped contact sheets). Probes/helpers: `reports/tmp/p03/ff/`.

Legend: **[OBS]** seen in a frame/sheet at the stated timestamp · **[CODE]** read in the repo at the named symbol · **[URL]** read at the cited URL · **[INFERENCE]** not observed or read — a hypothesis to validate · **[DESIGN]** a decision proposed by this plan.

This document does not implement runtime features. No source, content, schema or save file was changed.

---

## 0. What the lead did and did not read

### 0.1 Skills (all 8 required exist at `.claude/skills/<id>/SKILL.md`)

| Skill | Read | Notes |
|---|---|---|
| threejs-precipitation-surfaces | full (72 lines) | build order envelope → volume → surface mask → optical response → residue; snow height+normal from one field; no snow on vertical faces; puddle needs mask+normals+ripples; no per-drop allocation; warns about a GPL wet-puddle example (reference only) |
| threejs-weather | full (170) | camera-anchored volume; storm = rain leaned on (slant ∝ v²) not a second system; lightning on its own light, thunder delayed by distance; "falling" vs "settled" snow are two variables; gate relight on slow values |
| gamedev-foliage | full (123) | radial canopy normals; wind weighted by vertex colour, driven by *world-space* noise so gusts travel, two frequencies; chunked distance-limited instanced grass, shadows off; root colour = ground colour |
| create-game-vfx | full (20) | every effect states trigger/owner/duration/cap/cleanup/reduced-motion; pooled; idempotent cleanup |
| 3d-falling-leaves | full (54) | two-sided leaf, tumble coupled to lateral slip, shared wind + per-leaf variation, bounded integration, wrap/fade |
| threejs-shaders | **partial: lines 1–300 of 497** | `onBeforeCompile` chunk patching, uniforms, instanced attributes (matches `patchWorldShader`). Lines 301–497 not read. |
| threejs-performance | **partial: lines 1–300 of 391** | measure `renderer.info`, instancing/batching, no allocation in loop, fill-rate cost. Lines 301–391 not read. |
| game-feel | full (191) | hit-stop, tweens, squash/stretch, trauma shake — used for shake-off and landing reactions |

The brief's own item-9 skill list (blender-core, blender-asset-qa, blender-animation, threejs-animation, threejs-materials, game-ai, game-feel) differs from the 8 above; per-package mandatory skills below combine both lists by relevance. Skills not read by the lead (blender-*, threejs-animation, threejs-materials, game-ai) are only *assigned*, not summarised.

### 0.2 Repo documents read
`reports/tmp/p03/P03-BRIEF.md` (full, incl. ENV-01..13), `AGENTS.md`, `OMP-QUALITY-PROTOCOL.md`, `bible/07-lighting-camera-environment.md` (ch.07 "Weather, surface interaction and environmental memory"), `content/techniques.json` (19 records), `content/environment.json`, `src/core/{weather,surfaces,schema}.ts`, `src/render/{precipitation,precipitationField,surfaceView,water,materials,treeMotion,scatter,fx,ambient,creature}.ts`, `src/world/{world,agent}.ts` (the parts named below), perf baselines `reports/m03/perf-*.json`, `reports/p02/desktop-*-performance.json`.

---

## 1. Reference videos: mapping and observations

Files are in `C:\Users\phcar\game-learning\technic\`. **Mapping was made by content**, not by CreationTime order or by the brief's numbers: no CreationTime ordering reproduces the brief's numbering (the CreationTime-ascending 27th file is the boomerang clip, not the 2D→3D face clip). The mismatch is a finding; use this table, not "Nth by CreationTime".

| Brief # | Role | File (technic\) | Length / format | CT rank |
|---|---|---|---|---|
| **17** | Weather (required) | `Your game's rain is just grey lines. Here are 7 weather effects that make it feel alive 🌧️⛈️❄️🌫️.mp4` | 90.7 s, 720×1280, 30 fps | 20 |
| **20** | Game-feel / LOD of grass (required) | `What players see in our game vs. whats actually happening 👀#gamedev…mp4` | 41.9 s | 1 |
| **27** | 2D→3D layered faces / leaf cards (required) | `How to make 2d to 3d with layer face..mp4` | 31.9 s, 1080×1920 hevc | 22 |
| 19 | Water dragon (supporting) | `How to make a Suiton-style water dragon feel good (5 steps)…mp4` | 61.6 s | 26 |
| 11 | Mining feel (supporting) | `How do games make mining feel satisfying ⛏️…mp4` | 41.2 s | 5 |
| 26 | Basic hit (supporting) | `How to make hit basic..mp4` | 14.4 s, 360×640, 24 fps | 23 |

Verification: prior-lead single frames were compared with fresh extractions; 25 of 26 matched with mean diff ≤ ~3/255 (`v20-21` 5.9 = sub-second offset; `v26-*` 0.00). Authoritative timestamp-labelled sheets (new, `reports/p03/reference/`): `v17-ts-sheet1/2.png`, `v20-ts-sheet1/2.png`, `v27-ts-sheet1/2.png`, `v19-ts-sheet1/2.png`, `v11-ts-sheet1/2.png`, `v26-ts-sheet1.png`. Reused single frames: `v17-02/19/43/46/64/77/86`, `v20-11/21/25/27`, `v27-08/14/19/23`, `v19-07/35/39/45/50`, `v11-08/25/37`, `v26-0.75/1.25/2.00`. Frame numbers in file names are seconds. FFmpeg: `reports/tmp/p03/ff/ffpath.txt`; helpers `chk.py`, `sheets.py`.

### 1.1 Video 17 — "7 weather effects" (the key one) · sheets `v17-ts-sheet1/2.png`, frames `v17-19/43/46/64`

Shape [OBS]: an isometric floating island with one tree, a cube creature and puddles. Each effect is shown BEFORE/AFTER with a caption and a 7-segment progress bar.

| t (s) | What the frames show [OBS] | Technique read from it | Timing / layering |
|---|---|---|---|
| 0–2 | before/after split panels of the island | frames the comparison format (our acceptance format) | — |
| 4–10 | caption "it's raining… just grey… grey lines falling down"; thin grey diagonal streaks | the **before**: plain streaks with no response | streaks only |
| 12 | "7 kinds of weather" | — | — |
| 14–20 (Effect 1 RAIN) | "PITTER-PAT!" (14 s); captions "ANGLE the rain, SPLASH it on the grass… and RIPPLE the puddles"; slanted rain; ripple rings in puddle; creature standing in a puddle at 19 s (`v17-19.png`) | **slant by wind + splash events at impact + ripple rings in puddles** | three layers: streak (continuous), splash (event at impact), ripple (event on water) |
| 22–30 (THUNDERSTORM) | darker sky, heavier rain; "FLASH the whole sky… thunder hits a beat LATER"; "KRA-KOOM!" at 30 s | storm = same rain intensified + flash + **delayed** thunder | flash first, audio/shake a beat later |
| 32–38 (HAIL) | white pellets that bounce on the ground; "CLINK! CLACK!" (32 s) | bouncing pellets (a different particle type from rain) | out of the brief's strict scope |
| 40–48 (SNOW) | "drift down… and pile up softly on everything"; snow cover grows progressively on the island and the tree canopy between 42 and 46 s (`v17-43.png`, `v17-46.png`); puddles stay dark/purple, ice-like (46 s); white-dot flakes | **fall (particles) and settle (surface cover) are two separate layers**; cover accumulates on tops of ground *and* canopy | falling first, coverage grows over seconds |
| 50–54 (FOG) | "Roll in soft layers of mist… fade out everything far away" | layered haze; out of scope (we already have `uHaze`) | — |
| 56–62 (WIND) | "Bend the trees from the bottom up… blow leaves across the screen"; small green leaf sprites at the edges | **bottom-up weighted bending + leaves carried by the same wind** | tree bend and leaves share one wind |
| 64–70 (HEATWAVE) | sun disc, "BZZZZ…", "Make the air shimmer… crank up the sun" (`v17-64.png`) | refraction shimmer; out of scope | — |
| 72–80 (BONUS RAINBOW) | "After a quick shower, bring the sun back out… fade the rainbow in slowly" (`v17-77.png`) | **sequence rain → clear is itself a payoff** (drying/aftermath) | slow fade-in after rain stops |
| 82–88 | final before/after panels, then CTA (`v17-86.png`) | — | — |

Before/after: grey streaks over an unchanged island → angled rain + splashes + puddle ripples; unchanged canopy → snow-capped canopy and ground.
Takeaways used in the plan: (1) every precipitation type needs an *impact/settle response*, not just falling geometry; (2) wind is one shared cause for tree bend and for leaf carry; (3) the aftermath (wet/drying/puddles) is part of the effect; (4) fall and settle are separate state variables.
Not claimed: any shader, library or formula — a 90 s video shows no source.

### 1.2 Video 20 — "what players see vs. what's actually happening" · `v20-ts-sheet1/2.png`, `v20-11/21/25/27`

| t (s) | Frames show [OBS] | Technique |
|---|---|---|
| 0–8 | third-person character walking through a dense meadow with flowers/trees everywhere; subtitle "in reality there isn't" at 7–8 s | illusion of a full field |
| 9–17 | split screen: character view above, the same space from a distance below (subtitle: the game only renders grass where you're looking) | view-dependent population |
| 18–23 | top-down wireframe, black dense blade patches only within a limited square grid of chunks with a dense centre | **chunked, bounded grass window around the player** |
| 24–26 | close shot; "the further away… the thinner it gets" | **density thins with distance** |
| 27–32 | depth-of-field blur plus sparse grass hides the falloff | hide the transition (DoF / density feathering) |
| 33–41 | wide view, "techniques like this keep games from lagging"; CTA | justification = performance |

Before/after: "looks infinite" vs. "bounded chunk window". Relevance: P03 grass bending/trail (§13-A) must stay inside the existing bounded per-tile instanced grass (`scatter.ts`, `meadow.ts`), and effects (snow on grass, bend memory) must be bounded to the same window around creatures instead of covering the world.

### 1.3 Video 27 — "2D→3D layered faces" (leaf-card canopies) · `v27-ts-sheet1/2.png`, `v27-08/14/19/23`

| t (s) | Frames show [OBS] | Technique |
|---|---|---|
| 0–2 | top-down painted forest, pill "NO TREES? NO PROBLEM!" | — |
| 3–6 | "Every clump of leaves is just a flat card" — canopy made of many flat leaf cards | cards, not meshes |
| 7–9 | "So why do they look round?" cards edge-on form a thin dark sliver; dark hairy sliver silhouette | the failure mode to avoid |
| 10–13 | "Every card turns to face you" (camera-facing cards), "see through them" | camera-facing billboard cards |
| 14 | "Something inside" — smaller green inner core blob + trunk fill gaps (`v27-14.png`) | opaque inner core hides see-through gaps |
| 16–22 | "ADD A GRADIENT… dark bottom, bright top… what's on the ground" — vertical yellow→dark-green gradient (`v27-19.png`) | vertical tint gradient grounds the volume |
| 22–23 | tree base with ground flowers and a dark root patch (`v27-23.png`) | root colour ties to ground |
| 24–27 | "now they can be anything" (blue snowy-cap tree, purple ring tree); finished scene | one canopy recipe, restyled per season/biome |
| 28–31 | outro | — |

Relevance to P03: seasonal canopy states (autumn tint, snow cap) on cards need the same "gradient + core" treatment so snow/wet overlays don't reveal flat cards; the repo already has `baked-depth-impostor` (technique, trial) and the `PB_DECIDUOUS` autumn tint path in `materials.ts`. Snow on canopies (WP4) must be applied in object-local up-direction using the radial canopy normals (gamedev-foliage), not on the card plane.

### 1.4 Supporting videos

**Video 19 — water dragon (5 steps)** · `v19-ts-sheet1/2.png`, `v19-07/35/39/45/50`.
0–2 s finished "after" ribbon around an orange block with a puddle. 12–14 s step 1 "PULL IT UP! GLOOP!"; 16–24 s step 2 "ONE LONG RIBBON" (white crest, cyan body, loose drops peel off); 26–30 s step 3 "CLIMB, THEN DIVE" (corkscrew); 32–38 s step 4 "IMPACT FRAME!" + "SPLOOSH!" spiky crown and ring, freeze frame; 40–46 s "But look at the floor. Bone dry." then step 5 "LET IT FALL": teardrops rain down, splash, leave; "DRIP."; the block is soaked and a puddle forms; 48–56 s "teardrops rain down, splash, and leave puddles that slowly dry", puddle shapes spread, ripples at 54–56 s.
Technique [OBS]: **effect → impact → residue (wet object + puddle that slowly dries)**. Direct support for B (rain→wet→puddle→ripple→dry) and for the creature wet look.

**Video 11 — mining feel** · `v11-ts-sheet1/2.png`, `v11-08/25/37`.
Cumulative steps: 5–8 s CRACKS (progressive per hit), 10–13 s CHIPS (chips, dust, spark), 15–18 s SOUND ("TOK!"), 20–22 s SHAKE (dust, pick bounces), 23–28 s THE BREAK ("SMASH!", debris, dust), 32 s glint, 35–40 s before/after.
Technique: **contact → particle event + progressive persistent state + sound + small shake**; same chain our foot/land contact needs (`surfaceContact`) for snow/puddle/leaf scatter.

**Video 26 — basic hit** · `v26-ts-sheet1.png`, `v26-0.75/1.25/2.00`.
"Animation Basic 3": three panels (1 Linear, 2 Ease + details, 3 Ease + details + exaggeration: squash/stretch, anticipation, overshoot); hits at ~1.0, 4.5, 8.5, 12.0 s, loop ~3.5–4 s.
Technique: easing + exaggeration; use for creature **shake-off** (anticipation → overshoot → settle) and landing scatter; ties to the `game-feel` skill.

---

## 2. External references

Reachability was tested with the lead's web reader on this date. Anything not fetched is marked **UNREACHABLE** and only general knowledge is used, flagged [INFERENCE]. No code is copied from any source; "adapt" means re-derive in our own code (and our `content/*.json` numbers).

| # | Source | URL | Reached | Licence | What was read / key principle (verified [URL]) | Adaptation for Pocket Biomes (file/symbol) |
|---|---|---|---|---|---|---|
| 1 | GDC "Procedural Grass in Ghost of Tsushima" (Wohllaib, 2021) | https://www.gdcvault.com/play/1027033/Advanced-Graphics-Summit-Procedural-Grass | **abstract only** (slides gated) | proprietary talk | Abstract: individual GPU-generated blades with their own procedural appearance and animation within memory/performance limits; techniques to animate individual blades and to make thousands look like a natural field | Only the abstract is claimed. Our grass stays instanced per tile with a `sway` attribute (`scatter.ts: grassTuft`); blade-level shading details NOT taken from the talk |
| 2 | GDC "Blowing from the West" (GoT wind) | not located (GDC Vault guess `1027034` is a different talk) | **UNREACHABLE** | — | nothing verified | Wind design below is our own; any "GoT does X" statement is [INFERENCE]. The *ideas* we use (a wind field with large travelling gusts + small turbulence, per-asset stiffness) are in the brief and in the gamedev-foliage skill, which is where we cite them from |
| 3 | PlayStation Blog GoT VFX article | guessed URL returned HTTP 404 | **UNREACHABLE** | — | nothing verified | not used |
| 4 | SimonDev `Quick_Grass` | https://github.com/simondevyoutube/Quick_Grass | README + file listing | MIT | README: grass based on the GDC GoT talk; shader files `public/shaders/grass-lighting-model-vsh.glsl`/`-fsh.glsl`, `wind-lighting-model-*.glsl`; `src/base/render/grass-component.js` | Shader internals were **not read** — only that wind and lighting live in separate GLSL modules. Design echo: separate wind GLSL chunk shared by grass and others (our `windChunk.ts`, WP1). Function-level claims are [INFERENCE] |
| 5 | Lagarde "Water Drop 2a" | https://seblagarde.wordpress.com/2012/12/27/water-drop-2a-dynamic-rain-and-its-effects/ | first 300 of 736 lines | blog; no code licence stated → reference-only | Splashes spawned at positions from rays or a top-down depth map (256², 20 m frustum, ≈7.8 cm cells); raindrop streaks and splashes are independent systems; depth map doubles as a sky-occlusion/shelter test; drips from roofs/trees after rain stops reuse the same map; timings in Remember Me: depth map 0.20–0.32 ms, splashes ≈0.25–0.33 ms | Maps onto `PrecipitationField` (`build`, `exposure`, `hit`) which already buckets occluders into a grid; add "drip after rain" from canopy anchors (WP4) driven by the same exposure test |
| 6 | Lagarde "Water Drop 2b" | https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/ | first 300 of 571 lines | reference-only | Surface types 1 dry / 2 wet / 3 drenched / 4 puddle; **two flood levels** (puddle vs hole/crack) that rise by intensity×time and fall slowly, puddles slowest; wet level rises fast and decays after rain stops; thin water keeps the surface normal, thick water fills discontinuities; only exposed surfaces get wet (depth map from rain direction); **"each dynamic object has its own wet level which increments under rain and decrements under cover"**; ripples = one tiling ripple normal map in world XZ, 4 layers enabled per quarter of intensity, ripple only where accumulated water exists; mask ripples off vertical faces; "no ripples if not enough water" | WP3 (wet/puddle/ripples: `SurfaceState.advance`, WEATHER ground chunk), WP5 (per-creature wet level, `CreatureWeather`). Our water channel already has a puddle fill threshold; we add the second (slow) decay and the ripple intensity layering |
| 7 | Lagarde "Water Drop 3b" | https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/ | fetched | reference-only | Wetting darkens diffuse by `lerp(1, 0.2, porosity)×wet`, boosts gloss only on porous materials; metal/smooth skip darkening; drying is non-homogeneous, specular fades before darkening; wetting is near-instant, drying can be a ~1 min lerp in games; puddles dry slower | Directly addresses "no glossy plastic": darken + gloss limited by a per-profile `porosity` (profiles g/p/s/w already exist in `surfaces.profiles`). WP3/WP5 |
| 8 | Cyanilux "Rain Effects Breakdown" | https://www.cyanilux.com/tutorials/rain-effects-breakdown/ | first 300 of 419 lines | tutorial; licence not stated → reference-only | Stretched-billboard rain particles in a camera-following box; ripple normal = per-cell randomised timing + ring sine mask, baked to a 16-frame flipbook sampled in world XZ with normal strength ≈0.2; raindrops on tops via `smoothstep(normal.y)`, sliding drops on sides; occluder mask for ripples under cover (circle mask or top-down depth) | WP3 ripple field: our own procedural cell ripples in `groundWeatherChunk.ts` instead of a baked flipbook; occlusion via existing `exposure` |
| 9 | Unity "Production Ready Shaders" (Shader Graph sample), Weather section | https://docs.unity3d.com/Packages/com.unity.shadergraph@17.0/manual/Shader-Graph-Sample-Production-Ready-Detail.html | first 300 of 384 lines | page states no code licence → reference-only (docs) | Weather subgraphs `Rain`, `Rain Floor`, `Rain Props`, `Rain Rocks`, components `Puddles`, `PuddleWindRipples`, `RainRipples` (four `RainRipple` instances, each with own scale/position/timing), `Rain_Drops` (top-down world-space, static objects only), `Rain_Drips` (drip speed from permeability), `Wet` (darken + saturate + smoothness by permeability), `Snow` (tops only, emissive sparkles). Page states "applying all effects at once is a bit expensive; choose the subset per object type" | Validates **per-object-class weather subsets**: ground (wet+puddle+ripple), props (wet+drops+snow cap), rocks (drops+drips). Our shader has a ground path and a prop path (`WEATHER_FRAGMENT`); WP1 splits them into two chunks, WP3/WP4 own one each |
| 10 | three.js GPGPU water | `examples/webgl_gpgpu_water.html` raw URL returned only `llms.txt` (not found at that path) → **UNREACHABLE as named**. Fetched the current sibling https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_compute_water.html instead | read 300 of 650 lines | MIT (three.js) | 128×128 height grid, ping-pong buffers A/B + previous-height buffer, `newHeight = (n+s+e+w)*0.5 − prev` × `viscosity` (0.96), a `cos` bump to indent at the pointer; normals from neighbour differences. (The WebGL variant is [INFERENCE] to use the same wave equation.) | If a wave field is needed (WP2) it is a small bounded tile near the pond only, advanced at low rate; ripples from events are injected as impulses (`ripple(x,z,strength)` already exists in `water.ts`) |
| 11 | `jeantimex/threejs-water` | https://github.com/jeantimex/threejs-water | fetched | MIT (from Evan Wallace 2011) | 2D wave equation by discrete Laplacian in ping-pong GPU buffers; files `src/shaders/WaveSimulation.frag`, `WaterRipple.frag`, `WaterNormal.frag`, `src/water/WaterDisplacement.ts`; pitfalls: displacement scale instability, float-target precision (half-float fallback) | Same use as #10; **no** raytraced caustics |
| 12 | `mqnc/cheapwater` | https://github.com/mqnc/cheapwater | fetched (only `index.html`) | MIT | Ripple sprites rendered into a normal buffer, summed (alternating ±0.5 additive via `renderOrder`); `MeshStandardMaterial.onBeforeCompile` adds three rotated normal layers + the ripple normal scene; screen-space | Already in the Technique Library as research `cheapwater`. We keep our uniform-ring approach (`water.ts: MAX_RIPPLES`) extended to a world-anchored ring buffer rather than a screen-space buffer (screen-space masks would swim when the camera rotates — criterion E) |
| 13 | Ibrahim Afara "Dynamic Snow Footprints" | search for the page failed (Bing returned unrelated results) | **UNREACHABLE** | — | nothing verified | Footprint design is ours: marks + coverage (`SurfaceState.contact`, marks ring) — see #14 for a verified analogue |
| 14 | `Zhibade/interactive-snow-unreal` | https://github.com/Zhibade/interactive-snow-unreal | fetched | MIT (README disclaims production readiness) | Hole-shape stamps drawn into a render target at the interactor's collisions; "infinite" surfaces only track an area around the player; material functions `MF_Displacement` (white = hole, black = raised), `MF_ObjectSnow` (snow on objects blended by object Z axis with world UV), `MF_CustomUvTransform`; components `InteractiveSnowComponent` / `SnowInteractorComponent`; needs soft vertex normals | Equivalent to our `SurfaceState` marks + `snow` channel with a bounded window; "object-local up-axis snow on objects" maps to ENV-11 (WP4) |
| 15 | Adrián Ferrando Mazarro "Snow Shaders" | search failed | **UNREACHABLE** | — | nothing verified | Snow-shader work relies on skill `threejs-precipitation-surfaces` (height+normals from one field, up-facing filter) |

Summary: 9 of 15 sources were read (fully or in part); 5 are unreachable here (#2, #3, #10-as-named, #13, #15); #1 gives only an abstract. The plan never depends on an unreachable source.

---

## 3. Current implementation (verified by reading code) and what the brief still needs

### 3.1 Systems that already exist (extend, never duplicate)

| System | File:symbol | What it does today [CODE] |
|---|---|---|
| Weather state | `src/core/weather.ts: Weather` (`step`, `configure`, `setPreview`, `setSeason`) | rain/snow/season envelopes following `config.cycle` (7 entries, `transition 2.5`); `WeatherMode` = rain\|snow\|clear. **No wind, temperature or precipitation type** |
| Persistent surface memory | `src/core/surfaces.ts: SurfaceState` | per-tile cell grid; channels `CHANNEL {wet,water,snow,leaf,petal,deform,grass}`; `SAVED = CHANNEL.grass` (grass not saved); `advance(dt,rain,snow,windX,windZ)` at `hz 8`; `contact(...) → SurfaceContactResponse{kind,splash,powder,dust,leaves,petals,carry}`; `deposit`, `setShelter`, `seed`; marks ring `MARK_LIMIT 120` (snow\|mud\|wet\|soil); `snapshot()/restore()` version 1 |
| Rain/snow particles | `src/render/precipitation.ts: Precipitation.update` | two instanced pools `MAX_PRECIPITATION 512`, count by `precipitationCount(budget, envelope, quality)`; one shared tilt from wind; per-particle `hitAt` lookup then `onImpact(kind,x,z,hit)` and recycle |
| Exposure/hit | `src/render/precipitationField.ts: PrecipitationField` (`build`, `exposure`, `hit`, `top`) | occluder ellipsoids bucketed in cells; highest receiver (soil/grass/stone/water/foliage/roof; creature added in world) |
| Surface rendering | `src/render/surfaceView.ts: SurfaceView` | ≤256² RGBA8 DataTexture (r wet, g water, b snow, a grass pressure) → `uSurface/uSurfaceRect/uSurfaceLook`; instanced snow drifts `MAX_DRIFTS 384`, litter `MAX_LITTER 320`, marks `MAX_MARKS 120`, ripple rings `MAX_RIPPLES 8` (`RIPPLE_AGE 0.72`) |
| World shader | `src/render/materials.ts` (`WorldUniforms`, `VERT_HEADER: pbWindOffset`, `WEATHER_FRAGMENT`, `patchWorldShader`, key `pb-world-v5`) | wind (global direction, travelling sine, gust, flutter, perpendicular), creature push `uPush` (one creature), ground-pressure bend, 4 impulse shakes; ground puddle/snow/dampness; props `PB_WEATHER` wet/snow cap from global `uSurfaceLook`; `PB_DECIDUOUS` autumn tint |
| Water | `src/render/water.ts: WaterSurface` | `MAX_RIPPLES 8` ring ripples (`ripple(x,z,strength,time)`), noise waves, SDF shoreline foam, ripple age 2.6 s |
| Particles | `src/render/fx.ts: Particles` | pools leaf 90 / petal 110 / splash 60 / dust 40 / sparkle 50; `update(dt,time,env: FxEnv)` with `onSplashLand`, `onLand` |
| Wind runtime | `src/world/world.ts: PocketWorld.update` | gust timer (`gustEvery`, envelope 1.6 s up / 3.2 s down), `uWind` uniform, `windVector` (x,z = dir × strength × 0.35, y = gust × gustStrength) passed to precipitation, fx and `surface.advance` |
| Rain/contact glue | `world.ts: weatherHitAt` (l.869), `weatherImpact` (l.884; rain only, throttled 0.11 s), `surfaceContact` (l.907), `kickLitter` (l.951), `leafLanded` (l.1218), `carriedWater` (l.122), `surfaceEvents` counters (l.130), `senseEnvironment` (l.802, every 0.75 s), `setWeatherPreview` (l.859) | ad-hoc; no shared event API |
| Creature agent | `src/world/agent.ts: CreatureAgent` (`surfaceContact` hook, `context(kind, point, value)`) | per-foot contacts `{kind, foot, intensity}`; reaction hooks |
| Tree motion (lab only) | `src/render/treeMotion.ts: WindSim`, `TreeMotion`, `Anchor` kinds (leaf-fall, petal-fall, rain-drip, snow-accumulation, insect-perch, creature-shelter) | **used only by `src/studio/treeLabView.ts`**; runtime trees use `pbWindOffset` through the `sway` attribute (`props.ts` `setSway` for `swayMaterials`) |
| Config | `content/environment.json` (`wind`, `grass`, `weather`, `surfaces`, `vfx.leaves/water/dust`, `clock`, `haze`, …), schema `src/core/schema.ts` (`WeatherDef`, `SurfaceProfile`, `EnvironmentSchema`; `wind` ≈l.863, `grass` ≈870, `weather` ≈871, `surfaces` ≈872, `vfx` ≈910) | `wind.speed` is not consumed anywhere found |
| Technique Library | `content/techniques.json`: `reactive-surface-memory` (trial), `ripple-on-contact`, `instanced-vegetation-clusters`, `spring-secondary-motion`, `stimulus-driven-reactions`, `baked-depth-impostor`, `alternating-ab-desktop-perf`, `gpu-timer-query`… | the basis to extend |

### 3.2 Gap analysis against brief §2–§8 and ENV-01..ENV-13

"Meets" = already satisfies the brief item (verified by reading code; **not** by running it). Verdicts: **Y** yes · **P** partial · **N** no.

| Item | Existing (file:symbol) | Meets | Exact gap |
|---|---|---|---|
| §2 shared state: wind direction/strength/gusts/turbulence | `world.ts` gust timer → `uWind`; `materials.ts: pbWindOffset` | P | single global direction; gust is a *time* envelope not a *travelling front in space*; no turbulence noise; no CPU sample API (consumers receive the pre-scaled `windVector`); `wind.speed` unused; precipitation/fx/water use the vector, not a shared field |
| §2 precipitation intensity + type | `Weather.rain/snow` | P | no type (rain/snow/hail/mixed), no temperature, no wind-gust-coupled slant (`wind*drift`, not v²) |
| §2 exposure & shelter | `PrecipitationField.exposure`, `SurfaceState.setShelter`, `cell.sky` | Y | none for ground; no equivalent for creatures (WP5) |
| §2 wetness / puddle depth+coverage | channels `wet`, `water`, `basin`, `retention`, `puddleThreshold` | P | puddle coverage is a single fill with one decay; no slow "puddle decay vs fast wet decay" split (Lagarde 2b); no per-profile porosity darkening |
| §2 snow, leaf, petal accumulation | channels `snow`, `leaf`, `petal`; `deposit`, `leafDrift` | P | leaf drift only to the downwind 4-neighbour at the same y; no gust lift; snow only on ground cells |
| §2 temperature / drying / melting | implicit: `evaporation`, `melt` constants | N | no temperature variable; melt is a constant (`melt×(1−snow)`) not tied to season/clock |
| §2 local disturbances | `deform` channel, `grass` channel, `marks` ring | P | recovery is a rate (`grassRecovery 1.4`, `recovery 0.045`), no spring/overshoot; one pusher only (`uPush`) |
| §2 "persistent separate from transient; correct elevation; no stamp bleed between vertically separated surfaces" | `SurfaceState.at(x,z)` returns one cell per xz with its `y` | **P (risk)** | one cell per xz per tile: stacked platforms/overhangs would share a cell; marks store `cell` + y but the view samples a 2D texture by xz. Needs an explicit **layer key** (cell.y band) on stamps, and a y-compare in `SurfaceView` marks/ripples. Seam transfer is already restricted to near-level connected seams (Bible ch.07) |
| §3 living wind, trees (ENV-01/02) | `pbWindOffset` weighted by `sway`; `props.ts setSway` | P | wind is not a travelling *spatial* front; one parameter set; `TreeMotion` (damped secondary motion, regions) is lab-only; no per-asset stiffness/phase hook beyond `sway.amount/speed`; no "no detached parts" automatic check |
| §3 grass (ENV-02/03) | `scatter.ts: grassTuft` with `sway`; `pbWindOffset` creature push h<0.6; `uSurface.a` pressure h<0.5 | P | **one creature** only (`uPush` from `agent 0`, `world.ts` l.1118); recovery has no overshoot; push is radial not directional (no trail along motion); no instanced-grass LOD feathering tied to the bend window |
| §4 reactive rain lifecycle clear→light→heavy→stops→drying (ENV-04/05) | `Weather` cycle; `Precipitation`; `PrecipitationField.hit` | P | lifecycle exists as a preview/cycle; no explicit **drying phase** state; rain intensity does not scale impact rate/ripple layers (Lagarde 2b: layers by quarter-intensity); throttle 0.11 s global in `weatherImpact` |
| §4 drips from canopy, canopy attenuation | `exposure` (canopy radius 0.27), foliage hit kind | P | foliage hits are consumed but there is no post-rain drip emitter; attenuation under canopy is binary-ish via `exposure` |
| §4 wetness / roughness / puddles / ripples (ENV-06/07/08) | `WEATHER_FRAGMENT` ground: puddle sheet, dampness darken + roughness, normal wobble; `SurfaceView.ripple` (8 rings) | P | ripples are 8 uniform rings, only on puddle cells/pond; no density by intensity; darken not porosity-aware; puddles uniform depth (no height-aware fill) — `basin` exists but is a scalar per cell |
| §4 creature in puddle: splashes, ripples, wetness up, footprints, gradual recovery | `SurfaceState.contact`, `world.surfaceContact` (splash + ripple), `carriedWater` WeakMap (water carried to dry ground) | P | creature **body** wetness/shader does not exist (only global `uSurfaceLook`); no wet footprints beyond `wet` marks; recovery of the creature look is absent; no wetness in `agent.ts`/`creature.ts` |
| §5 water layers (ambient, wind waves, rain ripples, creature ripples, shoreline, floating debris) (ENV-08/13) | `WaterSurface`: noise waves, ripples, SDF foam | P | waves not driven by wind; rain ripples only via `weatherImpact → water.ripple`; creature ripples exist (surfaceContact); **no floating debris** (`onSplashLand` only ripples; leaves don't float) |
| §6 snow lifecycle (ENV-09/10) | `snowfall`, `snowDepth`, `snow` channel, drifts ellipsoids (384), marks `snow` | P | ground only; no canopy/branch/grass cover; no refill-visible footprints beyond `recovery`; no melt→wet coupling check |
| §6 snow on props / foliage / Curlet (ENV-11) | `PB_WEATHER` snow cap by up-facing from global `uSurfaceLook.z` | P | cap is a global scalar, not per-object accumulation; canopy uses same cap; not object-local; no creature body snow |
| §6 creature snow: grows while still, head/back/up, face readable, shed on motion, powder on strong movement, nothing suspended | `SurfaceContactResponse.powder` (ground powder), no body state | **N** | needs `CreatureWeather` state + shader mask + shake-off event |
| §6 vegetation snow: bends, releases, deposits on ground (ENV-11/12) | none | N | needs per-plant/canopy load + release event feeding `deposit('snow')` |
| §6 footprints from grounded contacts only; persist and refill | marks ring `MARK_LIMIT 120`, `trackLife 48` (s), `contact` from `anim.contacts` foot events | P | grounded-only is true for foot contacts; "refill" = alpha decay + `recovery`, not re-snow from snowfall; verify jump landings and 'bump'/'rest' contact kinds produce marks sensibly |
| §6 melting → wetness | `melt` adds to `wet` | Y | `[CODE]` in `advance`; temperature-driven rate missing (see §2 row) |
| §7 leaves/petals (ENV-12/13) | `Particles` leaf 90/petal 110; emitters per prop by season and gust; `leafLanded → surface.deposit`; `kickLitter`; `SurfaceView` litter 320 | P | emission from props, not **anchor regions** (`treeMotion.ts Anchor` kinds exist but unused at runtime); no gust lift of settled leaves; no floating on ponds; sakura-specific params absent; walk/landing scatter exists (`kickLitter`, `surface.contact → leaves/petals`) |
| §8 creature interaction with real env state | `senseEnvironment` (rain/puddle/snow contexts), `agent.context(...)`, `stimulus-driven-reactions` (trial) | P | contexts are boolean-ish sensors; missing: unexpected-movement look, drifting-leaf watching, shake-off, shelter seeking tied to `exposure`, puddle play; timers must remain stimulus-driven |
| §12 perf | `surfaces.hz 8`, bounded pools, `PrecipitationField` grid, `adaptive` tiers | P | no budget gates for the new systems yet — see §6 |
| ENV-01 shared wind field | above | P | see §2/§3 rows |
| ENV-02 weighted deformation | `sway` attribute | P | OK for roots; add stiffness + secondary lag per class |
| ENV-03 interaction field with damped recovery | `grass` channel + `uPush` | P | multi-pusher, spring recovery, directional trail |
| ENV-04 batched precipitation & debris | `Precipitation`, `Particles` | Y/P | batched already; debris (floating) missing |
| ENV-05 exposure-aware sampling | `PrecipitationField.exposure/hit` | Y (ground) | creatures/props need a CPU exposure query API |
| ENV-06 dynamic wetness materials | ground + `PB_WEATHER` | P | porosity, per-object wet |
| ENV-07 height-aware puddles | `basin`, `retention`, `puddleThreshold` | P | per-cell depth + two decay rates |
| ENV-08 localized ripple fields | `MAX_RIPPLES 8` | P | density by intensity, world-anchored ring buffer, occlusion |
| ENV-09 progressive snow coverage | `snow` channel | P | canopy/foliage coverage |
| ENV-10 persistent surface stamping | marks ring + deform | P | layered elevation key, refill |
| ENV-11 object-local accumulation | global cap | N | per-object accumulators |
| ENV-12 contact-driven particle release | `surfaceContact` powder/dust/leaves | P | vegetation-triggered snow release, creature shake-off |
| ENV-13 lightweight floating debris | none | N | leaves on pond |

Not in the brief's strict scope but present in video 17 (hail, thunder/lightning, fog layers, heatwave, rainbow): none exists in the repo (`Weather.WeatherMode` is rain/snow only; grep of `precipitation.ts`/`weather.ts` shows no lightning/hail). These are **optional, deferred**, not part of the five packages; a rainbow/"sun returns after rain" beat can reuse the new drying phase (P4 of the lifecycle) if a human asks.

---

## 4. Contract decisions (owned by WP1; everything else codes against these)

All numbers go to `content/environment.json`, schema to `src/core/schema.ts` (implemented as sub-schemas in a new `src/core/envSchema.ts` imported by `schema.ts`, so later packages append disjoint blocks). Unit contract: 1 u = 1 m, tile 2 m, unchanged.

### 4.1 Wind sampling API (CPU and GLSL, one formula)

**[DESIGN]** New `src/core/wind.ts`: `class WindField`.
- `configure(cfg: WindFieldConfig)` (from `environment.wind`), `step(dt)` advances time and the gust scheduler (moves the timer now living in `PocketWorld.update`; seeded, deterministic).
- `sample(x: number, z: number, out: WindSample): WindSample` — allocation-free; `WindSample = {x, z, gust, turb}`: horizontal drift in the **current `windVector` units** (so `Precipitation.update`, `Particles.update` and `SurfaceState.advance` can be switched without retuning), `gust` 0..1 local front intensity, `turb` −1..1 small turbulence.
- `sampleAverage(out)` — field value at the world centre for uniform consumers.
- Formula (shared by CPU and GLSL, sines only so both sides agree without hash tables): `front = dot(xz, dir)/λg − t/Tg`; `gust = env(t) × smoothstep(front-wave)`; `turb = Σ two sin octaves of (xz·k + t·ω)`; no texture.
- GLSL: new `src/render/windChunk.ts` exports `WIND_CHUNK` with `vec4 pbWindSample(vec2 xz)` using uniforms `uWind` (**kept exactly as today**: xy dir, z base, w gust — backward compatible) and new `uWindField` (vec4: λg⁻¹, front speed, turbulence amp, turbulence freq). `pbWindOffset` is rewritten to call it. `uWind.w` stays the gust envelope so existing consumers keep working during migration.
- Per-asset: stiffness and independent phase come from the existing `sway` attribute (weight) plus an instance-origin hash already available as `pbOrigin`; new material class table in `environment.json: wind.classes` (`grass`, `foliage`, `trunk`, `petal`, each `{stiffness, flutter, lag}`) replacing the hard-coded constants in `pbWindOffset`.
- Parity proof (tooling, not per frame): `tools/production/p03-wind-parity.mjs` renders a 1-D strip with the GLSL chunk into a float target at fixed `t` and compares against `WindField.sample` (tolerance 1e-3) — a one-off readback in a test harness, not in the game loop.

### 4.2 Surface event API

**[DESIGN]** New `src/core/envEvents.ts`: `class EnvEventBus` — a fixed struct-of-arrays ring (256 slots), synchronous, zero allocation per event; producers `push(type, x, y, z, a, b, source)`; consumers call `drain(handlerTable)` once per update (no closure per event). Overflow drops oldest and increments `dropped` (surfaced in `surfaceEvents` diagnostics).
Event types: `rainImpact` (surface kind, intensity), `footfall`/`land` (agent id, foot, intensity, carried), `bodyBrush` (plant bend), `shake` (agent, strength, wet/snow mass), `leafLand` (kind, on water?), `snowRelease` (mass), `ripple` (radius, power), `drip` (anchor id), `powder`.
Persistence rule: only `SurfaceState` consumers write persistent (saved) channels; everything else is transient and never saved (Bible ch.07 rule retained: no particles/ripples in saves). Save format: **unchanged** — `snapshot()` version 1 stays byte-compatible; new accumulations are either transient or derived on load (verified by loading the existing `reports/m03` save fixtures in a test).
World refactor: the ad-hoc handlers move **unchanged in behaviour** out of `world.ts` into `src/world/surfaceReactions.ts` (`weatherImpact`, surface half of `surfaceContact`, `carriedWater`), `src/world/litterReactions.ts` (`kickLitter`, `leafLanded`, leaf/petal emitters) and `src/world/creatureWeatherSystem.ts` (new, WP5). `world.ts` becomes the wiring point; later packages register systems through an append-only list `src/world/environmentSystems.ts` (one `{name, update(dt, ctx), onEvent}` per entry).

### 4.3 Creature wetness / snow state

**[DESIGN]** Pure state, unit-testable, in `src/core/creatureWeather.ts`: `class CreatureWeather { wet, snow, snowHead, snowBack, shakeRequest, drip }`.
- Inputs per update: exposure to rain/snow (from `PrecipitationField.exposure` at the creature position — same test the ground uses), shelter, ground wet/puddle depth under feet, speed, grounded, temperature.
- Behaviour: `wet` rises with exposure×intensity and with puddle contact, falls with shelter/drying rate (Lagarde 2b: dynamic objects increment under rain and decrement under cover [URL]); `snow` rises only while below speed threshold and up-facing; decreases with motion and with `shakeRequest`; `shakeRequest` fires when mass exceeds a threshold and the agent stops/turns (stimulus-driven; no free timer).
- Render: per-creature uniform `uCreatureWx` (vec4: wet, snow, faceMask 0..1, time) on a per-instance material (the existing creature material already goes through `patchWorldShader`; the uniform is per creature, not global); snow mask uses object-local up (`normal.y`, height from the creature's own bounds) and `faceMask` reserved from the face UV region so the face stays readable (not covered by snow; checked in WP5 captures).
- Save: **not saved** (transient; decays within minutes) → save-format compatibility preserved.

### 4.4 Multi-pusher / bend field (replaces single `uPush`)
`uPush` (vec4, one creature) → `uPushers[4]` (vec4 each: x, z, radius, strength) + a small bend DataTexture `uBend` (R,G = bend vector, B = age) around active pushers, updated ≤30 Hz only in dirty windows. Recovery uses a damped spring (`k`, `c` from `environment.grass.spring`) so grass overshoots slightly and settles — `spring-secondary-motion` technique (trial) is the model. Budget: ≤4 pushers, window ≤64×64 cells.

---

## 5. Work packages (≤ 2 concurrent workers, disjoint file ownership)

Order and concurrency:

```
Wave 1:  WP1 (contract + wind + vegetation bend)   ||  WP2 (water + floating debris)
Wave 2:  WP3 (ground wet/puddle/ripple/snow)       ||  WP4 (leaves, canopy/foliage snow, object-local accumulation)
Wave 3:  WP5 (creature wetness/snow + reactions)   ||  WP6a (harness + A/B perf scripts, in parallel; WP6b runs after WP5)
Wave 4:  WP6b (acceptance A–E, Golden Base doc, review, commit)
```

Dependency note: WP2 may start in wave 1 because it consumes only the *existing* `uWind` vec4 (kept backward compatible by WP1) and the existing `WaterSurface.ripple` API; it switches to the bus/wind field with a small edit in wave 2 **owned by WP2 in the files it already owns**.
`materials.ts` is owned by WP1 in wave 1. WP1 splits `WEATHER_FRAGMENT` into `src/render/groundWeatherChunk.ts` (WP3) and `src/render/propWeatherChunk.ts` (WP4) as a pure move (screenshots before/after must match), after which later packages never edit `materials.ts`.
Merge rule for shared single files: `src/core/schema.ts` (imports only), `content/environment.json` (disjoint top-level keys per package), generated `schemas/*` (re-run `npm run schemas`; the lead resolves), `src/world/environmentSystems.ts` (append-only), `content/techniques.json` (each package adds its own record).

Suggested specialists follow `OMP-QUALITY-PROTOCOL.md`; technical-artist and vfx-artist (Sol) are assumed out of quota — the plan avoids them. GLM workers (no image input) only get packages/steps that are already recipes; sight checks always go to `visual-qa-reviewer`.

---

### WP1 — Shared-state contract, wind field, vegetation bend (ENV-01, 02, 03; brief §2, §3)
**Owner:** `physics-navigation-engineer` (Sonnet). Advisor for shader pieces: `character-motion-artist`.
**Why not GLM:** novel contract design; touches shader, core and world wiring.

**Owned files:** `src/core/wind.ts` (new), `src/core/envEvents.ts` (new), `src/core/creatureWeather.ts` (types only, implemented in WP5), `src/core/envSchema.ts` (new) + `src/core/schema.ts` (import), `src/render/windChunk.ts` (new), `src/render/groundWeatherChunk.ts` + `src/render/propWeatherChunk.ts` (pure move from `materials.ts`), `src/render/materials.ts`, `src/render/scatter.ts` (grass bend inputs only), `src/world/world.ts` (all wiring), `src/world/surfaceReactions.ts`, `src/world/litterReactions.ts`, `src/world/environmentSystems.ts` (new, pure refactors), `content/environment.json` keys `wind`, `grass`, `tests/wind.test.ts`, `tests/envEvents.test.ts`, `tools/production/p03-wind-parity.mjs`.
**Not touched:** `surfaces.ts`, `surfaceView.ts`, `precipitation*.ts`, `water.ts`, `fx.ts`, `agent.ts`, `creature.ts`.

**Observations/references:** v17 56–62 s (bend from the bottom up, leaves share the wind); v20 18–23 s (bounded grass window); gamedev-foliage (travelling world-space gusts, two frequencies); Unity grass detail page [URL] (wind forces vary in direction and gust strength; vertex-shader wind); SimonDev wind GLSL module split (#4, listing only); technique `spring-secondary-motion`.
**Technique IDs:** use `spring-secondary-motion`, `reactive-surface-memory`; add **`shared-wind-field`** (proposed, trial).
**Mandatory skills:** gamedev-foliage, threejs-shaders, threejs-performance, create-game-vfx; (brief) threejs-materials.

**Steps:**
1. Behaviour-preserving refactor first: move `weatherImpact`, surface half of `surfaceContact`, `carriedWater`, `kickLitter`, `leafLanded`, emitters into the two reaction files; split `WEATHER_FRAGMENT` into two chunk files. Gate: Studio screenshots (clear/rain/snow/autumn, fixed camera) identical to pre-change (pixel diff ≈ 0) and `npm test` green.
2. Add `WindField` + `windChunk.ts`; switch `pbWindOffset`, `Precipitation.update` wind input, `Particles` leaf wind and `SurfaceState.advance` wind input to `WindField.sample`; keep the old vec4 `uWind`.
3. Add `environment.wind` fields (below) and schema.
4. Replace `uPush` with `uPushers[4]` + `uBend` spring field; feed from all agents.
5. Introduce `EnvEventBus` and route rain impacts, foot contacts, landings, leaf landings through it (producers unchanged in behaviour).
6. Write tests and the parity probe.

**Data/contract changes (`content/environment.json` + `src/core/envSchema.ts`):**
`wind.front {wavelengthM, speedMps}`, `wind.turbulence {amp, freq}`, `wind.classes {grass, foliage, trunk, petal: {stiffness, flutter, lag}}`, `wind.gust.envelope {rise, fall}` (replace the hard-coded 1.6/3.2 in `world.ts`), `grass.spring {k, c, maxPushers, window}`; remove or wire the unused `wind.speed`.

**Player-visible acceptance (all must PASS; capture = Studio fixed camera + short clip):**
- A1: A gust is visible as a **travelling band** across meadow/trees (frames 0.5 s apart show the front at different world positions; not all plants moving in sync).
- A2: Tree trunks/roots stay fixed; canopy bends increasingly with height; no detached part in a gust at max strength (blender-asset-qa style check on the standing trees — 3 angles).
- A3: Walking through grass leaves a bent trail that recovers with one visible overshoot and settles in ≤ 2 s; two creatures bend grass simultaneously (needs 2 agents).
- A4: Rain slant, leaf drift and tree sway agree in direction at the same instant (one wind).
- A5: `npm test` and `npm run typecheck` green; parity probe max error ≤ 1e-3.
- Perf: within §6 budget vs `perf-clear.json` and `perf-rain.json`.
**Evidence:** `reports/p03/wp1/` — before/after Studio PNGs, a 4 s MP4 of the gust front (ffmpeg), parity JSON, perf JSON.

---

### WP2 — Water layers and floating debris (ENV-08 water side, ENV-13; brief §5)
**Owner:** `character-motion-artist` (Sonnet). Visual review: `visual-qa-reviewer`.
**Owned files:** `src/render/water.ts`, `content/environment.json` keys `vfx.water` and new `vfx.floating`, `tests/water.test.ts` (new), `tools/production/p03-water-proof.mjs` (new).
**Not touched:** anything else (it only *reads* `uWind`; leaf-on-water spawn handoff goes through the bus after WP1).

**References/observations:** v19 48–56 s (puddle shapes spread, ripples at 54–56 s); v17 14–20 s (ripples in puddles); Lagarde 2b (ripples only with enough water; layered by intensity [URL]); three.js compute water + `jeantimex/threejs-water` (bounded wave tile; energy loss `viscosity`; [URL]); `cheapwater` (do **not** use screen space [URL]). (A Unity water reference was not read; none is cited.)
**Technique IDs:** `ripple-on-contact` (trial) extended; propose **`rain-ripple-field`** (shared with WP3: the ring buffer) and **`floating-debris`**.
**Mandatory skills:** threejs-shaders, threejs-precipitation-surfaces, threejs-performance, create-game-vfx; (brief) threejs-materials.

**Steps:**
1. Raise `MAX_RIPPLES` from 8 via a world-anchored ring buffer (`uRipples[N]`, N from config, default 24) with age, radius, power; rings keyed by pond rect (`rect.y`) so a ripple never leaks to another water body.
2. Wind waves: wave amplitude/direction derived from `uWind` (direction, strength) and `uWindField`; calm → glassy, gusts → cats-paws; no texture scrolling as the only motion (brief §5).
3. Rain ripples: a spawn rate = `rain × rippleDensity` falling inside the pond, event-driven from `rainImpact` of kind water (after WP1) with per-frame cap.
4. Floating debris: pooled `InstancedMesh` of leaves/petals (cap 48) that, once they land on a water cell, switch to a float state: bob on local wave height, drift with surface current + wind×(1−`drag`), spin slowly, fade after `lifeOnWater`, **stay inside the pond rect**; each landing emits a ripple.
5. Shoreline: keep the SDF foam; modulate foam alpha by wave amplitude (shoreline motion).
6. Keep traversal restrictions: no change to water collider/nav; test confirms `contains()` and nav unchanged.

**Data/contract changes:** `vfx.water.rippleCap`, `vfx.water.rainRippleDensity`, `vfx.water.windWaves {amp, choppiness, windToAmp}`, `vfx.floating {cap, drag, spin, lifeOnWater, bob}`; schema in `envSchema.ts` block `WaterLayersSchema` (WP2's block only).
**Player-visible acceptance:**
- B-W1: Calm vs windy pond are distinguishable in two stills; rain creates many small rings whose count grows with rain intensity and stops when it stops.
- B-W2: Creature wading/landing creates expanding rings at the contact point that fade (no scrolling-texture only); rings from different ponds never cross.
- D-W3: A falling leaf that lands on the pond floats, bobs, drifts downwind, and fades after `lifeOnWater`; never sinks through the surface or leaves the pond rect.
- E-W4: Camera orbit/zoom: rings stay world-anchored (no swimming, no flicker).
- Perf within budget; ≤ 1 extra draw call for debris.
**Evidence:** `reports/p03/wp2/` stills calm/windy/rain, 3-frame ripple sequence, leaf-float sequence, perf JSON.

---

### WP3 — Ground reactive loop: rain→wet→puddle→ripple→dry and snow ground cover/footprints (ENV-05..10; brief §2, §4, §6 ground)
**Owner:** `physics-navigation-engineer` (Sonnet) — surface state, queries, events. Shader chunk co-authored by `character-motion-artist` only if WP2 is finished; otherwise the owner does it.
**Owned files:** `src/core/surfaces.ts`, `src/core/weather.ts`, `src/render/surfaceView.ts`, `src/render/precipitation.ts`, `src/render/precipitationField.ts`, `src/render/groundWeatherChunk.ts`, `content/environment.json` keys `weather`, `surfaces`, `tests/surfaces.test.ts`, `tests/precipitation.test.ts`, new `tests/weatherLifecycle.test.ts`.
**Not touched:** `materials.ts` (chunk file only), `world.ts` (events/systems only via the registry), `water.ts`, `fx.ts`.

**Observations/references:** v17 14–20 s (angle + splash + ripple), 40–48 s (progressive cover, ice-like puddles); v19 40–56 s (dry floor → soaked + puddle → slowly dries); Lagarde 2a (splash from exposure map, intensity-tied; [URL]), 2b (two flood levels, ripple layers by quarter intensity, wet level; [URL]), 3b (porosity, drying non-homogeneous; [URL]); Cyanilux ripples occlusion (reference); Unity `Puddles`/`Wet`/`Snow` subgraphs (ground subset; [URL]); `Zhibade/interactive-snow-unreal` (bounded window, up-facing object snow; [URL]).
**Technique IDs:** extend `reactive-surface-memory`; add **`rain-ripple-field`**, **`snow-footprint-refill`**.
**Mandatory skills:** threejs-precipitation-surfaces, threejs-weather, threejs-shaders, threejs-performance, create-game-vfx; (brief) game-ai (only for the exposure/sensor contract).

**Steps:**
1. `Weather`: add explicit phase `drying` (post-rain, post-snow melt), `temperature` (from `clock`/season with a `weather.temperature` curve), and `precipType`; expose `rain`, `snow`, `temperature`, `phase`.
2. `SurfaceState.advance`: split decay into `wet` (fast, porosity-scaled) and `water` (slow); melt rate from `temperature`; add layer key (y band) to stamp lookups (`at(x,z,y?)`) to stop bleed between vertically separated surfaces — covered by a test with two stacked cells.
3. `Precipitation`: slant uses wind field and ~v² rule (storm leaning, skill); impact rate scales with intensity; consume `EnvEventBus` for impacts.
4. `groundWeatherChunk.ts`: porosity-aware darken/gloss; ripple normals as a 4-layer cell ripple enabled by quarter intensity inside puddles only; no ripples under shelter (`sky`); mask off steep slope; snow thickness from the same field as normal (no snow on vertical faces).
5. Snow footprints: stamp only from grounded contact events; refill from snowfall at `refill` rate; persist across camera moves (world-anchored); unit test: footprint at t0 present after 30 s with no snowfall, shrinking under snowfall.
6. Keep ≤120 marks; save format unchanged (test loads an existing save fixture and re-snapshots equal).

**Data/contract changes:** `weather.temperature {curve, dayAmp}`, `weather.drying {seconds}`, `surfaces.profiles.*.porosity`, `surfaces.puddleDecay`, `surfaces.rippleLayers [0.25,0.5,0.75]`, `surfaces.refill`, `surfaces.layerBand`; schema in `envSchema.ts` block `GroundWeatherSchema` and `SurfaceProfile` (extend).
**Player-visible acceptance (brief B and C-ground):**
- B1: clear → light → heavy → stop → dry: ground darkens within seconds of rain, puddles appear in low cells after sustained rain, ripples appear **only inside puddles/ponds and fade under canopy**, puddles shrink slowly after rain stops while dampness fades faster; no glossy plastic on stone/leaves (porosity, side-by-side stills).
- B2: a creature crossing a puddle produces splash + ring + wet darkening that fades, and footprints (marks) along grounded steps only.
- C1: snow covers the habitat progressively over tens of seconds; footprints persist and refill; melting turns snow into wet ground.
- E1: no floating masks or swimming under camera rotate/zoom (3 yaw × 3 zoom stills).
- No new allocations per frame in `Precipitation.update` (dev counter), perf within §6.
**Evidence:** `reports/p03/wp3/` — rain timeline contact sheet (ffmpeg `fps=1/2`), before/after stills at desktop resolution, footprints t0/t+30 s, save round-trip JSON, perf JSON, unit-test output.

---

### WP4 — Leaves/petals from anchors, canopy & foliage snow, object-local accumulation, contact release (ENV-11, 12; brief §6 vegetation, §7)
**Owner:** `environment-artist` (GLM recipe worker) for the data-driven tree anchors and recipes **after WP1/WP3 define the contract**; if the recipe is not clear enough by wave 2 start, reassign to `character-motion-artist` (Sonnet). Image checks: `visual-qa-reviewer`.
**Owned files:** `src/render/fx.ts`, `src/render/propWeatherChunk.ts`, `src/render/scatter.ts` (grass/foliage snow/accumulation attributes only; WP1 owns the bend inputs — **sequenced after WP1 so no overlap**), `src/render/props.ts` (per-object accumulation uniform only), `src/world/litterReactions.ts`, `src/world/vegetationSystem.ts` (new), `content/environment.json` keys `vfx.leaves`, `vfx.petals`, new `foliage`, `tests/litter.test.ts` (new).
**Not touched:** `world.ts`, `surfaces.ts`, `water.ts`, `materials.ts`.

**Observations/references:** v17 40–48 s (cover grows on canopy), 56–62 s (leaves blown with the wind); v27 3–27 s (cards + inner core + gradient: overlays must read as volume, snow in object-local up on the radial canopy normals); v11 10–13/23–28 s (contact → chips/dust: snow puff release); Unity `Rain_Drops`/`Snow` subgraphs (tops only; [URL]); `3d-falling-leaves` (slip-coupled tumble); `treeMotion.ts Anchor` kinds (already authored: leaf-fall, petal-fall, rain-drip, snow-accumulation); Lagarde 2a (drips after rain from canopy; [URL]).
**Technique IDs:** `instanced-vegetation-clusters`, `baked-depth-impostor`; add **`layered-leaf-cards`** (only if the canopy cards are touched) and **`object-local-accumulation`**.
**Mandatory skills:** 3d-falling-leaves, gamedev-foliage, threejs-weather, create-game-vfx, threejs-shaders; (brief) blender-asset-qa for any mesh/anchor authoring, threejs-animation.

**Steps:**
1. Anchors → runtime: read existing `Anchor` kinds from the authored regions (the same data `treeLabView` uses) and spawn leaves/petals from them with seasonal rate; sakura gets its own `petals` block.
2. Leaf lifecycle: fall (shared wind sample, slip-coupled tumble), land → `leafLand` event (deposit via the persistent `leaf` channel), settle; **gust lift**: when local `gust` > `liftThreshold`, a bounded number of nearby settled litter instances re-emit as particles (cap per gust, per-frame budget).
3. Walk/landing scatter: keep `kickLitter` but scale by contact intensity and creature speed; verify with a jump landing.
4. Object-local snow/wet: per-object accumulator uniform (0..1, instance-level) replacing the single global `uSurfaceLook.z` cap for canopies/rocks/logs; snow uses object-local up, radial canopy normal, thickness; none on vertical faces.
5. Vegetation load/release: foliage and tall grass accumulate snow load; when a creature brushes (`bodyBrush` event) or a gust > threshold, release → `snowRelease` event → snow puff particles (existing dust pool) + `deposit('snow')` on the ground cell below; canopy drips after rain stops (`drip` events from `rain-drip` anchors).
6. Everything bounded: leaf pool ≤ existing 90/110 (raise only with measured budget), release events ≤ 8/s.

**Data/contract changes:** `foliage.snow {loadRate, releaseThreshold, puffCount}`, `foliage.drip {seconds, rate}`, `vfx.leaves.liftThreshold`, `vfx.leaves.liftCap`, `vfx.petals {fallSpeed, flutter, life}` (sakura); schema `FoliageWeatherSchema` block.
**Player-visible acceptance (brief C-veg, D):**
- C2: snow appears on canopy tops and tall grass over time, not on vertical faces; walking into snowy vegetation releases a puff and the ground below gets a small deposit; nothing remains suspended.
- D1: autumn leaves fall from the tree crowns (not from a random point), drift downwind, settle; a gust visibly lifts some settled leaves; walking/jumping scatters nearby leaves locally (frame pair before/after).
- D2: leaves reaching a pond float (cross-check with WP2).
- After rain stops, canopy drips for a short, bounded time, then stops.
- Perf within budget; no pool exceeds its cap (diagnostic counters in the evidence JSON).
**Evidence:** `reports/p03/wp4/` stills + short clips for autumn fall, gust lift, snow release; counters JSON; perf JSON.

---

### WP5 — Creature wetness/snow, shake-off and environment-driven reactions (brief §4 creature, §6 creature, §8)
**Owner:** `character-motion-artist` (Sonnet) — rig/motion/contact timing, `game-feel` easing. Shader work in the creature material is small and follows the contract chunk.
**Owned files:** `src/core/creatureWeather.ts` (implement), `src/world/creatureWeatherSystem.ts` (new), `src/world/agent.ts` (environment sensors/reactions only), `src/render/creature.ts` (uniform hookup + material patch only; **no geometry, no rig, no Curlet redesign**), `content/environment.json` key `creatureWeather`, creature reaction defs under `content/` (per the existing reaction schema; locate first), `tests/creatureWeather.test.ts` (new), `tests/brain.test.ts` additions.
**Not touched:** movement controller (`characterPhysics.ts`), Curlet geometry, save format.

**Observations/references:** v26 0–14 s (linear → eased → exaggerated: anticipation/overshoot) for the shake-off pose; v11 20–22 s (shake, dust bounce); v19 40–56 s (soaked object, drips); Lagarde 2b (per-dynamic-object wet level up under rain, down under cover; [URL]); Lagarde 3b (wetness darkens porous only, drying slow; [URL]); Unity `Wet`/`Snow` subgraphs (per-material permeability; [URL]); techniques `stimulus-driven-reactions` (trial), `personality-and-sleep-hysteresis`, `gait-foot-lock`, `spring-secondary-motion`.
**Technique IDs:** add **`creature-weather-state`** (proposed), reuse `stimulus-driven-reactions`.
**Mandatory skills:** game-feel, threejs-shaders, threejs-weather, create-game-vfx; (brief) threejs-animation, game-ai, threejs-materials.

**Steps:**
1. Implement `CreatureWeather` per §4.3 and unit-test its envelopes (wet rises/falls, snow grows only while still and up-facing, shake threshold, no growth under shelter).
2. `creatureWeatherSystem`: sample `PrecipitationField.exposure` at each agent each update (cheap: grid lookup), feed puddle depth under feet from `SurfaceState`, emit `shake`/`drip`/`powder` events.
3. Material: `uCreatureWx` darkening (porosity from creature profile), soft gloss limited, snow cap on head/back/up-facing with `faceMask`.
4. Shake-off: stimulus-driven (wet/snow mass over threshold, stopped or turning) → short eased body shake (use existing `uShake[4]` impulse path or the creature anim layer, **no new rig**), spray particles via the existing splash/dust pools and `shake` event; mass drops as it plays.
5. Reactions (all stimulus-driven, via `senseEnvironment`/`context`): look at sudden strong movement (leaf gust lift, snow release), watch drifting leaves within a radius, seek shelter (walk to the nearest low-exposure spot, then wet/snow decay under shelter), play near puddles (hop/step through shallow water when `wet` is low and puddle near). Cooldowns per reaction; no unconditional timers.
6. Traces: footprints through the WP3 marks; wet creature leaves wet marks (carried water) with recovery.

**Data/contract changes:** `creatureWeather {wetRate, dryRate, snowRate, snowShedSpeed, shakeThreshold, faceMaskRadius, shelterSeekRadius}`; schema `CreatureWeatherSchema`.
**Player-visible acceptance (brief B-creature, C-creature, §8):**
- Wet: after standing in rain or crossing a puddle the creature is visibly darker (no plastic gloss), with a bounded recovery that completes in the configured time.
- Snow: a creature that stands in snowfall accumulates snow on head/back/upward surfaces; **face stays readable** (3 close crops); moving shortens the snow; a strong move or stop+shake sheds it with a puff and nothing floats in the air afterwards.
- Shelter: with rain started, a creature near a canopy eventually walks under it **without a scripted timer** (log shows the exposure trigger); under cover its wet level falls.
- Reactions: gust-lifted leaves or snow release near a creature causes a look/turn; drifting leaf watching has a cooldown; every behaviour in the log cites its stimulus.
- No change to Curlet mesh, controller or save format (test: save fixture equal).
**Evidence:** `reports/p03/wp5/` — wet/snow close-ups (before/after, 3 crops), shake-off contact sheet at 12 fps, event log JSON with stimulus ids, perf JSON.

---

### WP6 — Verification harness, perf, acceptance A–E, Golden Base v1, review and commit
**Owner (6a, wave 3, parallel with WP5):** `technical-qa-engineer` (deepseek) for scripts/e2e/perf only — file ownership `tools/production/p03-*.mjs`, `tests/p03-*.test.ts`. **Owner (6b, wave 4):** `visual-qa-reviewer` + `composition-artist` for image judgement; **lead (this role)** writes the Golden Base doc and commits via the `commit` namespace.
**Owned files:** `tools/production/p03-capture.mjs`, `p03-perf-ab.mjs` (new), `reports/p03/**`, `bible/07-lighting-camera-environment.md` (add a short "living environment" section; run `npm run bible:sync` for generated blocks), `content/techniques.json` (adds records for the proposed IDs, only with evidence), `reports/p03/LIVING-ENVIRONMENT-GOLDEN-BASE-v1.md`.

**Steps:**
1. Capture script drives `PocketWorld` through scripted scenarios A–E at **desktop resolution** (not the 460×430 window used by `perf-*.json`), saving PNG + MP4 per scenario; fixed camera + 3 yaw × 3 zoom for E.
2. A/B perf using the existing `electron . --selftest=3 --tiers=medium --phases=active --weather=<clear|rain|snow|autumn> --out=…` output format (same fields as `m03/perf-*.json`) alternating baseline/new (technique `alternating-ab-desktop-perf`), ≥ 3 pairs.
3. Reviewers compare before/after pairs; failures recorded as FAIL with the frame path (visual failure ≠ complete).
4. Golden Base v1 doc: final contract, config table, evidence index, open risks; everything marked `provisional`; **stop for human review** (no approval flags set).

**Acceptance (brief §13 A–E):**
- A: grass trail bend + overshoot recovery, 2 creatures (WP1 evidence).
- B: rain → wet → puddles → ripples → creature crosses (splash, wet marks) → drying (WP3+WP5).
- C: snow covers the habitat; stationary creature gains snow; disturbed vegetation sheds snow; movement releases it; footprints persist and refill (WP3+WP4+WP5).
- D: autumn leaves fall/settle; Curlet walks and jumps through them with local scatter; leaves float on ponds (WP2+WP4).
- E: camera rotate/zoom stability for all of the above: no floating masks, swimming, detached snow, broken alpha, wrong depth.
**Evidence:** `reports/p03/final/`: scenario PNG/MP4, contact sheets, perf A/B JSON, test logs, Golden Base doc.

---

## 6. Performance plan

Baselines read from the JSON files (`active` phase, tier `medium`, window 460×430, Electron 45.7, Ryzen AI 7 350):

| File | frameMs | frameP95 | gpuMs | simMs | calls | triangles | memMB | cpu % |
|---|---|---|---|---|---|---|---|---|
| `m03/perf-before-reactive.json` | 2.37 | 3.30 | 1.77 | 0.43 | 254 | 341 372 | 524.7 | 2.74 |
| `m03/perf-clear.json` | 3.70 | 4.77 | 3.29 | 0.45 | 221 | 335 777 | 513.7 | 4.68 |
| `m03/perf-rain.json` | 5.78 | 8.47 | 3.80 | 0.91 | 252 | 378 924 | 521.2 | 6.21 |
| `m03/perf-rain-dense.json` | 2.83 | 3.80 | 2.05 | 0.66 | 256 | 458 406 | 542.9 | 3.46 |
| `m03/perf-snow.json` | 5.31 | 6.57 | 2.95 | 0.97 | 259 | 411 145 | 516.5 | 5.78 |
| `m03/perf-autumn.json` | 5.20 | 6.87 | 2.18 | 0.75 | 256 | 368 939 | 529.2 | 5.90 |
| `p02/desktop-original-performance.json` | 3.83 | 5.37 | 2.89 | 0.66 | 288 | 397 653 | 725.7 | 4.27 |
| `p02/desktop-secret-garden-performance.json` | 4.35 | 7.37 | 8.50 | 0.84 | 200 | 3 289 720 | 1819.2 | 4.64 |

Observations: run-to-run noise is large (clear 3.70 ms vs before-reactive 2.37 ms, rain 5.78 vs rain-dense 2.83); all runs hit ~60 fps; the windows were small (460×430) so fill-rate cost is under-measured. Therefore: compare **A/B alternating** in one session, at desktop resolution, ≥ 3 pairs, never against a single historic number.
**[DESIGN] Budgets** (relative to the matching same-session baseline; limits are proposals pending the first A/B): ≤ +1.0 ms mean frameMs CPU, ≤ +0.8 ms gpuMs, ≤ +12 draw calls, ≤ +40 MB memory, `simMs` ≤ 1.5 ms in rain/snow, no per-frame allocation in `Precipitation`, `Particles`, `SurfaceView.update` and the new systems (dev counter), sustained 60 fps at the medium tier in a 60 s run; `adaptive` tiers must reduce the new work (ripple cap, debris cap, push window) at `eco`.
Design choices that keep the budget: shared uniforms (`uWind`, `uWindField`, `uPushers`), bounded pools (ripples N≤24, debris ≤48, litter 320, drifts 384, marks 120), event-driven updates, `surfaces.hz` 8 for accumulation, spring/bend texture updates ≤30 Hz in a ≤64×64 window, no readback in the loop, no physics body per drop/leaf/blade.

---

## 7. Technique IDs to record (proposed — written to `content/techniques.json` only with evidence, status `trial`)

`shared-wind-field` (WP1), `creature-weather-state` (WP5), `rain-ripple-field` (WP2/WP3), `snow-footprint-refill` (WP3), `object-local-accumulation` (WP4), `floating-debris` (WP2), `layered-leaf-cards` (only if the canopy cards are touched). Extended: `reactive-surface-memory`, `ripple-on-contact`, `spring-secondary-motion`, `stimulus-driven-reactions`.

## 8. Risks and decisions

1. **One surface cell per xz** (`SurfaceState.at`) — stacking/overhangs can bleed stamps. Mitigation: y-band layer key (WP3 step 2) + a two-layer test.
2. **Shared files** (`materials.ts`, `world.ts`, `schema.ts`, `environment.json`): mitigated by WP1's refactor into per-package chunk/reaction/schema files and an append-only registry; WP1 must finish before wave 2.
3. **Sol quota**: no package needs technical-artist/vfx-artist; if quota returns, ripple/snow shader chunks (WP3) benefit from a technical-artist review.
4. **GLM workers** cannot see images; WP4 is recipe-only. If its contract is not crisp, reassign.
5. **Unreachable sources** (#2, #3, #10-as-named, #13, #15): none required. If the human wants them, provide the URLs/PDFs.
6. **Perf noise**: use A/B and desktop resolution.
7. **Out of scope (human decision needed to include):** hail, lightning/thunder, fog layers, heatwave, rainbow from video 17; they are not in the brief's §2–§8.
8. **Brief numbering ≠ file order** (see §1): any later reference to "video N" must use this table.

## 9. Deliverables summary (what the lead delivered)

- This plan, `reports/p03/LEAD-PLAN.md`.
- Evidence under `reports/p03/reference/`: timestamped contact sheets `v17/v20/v27/v19/v11-ts-sheet*.png`, `v26-ts-sheet1.png`, plus prior frames.
- No runtime code, content, schema or approval state changed.
- Not verified by running anything in this task: all "Meets" verdicts (read from source), the budgets (proposals), and the parity/save-compat claims (they are acceptance steps for WP1/WP3).
