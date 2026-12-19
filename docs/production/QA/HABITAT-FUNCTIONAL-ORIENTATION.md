# Functional habitat orientation review

The [comparison board](../../../reports/production/habitat-function/index.html) pairs the previous integrated
composition with the corrected layout for every registered habitat. Forgotten Hollow and Ember Valley appear
first. The captures use the shared desktop PocketWorld in isolated Electron, the locked camera, clear weather,
15:00 and medium quality. The capture manifests record scene and image hashes, framing and object counts.
The baseline image hashes and scene hashes were checked against the integrated local main snapshot.

## Corrections

- Nine waterfall and lava-fall placements return to their authored source-to-pool direction. The receiving
  channels and bridge spans retain their functional connections.
- Nineteen building and shelter approaches were revised. The audit also found three obstructed approaches
  in previously untouched layouts, including the Autumn Hollow log and the Frostveil cottage and igloo.
- The gate and hollow tree in Forgotten Hollow retain their composed views. Its cottage faces the walking
  approach. The two molten trees in Ember Valley retain their separated silhouettes and exposed roots.
- The Autumn Hollow log faces its connected approach, which places its opening away from the hero camera.
  This preserves the accessible entrance and the existing rest point.

The [transform audit](../../../reports/production/habitat-function/selection.json) records each correction.
The review reuses the shared tile resolver, physical navigation and the existing validated
`tessellation-by-size` rendering technique. The [shared orientation tests](../../../tests/habitatFunctionalOrientation.test.ts) check all registered
waterfalls, bridge spans and declared entrances. Entrance samples must belong to connected walkable ground.
Nearby paths must lie in the entrance's forward half-plane. The existing placement and connected-world
tests remain in force.

The [physical audit](../../../reports/production/habitat-function/placement-audit.json) compares the current
layouts with the previous integrated camera pass. All habitats retain their navigation connectivity, with no
new spatial or unreachable findings. The existing 17 spatial findings and 9 unreachable or missing anchors
remain visible in the audit. Reproduce it with `node tools/visual-direction/functional-audit.mjs`.

## Lab Studio

The Collection Inspector compares the previous gameplay capture with the live shared world using the same
camera frame. The interactive preview and alternate compositions remain available. The
[Studio comparison proof](../../../reports/production/habitat-function/studio/proof.json) covers the priority
habitats and Forest Glade. The project synchronization proof covers the full registered catalog.

## Reproduce

Run `node tools/visual-direction/functional-refinement.mjs` to review the historical selection logic. The
script reads the recorded local commits. Its `--apply` option writes the selected working scene files.
Run `node tools/visual-direction/functional-report.mjs` to verify the captured pairs and rebuild the board.
To recapture the corrected views, set `PB_CAMERA_OUTPUT=reports/production/habitat-function` and run
`node tools/visual-direction/capture.mjs after` followed by `node tools/visual-direction/studio-proof.mjs`.
Run `npm run sync:studio`, `npm run sync:capture` and `npm run sync:check` for the complete shared-runtime proof.

## Verification

`npm run check` passed 127 test files and 1,575 tests. Content validation reported 0 errors and 64 existing
warnings. The desktop build, production smoke (16/16 physics gates), and the full Studio and desktop
synchronization proofs passed. Asset verification passed for all 2,054 required files.

## Review status

The changes remain provisional. Human visual acceptance is pending. The locked-camera evidence and physical
checks establish the recorded framing and connections. They do not establish an approved art standard.
