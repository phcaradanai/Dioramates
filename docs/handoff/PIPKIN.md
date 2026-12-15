# Pipkin family · Q4 model freeze

All nine models, textures and runtime GLBs are locked. The only current review concerns the PIP-009 Three.js material.

**Review state · 14 December 2026**
Human approval covers PIP-001 through PIP-009 at `4ce90ab`. The nine Q4 models are frozen in `reports/art-production/pipkin-q4-approval-registry.json`. Verify from the repository root with `python tools/assets/pipkin_q4/locks.py`. The original review images and provisional notes are historical. All R2 sources remain available.

### PIP-009 material review

The [material recipe and reproducible Three.js proof](../../reports/art-production/celestip-optics/Celestip-Recipe.md) are pending human approval. Compare [the original and proposed Celestip](../../reports/art-production/celestip-optics/Celestip-Before-After.png) and [the shared desktop camera](../../reports/art-production/celestip-optics/Celestip-Desktop.png). The scoped path in `src/render/variantRig.ts` passes only the seven Celestip Q4 gems and its painted body to `src/render/celestipOptics.ts`. The recovered secondary color layer and measured optical paths distinguish the opal from the unchanged Snowdrop.

## 1. Authoritative References

- **Collection Catalog (Authoritative):** `assets/references/mons/Pipkin/Pastel Pipkin Collection Catalog.png`
- **Base Body Reference:** `assets/references/mons/Adorable Peach Bunny Chibi Toy.png`
- **Golden / Base Foundation `.blend`:** `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend`
- **Golden / Base Foundation `.glb`:** `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.glb`
- **Reusable Standards Kit:** `assets/creature/reusable-standards/dioramates-golden-components.blend`

## 2. Family Anatomy & Workflow Rules

- **Body & Proportions:** Inherit PIP-009 Celestip Q4's plump mochi body (`PIP-009_body`, W=0.653m, D=0.598m, H=0.492m), rounded marshmallow feet (`PIP-009_foot_l/r`), imported Curlet Signature Eyes (`CUR-010-Q2_eye_l/r`), and Pillow Gaussian airbrushed blush. Preserve all nine Q4 models.
- **Sockets to Preserve:** `socket_ear_l, socket_ear_r, socket_face_center, socket_head_top, socket_tail_root`
- **Preserve Closed-Eye Expressions On:** PIP-003 (Peachlop), PIP-006 (Snowdrop), PIP-008 (Dreamlop)

The approved PIP-009 source at `11e859b` was the foundation for the other eight models.

## 3. Variant Roster (`9` Variants)

| ID | Name | Rarity | Current Status | Palette | Source `.blend` | Source `.glb` |
|---|---|---|---|---|---|---|
| `PIP-001` | Pipkin | common | **approved** | `#EEDAC5, #FFF5EA, #F2B5B0, #C9A68E, #86D29A` | `assets/creature/variants/pipkin/PIP-001-pipkin-q4/PIP-001-q4-source.blend` | `assets/creature/variants/pipkin/PIP-001-pipkin-q4/PIP-001-q4-source.glb` |
| `PIP-002` | Coco | common | **approved** | `#BC947C, #F1DCC6, #926C5D, #E9B7B2` | `assets/creature/variants/pipkin/PIP-002-coco-q4/PIP-002-q4-source.blend` | `assets/creature/variants/pipkin/PIP-002-coco-q4/PIP-002-q4-source.glb` |
| `PIP-003` | Peachlop | common | **approved** | `#F4C5B5, #FFF0DE, #DA94A0, #E8AD91` | `assets/creature/variants/pipkin/PIP-003-peachlop-q4/PIP-003-q4-source.blend` | `assets/creature/variants/pipkin/PIP-003-peachlop-q4/PIP-003-q4-source.glb` |
| `PIP-004` | Mossbun | uncommon | **approved** | `#C5D6AD, #8EA77A, #F0E7CE, #B6C68E` | `assets/creature/variants/pipkin/PIP-004-mossbun-q4/PIP-004-q4-source.blend` | `assets/creature/variants/pipkin/PIP-004-mossbun-q4/PIP-004-q4-source.glb` |
| `PIP-005` | Petalop | uncommon | **approved** | `#E8C5D9, #CB96B7, #FFF0E0, #A4C6A2` | `assets/creature/variants/pipkin/PIP-005-petalop-q4/PIP-005-q4-source.blend` | `assets/creature/variants/pipkin/PIP-005-petalop-q4/PIP-005-q4-source.glb` |
| `PIP-006` | Snowdrop | rare | **approved** | `#E8F1F5, #B6D7E6, #C5C5E5, #FFFFFF` | `assets/creature/variants/pipkin/PIP-006-snowdrop-q4/PIP-006-q4-source.blend` | `assets/creature/variants/pipkin/PIP-006-snowdrop-q4/PIP-006-q4-source.glb` |
| `PIP-007` | Honeyhop | rare | **approved** | `#F3D397, #D7AA65, #FFF1C9, #BD9274` | `assets/creature/variants/pipkin/PIP-007-honeyhop-q4/PIP-007-q4-source.blend` | `assets/creature/variants/pipkin/PIP-007-honeyhop-q4/PIP-007-q4-source.glb` |
| `PIP-008` | Dreamlop | epic | **approved** | `#C8BCE7, #A5AEDC, #F0DDEC, #FFF0CD` | `assets/creature/variants/pipkin/PIP-008-dreamlop-q4/PIP-008-q4-source.blend` | `assets/creature/variants/pipkin/PIP-008-dreamlop-q4/PIP-008-q4-source.glb` |
| `PIP-009` | Celestip | legendary | **approved** | `#E4EAF5, #B9DFD5, #DCC6F0, #F5DDA5` | `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.blend` | `assets/creature/variants/pipkin/PIP-009-celestip-q4/PIP-009-q4-source.glb` |

## 4. Required Skills & Verification Commands

- Load & apply: `blender-core`, `stylized-designer-toy-art`, `blender-texture-masks`, `blender-pbr-materials`, `blender-asset-qa`, `threejs-materials` (+ `blender-organic-curves` / `blender-hardsurface-modeling` as needed).
- Run Blender headless:
  ```powershell
  python .agents/skills/blender-core/scripts/run_in_blender.py <script.py>
  ```
- Run Asset QA (`0` errors, `0` z-fighting, `0` floating, `ground_z = 0.0`):
  ```powershell
  python .agents/skills/blender-core/scripts/run_in_blender.py --blend <out.blend> .agents/skills/blender-asset-qa/scripts/qa_check.py -- --profile game
  ```
- Run Khronos `gltf-validator` (`0` errors, `0` warnings) and verify `npm run skills:verify` passes.
- Render reference-matched Cycles 3/4 + front + close-ups + Three.js WebGL2 parity comparison before stopping for human visual review.


## 5. Original Q4 review archive

[Collection](../../reports/art-production/pipkin-q4-candidates/Pipkin-Collection.png) · [Blind review](../../reports/art-production/pipkin-q4-candidates/Pipkin-Blind.png) · [Desktop sizes](../../reports/art-production/pipkin-q4-candidates/Pipkin-Desktop.png)

All nine figures on the collection and blind boards are Three.js renders of the registered GLBs. The blind board shuffles the order and fits each model to its own frame. It is for perceived rarity, not metric comparison. The desktop sheet uses the exact projected heights in pixels, with separate WebGL renders at each size. View it at 100%. Celestip was only loaded for comparison.

| ID | Change from R2 and correction after rendering | Remaining difference from the catalog |
|---|---|---|
| PIP-001 | Recovered the sprout between the ears, added four rooted whiskers, exposed the cotton tail and replaced a jagged vertex mask with UV ear paint. | Taller visible sprout and softer cheeks. Whiskers fade at 64 px. |
| PIP-002 | Brought the hidden ear over the brow. Closed its first gap, rounded the tip and separated the asymmetric cream blaze from the darker eye patch. | The eye patch sits farther towards the temple and the fold is thicker. |
| PIP-003 | Extended the side nubs into hanging ears. Set the heart masks below the happy lids, then filled UV gutters to remove triangles on the back. | The ear tips are broader with less contrast against their underside. Heart notches soften at small sizes. |
| PIP-004 | Widened the thin ears into cupped leaves. Moved the veins in from the tips and shortened the tail fan to keep it in frame. | Brighter lime hue and fewer fine vein details on the tail. |
| PIP-005 | Curled the straight ears, cupped the pink inner surfaces, added sepals, shaped an open mouth and turned the tail rosette towards the camera. | The ear interior has a shallower fold. The belly flower has rounder petals and loses detail at 64 px. |
| PIP-006 | Used actual Celestip crystal ears, sharpened the tips, added the lobed snow tail and corrected the glTF vertex color stream. | WebGL facets reflect less varied light than Cycles. The snowflake is faint at 64 px. |
| PIP-007 | Integrated wavy honey caps into both ear surfaces, spaced the rings to remove three coplanar pairs, and separated three honeycomb cells. | The ear glaze is shallower at the drips. The tail has a smaller highlight. |
| PIP-008 | Replaced narrow hooked tips with two broad crescents, shaped the spiral around the tail and closed the visible gap. | The spiral sits closer to the flank. Small stars and the tip gradient are less prominent. |

The shared silhouette is wider and lower than the catalog bunny. The locked Signature Eyes have brighter catchlights and more violet than the artwork. The fidelity target remains a human judgment. No automated score was assigned.

### Files and inspection

All paths below are relative to the repository root. Section 3 lists editable and exported sources. Each review directory contains `comparison.png` (catalog / R2 / Cycles / Three.js), Cycles `three-quarter.png`, `front.png`, `detail.png`, `reverse.png`, WebGL `runtime.png`, `clay.png`, `wire.png`, `128.png`, `96.png`, `64.png`, and `inheritance.json`, `qa.json`, `khronos.json`, `runtime.json`. The older R2 panels retain their historical camera and lighting.

| ID | Runtime GLB | Paint directory | Individual comparison | Triangles | Height |
|---|---|---|---|---:|---:|
| PIP-001 | `public/assets/creature/variants/pipkin/PIP-001.runtime.glb` | `assets/creature/materials/textures/pipkin/pip001-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-001/comparison.png) | 9,488 | 77.00 cm |
| PIP-002 | `public/assets/creature/variants/pipkin/PIP-002.runtime.glb` | `assets/creature/materials/textures/pipkin/pip002-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-002/comparison.png) | 8,100 | 77.30 cm |
| PIP-003 | `public/assets/creature/variants/pipkin/PIP-003.runtime.glb` | `assets/creature/materials/textures/pipkin/pip003-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-003/comparison.png) | 7,436 | 56.26 cm |
| PIP-004 | `public/assets/creature/variants/pipkin/PIP-004.runtime.glb` | `assets/creature/materials/textures/pipkin/pip004-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-004/comparison.png) | 8,852 | 78.77 cm |
| PIP-005 | `public/assets/creature/variants/pipkin/PIP-005.runtime.glb` | `assets/creature/materials/textures/pipkin/pip005-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-005/comparison.png) | 11,328 | 76.07 cm |
| PIP-006 | `public/assets/creature/variants/pipkin/PIP-006.runtime.glb` | `assets/creature/materials/textures/pipkin/pip006-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-006/comparison.png) | 7,236 | 78.84 cm |
| PIP-007 | `public/assets/creature/variants/pipkin/PIP-007.runtime.glb` | `assets/creature/materials/textures/pipkin/pip007-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-007/comparison.png) | 9,468 | 77.20 cm |
| PIP-008 | `public/assets/creature/variants/pipkin/PIP-008.runtime.glb` | `assets/creature/materials/textures/pipkin/pip008-q4/` | [Review](../../reports/art-production/pipkin-q4-candidates/PIP-008/comparison.png) | 9,132 | 79.09 cm |

Body paint files follow `T_Pipkin_PIP-00N-Q4_BaseColor.png`. The upright ears of 001, 002 and 004 also use `Ear.png`. Textures are packed. Runtime files are byte copies of the source GLBs, following the existing staging contract. The 60-variant stager now reads only these eight source bindings from the Pipkin roster during a full restage. Avoid restaging unrelated families for a Pipkin edit.

### Reuse and verification

- Work from the root with Blender 5.3, host Python with NumPy and Pillow, and installed project dependencies. Run `python tools/assets/pipkin_q4/study.py` for the approximate catalog profiles. The individual anatomy files under `tools/assets/pipkin_q4/` are named by slug. Each file runs inside the shared edit script.
- The loader verifies Celestip's SHA-256, opens the approved file in a fresh headless process and keeps the actual body, feet, socket positions, UVs, body material, ORM and ink. Open eyes retain the frozen local mesh and receive a rigid ray-cast placement and the verified standard iris PNG. Peachlop smiles with upward arches. Snowdrop and Dreamlop have downward sleeping arcs. Petalop has a separate tongue-colored smile.
- The original sculpt and paint scripts are locked. Create a separate revision for any newly authorized modeling work.
- `refine_pip009_celestip_q4.export_uv_lookup_npz`, `gen_pip009_q4_textures.composite_mask_u8` and `render_pip009_q4_gate.setup_gem_studio` are imported directly. Only the non-destructive helpers are called. Do not run the original in-place Celestip edit.
- Preserve Candidate C in the saved Blender source. Blender's exporter writes white to COLOR_0 and the pigment to COLOR_1 through the inherited Hue/Saturation and Mix chain. For Snowdrop, the export copy evaluates that tint, clamps it to the glTF range and connects the Color attribute directly. The existing crystal material name triggers the native optical override. Celestip retains its original export.
- The inspection harness runs Three.js r187, `registerVariantModel` and `NativeVariantRig` in Chrome WebGL2 via SwiftShader. It checks the loaded textures to reject the rig's placeholder fallback. This is a studio parity scene, not a capture of the Electron desktop overlay. Electron exited before rendering in this environment.
- See `reports/art-production/pipkin-q4-candidates/` for `skill-use.json`, `reference-profiles.json`, `validation.json`, `locks.json` and test logs. The full check passed 642 of 643 tests. The tree navigation assertion at `tests/hybridPhysics.test.ts:80` failed with the same distance on 9717031. The four focused suites passed 60 of 60 tests. The isolated checkout used the existing local tile references and pine mesh for those checks.
- Blender game QA has no errors, floating parts or coplanar pairs. Retained warnings are the Golden Base's split seam vertices on body and feet, stacked planar eye UVs, and Snowdrop's inherited projected facet UVs and two n-gons per ear. Color comes from corner data on these facets. Avoid unique texture bakes on stacked UVs. All eight GLBs pass Khronos with zero errors and warnings.
