# Dioramates A02-Q2 — Absolute Visual Fidelity Handoff: `CUR-010` Aurorabloom Q2

> **STATUS: PROVISIONAL CANDIDATE — AWAITING HUMAN VISUAL REVIEW.**
> **NOT APPROVED. NOT INTEGRATED INTO RUNTIME. NO OTHER CREATURES MODIFIED.**
>
> Preserves `CUR-010-aurorabloom/`, `CUR-010-aurorabloom-q1/`, all other 59 A02 variants, and the immutable frozen A01 anchor (`assets/creature/curlet-hero.{blend,glb}`).

---

## 1. Visual Discrepancy Checklist (Reference vs. Actual `CUR-010-Q2` Model)

> Zero invented numerical similarity scores. Every item below reflects direct visual inspection of `cur010-q2-reference-matched.png`, `cur010-q2-detail-inspection.png`, `cur010-q2-turntable.png`, and `cur010-q2-runtime-and-readability.png` against `assets/references/mons/Curlet/Curlet Botanical Collection Catalog.png`.

| Visual Characteristic | Status | Observation |
|---|---|---|
| Body silhouette & mochi proportions | Reproduced | Reshaped duplicated Curlet mesh to plump `~1.22:1` mochi-orb (`width 62.5 cm`, `height 51.2 cm` body) with feet tucked cleanly under cheek line. |
| 3-petal crystal-lotus crown shape & volume | Reproduced | Tight `±38°` bouquet of 3 curved-spine Catmull-Clark Level-2 SubSurf opal petals with `0.92` ridge creases & warm cream calyx core. |
| Large volumetric upward-curving crystal tail | Reproduced | Sculpted curved-spine opal leaf tail sweeping backward & upward (`y=+0.495 m`, `z=+0.335 m`); clearly visible in 3/4, side, rear & 360° turntable views. |
| Chubby forehead crystal brow buds | Reproduced | Wide `~1:1` curved SubSurf opal buds seated deeply in upper forehead dome at `(±0.146, -0.148, 0.402)`. |
| Organic diagonal aurora markings & diamond | Reproduced | Supersampled `4096→2048px` grayscale-mask S-wave aurora ribbons sweeping diagonally upward-forward + crisp 4-point crystal diamond; zero face overlap, zero dark fringes. |
| Mint, pale-blue & lavender color distribution | Reproduced | Seafoam-mint dome → opal ice-mint mid → pastel lavender-lilac belly rising slightly under chin. |
| Soft pearlescent body vs luminous opal crystals | Reproduced | Distinct Non-Color ORM roughness (`0.42` silky body / `0.27` aurora ribbons) vs milky-opal SSS/emission crystals (`transmission 0.26`, `clearcoat 0.88`, `thin-film 360 nm`). |
| Facial proportions, eyes & airbrushed blush | Reproduced | UV-painted plum-violet glossy eye domes (`T_Curlet_CUR-010-Q2_Eye.png` — **zero floating catchlights**) + delicate smile + seamless airbrushed blush baked directly into `BaseColor`. |
| **Remaining visual difference #1:** Crown outer facet crispness | Minor remaining difference | Reference illustration paints slightly sharper geometric kite facets on the two crown side petals; Q2 uses `0.92`-creased Level-2 SubSurf for plump designer-toy softness that reads cleanly in real-time WebGL2. |
| **Remaining visual difference #2:** Aurora ribbon vertical S-bend | Minor remaining difference | In `cur010-q2-detail-flank.png`, the aurora ribbons follow a slightly straighter diagonal sweep than the tighter sinusoidal S-dip painted near the tail in the 2D reference. |
| **Remaining visual difference #3:** Live diorama integration | Pending OMP | Actual Three.js WebGL2 evidence uses a standalone preview rig matching `content/environment.json` morning/noon lighting, not yet inside the live forest diorama with AO/shadows. |

---

## 2. Production Methods & Tools Actually Used

- **Organic mochi-orb body reshape:** `bmesh` parametric volume sculpt on imported `curlet-hero.glb` copy (frozen A01 source untouched on disk).
- **Custom curved-spine subdivision crystals:** `build_curved_opal_petal` sweeps an 8-facet diamond-lotus cross-section along a curved 3D spine, assigns Blender 5.3 **`crease_edge` (`0.86–0.92`)**, and applies **Catmull-Clark Level-2 Subdivision Surface**.
- **UV-mapped painted designer-toy eyes:** `512×512` (supersampled `1024×1024`) plum-violet iris & crisp highlights mapped planar-front onto smooth eye domes.
- **Layered 2K textures + Non-Color ORM:** `4096→2048px` pure grayscale-mask compositing (`Image.composite`) with zero dark fringes and zero baked studio lighting.
- **Skills used:** `blender-core`, `blender-asset-qa`, `blender-animation` (sockets), `blender-pbr-materials`, `blender-sculpting`, `blender-retopology-uv`, `blender-lighting-lookdev`.
- **Tools used:** Blender **5.3.0** Cycles CPU + OpenImageDenoise, Python Pillow, **Khronos `gltf-validator` (`2.0.0-dev.3.10`)**, Electron + Three.js **WebGL2**. Zero image-generation quota consumed.

---

## 3. Technical Metrics (Engineering Info Only — Not Visual Approval)

- **Triangle count:** **`15,984` triangles** *(justified hero exception: +1,984 tris over the `14,000` production target due to Level-2 Catmull-Clark Subdivision Surface on all 6 curved-spine opal crystal components for premium smooth-faceted designer-toy curvature; OMP can bake/decimate LODs or lower SubSurf to Level-1 for eco tier without altering the hero source).*
- **Height:** **`78.0 cm`** (≤ `100 cm`), grounded at `z = 0.000 m`.
- **GLB size:** **`886,996 bytes`**.
- **`qa_check.py` (`profile="game"`, `uv=True`):** `PASS` (`0` errors, 13 accepted warnings).
- **Khronos `gltf-validator` (`2.0.0-dev.3.10`):** **`4/4` GLBs — `0` errors, `0` warnings**.
- **Sockets (5, OMP-compatible):** `socket_head_top`, `socket_crown_l`, `socket_crown_r`, `socket_face_center`, `socket_tail_root`.

---

## 4. External Image-to-3D Assessment

No component currently requires external Image-to-3D geometry generation — the custom curved-spine SubSurf opal crystal builder + mochi-orb body + UV-painted eyes faithfully reproduce all defining reference components directly in editable Blender 5.3.0 source geometry.

---

## 5. Blind Rarity Test Answer Key (`cur010-q2-rarity-blind.png`)

- **A** = `CUR-006` Frostbud (Rare)
- **B** = `CUR-001` Original Curlet (Common)
- **C** = `CUR-010-Q2` Aurorabloom Q2 (Legendary)
- **D** = `CUR-009` Moonpetal (Epic)

---

## 6. Three.js Runtime Material Spec (`MeshPhysicalMaterial`)

- **Body (`Mat_CUR-010-Q2_Body`):** `map` (`SRGBColorSpace`), `roughnessMap` (`NoColorSpace` ORM), `roughness: 1.0`, `metalness: 0.0`, `clearcoat: 0.18`, `clearcoatRoughness: 0.28`, `sheen: 0.30`, `sheenColor: #f4f9ff`, `iridescence: 0.48`, `iridescenceIOR: 1.42`.
- **Opal Crystals (`Mat_CUR-010-Q2_Crystal`):** `vertexColors: true`, `roughness: 0.15`, `metalness: 0.0`, `ior: 1.48`, `transmission: 0.24`, `thickness: 0.16`, `clearcoat: 0.88`, `clearcoatRoughness: 0.06`, `iridescence: 0.65`, `iridescenceIOR: 1.45`, `envMapIntensity: 1.15`.
