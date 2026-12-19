# ADR 0065: Wind you can feel in the Forest Glade

Status: Proposed 2026-12-18 · Pending Human Art Approval

The owner asked to "build wind feeling" and to "make bush and tree swing in the wind direction". The shared wind field moved grass and flowers, but the Glade's tree stood still and the bushes barely moved, so the wind was hard to feel.

**What was wrong.** Mesh wind for hybrid trees was off in the game (Studio-only toggle). It also measured height in mesh units: the reference meshes are stored in source units (×metersPerSourceUnit to metres), so the crown read as about a quarter of its height and hardly moved. The fix divides the object's world scale by metersPerSourceUnit. This also corrects the Studio hybrid-panel preview.

**Decision.** Add an optional per-habitat `scene.atmosphere.breeze` (Forest Glade only), all driven by the existing shared wind field:
- `trees.gain`: mesh wind on, with a gain. Motion only; the owner model and its look are untouched, per the owner's tree decision.
- `bushes`: a multiplier on the slow plant class.
- `streaks`: looping air-trail ribbons born only during gusts, one instanced draw.
- `creatures`: lean, brace, flutter and squint on the body, plus a new `gust` stimulus and the shared `brace_gust` reaction.
- `sound`: a soft wind swell that plays only when sound is on.

Omitted means as before; every other habitat is unchanged.

Evidence: `reports/production/art-creature/wind-before-after.png`, `breeze-*`. Technique `visible-breeze` (trial).
