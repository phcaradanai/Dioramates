# Nimbus A02 Dependency Impact Report

**Date:** 2026-12-13  
**Recovered Foundation Candidate:** `assets/creature/nimbus/recovery/nimbus-recovery-source.{blend,glb}` (`provisional` — awaiting human approval)  
**Frozen A01 Baseline (Untouched):** `assets/creature/nimbus/nimbus-source.{blend,glb}` (commit `8daa085`)  
**Scope:** Impact analysis ONLY. **No A02 variants have been regenerated.**

---

## Dimensional Shift Summary

| Metric | Frozen A01 (`8daa085`) | Recovered SDF Candidate | Delta | Impact |
|---|---:|---:|---:|---|
| Width (X) | `80.00 cm` | `77.96 cm` | `-2.04 cm` (`-2.6%`) | Minor side-part nudge |
| Depth (Y) | `38.00 cm` | `45.56 cm` | `+7.56 cm` (`+19.9%`) | **Tail sockets & rear wraps must shift rearward** |
| Height (Z) | `55.00 cm` | `57.31 cm` | `+2.31 cm` (`+4.2%`) | **Crown sockets must shift upward** |
| Body topology | Decimated triangles | `6,144` all-quads (`12,288` tris) | Clean quads | **Better squash/stretch deformation** |
| Body UV layout | Auto-smart / decimated | Single rear seam, SLIM `773.9 px/m` (`spread 1.0`) | **New UV map** | **All painted body pattern masks must be re-projected** |
| Mouth topology | `6` coplanar cap pairs (Issue #1) | Watertight swept capsule (`0` coplanar) | Fixed | Expression variants should reuse this capsule builder |

---

## Per-Variant Impact Matrix (`NIM-001` – `NIM-008`)

| Variant ID | Name | Rarity | Parts (`crown` / `sides` / `tail`) | Expression | Socket Adjustments Needed | UV / Pattern Mask Impact | Regeneration Status |
|---|---|---|---|---|---|---|---|
| `NIM-001` | Original Nimbus | Common | none / none / none | `open_smile` | None (uses base sockets directly) | New `1024 px` cloud white→ice→sky gradient baked natively | Ready once foundation approved |
| `NIM-002` | Drizzle | Common | none / `rain_ears` / none | `open_smile` | Re-seat `socket_crown_side_l/r` outward onto new mid-shoulder valley (`+2.3 cm` Z) | Re-bake sky-blue body tint + teardrop flank marks onto new SLIM UV | Deferred (awaiting approval) |
| `NIM-003` | Peachsky | Common | `swirl_bun` / none / none | `happy_arc` | Raise `socket_head_top` `+2.3 cm` Z so swirl bun seats inside upper dome | Re-bake peach→pink gradient onto new UV | Deferred |
| `NIM-004` | Breezy | Uncommon | `wind_crest` / none / `swirl_tail` | `open_smile` | Raise `socket_head_top` `+2.3 cm` Z; push `socket_tail_root` `+3.8 cm` rear (+Y) for deeper back pillow | **Re-project side wind-swirl vector mask** onto new flank curvature | Deferred |
| `NIM-005` | Thunderbun | Uncommon | `bolt_horns` / none / none | `cheeky_brows` | Adjust `bolt_horns` to match new upper dome curvature; seat `cheeky_brows` flush via BVH raycast | **Re-project lightning bolt cheek/flank mask** | Deferred |
| `NIM-006` | Haloft | Rare | `cloud_halo` / none / none | `sleepy_u` | Raise `cloud_halo` anchor `+2.3 cm` Z and widen slightly for rounder dome | **Re-project cream arch/swirl pattern mask** | Deferred |
| `NIM-007` | Rainbowisp | Epic | none / none / `rainbow_tail` | `happy_d` | Shift `socket_tail_root` rearwards (`+3.8 cm` +Y) and slightly inward to nest cleanly into flank | **Re-project pastel rainbow flank band** onto deeper curved flank UV | Deferred |
| `NIM-008` | Nebuloom | Legendary | `nebula_swirl` / `crystal_buds` / `wisp_tail` | `sleepy_u` | Raise `nebula_swirl`, re-seat `crystal_buds` on new mid-shoulder valleys, push `wisp_tail` rearwards | **Re-project nebula swirl & star markings** + pearlescent sheen handoff | Deferred |

---

## Downstream Pipeline Effects

1. **UV Layouts & Surface Pattern Masks:** Because the body switched from decimated triangles to a clean `6,144`-quad SLIM unwrap (`773.9 px/m`, `spread 1.0`), every existing flat UV pattern mask from A02 must be re-projected using world-space raycast/rasterization onto the new UV (using the same seam-free technique in `tools/assets/nimbus_recovery_shared.py`).
2. **Attachment Sockets:** All 4 original A01 socket names (`socket_head_top`, `socket_crown_side`, `socket_face_center`, `socket_tail_root`) are preserved, plus symmetric `socket_crown_side_l` and `socket_crown_side_r` helpers for `NIM-002` (`rain_ears`), `NIM-005` (`bolt_horns`), and `NIM-008` (`crystal_buds`).
3. **Materials & Appearance Recipes:** Existing `appearance-recipes/nimbus/*.json` IDs remain valid; recipes referencing old `COLOR_0`-only gradients should add the new `basecolor` + `ORM` texture slots and Three.js `MeshPhysicalMaterial` velvet sheen parameters (`sheen: 0.38`, `sheenRoughness: 0.85`, `sheenColor: #e8f4ff`).
4. **Runtime Rigging & Animation Readiness:** All-quad edge flow around the plump 5-lobe cloud eliminates pinching during idle bob, squash-and-stretch, and bounce animations. Eyes, flush cheeks, and watertight smile remain separate clean meshes for easy expression swapping.
5. **Triangle Budget Note:** The high-craft **source** asset is `16,484` tris (`12,288` body quads + modular face/feet). A future runtime derivative can step `SUBSURF` down or apply `DECIMATE` strictly for the eco/runtime LOD while keeping the `16,484`-tri source immutable.

---

## Gate

Regeneration of `NIM-001`–`NIM-008` and application of this pipeline to `Cinderpuff` / `Pipkin` / `Puddlim` / `Noctule` / `Grubbin` remain **on hold** until a human reviewer approves the recovered Nimbus foundation candidate.
