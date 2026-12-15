# ADR 0005: Variants are cosmetic, and the validator proves it

Status: accepted
Date: 2026-12-10

## Context

The brief asks for green, autumn-maple and pink-sakura trees "without breaking placement or navigation", and the
economy will sell object variants and colours. Variants must therefore be safe to swap anywhere, any time.

## Decision

- A variant may change materials (remaps), particles and add **decor** parts. It may not change the footprint, the
  anchors or the base parts' geometry.
- This is enforced, not hoped for. `src/core/invariants.ts` swaps every placed object through each of its variants
  and compares a fingerprint of the navigation grid, the points of interest and the anchors. `validateContent`
  fails with an error if any fingerprint changes, so `npm run validate` and `npm run check` guard it.
- The Studio's Variant swap test and *Cycle in scene* use the same function.
- Creature variants follow the same spirit: colours and a finish only; the silhouette is tested in flat ink.

## Consequences

- Any variant can be swapped live, unlocked later or randomised without re-validating layouts.
- A variant that needs a different shape is a different object.
- The check only covers objects that are placed in the scene; unplaced objects are covered when they are placed.
