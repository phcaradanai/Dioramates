# Forest Glade dawn mist • Human Review Package

18 December 2026 · Art & Feeling First, slice 6 · **Pending Human Art Approval** · [ADR 0063](../../../bible/decisions/0063-glade-dawn-mist.md) · Technique `dawn-ground-mist` (trial)

## What to look at

1. [Before / after at four times of the morning](../../../reports/production/art-creature/dawn-mist-before-after.png): 05:48, 06:24, 07:24 and 08:48. Same build, same save.
2. 30-second dawn timelapses, 04:48 → 09:24: [before](../../../reports/production/art-creature/mist-reel-before/mist-reel-before.webm) and [after](../../../reports/production/art-creature/mist-reel/mist-reel.webm).

## What was wrong

Dawn looked like any other time of day: the same clean ground and the same clear air, only a different colour.

## What changed

- **A low mist that belongs to the morning.** It starts gathering in the blue hour, is thickest just after sunrise (06:24), thins through the morning and is gone by about 09:00.
- **It lies on the ground**, thickest at grass level, so the creatures stand in it up to their feet.
- **It drifts in soft patches with clear gaps**, not as one flat veil.
- **It takes the morning light:** blue-grey before sunrise, a little warmer after it.
- **It's lighter in rain or snow.**

Performance is unchanged: 60 fps, with nothing extra to draw.

## Questions for the reviewer

1. Is the mist too strong, too faint, too pink, or right?
2. Should it last longer, or come back at dusk or after rain?
3. Should the pond take the mist too? Right now the water stays clear.

## Limits

- Agent review only.
- The pond stays clear, because water uses its own shader.
- On an island with tiles at different heights, raised tiles would get thinner mist.
