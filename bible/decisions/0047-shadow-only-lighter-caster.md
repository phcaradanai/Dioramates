# ADR 0047: Shadow-only lighter caster for the heavy fidelity trees

Status: provisional (technical; no art change)
Date: 2026-12-17

## Context

The default forest habitat draws the owner's tree as a 1.48 M-triangle source-faithful mesh (ADR 0030 keeps it as the default representation).
Because that mesh also casts the sun shadow, the shadow pass drew the same 1.48 M triangles again: ~93 % of the ~3.29 M triangles the
renderer reports for the solo forest at Medium (R08).

## Decision

An object's `visual` may name an optional `shadowMesh`: a lighter derivative of the same model (same metres, same pivot; bounds checked to the
millimetre) that casts the sun shadow instead. The display mesh stays exactly as is and stops casting. The derivative meshes live on
`SHADOW_ONLY_LAYER`, which only the sun's shadow camera enables, so they are never drawn in the main view and never picked.
The four hybrid forest trees point at their existing, already-validated `tree_vN.runtime.glb` (≈120 k triangles; the same files the Sakura,
Autumn and Moonbell habitats show); no new asset was generated and no owner model was touched. `representation` stays `mesh`.

## Evidence (reports/production/r09-perf/)

Real Electron, forest habitat, Medium, 14:00 fixed, creatures asleep: renderer triangles 3,291,654 → 1,929,046 (−41 %); desktop selftest
GPU timer ≈9.6 → ≈8.1 ms at 60 fps; pixel diff of the full window 49 of 197,800 pixels (0.025 %). Single machine, not an alternating soak.

## Consequences

- Shadow silhouettes come from a decimated mesh: indistinguishable at the 2048 px shadow map here, but a different shadow map size or a close camera
  deserves a re-check. Wind sway of the display mesh is not mirrored in the shadow caster (same as the existing impostor proxy).
- `shadowMesh` is ignored for `auto`/`blend` representations (they already use their own proxy).
- Remaining cost is the visible 1.48 M-triangle display mesh; reducing that is an art-fidelity decision (ADR 0030) left to the owner.
