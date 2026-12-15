# Dioramates — A01 v3 Reference-Locked Master Specification (All Six New 3D Source Candidates Built)

> **STATUS: COMPLETE SIX-MODEL 3D SOURCE COLLECTION — AWAITING FINAL HUMAN VISUAL APPROVAL.**
> **NOTHING IS APPROVED. NOT INTEGRATED INTO RUNTIME.**
>
> **Authoritative Visual References:** `assets/references/mons/` (6 user-supplied PNGs).
> **Existing Runtime Anchor (Preserved Untouched):** `curlet` (`assets/creature/curlet-hero.blend` & `.glb`).
> **Modular Skin Principle Only:** `assets/references/mon-skins.webp` (no copied characters or designs).
> **Archived / Superseded Proposals:**
> - `assets/concepts/creatures/a01-body-families/` (A01 v1 — rejected: overly anatomical chibi fantasy animals)
> - `assets/concepts/creatures/a01-v2-geometric-bodies/` (A01 v2 — superseded by the actual user-supplied images)

---

## Final Measured Inventory & QA Summary

All six new models satisfy:
- **Metric scale:** `1 u = 1 m`, standing height **`≤ 100 cm`**
- **Orientation:** `Y-up`, front `+Z` in exported glTF (`Z-up`, front `-Y` inside Blender source `.blend`)
- **Ground contact:** exact **`y = 0.000 m`**
- **Polygon budget:** all **`≤ 10,088` triangles** (well under `14,000` budget)
- **`blender-asset-qa` (`game` profile):** **`qa_pass: true`**, `0` errors, `0` z-fighting, `0` floating
- **Khronos glTF Validator:** **`0` errors, `0` warnings** across all 6 GLBs

| Stable ID | Authoritative Reference (`assets/references/mons/`) | Primary Volume | Measured W × H × D (cm) | Triangles | GLB Size | Meshes | Sockets | QA / Khronos | Status |
|---|---|---|---:|---:|---:|---:|---:|---|---|
| `curlet` | *(Existing runtime anchor — untouched)* | Plump pear-dumpling | 60.9 × 85.0 × 68.4 | *(existing)* | *(existing)* | — | 3 | Existing Ref | Preserved |
| **`grubbin`** | `Cute Mochi Seal with Starry Nose.png` | Low earless mochi dome + 5-pt star nose | **63.4 × 43.8 × 55.1** | `6,088` | `165.7 KB` | 8 | 4 | **PASS** (0 err / 0 warn) | Candidate |
| **`puddlim`** | `Kawaii Aqua Blob Whale in Studio Light.png` | Horizontal capsule loaf + paddle tail | **49.2 × 41.4 × 89.6** | `8,928` | `246.3 KB` | 11 | 4 | **PASS** (0 err / 0 warn) | Candidate |
| **`nimbus`** | `Cute Chibi Cloud with Rosy Cheeks.png` | Unified 5-lobe cloud + vertex gradient | **69.7 × 49.6 × 35.9** | `8,424` | `259.5 KB` | 8 | 4 | **PASS** (0 err / 0 warn) | Candidate |
| **`cinderpuff`** | `Pastel Apricot Monster with Coral Horns.png` | Rounded triangular gumdrop + coral horns | **59.6 × 56.4 × 51.6** | `9,512` | `265.1 KB` | 12 | 5 | **PASS** (0 err / 0 warn) | Candidate |
| **`noctule`** | `Cute Lavender Cat Cube with Mint Wings.png` | Beveled lavender cube + ears + 3-lobe wings | **78.3 × 60.0 × 44.7** | `10,052` | `293.0 KB` | 14 | 7 | **PASS** (0 err / 0 warn) | Candidate |
| **`pipkin`** | `Adorable Peach Bunny Chibi Toy.png` | Plump peach sphere + thick bunny ears | **56.0 × 72.9 × 54.7** | `10,088` | `276.6 KB` | 10 | 5 | **PASS** (0 err / 0 warn) | Candidate |

---

## Source Deliverables (Kept Separate from Runtime Derivatives)

- **Seven-Family 3D Lineup:** `assets/creature/lineup/seven-family-3d-lineup.png` (`tools/assets/render_seven_family_lineup.py`)
- **Shared Studio / Face / Foot Module:** `tools/assets/_creature_studio.py`
- **Individual Editable Source Pairs:** `assets/creature/<id>/<id>-source.blend` & `<id>-source.glb` (plus `previews/<id>-reference-vs-3d.png`)
- **Reproducible Generator Scripts:** `tools/assets/build_<id>_source.py`
- **Note on `content/collection.json`:** Antigravity has NOT edited `content/collection.json`. After human visual approval, OMP handles runtime registration, rigging, animation, physics, optimization, and retiring obsolete prose descriptions.
