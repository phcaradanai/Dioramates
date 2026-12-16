# Spatial integrity — visual evidence and review status

Date: 2026-12-16. All art and layout corrections remain **provisional** pending owner review; no approval is claimed
and `approved/` is unchanged.

## Independent visual review

The `visual-qa-reviewer` specialist was requested to inspect the corrected habitat renders. It failed because the
`openai-codex` provider returned `usage_limit_reached` and the quality profile has fallback off. No alternative paid
provider was used (repository cost policy). **No independent visual approval was completed.**

This file therefore records the artifact inventory and automated capture/runtime checks only. It does not claim a
subjective visual pass of silhouettes, spacing, composition or scale readability; the owner must review the images
below before any candidate is approved.

## Per-habitat before/after captures

Consistent fixed-camera captures at 1280×800, DPR 1, default and top perspective views. Before = baseline server on
`main` commit `0b8d0614` (`http://127.0.0.1:5201`, `capture-before.json`); after = corrected working tree on
`http://127.0.0.1:5199` (`capture-after.json`). Both capture runs recorded zero scene errors.

| habitat | before (default / top) | after (default / top) | props before → after |
|---|---|---|---|
| forest-glade | `forest-glade/before-default.png`, `forest-glade/before-top.png` | `forest-glade/after-default.png`, `forest-glade/after-top.png` | 18 → 18 |
| moonbell-springs | `moonbell-springs/before-default.png`, `moonbell-springs/before-top.png` | `moonbell-springs/after-default.png`, `moonbell-springs/after-top.png` | 39 → 38 |
| sakura-retreat | `sakura-retreat/before-default.png`, `sakura-retreat/before-top.png` | `sakura-retreat/after-default.png`, `sakura-retreat/after-top.png` | 63 → 61 |
| autumn-hollow | `autumn-hollow/before-default.png`, `autumn-hollow/before-top.png` | `autumn-hollow/after-default.png`, `autumn-hollow/after-top.png` | 69 → 65 |
| coral-lagoon | `coral-lagoon/before-default.png`, `coral-lagoon/before-top.png` | `coral-lagoon/after-default.png`, `coral-lagoon/after-top.png` | 45 → 45 |
| frostveil-village | `frostveil-village/before-default.png`, `frostveil-village/before-top.png` | `frostveil-village/after-default.png`, `frostveil-village/after-top.png` | 41 → 38 |
| sunbloom-desert | `sunbloom-desert/before-default.png`, `sunbloom-desert/before-top.png` | `sunbloom-desert/after-default.png`, `sunbloom-desert/after-top.png` | 43 → 42 |

Contact sheets: `contact-before-after-default.png`, `contact-before-after-top.png`, `contact-after-top.png`.
All 28 per-habitat default/top captures are present; every before/after pair differs (SHA-256), as expected from
the layout, prop-count and structure-scale corrections.

## Studio runtime evidence

- `studio-runtime/runtime-report.json`: **32/32** checks passed, zero browser/page errors; screenshots:
  `overlays.png`, `spatial-inspector.png`, `warning-state.png`, `error-state.png`, `auto-fix-preview.png`,
  `undo-restored.png`, `validate-all-habitats.png`, `scale-inspector.png`, `scale-preview.png`,
  `reference-lineup.png`, `drag-preview.png`.
- `studio/studio-verify.json`: **10/10** steps passed, zero browser/page errors; screenshots:
  `spatial-overlays-all-on.png`, `spatial-validate-all-habitats.png`, `spatial-warning-state.png`,
  `spatial-error-state.png`, `spatial-invalid-focused.png`, `spatial-autofix-preview.png`,
  `spatial-autofix-applied.png`, `spatial-live-drag-preview.png`, `spatial-rotation-warning.png`,
  `scale-inspector-before-after-and-lineup.png`.
- Candidate review screenshots for all seven corrected scenes: `candidates/20261216-092034-spatial-integrity-and-world-scale-*/`
  (`candidate.json`, `after-default.png`, `after-top.png`).


## Human review checklist

1. Open each before/after pair at the default and top views and confirm the intended focal object, open walking
   space and tile readability.
2. Check the coral pier deck/posts and palm trunk contact, autumn maple canopy separation, sakura pavilion/meadow
   balance, frostveil cottage/igloo relative to pines, and sunbloom temple/shade relative to cacti.
3. Review the 50 informational `SCALE_MISMATCH` notes (47 low groundcover/stepping stones, 3 tall bamboo clusters) in
   `SCALE-AUDIT.md`; they are intentionally not auto-silenced and not errors.
4. Compare the Studio Spatial Inspector and Scale Inspector evidence screenshots before approving any candidate.
