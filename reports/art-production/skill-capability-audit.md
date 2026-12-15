# Dioramates — Phase 0 Skill Capability Audit

**Date:** 2026-12-13  
**Project Root:** `C:\Users\phcar\Projects\performance-idle\Dioramates`  
**Workspace Skill Root (Antigravity):** `.agents/skills/<skill-id>/SKILL.md`  
**Protected OMP Skill Root:** `.claude/skills/` (immutable; verified via `npm run skills:verify`)

---

## Executive Summary

Antigravity workspace discovery reads `.agents/skills/<skill-id>/SKILL.md`. Previously, only `environment-composition` was installed there; the 64 OMP-registered third-party skills lived exclusively under `.claude/skills/`.

During Phase 0 we:
1. **Mirrored 12 verified project skills** from `.claude/skills/` into `.agents/skills/` (preserving `SKILL.md`, `references/`, `scripts/`, and `LICENSE`, leaving `.claude/skills/` untouched).
2. **Authored 3 narrowly scoped project-local skills** under `.agents/skills/` to cover the 3 genuine capability gaps (`blender-organic-curves`, `blender-texture-masks`, `stylized-designer-toy-art`), grounded in Blender 5.3 API documentation and Dioramates reference art direction.
3. **Read every installed `SKILL.md` in full** (plus every Python helper script executed: `sculpt_ops.py`, `auto_retopo.py`, `uv_pack.py`, `texel_density.py`, `qa_check.py`).

All **16 mandatory capabilities** are now installed, readable, activated, and backed by verified local execution tools.

---

## 16-Capability Audit Matrix

| # | Mandatory Capability | Actual Skill ID | Source / Upstream | Install Path | Version / Revision | Status | Activation Evidence | Required Tools | Planned Practical Application |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Blender core & Python API | `blender-core` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-core/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full; `run_in_blender.py` verified | Blender 5.3.0 (`-b`), Python `bpy` | Drive all headless Blender builds, renders and exports |
| 2 | Organic mesh modeling | `blender-sculpting` + `stylized-designer-toy-art` | `EL4CTEO/blender-skills` (MIT) + project-local | `.agents/skills/blender-sculpting/`, `.agents/skills/stylized-designer-toy-art/` | v1.4.3 / `6a3a46fe13` & v1.0.0 | Installed & Active | Both `SKILL.md` read in full | Blender 5.3.0, `bmesh`, metaballs, `SUBSURF` | Construct 5-lobe plump Nimbus cloud volumes with lush front-to-back depth |
| 3 | Digital sculpting | `blender-sculpting` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-sculpting/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` + `scripts/sculpt_ops.py` read in full | `sculpt_ops.py` (headless-safe: `voxel_remesh`, `symmetrize`, `LAPLACIANSMOOTH`, `DISPLACE`; Sculpt Mode avoided in `-b`) | Approach A volumetric remesh + volume-preserving smooth/symmetrize |
| 4 | Subdivision surface modeling | `blender-hardsurface-modeling` + `blender-sculpting` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-hardsurface-modeling/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | Blender `SUBSURF` (Catmull-Clark), support loops, `CORRECTIVE_SMOOTH` | Approach B hand-authored multi-lobe quad cage + valley crease loops |
| 5 | Mesh retopology & remeshing | `blender-retopology-uv` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-retopology-uv/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` + `scripts/auto_retopo.py` read in full | `voxel_remesh`, `quadriflow_remesh`, `SHRINKWRAP` | Clean all-quad manifold retopology on Approach A cloud body |
| 6 | Bézier & curve-based modeling | `blender-organic-curves` | Project-local (Blender 5.3 `bpy.types.Curve` / `bmesh`) | `.agents/skills/blender-organic-curves/` | v1.0.0 (local) | Installed & Active | `SKILL.md` authored & grounded | `bmesh` parallel-transport swept rings, hemispherical end-caps | Clean watertight Nimbus smile curve (0 coplanar cap pairs, fixing Issue #1) |
| 7 | UV mapping | `blender-retopology-uv` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-retopology-uv/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` + `uv_pack.py` + `texel_density.py` read in full | `bpy.ops.uv.unwrap` (`MINIMUM_STRETCH`/SLIM), `texel_density.py` | Clean seam-marked UV layout with spread ≤ 1.3 and pixel margin |
| 8 | Texture painting & surface masks | `blender-texture-masks` | Project-local (Pillow / numpy / Blender 5.3 ColorSpace) | `.agents/skills/blender-texture-masks/` | v1.0.0 (local) | Installed & Active | `SKILL.md` authored & grounded | Python Pillow, numpy, `Image.composite` | 2048 px sRGB cloud gradient, UV-painted glossy eyes (no floating catchlights), Non-Color ORM |
| 9 | PBR material authoring | `blender-pbr-materials` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-pbr-materials/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | Blender 5.3 Principled BSDF, sRGB vs Non-Color ORM | Soft matte velvet-cloud dielectric material + glossy painted eye finish |
| 10 | Stylized character art | `stylized-designer-toy-art` | Project-local (Dioramates Master Bible & user refs) | `.agents/skills/stylized-designer-toy-art/` | v1.0.0 (local) | Installed & Active | `SKILL.md` authored & grounded | Reference measurement scripts + clay reviews | Enforce minimalist designer-toy silhouette, flush cheeks, plump depth |
| 11 | Reference image analysis | `gamedev-reference-reconstruction` | `sekaikx/ForgeSkills` (Apache-2.0) | `.agents/skills/gamedev-reference-reconstruction/` | `cefbba0720` | Installed & Active | `SKILL.md` read in full | Python Pillow/numpy silhouette height-width profiling | Measure `Cute Chibi Cloud with Rosy Cheeks.png` proportions & face landmarks |
| 12 | Studio lighting & rendering | `blender-lighting-lookdev` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-lighting-lookdev/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | Cycles, 85 mm lens, 3-point soft studio, `Khronos PBR Neutral` | Matched-camera ref comparisons, neutral clay renders, 360° turntable, close-ups |
| 13 | Blender asset QA | `blender-asset-qa` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-asset-qa/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | `qa_check.py --profile game --uv --ground-z 0` | Verify 0 z-fighting/coplanar pairs, manifoldness, ground contact, UVs |
| 14 | Modular attachment & deformation readiness | `blender-animation` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-animation/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | Named socket empties, clean quad edge flow, metric rig-ready origin | Preserve `socket_head_top`, `socket_crown_side` (+ `_l`/`_r`), `socket_face_center`, `socket_tail_root` |
| 15 | Three.js material fidelity | `threejs-materials` + `threejs-visual-validation` | `CloudAI-X/threejs-skills` (`0e181866f0`) + `scottstts` (`9384ecd307`) | `.agents/skills/threejs-materials/`, `.agents/skills/threejs-visual-validation/` | `0e181866f0`, `9384ecd307` | Installed & Active | Both `SKILL.md` read in full | Electron + `node_modules/three` (r187), `RoomEnvironment`, `NeutralToneMapping`, `MeshPhysicalMaterial` | Live WebGL2 render comparing raw glTF vs velvet-sheen `MeshPhysicalMaterial` vs habitat daylight |
| 16 | glTF export & validation | `blender-export-pipelines` | `EL4CTEO/blender-skills` (MIT) | `.agents/skills/blender-export-pipelines/` | v1.4.3 / `6a3a46fe13` | Installed & Active | `SKILL.md` read in full | Blender glTF 2.0 exporter, Khronos `gltf-validator` (`2.0.0-dev.3.10`) | Export clean `.glb` and validate with 0 errors / 0 warnings |

---

## Verified Local Tooling

- **Blender:** `5.3.0` headless via `python .agents/skills/blender-core/scripts/run_in_blender.py`
- **glTF Validator:** Khronos `gltf-validator` (`2.0.0-dev.3.10`)
- **Python Libraries:** `Pillow`, `numpy`
- **Three.js WebGL2 Preview:** Local Electron + `node_modules/three` (`GLTFLoader`, `RoomEnvironment`, `NeutralToneMapping`) — zero edits to `src/` or `content/`
- **Integrity Check:** `npm run skills:verify` verifies `.claude/skills/` hashes remain untouched

---

## Known Headless Tooling Constraint

- Blender **Sculpt Mode interactive brush operators** (`bpy.ops.sculpt.*`, `mesh_filter`) crash Blender 5.3 in `-b` background mode. Headless sculpting therefore uses `blender-sculpting/scripts/sculpt_ops.py` (`voxel_remesh`, `symmetrize`, `LAPLACIANSMOOTH`, `DISPLACE`) alongside explicit `bmesh` deformation and Catmull-Clark Subdivision Surface modeling.

---

## Full-Collection Recovery Cross-Reference (17 Required Capabilities)

| Directive Capability Phrase | Installed & Active `.agents/skills/` Skill(s) |
|---|---|
| Blender core and Python API | `blender-core` |
| Organic mesh modeling | `blender-sculpting`, `stylized-designer-toy-art` |
| Digital sculpting | `blender-sculpting` |
| Subdivision surface modeling | `blender-hardsurface-modeling`, `blender-sculpting` |
| Curve-based modeling | `blender-organic-curves` |
| Custom mesh profile construction | `blender-organic-curves`, `blender-hardsurface-modeling` |
| Volumetric anatomy modeling | `stylized-designer-toy-art`, `blender-organic-curves` |
| Remeshing and retopology | `blender-retopology-uv` |
| UV mapping and texture painting | `blender-retopology-uv`, `blender-texture-masks` |
| Surface-conforming pattern authoring | `blender-texture-masks` |
| Stylized character art | `stylized-designer-toy-art` |
| PBR material authoring | `blender-pbr-materials` |
| Reference analysis | `gamedev-reference-reconstruction` |
| Studio lighting | `blender-lighting-lookdev` |
| Blender asset QA | `blender-asset-qa` |
| Three.js material fidelity | `threejs-materials`, `threejs-visual-validation` |
| glTF export and validation | `blender-export-pipelines` |
