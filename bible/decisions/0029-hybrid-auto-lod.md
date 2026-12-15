# ADR 0029: Hybrid auto LOD, ledge stepping and native measurement

Status: provisional (builds on ADR 0028; nothing is approved, the forest layout stays `original`, `hybrid-grove` stays parked)

The original bake, default representation and handoff described here are historical; see
[ADR 0030](0030-source-fidelity-before-impostor-lod.md) for the current rendering policy. The physics decision is unchanged.

Date: 2026-12-13

## Context

ADR 0028 left four gaps: the layered impostor softens in close-ups and off the bake pitch, its normal and depth atlas bled dark
fringes at alpha edges, the mesh had no wind, and the performance numbers came from headless software GL.

## Decision

- Bake: `tools/trees/bake.mjs` dilates normal and depth into transparent neighbours (`dilateND`). All four trees were re-baked; originals untouched.
- `representation: "auto"`. Zoom (screen pixels per atlas texel) and the camera pitch error from the bake elevation give one amount per
  object (`visual.lod`, default zoom 2 to 3, pitch 14 to 24 degrees). A screen-space Bayer dither hands over with complementary coverage
  (sprite discards where `bayer < t`, mesh where `bayer >= t`), so there is no pop, no blend sorting and the pivot, scale and lighting
  are the same program. The mesh loads on first need (about 10 MB per tree). Shadows come from the proxy until t = 0.5, then the mesh.
- Mesh wind uses the recipe values and the sprite's formula, displaced along the wind and scaled by object scale.
- `environment.haze.density` (default 0): optional atmospheric depth toward the horizon colour. Parallax is plain 3D perspective, so
  occlusion and spatial order stay true.
- Studio -> Hybrid 2.5D gains the Workflow card (Import, Bake, Motion Preset, Collider and Anchors, Preview, Approve; approve stays the human Review action) and live preview controls (camera, hour, haze, season, weather).
- Ledge stepping (physics): Rapier autostep only fires when translation remains after reaching the obstacle skin, so a creature
  walking below about 1.2 m/s stalled at every one-level ledge, including the mound in the grove (reproduced on the original layout too).
  `PhysicsCharacter.advance` now probes a 6 cm reach when blocked while grounded; the probe is kept only if it climbed and touched no
  boundary collider (waterline, cliff). `maxStepLevels`, `levelHeight` and every collider are unchanged.
- The desktop preloads the full meshes only when an object is set to `mesh`, so Full 3D vs Hybrid can be A/B-tested natively
  (`tools/production/hybrid-desktop-perf.mjs`).

## Consequences

- Native Electron, AMD Radeon 860M, hybrid-grove, medium tier, 2 alternating rounds: GPU 6.9 ms (mesh) vs 2.1 ms (auto) vs 2.0 ms (layered);
  triangles 1.30M vs 0.34M; working set 765 vs 652 MB; CPU frame 2.9 vs 2.8 ms, draw calls and first frame (about 2.3 s) equal. VRAM is not measurable here.
- Hybrid trees keep `seasonal: false` (baked colours are the art) and leaf emission still uses `def.particles`, not recipe anchors.
- The grove composition was reviewed with all four trees and left unchanged: nothing in it blocked the creature or the pond focus.
- Everything remains a candidate for human review.
