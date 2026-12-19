# Friend greeting and readable emotes • Human Review Package

18 December 2026 · Art & Feeling First, slice 2 (creature expression) · **Pending Human Art Approval** · [ADR 0057](../../../bible/decisions/0057-friend-greeting-readable-emotes.md) · Technique `friend-greeting-exchange` (trial)

## What to look at

1. [Before / after, two friends meeting](../../../reports/production/art-creature/friend-greeting-before-after.png): same build, same save, same close-up camera. The "before" has the greeting taken out at runtime and emotes at their old size.
2. 30 s close-up recordings: [before](../../../reports/production/art-creature/original-reel/original-reel.webm) and [after](../../../reports/production/art-creature/new-reel/new-reel.webm).

## What was wrong

Filmed up close, the creatures already move well: breathing, blinking, glancing, springy curls and ears, planted feet, crouch before setting off. But two friends meeting just stood side by side, and no emote could be read. Emotes were drawn at 20% size, so a heart was about 3 cm, smaller than an eye. The mint note also vanished against the grass.

## What changed

- **Friends greet each other.** When two awake friends that haven't greeted for 40 s come within 1.5 m, one turns to face the other, a note pops up, and it greets: a curl wave, a happy bounce, or a greet followed by a giggle. The friend answers about half a second later. Neither interrupts sleep, a meal at the pond or another reaction.
- **Emotes are readable.** They are 3× larger (a heart is about 9 cm, a tenth of the creature), and the note is warm yellow so it shows on grass.

Creature behaviour is shared, so the greeting happens in every habitat. Larger emotes also show in celebrations, sleep and reactions everywhere.

## Performance (High, Standard window, 600 frames after each 30 s recording)

| | Before | After |
|---|---|---|
| Frame rate | 59.99 fps | 59.99 fps |
| GPU P50 | 6.9 ms | 6.2 ms |
| Draw calls / triangles | 159 / 1.84 M | 210 / 1.88 M |

Draw calls and triangles differ because the creatures stood in different places when the measurement ran. That's behaviour, not cost: the greeting adds no geometry or draw passes beyond the existing emote meshes.

## Questions for the reviewer

1. Is a greeting every 40 s per friend too often or about right?
2. Is the emote size right (0.6), or should it go smaller or bigger?
3. Is the note better in yellow, or should it keep its mint colour?

## Limits

- Agent review only.
- One window size.
- Shown at the closest zoom; at the default zoom the greeting is smaller but the emotes now show.
