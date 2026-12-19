# ADR 0083: Targeted fixed-camera orientation corrections

Date: 2026-12-19

Status: Proposed art direction. Human visual review remains pending.

## Context

The functional orientation pass restored source-to-pool flow and connected approaches. Some shelter
facades became difficult to read from the locked gameplay camera. A visually attractive orientation can
also obstruct a neighboring landmark or leave a creature unable to reach its destination.

## Decision

Compare the current scene with the last integrated revision and earlier authored placements before
changing a slot. Retain correctly placed assets and successful tree and decoration views. Choose a
three-quarter view for each tree, sculpture, decoration, building or shelter according to its own
geometry and accessible approach. Avoid category-wide rotations.

Keep waterfalls and lava falls flowing into their receiving channels and pools. Preserve bridge spans,
path connections, building entrances and interactive access. Reject changes that obscure important
features, creatures or neighboring tiles, introduce physical failures, or reduce visual quality.
The locked camera, source assets and free tile placement remain unchanged.

Use matched desktop gameplay captures for every registered habitat. Check navigation, spatial
clearance and representative creature routes, then inspect the images for obstruction and legibility.
Show the recorded baseline beside the shared live world in Lab Studio. Record decisions and
per-asset changes in the [orientation review](../../reports/production/habitat-facades/index.html).

## Consequences

Scene slot transforms apply to new authored layouts. Existing gardens retain their saved tile
positions and choices. Human review of the proposed art direction remains open.