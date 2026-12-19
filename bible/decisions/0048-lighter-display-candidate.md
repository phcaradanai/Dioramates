# ADR 0048: Reversible lighter display mesh for the heavy fidelity trees (candidate, off by default)

Status: provisional candidate. Not enabled; the source-faithful mesh stays the default (ADR 0030). Enabling is an art-fidelity decision for the owner.
Date: 2026-12-17

## Context

After ADR 0047 the four heavy forest trees still draw their 1.48 M-triangle display mesh once per frame (~1.93 M of the scene's triangles). ADR 0030 keeps that mesh as the default because fidelity matters more than a triangle budget. A 120 k derivative of the same model (same metres, pivot and materials) already ships beside it as `runtime.glb` and is the ADR 0047 shadow caster.

## Decision

- Add `VisualOptions.lighterDisplay` (default `false`) and `PocketWorld.setLighterTreeDisplay(on)`. When on, an object in `mesh` representation with a `shadowMesh` draws that derivative as its display mesh (and casts with it). Display only: physics, navigation, creatures, anchors and saves are untouched. Switching back restores the original mesh in place; no content, asset or save changes. `?treeDisplay=light` turns it on for a browser/desktop page.
- Nothing is switched on by default and nothing is approved here.

## Evidence (`npm run build`, then `node tools/evidence/r11-tree-display-ab.mjs`; `reports/production/r11-tree-display/`)

Electron dev runtime on built `dist/`, default 460×430 desktop framing, fixed hour 14, creatures asleep, same session:

| Arm | Triangles | Draw calls | GPU ms |
|---|---|---|---|
| A source-faithful (default) | 1,929,893 | 180 | 4.23 |
| A repeated, no toggle (noise floor) | 1,933,104 | 197.5 | 3.93 |
| B lighter display | 574,218 | 198.5 | 2.90 |
| A again after B | 1,932,220 | 183.8 | 5.60 |

Triangles −70 %. Draw calls and GPU time are noisy in this short window (the untouched repeat of A already moves calls 180 → 197.5 and GPU 4.2 → 3.9 ms because creatures, petals and water animate), so only the triangle drop is a firm result; the GPU saving is directionally 25 to 30 % lower, not precise. Pixel-diff at threshold 0.1: A vs the untoggled repeat of A (noise floor) 1.67 %, A vs B 1.73 %, A vs A after a round trip 1.57 %: the display change is inside the animation noise at this framing. The screenshots read the same; a larger window, a close world-camera zoom or the Studio camera may show the lower silhouette detail more, which is why the owner decides. The round trip returns the same triangle count (1.93 M) and the same look within noise.

## Consequences

- If accepted, the next step is a per-habitat or projected-size switch (heavy only when the tree is large on screen) rather than a global flag; the hook is in place.
- Limits: one framing, one GPU, DPR 1; wind sway of the derivative uses the same material path but was only checked by eye. No approval, no content change.
