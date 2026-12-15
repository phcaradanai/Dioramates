# ADR 0014: Ambient occlusion sees solid occluders only

Status: accepted
Date: 2026-12-10

## Context

A review of the first creature candidate showed "a visible square, glass-like rectangular artifact intersecting its
body". It appeared in the Studio at night and dusk, and in the variant lineup at any time of day, but never in the
desktop window.

## Root cause

The Studio's high tier runs `GTAOPass`. That pass builds its depth and normal G-buffer by re-rendering the whole scene
with `scene.overrideMaterial = MeshNormalMaterial` and hides only `Points` and `Lines` first (three r187, `GTAOPass.render`).
Every other visible mesh is drawn as solid geometry using its original vertex positions. Two meshes do not mean what their
vertices say:

- the creature's **night halo** is a 2 × 2 quad whose vertex shader turns it into a camera-facing, scaled glow: in the
  G-buffer it became a 2 m wall standing through the body at the bud;
- the **sky backdrop** is a clip-space quad: in the G-buffer it became a 2 m wall at the world origin.

AO then darkened the final frame around walls that exist nowhere in the final frame: straight-edged, translucent-looking
rectangles. The lineup also leaked because a rig that was never posed had its halo visible by default.

It was found by switching the pass's output to its normal buffer and ablating one scene component at a time; the
evidence images are in `reports/screenshots/m02-before-*` and `m02-after-*`.

## Decision

- Use `PbGTAOPass` (`src/render/ao.ts`). A mesh enters the AO G-buffer only if it is opaque, writes depth and uses a
  non-Shader material; `userData.ao = 'skip' | 'caster'` overrides the rule in either direction.
- Halo and backdrop are flagged explicitly. The halo starts hidden until `applyPose` says it glows.
- `world.setAoDebug()` and `world.aoReport()` make the buffers inspectable; `captures.aoProbeShots()` is the regression image.
- `tests/ao.test.ts` pins the rule, documents the stock behaviour, and fails if anything constructs the stock pass.

## Consequences

- No camera, material or lighting change was used to hide the defect; the cause is removed.
- The desktop window was never affected (no AO on a transparent canvas) and is unchanged.
- Any new billboard, glow or overlay is safe by default (ShaderMaterial or transparent means skipped).
- The fix relies on two private GTAOPass hooks; the tests fail loudly if a three upgrade renames them.
