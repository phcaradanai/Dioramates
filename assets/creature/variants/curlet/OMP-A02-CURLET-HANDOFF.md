# Dioramates — OMP Handoff Manifest: A02 Batch 01 Curlet Collection

> **STATUS: A02 BATCH 01 (CURLET — 10 NATIVE VARIANTS) READY FOR HUMAN VISUAL APPROVAL.**
> **NOT APPROVED. NOT INTEGRATED INTO RUNTIME. BATCHES 02–07 (PIPKIN–GRUBBIN) HELD PENDING CURLET APPROVAL.**
>
> Category: **Creature Egg (native inherent appearances only — NO costumes/Style Capsules).**  
> Frozen A01 anchor `assets/creature/curlet-hero.{blend,glb}` remains **unmodified**.

---

## 1. Skills & Tools Verified and Used

- **Skills loaded & applied:**
  - `.claude/skills/blender-core/SKILL.md` (headless execution via `run_in_blender.py`, Blender 5.3 API compliance)
  - `.claude/skills/blender-asset-qa/SKILL.md` (`qa_check.py` `profile="game"`, `uv=True` on re-imported GLBs)
  - `.claude/skills/blender-animation/SKILL.md` (attachment & secondary-motion socket readiness)
  - `.claude/skills/blender-pbr-materials/SKILL.md` (sRGB vs Non-Color, Principled BSDF 5.3 rules, Khronos PBR Neutral)
  - `.claude/skills/blender-export-pipelines/SKILL.md` (glTF 2.0 `Y-up`, applied transforms, clean export)
- **Tools used:** Blender **5.3.0** Cycles CPU + OpenImageDenoise, Python Pillow, **Khronos `gltf-validator` (`2.0.0-dev.3.10`)**.
- **Not used:** Zero image-generation quota spent. Zero external tools installed. Zero runtime files modified.

---

## 2. Technical Validation Summary (All 27 GLBs Pass)

- **Scale:** `1 u = 1 m` (all 10 variants **`63.8 – 80.3 cm` tall**, strictly `≤ 100 cm`)
- **Orientation:** `Y-up`, front `+Z` in `.glb` (`Z-up`, front `-Y` in `.blend`)
- **Ground Contact:** exact **`minY = 0.000 m`** on all 10 assembled variants
- **Triangle Budget:** all 10 variants **`10,448 – 13,640 tris`** (strictly under `14,000` budget)
- **Blender `qa_check.py` (`profile="game"`, `uv=True`):** **10/10 PASS (`0` errors)**
- **Khronos `gltf-validator`:** **27/27 GLBs checked (10 variants + 17 standalone modular parts) — `0` errors, `0` warnings**

---

## 3. Complete 10-Variant Curlet Inventory

| ID | Name | Rarity | Source `.glb` | Dims W × H × D (cm) | Tris | GLB Bytes | `qa_check` | Khronos | Body Texture / Finish | Modular Parts |
|---|---|---|---|---:|---:|---:|---|---|---|---|
| `CUR-001` | Original Curlet | Common | `variants/curlet/CUR-001-original-curlet/CUR-001-source.glb` | 60.7 × 77.8 × 65.2 | `12,832` | `336,988` | PASS | `0 err / 0 warn` | Solid `#F3C5A5` (`matte_vinyl`) | `fiddlehead`, `puff`, `open_smile` |
| `CUR-002` | Beanlet | Common | `variants/curlet/CUR-002-beanlet/CUR-002-source.glb` | 60.7 × 71.4 × 65.1 | `12,392` | `326,800` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-002_BaseColor.png` (`matte_vinyl`) | `bean_sprout`, `puff`, `open_o` |
| `CUR-003` | Berrybud | Common | `variants/curlet/CUR-003-berrybud/CUR-003-source.glb` | 60.7 × 65.0 × 65.2 | `13,640` | `360,912` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-003_BaseColor.png` (`matte_vinyl` + `satin_vinyl` berries) | `berry_cluster`, `puff`, `open_smile` |
| `CUR-004` | Cloverkin | Uncommon | `variants/curlet/CUR-004-cloverkin/CUR-004-source.glb` | 65.4 × 80.3 × 65.2 | `13,188` | `357,568` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-004_BaseColor.png` (`matte_vinyl`) | `four_leaf_clover`, `leaf_pair`, `puff`, `open_smile` |
| `CUR-005` | Bloomie | Uncommon | `variants/curlet/CUR-005-bloomie/CUR-005-source.glb` | 75.1 × 63.8 × 65.2 | `13,340` | `353,000` | PASS | `0 err / 0 warn` | Solid `#F8DFAC` (`satin_vinyl`) | `five_petal_bloom`, `petal_pair`, `puff`, `happy_d` |
| `CUR-006` | Frostbud | Rare | `variants/curlet/CUR-006-frostbud/CUR-006-source.glb` | 60.7 × 72.6 × 65.2 | `12,348` | `375,688` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-006_BaseColor.png` (`pearl_satin` + `translucent_frost_crystal`) | `frost_crystals`, `puff`, `open_smile` |
| `CUR-007` | Sporelet | Rare | `variants/curlet/CUR-007-sporelet/CUR-007-source.glb` | 60.7 × 74.2 × 69.8 | `10,700` | `305,372` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-007_BaseColor.png` (`velvet_vinyl`) | `mushroom_cap`, `mini_mushroom`, `sleepy_u` |
| `CUR-008` | Amberhorn | Epic | `variants/curlet/CUR-008-amberhorn/CUR-008-source.glb` | 60.7 × 69.7 × 67.3 | `10,448` | `299,516` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-008_BaseColor.png` (`satin_vinyl` + `translucent_amber`) | `amber_horns_leaf`, `amber_curl`, `open_smile` |
| `CUR-009` | Moonpetal | Epic | `variants/curlet/CUR-009-moonpetal/CUR-009-source.glb` | 79.8 × 70.8 × 65.2 | `13,100` | `349,116` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-009_BaseColor.png` (`pearl_satin`) | `crescent_moon`, `droop_petals`, `puff`, `open_smile` |
| `CUR-010` | Aurorabloom | Legendary | `variants/curlet/CUR-010-aurorabloom/CUR-010-source.glb` | 60.7 × 73.6 × 57.4 | `11,484` | `591,688` | PASS | `0 err / 0 warn` | `T_Curlet_CUR-010_BaseColor.png` (`iridescent_pearl` + `iridescent_crystal`) | `aurora_crystal_lotus`, `crystal_buds`, `aurora_crystal`, `open_smile` |

*(Editable Blender sources sit beside every GLB as `<ID>-source.blend`. Standalone reusable parts sit under `assets/creature/parts/curlet/{crowns,sides,tails}/`. Appearance recipes sit under `assets/creature/appearance-recipes/curlet/`.)*

---

## 4. Attachment & Animation Readiness (`blender-animation`)

All 10 assembled Curlet GLBs export clean applied transforms (`scale = 1.0`, `rotation = 0`) and identical **5 named attachment sockets** (`Y-up` metres):

- `socket_head_top`: `[0.0, 0.516, -0.012]` (crown pivot for sway/bounce)
- `socket_crown_l`: `[-0.19, 0.39, -0.01]` (left side leaf/petal/crystal bud pivot)
- `socket_crown_r`: `[0.19, 0.39, -0.01]` (right side leaf/petal/crystal bud pivot)
- `socket_face_center`: `[0.0, 0.250, 0.278]` (face gaze/expression anchor)
- `socket_tail_root`: `[0.0, 0.168, -0.258]` (tail spring pivot)

---

## 5. Special Material & Runtime Handoff Notes

Studio Cycles lighting is **not baked** into any texture or GLB. Full preset table lives in `assets/creature/materials/a02-material-library.json`. Key runtime shader handoffs for OMP:

- **`CUR-006` Frostbud (`translucent_frost_crystal`):** Enable `MeshPhysicalMaterial` (`transmission: 0.55`, `ior: 1.33`, `thickness: 0.20`, `roughness: 0.16`, `clearcoat: 0.6`, soft lavender rim).
- **`CUR-008` Amberhorn (`translucent_amber`):** Enable `MeshPhysicalMaterial` (`transmission: 0.45`, `ior: 1.54`, `thickness: 0.18`, `attenuationColor: #E9B759`, `roughness: 0.18`, `clearcoat: 0.5`).
- **`CUR-009` Moonpetal (`pearl_satin`):** Bind to project `pearl` finish with soft grazing rim sheen.
- **`CUR-010` Aurorabloom (`iridescent_pearl` + `iridescent_crystal`):** Enable `iridescence: 0.65–0.85`, `iridescenceIOR: 1.42–1.46`, `clearcoat: 0.45–0.70`, and `transmission: 0.55` on crystal crown/buds/plume tail.
- **Note on spherical UV aspect:** The 8 base-color pattern PNGs use a clean deterministic spherical body UV (`u = atan2(x,-y)/2π + 0.5`). Flank freckles/marks read crisply at both studio and `96–128 px` desktop size; subtle horizontal stretching on equatorial dots (`CUR-002`, `CUR-008`) can optionally be tightened if desired after human approval.

---

## 6. Visual Evidence Paths

- **3D Rendered Collection Board:** `assets/creature/collection-boards/curlet/curlet-collection-board-3d.png`
- **Reference vs 3D Board Comparison:** `assets/creature/collection-boards/curlet/curlet-collection-board-comparison.png`
- **Modular Parts Sheet:** `assets/creature/collection-boards/curlet/curlet-modular-parts-sheet.png`
- **Individual Comparison Sheets:** `assets/creature/variants/curlet/<ID>-<slug>/previews/<ID>-reference-vs-3d.png`
- **Desktop Readability Strips:** `assets/creature/variants/curlet/<ID>-<slug>/previews/<ID>-desktop-size.png`
- **60-Variant Full Inventory:** `assets/creature/collection-boards/a02-reference-manifest.json` & `A02-PRODUCTION-MATRIX.md`
- **QA & Khronos Reports:** `assets/creature/variants/curlet/curlet-a02-qa-report.json` & `curlet-a02-khronos-report.json`

---

## 7. Proposed Runtime Compatibility Mapping (No Runtime Files Modified)

- `content/creatures/curlet.json` `peach` / `morning-peach` ↔ `CUR-001` Original Curlet (direct base match).
- `content/creatures/curlet.json` `aurora` / `aurora-veil` ↔ `CUR-010` Aurorabloom (thematic legendary match; native geometry upgrade).
- `mint`, `butter`, `sakura`, `maple`, `lilac` have palette-only overlaps with `CUR-002/004`, `CUR-005`, `CUR-003`, `CUR-008`, `CUR-009` respectively; `midnight` aligns closer to Noctule `NOC-007/008`.
- **Do not overwrite** `curlet-hero.glb` or existing Style Capsule entries in `content/collection.json`.
