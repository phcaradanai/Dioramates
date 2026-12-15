# PUD-009 Pearlescent — Q4 Revision 03 Human Visual Approval Gate

**Status:** `Q4 — HUMAN APPROVED` (Frozen Authoritative Puddlim Golden Base @ commit `b238c49`)  
**Branch:** `art/puddlim-q4`  
**Family / Rarity:** Body Form 03 — Puddlim / Legendary (Golden Base Pilot)  
**Frozen Asset Checksums (Immutable):**
- `PUD-009-q4-source.blend`: `d6a1bf4484332463637ce74826c25ea96ad8185c9dec5298c80b7de6cb46413f`
- `PUD-009-q4-source.glb`: `ddd3771eb009dcf9373362bbd4eea8b1dbecee4e017c03a369024fbe582e5542`  
**Historical Revisions (Do Not Use):** R01 (`477cfcb`, archived at `../PUD-009-r01/`) · R02 (`4004cf0`, **REJECTED**, archived at `../PUD-009-r02/`)

> **Golden Base Freeze Rule:** Human visual approval granted for `PUD-009 Pearlescent R03`. Its `.blend`, `.glb`, geometry, materials, proportions, and textures are permanently frozen and must never be modified. Full-family production (`PUD-001`–`PUD-008`) derives from the documented Golden Base standards in `docs/handoff/PUDDLIM-GOLDEN-BASE-Q4.md`.

---

## Visual Review Boards (Standardized Camera & Lighting)

All R01, R02, and R03 comparison shots were rendered through the identical camera framing, viewing scale, and lighting rig so geometry and material improvements are strictly apples-to-apples, accompanied by actual `PocketWorld` Morning (09:30) desktop gameplay lighting.

- **Standardized Reference vs R01 / R02 / R03 (Cycles + Three.js Neutral + Three.js Desktop Lighting):** [PUD-009-R03-Reference-vs-Revisions.png](PUD-009-R03-Reference-vs-Revisions.png)
- **Foot Geometry Restoration & Natural Pearl Luster Close-Ups:** [PUD-009-R03-Feet-and-Pearls.png](PUD-009-R03-Feet-and-Pearls.png)
- **Reconstructed 3D Sculpted Seashell Tail (Front / Side / Rear) & Side Fin Progression (R01 → R02 → R03):** [PUD-009-R03-Tail-and-Fin.png](PUD-009-R03-Tail-and-Fin.png)
- **Full Multi-Angle Turnaround (Cycles & Three.js) + Runtime Tail Views:** [PUD-009-R03-Multi-Angle.png](PUD-009-R03-Multi-Angle.png)
- **Walking, Hopping & Landing Animation Validation + 1:1 Desktop Gameplay-Scale Previews (128 / 96 / 64 px):** [PUD-009-R03-Animation-and-Desktop.png](PUD-009-R03-Animation-and-Desktop.png)

---

## Resolution of R02 Rejection Defects

| Defect from R02 Review | R03 Reconstruction & Verification |
|---|---|
| **1. Feet (R02 cylindrical furniture-leg regression)** | Reverted to R01's plump rounded ovoid/egg base (`rx=0.057, ry=0.059, r_bot=0.052`) with minimal ground-touch cushioning (`uz^0.88`, zero straight vertical walls or flat pads). Embedded upper ~45% inside the belly with a smooth `8.8 cm` internal upper dome for walk/hop safety. Vertex colors sample `eval_body_base_srgb` directly at the belly intersection for seamless mint/lavender body integration. |
| **2. Head Pearls (pale matte plastic beads)** | Rebuilt as slightly elongated high-curvature ovoid pearls (`26×18`, 884 tris each) with calibrated mid-pastel nacre chroma (`#E6E0F2 / #B595E8 / #DCA8D6 / #9BD5DE`) so crisp white clearcoat highlights (`Coat Weight 1.0`, `Coat Roughness 0.036`, `Coat IOR 1.62`) pop naturally without metallic or emissive hacks. Three.js adapts Celestip's `evalIridescence` + dual-lobe `getIBLRadiance` over Dioramates' HDR `studioEnv` Gaussian softboxes. |
| **3. Tail (thin, narrow, petal-like)** | Replaced UV-sphere fan deformation (which mathematically pinched outer rims to zero thickness) with an all-quad closed manifold sculpted 3D seashell (`build_sculpted_seashell`, 2,880 tris). Broad `140°` upright fan, ~`11.2 cm` inflated convex lobe thickness (`ridge_half_thick=0.056 m`), deep smooth radial U-grooves (`valley_half_thick=0.022 m`), smoothly rounded outer edges, and groove-aware mother-of-pearl shading. |
| **4. Side Fins (still rearward & flat petal)** | Placed from anatomical landmarks (`FRONT_FOOT_Y = -0.172`, cheek rear edge `~ -0.24`, body BVH): pinched aqua hinge sits at `y = -0.2103` immediately behind the rosy cheek, angling cleanly past the belly curvature (`sweep_y = [±0.60, 0.795, -0.07]`) so the fin geometric center lands at `y = -0.1457` (`+2.63 cm` from front foot center). Built with the same all-quad 3D sculpted seashell generator (3 plump convex lobes, crisp radial grooves, 1,536 tris each). |
| **5. Preserved Features** | Capsule body silhouette, sleepy closed U-eyes & smile (`Mat_CUR-010-Q2_Ink`), rosy cheeks, congenital flank wave/dot markings (re-anchored cleanly behind the forward side fins), pastel palette, metric scale (`0.5669 m` height <= `1.0 m`), and all 6 rig sockets preserved. |

---

## Technical Validation Summary

| Check | Result | Evidence |
|---|---|---|
| Blender Source & GLB Export | Pass | `PUD-009-q4-source.blend`, `PUD-009-q4-source.glb` |
| Triangle Budget (`<= 14,000`) | **13,580 tris** (Pass) | Body 2,592 · Feet 4×572 · Face 980 · Pearls 2×884 · Fins 2×1,536 · Tail 2,880 |
| Metric Scale & Grounding (`<= 1.0 m`, `z = 0.0`) | `0.5934 W × 0.9483 L × 0.5669 H m`, `ground_z = 0.0` (Pass) | `qa-report.json` |
| Blender Asset QA (`--profile game`) | **`ok: true, pass: true` — 0 errors, 0 warnings** | [qa-report.json](qa-report.json) |
| Khronos `gltf-validator` | **0 errors, 0 warnings** (18 standard unused-UV/empty-socket infos) | [khronos-report.json](khronos-report.json) |
| Three.js r187 WebGL2 Parity (Neutral + Desktop 09:30) | Verified across 15 renders + 3 animation poses + 3 desktop scales | [threejs/runtime-stats.json](threejs/runtime-stats.json) |
| Registered Skills Integrity (`npm run skills:verify`) | **64 / 64 skills verified** | Terminal execution |

---

## Remaining Visual Discrepancies (Explicit Disclosure)

1. **Side-fin to flank transition crease:** The 3D sculpted miniature seashell hinge tucks `1.3 cm` cleanly into the flank with zero gap, but at macro close-up the separate mesh boundary retains a slightly firmer geometric crease than the airbrushed painterly blend in the 2D reference card.
2. **Head pearl catchlight under desktop vs studio lighting:** Under neutral studio lighting, both Cycles and Three.js exhibit clear white oval specular highlights; under actual `PocketWorld` 09:30 Morning lighting (`sunAzimuth: 214°`, `envIntensity: 0.36`), the sun sits back-left relative to the 3/4 view so front-facing pearl highlights are gentler and driven mainly by `studioEnv` (`envMapIntensity: 1.82`).
3. **Tail bottom-lobe rump tuck:** Compared to the static 2D reference where the bottom tail lobe tucks very tightly behind the rump curve, the 3D sculpted tail keeps modest clearance at the hinge so `±28°` tail wagging never clips into the rear body during runtime locomotion.
4. **Hop apex foot drop (`+14 cm`):** Under `FamilyRig`'s extreme `+14 cm` hop apex (`footLift = (lift - 0.03) * 0.85`), more of the upper rounded foot ovoid becomes visible below the belly (zero gap thanks to the `8.8 cm` internal dome). Note that `NativeVariantRig` moves the unified native model cleanly under `pivot`/`hop`.
5. **Runtime shader wiring deferred until approval:** `applyPearlNacreOptics` is verified inside the Three.js r187 proof harness (`tools/assets/render_pud009_q4_threejs.mjs`) and has not yet been integrated into live `src/render/variantRig.ts` pending human approval of R03.
