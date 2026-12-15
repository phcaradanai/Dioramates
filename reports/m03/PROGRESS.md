# Milestone 03: progress record and handoff

Branch `milestone-03-reactive-world`, from `05a2951` (Milestone 02). Artistic work remains provisional; nothing is approved.

## Run

- Studio: `npm run dev`, then open `http://localhost:5173` and choose **Weather & Surfaces**.
- Desktop: `npm run desktop`. The Studio and desktop share `PocketWorld`, the same assets, and the same content.
- Preview rain and autumn/winter independently, accelerate the surface clock, then select a deposit and click the viewport.
  Select **Walk Curlet here** and click beyond it to test a path with real animation contacts. **Surface map** shows the channel
  that drives the visual response. **Present** hides authoring overlays; Escape restores them.
- Use **Edit starting deposits** and **Save** for authored tile-local placements. These apply to new surface saves;
  existing desktop saves keep their accumulated state. Weather preview overrides never change the configured cycle.
- Reproduce a short desktop profile from `Dioramates/`: `npm run build`, then
  `npx --no-install electron . --selftest=3 --tiers=medium --phases=active --weather=rain --out=reports/m03/perf-rain.json`.
  Replace `rain` with `clear`, `autumn` or `snow`. Each scenario uses an isolated save and simulates 43 seconds before sampling.

## Implementation and evidence map

| Area | Production output |
|---|---|
| Specialist production | 64 registered project-scope skills, pinned sources and checksums; `content/skills.json` distinguishes actual uses from installed-only entries. ADR 0021 records rejected install or execution paths. |
| Metric scale | 1 unit = 1 m, 2 m tiles, 175 cm reference, shared navigation and measured Curlet limit; Bible chapter 12 and `reports/m03/scale-audit.json`. |
| Weather and memory | `src/core/weather.ts` + `src/core/surfaces.ts`; per-material precipitation, bounded deposits and marks, tile-aware restore and recovery. `tests/surfaces.test.ts` and `tests/precipitation.test.ts`. |
| Motion and behavior | Physical step, landing and rest positions drive puddles, mud, snow, litter and grass; weather/surface anchors enter Curlet's existing stimulus pipeline. `tests/contact.test.ts`. |
| Technical references and standards | `content/techniques.json` links the reference implementations and records WebGL/CPU design choices. Bible chapters 06, 07, 09, 10 and ADR 0023 document reuse. |
| Studio | Weather & Surfaces uses the shared runtime, exposes accumulation and contact settings, and provides deposit placement, walk paths, maps, time control and presentation mode. |
| Curlet and forest | A 170 kB Blender hero GLB uses the existing pose and variant rig. Green, maple and sakura have separate foliage and branching, with the same anchors and bounds. |

`npm run validate` enforces the scale and configuration invariants. `npm run skills:verify` checks the installed skill bytes against the registry.

## Acceptance evidence

- **Studio:** [before](../screenshots/m03-before-reactive-studio.png), [weather workspace](../screenshots/m03-weather-studio.png),
  [rain contact](../screenshots/m03-rain-contact.png), [autumn deposits](../screenshots/m03-after-autumn.png),
  [snow contact](../screenshots/m03-snow-contact.png), and [recovery](../screenshots/m03-after-recovery.png).
  A path across a seeded puddle produced 11 steps, eight wet prints and a splash. The pooled-water channel reached zero
  after 44 s of clear weather. An autumn pass displaced six deposits; the snow pass left nine prints and nine powder
  bursts. The scene's mean snow channel fell from 0.389 to 0.106 over 56 s of thaw. See [the trace](studio-acceptance.json).
- **Art:** [six runtime angles](../screenshots/m03-runtime-curlet-turntable.png),
  [tree variants in the same slot](../screenshots/m03-runtime-tree-variants.png),
  [forest lighting](../screenshots/m03-runtime-forest.png), [Blender review](../screenshots/m03-hero-creature-review.png),
  [halo and AO probe](../screenshots/m03-runtime-ao.png), [walk capture](curlet-walk.webm) (sampled at 4 fps) and
  [motion strip](../screenshots/m03-runtime-curlet-motion.png). The planted foot moved at most 0.85 mm per sampled
  frame across 180 planted frames ([measurements](art-acceptance.json)). No rectangular wall appeared in the runtime
  views or halo-on/off probe.
- **Bounds:** [720 simulated seconds](surface-soak.json) in Chromium with repeating weather and movement yielded
  420 steps, 19 landings, 79 splashes and 95 powder events. Peak: 120 live marks and 3,208 bytes of saved surface state.
  This proves bounded state in the fixture, not multi-hour desktop memory stability.
- **Review:** `20261211-115959-m03-curlet-and-forest-art` and `20261211-115959-m03-reactive-living-world`.
  Both await human review in the Studio. No additional biome, species or renderer.
- **Checks:** `npm run check` (365 tests, 50 generated Bible blocks, 64 pinned skills), `npm run build`, `npm run scale:report`,
  the live Chromium Studio fixture, and native Electron weather and adaptive phase samples.

## Desktop performance

Medium tier, active 460 × 430 corner, short native Electron samples on one Windows machine. Frame time measures CPU
update and render; GPU is separately timed. Process CPU is a percentage of one core. The old clear checkpoint and
dense-rain sample each took one second; final runs took three. Camera and simulation state vary with the path.

| Scenario | FPS | CPU / p95 ms | GPU ms | Draws | Triangles | Process CPU % | RSS / JS heap MB |
|---|---:|---:|---:|---:|---:|---:|---:|
| [Clear before reactive work](perf-before-reactive.json) | 60.0 | 2.37 / 3.30 | 1.77 | 254 | 341,372 | 2.74 | 525 / 26 |
| [Clear](perf-clear.json) | 60.0 | 3.70 / 4.77 | 3.29 | 221 | 335,777 | 4.68 | 514 / 29 |
| [Rain](perf-rain.json) | 60.0 | 5.78 / 8.47 | 3.80 | 252 | 378,924 | 6.21 | 521 / 33 |
| [Autumn](perf-autumn.json) | 60.0 | 5.20 / 6.87 | 2.18 | 256 | 368,939 | 5.90 | 529 / 31 |
| [Snow](perf-snow.json) | 60.0 | 5.31 / 6.57 | 2.95 | 259 | 411,145 | 5.78 | 517 / 30 |

The rain mesh now uses 24 triangles per streak instead of 264, with unchanged count, size and collision positions.
Native rain triangles fell from [458,406](perf-rain-dense.json) to 378,924 in the two samples; different sample windows
and moving framing make them unsuitable for attributing frame-time changes. [Adaptive snow](perf-adaptive-snow.json)
sampled all tiers and phases: eco used 182–200k triangles; idle CPU was 1.51–2.67% across tiers. Medium exceeded
the 220k triangle budget and every measured tier exceeded the 450 MB process-memory budget.

## Scope limits

- The registry has 64 pinned installs, 20 evidenced uses and no skills marked validated. No controlled comparison
  isolated the effect of using a skill on art, animation or VFX. glTF Transform and third-party VFX libraries were
  unnecessary for the small direct export and existing pools; no new runtime dependency.
- Curlet retains its authored motion timings and procedural rig; there are no Blender action clips. The hero geometry
  loads asynchronously and may visibly swap once from the fallback. Art quality remains a human review decision.
- Roof shielding was exercised in a deterministic test fixture, not the Golden Scene, which has no roof. Props show
  snow coverage in their material, not geometric compression. Trails are subtle at desktop-corner size.
- The shelter-awareness radius is intentionally broad; the world only proposes nearby reachable shelter. The validator
  still warns about that radius, installed scripts not used, and the pre-existing legendary egg gap.

## Checkpoint 2: the world is metric

What changed, measured from the built rig and the resolved scene (`npm run scale:report`; "before" is
`reports/m03-baseline-scale-audit.json` plus `measureCreature` at the old scale):

| | Milestone 02 | Now | Limit |
|---|---|---|---|
| Creature at rest / walking (curl and bud included) | 1.42 m / 1.50 m | 0.85 m / 0.90 m | ≤ 1.00 m |
| Top of the tallest action (startle) | 2.47 m | 1.48 m | ≤ 1.75 m (the human) |
| Tallest tree / pine | 2.3 m / 1.6 m | 3.6 m / 4.0 m | trees 3 to 7 m |
| Smallest placed tree against the creature | 1.1 × (pine) | 3.5 × (3.12 m) | ≥ 3 × |
| Navigation cell | 0.5 m | 0.25 m (pockets sealed) | – |
| Creature height on screen, 460 × 430 desktop window, whole-diorama framing | about 57 px (estimated: 34 px measured now × 1.2 / 0.72) | 34 px (measured) | – |
| Creature height on screen, shipped desktop framing (follow, zoom 2.6) | none: no follow framing | 85 px (measured, vertex-exact projection) | – |

- 1 unit = 1 m; `ObjectDef.scale` is folded into the placement scale, so footprints, anchors, particles and the camera fit
  follow without touching their code. The creature is smaller, never larger, and nothing makes it larger to be seen: the desktop
  starts on the `creature` follow framing and foliage crowns get a dithered cutaway where they hide the creature
  (102 of 393 walkable cells hide it from the default Studio camera; with the cutaway off it disappears completely).
- Studio: **Scale** chip (Scale Reference Mode: 1 m grid, ruler with the 100 cm limit, 175 cm human, bounding boxes in cm)
  and the World scale card; `npm run validate` fails when the measured creature is over the limit.
- Before/after pictures: `reports/screenshots/m02-after-scene-day.png` against `m03-after-scale-scene-day.png`;
  `m02-after-desktop-corner-*.png` against `m03-after-desktop-corner-day.png`, `-golden-hour.png`, `-night.png`;
  `m03-after-scale-reference-mode.png`; `m03-after-scale-creature-turntable-day.png` (six angles);
  `m03-after-scale-ao-probe.png` (the rectangular AO artifact stays resolved); `m03-after-cutaway-off.png` against
  `m03-after-cutaway-on.png`.
- Checked: `npm run check` green (322 tests, 49 generated Bible blocks, 64 skills verified).

Not certain / not done:

- The new proportions are a candidate: a human judges whether the diorama and the desktop corner now feel right, and how the
  dithered edge of the cutaway looks.
- The GPU cost of the cutaway shader is not measured (the embedded browser has no GPU timer; frame time showed no
  difference). It belongs to the performance runs on the desktop window.
- Desktop perf scripts still describe the old default framing; set the framing explicitly when re-running them so before and
  after stay comparable.
- Hard-coded sizes left in renderers (GTAO radius 0.35, scatter blade sizes, firefly size, ambient butterfly and bird
  heights, shadow extent, leaf spawn heights) were not retuned yet: review them against the new proportions while doing 5 to 9.

## Handoff

- `npm run check` is the source, content and generated-Bible gate. `npm run scale:report` measures the runtime rig in metres.
- Keep the authored mesh source and exported GLB together. Read scripts before running them; use Blender headless when no MCP is connected.
- Keep the renderer on WebGL unless measured evidence justifies a migration. Weather impacts use compact height proxies
  instead of testing every streak against every triangle. Snowcaps on props change their material response; only terrain
  snow has ground depth and compression.
- Treat visual evidence as candidate material. Do not write `approved/` or mark content approved; a human reviews it in Studio.
- The Git root is the parent of `Dioramates/`. Scope commits to this project, not the other sibling projects.
