# Dioramates — Unified OMP Integration Manifest: A02 Native Monster Collection (60 Variants)

> **STATUS: A02 CREATIVE SOURCE PRODUCTION COMPLETE — ALL 60 NATIVE VARIANTS READY FOR FINAL HUMAN VISUAL REVIEW.**
> **NOT APPROVED. NOT INTEGRATED INTO RUNTIME. NO COSTUMES OR HABITATS STARTED.**
>
> Category: **Creature Egg (native inherent appearances only — separate from Style Capsule costumes and Habitat Capsules).**
> All 7 frozen A01 body-family source models (`curlet-hero.{blend,glb}` + 6 `*-source.{blend,glb}`) remain **unmodified**.

---

## 1. Per-Batch Git Commit Log & Summary

| Batch | Family | Variants | Standalone Parts | `qa_check` (`game`, `uv=True`) | Khronos `gltf-validator` | Height Range (cm) | Tri Range | Commit SHA |
|---|---|---:|---:|---|---|---|---|---|
| 01 | **Curlet** | 10 | 17 | **10/10 PASS** | **27/27** (`0` err / `0` warn) | 65.0–77.8 | 10,628–13,640 | `989ac1f` / `a04374f` |
| 02 | **Pipkin** | 9 | 14 | **9/9 PASS** | **23/23** (`0` err / `0` warn) | 56.8–81.4 | 5,908–8,484 | `438f713` |
| 03 | **Puddlim** | 9 | 11 | **9/9 PASS** | **20/20** (`0` err / `0` warn) | 41.4–59.7 | 8,004–11,340 | `e4a4194` |
| 04 | **Cinderpuff** | 8 | 10 | **8/8 PASS** | **18/18** (`0` err / `0` warn) | 56.0–74.3 | 8,060–9,384 | `66b2f6f` |
| 05 | **Nimbus** | 8 | 9 | **8/8 PASS** | **17/17** (`0` err / `0` warn) | 55.0–68.7 | 8,932–9,844 | `078fc9b` |
| 06 | **Noctule** | 8 | 10 | **8/8 PASS** | **18/18** (`0` err / `0` warn) | 56.7–64.6 | 6,852–8,544 | `e97da48` |
| 07 | **Grubbin** | 8 | 5 | **8/8 PASS** | **13/13** (`0` err / `0` warn) | 43.8–59.7 | 6,384–7,752 | `b1b0288` |
| **ALL** | **7 families** | **60** | **76** | **60/60 PASS** | **136/136 (`0` err / `0` warn)** | **41.4–81.4** | **5,908–13,640** | *(above + fidelity pass)* |

---

## 2. Verified `CUR-001` Scale Comparison vs Runtime Curlet

- Both `CUR-001` Original Curlet and the existing runtime Curlet reuse the exact same immutable `assets/creature/curlet-hero.glb` at `scale = 0.72` (**identical `60.7 cm` body width**).
- `CUR-001` assembled height: **`77.8 cm`** vs existing runtime Curlet: **`85.0 cm`**.
- The `7.2 cm` delta is intentional: `CUR-001` uses the more compact board-matched fiddlehead curl crown from `Curlet Botanical Collection Catalog.png`. Zero body rescale was applied.

---

## 3. Reconciled Source Board Typography & Swatch Flags

Total: **6 flagged swatches across 4 variants** (**2 genuinely unreadable/garbled glyphs** resolved via measured PNG swatch pill RGB + **4 legible broken-`E` glyphs**):
- `NIM-001` swatches 2–3: `#D6FAF5?` → `#D6EAF5`, `#A6CBL7?` → `#A6CBE7` *(broken `E` glyphs, legible)*
- `NIM-002` swatch 3: `#E1ELF7?` → `#E1EEF7` *(broken `E` glyph, legible)*
- `NIM-004` swatch 2: `#9BCBB?` → **`#B3D7CA`** *(unreadable glyph; estimated from swatch pill RGB)*
- `NIM-004` swatch 3: `#LAF3L9?` → `#EAF3E9` *(broken `E` glyph, legible)*
- `NOC-004` swatch 4: `#D9A9A?` → **`#E8A8AB`** *(unreadable glyph; estimated from swatch pill RGB)*

---

## 4. Skills & Tools Verified and Used

- Skills: `blender-core`, `blender-asset-qa`, `blender-animation` (attachment socket readiness), `blender-pbr-materials`, `blender-export-pipelines`.
- Tools: Blender **5.3.0** Cycles CPU + OpenImageDenoise, Python Pillow, **Khronos `gltf-validator` (`2.0.0-dev.3.10`)**.
- Zero image-generation quota consumed. Zero external tools installed. Zero runtime files modified.

---

## 5. Special Material & Runtime Shader Handoff Notes

Cycles studio lighting (`3.5:1` key/fill + rim, `Khronos PBR Neutral`) is **not baked** into any texture or GLB. Material preset definitions live in `assets/creature/materials/a02-material-library.json`.
- **`translucent_frost_crystal`** (`CUR-006`, `PIP-006`, `PUD-007`, `CIN-006`, `NIM-002`, `GRU-005`): enable `MeshPhysicalMaterial` (`transmission: 0.58`, `ior: 1.33`, `roughness: 0.14`, `clearcoat: 0.70`).
- **`translucent_amber`** (`CUR-008`, `PIP-007`, `CIN-008` horns, `GRU-008`): enable `MeshPhysicalMaterial` (`transmission: 0.52`, `ior: 1.54`, `attenuationColor: #E9B759/#F1CD87`, `roughness: 0.14`, `clearcoat: 0.68`).
- **`iridescent_pearl` / `iridescent_crystal`** (`CUR-010`, `PIP-009`, `PUD-009`, `CIN-008`, `NIM-008`, `NOC-008`): enable `iridescence: 0.70–0.90`, `iridescenceIOR: 1.44–1.48`, `clearcoat: 0.60–0.82`, plus `transmission: 0.58` on crystal parts.
- **`metallic_copper`** (`CIN-007` Obsidian horns & flame tail tip): standard glTF metallic-roughness (`metallic: 0.75`, `roughness: 0.22`).
- **Flat-lit UV textures:** 52 clean `1024×1024` sRGB base-color PNGs under `assets/creature/materials/textures/<family>/` (aspect-compensated spherical UV with flat-cap degenerate-face protection).

---

## 6. Complete 60-Creature Source Inventory

| ID | Name | Family | Rarity | Source `.glb` | Dims W×H×D (cm) | Tris | Bytes | `qa_check` | Khronos |
|---|---|---|---|---|---:|---:|---:|---|---|
| `CUR-001` | Original Curlet | curlet | Common | `assets/creature/variants/curlet/CUR-001-original-curlet/CUR-001-source.glb` | 60.7×77.8×65.2 | 12,832 | 336,988 | PASS | `0` err / `0` warn |
| `CUR-002` | Beanlet | curlet | Common | `assets/creature/variants/curlet/CUR-002-beanlet/CUR-002-source.glb` | 60.7×71.4×65.1 | 12,392 | 326,656 | PASS | `0` err / `0` warn |
| `CUR-003` | Berrybud | curlet | Common | `assets/creature/variants/curlet/CUR-003-berrybud/CUR-003-source.glb` | 60.7×65.0×65.2 | 13,640 | 362,976 | PASS | `0` err / `0` warn |
| `CUR-004` | Cloverkin | curlet | Uncommon | `assets/creature/variants/curlet/CUR-004-cloverkin/CUR-004-source.glb` | 65.4×77.3×65.2 | 13,188 | 358,156 | PASS | `0` err / `0` warn |
| `CUR-005` | Bloomie | curlet | Uncommon | `assets/creature/variants/curlet/CUR-005-bloomie/CUR-005-source.glb` | 75.1×72.6×65.2 | 13,340 | 356,840 | PASS | `0` err / `0` warn |
| `CUR-006` | Frostbud | curlet | Rare | `assets/creature/variants/curlet/CUR-006-frostbud/CUR-006-source.glb` | 60.7×76.6×65.2 | 11,828 | 355,600 | PASS | `0` err / `0` warn |
| `CUR-007` | Sporelet | curlet | Rare | `assets/creature/variants/curlet/CUR-007-sporelet/CUR-007-source.glb` | 60.7×75.5×74.7 | 10,724 | 300,436 | PASS | `0` err / `0` warn |
| `CUR-008` | Amberhorn | curlet | Epic | `assets/creature/variants/curlet/CUR-008-amberhorn/CUR-008-source.glb` | 60.7×72.5×68.1 | 11,512 | 328,584 | PASS | `0` err / `0` warn |
| `CUR-009` | Moonpetal | curlet | Epic | `assets/creature/variants/curlet/CUR-009-moonpetal/CUR-009-source.glb` | 84.8×71.9×65.2 | 12,636 | 339,420 | PASS | `0` err / `0` warn |
| `CUR-010` | Aurorabloom | curlet | Legendary | `assets/creature/variants/curlet/CUR-010-aurorabloom/CUR-010-source.glb` | 60.7×77.5×57.4 | 10,628 | 596,560 | PASS | `0` err / `0` warn |
| `PIP-001` | Pipkin | pipkin | Common | `assets/creature/variants/pipkin/PIP-001-pipkin/PIP-001-source.glb` | 56.0×74.1×62.9 | 8,372 | 271,560 | PASS | `0` err / `0` warn |
| `PIP-002` | Coco | pipkin | Common | `assets/creature/variants/pipkin/PIP-002-coco/PIP-002-source.glb` | 56.0×74.1×62.9 | 7,336 | 250,964 | PASS | `0` err / `0` warn |
| `PIP-003` | Peachlop | pipkin | Common | `assets/creature/variants/pipkin/PIP-003-peachlop/PIP-003-source.glb` | 67.8×56.8×62.9 | 5,908 | 172,120 | PASS | `0` err / `0` warn |
| `PIP-004` | Mossbun | pipkin | Uncommon | `assets/creature/variants/pipkin/PIP-004-mossbun/PIP-004-source.glb` | 56.5×75.1×55.9 | 7,652 | 253,960 | PASS | `0` err / `0` warn |
| `PIP-005` | Petalop | pipkin | Uncommon | `assets/creature/variants/pipkin/PIP-005-petalop/PIP-005-source.glb` | 58.1×76.2×63.6 | 8,484 | 269,020 | PASS | `0` err / `0` warn |
| `PIP-006` | Snowdrop | pipkin | Rare | `assets/creature/variants/pipkin/PIP-006-snowdrop/PIP-006-source.glb` | 56.0×79.0×62.9 | 6,196 | 206,300 | PASS | `0` err / `0` warn |
| `PIP-007` | Honeyhop | pipkin | Rare | `assets/creature/variants/pipkin/PIP-007-honeyhop/PIP-007-source.glb` | 56.0×74.9×67.5 | 8,332 | 262,576 | PASS | `0` err / `0` warn |
| `PIP-008` | Dreamlop | pipkin | Epic | `assets/creature/variants/pipkin/PIP-008-dreamlop/PIP-008-source.glb` | 60.1×72.8×68.4 | 7,260 | 220,792 | PASS | `0` err / `0` warn |
| `PIP-009` | Celestip | pipkin | Legendary | `assets/creature/variants/pipkin/PIP-009-celestip/PIP-009-source.glb` | 57.8×81.4×56.9 | 7,304 | 468,536 | PASS | `0` err / `0` warn |
| `PUD-001` | Original Puddlim | puddlim | Common | `assets/creature/variants/puddlim/PUD-001-original-puddlim/PUD-001-source.glb` | 49.2×41.4×87.9 | 8,004 | 229,920 | PASS | `0` err / `0` warn |
| `PUD-002` | Pebble | puddlim | Common | `assets/creature/variants/puddlim/PUD-002-pebble/PUD-002-source.glb` | 49.2×41.8×87.9 | 8,340 | 249,412 | PASS | `0` err / `0` warn |
| `PUD-003` | Lilypad | puddlim | Common | `assets/creature/variants/puddlim/PUD-003-lilypad/PUD-003-source.glb` | 49.2×57.1×74.2 | 8,004 | 242,816 | PASS | `0` err / `0` warn |
| `PUD-004` | Axolumi | puddlim | Uncommon | `assets/creature/variants/puddlim/PUD-004-axolumi/PUD-004-source.glb` | 75.6×41.4×74.7 | 10,160 | 326,212 | PASS | `0` err / `0` warn |
| `PUD-005` | Blue Lagoon | puddlim | Uncommon | `assets/creature/variants/puddlim/PUD-005-blue-lagoon/PUD-005-source.glb` | 49.2×54.1×75.7 | 8,156 | 254,528 | PASS | `0` err / `0` warn |
| `PUD-006` | Coralfin | puddlim | Rare | `assets/creature/variants/puddlim/PUD-006-coralfin/PUD-006-source.glb` | 72.1×59.7×77.2 | 11,340 | 359,560 | PASS | `0` err / `0` warn |
| `PUD-007` | Jellydrop | puddlim | Rare | `assets/creature/variants/puddlim/PUD-007-jellydrop/PUD-007-source.glb` | 71.0×41.7×97.2 | 8,088 | 240,900 | PASS | `0` err / `0` warn |
| `PUD-008` | Tidehorn | puddlim | Epic | `assets/creature/variants/puddlim/PUD-008-tidehorn/PUD-008-source.glb` | 49.2×53.1×93.2 | 9,148 | 286,036 | PASS | `0` err / `0` warn |
| `PUD-009` | Pearlescent | puddlim | Legendary | `assets/creature/variants/puddlim/PUD-009-pearlescent/PUD-009-source.glb` | 73.9×48.2×77.9 | 10,884 | 527,404 | PASS | `0` err / `0` warn |
| `CIN-001` | Original Cinderpuff | cinderpuff | Common | `assets/creature/variants/cinderpuff/CIN-001-original-cinderpuff/CIN-001-source.glb` | 66.3×60.3×56.7 | 8,164 | 240,388 | PASS | `0` err / `0` warn |
| `CIN-002` | Toastie | cinderpuff | Common | `assets/creature/variants/cinderpuff/CIN-002-toastie/CIN-002-source.glb` | 66.3×56.0×66.3 | 8,060 | 244,244 | PASS | `0` err / `0` warn |
| `CIN-003` | Sootkin | cinderpuff | Common | `assets/creature/variants/cinderpuff/CIN-003-sootkin/CIN-003-source.glb` | 66.3×68.3×68.0 | 9,384 | 296,972 | PASS | `0` err / `0` warn |
| `CIN-004` | Magmellow | cinderpuff | Uncommon | `assets/creature/variants/cinderpuff/CIN-004-magmellow/CIN-004-source.glb` | 66.3×59.5×71.4 | 8,680 | 287,188 | PASS | `0` err / `0` warn |
| `CIN-005` | Sunflare | cinderpuff | Uncommon | `assets/creature/variants/cinderpuff/CIN-005-sunflare/CIN-005-source.glb` | 66.3×70.9×71.4 | 8,824 | 272,064 | PASS | `0` err / `0` warn |
| `CIN-006` | Blue Ember | cinderpuff | Rare | `assets/creature/variants/cinderpuff/CIN-006-blue-ember/CIN-006-source.glb` | 66.3×70.9×71.4 | 9,200 | 284,360 | PASS | `0` err / `0` warn |
| `CIN-007` | Obsidian | cinderpuff | Epic | `assets/creature/variants/cinderpuff/CIN-007-obsidian/CIN-007-source.glb` | 66.3×66.5×71.4 | 9,088 | 307,728 | PASS | `0` err / `0` warn |
| `CIN-008` | Solstice | cinderpuff | Legendary | `assets/creature/variants/cinderpuff/CIN-008-solstice/CIN-008-source.glb` | 66.3×74.3×73.1 | 8,876 | 445,416 | PASS | `0` err / `0` warn |
| `NIM-001` | Original Nimbus | nimbus | Common | `assets/creature/variants/nimbus/NIM-001-original-nimbus/NIM-001-source.glb` | 80.0×55.0×38.0 | 9,036 | 286,792 | PASS | `0` err / `0` warn |
| `NIM-002` | Drizzle | nimbus | Common | `assets/creature/variants/nimbus/NIM-002-drizzle/NIM-002-source.glb` | 80.0×55.0×38.0 | 9,372 | 307,492 | PASS | `0` err / `0` warn |
| `NIM-003` | Peachsky | nimbus | Common | `assets/creature/variants/nimbus/NIM-003-peachsky/NIM-003-source.glb` | 80.0×60.5×38.0 | 8,932 | 290,684 | PASS | `0` err / `0` warn |
| `NIM-004` | Breezy | nimbus | Uncommon | `assets/creature/variants/nimbus/NIM-004-breezy/NIM-004-source.glb` | 91.9×64.7×38.0 | 9,844 | 323,032 | PASS | `0` err / `0` warn |
| `NIM-005` | Thunderbun | nimbus | Uncommon | `assets/creature/variants/nimbus/NIM-005-thunderbun/NIM-005-source.glb` | 80.0×63.1×38.0 | 9,580 | 326,916 | PASS | `0` err / `0` warn |
| `NIM-006` | Haloft | nimbus | Rare | `assets/creature/variants/nimbus/NIM-006-haloft/NIM-006-source.glb` | 80.0×68.7×38.3 | 9,100 | 295,912 | PASS | `0` err / `0` warn |
| `NIM-007` | Rainbowisp | nimbus | Epic | `assets/creature/variants/nimbus/NIM-007-rainbowisp/NIM-007-source.glb` | 98.1×55.0×38.0 | 9,600 | 555,848 | PASS | `0` err / `0` warn |
| `NIM-008` | Nebuloom | nimbus | Legendary | `assets/creature/variants/nimbus/NIM-008-nebuloom/NIM-008-source.glb` | 99.6×65.9×38.0 | 9,808 | 519,880 | PASS | `0` err / `0` warn |
| `NOC-001` | Original Noctule | noctule | Common | `assets/creature/variants/noctule/NOC-001-original-noctule/NOC-001-source.glb` | 87.4×56.7×45.6 | 7,664 | 239,564 | PASS | `0` err / `0` warn |
| `NOC-002` | Duskie | noctule | Common | `assets/creature/variants/noctule/NOC-002-duskie/NOC-002-source.glb` | 73.6×56.7×45.6 | 6,852 | 219,100 | PASS | `0` err / `0` warn |
| `NOC-003` | Mochibat | noctule | Common | `assets/creature/variants/noctule/NOC-003-mochibat/NOC-003-source.glb` | 90.6×56.7×52.4 | 7,520 | 242,192 | PASS | `0` err / `0` warn |
| `NOC-004` | Mothkin | noctule | Uncommon | `assets/creature/variants/noctule/NOC-004-mothkin/NOC-004-source.glb` | 89.1×64.4×44.6 | 7,608 | 248,100 | PASS | `0` err / `0` warn |
| `NOC-005` | Vampuff | noctule | Uncommon | `assets/creature/variants/noctule/NOC-005-vampuff/NOC-005-source.glb` | 106.5×59.7×55.8 | 8,544 | 278,376 | PASS | `0` err / `0` warn |
| `NOC-006` | Echowing | noctule | Rare | `assets/creature/variants/noctule/NOC-006-echowing/NOC-006-source.glb` | 84.0×64.6×55.8 | 7,688 | 251,304 | PASS | `0` err / `0` warn |
| `NOC-007` | Eclipse | noctule | Epic | `assets/creature/variants/noctule/NOC-007-eclipse/NOC-007-source.glb` | 108.5×59.7×54.9 | 8,192 | 268,044 | PASS | `0` err / `0` warn |
| `NOC-008` | Nyxora | noctule | Legendary | `assets/creature/variants/noctule/NOC-008-nyxora/NOC-008-source.glb` | 95.1×64.2×56.3 | 7,612 | 262,788 | PASS | `0` err / `0` warn |
| `GRU-001` | Original Grubbin | grubbin | Common | `assets/creature/variants/grubbin/GRU-001-original-grubbin/GRU-001-source.glb` | 64.7×43.8×56.7 | 7,052 | 212,876 | PASS | `0` err / `0` warn |
| `GRU-002` | Mudmunch | grubbin | Common | `assets/creature/variants/grubbin/GRU-002-mudmunch/GRU-002-source.glb` | 64.7×43.8×56.5 | 6,680 | 202,068 | PASS | `0` err / `0` warn |
| `GRU-003` | Truffle | grubbin | Common | `assets/creature/variants/grubbin/GRU-003-truffle/GRU-003-source.glb` | 64.7×45.6×56.7 | 6,384 | 192,180 | PASS | `0` err / `0` warn |
| `GRU-004` | Fossilump | grubbin | Uncommon | `assets/creature/variants/grubbin/GRU-004-fossilump/GRU-004-source.glb` | 64.7×47.0×56.4 | 7,272 | 225,868 | PASS | `0` err / `0` warn |
| `GRU-005` | Geodekin | grubbin | Uncommon | `assets/creature/variants/grubbin/GRU-005-geodekin/GRU-005-source.glb` | 64.7×56.8×56.2 | 7,570 | 297,672 | PASS | `0` err / `0` warn |
| `GRU-006` | Terracotta | grubbin | Rare | `assets/creature/variants/grubbin/GRU-006-terracotta/GRU-006-source.glb` | 64.7×48.8×56.5 | 7,388 | 233,264 | PASS | `0` err / `0` warn |
| `GRU-007` | Jadeling | grubbin | Epic | `assets/creature/variants/grubbin/GRU-007-jadeling/GRU-007-source.glb` | 64.7×50.2×56.5 | 7,628 | 240,320 | PASS | `0` err / `0` warn |
| `GRU-008` | Royal Amber | grubbin | Legendary | `assets/creature/variants/grubbin/GRU-008-royal-amber/GRU-008-source.glb` | 64.7×59.7×57.0 | 7,752 | 293,904 | PASS | `0` err / `0` warn |

---

## 7. Complete Modular Anatomy Parts Inventory (76 Standalone `.blend` / `.glb`)

| Family | Category | Part Name | `.glb` Path | Tris | Bytes |
|---|---|---|---|---:|---:|
| curlet | crowns | `crown_fiddlehead_curl` | `assets/creature/parts/curlet/crowns/crown_fiddlehead_curl.glb` | 1,564 | 48,324 |
| curlet | crowns | `crown_bean_sprout` | `assets/creature/parts/curlet/crowns/crown_bean_sprout.glb` | 1,136 | 33,024 |
| curlet | crowns | `crown_berry_cluster` | `assets/creature/parts/curlet/crowns/crown_berry_cluster.glb` | 2,372 | 67,240 |
| curlet | crowns | `crown_four_leaf_clover` | `assets/creature/parts/curlet/crowns/crown_four_leaf_clover.glb` | 952 | 32,532 |
| curlet | crowns | `crown_five_petal_bloom` | `assets/creature/parts/curlet/crowns/crown_five_petal_bloom.glb` | 1,008 | 36,188 |
| curlet | crowns | `crown_frost_crystals` | `assets/creature/parts/curlet/crowns/crown_frost_crystals.glb` | 936 | 70,100 |
| curlet | crowns | `crown_mushroom_cap` | `assets/creature/parts/curlet/crowns/crown_mushroom_cap.glb` | 2,100 | 57,576 |
| curlet | crowns | `crown_amber_horns_leaf` | `assets/creature/parts/curlet/crowns/crown_amber_horns_leaf.glb` | 2,164 | 64,248 |
| curlet | crowns | `crown_crescent_moon` | `assets/creature/parts/curlet/crowns/crown_crescent_moon.glb` | 864 | 26,832 |
| curlet | crowns | `crown_aurora_crystal_lotus` | `assets/creature/parts/curlet/crowns/crown_aurora_crystal_lotus.glb` | 532 | 54,304 |
| curlet | sides | `side_leaf_pair` | `assets/creature/parts/curlet/sides/side_leaf_pair.glb` | 968 | 27,976 |
| curlet | sides | `side_petal_pair` | `assets/creature/parts/curlet/sides/side_petal_pair.glb` | 968 | 28,048 |
| curlet | sides | `side_droop_petals` | `assets/creature/parts/curlet/sides/side_droop_petals.glb` | 504 | 21,216 |
| curlet | sides | `side_crystal_buds` | `assets/creature/parts/curlet/sides/side_crystal_buds.glb` | 576 | 42,812 |
| curlet | tails | `tail_mini_mushroom` | `assets/creature/parts/curlet/tails/tail_mini_mushroom.glb` | 820 | 29,280 |
| curlet | tails | `tail_amber_curl` | `assets/creature/parts/curlet/tails/tail_amber_curl.glb` | 672 | 21,348 |
| curlet | tails | `tail_aurora_crystal` | `assets/creature/parts/curlet/tails/tail_aurora_crystal.glb` | 228 | 24,296 |
| pipkin | ears | `ears_upright` | `assets/creature/parts/pipkin/ears/ears_upright.glb` | 1,040 | 33,888 |
| pipkin | ears | `ears_asym_fold` | `assets/creature/parts/pipkin/ears/ears_asym_fold.glb` | 772 | 25,944 |
| pipkin | ears | `ears_lop` | `assets/creature/parts/pipkin/ears/ears_lop.glb` | 504 | 16,400 |
| pipkin | ears | `ears_leaf` | `assets/creature/parts/pipkin/ears/ears_leaf.glb` | 576 | 18,312 |
| pipkin | ears | `ears_petal` | `assets/creature/parts/pipkin/ears/ears_petal.glb` | 840 | 26,980 |
| pipkin | ears | `ears_crystal` | `assets/creature/parts/pipkin/ears/ears_crystal.glb` | 264 | 27,300 |
| pipkin | ears | `ears_honey` | `assets/creature/parts/pipkin/ears/ears_honey.glb` | 1,768 | 57,588 |
| pipkin | ears | `ears_swirl` | `assets/creature/parts/pipkin/ears/ears_swirl.glb` | 1,152 | 36,428 |
| pipkin | ears | `ears_aurora_crystal` | `assets/creature/parts/pipkin/ears/ears_aurora_crystal.glb` | 264 | 27,316 |
| pipkin | tails | `tail_clover` | `assets/creature/parts/pipkin/tails/tail_clover.glb` | 864 | 27,020 |
| pipkin | tails | `tail_flower_puff` | `assets/creature/parts/pipkin/tails/tail_flower_puff.glb` | 868 | 30,772 |
| pipkin | tails | `tail_honey_drop` | `assets/creature/parts/pipkin/tails/tail_honey_drop.glb` | 352 | 11,844 |
| pipkin | tails | `tail_swirl` | `assets/creature/parts/pipkin/tails/tail_swirl.glb` | 528 | 17,872 |
| pipkin | tails | `tail_crystal` | `assets/creature/parts/pipkin/tails/tail_crystal.glb` | 396 | 40,064 |
| puddlim | tails | `tail_lilypad` | `assets/creature/parts/puddlim/tails/tail_lilypad.glb` | 288 | 10,048 |
| puddlim | tails | `tail_frill` | `assets/creature/parts/puddlim/tails/tail_frill.glb` | 840 | 28,356 |
| puddlim | tails | `tail_whale` | `assets/creature/parts/puddlim/tails/tail_whale.glb` | 336 | 12,528 |
| puddlim | tails | `tail_fan` | `assets/creature/parts/puddlim/tails/tail_fan.glb` | 1,008 | 33,508 |
| puddlim | tails | `tail_bubble` | `assets/creature/parts/puddlim/tails/tail_bubble.glb` | 732 | 23,776 |
| puddlim | tails | `tail_wave_curl` | `assets/creature/parts/puddlim/tails/tail_wave_curl.glb` | 528 | 17,720 |
| puddlim | tails | `tail_shell` | `assets/creature/parts/puddlim/tails/tail_shell.glb` | 1,344 | 55,476 |
| puddlim | heads | `head_coral_antlers` | `assets/creature/parts/puddlim/heads/head_coral_antlers.glb` | 664 | 23,716 |
| puddlim | heads | `head_nautilus_horns` | `assets/creature/parts/puddlim/heads/head_nautilus_horns.glb` | 800 | 27,620 |
| puddlim | sides | `side_axolotl_gills` | `assets/creature/parts/puddlim/sides/side_axolotl_gills.glb` | 1,680 | 57,288 |
| puddlim | sides | `side_pearl_fins` | `assets/creature/parts/puddlim/sides/side_pearl_fins.glb` | 2,016 | 84,120 |
| cinderpuff | horns | `horns_soft_coral` | `assets/creature/parts/cinderpuff/horns/horns_soft_coral.glb` | 336 | 12,204 |
| cinderpuff | horns | `horns_rock_chunks` | `assets/creature/parts/cinderpuff/horns/horns_rock_chunks.glb` | 284 | 28,924 |
| cinderpuff | horns | `horns_curved_copper` | `assets/creature/parts/cinderpuff/horns/horns_curved_copper.glb` | 560 | 18,568 |
| cinderpuff | horns | `horns_curved_gold` | `assets/creature/parts/cinderpuff/horns/horns_curved_gold.glb` | 560 | 18,660 |
| cinderpuff | crests | `crest_smoke_swirl` | `assets/creature/parts/cinderpuff/crests/crest_smoke_swirl.glb` | 756 | 24,780 |
| cinderpuff | crests | `crest_flame_lobe3` | `assets/creature/parts/cinderpuff/crests/crest_flame_lobe3.glb` | 728 | 25,904 |
| cinderpuff | crests | `crest_rock_mane` | `assets/creature/parts/cinderpuff/crests/crest_rock_mane.glb` | 420 | 42,028 |
| cinderpuff | crests | `crest_aurora_mane` | `assets/creature/parts/cinderpuff/crests/crest_aurora_mane.glb` | 840 | 34,640 |
| cinderpuff | tails | `tail_swirl` | `assets/creature/parts/cinderpuff/tails/tail_swirl.glb` | 528 | 17,700 |
| cinderpuff | tails | `tail_aurora_flame` | `assets/creature/parts/cinderpuff/tails/tail_aurora_flame.glb` | 280 | 13,104 |
| nimbus | crowns | `crown_swirl_bun` | `assets/creature/parts/nimbus/crowns/crown_swirl_bun.glb` | 528 | 19,088 |
| nimbus | crowns | `crown_wind_crest` | `assets/creature/parts/nimbus/crowns/crown_wind_crest.glb` | 280 | 10,204 |
| nimbus | crowns | `crown_bolt_horns` | `assets/creature/parts/nimbus/crowns/crown_bolt_horns.glb` | 256 | 20,496 |
| nimbus | crowns | `crown_cloud_halo` | `assets/creature/parts/nimbus/crowns/crown_cloud_halo.glb` | 696 | 22,824 |
| nimbus | crowns | `crown_nebula_swirl` | `assets/creature/parts/nimbus/crowns/crown_nebula_swirl.glb` | 560 | 24,364 |
| nimbus | sides | `side_rain_ears` | `assets/creature/parts/nimbus/sides/side_rain_ears.glb` | 336 | 12,700 |
| nimbus | sides | `side_crystal_buds` | `assets/creature/parts/nimbus/sides/side_crystal_buds.glb` | 564 | 55,696 |
| nimbus | tails | `tail_rainbow` | `assets/creature/parts/nimbus/tails/tail_rainbow.glb` | 576 | 23,256 |
| nimbus | tails | `tail_wisp` | `assets/creature/parts/nimbus/tails/tail_wisp.glb` | 280 | 13,512 |
| noctule | ears | `ears_cat` | `assets/creature/parts/noctule/ears/ears_cat.glb` | 616 | 22,440 |
| noctule | ears | `ears_antennae` | `assets/creature/parts/noctule/ears/ears_antennae.glb` | 504 | 19,660 |
| noctule | ears | `ears_sonar` | `assets/creature/parts/noctule/ears/ears_sonar.glb` | 616 | 22,320 |
| noctule | ears | `ears_crystal_horns` | `assets/creature/parts/noctule/ears/ears_crystal_horns.glb` | 256 | 10,688 |
| noctule | wings | `wings_scallop` | `assets/creature/parts/noctule/wings/wings_scallop.glb` | 1,328 | 44,784 |
| noctule | wings | `wings_moth` | `assets/creature/parts/noctule/wings/wings_moth.glb` | 1,696 | 54,332 |
| noctule | wings | `wings_bat_web` | `assets/creature/parts/noctule/wings/wings_bat_web.glb` | 1,328 | 44,916 |
| noctule | wings | `wings_fairy` | `assets/creature/parts/noctule/wings/wings_fairy.glb` | 1,080 | 43,108 |
| noctule | tails | `tail_swirl` | `assets/creature/parts/noctule/tails/tail_swirl.glb` | 400 | 14,248 |
| noctule | tails | `tail_crystal_drop` | `assets/creature/parts/noctule/tails/tail_crystal_drop.glb` | 236 | 19,744 |
| grubbin | tops | `top_bear_ears` | `assets/creature/parts/grubbin/tops/top_bear_ears.glb` | 336 | 12,392 |
| grubbin | tops | `top_pottery_ears` | `assets/creature/parts/grubbin/tops/top_pottery_ears.glb` | 336 | 12,144 |
| grubbin | tops | `top_amethyst_ridge` | `assets/creature/parts/grubbin/tops/top_amethyst_ridge.glb` | 710 | 69,424 |
| grubbin | tops | `top_jade_ears` | `assets/creature/parts/grubbin/tops/top_jade_ears.glb` | 576 | 18,584 |
| grubbin | tops | `top_amber_crest` | `assets/creature/parts/grubbin/tops/top_amber_crest.glb` | 700 | 68,480 |

---

## 8. Visual Review Boards & Rarity Comparison

- **Seven-Legendary Before/After Board:** `assets/creature/collection-boards/a02-seven-legendaries-before-after.png`
- **Consolidated Rarity Board:** `assets/creature/collection-boards/a02-rarity-comparison-board.png`
- **Family Boards:** `assets/creature/collection-boards/<family>/<family>-collection-board-3d.png`
- **Reference vs 3D Boards:** `assets/creature/collection-boards/<family>/<family>-collection-board-comparison.png`
- **Modular Parts Sheets:** `assets/creature/collection-boards/<family>/<family>-modular-parts-sheet.png`
- **Individual Comparison & Desktop Strips:** `assets/creature/variants/<family>/<ID>-<slug>/previews/<ID>-{reference-vs-3d,desktop-size}.png`

---

## 9. Known Limitations & Unresolved Minor Visual Notes

- **Artistic approval pending:** All 60 variants remain `provisional`; OMP should NOT integrate into runtime until the user approves the boards.
- **Non-native glTF optical effects:** Cycles thin-film iridescence and subsurface scattering are preview-only and must be bound to Three.js `MeshPhysicalMaterial` / project world shader finishes (`vinyl`, `velvet`, `pearl`, `starlit`) per Section 5.
- **Camera framing occlusion on rear-mounted horizontal tails:** `PUD-009` Pearlescent's 7-rib seashell tail and other Puddlim tails are properly unburied and mounted at `y = 0.330–0.425 m` (clearly visible in side and rear views), but Puddlim's fixed `+40°` 3/4 board camera partially occludes the rear tail behind the plump horizontal body.
- **Single-pass modular silhouettes:** Certain intricate hand-painted reference details (e.g. `GRU-008` vine filigree, `NOC-008` fairy wing veining, `PUD-008` coiled ridges, `NIM-008` subtle cloud dimples) are faithfully approximated with clean sculpted silhouettes and crisp organic UV textures to remain well within the `14,000`-triangle budget.
