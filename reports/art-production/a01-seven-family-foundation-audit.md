# Dioramates — A01 Seven-Family Foundation Visual Audit

**Date:** 2026-12-13  
**Authoritative References:** `assets/references/mons/` (6 A01 top-level PNGs + Curlet runtime reference)  
**Audited Baseline:** Frozen A01 commit `8daa085` (`assets/creature/lineup/seven-family-3d-lineup.png` and `assets/creature/<family>/previews/<family>-reference-vs-3d.png`)  
**Visual Audit Board:** `assets/creature/lineup/a01-foundation-audit-board.png`

> [!NOTE]
> Previous technical QA results (`qa_check.py` / `gltf-validator` PASS) do **not** exempt any family from visual audit. No numerical similarity percentages are invented, and no asset is marked as human-approved.

---

## Classification Summary

| Family | Dimensions (W × D × H cm) | Tris (A01) | Classification | Priority | Summary Rationale |
|---|---|---:|---|---|---|
| **Curlet** | `60.9 × 68.4 × 85.0` | runtime ref | **`KEEP`** | Frozen anchor | Preserved unmodified runtime visual reference; never overwrite `curlet-hero.blend`. |
| **Pipkin** | `56.0 × 54.7 × 72.9` | 10,088 | **`REFINE`** | Follow-up | Good spherical base; ears are thin blades in side view, cheeks protrude, floating catchlights. |
| **Puddlim** | `49.2 × 89.6 × 41.4` | 8,928 | **`REFINE`** | Follow-up | Good horizontal capsule; tail is a stubby vertical disc rather than a sculpted teardrop paddle; squat cushion legs. |
| **Cinderpuff** | `66.3 × 56.7 × 56.1` | 9,840 | **`REBUILD`** | High | Horns have sharp pinched tips & wrong angle; lower body bulges like an onion instead of the reference's rounded onigiri dome. |
| **Nimbus** | `80.0 × 38.0 × 55.0` | 9,112 | **`REBUILD`** | **P0 — First Benchmark** | Only 3 bumpy lobes looking like a melting triangle; flat `38 cm` pancake depth; noisy decimated triangulation; 6 coplanar cap pairs on `nimbus_mouth` (Issue #1). |
| **Noctule** | `82.7 × 44.7 × 59.9` | 11,636 | **`REFINE`** | Follow-up | Rounded cube core matches reference; wings are flat vertical slabs instead of plump 3-scallop cushions; thin sharp ears. |
| **Grubbin** | `64.7 × 57.5 × 43.8` | 7,240 | **`REFINE`** | Follow-up | Grounded mochi dome matches concept; star nose tips slightly sharp; feet are wedge-like rather than plump spherical nubs. |

---

## Per-Family Visual Evidence

### 1. Curlet — `KEEP`
- **Source:** `assets/creature/curlet-hero.blend` (frozen runtime anchor).
- **Evidence:** Soft pear silhouette, warm apricot gradient, expressive eyes, iconic green sprout (`85.0 cm` tall). Preserved untouched per project rules.

### 2. Pipkin — `REFINE`
- **Reference:** `assets/references/mons/Adorable Peach Bunny Chibi Toy.png`
- **Current Strength:** Clean spherical peach body (`56.0 × 54.7 × 72.9 cm`), accurate eye-to-mouth spacing, grounded oval feet.
- **Visual Defects:**
  - Ears read as **thin flat blades** in side view instead of plump sculpted soft-vinyl ears with gentle concave inner pockets.
  - Cheeks sit slightly proud on the body curvature.
  - Eyes use separate floating catchlight highlights instead of UV-painted glossy eye domes.
  - Peach body shading looks uniform/flat without the reference's soft warm-to-coral underside rolloff.

### 3. Puddlim — `REFINE`
- **Reference:** `assets/references/mons/Kawaii Aqua Blob Whale in Studio Light.png`
- **Current Strength:** Soft mint-aqua rounded capsule silhouette, charming low face placement.
- **Visual Defects:**
  - Tail is a **stubby vertical oval disc** rather than the reference's slightly angled, plump sculpted teardrop paddle tail.
  - Legs read as short squat cushions rather than taller smoothly blended stub legs tucking gracefully into the belly.
  - Face eyes use slightly small proportions compared to the reference.

### 4. Cinderpuff — `REBUILD`
- **Reference:** `assets/references/mons/Pastel Apricot Monster with Coral Horns.png`
- **Visual Defects:**
  - **Horns:** Straightened cones with **pinched tips** (recorded in A01 handoff manifest) instead of the reference's smooth, thick, outward-curving plump coral horns.
  - **Body silhouette:** Lower body pinches/bulges into an onion/garlic profile rather than the reference's fuller rounded onigiri dome curving smoothly down into 4 blended cylindrical-dome legs.
  - **Cheeks/mouth:** Cheeks sit slightly flat/wide; mouth curve slightly thin.

### 5. Nimbus — `REBUILD` (**First Mandatory Foundation Benchmark**)
- **Reference:** `assets/references/mons/Cute Chibi Cloud with Rosy Cheeks.png` (and `NIM-001` on `Nimbus Collection Mascot Catalog.png`)
- **Visual Defects:**
  - **Primary silhouette:** Reference clearly articulates **5 plump cumulus lobes** (broad rounded upper dome, 2 distinct mid-shoulder lobes, 2 wide lower outer flanks, full central belly pillow) with measured 3/4 W/H ≈ `1.298`. The old A01 mesh collapses into **3 lumpy lobes** resembling a melting triangle.
  - **Front-to-back depth:** Old A01 depth is only **`38.0 cm`** against **`80.0 cm`** width (a flat wafer/cookie in side profile). Reference shows lush pillowy depth.
  - **Topology:** Old `build_nimbus_source.py` ran `SMOOTH` + `DECIMATE` straight down to triangles, erasing organic lobe valleys and creating uneven shading across curved highlights.
  - **Face & feet:** `nimbus_mouth` has **6 internal coplanar cap pairs** (A01 handoff manifest Issue #1). Cheeks protrude noticeably in 3/4 view. Feet appear slightly squashed against the bottom curve rather than plump sky-blue ovoids cleanly supporting the cloud belly.
  - **Recovery plan:** Test **Approach A** (9-element volumetric metaball → Voxel Remesh → `sculpt_ops.py` → Quadriflow `auto_retopo.py`) vs **Approach B** (hand-authored multi-lobe quad cage + Catmull-Clark Subdivision Surface + valley crease loops) in separate non-destructive directory `assets/creature/nimbus/recovery/`.

### 6. Noctule — `REFINE`
- **Reference:** `assets/references/mons/Cute Lavender Cat Cube with Mint Wings.png`
- **Current Strength:** Rounded lavender cube body and face placement match the reference strongly.
- **Visual Defects:**
  - **Wings:** Flat vertical extruded slabs in side profile instead of plump sculpted 3-scallop cushion wings with rounded edges and gentle rearward sweep.
  - **Ears:** Slightly thin/sharp outer rims; inner pink ear pockets need softer rounding.
  - **Feet:** Slightly oversized/boxy relative to the reference's soft tapered lavender nubs.

### 7. Grubbin — `REFINE`
- **Reference:** `assets/references/mons/Cute Mochi Seal with Starry Nose.png`
- **Current Strength:** Grounded cream-peach mochi dome silhouette and warm studio tone read nicely at small scale.
- **Visual Defects:**
  - **Star nose:** Tips read slightly crisp/flat; reference has a chubbier marshmallow 5-lobe star nose.
  - **Feet:** Front nubs read slightly wedge-shaped rather than plump spherical cushion paws.
  - **Dome fullness:** Slightly shallower crest curvature than the reference's plush dome.

---

## Sequencing Decision

Per the A01 Foundation Quality Recovery directive:
- **Proceed NOW with Nimbus (`REBUILD`) only** as the first mandatory benchmark comparing two genuinely different organic construction methods.
- Hold `Cinderpuff` (`REBUILD`) and `Pipkin` / `Puddlim` / `Noctule` / `Grubbin` (`REFINE`) until the Nimbus recovery standard demonstrates a validated, repeatable production pipeline approved by human visual review.
