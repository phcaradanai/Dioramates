# ADR 0072: Each garden is built around its own owner tree and its own nine-tile layout

Status: Proposed 2026-12-18 · candidate pending human art approval and native Thai review

## Context

The 13 Living gardens (ADR 0071) shared one template. One spring → stream → pond_inlet column with a bridge ran
through every grid, either down the middle or turned sideways. Five gardens used a glazed stand-in instead of their
concept tree (Forgotten Hollow, Mossy Sanctuary and Oasis Ruins used the broadleaf, Tea used the maple, Twilight the
sakura, and Alien used the crystal tree). Garden glaze dye ran at 0.47–0.87, so a recoloured stand-in tree did the
work the correct geometry should have done. That is the opposite of the owner tree reuse policy (ADR 0035).

## Decision

- **Correct geometry first, colour second.** Every garden uses the owner tree its concept calls for, including
  four owner models delivered on 2026-12-18 (acacia, banyan, golden ginkgo, joshua). Each was prepared through
  the existing `tools/trees/` pipeline with raw GLBs byte-identical, and colliders were set from the measured
  trunk band rather than the crown or roots. Garden dye is now 0.04–0.12: a light habitat tint on the tree's
  own texture, never a stand-in for the right species.
- **No shared template.** Each garden has its own water topology (column, row, corner, two pools or none), focal
  landmark, path shape, density and open ground. `tools/living-gardens/art-correction-layouts.mjs` is the single
  data source, and `tools/living-gardens/art-correction.mjs` writes only `tiles`, `treeSelection` and
  `materials.gardens[id].dye`.
- **Contracts kept.** 9 tiles per garden, 2 m tiles, level 0 across all seams (the seam test still holds), the
  creature scale, one walkable nav component per garden and per 36-tile group, save data untouched, and no new
  render system or geometry duplication.
- **Measured warnings stay visible.** The savanna acacia (crown about 1.56× its height) and the banyan (about 1.64×)
  trigger DENSITY, SCALE_DOMINANCE and clearance notes. These are the owner silhouettes. Shrinking either tree below
  the 3× creature-height tree minimum would break the scale standard, so the warnings are pinned in
  `tests/livingGardens.test.ts` and tracked as BL-0066.

## Consequences

- 18 tile ids replaced 17 retired ones (+1 net), each with complete en-US and th-TH names. No save stores tile ids
  of these provisional scenes, and no migration is needed.
- All seams in the staged 36-tile groups now have direct walkable crossings (60/60 per group, previously 54–55).
- Vertical relief through tile levels is still blocked by the equal-level seam invariant (BL-0065).
- This is a candidate. Nothing here is approved. Human art review and Thai review decide.

See `docs/production/habitat-art-correction/README.md` and `reports/production/habitat-art-correction/`.
