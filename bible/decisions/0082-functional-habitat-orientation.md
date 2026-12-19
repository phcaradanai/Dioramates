# ADR 0082: Functional habitat orientation

Date: 2026-12-19

Status: Proposed art direction. Human visual review remains pending.

## Context

The locked gameplay view helps reveal distinctive silhouettes. A previous camera pass also turned falls away
from their receiving channels and left some building entrances facing obstructed ground. The same reusable
objects must continue to work when tiles are moved or rotated.

## Decision

Restore the authored direction of waterfalls and lava falls. Their local +Z flow follows the tile’s water
direction toward the receiving channel or pool. Keep bridge decks across their channels. Choose building
rotations and offsets with a clear walking approach and a natural connection to paths. Use the camera view
to choose among physically valid orientations.

Retain the composed tree, root, hollow and decorative views that work with the environment. In particular,
retain the gate and hollow tree placement in Forgotten Hollow and the separated molten trees in Ember Valley.
The cottage in Forgotten Hollow faces its approach and the Ember fall feeds the bridge channel and fire pool.

Show the previous gameplay capture beside the live shared world in Lab Studio. The [review board](../../reports/production/habitat-function/index.html)
records matched views for every registered habitat.

## Consequences

Tile movement and rotation remain available. Existing saved tile positions and choices are preserved.
Fresh layouts use the revised slot transforms. The placement and navigation checks cover the physical
connections, and visual acceptance remains a human decision.
