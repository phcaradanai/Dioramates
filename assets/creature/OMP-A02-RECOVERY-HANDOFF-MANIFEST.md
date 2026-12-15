# Dioramates — OMP A01-R / A02-R Full Collection Recovery Handoff Manifest

**Date:** 2026-12-13  
**Status:** **`provisional`** — awaiting human visual approval (zero items approved by agent)  
**Scope:** All **7 recovered body foundations** + all **60 native creature variants** across 7 families (`Curlet 10`, `Pipkin 9`, `Puddlim 9`, `Cinderpuff 8`, `Nimbus 8`, `Noctule 8`, `Grubbin 8`)

---

## Non-Destructive Preservation

- **Frozen A01 baselines** (`8daa085`): **100% untouched** (`assets/creature/curlet-hero.*`, `assets/creature/<family>/<family>-source.*`)
- **Previous A02 baselines** (`c706ba4`, `12b39e4`, `e7f109b`): **100% untouched** (`assets/creature/variants/`, `assets/creature/collection-boards/`)
- **Runtime & protected roots**: **100% untouched** (`.claude/skills/`, `content/`, `src/`, `approved/`, `bible/`, `.omp/`)
- **New versioned recovery paths:**
  - `assets/creature/variants-recovery/<family>/<ID>-<slug>/<ID>-source.{blend,glb}`
  - `assets/creature/collection-boards-recovery/<family>/`
  - `reports/art-production/a01-a02-quality-inventory.json`
  - `reports/art-production/technique-execution-ledger.json`
  - `reports/art-production/skill-capability-audit.md`

---

## Verified Collection Summary

| Family | Count | Foundation Classification | Khronos Errors | Khronos Warnings | Max Height | Ground Contact |
|---|---:|---|---:|---:|---:|---|
| Curlet | 10 | `KEEP` (clean quad pear revision for A02-R) | 0 | 0 | `87.7 cm` | `z = 0.000 m` |
| Pipkin | 9 | `REFINE` (thick ears + cream belly + bead eyes) | 0 | 0 | `84.1 cm` | `z = 0.000 m` |
| Puddlim | 9 | `REFINE` (horizontal capsule + teardrop tail) | 0 | 0 | `54.6 cm` | `z = 0.000 m` |
| Cinderpuff | 8 | `REBUILD` (SDF onigiri dome + curved horns) | 0 | 0 | `60.9 cm` | `z = 0.000 m` |
| Nimbus | 8 | `REBUILD` (SDF 5-lobe cloud + 0 coplanar mouth) | 0 | 0 | `69.3 cm` | `z = 0.000 m` |
| Noctule | 8 | `REFINE` (pillow-cube + plump 3-scallop wings) | 0 | 0 | `55.6 cm` | `z = 0.000 m` |
| Grubbin | 8 | `REFINE` (mochi dome + marshmallow star nose) | 0 | 0 | `56.0 cm` | `z = 0.000 m` |
| **TOTAL** | **60** | **7/7 audited & recovered** | **0** | **0** | **≤ 100 cm** | **60/60 grounded** |

---

## Three.js Runtime Material Handoff (`MeshPhysicalMaterial`)

Standard glTF 2.0 does not carry Blender `Subsurface Weight` or `Sheen` directly. OMP runtime should apply these finish upgrades by material name/finish tag (verified in Electron Three.js WebGL2 on Nimbus):

| Finish Preset | Blender Roughness / Metal | Three.js `MeshPhysicalMaterial` Upgrade |
|---|---|---|
| `matte_vinyl` | `0.80 / 0.0` | Keep glTF `MeshStandardMaterial` (optional `sheen: 0.10`) |
| `satin_vinyl` | `0.52 / 0.0` | `clearcoat: 0.18, clearcoatRoughness: 0.14` |
| `velvet_cloud` | `0.84 / 0.0` | `sheen: 0.38, sheenRoughness: 0.85, sheenColor: #e8f4ff` |
| `pearl_opal` | `0.30 / 0.0` | `clearcoat: 0.58, iridescence: 0.35, iridescenceIOR: 1.35` |
| `jade` | `0.26 / 0.0` | `clearcoat: 0.42, transmission: 0.18, thickness: 0.14, ior: 1.60` |
| `amber` | `0.18 / 0.0` | `clearcoat: 0.60, transmission: 0.48, thickness: 0.18, ior: 1.54` |
| `crystal` | `0.14 / 0.0` | `clearcoat: 0.82, transmission: 0.58, thickness: 0.16, ior: 1.56` |
| `iridescent` | `0.24 / 0.0` | `clearcoat: 0.72, iridescence: 0.65, iridescenceIOR: 1.32, transmission: 0.22` |
| `copper_metallic` | `0.28 / 0.82` | Keep glTF `metalness: 0.82`, optional `clearcoat: 0.25` |

---

## Known Visual Discrepancies & Next Steps

- **`NIM-002` Drizzle:** Translucent raindrop ears hug closely to outer flanks; consider `+3 cm` outward offset on future polish.
- **`PUD-001`..`PUD-009`:** Collection catalog render yaw (`-48°`) frames the far eye close to the silhouette edge; `-28°` yaw recommended on future presentation renders.
- **Triangle budget:** High-craft source assets range `12.2k–18.3k` tris (`all-quad` bodies). OMP should generate optimized runtime LOD derivatives separately without modifying source geometry.
- **No external Image-to-3D fallback required** to proceed with human review, though any individual variant the human reviewer flags may optionally use external sculpted meshes.
