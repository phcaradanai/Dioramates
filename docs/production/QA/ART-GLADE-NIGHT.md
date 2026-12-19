# Forest Glade warm night light • Human Review Package

18 December 2026 · Art & Feeling First, slice 4 (night) · **Pending Human Art Approval** · [ADR 0059](../../../bible/decisions/0059-glade-firefly-light-pools.md) · Technique `firefly-light-pools` (trial)

## What to look at

1. [Before / after at 22:00](../../../reports/production/art-creature/night-light-before-after.png): default view on the left, close-up on the right, same build, same save.
2. 25 s recordings from 21:00: [before](../../../reports/production/art-creature/night-original-reel/night-original-reel.webm) and [after](../../../reports/production/art-creature/night-new-reel/night-new-reel.webm).

## What was wrong

- **No warm focal point.** At night the Glade was one even, cool moonlit wash.
- **The fireflies were invisible, in every habitat.** The scene has 14 of them, but their size formula assumed a perspective camera. Since the game switched to its fixed-angle world camera, which sits about 72 m away, each firefly has been drawn about 2 pixels wide.

## What changed

- **Fireflies are visible again, in every habitat.** They show at their real size, a soft glow about 14 pixels across in the default view.
- **Warm light pools (Forest Glade only).** Each firefly casts a soft amber pool on the grass beneath it. The pool breathes with the firefly's blink, and it's smaller and brighter when the firefly flies low. The night now gathers around little lamps.

The pools light the ground only, not creatures or props. They add no light sources, no shadows and no draw calls beyond one.

## Performance (High, Standard window, at night after each 25 s recording)

| | Before | After |
|---|---|---|
| Frame rate | 59.52 fps | 59.66 fps |
| GPU P50 | 7.55 ms | 7.15 ms |
| Draw calls / triangles | 206 / 1.88 M | 206 / 1.88 M |

## Fixed along the way

On the desktop's transparent window, the first version drew a dark blob where a firefly drifted off the island. Pools now never change the window's transparency and are skipped where there is no ground. A scan of the night view found 0 opaque black pixels.

## Questions for the reviewer

1. Should the pools be warmer, cooler, bigger or smaller?
2. Should fireflies gather around the tree and the pond instead of the whole island?
3. Roll the pools out to the other habitats after approval?

## Limits

- Agent review only.
- The "before" runs also take out slices 2–3 (no friend greeting).
