# CUR-001 Original Curlet r3 — QA

Status: **provisional, not approved**. This is a separate candidate for human visual review; no original, approved asset, registry, or production content was replaced.

## Geometry and scale

- Blender metric scene. Total mesh bounds: X `[-0.307893, 0.320634]` m, Y `[-0.282959, 0.293813]` m, Z `[0.000000, 0.850000]` m. Overall dimensions: `0.628527 × 0.576773 × 0.850000` m. Ground is `z=0`; max height is 85 cm. Mesh object scales are applied (`1,1,1`).
- Body bounds: approximately `0.589594 × 0.550074 × 0.547979` m; width/height ratio `1.076`, giving a broad, compact silhouette.
- 13 audited meshes, **19,660 triangles total**. QA result: `ok:true`, `pass:true`, `errors:[]`. Every mesh has 0 n-gons, boundary edges, nonmanifold edges, wire edges, loose verts, degenerate faces, zero-length edges, inconsistent-normal edges, duplicate verts, or inside-out islands. QA reports 0 floating parts and 0 z-fighting pairs. Object scales are `[1,1,1]`.
- Audit warnings remain: 100% UV overlap on crown curl, crown leaf, and both Signature Eye meshes; the eye layout is inherited/mirrored, while curl/leaf UVs are not cleared for baking. Also 16 embedded cheek/body triangle pairs on each cheek, 2 bud/bud pairs, and 1 bud/curl pair are reported as back-to-back intersections. They are intentional embedded attachments, not floating geometry, but are still warnings and not optimized away.
- Bud 1 was initially detached. Final placement was snapped to the measured nearest surface on the crown curl using a BVH nearest-point result, with 1 mm overlap. Final QA then reported `floating:[]`.

## Materials and render response

Shader base colors are set from exact sRGB palette values converted to Blender linear values: body/feet `#F3C5A5`, crown `#91B98A`, cream tail `#FFF0D5`, cheek `#ECA4A0`; non-eye materials have metallic `0` and roughness `0.64`. The retained Signature Eye uses its source gradient/catchlight texture and roughness `0.08`, metallic `0`. Final evidence uses neutral soft area lights, a beige world, and Standard view transform. Median render samples from `CUR-001-r3-hero.png` (not albedo swatches) were body `(242,194,159)`, crown `(147,183,133)`, tail `(247,230,200)`, cheek `(231,159,150)`, background `(234,229,221)`. The render response is close but not pixel-identical to the shader swatches; the cream sample is most affected by illumination/shading.

## GLB validation

`gltf-validator` on `CUR-001-r3-source.glb`: **0 errors, 0 warnings, 16 informational messages**. This validates the exported GLB structure, not artistic fidelity or UV warning suitability.

## Acceptance criteria

| Criterion | Result | Evidence |
|---|---|---|
| Separate editable candidate and adjacent texture; originals untouched | PASS | `CUR-001-r3-source.blend`, `CUR-001-r3-signature-eye.png` |
| A01 root/socket node-name compatibility | PASS | A01 and r3 GLB node arrays share `CUR-001_root` and all five `socket_*` names |
| Metric scale, 85 cm height, compact body silhouette | PASS | Bounds above; `reports/creatures/cur001-r3/CUR-001-r3-hero.png` |
| Mesh geometry QA: manifold, normals, degenerate/duplicate-free, no floating parts | PASS | Blender QA output: `pass:true`, no geometry errors; warnings listed above |
| UVs are bake-ready with no overlaps | FAIL / NOT BAKE-CERTIFIED | Blender QA warns 100% overlap on crown curl, leaf, and both eyes |
| No visible z-fighting; applied scales | PASS | Blender QA: `zfighting:[]`, all mesh scales `[1,1,1]` |
| GLB validates with zero errors | PASS | `gltf-validator`: 0 errors, 0 warnings |
| Three.js preview loads candidate | PASS | `reports/creatures/cur001-r3/threejs-preview.png`; standalone `preview.html`, no page console errors observed |
| Review package complete | PASS | Reference comparison, matched regression board, hero/front/side/rear, crown/face closeups, 128/96/64 previews listed in `reports/creatures/cur001-r3/` |

## Remaining reference differences

The catalog target is a visibly softer near-spherical toy with a narrower stem, a more delicate inward fiddlehead, and a broader/rounder leaf tip. r3 has the requested closed loop and two gold oval details, but its loop remains thicker than the catalog and its leaf reads somewhat pointed and steeply swept. Eye geometry/texture now uses the Signature Eye standard and catchlights, although exact eye proportions and three-quarter placement still differ slightly from the small catalog tile. The render samples are close to the palette but the cream tail reads dimmer than its shader swatch. This is ready for human review, not approval or a shipping-quality UV-bake deliverable.