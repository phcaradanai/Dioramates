# ADR 0081: Habitat composition for the gameplay camera

Date: 2026-12-19

Status: Proposed art direction. Human visual review remains pending.

## Context

The fixed three-quarter gameplay view can hide openings, roots and entrances behind tall objects. The same reusable
asset can read differently as a tile turns. Existing gardens also own their tile placements, which must survive
catalog changes.

## Decision

Adjust authored slot rotations and offsets in the registered scene files using matched gameplay-camera captures.
Separate the gate and hollow tree in Forgotten Hollow and expose the molten trunks and falls in Ember Valley.
Keep all assets, tile rotations, gameplay camera controls and placement freedom intact. Preserve saved starter
positions when an authored tile moves by comparing the saved placement with the current authored cell.

Show the recorded baseline beside the live shared world in Lab Studio. Keep historic Forest Glade layout studies
available for inspection. Review the [matched captures](../../reports/production/habitat-camera/index.html) and
the placement checks before accepting the visual direction.

## Consequences

Fresh gardens use the revised composition. Existing gardens keep their tile positions, including a starter whose
authored position changed, and receive the current slot appearance. A freely arranged tile may face any direction.
Spatial envelopes and screenshots provide evidence for review; human approval remains a separate action.
