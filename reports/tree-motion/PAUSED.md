# Tree Motion Lab: paused checkpoint

Paused by the user. Superseded by the hybrid 2.5D art production direction. Everything here is `provisional`.

## Done and reusable
- `tools/trees/inspect.mjs`, `components.mjs`, `render_orig.py`: inspection of the 4 supplied GLBs (`inspect-gltf.json`, `components.json`, `original/*.png`).
- `tools/trees/prep.mjs` + `trees.mjs`: metric bake, weld+simplify (~120k tris), 2048 webp, `_WIND` attribute, skeleton/skin, anchors. Run for tree 1 only. Output: `public/assets/environment/tree-lab/tree_v1.*`.
- `src/render/treeMotion.ts`: wind simulation (`WindSim`), presets, shader/CPU deformation (modes A/B/D), bone springs (C), anchors. Never compiled or run.
- `src/studio/treeLabView.ts`: Lab viewport (original vs processed, weights, skeleton, anchors). Never compiled or run.

## Not done
- Lab panel, `/api` routes, workspace registration, technique A-D comparison, v2-v4 prep, `.blend` export, tests.

## Facts useful for 2.5D
- Originals (~75 MB each, 1.5M tris, one fused mesh, 3x 4096 textures) are in `assets/models_mesh/`, left untracked.
- Metric scale/ground pivot: scale baked so trees are 3.4-3.6 m; pivot at ground, centred in xz (`tree_v1.prep.json`).
- Anchor kinds (leaf-fall, petal-fall, rain-drip, snow-accumulation, insect-perch, creature-shelter) and wind-weight channels (trunk, branch, foliage, phase) are engine-neutral and reusable for sprite/card layers.
- Multi-angle reference renders of all four originals are in `reports/tree-motion/original/`.
