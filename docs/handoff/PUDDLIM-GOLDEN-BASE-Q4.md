# Puddlim Q4 Golden Base Specification (Frozen from PUD-009 R03)

**Authoritative Golden Base Source:** `PUD-009 Pearlescent — Q4 Revision 03` (`Q4 — HUMAN APPROVED`)  
**Branch / Freeze Commit:** `art/puddlim-q4` @ `b238c49`  
**Reusable Implementation Package:** `tools/assets/puddlim_q4/` (`golden_base.py`, `textures.py`)

## 1. Frozen Reference Checksums (Must Never Be Modified)

- `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.blend`  
  SHA-256: `d6a1bf4484332463637ce74826c25ea96ad8185c9dec5298c80b7de6cb46413f`
- `assets/creature/variants/puddlim/PUD-009-pearlescent-q4/PUD-009-q4-source.glb`  
  SHA-256: `ddd3771eb009dcf9373362bbd4eea8b1dbecee4e017c03a369024fbe582e5542`
- **Historical Revisions (Do Not Use as Production Defaults):**
  - `R01` (`477cfcb`, `reports/art-production/puddlim-q4-candidates/PUD-009-r01/`)
  - `R02` (`4004cf0`, **HUMAN REJECTED**, `reports/art-production/puddlim-q4-candidates/PUD-009-r02/`)

---

## 2. Approved R03 Golden Base Techniques

### A. Primary Capsule Body (`2,592` tris)
- **Coordinate Frame:** Front `-Y`, Rear `+Y`, Creature Left `+X`, Up `+Z`, strictly grounded at `z = 0.0`.
- **Dimensions:** `BODY_CENTER = (0.0, -0.02, 0.200)`, `BODY_RX = 0.228`, `BODY_RY = 0.348`, `BODY_RZ = 0.186`.
- **Surface Equation:** `sy = copysign(|uy|^0.74, uy)`, upper dome `sz = uz * 1.03`, lower river-pebble belly `sz = -(-uz)^0.82 * 0.90`, gentle hip fullness `sx = ux * (1.0 + 0.075 * (1 - uy^2))`.
- **UV Layout:** Belly-midline seam (`|x| < 0.008`, `z < 0.180`) unwrapped via `bpy.ops.uv.unwrap(method="ANGLE_BASED", margin=0.02)` so cheeks, flanks, and brow remain 100% seam-free.

### B. Organic Rounded Feet & Body Integration (`572` tris × 4)
- **Placement Landmarks:** Front pair `(±0.110, -0.172)`, Rear pair `(±0.110, 0.140)`.
- **Silhouette:** Plump egg/ovoid UV-sphere (`rx = 0.057, ry = 0.059, r_bot = 0.052`) with gentle bottom cushioning (`sz = -(-uz)^0.88` for `uz < 0`) and soft equatorial fullness (`w = 1 + 0.04*(1 - uz^2)`).
- **Body Integration & Animation Safety:** Upper ~45% embeds naturally into the belly cavity and continues as an inward-tapering `8.8 cm` internal upper dome (`w -= 0.10 * uz^2`) so neither walk pitch (`-0.35 rad`) nor `+14 cm` hop apex exposes gaps or pokes through flanks.
- **Color & Surface Matching:** Uses identical shader response to `Mat_PUD-XXX-Q4_Body`, sampling `eval_variant_body_srgb()` at the exact belly ray-cast height `bz` and smoothly blending down toward soft lower cushion tints.

### C. Prohibited Visual Patterns (Explicitly Banned from R02 Rejection)
> **PROHIBITED — R02 Cylindrical Feet:** Do **NOT** use R02's straight-walled cylindrical leg profile (`prof = 1.04 - 0.06*u^2` with steep flat bottom pad `t <= 0.20`). That silhouette creates cylindrical furniture legs / pegs and fails Dioramates quality gates even when Blender QA & Khronos pass cleanly.  
> **PROHIBITED — Thin Pinched UV-Sphere Petal Fans:** Do **NOT** flatten a UV sphere across a radial envelope that pinches outer edges toward zero thickness (R01/R02 tail/fin failure). Use `build_sculpted_seashell()` or thick tapered organic sculpting instead.

### D. Native Anatomical Attachment & Expressions
- **Open Signature Eyes (Variants `01, 02, 04, 05, 06, 08`):** Append `CUR-010-Q2_eye_l/r` and `Mat_CUR-010-Q2_Eye` from `assets/creature/reusable-standards/dioramates-golden-components.blend`, pack `assets/creature/reusable-standards/T_SignatureEye_Standard.png` (`sRGB`), center meshes, bake uniform `0.40` scale into geometry (`obj.scale == [1, 1, 1]`), yaw gently outward (`±15°`), and raycast-seat onto the front dome.
- **Closed / Arc Eyes & Mouths:** Swept watertight rounded-cap tubes (`build_swept_tube`) projected onto the front dome (`embed = radius * 0.42`) with approved `Mat_CUR-010-Q2_Ink` appended from `CUR-010-q4-source.blend`. (`PUD-003` uses happy `^ ^` upward arcs; `PUD-004` adds a flush coral open-mouth tongue interior inside its happy D-smile; `PUD-007` preserves `PUD-009`-style sleepy closed downward-U eyes.)
- **Landmark Side Fin Anchoring (`PUD-004`, `PUD-006`, `PUD-007`):** Fins/gills anchor immediately behind the rosy cheeks so their visual center aligns closely with `FRONT_FOOT_Y = -0.172` and never drift back toward the hind legs.
- **All-Quad Sculpted Shell-Fan & Paddle Geometry (`build_sculpted_seashell` / `build_plump_paddle`):** Closed `(s, psi)` all-quad manifold surfaces with convex lobe domes, crisp smooth U-grooves, rounded outer rims, and `cup_depth` clearance.

### E. UV & Vertex-Color Workflow + GLB Export
- **UV Textures (`2048×2048` sRGB BaseColor + `1024×1024` Non-Color ORM):** Rasterized from 2048×2048 UV→3D barycentric lookup (`uv_lookup.npz`), 4-pass gutter dilation applied **before** Pillow Gaussian cheek blush (`radius ~ 11 px @ 2048 px`).
- **Vertex-Color GLB Export:** Save `.blend` first with full Cycles node graphs (`LayerWeight` orient mixes / thin-film iridescence), then ensure `VERTEX_COLOR -> Base Color` is wired directly on vertex-colored materials before `export_scene.gltf` so `COLOR_0` carries linear pigments accurately into Three.js r187 without Blender emitting white fallback `COLOR_0` + `COLOR_1`.

### F. Pearl Nacre, Mother-of-Pearl & Translucent Material Recipes
- **`Mat_PUD-009-Q4_Pearl` & `Mat_PUD-009-Q4_Shell`:** Mid-pastel base chroma + `Coat Weight 1.0`, `Coat Roughness 0.036–0.038`, `Coat IOR 1.62`, `Thin Film IOR 1.46–1.48`, mirrored in Three.js r187 by `applyPearlNacreOptics` (`evalIridescence` + dual-lobe `getIBLRadiance` over HDR `studioEnv`). Only apply to variants whose reference calls for pearl/nacre (do not coat matte clay/vinyl variants).
- **Variant-Specific Finishes:** Match `a02-material-library.json` presets per reference card (`matte_vinyl` for `01/02/03/06`, `satin_vinyl` for `04/05/08`, `pearl_satin` + translucent glossy jelly for `07`).

### G. Scale, Sockets & Animation Compatibility
- **Metric Scale:** Height well within `<= 1.0 m` (`0.40–0.57 m`), grounded at `z = 0.0`, all object transforms applied (`[1, 1, 1]`), total budget `<= 14,000` tris.
- **Preserved Sockets (6):** `socket_head_top`, `socket_back_center`, `socket_face_center`, `socket_tail_root`, `socket_fin_l`, `socket_fin_r`.
- **Rig Validation:** Tested under both static `NativeVariantRig` and articulated `FamilyRig` (`stepHeight 0.03`, `stepForward 0.025`, `squash [-0.10, +0.18]`, `tail wag ±28°`, `+14 cm` hop apex).
