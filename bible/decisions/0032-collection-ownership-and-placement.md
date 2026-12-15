# ADR 0032: Catalog designs, owned copies, and active placements are separate

Status: provisional (playtest rules; no production artwork approval)

## Context

The collection targets more habitat and creature designs than the current artwork supports. Multiple copies of a reward can be useful at the same time. Earning a tile should not expand capacity or let the player create a disconnected world.

## Decision

- The catalog registers each design with a production status. A design must have an available runtime binding to enter a reward pool. Each paid pool picks a configured rarity first, then an eligible reward in that tier. The first free egg retains its deterministic onboarding result.
- The save keeps each owned copy under its own ID. Placement, equipment, and active roster selection reference a copy, not a catalog definition or an aggregate count. Exchanging an eligible duplicate is an explicit player action.
- Capacity is a separate tier. A placement edit is only committed if the resulting tile seams and the shared physical navigation layout are valid. The runtime does not partition navigation by a tile's theme. Theme and appearance cannot grant walking permission around a terrain, obstacle, or water restriction.
- Save migration retains legacy creature and tile ownership even when the old active roster exceeds the new starter capacity. Legacy excess creatures stay owned but inactive.

## Consequences

Catalog counts are not art-completion counts, and a planned design cannot be rolled. The same physical layout serves the desktop and Studio; nothing in the collection requires a per-habitat engine. An invalid placement does not consume dew or destroy an owned copy.
