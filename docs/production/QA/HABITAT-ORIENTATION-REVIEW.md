# Fixed-camera orientation review

The [matched gameplay views](../../../reports/production/habitat-facades/index.html) cover all registered
habitats. The [asset record](../../../reports/production/habitat-facades/selection.json) identifies each
changed slot, its earlier authored and camera-pass transforms, its correction and the reason. The
[physical audit](../../../reports/production/habitat-facades/placement-audit.json) compares navigation
and spatial findings against the integrated baseline.

Forgotten Hollow and Ember Valley retain their successful compositions. Three shelter placements
in Coral Lagoon, Sunbloom Desert and Clockwork Botanical Garden were adjusted. Front-facing trials
for Moonbell Springs, Sakura Retreat and Autumn Hollow turned entrances away from their paths or
failed a route check. Their connected placements remain in place. The Fantasy Tea Garden trial was
rejected because its roof obscured the gazebo. Waterfall and lava fall directions, bridge spans,
source assets and camera settings remain unchanged.

Lab Studio compares the recorded baseline with the shared live runtime. Its interactive preview
remains available. The art decisions are provisional pending human review.

The baseline audit also records nine unreachable anchor findings and seventeen spatial findings.
Their counts and identities remain unchanged. The review leaves those pre-existing findings for
separate work.

To verify the recorded evidence, run `node tools/visual-direction/facade-audit.mjs` and
`node tools/visual-direction/facade-report.mjs`. Recapture the corrected view with
`node tools/visual-direction/facade-capture.mjs after` using the recorded baseline manifest, then run
`node tools/visual-direction/facade-studio-proof.mjs` for the Lab comparisons.