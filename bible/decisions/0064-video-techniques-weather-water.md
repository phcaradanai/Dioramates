# ADR 0064: Techniques from three learning videos: storm, rainbow, moving lake (and why not the fluffy trees)

Status: Proposed 2026-12-18 · Pending Human Art Approval

The owner asked to use three videos from `game-learning/technic` in the game: V48 (seven weather effects), V36 (moving water lake) and V62 (fluffy trees).

**V48, weather.** The game already had slanted rain, splashes, puddle ripples, settling snow and wind. Added, for the Forest Glade only (`scene.atmosphere.weather`):
- Lightning in heavy rain: a whole-scene exposure flicker.
- Thunder a beat later: a synthesized rumble that only plays when sound is on, and a new `thunder` stimulus with a shared `startle_thunder` reaction (awake friends jump and look up).
- Rain mist: `mist.rain`, reusing the ADR 0063 mist.
- A rainbow after a real shower in daylight: one half-ring, normal alpha, no depth write.

All of it is driven by a pure seeded `WeatherMoments`. Hail and heat shimmer were not built.

**V36, water.** An opt-in drifting cell-outline layer in the existing water shader (`scene.atmosphere.water.drift`), plus the Glade switching on the existing caustics and reflection sheen.

**V62, trees.** Not applied. Its technique grows new trees from crown lobes; it was already recorded as `crown-lobe-foliage-cloud: rejected` under the mandatory owner-tree policy (no generated or remodelled trees). The Glade's owner Sakura already has rounded lobe crowns. A shading-only variant on owner trees would change owner art; the owner decided on 2026-12-18 to leave the trees exactly as they are (no preview).

Evidence: `reports/production/art-creature/{pond,storm,shower,rainbow}-*`, `weather-water-before-after.png`. Techniques: `storm-flash-and-rainbow`, `moving-lake-cells` (trial).
