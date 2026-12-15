# Dioramates — Reusable Assets & Production Revision Inventory

**Date:** 2026-12-13  
**Directive:** Art Production Stop Order — transition to **external Image-to-3D + hybrid modular** pipeline.  
**Status:** All procedural creature geometry generation is **suspended**. All existing models, revisions, skills, tools, and runtime files are **preserved unmodified**. No destructive Git resets were performed.

---

## 1. Preserved Production Revisions (Git History)

| Commit | Scope | Primary Paths | Counts | Status |
|---|---|---|---|---|
| `8daa085` | Frozen A01 7 body foundations | `assets/creature/curlet-hero.{blend,glb}`, `assets/creature/<family>/<family>-source.{blend,glb}` | 7 foundations | Preserved (immutable) |
| `c706ba4` | A02 60-variant fidelity baseline | `assets/creature/variants/<family>/`, `parts/`, `appearance-recipes/`, `materials/`, `collection-boards/` | 60 variants, 164 part files, 69 recipe JSONs | Preserved (provisional) |
| `12b39e4` | `CUR-010` Aurorabloom Q1 hero benchmark | `assets/creature/variants/curlet/CUR-010-aurorabloom-q1/` | 1 hero candidate | Preserved (provisional) |
| `e7f109b` | `CUR-010` Aurorabloom Q2 hero benchmark | `assets/creature/variants/curlet/CUR-010-aurorabloom-q2/` | 1 hero candidate | Preserved (provisional) |
| `51408d6` | Phase 0 skills + 7-family audit + Nimbus SDF benchmark | `.agents/skills/`, `reports/art-production/`, `assets/creature/nimbus/recovery/` | 15 workspace skills, 1 Nimbus benchmark | Preserved (provisional) |
| `a20c77e` | A01-R / A02-R full collection recovery | `assets/creature/variants-recovery/`, `assets/creature/collection-boards-recovery/` | 60 variants | **Visually rejected** — preserved for reference only |

---

## 2. Reusable Assets, Skills & Verified Tools

### Authoritative References & Metadata
- **Authoritative references (unchanged):** `assets/references/mons/` (7 collection boards + 6 individual A01 references)
- **Reference manifest:** `assets/creature/collection-boards/a02-reference-manifest.json`
- **Appearance recipes:** `assets/creature/appearance-recipes/` (`69` JSON files)
- **Material library:** `assets/creature/materials/a02-material-library.json` + `assets/creature/materials/textures/`
- **Modular anatomy library:** `assets/creature/parts/` (`164` files)

### Installed Skills & Verified Headless Tools
- **Antigravity workspace skills (`.agents/skills/`):** `blender-animation`, `blender-asset-qa`, `blender-core`, `blender-export-pipelines`, `blender-hardsurface-modeling`, `blender-lighting-lookdev`, `blender-organic-curves`, `blender-pbr-materials`, `blender-retopology-uv`, `blender-sculpting`, `blender-texture-masks`, `environment-composition`, `gamedev-reference-reconstruction`, `stylized-designer-toy-art`, `threejs-materials`, `threejs-visual-validation`
- **OMP skills (`.claude/skills/`):** 64 verified entries (`npm run skills:verify` PASS)
- **Ready-to-use prep & QA pipeline for incoming external Image-to-3D meshes:**
  - Headless Blender 5.3 runner: `.agents/skills/blender-core/scripts/run_in_blender.py`
  - Quadriflow retopology & cleanup: `.agents/skills/blender-retopology-uv/scripts/auto_retopo.py`
  - UV unwrap / pack / texel density: `.agents/skills/blender-retopology-uv/scripts/uv_pack.py`, `texel_density.py`
  - Mesh/UV QA gate: `.agents/skills/blender-asset-qa/scripts/qa_check.py`
  - glTF 2.0 validation: `gltf-validator` (`tools/assets/validate_recovery_batch.py`)
  - Live Three.js WebGL2 parity previewers: `tools/assets/render_cur010_q2_threejs.mjs`, `tools/assets/render_nimbus_recovery_threejs.mjs`
  - Denoised Cycles studio / clay / board composers: `tools/assets/recovery_core.py`, `tools/assets/compose_recovery_family_boards.py`

---

## 3. Visually Closest Existing Candidate per Creature (60/60)

> [!NOTE]
> These selections reflect direct inspection of all 7 three-tier comparison boards (`Ref | c706ba4 | a20c77e`) plus `e7f109b` / `51408d6`. Every candidate below remains **`provisional`** and will be superseded once the user supplies external Image-to-3D source meshes.

### Curlet (10)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `CUR-001` | Original Curlet | `8daa085` (`curlet-hero.blend`) / `c706ba4` | Frozen runtime anchor |
| `CUR-002` | Beanlet | `c706ba4` | Fuller pear silhouette & leaf proportions |
| `CUR-003` | Berrybud | `c706ba4` | Better body roundness & berry cluster framing |
| `CUR-004` | Cloverkin | `c706ba4` | Closer pear width & cheek leaf placement |
| `CUR-005` | Bloomie | `c706ba4` | Closer body proportions (`a20c77e` has pink flower palette) |
| `CUR-006` | Frostbud | `c706ba4` | Fuller crystal crown & rounder body |
| `CUR-007` | Sporelet | `a20c77e` (cap) / `c706ba4` (body) | `a20c77e` has rounder spotted cap; `c706ba4` has better body proportions |
| `CUR-008` | Amberhorn | `c706ba4` | Fuller lower silhouette & horn thickness |
| `CUR-009` | Moonpetal | `c706ba4` | Fuller body width & drooping petal ears |
| `CUR-010` | Aurorabloom | **`e7f109b` (Q2)** | Clearly closest existing candidate (curved-spine opal lotus + mochi sculpt) |

### Pipkin (9)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `PIP-001`–`PIP-009` | All 9 Pipkin variants | **`c706ba4`** (`8daa085` base for `PIP-001`) | `a20c77e` regressed ear roundness & floppy silhouettes into narrow pointed shapes across the family |

### Puddlim (9)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `PUD-001`–`PUD-009` | All 9 Puddlim variants | **`c706ba4`** (`8daa085` base for `PUD-001`) | `a20c77e` regressed capsule proportions and framed the far eye near the silhouette edge (`-48°` yaw) |

### Cinderpuff (8)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `CIN-001`–`CIN-008` | All 8 Cinderpuff variants | **`c706ba4`** (`8daa085` base for `CIN-001`) | `a20c77e` stretched body height upward and thinned horns/crests |

### Nimbus (8)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `NIM-001` | Original Nimbus | **`51408d6`** (`nimbus-recovery-source.glb`) | Clean 45.6 cm depth, 0-coplanar mouth, soft gradient (`8daa085`/`c706ba4` preserved) |
| `NIM-002` | Drizzle | `c706ba4` | More visible raindrop ears than `a20c77e` |
| `NIM-003` | Peachsky | `c706ba4` | Rounder peach silhouette & integrated swirl bun |
| `NIM-004` | Breezy | `c706ba4` | Fuller wind crest & curled tail silhouette |
| `NIM-005` | Thunderbun | `c706ba4` | Closer storm-cloud width & proportions |
| `NIM-006` | Haloft | `c706ba4` | Wider cloud body & halo proportion |
| `NIM-007` | Rainbowisp | **`a20c77e`** | Soft pastel rainbow gradient & 3-band curved tail (vs. muddy stripes in `c706ba4`) |
| `NIM-008` | Nebuloom | `c706ba4` | Wider silhouette & visible crystals/crown (`a20c77e` has softer pastel palette) |

### Noctule (8)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `NOC-001`–`NOC-008` | All 8 Noctule variants | **`c706ba4`** (`8daa085` base for `NOC-001`) | `a20c77e` shrank corner ears and wings relative to the cube body |

### Grubbin (8)
| ID | Name | Closest Existing Revision | Visual Note |
|---|---|---|---|
| `GRU-001`–`GRU-008` | All 8 Grubbin variants | **`c706ba4`** (`8daa085` base for `GRU-001`) | `a20c77e` narrowed dome/crests/ears and hid the `GRU-004` ammonite spiral pattern |

**Totals (by primary visually closest revision):** `c706ba4`: **55** · `8daa085`: **1** (`CUR-001` anchor) · `e7f109b` (Q2): **1** (`CUR-010`) · `51408d6`: **1** (`NIM-001`) · `a20c77e`: **2** (`CUR-007` cap, `NIM-007`).

---

## 4. External Image-to-3D Intake Protocol (Ready When Meshes Arrive)

1. **Non-destructive import** of user-supplied `.glb` / `.fbx` / `.obj` into a dedicated `external-source/` slot (never overwrite supplied originals).
2. **Metric normalization:** `1 u = 1 m`, standing height `<= 100 cm`, grounded at `z = 0.000 m`, consistent orientation.
3. **Retopology & cleanup:** Quadriflow / planar cleanup (`auto_retopo.py`), manifold/normal check, zero duplicate/degenerate geometry.
4. **Modular anatomy separation** where required for skins/expressions/attachments.
5. **UV & texture prep:** SLIM unwrap (`uv_pack.py`), texel density verification (`texel_density.py`), sRGB vs. Non-Color ORM packing.
6. **Material reconstruction:** Principled BSDF + documented Three.js `MeshPhysicalMaterial` parity.
7. **Socket placement:** Named OMP sockets (`socket_head_top`, `socket_crown_side`, `socket_face_center`, `socket_tail_root`).
8. **Validation & matched-camera comparison:** `qa_check.py`, Khronos `gltf-validator`, denoised Cycles + Three.js WebGL2 proof alongside the unchanged authoritative reference.
