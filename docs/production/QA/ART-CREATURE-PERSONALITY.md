# Creature personality: body-form signatures • Human Review Package

18 December 2026 · Art & Feeling First, slice 5 · **Pending Human Art Approval** · [ADR 0060](../../../bible/decisions/0060-body-form-signatures.md) · Technique `body-form-signature` (trial)

## What to look at

The recordings show the difference best. Each is 40 s of Curlet, Pipkin and Puddlim meeting in the Glade: same build, same save, only the signatures switched off for "before".

- [Before](../../../reports/production/art-creature/sig-before-reel/sig-before-reel.webm)
- [After](../../../reports/production/art-creature/sig-after-reel/sig-after-reel.webm)
- [Frame strip](../../../reports/production/art-creature/personality-before-after.png), one frame a second

## What was wrong

Each family already walked its own way (hop, waddle, stomp, glide, flutter, inch). But when friends met, everyone played the same greeting at the same speed. The same was true when a creature was petted or idled.

## What changed

Each body form now has its own little flourish and its own gesture speed. It shows when they greet a friend, when you pet them, when they wave at you, and sometimes while they rest.

| Body form | Personality | Flourish | Speed |
|---|---|---|---|
| Curlet | Gardener | sniffs, a dew drop, a happy wiggle | 1.0× |
| Pipkin | Explorer | "!", peeks, looks all around | 1.2× brisk |
| Puddlim | Water Lover | a bubble, a splash, a giggle | 0.9× |
| Cinderpuff | Comforter | a heart, a slow wiggle, a quiet moment | 0.8× |
| Nimbus | Dreamer | a star, gazes up, stays still | 0.75× dreamy |
| Noctule | Night Wanderer | peeks, a sparkle, a giggle | 1.1× |
| Grubbin | Treasure Finder | sniffs, "?", studies something | 0.85× |

No new animation or art was made. The flourishes reuse existing gestures.

## Measured (same meeting, first 4 s)

- **Before:** Curlet greet → giggle and Pipkin greet, all at normal speed.
- **After:** Curlet sniff → wiggle, Pipkin peek → look around (1.2×), Puddlim splash → giggle (0.9×).
- **Performance:** 59.54 → 60.01 fps.

## Questions for the reviewer

1. Does each flourish fit its creature?
2. Are the speeds right? Too brisk or too slow anywhere?
3. Should a species get its own new gesture later, beyond reusing the shared ones?

## Limits

- Agent review only.
- Only Curlet, Pipkin and Puddlim were filmed; the other four are checked by tests.
- A family's speed applies to all of its one-off gestures, not only its flourish.
