# Forest Glade trodden meadow • Human Review Package

18 December 2026 · Art & Feeling First, slice 3 (cause and effect) · **Pending Human Art Approval** · [ADR 0058](../../../bible/decisions/0058-glade-trodden-meadow.md) · Technique `trodden-meadow-memory` (trial)

## What to look at

1. [Right after a walk from the log to the pond, default view](../../../reports/production/art-creature/trodden-path-overview.png): before on the left, after on the right.
2. [The walk itself, close-up](../../../reports/production/art-creature/trodden-path-before-after.png).
3. 30 s recordings: [before](../../../reports/production/art-creature/original-walk-reel/original-walk-reel.webm) and [after](../../../reports/production/art-creature/new-walk-reel/new-walk-reel.webm).

## What was wrong

I sent a creature on a walk across the meadow. It made 35 footsteps, and nothing in the world visibly answered. The game already recorded pressed grass under each step, but the grass stood back up in under a second, and the blades it bends are now ankle-high, too small to see.

## What changed (Forest Glade only)

Pressed grass now stays down for about 17 seconds. The ground there turns a little lighter and paler, the way flattened grass catches the sky in a real meadow. A walk leaves a soft swath that fades as the meadow recovers. The surface field has 0.5 m cells, so this reads as a pressed path, not individual footprints.

Kept unchanged: petals and leaves kicked up by feet, splashes in puddles, pond rings near the bank, grass bending, wind gusts.

## Performance (High, Standard window, after each 30 s recording)

| | Before | After |
|---|---|---|
| Frame rate | 60.01 fps | 60.03 fps |
| GPU P50 | 7.07 ms | 7.23 ms |
| Draw calls / triangles | 249 / 1.90 M | 233 / 1.90 M |

No new texture, draw pass or saved data.

## Questions for the reviewer

1. Is the swath too subtle, about right, or too strong?
2. Should it last longer or shorter than about 17 s?
3. Roll it out to other grassy habitats after approval?

## Limits

- Agent review only.
- The "before" runs also take out slice 2 (the friend greeting), which is not part of the walk shots.
- A foot must still be within 0.3 m of the water for the pond to ring.
