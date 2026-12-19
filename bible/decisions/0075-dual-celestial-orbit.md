# ADR 0075: The moon travels the sun's orbit, opposite it, through the same light and scattering pass

Status: Proposed 2026-12-19. Candidate pending human visual approval; extends ADR 0074.

## Context

The Product Owner asked for one shared celestial orbit with dynamic moonlight. The existing runtime already shared most of it: one directional light switched to the moon when the sun intensity reached 0, and the scattering pass had a moon branch. An inspection found these gaps.

1. **Separate moon orbit.** The moon ran on its own great circle with a different inclination and transit hour. At 21:00 it stood at 28° in the east-north-east, at 00:00 at 62° in the north-east, at 03:00 at 51°. That is the "unrelated trajectory" the acceptance gate rejects.
2. **Three moon checks keyed on intensity.** The light, the shadow and the scattering each decided "is it the moon?" from a different intensity test.
3. **The image-based light followed the sun at night**, so the soft key came from below the horizon side.
4. **Night rays kept the warm day tint**, and only Forgotten Hollow had moon rays at all.
5. **One flat moon colour**, and colour keys misaligned with the arc (the palette's sunrise and sunset are at 6.8 and 18.8, the arc's at 6 and 18).
6. **A uniform blue night.** The night grade (0.42, luminance-only) turned every material the same blue-violet, while the moon (0.43) was too weak to give form.

## Decision

- `CelestialState` (renamed from `SolarOrbit` in `src/core/solar.ts`) is the single source. It carries local time, phase, the sun's and the moon's direction, azimuth, elevation, visibility, intensity and colour, twilight, ambient, the scattering intensity and `active` (`sun`, `moon` or `none`). Every consumer reads it; no other code decides which body is up.
- `moon.direction = sun.direction.clone().negate()`. The moon is exactly 180° from the sun on the same path, so at midnight it passes 5° south of the zenith like the noon sun. `active` comes from geometry (`sun.y > 0`, else `moon.y > 0`), so exactly one body can be up. Geographic preview also puts the moon opposite the sun; that is a simplification with no lunar phase.
- Moon visibility is `(1 − twilight) × smoothstep(0, fullElevation, moon.y)`. The sun's own horizon fade already reaches 0 at the horizon, so both lights are zero there: no step and never two shadows.
- Moon colour grades from `horizonColor` (lavender) to `color` (silver-white) with height. New palette colours: `moonlight_silver`, `moonlight_lavender`, `moonlight_indigo`, `moonlight_ice`.
- Habitats tune the moon with data only: `scene.atmosphere.moon {intensity, color, horizonColor, rays}`. Sakura (rays 1.4), Forest Glade, Forgotten Hollow (indigo), Coral Lagoon, Frostland (ice), Golden Oasis and Ember Valley set it; Crystal Cavern's existing `directSky:false` shelter blocks moonlight like sunlight. No shader is duplicated per habitat.
- Clouds scale both bodies' intensity and never touch their directions.
- The studio IBL yaw sweeps 180° from the sun's side to the moon's across twilight, continuously (under 8° per minute at the fastest).
- When there is no explicit location, the palette hour is remapped so the colour keys' sunrise and sunset land on the arc's horizon crossings (`artisticArc.palette`).
- The night grade keeps a share of each material's own colour (`nightGrade.chroma` 0.6, scaled by night so daytime is unchanged), strength 0.30, and the moon key is 0.55.
- Scattering reuses the one pass with the active direction. At night the tint is `moonTint × moon colour`, the strength is `moonlight` (0.5 of the profile, or the profile's own `moonlight`) × `moon.rays` × the moon's intensity × weather, 10–12 % of the day on Sakura. Below `atmosphericSunlight.minStrength` (0.06) the pass is skipped: at 0.067–0.080 Forgotten Hollow's shafts already lift the whole frame by only 0.1–0.2 of one 8-bit luma level, so weaker ones are not worth a full pass. Developer ray views bypass the floor. The floor hides night motes along with the shafts.
- The developer debugger draws the full 24 h orbit, the sun and the moon marker, and an arrow coloured by the active body. Its report adds the moon direction, azimuth, elevation, the opposition error, the active source and direction, light intensity and colour, scattering intensity and whether the pass drew.

## Trade-offs

- The night look changes for every habitat that has no light profile of its own (Sakura, Moonbell, Autumn, Coral, Frostveil, Sunbloom, the default forest). Daytime is unchanged.
- Drawn moon shafts cost the full pass, the same as by day (Sakura about 2.6 ms Medium, 6.4 ms High), for an effect that is very faint. Habitats with weak moon profiles fall below the floor and skip it.
- Lanterns use the existing `nightEmissive` ramp, which follows twilight; measured, they stand out about 9 % more at night than at noon.
- There is no lunar phase or moonrise offset: the moon is always full and always opposite the sun.
- The previous system's IBL night yaw could not be replayed for the before/after board.
