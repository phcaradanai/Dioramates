# ADR 0004: Tile standard, edge compatibility and rotation

Status: accepted
Date: 2026-12-10

## Context

Tiles must be rearranged, rotated and expanded freely, and the creature must walk continuously across any valid
connection. Predictable origins and anchors are required so objects stay put when tiles move.

## Decision

- Tiles are square slabs on a grid with a shared size, a surface grid of cells and discrete elevation levels.
- Each cell has a one-character **surface code**; surfaces say whether they are walkable, whether they are solid
  ground and how costly they are. Only ground surfaces from the compatibility list may face each other across an edge.
- Rotation is in clockwise quarter turns. Edges are read clockwise, so facing edges are compared reversed.
- Ponds are closed: water cells form one rectangle that does not touch the tile border, so a pond tile has ground
  edges like any other.
- Objects occupy named **slots** at fixed tile-local positions; a fill's `offset` is applied before the tile
  rotation and its `rot` is added to it.
- Navigation cells are derived from the rotated surface grids, so a seam that is visually continuous is walkable.
- The validator rotates every tile type through all four rotations and re-checks the standard.

## Consequences

- Any compatible tile can be dropped next to another in any rotation with no special-casing.
- Open water that crosses tile edges (rivers) needs a new rule and is out of scope for the first standard.
- The Studio can show seams and navigation live because both are pure functions of content.
