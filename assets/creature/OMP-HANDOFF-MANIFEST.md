# Dioramates — OMP Integration Manifest: A01 Seven Frozen Creature Body Forms

> **STATUS: A01 CREATIVE PRODUCTION COMPLETE — SEVEN BODY FORMS FROZEN PENDING FINAL HUMAN VISUAL APPROVAL.**
> **NOT APPROVED. NOT INTEGRATED INTO RUNTIME. A02 VARIANT/COSTUME PRODUCTION ON HOLD UNTIL APPROVED VISUAL COLLECTION BOARDS ARE SUPPLIED.**
>
> All seven body forms (`curlet`, `pipkin`, `puddlim`, `cinderpuff`, `nimbus`, `noctule`, `grubbin`) are frozen as editable source assets. Creative source assets remain isolated under `assets/creature/`. Runtime derivatives, LOD/optimization, rigging, animation, physics, collision, `content/collection.json` binding updates, and performance verification are owned by **OMP**.

---

## 1. Shared Technical Contract (Verified)

- **Scale:** `1 u = 1 m` (standing height strictly `≤ 100 cm`)
- **Orientation:** `Y-up`, front `+Z` in exported `.glb` (`Z-up`, front `-Y` inside `.blend`)
- **Ground Contact:** exact `minY = 0.000 m` on all 6 new GLBs
- **Triangle Budget:** all 6 new GLBs `≤ 11,636` tris (under `14,000` budget)
- **Khronos glTF Validator:** **`0` errors, `0` warnings** on all 6 new GLBs
- **Preserved Existing Anchor:** `assets/creature/curlet-hero.blend` & `.glb` (**unmodified**)
- **Accepted Unchanged in Final Pass:** `pipkin`, `puddlim` (**unmodified**)
- **Freeze Rule:** Do not perform further visual refinement, generate concept images, redesign existing models, or begin runtime integration or A02 production from this manifest.

---

## 2. Collection Summary Table

| Stable ID | Status | Source `.blend` & `.glb` | Generator Script | Measured W × H × D (cm) | Tris | GLB Bytes | `qa_check` | Khronos glTF |
|---|---|---|---|---:|---:|---:|---|---|
| `curlet` | Frozen Existing Anchor | `assets/creature/curlet-hero.{blend,glb}` | `tools/assets/build_curlet_hero.py` | 60.9 × 85.0 × 68.4 | *(existing)* | *(existing)* | Existing | Existing |
| **`pipkin`** | Frozen Candidate | `assets/creature/pipkin/pipkin-source.{blend,glb}` | `tools/assets/build_pipkin_source.py` | **56.0 × 72.9 × 54.7** | `10,088` | `276,624` | PASS (`0` err) | `0` err / `0` warn |
| **`puddlim`** | Frozen Candidate | `assets/creature/puddlim/puddlim-source.{blend,glb}` | `tools/assets/build_puddlim_source.py` | **49.2 × 41.4 × 89.6** | `8,928` | `246,252` | PASS (`0` err) | `0` err / `0` warn |
| **`cinderpuff`** | Frozen Candidate | `assets/creature/cinderpuff/cinderpuff-source.{blend,glb}` | `tools/assets/build_cinderpuff_source.py` | **66.3 × 56.1 × 56.7** | `9,840` | `272,344` | PASS (`0` err) | `0` err / `0` warn |
| **`nimbus`** | Frozen Candidate | `assets/creature/nimbus/nimbus-source.{blend,glb}` | `tools/assets/build_nimbus_source.py` | **80.0 × 55.0 × 38.0** | `9,112` | `281,800` | See Issue #1 below | `0` err / `0` warn |
| **`noctule`** | Frozen Candidate | `assets/creature/noctule/noctule-source.{blend,glb}` | `tools/assets/build_noctule_source.py` | **82.7 × 59.9 × 44.7** | `11,636` | `329,260` | PASS (`0` err) | `0` err / `0` warn |
| **`grubbin`** | Frozen Candidate | `assets/creature/grubbin/grubbin-source.{blend,glb}` | `tools/assets/build_grubbin_source.py` | **64.7 × 43.8 × 57.5** | `7,240` | `196,488` | PASS (`0` err) | `0` err / `0` warn |

---

## 3. Verified Source File Inventory

| Stable ID | Editable Source (`.blend`) | Source Export (`.glb`) | Generator Script | Authoritative Reference Image | Comparison Sheet |
|---|---|---|---|---|---|
| `curlet` | `assets/creature/curlet-hero.blend` | `assets/creature/curlet-hero.glb` | `tools/assets/build_curlet_hero.py` | *(existing runtime hero)* | *(in lineup)* |
| `pipkin` | `assets/creature/pipkin/pipkin-source.blend` | `assets/creature/pipkin/pipkin-source.glb` | `tools/assets/build_pipkin_source.py` | `assets/references/mons/Adorable Peach Bunny Chibi Toy.png` | `assets/creature/pipkin/previews/pipkin-reference-vs-3d.png` |
| `puddlim` | `assets/creature/puddlim/puddlim-source.blend` | `assets/creature/puddlim/puddlim-source.glb` | `tools/assets/build_puddlim_source.py` | `assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png` | `assets/creature/puddlim/previews/puddlim-reference-vs-3d.png` |
| `cinderpuff` | `assets/creature/cinderpuff/cinderpuff-source.blend` | `assets/creature/cinderpuff/cinderpuff-source.glb` | `tools/assets/build_cinderpuff_source.py` | `assets/references/mons/Pastel Apricot Monster with Coral Horns.png` | `assets/creature/cinderpuff/previews/cinderpuff-reference-vs-3d.png` |
| `nimbus` | `assets/creature/nimbus/nimbus-source.blend` | `assets/creature/nimbus/nimbus-source.glb` | `tools/assets/build_nimbus_source.py` | `assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png` | `assets/creature/nimbus/previews/nimbus-reference-vs-3d.png` |
| `noctule` | `assets/creature/noctule/noctule-source.blend` | `assets/creature/noctule/noctule-source.glb` | `tools/assets/build_noctule_source.py` | `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png` | `assets/creature/noctule/previews/noctule-reference-vs-3d.png` |
| `grubbin` | `assets/creature/grubbin/grubbin-source.blend` | `assets/creature/grubbin/grubbin-source.glb` | `tools/assets/build_grubbin_source.py` | `assets/references/mons/Cute Mochi Seal with Starry Nose.png` | `assets/creature/grubbin/previews/grubbin-reference-vs-3d.png` |

- **Seven-Family Metric Lineup:** `assets/creature/lineup/seven-family-3d-lineup.png` (raw render: `assets/creature/lineup/seven-family-3d-lineup-raw.png`)
- **Shared Studio Helpers:** `tools/assets/_creature_studio.py`, `tools/assets/_compose_sheet.py`, `tools/assets/render_seven_family_lineup.py`
- **Reference-Locked Spec:** `assets/concepts/creatures/a01-v3-reference-locked/A01-REFERENCE-LOCKED-SPEC.md`
- **Archived Superseded Concepts:** `assets/concepts/creatures/a01-body-families/` (v1 rejected), `assets/concepts/creatures/a01-v2-geometric-bodies/` (v2 superseded)

---

## 4. Known Technical Limitations & Handoff Issues for OMP

### Issue #1 — `nimbus_mouth` internal coplanar triangle pairs (`qa_check.py`)
- **Asset:** `assets/creature/nimbus/nimbus-source.glb` (`nimbus_mouth` mesh)
- **Finding:** `qa_check.py` (`game` profile) reports **6 overlapping coplanar triangle pairs** inside the spherical end-cap join of `nimbus_mouth`.
- **Visual & Validator Impact:** Zero visible render artifact in front/side/rear/three-quarter studio previews or the seven-family lineup. Khronos glTF Validator passes with **`0` errors, `0` warnings**.
- **Recommended OMP Action:** Weld/merge the curve end-caps or replace `nimbus_mouth` with a single clean rounded capsule strip during rigging/runtime optimization.

### Issue #2 — `cinderpuff_horn_l` / `cinderpuff_horn_r` horn-tip pinch
- **Asset:** `assets/creature/cinderpuff/cinderpuff-source.glb` (`cinderpuff_horn_l`, `cinderpuff_horn_r` meshes)
- **Finding:** Minor **~4 mm apex pole pinch** at the very tip of both horns from the pole cap vertex.
- **Visual & Validator Impact:** Not noticeable at standard desktop diorama framing; Khronos glTF Validator passes with **`0` errors, `0` warnings**.
- **Recommended OMP Action:** Relax/tuck the apex pole vertex on both horns during rigging cleanup if noticeable at extreme close-up framing.

### General Technical Notes
- **Unbaked Studio Lighting:** Cycles preview lighting (area lights, world HDR, subsurface scattering) is preview-only and **not baked** into any exported `.glb`.
- **Vertex Color Gradient (`nimbus_body`):** Uses `COLOR_0` vertex gradient (`#F8FAFF` top → `#BBDDF8` lower) for the pastel cloud shading; preserve vertex color attribute during runtime derivative export/material binding.
- **Pre-generated UV Maps:** All 6 new GLBs include `TEXCOORD_0` UV maps ready for future skin decals/patterns (flagged only as Khronos informational `UNUSED_OBJECT` because base source materials use flat colors / vertex colors).

---

## 5. Per-Family Verified Meshes, Materials & Exported Sockets (`Y-up` metres)

### `curlet` (`curlet-hero.glb` — preserved unmodified anchor)
- **Dimensions:** `60.9 × 85.0 × 68.4 cm`
- **Sockets (`content/collection.json`):** `head-top`, `crown-side`, `tail-root`
- **Note:** Existing runtime anchor; do not overwrite or regenerate.

### `pipkin` (`pipkin-source.glb`)
- **Meshes (10):** `pipkin_body`, `pipkin_cheek_l`, `pipkin_cheek_r`, `pipkin_ear_l`, `pipkin_ear_r`, `pipkin_eye_l`, `pipkin_eye_r`, `pipkin_foot_l`, `pipkin_foot_r`, `pipkin_mouth`
- **Materials (3):** `Mat_Pipkin_Body` (`#FFC7A3`, rough `0.64`), `Mat_Pipkin_Pink` (`#FFA096`, rough `0.68`), `Mat_Pipkin_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (5):**
  - `socket_head_top`: `[0, 0.568, 0]`
  - `socket_ear_l`: `[-0.118, 0.506, -0.008]`
  - `socket_ear_r`: `[0.118, 0.506, -0.008]`
  - `socket_face_center`: `[0, 0.324, 0.27]`
  - `socket_tail_root`: `[0, 0.19, -0.27]`

### `puddlim` (`puddlim-source.glb`)
- **Meshes (11):** `puddlim_body`, `puddlim_cheek_l`, `puddlim_cheek_r`, `puddlim_eye_l`, `puddlim_eye_r`, `puddlim_foot_bl`, `puddlim_foot_br`, `puddlim_foot_fl`, `puddlim_foot_fr`, `puddlim_mouth`, `puddlim_tail`
- **Materials (3):** `Mat_Puddlim_Body` (`#AEE5DF`, rough `0.62`), `Mat_Puddlim_Pink` (`#FFA8B0`, rough `0.68`), `Mat_Puddlim_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (4):**
  - `socket_head_top`: `[0, 0.414, 0.19]`
  - `socket_back_center`: `[0, 0.414, 0.04]`
  - `socket_face_center`: `[0, 0.214, 0.405]`
  - `socket_tail_root`: `[0, 0.235, -0.285]`

### `cinderpuff` (`cinderpuff-source.glb`)
- **Meshes (12):** `cinderpuff_body`, `cinderpuff_cheek_l`, `cinderpuff_cheek_r`, `cinderpuff_eye_l`, `cinderpuff_eye_r`, `cinderpuff_foot_bl`, `cinderpuff_foot_br`, `cinderpuff_foot_fl`, `cinderpuff_foot_fr`, `cinderpuff_horn_l`, `cinderpuff_horn_r`, `cinderpuff_mouth`
- **Materials (4):** `Mat_Cinderpuff_Body` (`#FFD5AE`, rough `0.64`), `Mat_Cinderpuff_Horn` (`#F47A66`, rough `0.58`), `Mat_Cinderpuff_Cheek` (`#FFA284`, rough `0.68`), `Mat_Cinderpuff_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (5):**
  - `socket_head_top`: `[0, 0.531, 0]`
  - `socket_horn_l`: `[-0.145, 0.455, 0]`
  - `socket_horn_r`: `[0.145, 0.455, 0]`
  - `socket_face_center`: `[0, 0.33, 0.23]`
  - `socket_tail_root`: `[0, 0.18, -0.24]`

### `nimbus` (`nimbus-source.glb`)
- **Meshes (8):** `nimbus_body`, `nimbus_cheek_l`, `nimbus_cheek_r`, `nimbus_eye_l`, `nimbus_eye_r`, `nimbus_foot_l`, `nimbus_foot_r`, `nimbus_mouth`
- **Materials (4):** `Mat_Nimbus_Cloud` *(vertex color `COLOR_0`: `#F8FAFF` → `#BBDDF8`, rough `0.68`)*, `Mat_Nimbus_Feet` (`#A6CEF2`, rough `0.66`), `Mat_Nimbus_Pink` (`#FFA7A6`, rough `0.68`), `Mat_Nimbus_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (4):**
  - `socket_head_top`: `[0, 0.5503, 0]`
  - `socket_crown_side`: `[0.15, 0.4503, 0]`
  - `socket_face_center`: `[0, 0.285, 0.208]`
  - `socket_tail_root`: `[0, 0.2, -0.1725]`

### `noctule` (`noctule-source.glb`)
- **Meshes (14):** `noctule_body`, `noctule_cheek_l`, `noctule_cheek_r`, `noctule_ear_l`, `noctule_ear_r`, `noctule_eye_l`, `noctule_eye_r`, `noctule_foot_bl`, `noctule_foot_br`, `noctule_foot_fl`, `noctule_foot_fr`, `noctule_mouth`, `noctule_wing_l`, `noctule_wing_r`
- **Materials (5):** `Mat_Noctule_Body` (`#DEC5FA`, rough `0.64`), `Mat_Noctule_Inner` (`#FFC4BE`, rough `0.68`), `Mat_Noctule_Wing` (`#ACE8E0`, rough `0.62`), `Mat_Noctule_Cheek` (`#FFA6A0`, rough `0.68`), `Mat_Noctule_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (7):**
  - `socket_head_top`: `[0, 0.502, 0]`
  - `socket_ear_l`: `[-0.138, 0.455, 0.055]`
  - `socket_ear_r`: `[0.138, 0.455, 0.055]`
  - `socket_wing_l`: `[-0.2208, 0.295, -0.02]`
  - `socket_wing_r`: `[0.2208, 0.295, -0.02]`
  - `socket_face_center`: `[0, 0.29, 0.215]`
  - `socket_tail_root`: `[0, 0.18, -0.215]`

### `grubbin` (`grubbin-source.glb`)
- **Meshes (8):** `grubbin_body`, `grubbin_cheek_l`, `grubbin_cheek_r`, `grubbin_eye_l`, `grubbin_eye_r`, `grubbin_foot_l`, `grubbin_foot_r`, `grubbin_nose`
- **Materials (4):** `Mat_Grubbin_Body` (`#FFE0BC`, rough `0.65`), `Mat_Grubbin_Star` (`#FFA298`, rough `0.62`), `Mat_Grubbin_Cheek` (`#FFA69A`, rough `0.68`), `Mat_Grubbin_Ink` (`#3D2520`, rough `0.36`)
- **Sockets (4):**
  - `socket_head_top`: `[0, 0.438, 0]`
  - `socket_snout`: `[0, 0.258, 0.255]`
  - `socket_face_center`: `[0, 0.258, 0.255]`
  - `socket_tail_root`: `[0, 0.13, -0.265]`

---

## 6. Visual Evidence & OMP Integration Checklist

- **Lineup:** `assets/creature/lineup/seven-family-3d-lineup.png`
- **Comparison Sheets:** `assets/creature/<id>/previews/<id>-reference-vs-3d.png`
- **Note on Runtime Materials:** Studio lighting (area lights / world HDR / Cycles SSS) is preview-only and **not baked** into exported GLBs. Bind base colors to OKLCH-audited keys in `content/palette.json` and project world shader finishes (`vinyl`, `velvet`, `pearl`, `starlit`).
- **Next Steps for OMP (only after human approval):**
  1. Derive runtime-optimized GLBs (never overwrite `*-source.glb`).
  2. Clean the 6 internal cap tris on `nimbus_mouth` (and optional apex tuck on `cinderpuff_horn_*`).
  3. Set up squash-and-stretch + secondary spring motion (ears, paddle tail, wings, cheeks).
  4. Configure physical collision capsules & nav clearances from measured bounds (note `puddlim` depth `89.6 cm` and `noctule` wingspan `82.7 cm`).
  5. Update `content/collection.json` descriptions/anatomy lists to match approved reference-locked forms and register runtime bindings.
