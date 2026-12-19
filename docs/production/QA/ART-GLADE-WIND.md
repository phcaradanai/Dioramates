# Forest Glade wind • Human Review Package

18 December 2026 · Art & Feeling First · **Pending Human Art Approval** · [ADR 0065](../../../bible/decisions/0065-wind-you-can-feel.md)

## What to look at

1. [Before / after sheet](../../../reports/production/art-creature/wind-before-after.png)
2. Recordings, same build, a gust every 8 seconds:
   - Wide view: [before](../../../reports/production/art-creature/breeze-before-reel/breeze-before-reel.webm), [after](../../../reports/production/art-creature/breeze-after-reel/breeze-after-reel.webm)
   - [Close-up of the friends](../../../reports/production/art-creature/breeze-close-reel/breeze-close-reel.webm)

## What changed (Forest Glade only)

- **The tree and bushes swing downwind.** The Sakura used to stand completely still; it now leans with the breeze and swings wider in each gust (crown swing 10.3 px vs 2.3 px). Bushes lean too. Only the motion changed: your tree model and its look are exactly as before.
- **You can see the air.** A few soft white streaks ride each gust across the garden, each making one lazy loop. In calm air there are none.
- **Friends feel it.** They lean into a gust, brace against one from the side, and their leaves, ears and tails flutter. Facing into the wind, they squint. Sometimes a friend turns its face into the wind, holds on, then shakes itself off, sneezes or bounces.
- **You can hear it.** If game sound is on, a soft wind swell rises and falls with each gust.

## Measured

60 fps before and after; same draw calls (255).

## Questions for the reviewer

1. Is the tree's swing right, or too much or too little?
2. Do the streaks feel cozy, or busy? Should there be fewer, or none at night?
3. Is the friends' squinting cute, or does it read as discomfort?

## Limits

- The tree's shadow does not sway with the crown.
- A streak can drift a little past the island edge over your desktop. It stays see-through.
- The wind sound is not in the recordings.
