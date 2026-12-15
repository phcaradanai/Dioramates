# Dioramates — Visual Regression Analysis & Component Lock Matrix

**Date:** 2026-12-13  
**Policy:** *Preserve what works. Fix only what is broken. Newer does not mean better.*  
**Scope:** Forensic audit of revisions `8daa085` → `c706ba4` → `12b39e4` → `e7f109b` → `51408d6` → `a20c77e`. **Zero 3D models were modified during this phase.**  
**Machine-Readable Inventory:** [visual-regression-best-candidate-inventory.json](file:///C:/Users/phcar/Projects/performance-idle/Dioramates/reports/art-production/visual-regression-best-candidate-inventory.json)

---

## 1. Revision-by-Revision Change Audit

| Revision | Scope | Key Generator Changes | Visual Impact vs. Authoritative References |
|---|---|---|---|
| `8daa085` | Frozen A01 7 bases | Original `curlet-hero.blend` + 6 family builders | Strong Curlet anchor (`curlet-hero.blend`); solid initial bases for Pipkin, Puddlim, Noctule, Grubbin. Nimbus (`38 cm` flat + 6 coplanar mouth pairs) and Cinderpuff (pinched horn tip) had targeted defects. |
| `c706ba4` | A02 60-variant fidelity baseline | Built modular parts per family on top of A01 foundations | **Visually closest existing revision for 56/60 creatures.** Preserved family silhouettes, rounded ears, plump feet, expressive oval eyes, and readable crowns/wings. |
| `12b39e4` | `CUR-010` Aurorabloom Q1 | Bespoke mochi-orb body + 3-petal gem-cut lotus + crystal tail | Major leap over `c706ba4` `CUR-010` in silhouette & pastel color harmony; slightly faceted/blocky lotus petals. |
| `e7f109b` | `CUR-010` Aurorabloom Q2 | Curved-spine SubSurf opal lotus + UV-painted eyes + airbrushed blush | **Best existing `CUR-010` candidate.** Faithful mochi silhouette, expressive painted eyes, soft blush, mint→white→lavender pastel transition. Remaining gaps: lotus petal width/faceting, crystal shader depth, crystal-tail volume, aurora ribbon curve. |
| `51408d6` | Phase 0 skills + 7-family audit + Nimbus SDF benchmark | `build_nimbus_recovery_final.py` (`smin` SDF + 0-coplanar mouth + `45.6 cm` depth) | Best clean 3D base for `NIM-001` so far (fixed Issue #1 mouth coplanar pairs and flat `38 cm` depth), though Nimbus's 5-lobe cloud volume still needs a dedicated rebuild or external mesh. |
| `a20c77e` | A01-R / A02-R bulk recovery | Shared `recovery_core.py` SDF + generic swept-curve primitives | **Visually rejected.** Introduced widespread regressions across Curlet, Pipkin, Puddlim, Cinderpuff, Noctule, and Grubbin (improved only `NIM-007`'s soft rainbow gradient & 3-band tail vs. `c706ba4`'s muddy stripes). |

---

## 2. Root Cause: Why Curlet `KEEP` Regressed

Even though `reports/art-production/a01-seven-family-foundation-audit.md` classified **Curlet** as **`KEEP`**, `tools/assets/build_curlet_recovery_batch.py` **never loaded `assets/creature/curlet-hero.blend`**. Instead it:
1. **Body & proportions:** Called `build_curlet_body()` (a new 2-ellipsoid SDF egg lifted to `ground_z_body = 0.042 m`), turning Curlet's squat cozy pear silhouette into a taller egg.
2. **Feet:** Replaced Curlet's tiny tucked nubs with generic tall legs (`create_grounded_foot(..., height=0.088 m)`).
3. **Face & eyes:** Replaced Curlet's expressive dark glossy oval eyes with smaller generic round bead eyes (`r = 0.028 m`) and uniform flat pink cheek discs.
4. **Native anatomy:** Replaced bespoke modular crowns with generic swept-curve primitives — turning `CUR-010` Aurorabloom into purple/green spikes on a glossy egg (`a20c77e`), completely discarding Q2's mochi sculpt, UV-painted eyes, airbrushed blush, and opal lotus!

## 3. Root Cause: Regressions Across the Other 5 Non-Nimbus Families

Using a single shared `recovery_core.py` generator across all families overwrote working, family-specific geometry from `c706ba4`:
- **Pipkin (`PIP-001..009`):** `create_sculpted_leaf_or_petal` produced narrow, pointed bunny ears instead of `c706ba4`'s soft rounded/floppy ears.
- **Puddlim (`PUD-001..009`):** SDF capsule proportions shifted, and the `-48°` render yaw pushed the far eye right against the silhouette edge.
- **Cinderpuff (`CIN-001..008`):** 3-ellipsoid SDF stretched body height vertically and thinned horns/crests into generic tubes.
- **Noctule (`NOC-001..008`):** Shared pillow-cube + `create_scalloped_wing` shrank both corner ears and wings relative to the body.
- **Grubbin (`GRU-001..008`):** Dome narrowed, dorsal crests/ears shrank, and `GRU-004`'s ammonite flank spiral rotated out of the 3/4 view.

---

## 4. Nimbus Is an Isolated Problem

Nimbus's defining fluffy 5-lobe cumulus silhouette is uniquely difficult for generic sphere blending. It is **isolated** as a Nimbus-specific modeling / external-mesh task (`body_geometry = REPLACE`). **Do not rebuild unrelated creature families because of Nimbus.**

---

## 5. Family-Level Component Lock Matrix

| Family | Best Base Revision | `body_geometry` | `proportions` | `facial_identity` | `eyes` | `feet` | `native_anatomy` | `surface_patterns` | `materials` | `uv_layout` | `sockets` |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Curlet** (`CUR-001..009`) | `8daa085` / `c706ba4` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` (selected crowns) | `REFINE` (`006/007`) | `LOCKED` | `LOCKED` | `LOCKED` |
| **Aurorabloom** (`CUR-010`) | **`e7f109b` (Q2)** | **`LOCKED`** | **`LOCKED`** | **`LOCKED`** | **`LOCKED`** | **`LOCKED`** | **`REFINE`** | **`REFINE`** | **`REFINE`** | **`LOCKED`** | **`LOCKED`** |
| **Pipkin** (`PIP-001..009`) | `c706ba4` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` |
| **Puddlim** (`PUD-001..009`) | `c706ba4` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` |
| **Cinderpuff** (`CIN-001..008`) | `c706ba4` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` |
| **Nimbus** (`NIM-001..008`) | `51408d6` (`001`), `c706ba4` (`002..006,008`), `a20c77e` (`007`) | **`REPLACE`** | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` |
| **Noctule** (`NOC-001..008`) | `c706ba4` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` |
| **Grubbin** (`GRU-001..008`) | `c706ba4` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `LOCKED` | `REFINE` | `REFINE` (`004`) | `LOCKED` | `LOCKED` | `LOCKED` |

---

## 6. Detailed `CUR-010` Aurorabloom Q2 Component Lock Table (First Authorized Task)

Base file (immutable original preserved; edit on a separate copy):  
`assets/creature/variants/curlet/CUR-010-aurorabloom-q2/CUR-010-q2-source.blend` (`e7f109b`)

| Component | Lock State | Decision |
|---|---|---|
| Mochi-orb body mesh & proportions | **`LOCKED`** | Do NOT rebuild or reshape body |
| Facial identity (smile placement & size) | **`LOCKED`** | Do NOT touch |
| UV-painted glossy eyes | **`LOCKED`** | Do NOT replace with bead eyes |
| Airbrushed blush cheeks | **`LOCKED`** | Do NOT replace with discrete discs |
| Tiny lavender tucked feet | **`LOCKED`** | Do NOT replace with tall legs |
| Base mint → pale-blue → lavender pastel gradient & UV layout | **`LOCKED`** | Preserve base texture & UV |
| **Crystal-lotus crown petal geometry** | **`REFINE`** | Widen & plump the 3 primary lotus petals with crisp central gem ridge & outward fan matching the reference |
| **Gem faceting & crystal material** | **`REFINE`** | Sharpen subtle diamond-cut facet highlights & deepen translucent lavender→ice-blue opal gradient |
| **Crystal-tail volume** | **`REFINE`** | Enlarge & plump the upward-curving crystal tail so it reads clearly in 3/4 view matching the reference |
| **Forehead crystal buds** | **`REFINE`** | Slightly plump & seat neatly at the reference angles |
| **Curved aurora flank ribbons** | **`REFINE`** | Subtle non-destructive texture refinement only if needed to match reference curve sweep |

---

## 7. Mandatory Non-Regression Gate

Every future targeted edit MUST render side-by-side under **identical camera, lighting, scale, `Khronos PBR Neutral` color management, background, and framing**:
1. **Authoritative Reference**
2. **Best Existing Candidate** (e.g., `CUR-010` Q2 `e7f109b`)
3. **Modified Candidate**

If any `LOCKED` component changes or degrades visually, **reject the modification and keep the previous best candidate**.

---

## Comparison Boards Generated (Read-Only from Existing PNGs)
- [curlet-revision-regression-board.png](file:///C:/Users/phcar/Projects/performance-idle/Dioramates/assets/creature/collection-boards-recovery/curlet/curlet-revision-regression-board.png)
- [cur010-q2-vs-latest-recovery.png](file:///C:/Users/phcar/Projects/performance-idle/Dioramates/assets/creature/collection-boards-recovery/curlet/cur010-q2-vs-latest-recovery.png)
