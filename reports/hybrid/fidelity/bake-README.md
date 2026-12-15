# Impostor bake fidelity (BakeFidelity)

Reference = the original `assets/models_mesh/tree_v[1-4].glb` rendered at 4096 px per frame (albedo 32 samples, glTF normal map included), box-resolved to each size.
Sweep = 2 matched views (indices 1 and 9 of 16, elevation 33 deg), 4 trees, sizes 256/512/1024/2048, mean over trees and views. Atlas = 4x4 frames (cols x rows = 4x4) so the atlas edge is 4 x size.
Candidates share one camera. `legacy` emulates the retired pipeline (1 sample/texel normal+depth, film filter 1.5, dither, no normal map, old depth range, straight colour); `new` is the current bake (supersample 2 up to 1024, 1 at 2048 because the 4096 reference only gives 2x2 per texel there, which is why 2048 edge PSNR drops; coverage weighted, normal map baked, no dither).
Bytes are measured per encoded frame and multiplied by 16.

## Reproduce
```
node tools/trees/bake_fidelity.mjs all --views 1,9 --out reports/hybrid/fidelity      # renders (about 4-6 min/tree) + metrics; add --reuse to recompute metrics from tmp/fid-<id>
node tools/trees/bake.mjs v1 --size 512 --quality lossless --out tmp/x                 # one release-style bake (PNG, premultiplied)
node tools/trees/bake.mjs v1 --size 512 --quality 95                                   # lossy WebP trial (straight alpha)
```
Raw per-view metrics: `bake-v1..v4.json`. Contact sheets: `bake-v*-crops.webp` (top row colour over gray, bottom row normal; columns reference | legacy WebP q95 | new lossless; 96 texel crop at 512 px, view 9, shown 3x).

## Mean over the four trees
| size | atlas | candidate / codec | color PSNR gray/black/white dB | edge PSNR dB | alpha MAE /255 | normal deg mean (p95) | depth cm mean | color+nd MB per 16-frame atlas |
|---|---|---|---|---|---|---|---|---|
| 256 | 1024x1024 | legacy webp-q95 | 37.0/32.8/35.0 | 33.3 | 1.15 | 5.92 (23.0) | 1.38 | 0.46 |
| 256 | 1024x1024 | new webp-q95 | 38.2/37.5/38.0 | 38.5 | 0.29 | 5.00 (19.1) | 0.71 | 0.45 |
| 256 | 1024x1024 | new webp-q88 | 36.4/36.0/36.3 | 37.4 | 0.29 | 5.40 (19.4) | 0.71 | 0.36 |
| 256 | 1024x1024 | new webp-lossless | 50.8/45.8/47.5 | 41.8 | 0.29 | 1.07 (5.8) | 0.71 | 1.29 |
| 256 | 1024x1024 | new png-lossless | 50.8/45.9/47.4 | 41.7 | 0.29 | 1.07 (5.8) | 0.71 | 1.58 |
| 512 | 2048x2048 | legacy webp-q95 | 39.5/35.4/37.6 | 34.0 | 0.60 | 3.79 (16.2) | 0.96 | 1.13 |
| 512 | 2048x2048 | new webp-q95 | 40.6/40.1/40.4 | 39.7 | 0.15 | 3.28 (14.4) | 0.57 | 1.14 |
| 512 | 2048x2048 | new webp-q88 | 38.8/38.4/38.6 | 38.5 | 0.15 | 3.64 (14.7) | 0.57 | 0.88 |
| 512 | 2048x2048 | new webp-lossless | 53.6/49.0/50.3 | 42.3 | 0.15 | 0.62 (2.2) | 0.57 | 3.64 |
| 512 | 2048x2048 | new png-lossless | 53.5/49.1/50.3 | 42.3 | 0.15 | 0.62 (2.2) | 0.57 | 4.80 |
| 1024 | 4096x4096 | legacy webp-q95 | 42.1/38.2/40.3 | 34.3 | 0.31 | 2.44 (9.8) | 0.75 | 2.72 |
| 1024 | 4096x4096 | new webp-q95 | 43.0/42.6/42.8 | 40.4 | 0.07 | 2.05 (8.8) | 0.51 | 2.81 |
| 1024 | 4096x4096 | new webp-q88 | 41.1/40.8/41.0 | 39.0 | 0.07 | 2.36 (9.4) | 0.51 | 2.11 |
| 1024 | 4096x4096 | new webp-lossless | 55.9/51.9/52.9 | 42.5 | 0.07 | 0.39 (0.5) | 0.51 | 10.56 |
| 1024 | 4096x4096 | new png-lossless | 55.9/52.0/52.9 | 42.4 | 0.07 | 0.39 (0.5) | 0.51 | 14.52 |
| 2048 | 8192x8192 | legacy webp-q95 | 44.4/41.0/42.7 | 34.0 | 0.16 | 1.72 (5.1) | 0.65 | 6.57 |
| 2048 | 8192x8192 | new webp-q95 | 44.7/43.5/43.8 | 34.1 | 0.10 | 1.40 (3.9) | 0.54 | 6.85 |
| 2048 | 8192x8192 | new webp-q88 | 43.2/42.3/42.5 | 33.8 | 0.10 | 1.62 (4.6) | 0.54 | 4.92 |
| 2048 | 8192x8192 | new webp-lossless | 52.8/48.2/48.8 | 34.4 | 0.10 | 0.46 (0.5) | 0.54 | 29.79 |
| 2048 | 8192x8192 | new png-lossless | 52.8/48.2/48.8 | 34.4 | 0.10 | 0.46 (0.5) | 0.54 | 42.68 |

## Per-tree camera and candidate Blender render times (seconds for two views at 256 / 512 / 1024 / 2048)
| tree | ortho m | depthRange m | new renders s |
|---|---|---|---|
| tree_v1 | 4.95 | 2.45 | 3.3 / 4.2 / 7.3 / 10.1 |
| tree_v2 | 4.9 | 2.3 | 5.7 / 6.6 / 10.3 / 10.6 |
| tree_v3 | 5.13 | 2.35 | 3.2 / 3.5 / 5.8 / 5.7 |
| tree_v4 | 4.33 | 1.9 | 3.2 / 3.5 / 6.1 / 5.8 |

## Findings
- Legacy normals were z-mirrored (nz < 0 on ~100% of texels). The new bake writes nz > 0 (explicit camera basis); this table does not penalise the legacy sign.
- Lossy WebP wrecks the normal map (mean 1.2-5.7 deg, p95 up to 25 deg, mostly the 4:2:0 chroma) at any size; colour q95 is about 38-45 dB. Lossless colour+normal gives 49-56 dB and 0.3-1.3 deg.
- 8-bit depth floors at about 0.4-0.6 cm mean error (one level = 1.9 cm); a lossless codec does not improve it.
- sharp png({effort}) silently palette-quantises: do not set it for lossless output.
- libwebp (even lossless) rewrites rgb under alpha 0 unless exact:true; bake_pack uses exact for webp-lossless.
