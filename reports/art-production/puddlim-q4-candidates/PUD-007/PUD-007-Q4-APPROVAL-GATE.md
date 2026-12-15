# PUD-007 Jellydrop — Q4 Revision 02 Human Visual Approval Gate

**Status:** `Q4 — HUMAN APPROVED` (Frozen @ commit `810f1b6`)  
**Branch:** `art/puddlim-q4`  
**Family / Rarity:** Body Form 03 — Puddlim / **Rare** (Native Creature Egg Variant)  
**Golden Base Reference:** `PUD-009 Pearlescent R03` (`Q4 — HUMAN APPROVED`, frozen @ `b238c49`, checksums verified)  
**Archived Baseline:** R01 (`4204ea3`, preserved at [../PUD-007-r01/](../PUD-007-r01/))

> **Freeze Notice:** `PUD-007` Jellydrop R02 holds `Q4 — HUMAN APPROVED`. Its `.blend`, `.glb`, textures, and recipe are frozen in [puddlim-q4-approval-registry.json](../../../puddlim-q4-approval-registry.json).  

---

## Standardized Visual Review & Comparison Boards

All comparison and turnaround shots preserve the Golden Base studio lighting and camera rig (`PocketWorld` 09:30 Morning desktop lighting included):

- **R01 vs R02 Standardized Comparison Board + Close-Ups (Cycles & Three.js + Desktop 09:30):** [PUD-007-R02-Comparison-Board.png](PUD-007-R02-Comparison-Board.png)
- **Full Q4 Turnaround, Walk/Hop Validation & Desktop Scale (128 / 96 / 64 px) Board:** [PUD-007-Q4-Review-Board.png](PUD-007-Q4-Review-Board.png)
- **Complete 9-Variant Collection Boards:** [Cycles Collection Board](../PUDDLIM-Q4-COLLECTION-BOARD-CYCLES.png) · [Three.js Collection Board](../PUDDLIM-Q4-COLLECTION-BOARD-THREEJS.png)

### Key R02 Individual Captures
- **Blender Cycles (`48` samples, Khronos PBR Neutral):** [3/4 Hero](cycles/pud007_q4_34.png) · [Front](cycles/pud007_q4_front.png) · [Side](cycles/pud007_q4_side.png) · [Rear](cycles/pud007_q4_rear.png) · [Rear Bubble Close-Up](cycles/pud007_q4_close_bubble.png) · [Side Droplet Close-Up](cycles/pud007_q4_close_fin.png)
- **Three.js r187 WebGL2:** [Neutral 3/4](threejs/pud007_q4_threejs_34.png) · [Desktop Gameplay 09:30](threejs/pud007_q4_threejs_desktop_lit_34.png) · [Rear Bubble Close-Up](threejs/pud007_q4_threejs_close_bubble.png) · [Side Droplet Close-Up](threejs/pud007_q4_threejs_close_fin.png) · [Walk Mid-Stride](threejs/pud007_q4_anim_walk.png) · [Hop Apex +14 cm](threejs/pud007_q4_anim_hop.png) · [Desktop 128 px](threejs/pud007_q4_desktop_128.png) · [96 px](threejs/pud007_q4_desktop_96.png) · [64 px](threejs/pud007_q4_desktop_64.png)

---

## R01 → R02 Rare-Tier Refinement Summary

| Feedback Area | R01 Limitation | R02 Upgrade & Visual Verification |
|---|---|---|
| **1. Rear Bubble Signature** | Single plain translucent UV-sphere orb (`9,420` total tris) reading as a flat pale ball in Three.js. | Reconstructed as a **Dual-Layer Organic Water-Droplet Jelly Sac** (`PUD-007_tail` `2,160` tris + `PUD-007_tail_core` `1,260` tris) using G2-smooth coaxial polar rings (`_build_polar_teardrop`). A jewel-pastel inner droplet heart (`#828CE0` → `#7CD5FA` → `#E4B6F5` → `#F6E4FF`) floats inside a `~1.6–2.0 cm` translucent watery outer halo (`IOR 1.333`, `Transmission 0.80`), giving true optical depth without shell motifs or oversized glass artifacts. |
| **2. Side Droplet Fin** | Narrow, faint ice-cyan sliver (`build_plump_paddle`) with axis swap compressing visible face width. | Reconstructed as a **Graceful Dual-Layer 3D Water-Droplet Fin** (`PUD-007_fin_l/r` `1,344` tris each + `PUD-007_fin_*_core` `816` tris each) seamlessly rooted behind the rosy cheek (`FRONT_FOOT_Y - 0.034`) and drooping along the flank at `~38°` so the plump, glossy lilac-aqua teardrop dome reads clearly from the 3/4 gameplay camera and `96`/`64 px` desktop scales. |
| **3. Watery-Jelly Materials & Palette** | Pale washed body reduced contrast; Three.js alpha hack looked milky opaque white-grey and cast a hollow ring shadow on the floor. | Deepened periwinkle-lavender body tones (`#BDC1EE` upper → `#9FA5E2` rump/lower, `#D7CEEF` belly) and bumped gloss on the two white teardrop flank marks (`ORM roughness ~0.14`) to match Card 07. Upgraded Cycles `make_jelly_material`/`make_jelly_core_material` and Three.js r187 WebGL2 (`transmission: 0.80`, `thickness: 0.032` thin-lens calibration, `applyJellyWaterOptics`, tight `2048×2048` desktop shadow frustum), eliminating the ring shadow and matching internal depth cleanly across both renderers. |
| **4. Preserved Golden Base Identity** | — | Preserved approved capsule body (`2,592` tris), 4 rounded integrated feet (`4×572` tris), sleepy closed U-eyes & gentle smile (`980` tris, `Mat_CUR-010-Q2_Ink`), pastel rosy cheeks, 6 standard rig sockets, and shared `tailHolder` wagging. |

---

## Technical Validation Summary

| Check | Result | Evidence |
|---|---|---|
| Blender Source & GLB Export | Pass | `PUD-007-q4-source.blend`, `PUD-007-q4-source.glb` |
| Triangle Budget (`<= 14,000`) | **13,600 tris** (Pass) | Body 2,592 · Feet 4×572 · Eyes/Mouth 980 · Fins 2×(1,344+816) · Tail (2,160+1,260) |
| Metric Scale & Grounding (`<= 1.0 m`, `z = 0.0`) | `0.5416 W × 0.8999 L × 0.4465 H m`, `ground_z = 0.0` (Pass) | [threejs/runtime-stats.json](threejs/runtime-stats.json) |
| Blender Asset QA (`--profile game`) | **`ok: true, pass: true` — 0 errors, 0 warnings** (0 `enclosed`, 0 `floating`, 0 `zfighting`) | [qa-report.json](qa-report.json) |
| Khronos `gltf-validator` | **0 errors, 0 warnings** | [khronos-report.json](khronos-report.json) |
| Frozen `PUD-009` R03 Integrity Check | SHA-256 verified untouched (`d6a1bf448433...` / `ddd3771eb009...`) | `validate_all.py` |

---

## Remaining Visual Discrepancies (Explicit Disclosure)

1. **Dual-layer Three.js vs Cycles halo refraction sharpness:** In Cycles path-tracing, double-surface refraction bends background rays gently around the inner droplet core (`close_bubble.png`), creating a subtle milky-grey floor reflection near the bottom-right outer rim. In Three.js WebGL2 (`transmission: 0.80`, thin-lens `thickness: 0.032`), single-pass background sampling makes the outer `~1.8 cm` halo slightly cleaner/crisper around the inner core silhouette over both cream and green backgrounds.
2. **Side droplet fin attachment seam:** On Card 07, the upper root of the side teardrop fin melts softly into the lilac body coat like an airbrushed gradient; in 3D, the outer translucent jelly mesh maintains a clean organic intersection seam (`~2.2 cm` embedded root) so the fin stays rig-separable.
3. **Runtime shader wiring deferred until approval:** The custom Three.js `MeshPhysicalMaterial` + `applyJellyWaterOptics` / `applyJellyCoreOptics` pairing is validated in `tools/assets/puddlim_q4/render_threejs.mjs` and will only be integrated into `src/render/variantRig.ts` after human approval of R02.
