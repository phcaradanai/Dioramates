# ADR 0080: Creature body scale and facial standards

Date: 2026-12-19

Status: Proposed. Runtime implementation is available for human art review.

## Context

Native creature bodies have different widths, heights and depths. Their appendages vary widely, making total
height an unreliable measure of perceived body size. Authored eyes and mouths also vary in placement and
size. Source artwork and approved snapshots carry independent approval histories.

## Decision

Use the cube root of the core bounding volume as a shared size measure. Apply uniform runtime scaling and
the same multiplier to collision and navigation dimensions. Keep the source models and approval records intact.
Place facial pieces against the body surface using shared proportions and family-specific eye lines. Preserve
closed-eye designs and allow room for a snout. Drive facial animation from the resulting anchors.

Use the Lab Creature Standards workspace for fixed-camera comparisons of authored and standardized models.
Keep the technique in trial status until human art review establishes whether the result is desirable.

## Consequences

Core bounding volume is an approximation of visual mass. Painted blush and other texture details remain in
the original artwork. Review close and gameplay views for overlap, surface contact and expression clarity.
The scale and face settings can be revised in content without changing ownership or saved identities.
