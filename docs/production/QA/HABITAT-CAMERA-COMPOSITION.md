# Habitat camera composition review

This is the historical camera pass. The subsequent [functional orientation review](HABITAT-FUNCTIONAL-ORIENTATION.md) corrects flow and entrance directions while retaining its successful landmark views.

The [comparison board](../../../reports/production/habitat-camera/index.html) contains a before and after view for
each registered habitat. Forgotten Hollow and Ember Valley appear first and also have mini-size captures. The images
come from the desktop `PocketWorld` in isolated Electron, with clear weather, a fixed time, medium quality and the
baseline camera transform. The [capture manifests](../../../reports/production/habitat-camera/after/manifest.json)
record image and scene hashes, camera framing and counts. The baseline is local `main` at `4da34910`.

## Art decisions

- Forgotten Hollow separates the gate from the hollow tree and turns the cottage and hearth toward the approach.
- Ember Valley exposes the molten trunks and roots, separates the crowns and turns the falls and hearth toward the view.
- The remaining habitats use the same approach for their trees, entrances, bridges and focal props. Tile types,
  object identities, variants, scales and counts are preserved.
- Existing gardens retain their saved tile positions and choices. The revised gate location applies to fresh layouts.
  Saved gardens receive the revised slot orientations while keeping their arrangements.

## Verification

The pass changes 90 slot transforms and moves two starter tiles. The shared placement audit covers every habitat.
Against the original layouts, no habitat gains a navigation island, an unreachable point or a spatial finding. Across
the catalog, spatial findings decrease from 19 to 17 and unreachable or missing points decrease from 15 to 9.
The remaining findings predate this pass and remain visible in the audit. The autumn log keeps its original rotation for the tested physical rest route, and the crystal cliff
offset preserves open ground in the combined world.

The work reuses the shared tile anchor resolver, physical navigation checks and the existing validated
`tessellation-by-size` rendering technique. The new composition procedure is recorded as a trial in the Technique
Library pending human visual review.

- [Placement comparison](../../../reports/production/habitat-camera/placement-audit.json) and
  [selected transforms](../../../reports/production/habitat-camera/placement-refinement.json) document the constraints.
- [Modular study](../../../reports/production/habitat-camera/modular/sheet.png) shows four landmark tiles in all
  quarter-turns and two mixed layouts. A player can turn a tile away from its most expressive face. The original
  geometry and placement freedom remain available.
- [Lab Studio proof](../../../reports/production/habitat-camera/studio/proof.json) covers comparison and interactive
  modes in Forgotten Hollow, Ember Valley and Forest Glade. The synchronized Studio proof covers all registered scenes.
- `npm run check` passed with 126 test files and 1,535 tests. Validation reported 0 errors and 64 warnings.
- `npm run build` and `npm run production:smoke` passed, including 16/16 physical and navigation fixture checks.
- `npm run assets:verify` passed for all 2,006 required assets.

## Review status

The new art direction is provisional. Human visual review remains pending. The automated gates establish framing,
coverage and placement constraints. They cannot establish artistic approval.

## Reproduce

Run `node tools/visual-direction/report.mjs` to verify the matched captures and rebuild the board.
Run `node tools/visual-direction/placement-audit.mjs` to compare the current scenes with the recorded baseline commit.
The baseline must exist in the local Git history. Use `node tools/visual-direction/modular-proof.mjs` and
`node tools/visual-direction/studio-proof.mjs` for the isolated Electron studies. To recapture the revised views, run
`node tools/visual-direction/capture.mjs after` with the recorded `before` manifest available. Capture the baseline
from a checkout of the recorded commit using `PB_CAMERA_OUTPUT` pointing to the comparison directory.
