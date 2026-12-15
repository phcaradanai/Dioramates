# ADR 0037: Autumn Hollow (H03) — per-habitat atmosphere profile and efficient water sheen

- Date: 2026-12-15
Status: proposed / provisional implementation evidence (no human approval implied)
- Branch: `feat/habitat-03-autumn-hollow` (from `main` `8b3becf5`)

## Context

Habitat 03 Autumn Hollow had to reuse the shared world systems (one `PocketWorld`, shared surface field, wind, leaf pool, water/debris pools, weather, navigation) while opening with an autumn identity and stronger leaf/pond behaviour than the global defaults. H02 Sakura and Moonbell/Forest must keep their current behaviour. The learned V41 full planar reflection idea would need a mirrored render pass/blur and a renderer change; V43 seasonal objects and V37 time controls are study material only. The mandatory owner-tree policy (ADR 0035) forbids generating replacement trees.

## Decision

1. **Optional content-driven `SceneSchema.atmosphere` profile** (`src/core/schema.ts`, `src/core/atmosphere.ts`):
   - `defaultSeason?` and `startHour?` set only the opening preview season/clock for that scene.
   - `leaves?` (partial overrides of the existing `vfx.leaves` leaf-field parameters), `floating?` (partial overrides of `vfx.floating` debris parameters) and `water?` (shallow/deep/foam palette refs, opacity, roughness, envIntensity, reflectionColor, reflectionStrength).
   - `atmosphereLeaves`, `atmosphereFloating` and `atmosphereStartHour` are pure merges returning copies; `PocketWorld` and `terrain.ts waterParams` apply the effective values per world. `content/environment.json` is never mutated, so another scene/session still reads the shared defaults. No `atmosphere` field = previous behaviour bit-for-bit.
   - Implemented for H03 only: autumn, 16.2 h, leaf cap 110/rate 1.3/groundLife 9/detachBurst 16, floating initial 11/petalChance 0/amber-gold-coral palette/stronger current, autumn water palette + roughness .11 + envIntensity 1.35 + reflection sheen .30. Parameters live in `content/scenes/autumn-hollow.json`.
   - **Not** a per-scene lighting/timeKeys/weather engine, not a palette/terrain repaint, not a new leaf particle pool or per-leaf rigid-body system. The existing shared leaf field, surface memory, debris pool and water ripples are reused; H03 authors 50 initial leaf patches on its own tiles in `environment.json → surfaces.initial`, tree/bush emitters in `objects.json`, and the rest is configuration.

2. **Stylised water reflection sheen as an efficient partial answer to V41** (`src/render/water.ts`):
   - In the existing water `MeshStandardMaterial` fragment path (after IBL/diffuse, before `opaque_fragment`), add a warm additive term `uReflect * uReflectStrength * (0.28 + 0.72 * Fresnel) * (0.68 + 0.32 * ripple-normal canopy term)`, riding the existing animated ripple normals. Two new uniforms are declared in the GLSL `COMMON` and driven from `WaterSurface.setParams`; cache key bumped to `pb-water-v4`.
   - `reflectionStrength` defaults to 0 when a scene has no atmosphere; H03 sets .30 with warm `autumn_water_foam` and adjusts roughness/envMapIntensity. No render target, no extra pass, no renderer migration, no blur.
   - Full planar reflection (`stylized-planar-reflection`) stays studied/deferred/backlog. The sheen is an approximation judged by human eyes; A/B evidence is evidence only.

3. **Technique Library**: new trial records `seasonal-habitat-atmosphere`, `stylized-water-reflection-sheen`, `autumn-leaf-lifecycle`; existing trial records `reactive-surface-memory`, `floating-debris`, `object-local-accumulation`, `layered-waterfall-sheet`, `owner-material-snow-catch`, `modular-kit-diorama-composition`, `baked-depth-impostor`, `ripple-on-contact` extended with H03 application/evidence. No record is promoted to `validated` without a controlled with/without benchmark (none was run).

4. **Studio behaviour fix discovered by evidence**: "drop a leaf on the pond" averaged all `'w'` nav cells across every water tile, which lands on the crossing in multi-water habitats. It now resolves a basin/pond tile (`pond_inlet`/`pond`, row-string-aware) first and averages only that tile's water sub-cells. This is a Studio inspection helper fix, not a gameplay rule; pond leaf landing/rings are still driven by the shared water/debris pools.

## Consequences

- H03 opens with its own season/hour and leaf/floating/water tuning without forking `PocketWorld`; H02/Forest/Moonbell keep the global defaults (regression tests + Studio check).
- `schemas/scene.schema.json` changes (regenerable with `npm run schemas`); existing scene JSON remains valid because `atmosphere` is optional.
- Water shader must be validated at runtime: during H03 the two new uniforms were added to the JS uniforms but initially omitted from the GLSL declaration, causing silent `useProgram: program not valid` water loss. Declared now; capture harness treats that warning as a hard failure and probes the live water program.
- Reflection sheen is subtle at the blue-sky day hour and adds no draw calls/programs; it is not a true mirror. Performance comparison H02 vs H03 is a whole-habitat same-build result, not an isolated sheen benchmark.
- No new third-party skill/engine/paid API/cloud was used; no owner tree geometry generated; all H03 art remains provisional.
