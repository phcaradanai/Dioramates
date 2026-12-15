# OMP Integration Handoff Manifest — Approved Curlet Q4 Collection (`CUR-001`..`CUR-010`)

- **Date:** 2026-12-14
- **Owner (Creative & Source Assets):** Antigravity
- **Consumer (Runtime, Rigging, Optimization, Registry):** OMP
- **Visual Approval Status:** **All 10 Curlet Q4 variants visually approved by the user and frozen.**
- **Studio / Content Governance (`AGENTS.md` Rule 2):** Machine configs (`content/`, `assets/creature/materials/a02-material-library.json`, `component-record.json`, and `appearance-recipes/curlet/CUR-*-q4.json`) retain `"status": "provisional"` for Studio Review workflow separation; human visual art approval is recorded in [`reports/art-production/curlet-q4-approval-registry.json`](../../reports/art-production/curlet-q4-approval-registry.json) with `"approval_state": "human_visually_approved_q4"`.
- **Lineup Contact Sheet:** [`assets/creature/collection-boards/curlet/curlet-q4-approved-lineup.png`](collection-boards/curlet/curlet-q4-approved-lineup.png)

> **Non-Modification Rule:** Do **not** overwrite or regenerate the frozen Q4 `.blend`, `.glb`, or Q4 texture files listed below. Generate runtime LODs, compressed GLBs, skeletal rigs, and `content/` registrations as derived runtime assets beside these sources.

---

## 1. Locked Curlet Family Foundation (`CUR-001` Q4)

- **Foundation Asset:** `CUR-001` Original Curlet Q4 — commit `e5fa897`
- **Source `.blend`:** `assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.blend` (`fd5477ef6117...`)
- **Source `.glb`:** `assets/creature/variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb` (`43fbc96987a8...`)
- **Appearance Recipe:** `assets/creature/appearance-recipes/curlet/CUR-001-q4.json` (`foundationLocked: true`)
- **Scale & Grounding:** Metric `1 u = 1 m`, `min_z = 0.000 m`, height `75.61 cm` (`<= 100 cm` Dioramates limit; `baseScale: 0.72` in existing runtime metadata)
- **Shared Foundation Meshes (Inherited Across All 10 Variants):**
  - `CUR-010-Q2_body` (`1,615` verts, `2,976` tris, shared UV layout)
  - `CUR-010-Q2_eye_l`, `CUR-010-Q2_eye_r` — **Signature Eye Standard** (`CUR-001..006`, `CUR-008..010`)
  - `CUR-010-Q2_foot_l`, `CUR-010-Q2_foot_r`
  - `CUR-010-Q2_mouth` (`CUR-001`, `CUR-003`, `CUR-004`, `CUR-006`, `CUR-007`, `CUR-008`, `CUR-009`, `CUR-010`)
  - Variant expression overrides:
    - `CUR-002` Beanlet & `CUR-005` Bloomie swap `CUR-010-Q2_mouth` for open-mouth + inner tongue (`*-Q4_mouth_outer`, `*-Q4_mouth_tongue`)
    - `CUR-007` Sporelet swaps open Signature Eyes for recovered R2 closed-eye curves (`CUR-007_eye_l`, `CUR-007_eye_r`)
- **Attachment Sockets (5 Empties):** `socket_head_top`, `socket_crown_l`, `socket_crown_r`, `socket_face_center`, `socket_tail_root`

---

## 2. Frozen Variant Inventory (`CUR-001`..`CUR-010` Q4)

All 10 variants passed `blender-asset-qa` (`qa_check pass=True`, `0` errors, `min_z = 0.000 m`, heights `70.46–77.64 cm <= 100 cm`) and Khronos `glTF-Validator` (`0` errors, `0` warnings). Full SHA-256 digests and per-texture checksums are stored in [`reports/art-production/curlet-q4-approval-registry.json`](../../reports/art-production/curlet-q4-approval-registry.json).

| ID | Name | Rarity | Commit | Tris | Dims (`W x D x H` cm) | Material Preset | Source `.glb` (`SHA-256[:12]`) | Q4 Recipe |
|---|---|---|---|---:|---|---|---|---|
| `CUR-001` | Original Curlet *(Foundation)* | common | `e5fa897` | 14,596 | `65.86 x 70.72 x 75.61` | `matte_vinyl` | `variants/curlet/CUR-001-original-curlet-q4/CUR-001-q4-source.glb` (`43fbc96987a8`) | `appearance-recipes/curlet/CUR-001-q4.json` |
| `CUR-002` | Beanlet | common | `c0d9c89` | 18,152 | `65.86 x 70.53 x 70.46` | `matte_vinyl` | `variants/curlet/CUR-002-beanlet-q4/CUR-002-q4-source.glb` (`640389a4de40`) | `appearance-recipes/curlet/CUR-002-q4.json` |
| `CUR-003` | Berrybud | common | `3b4a2f7` | 12,140 | `65.86 x 70.22 x 71.78` | `satin_vinyl` | `variants/curlet/CUR-003-berrybud-q4/CUR-003-q4-source.glb` (`0a7658ee19fb`) | `appearance-recipes/curlet/CUR-003-q4.json` |
| `CUR-004` | Cloverkin | uncommon | `ae5e0cd` | 15,424 | `84.60 x 70.75 x 74.66` | `satin_vinyl` | `variants/curlet/CUR-004-cloverkin-q4/CUR-004-q4-source.glb` (`04fe88c24363`) | `appearance-recipes/curlet/CUR-004-q4.json` |
| `CUR-005` | Bloomie | uncommon | `bd0e5e3` | 15,844 | `84.18 x 71.03 x 77.54` | `satin_vinyl` | `variants/curlet/CUR-005-bloomie-q4/CUR-005-q4-source.glb` (`551286b36b7d`) | `appearance-recipes/curlet/CUR-005-q4.json` |
| `CUR-006` | Frostbud | rare | `51f815c` | 9,216 | `65.86 x 69.51 x 73.08` | `translucent_frost_crystal` | `variants/curlet/CUR-006-frostbud-q4/CUR-006-q4-source.glb` (`9fce78f27f45`) | `appearance-recipes/curlet/CUR-006-q4.json` |
| `CUR-007` | Sporelet | rare | `155bc67` | 13,724 | `65.86 x 76.22 x 75.35` | `velvet_vinyl` | `variants/curlet/CUR-007-sporelet-q4/CUR-007-q4-source.glb` (`294c12e768c1`) | `appearance-recipes/curlet/CUR-007-q4.json` |
| `CUR-008` | Amberhorn | epic | `3a9a6bc` | 22,640 | `65.86 x 69.92 x 75.08` | `translucent_amber` | `variants/curlet/CUR-008-amberhorn-q4/CUR-008-q4-source.glb` (`3e09e187a186`) | `appearance-recipes/curlet/CUR-008-q4.json` |
| `CUR-009` | Moonpetal | epic | `1496b81` | 15,524 | `111.79 x 68.79 x 77.64` | `pearl_satin` | `variants/curlet/CUR-009-moonpetal-q4/CUR-009-q4-source.glb` (`e844780a7d19`) | `appearance-recipes/curlet/CUR-009-q4.json` |
| `CUR-010` | Aurorabloom *(Gem Std)* | legendary | `ce2d01e` | 9,080 | `65.86 x 82.39 x 75.00` | `aurora_opal_gem` | `variants/curlet/CUR-010-aurorabloom-q4/CUR-010-q4-source.glb` (`9b09eeab395c`) | `appearance-recipes/curlet/CUR-010-q4.json` |

*(All `variants/...` and `appearance-recipes/...` paths above are relative to `assets/creature/`.)*

---

## 3. Reusable Gemstone Material Standard (`aurora_opal_gem`)

Preserved in [`assets/creature/materials/a02-material-library.json`](materials/a02-material-library.json) under `"presets.aurora_opal_gem"`, derived from approved `CUR-010` Aurorabloom Q4 Candidate C (`ce2d01e`).

- **Visual Target:** Transparent, faceted polished fantasy gemstone (no frosted haze, opaque plastic, or murky interior).
- **Blender Cycles Principled BSDF (Authoritative Look-Dev):**
  - `Transmission Weight`: `0.90` | `Roughness`: `0.055` | `IOR`: `1.49` | `Specular IOR Level`: `0.90`
  - `Coat Weight`: `1.00` | `Coat Roughness`: `0.018` | `Coat IOR`: `1.58`
  - `Thin Film Thickness`: `500.0` nm | `Thin Film IOR`: `1.48`
  - `Dispersion Scale`: `0.20` (`Abbe Number`: `42.0`)
  - Albedo clarity: `HSV(Sat 0.78, Val 1.19)` mixed `0.20` toward `[0.95, 0.965, 1.0]`
  - `Volume Absorption`: Color `[0.88, 0.91, 1.0]`, Density `0.65`
- **Three.js r187 `MeshPhysicalMaterial` Parity (For OMP Runtime Material Upgrade):**
  - `roughness`: `0.055`, `ior`: `1.49`, `transmission`: `0.88`, `thickness`: `0.21`
  - `attenuationColor`: `"#b8c4ff"`, `attenuationDistance`: `0.22` (Beer-Lambert optical clarity)
  - `dispersion`: `0.28`, `clearcoat`: `1.0`, `clearcoatRoughness`: `0.018`
  - `iridescence`: `1.0`, `iridescenceIOR`: `1.48`, `iridescenceThicknessRange`: `[260, 540]`
  - `envMapIntensity`: `1.62`, with subtle `0.06` mix toward `#f2f6ff` on vertex/base crystal tint

*(Note: Other specialty presets in `a02-material-library.json` — `translucent_frost_crystal` for `CUR-006`, `translucent_amber` for `CUR-008`, `pearl_satin` for `CUR-009`, and vinyl sheen presets `matte_vinyl`/`satin_vinyl`/`velvet_vinyl` — contain companion `runtimeHandoff` Three.js recipes.)*

---

## 4. Modular Anatomy & Texture Inventory

Each variant GLB keeps separate named meshes for modular rigging, spring secondary motion, and expression swaps:

- **CUR-001 Original Curlet:** `CUR-001-Q4_sprout_curl`, `CUR-001-Q4_bud_1`, `CUR-001-Q4_bud_2`, `CUR-001-Q4_sprout_leaf`, `CUR-001-Q4_tail_puff` | Textures (`cur001-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-002 Beanlet:** `CUR-002-Q4_stem`, `CUR-002-Q4_leaf_l`, `CUR-002-Q4_leaf_r`, `CUR-002-Q4_mouth_outer`, `CUR-002-Q4_mouth_tongue`, `CUR-002-Q4_tail_puff` | Textures (`cur002-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-003 Berrybud:** `CUR-003-Q4_stem_base`, `CUR-003-Q4_berry_top`, `CUR-003-Q4_berry_l`, `CUR-003-Q4_berry_r`, `CUR-003-Q4_leaf_l`, `CUR-003-Q4_leaf_r`, `CUR-003-Q4_tail_puff` | Textures (`cur003-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-004 Cloverkin:** `CUR-004-Q4_stem`, `CUR-004-Q4_crown_hub`, `CUR-004-Q4_clover_tl`, `CUR-004-Q4_clover_tr`, `CUR-004-Q4_clover_bl`, `CUR-004-Q4_clover_br`, `CUR-004-Q4_side_leaf_l`, `CUR-004-Q4_side_leaf_r` | Textures (`cur004-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-005 Bloomie:** `CUR-005-Q4_calyx_base`, `CUR-005-Q4_petal_0..4`, `CUR-005-Q4_flower_center`, `CUR-005-Q4_side_petal_l`, `CUR-005-Q4_side_petal_r`, `CUR-005-Q4_mouth_outer`, `CUR-005-Q4_mouth_tongue` | Textures (`cur005-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-006 Frostbud:** `CUR-006-Q4_crystal_main`, `CUR-006-Q4_crystal_l`, `CUR-006-Q4_crystal_r`, `CUR-006-Q4_tail_puff` | Textures (`cur006-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-007 Sporelet:** `CUR-007_eye_l`, `CUR-007_eye_r`, `CUR-007-Q4_cap_stem`, `CUR-007-Q4_cap_dome`, `CUR-007-Q4_cap_dome_gills`, `CUR-007-Q4_tail_stem`, `CUR-007-Q4_tail_cap`, `CUR-007-Q4_tail_cap_gills` | Textures (`cur007-q4/`): `BaseColor`, `ORM`, `Cap`
- **CUR-008 Amberhorn:** `CUR-008-Q4_horn_l`, `CUR-008-Q4_horn_r`, `CUR-008-Q4_leaf_stem`, `CUR-008-Q4_autumn_leaf`, `CUR-008-Q4_spiral_tail` | Textures (`cur008-q4/`): `BaseColor`, `ORM`, `Eye`
- **CUR-009 Moonpetal:** `CUR-009-Q4_crescent_moon`, `CUR-009-Q4_petal_ear_l`, `CUR-009-Q4_petal_ear_r` | Textures (`cur009-q4/`): `BaseColor`, `ORM`, `Eye`, `Moon`, `PetalEar`
- **CUR-010 Aurorabloom:** `CUR-010-Q2_calyx`, `CUR-010-Q4_lotus_c`, `CUR-010-Q4_lotus_l`, `CUR-010-Q4_lotus_r`, `CUR-010-Q4_tail_crystal`, `CUR-010-Q4_brow_l`, `CUR-010-Q4_brow_r` | Textures (`q4/`): `T_Curlet_CUR-010-Q4_BaseColor.png`, `T_Curlet_CUR-010-Q4_ORM.png`, `T_Curlet_CUR-010-Q4_Eye.png`

---

## 5. Preserved Historical Baselines & Recipes

Nothing from earlier milestones was overwritten or removed:
- **Git Baselines:** `8daa085` (A01 body lock), `c706ba4` (A02 R1), `12b39e4` (A02-Q1 crystal study), `e7f109b` (A02-Q2 body/eyes + Sporelet R2 closed eyes), `451acdd` (A02-Q3 hybrid crystal recovery).
- **Legacy Appearance Recipes:** `assets/creature/appearance-recipes/curlet/CUR-001.json` .. `CUR-010.json` remain intact alongside the new `CUR-001-q4.json` .. `CUR-010-q4.json` entries listed in `assets/creature/appearance-recipes/curlet/index.json`.

---

## 6. OMP Integration Checklist

1. **LOD / Triangle Budget:** Six Q4 high-res sources exceed the `14,000`-tri runtime budget (`CUR-001` at `14,596`, `CUR-002` at `18,152`, `CUR-004` at `15,424`, `CUR-005` at `15,844`, `CUR-008` at `22,640`, `CUR-009` at `15,524`). Generate decimated/optimized runtime GLBs beside the frozen sources without altering facial loops, leaf/petal silhouettes, or crystal facets.
2. **Material Parity Binding:** Wire runtime `MeshPhysicalMaterial` overrides for `aurora_opal_gem` (`CUR-010`), `translucent_amber` (`CUR-008`), `translucent_frost_crystal` (`CUR-006`), `pearl_satin` (`CUR-009`), and soft vinyl sheen (`CUR-001..005, 007`).
3. **Rigging & Expressions:** Bind `CUR-010-Q2_body`, feet, crown attachments, and tails using the 5 sockets; connect blink/happy/sleep facial tracks (respecting `CUR-002`/`005` sculpted open mouths and `CUR-007` default closed eyes).
4. **Content Registration:** Register Curlet Q4 runtime derivatives into `content/` and validate with `npm run check` and desktop performance tests.
