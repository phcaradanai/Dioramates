# ADR 0084: Tile ownership and functional orientation

Status: Proposed. Runtime and visual evidence recorded, human review pending.

Proposed 2026-12-19. Technical implementation and visual evidence are available for human review. No art or language approval is recorded.

## Context

The fixed-camera pass exposed blank backs on three shelters. Three other shelters had ground footprints concentrated across a tile seam. A tile’s slot already identifies its owner, but an owned decoration could lose its association when its tile was picked up or replaced. Bank checks also ignored the slot’s offset.

## Decision

Keep the locked camera, asset proportions and modular tile layout. Compare the current scene with the preceding authored revisions and inspect each proposed change in the shared runtime. Preserve successful orientations and all functional connections. Use the existing modelled floor and terrain contact to communicate ownership.

An owned decoration is associated with a single tile and slot. Parking or replacing its tile keeps that association and its selected look. An explicit decoration removal returns it to inventory. A tile carrying a decoration must be cleared before exchange. Water bodies may connect across boundaries while tile identities remain separate. Bank checks use the rotated, offset ground anchor.

## Evidence

The [matched captures and audit](../../reports/production/tile-ownership/index.html) cover all registered habitats, affected tiles and an isolated Electron gacha lifecycle. The shrub at Pastel French Garden’s rose lily basin remains unchanged for human review. The runtime and Lab Studio share the same scene content and placement resolver.

## Consequences

The existing save fields retain ownership and selected looks without a schema migration. New decoration placements use the shared spatial validator and the world’s physical acceptance check. Human visual acceptance remains pending.
