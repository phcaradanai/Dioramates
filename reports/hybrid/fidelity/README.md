# Tree fidelity review — provisional

The four supplied GLBs are the reference. The default for each tree is now `mesh`. Its delivery GLB retains the source position, normal and UV buffers, the same triangles and winding, the original double-sided material and specular extension, and byte-identical PNGs. Only the metric ground-centering transform and lossless geometry encoding differ. The original forest layout and the parked hybrid grove are unchanged.

## Where the old path lost detail

| Stage | Finding | Correction |
|---|---|---|
| Old 3D fallback | 1.48–1.50M source triangles reduced to 120k per tree; sampled maximum surface deviations 6–21 mm. 4096 px PNGs became 2048 px lossy WebP. | Deliver source geometry, material and texture bytes. Compare to the untouched originals, not to the decimated lab GLBs. |
| Blender data passes | Old view normals pointed predominantly away from the viewer. Colour coverage and the old normal/depth pass did not sample the same edge. These opaque GLBs do not have a missing foliage alpha map. | Extract base colour, normal-mapped surface direction, depth and PBR response from the source. Use an explicit camera basis and resolve matched silhouettes with coverage weights. |
| Packing and compression | Lossy WebP was the only bake output; there was no frame gutter, and the normal/depth representation could not safely be treated as an ordinary RGBA image. | Lossless PNG for the supplied previews. Encode linear-premultiplied colour as sRGB; store unassociated normal/depth separately. Keep a transparent guard area in each view. |
| GPU sampling | The old atlas lacked a minification chain. Across blended views an uncovered frame could darken or shift the surface; warp distorted silhouette edges. | Guarded trilinear colour and independent nearest depth/normal without mipmaps. Refuse cross-frame lookups, unassociate colour after filtering, and take depth from one surface. Leave reprojection off by default. |
| Desktop GLB loading | Studio showed textured trees while the packaged window drew the same meshes matte white. Three fetches embedded GLB image buffers through local `blob:` URLs, which the desktop policy allowed only for `<img>`. | Permit local blob fetches in the desktop document; retain the existing policy for scripts and remote requests. Native capture checks the dimensions of all three decoded maps. |
| Screen passes | A GTAO override rendered the undeformed card as an opaque plane. Bayer LOD interleaved two different silhouettes and could begin before the mesh was ready. Cutaway is a separate dither. | Skip cards in the GTAO pass. In opt-in Auto show only one ready representation and shadow caster at a time; isolate cutaway in Studio. |

[Geometry, texture and material audit for all four](runtime-asset-audit.json) · [Current policy](../../../bible/decisions/0030-source-fidelity-before-impostor-lod.md)

## What passed review checks

Studio rendered each tree through the shared runtime at 900×900, with 31 matched views per variant (orbit, elevation, zoom, foliage, trunk and silhouette). The native Electron window rendered 11 matched views per variant at 460×430. Within each comparison the camera, scale, light and background are held fixed. Blender passes use a separate, fixed orthographic camera and show unlit albedo; they are not directly scored against the lit perspective screenshots.

| Tree | Blender → packed → decoded, 512 px/view | Packaged desktop, 1:1 | Studio crops, 1:1 | Studio orbit |
|---|---|---|---|---|
| 1 | [Stages](pixels-bake-v1.png) | [Overview and zoom](pixels-after-native-v1.png) | [Foliage, trunk target and silhouette](pixels-after-studio-v1.png) | [Angles](runtime-capture-after-studio-v1-rotation.jpg) |
| 2 | [Stages](pixels-bake-v2.png) | [Overview and zoom](pixels-after-native-v2.png) | [Foliage, trunk target and silhouette](pixels-after-studio-v2.png) | [Angles](runtime-capture-after-studio-v2-rotation.jpg) |
| 3 | [Stages](pixels-bake-v3.png) | [Overview and zoom](pixels-after-native-v3.png) | [Foliage, trunk target and silhouette](pixels-after-studio-v3.png) | [Angles](runtime-capture-after-studio-v3-rotation.jpg) |
| 4 | [Stages](pixels-bake-v4.png) | [Overview and zoom](pixels-after-native-v4.png) | [Foliage, trunk target and silhouette](pixels-after-studio-v4.png) | [Angles](runtime-capture-after-studio-v4-rotation.jpg) |

- **Source 3D:** 124 matched Studio views gave identical silhouettes (IoU 1.0000) and per-tree mean RGB RMSE of 0.067–0.082 on a 0–255 scale. In the packaged window all three source maps decoded at 4096×4096 on all four trees. Auto selected the exact same 3D pixels in the 44 normal/zoom native comparisons.
- **Bake and packing:** tested 256, 512, 1024 and 2048 px **per view** on all four trees; the 4×4 atlases span 1024, 2048, 4096 and 8192 px respectively. At 512 the revised PNG path measured 42.3 dB edge PSNR and 2.2° p95 normal error, versus 34.0 dB and 16.2° for the legacy-style WebP comparison (before penalizing the old normal sign). The full-size packing check places two trial views at their real atlas offsets and confirms unchanged tile bytes for colour and normal/depth; PNG decodes to the exact packed bytes. Quantization to 8-bit and the underlying fixed view still limit the result. See the [resolution and codec sweep](bake-README.md).
- **Nearest, blend, depth:** the improved impostor is still not an artwork-equivalent substitute. The perspective ground truth reveals different branch overlap and self-shadowing even at a sampled direction. Native nearest silhouette IoU ranged from 0.746 to 0.877. At the 11.25° midpoint blending doubled nearby branches. Writing pixel depth did not restore them; reprojection introduced small torn or jagged shapes. See [tree 1](pixels-diagnostics-studio-v1.png) and [tree 3](pixels-diagnostics-studio-v3.png). None is the default.
- **LOD and cutaway:** the 800×600 diagnostic zoom sweep held opposite representations in the hysteresis band depending on zoom direction, with only one visible surface at every stop. The separate cutaway test used the same focus uniforms pointed at each tree's trunk; the enabled hole is visible in the cutaway frames and is not part of the baseline. See the [diagnostic measurements](runtime-capture-diagnostics-metrics.json) and [main measurements](runtime-capture-after-metrics.json).
- **Decision:** 512 px/view is the lossless Studio preview default, not a production sprite approval. Auto uses projected pixels per view texel (return below 0.65, switch to 3D at 0.9) and independently rejects off-pitch views (4° return, 8° switch). The shipped tree definitions stay on source-faithful 3D through the entire orbit. Nearest-view popping is therefore limited to opt-in sprite modes. Rendering the original geometry costs materially more; frame time and load time were not benchmarked for this fidelity pass.

[Studio grove and controls](studio-controls.png) · [Legacy baseline](runtime-evidence.md)

## Reproduce

- `node tools/production/hybrid-fidelity.mjs audit` measures the old decimated lab meshes against the originals.
- `node tools/production/hybrid-fidelity.mjs fallback` regenerates and verifies all four lossless mesh deliveries from the supplied originals.
- Studio → Scene & Tiles → select the parked **Hybrid grove** without saving. Studio → **Hybrid 2.5D** has Bake quality (pixels per view and texture encoding), Shader options (filter, anisotropy, separate pixel depth/reprojection, cutaway, wind), nearest/blend/auto previews, and independent LOD return/switch thresholds. Its comparison captures the same camera and scene at 460×430 or 800×600, with wind and cutaway disabled.
- `node tools/trees/bake_fidelity.mjs all --views 1,9` produces the Blender and codec trials. `node tools/trees/bake-stage-proof.mjs` uses the retained passes for the 1:1 stage sheets and exact packing checks.
- `node tools/production/hybrid-fidelity-capture.mjs --tag=after --app=. --fidelity` captures the main matrix; `node tools/production/hybrid-fidelity-compare.mjs --tag=after` writes the images and measurements.
- For midpoint and LOD/cutaway isolation: `node tools/production/hybrid-fidelity-capture.mjs --tag=diagnostics --app=. --fidelity --diagnostics --surfaces=studio --trees=v1,v3 --size=800 --variants=runtime,original,multiview,blend,depth,reproject,cut-mesh,cut-sprite,auto --views=half-view,half-view-zoom,lod0,lod1,lod2,lod3,lod4,lod5,lod6,edge,cut-a,cut-b,cut-c`, then `node tools/production/hybrid-fidelity-compare.mjs --tag=diagnostics --surfaces=studio --trees=v1,v3`.
