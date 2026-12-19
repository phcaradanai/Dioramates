# Living World golden samples • Human Review Package

18 December 2026 · **Pending Human Art Approval** · [ADR 0068](../../../bible/decisions/0068-living-world-samples.md) · BL-0051

## What to look at

1. [Sheet: one row per sample, frames aligned to the logged time of each action; before/after for the cursor, with a circle where the (invisible) OS cursor is](../../../reports/production/art-creature/living-world-samples.png)
2. Frame-by-frame recordings in the real game (Electron, Forest Glade, three friends, close camera, 8 frames/s): `reports/production/art-creature/live-take/`, `live-cursor/`, `live-cursor-before/`, `live-rainbow/`, `live-sunset/` (each has `result.json` with what fired and when).

## The five samples

1. **Personality: a double-take.**
   - Sometimes, when a leaf lands nearby (3 in 10) or a butterfly drifts close (1 in 2), it blinks, its eyes snap wide,
     it recoils and stretches up, then tilts its head while it works out what it saw.
   - Measured over 2.7 minutes in Forest Glade: 0.5 double-takes per friend per minute (1.5 before it was made occasional).
   - Walking over to investigate something it chose keeps a short still pause instead: no surprise there.
2. **Weather: the rainbow.**
   - When a rainbow comes out after a shower, every friend turns to it, each a moment apart.
   - Each takes a little breath, gasps with wide eyes looking up, then melts into a glowing smile, and sometimes a bounce.
   - Friends turn three-quarters toward it, so you still see their faces.
3. **Social: following a friend's look.**
   - When one friend notices something, a nearby friend follows its look a moment later, each in its own way: a quiet
     glance, a double-take, or a question mark and its own flourish.
   - A curious friend trots over to see for itself.
4. **You.**
   - When your cursor is on the island, idle friends near it follow it with their eyes. Held to one side, they turn to face it.
   - When you come back after a while away, the nearest friend perks up and waves.
   - Resting the cursor on a friend now makes it melt: it leans into your hand, closes its eyes happily, blushes and nuzzles. Sometimes it adds its own flourish.
5. **Mood: the golden hour.**
   - On a fair evening, friends may stop, turn toward the low sun and watch it go down.
   - They have soft eyes and give one long, contented sigh.

## Measured

- Before (same build, samples off): the leaf scene's friends never follow each other's look; the cursor gets no eye
  contact and resting on Curlet plays nothing new in the same moment; there is no rainbow or sunset stimulus at all.

- 60.03 fps after vs 60.04 before (same build, samples off at runtime; one run each).
- Draw calls: 222 vs 223. GPU median: 6.3 vs 6.9 ms.
- No new draw, pass or asset.
- On the final build: 3 of 3 friends gasped at the rainbow; 2 of 3 stopped for the sunset (chance 0.7). A friend followed a leaf-spotter's look 0.8 s later.

## Questions for the reviewer

1. Is the double-take charming, or too frequent?
2. Should eye contact with the cursor be wider or narrower (1.6 m now)?
3. Eye contact with the cursor is a steady look. Would glancing away and back feel more alive?
4. The melt replaced the old pet flourish half the time. Is that the right mix?
5. Should the rainbow gasp and the sunset pause happen in every habitat, or only some?

## Limits

- Agent review only.
- In the close camera, the rainbow itself is outside the frame. The wide view shows it but not the faces.
- In the cursor film, the circle sits on Puddlim's edge, but the existing pick gave the pet to Curlet, which is nearer
  the camera. Picking was not changed.
- Double-take frequency was measured in Forest Glade only, not in Autumn Hollow (where leaves fall more often).
- The film stands in a 0.8 s absence for the 20 s away needed before a return greeting.
- The film's rainbow is forced at once (`showRainbow`), and the sunset jumps the clock.
- One window size (Standard) on one machine.
