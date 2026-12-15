# Dioramates — Signature Eye Standard

**Status:** **Binding Art-Direction Requirement** (effective 2026-12-13; implementation across the remaining 59 creatures stays `provisional` pending human visual approval of `CUR-010` Aurorabloom Q3).  
**Scope:** All 7 creature body families (`Curlet`, `Pipkin`, `Puddlim`, `Cinderpuff`, `Nimbus`, `Noctule`, `Grubbin`) — every native variant whose authoritative reference depicts **open eyes**, equally from Common to Legendary.  
**Authoritative Visual Anchor:** Original Curlet eye design and `CUR-010` Aurorabloom Q2/Q3 facial implementation ([T_Curlet_CUR-010-Q2_Eye.png](file:///C:/Users/phcar/Projects/performance-idle/Dioramates/assets/creature/materials/textures/curlet/q2/T_Curlet_CUR-010-Q2_Eye.png), `CUR-010-Q2_eye_l`, `CUR-010-Q2_eye_r`).

---

## 1. Visual & Technical Specification

| Attribute | Binding Standard | Source Anchor |
|---|---|---|
| **Geometry** | Soft rounded vertical-oval surface-conforming dome (`rx:rz ≈ 0.044:0.054` on Curlet). Cleanly embedded into body curvature — **zero detached/floating highlight spheres**. | `CUR-010-Q2_eye_l` / `CUR-010-Q2_eye_r` |
| **Texture** | Planar UV-mapped `512×512` sRGB PNG (authored at `1024×1024` supersampled and downsampled with Lanczos). | `T_Curlet_CUR-010-Q2_Eye.png` |
| **Color & Gradient** | Rich dark plum-violet upper iris (`#4A2C4D`) smoothly transitioning to a soft mauve-lavender lower internal glow (`#7C5482`) for convincing depth and warmth. | `gen_cur010_q2_textures.py` |
| **Catchlights** | Large crisp upper-left white catchlight oval + smaller lower-right pearl catchlight dot painted inside the UV eye texture (zero floating white balls). | `T_Curlet_CUR-010-Q2_Eye.png` |
| **Material (Blender)** | Dielectric glossy enamel: `Roughness 0.08`, `Coat Weight 0.92`, `Metallic 0.0`, `sRGB` BaseColor. | `CUR-010-q2-source.blend` / `CUR-010-q3-source.blend` |
| **Three.js Parity** | `MeshPhysicalMaterial` / glossy `MeshStandardMaterial` preserving `roughness: 0.08`, `clearcoat: 0.92`, `metalness: 0.0`, `sRGB` color space, and crisp catchlight readability under `NeutralToneMapping`. | `render_cur010_q3_threejs.mjs` |
| **Forbidden Substitutes** | Plain black dots, featureless spheres, generic button eyes, or detached protruding highlight beads. | Binding Signature Eye Standard |

---

## 2. Individual Character Identity Rules

The Signature Eye Standard is a **shared visual language**, not an identical stamped face:

1. **Adapt proportions per creature:** Tune eye scale, inter-ocular spacing, tilt, and body-conforming curvature to match each body family's geometry and reference artwork.
2. **Preserve intentional eye colors:** Where an authoritative reference depicts unique colors (notably `NOC-008` Nyxora's heterochromatic pastel eyes), preserve those colors while applying the Signature Eye oval shape, internal gradient depth, and dual catchlights.
3. **Preserve authored brows:** Retain expressive brow meshes/textures (e.g., `CIN-004` Magmellow playful angled brows, `NIM-005` Thunderbun determined angled brows).
4. **Preserve all closed / squinting expressions:** **Never** force open eyes onto variants authored as happy closed arcs (`^ ^`) or sleepy closed U-eyes (`u u`).
5. **Preserve mouths & cheeks:** Do not replace distinctive mouths (`o`, `w`, `D`, fangs) or cheeks while upgrading eyes.

---

## 3. Animation Readiness & Small-Scale Readability Gate

- **Modular meshes:** Keep `eye_l` and `eye_r` as separate named, clean surface-conforming meshes (no merged body geometry) with non-overlapping planar UV maps.
- **Expression compatibility:** Must support future blinking, happy arcs (`^ ^`), sleep transitions (`u u`), curiosity, surprise, eye tracking, and player interaction responses without protruding geometry or clipping artifacts.
- **Readability verification:** Every eye update must be visually verified at full inspection resolution AND exact desktop-game heights of **128 px, 96 px, and 64 px**, comparing `Authoritative Reference | Previous Revision | Updated Candidate` under identical camera, lighting, scale, and color management.

---

## 4. Non-Regression Rule

- Lock all satisfactory body geometry, anatomy, surface patterns, materials, and UVs (verified by SHA-256 or byte comparison where practical).
- Modify **only** eye meshes, UVs, and eye materials on creatures that currently use plain black dots, featureless spheres, or detached catchlight balls.
- **Do not** rebuild whole creatures just to upgrade their eyes, and **do not** trigger bulk regeneration of the remaining 59 creatures prior to human visual approval of `CUR-010` Aurorabloom Q3.

---

## 5. Complete 60-Creature Classification Matrix

Grounded directly in [a02-reference-manifest.json](file:///C:/Users/phcar/Projects/performance-idle/Dioramates/assets/creature/collection-boards/a02-reference-manifest.json):

| Category | Count | Variant IDs | Required Action |
|---|---:|---|---|
| **Open Eyes — Standard Dark-Plum Signature Eye** | **41** | `CUR-001..006, 008..010` (9)<br>`PIP-001, 002, 004, 005, 007, 009` (6)<br>`PUD-001, 002, 004, 005, 006, 008` (6)<br>`CIN-001, 003, 005, 006, 007` (5)<br>`NIM-001, 002, 004, 007` (4)<br>`NOC-001, 002, 005, 006` (4)<br>`GRU-001, 002, 004..008` (7) | Apply Signature Eye dome, `#4A2C4D -> #7C5482` gradient & dual catchlights (`CUR-010` Q3 already compliant via locked Q2 eyes). |
| **Open Eyes — Signature Eye + Authored Brows** | **2** | `CIN-004` (Magmellow), `NIM-005` (Thunderbun) | Apply Signature Eye style while strictly preserving authored angled brows and cheeky/grin mouths. |
| **Open Eyes — Signature Eye + Heterochromatic Palette** | **1** | `NOC-008` (Nyxora) | Apply Signature Eye oval shape, internal depth, and dual catchlights while strictly preserving authored heterochromatic pastel eye colors. |
| **Closed Eyes — Happy Arc (`^ ^`)** | **6** | `PIP-003, PUD-003, CIN-002, NIM-003, NOC-003, GRU-003` | **PRESERVE** authored closed happy arcs. Do not open. |
| **Closed Eyes — Sleepy U (`u u`)** | **10** | `CUR-007, PIP-006, PIP-008, PUD-007, PUD-009, CIN-008, NIM-006, NIM-008, NOC-004, NOC-007` | **PRESERVE** authored sleepy closed U-eyes. Do not open. |
| **Total** | **60** | **44 open / 16 closed** | Equal production care across Common through Legendary. |

---

## 6. Skills & Execution Techniques Applied (`CUR-010` Q3 Anchor)

- `stylized-designer-toy-art`: soft rounded vertical-oval proportions and gentle designer-toy placement.
- `blender-texture-masks`: supersampled planar UV eye texture with dual catchlights and zero fringe.
- `blender-pbr-materials` & `threejs-materials`: dielectric glossy enamel (`Roughness 0.08`, `Coat Weight 0.92`) verified in Cycles and Three.js WebGL2.
- `blender-asset-qa` & `threejs-visual-validation`: geometry hygiene, `0.00` pixel diff lock check on face UV band, and `128 / 96 / 64 px` readability strip.
