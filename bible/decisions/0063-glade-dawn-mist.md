# ADR 0063: Forest Glade dawn ground mist (Art & Feeling First, slice 6)

Status: Proposed 2026-12-18 · Pending Human Art Approval

After the light arc (ADR 0056), dawn still read like any other time of day: the same clean ground and the same clear air, only a different colour. Nothing in the game made mist.

Decision: a habitat may add `scene.atmosphere.mist` = { color, density, height, scale, drift, hours: [start, peak, end] }. The shared world shader blends lit colour toward the mist colour after lighting. The blend is strongest at the land's typical ground level (measured when the island is built), thins exponentially with height and is broken into drifting patches by two octaves of value noise. Tile sides below ground level stay clear. The amount follows the clock (pure `mistAmount`, smooth in and out) and thins in rain or snow. The colour is lit at runtime by the current sky and sun. It adds no pass, no draw call and no alpha on the transparent window, and it is off in neutral-light portraits. Forest Glade: 04:24 → thickest 06:24 → gone 09:12.

Evidence: `reports/production/art-creature/mist-*`, `dawn-mist-before-after.png`. Technique: `dawn-ground-mist` (trial).
