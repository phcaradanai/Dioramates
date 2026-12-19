# 07 · Lighting, Camera and Environment

Light is the cheapest way to make a small world feel warm. The rig is simple, fully data-driven and shared by the
Studio and the desktop window.

## Lighting rules

- **One warm key, soft everything else.** A directional sun (casting soft shadows), a gentle fill light, a
  hemisphere light and a soft environment reflection. No harsh or coloured spotlights.
- **The sun orbits in world space.** East is +X and north is −Z. The sun rises in the east, reaches its highest elevation near midday and sets in the west. Camera movement and habitat changes leave the light direction in place.
- **Time keys define the palette.** They interpolate the sky, lighting colors, ambient levels and exposure. The continuous orbit supplies the actual direction and gates the direct light at the horizon.
- **Live local time is the default.** Daylight follows system time on startup and resume. Keep accelerated and fixed modes for previews. A developer can supply latitude and longitude for a geographic orbit during review.
- **The moon shares the sun's orbit, opposite it.** The moon direction is the exact negation of the sun direction
  (ADR 0075). It rises in the east as the sun sets, passes about 5° south of the zenith at midnight and sets in the west
  at dawn, on the path the noon sun takes. Both bodies are invisible directional sources: no sphere, dome, starfield or
  track is drawn in gameplay (the optional `sky` backdrop keeps its stars). One directional light, one shadow map and
  one scattering pass follow whichever body is above the horizon. Both lights are zero at the horizon, so they never
  cast two shadows and the hand-over has no step.
- **Night is moonlit, not black.** The moon is a real directional light: silver-white overhead, lavender near the
  horizon, strongest at midnight and about a sixth of the sun. A habitat can scale it, recolour it and set its shaft
  strength (`scene.atmosphere.moon`). The night grade draws lit colours toward a cool tint but keeps 60 % of each
  material's own colour, so the scene never becomes a uniform blue wash. **Emissive light stays warm**: the
  creature's bud, the fireflies, lanterns and glowing mushrooms read as the little lanterns of the scene.
- **Shadows are soft and grounded.** Soft shadow maps, a small contact shadow under the creature, and cloud
  shadows drifting over the tiles.

Atmospheric sunlight reuses the live sun shadow map. The shadow cast by foliage, branches, terrain and props controls the shafts, and scene depth stops the volume at the first opaque surface. The existing direct light creates the matching ground pools. The shared cloud field dims the light across the habitat. A depth-aware resolve limits the color lift to the scene’s original coverage on the desktop.

Each habitat can specify its scattering and particle profile. Crystal Cavern blocks direct sunlight, moonlight and scattering across the sheltered footprint. At night the same pass follows the moon with a cool tint at about a tenth of its day strength. Below a measured visibility floor (`atmosphericSunlight.minStrength`) the pass is skipped, so habitats with weak moon profiles cost no scattering at night; Sakura and Forgotten Hollow stay above the floor and show faint moonlit shafts. The connected-world overview follows the existing shadow budget, so the effect resumes in a shadow-enabled local view. The earlier Forest Glade ribbons are documented in [ADR 0062](decisions/0062-silken-sun-rays.md). The current [shadow-map trial](decisions/0073-shadow-map-atmospheric-sunlight.md) awaits human review.

<!-- bible:begin atmospheric-sunlight -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `atmosphericSunlight.connectedLimit.steps` | 20 |  |
| `atmosphericSunlight.connectedLimit.resolution` | 0.36 |  |
| `atmosphericSunlight.softness` | 0.063 |  |
| `atmosphericSunlight.edge` | 0.45 |  |
| `atmosphericSunlight.depthTolerance` | 0.16 |  |
| `atmosphericSunlight.weatherCutoff` | 0.76 |  |
| `atmosphericSunlight.daylightFade` | 0.55 |  |
| `atmosphericSunlight.middayStrength` | 0.36 |  |
| `atmosphericSunlight.canopyClearance` | 0.4 | Metres the sampling volume extends above the tallest measured object, so shafts start above the canopy |
| `atmosphericSunlight.groundFade` | 0.45 | Metres above the terrain over which scattering fades in |
| `atmosphericSunlight.topFade` | 0.9 | Metres below the volume top over which scattering fades out |
| `atmosphericSunlight.moonlight` | 0.5 | Default night scattering as a fraction of a profile's daytime strength (before the far dimmer moon intensity) |
| `atmosphericSunlight.moonTint` | #c9d6ff | Default cool tint of night rays and motes (replaces the warm daytime tint, then × moon colour) |
| `atmosphericSunlight.minStrength` | 0.06 | Below this volume intensity the shafts cannot be seen in the final frame, so the pass is skipped (developer ray views still draw them) |
| `atmosphericSunlight.windDrift` | 0.11 |  |
| `atmosphericSunlight.particleThreshold` | 0.025 |  |
| `atmosphericSunlight.particleSize` | 0.034 |  |

| Tier | Steps | Buffer scale | Particle fraction | Scene MSAA |
|---|---|---|---|---|
| `low` | 0 | 0 | 0 | 0 |
| `medium` | 14 | 0.33 | 0.4 | 4 |
| `high` | 32 | 0.5 | 1 | 4 |

| Scene | Strength | Density | Height (m) | Reach (m) | Tint | Motes | Mote tint | Moon | Direct sky |
|---|---|---|---|---|---|---|---|---|---|
| `forest-glade` | 0.54 | 0.85 | 1.95 | 4.2 | #ffe5b1 | 68 | #ffd191 | 0 | open |
| `sakura-retreat` | 0.48 | 0.77 | 2.15 | 4.1 | #ffe5ca | 34 | #ffdfba | 0 | open |
| `mossy-sanctuary` | 0.57 | 0.94 | 2.3 | 4.4 | #e3efb3 | 33 | #e7e7af | 0 | open |
| `autumn-hollow` | 0.47 | 0.82 | 2.1 | 4.1 | #ffcf86 | 33 | #ffd09b | 0 | open |
| `coral-lagoon` | 0.22 | 0.54 | 2 | 3.1 | #fff1d6 | 12 | #e9f4ee | 0 | open |
| `sunbloom-desert` | 0.26 | 0.6 | 1.9 | 3.7 | #ffd092 | 26 | #ffce92 | 0 | open |
| `golden-oasis` | 0.28 | 0.62 | 2.05 | 3.7 | #ffd894 | 22 | #ffe0a7 | 0 | open |
| `oasis-ruins-sanctuary` | 0.32 | 0.64 | 2.2 | 3.6 | #ffe1b0 | 23 | #ffdca5 | 0 | open |
| `frostveil-village` | 0.18 | 0.59 | 2 | 3.6 | #d2e8ff | 18 | #d2eeff | 0 | open |
| `frostland-kingdom` | 0.21 | 0.64 | 2.1 | 3.7 | #cce5ff | 20 | #d7eeff | 0 | open |
| `forgotten-hollow` | 0.07 | 0.61 | 1.8 | 3.6 | #b5c7ff | 0 | #bed0ff | 0.4 | open |
| `crystal-cavern` | 0 | 0 | 1.75 | 3.1 | #c9b5ff | 0 | #e7d8ff | 0 | blocked |
| `ember-valley` | 0.2 | 0.59 | 2.1 | 3.4 | #ffad83 | 12 | #ffb28c | 0 | open |
| `countryside-waterfall-village` | 0.38 | 0.72 | 2.15 | 4.5 | #ffe1ac | 26 | #ffdfa8 | 0 | open |
| `fantasy-tea-garden` | 0.35 | 0.71 | 1.95 | 4 | #ffe3bc | 24 | #ffe4bc | 0 | open |
| `pastel-french-garden` | 0.3 | 0.63 | 1.9 | 3.8 | #fff0ca | 22 | #ffefcf | 0 | open |
<!-- bible:end atmospheric-sunlight -->

<!-- bible:begin solar-orbit -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `solar.artisticArc.sunriseHour` | 6 | Local hour the artistic sun crosses the eastern horizon |
| `solar.artisticArc.sunsetHour` | 18 | Local hour it crosses the western horizon; solar noon is midway |
| `solar.artisticArc.peakElevation` | 85 | Elevation in degrees at solar noon, due south of the zenith |
| `solar.artisticArc.reference` | [[6,0],[7.5,22],[9,45],[10.5,68],[12,85],[13.5,68],[15,45],[16.5,22],[18,0]] | Artistic [hour, elevation°] targets the continuous arc must pass within the validator tolerance |
| `solar.artisticArc.tolerance` | 1.5 | Allowed degrees between the arc and each reference target |
| `solar.artisticArc.palette.sunrise` | 6.8 | Hour of the colour keys' sunrise |
| `solar.artisticArc.palette.sunset` | 18.8 | Hour of the colour keys' sunset |
| `solar.studioKeyFollow` | 1 | How far the image-based key softbox climbs toward a sun that is above it (0 = fixed elevation, 1 = with the sun) |
| `solar.studioKeyStep` | 5 | Degrees between re-bakes of the image-based key elevation |
| `solar.fullLightElevation` | 11 |  |
| `solar.twilightElevation` | -11 |  |
| `solar.shadowIntervalMs` | 40 |  |
| `solar.shadowChangeDegrees` | 0.12 |  |
| `solar.overcastFill` | 0.26 |  |
| `solar.moon.fullElevation` | 0.26 | Moon height (world-up component) at which its light reaches full strength |
| `solar.moon.intensity` | 0.55 | Direct moonlight intensity at full strength (the sun key is ~3) |
| `solar.moon.color` | moonlight_silver | Moonlight with the moon high: silver white / pale blue |
| `solar.moon.horizonColor` | moonlight_lavender | Moonlight with the moon low: cool lavender / soft indigo |
<!-- bible:end solar-orbit -->

<!-- bible:begin clock-time-keys -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `clock.mode` | local |  |
| `clock.cycleMinutes` | 18 |  |
| `clock.startHour` | 9.5 |  |
| `clock.fixedHour` | 13 |  |

| Hour | Label | Sun azimuth / elevation | Sun colour × intensity | Shadow | Hemisphere sky / ground × intensity | Sky top → bottom | Env | Exposure | Night |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Midnight | 234° / 48° | moon × 0.6 | 0.55 | hemi_night_sky / hemi_night_ground × 0.6 | sky_night_top → sky_night_bottom | 0.12 | 1.05 | 1 |
| 4.6 | Late night | 228° / 36° | moon × 0.6 | 0.55 | hemi_night_sky / hemi_night_ground × 0.6 | sky_night_top → sky_night_bottom | 0.12 | 1.05 | 1 |
| 5.8 | Blue hour | 200° / 6° | sun_dawn × 0.55 | 0.45 | hemi_dawn_sky / hemi_dawn_ground × 0.8 | sky_dawn_top → sky_dawn_bottom | 0.3 | 1.05 | 0.55 |
| 6.8 | Sunrise | 196° / 12° | sun_dawn × 2 | 0.82 | hemi_dawn_sky / hemi_dawn_ground × 0.55 | sky_dawn_top → sky_dawn_bottom | 0.28 | 1 | 0.12 |
| 9 | Morning | 214° / 44° | sun_day × 3.1 | 0.96 | hemi_day_sky / hemi_day_ground × 0.52 | sky_day_top → sky_day_bottom | 0.36 | 0.94 | 0 |
| 13 | Noon | 230° / 54° | sun_day × 3.3 | 0.96 | hemi_day_sky / hemi_day_ground × 0.52 | sky_day_top → sky_day_bottom | 0.38 | 0.94 | 0 |
| 16.5 | Afternoon | 246° / 36° | sun_warm × 3.05 | 0.88 | hemi_day_sky / hemi_day_ground × 0.58 | sky_day_top → sky_day_bottom | 0.36 | 1 | 0 |
| 18.4 | Golden hour | 256° / 14° | sun_golden × 2.5 | 0.82 | hemi_golden_sky / hemi_golden_ground × 0.55 | sky_golden_top → sky_golden_bottom | 0.3 | 1 | 0 |
| 19.6 | Dusk | 262° / 5° | sun_dusk × 0.9 | 0.5 | hemi_dusk_sky / hemi_dusk_ground × 0.8 | sky_dusk_top → sky_dusk_bottom | 0.32 | 1.03 | 0.55 |
| 20.8 | Evening | 242° / 30° | moon × 0.6 | 0.55 | hemi_night_sky / hemi_night_ground × 0.6 | sky_night_top → sky_night_bottom | 0.12 | 1.05 | 0.95 |
| 24 | Midnight | 234° / 48° | moon × 0.6 | 0.55 | hemi_night_sky / hemi_night_ground × 0.6 | sky_night_top → sky_night_bottom | 0.12 | 1.05 | 1 |
<!-- bible:end clock-time-keys -->

## Camera

The default view is a three-quarter diorama view tuned so that the tallest silhouettes sit at the back, the
creature is readable at the front and the whole scene sits comfortably in the corner window.

- **Presets** define yaw, pitch, field of view, zoom and target. The Studio and the desktop window share them.
- **Framing** (`diorama`, `cozy`, `creature`) chooses how tight the desktop camera sits; the player can zoom within
  a range and double-click to cycle framing.
- Presets should keep the slab edges and the backdrop framing the scene cleanly; avoid angles that show the
  underside or a lot of empty void.
- Adding a preset is *Save view as preset…* in the Studio after orbiting to the view you want.

<!-- bible:begin camera-presets -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Preset | Label | Yaw | Pitch | Fov | Zoom | Target |
|---|---|---|---|---|---|---|
| `hero` (default) | Hero 3/4 | 45° | 33° | 24° | 1 | [0, 0.3, 0] |
| `low` | Low & cosy | 38° | 18° | 26° | 0.92 | [0, 0.45, 0] |
| `top` | Top-down | 45° | 68° | 24° | 1 | [0, 0, 0] |
| `front` | Front | 0° | 24° | 24° | 1 | [0, 0.35, 0] |
| `side` | Side | 90° | 24° | 24° | 1 | [0, 0.35, 0] |
<!-- bible:end camera-presets -->

## Wind, grass and shadows

Wind has a prevailing direction, travelling gusts and local turbulence. Grass, trees, precipitation and pond
debris sample the same field, but respond at different strengths. Nearby creatures push low vegetation aside;
the trail springs back after they pass. Shadow settings keep soft edges without acne.

<!-- bible:begin wind-grass-shadows -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `toy.ink` | #512E48 |  |
| `toy.edge` | 0.56 |  |
| `toy.strength` | 0.86 |  |
| `toy.shade` | 0.32 |  |
| `toy.spawnGap` | 0.54 |  |
| `toy.dockLift` | 0.048 |  |
| `toy.glanceSeconds` | 1.15 |  |
| `toy.rustle` | 0.32 |  |
| `dayGrade.color` | #FFEBD4 | Warm tint the lit colours drift toward by day (luminance-normalised) |
| `dayGrade.strength` | 0.115 | 0 = no grade; the share of every daytime lit colour replaced by its luminance in the tint: lowers saturation and warms the whole world together |
| `wind.strength` | 0.55 | Steady breeze (drives base sway, rain tilt and leaf drift) |
| `wind.gustStrength` | 0.7 | Peak extra push of a gust crest |
| `wind.gustEvery` | [6, 14] | Seconds between gust events [min, max] |
| `wind.directionDeg` | 60 | Direction the wind blows towards; also the travel direction of the gust front |
| `wind.speed` | 1 | Cloud-shadow drift multiplier |
| `wind.front.wavelengthM` | 10 | Distance between gust-band crests along the wind (m). Larger than the diorama = one band at a time |
| `wind.front.speedMps` | 2.4 | Speed the band travels along the wind (m/s) |
| `wind.front.edge` | 0.3 | Band sharpness: the sine wave above this (0..1) becomes a gust, below it the air is calm |
| `wind.envelope.rise` | 2 | Seconds for a gust event to build up |
| `wind.envelope.fall` | 4 | Seconds for a gust event to die away |
| `wind.turbulence.amp` | 0.35 | Strength of the fast, spatially varying wobble |
| `wind.turbulence.freq` | 0.45 | Spatial frequency of the wobble (cycles per metre) |
| `wind.classes.grass.gain` | 4 | Multiplier on base sway + gust push |
| `wind.classes.grass.flutter` | 1.8 | Multiplier on the fast per-vertex flutter and the turbulence term |
| `wind.classes.grass.lag` | 0.5 | Metres the field is sampled upwind per metre of height: tips lag their roots, so the crown follows the trunk |
| `wind.classes.grass.jitter` | 0.6 | Metres of per-instance offset in where the front is sampled: neighbours catch the same gust a beat apart |
| `wind.classes.tree.gain` | 13 | Multiplier on base sway + gust push |
| `wind.classes.tree.flutter` | 5 | Multiplier on the fast per-vertex flutter and the turbulence term |
| `wind.classes.tree.lag` | 0.35 | Metres the field is sampled upwind per metre of height: tips lag their roots, so the crown follows the trunk |
| `wind.classes.tree.jitter` | 0.25 | Metres of per-instance offset in where the front is sampled: neighbours catch the same gust a beat apart |
| `grass.sway` | 1 |  |
| `grass.pushRadius` | 0.72 | Radius (m) over which a creature bends grass |
| `grass.pushStrength` | 0.5 | Bend target at the creature (0..1 of the maximum tilt) |
| `grass.pushIdle` | 0.35 | Bend target fraction at a standstill: a standing creature parts the grass gently instead of blasting a radial wake |
| `grass.pushWalkSpeed` | 0.4 | Speed (m/s) at which the lean fully follows the movement direction; slower speeds blend towards the parting |
| `grass.spring.k` | 15 | Spring stiffness (1/s²) pulling bent grass back upright |
| `grass.spring.c` | 5.6 | Damping (1/s). Slightly under critical: one soft overshoot, settled in about 2 s |
| `grass.spring.holdS` | 0.6 | Seconds a blade stays bent after the pusher leaves before the spring pulls it back (the visible trail) |
| `grass.spring.holdRate` | 0.22 | Fraction of the spring stiffness that acts during the hold: 1 = no hold, ~0.2 = a slow leak so the wake keeps its shape |
| `grass.spring.maxPushers` | 4 | Creatures that can bend grass at once |
| `grass.spring.window` | 64 | Largest bend-field edge in cells (the field covers the diorama footprint) |
| `grass.spring.cellM` | 0.125 | Bend-field cell size (m); grows if the diorama would need more than `window` cells |
| `grass.spring.hz` | 30 | Bend-field update rate |
| `grass.spring.angleDeg` | 65 | Maximum lean (deg) at full bend; wind and creature bend combined never tilt past it |
| `grass.look.shade` | 1.7 | Bend magnitude that reads as fully flattened (0 = no shading response) |
| `grass.look.crush` | 0.38 | Root darkening at full flatten: trampled grass shows crushed, shaded roots |
| `grass.look.sheen` | 0.05 | Tip lightening at full flatten: bent blades catch the light on their upper side |
| `shadows.radius` | 2.6 |  |
| `shadows.bias` | -0.0005 |  |
| `shadows.normalBias` | 0.025 |  |
| `shadows.extent` | 6 |  |
| `fill.color` | fill_cool | Palette key (preferred) or #rrggbb |
| `fill.intensity` | 0.35 |  |
| `fill.azimuth` | 40 |  |
| `fill.elevation` | 28 |  |
<!-- bible:end wind-grass-shadows -->

## Backdrops and the night grade

A backdrop is what sits behind the diorama: a sky, a gradient, or fully **transparent** (the desktop corner mode,
where the desktop shows through). The night grade is the tint the shader applies to lit colours.

<!-- bible:begin backdrops-grade -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Backdrop | Label | Mode | Top | Bottom |
|---|---|---|---|---|
| `sky` | Sky (time of day) | sky |  |  |
| `navy` | Navy (tile-art ref) | gradient | backdrop_navy_top | backdrop_navy_bottom |
| `pink` | Pink (mon-concepts ref) | gradient | backdrop_pink_top | backdrop_pink_bottom |
| `cream` | Cream studio | gradient | backdrop_cream_top | backdrop_cream_bottom |
| `transparent` | Transparent (desktop) | transparent |  |  |

| Setting | Value | Meaning |
|---|---|---|
| `nightGrade.color` | night_grade | Moonlight tint the lit colours drift toward at night (luminance-normalised) |
| `nightGrade.strength` | 0.3 | 0 = no grade; 1 = fully monochrome tint at full night |
| `nightGrade.chroma` | 0.6 | Share of each lit colour's own hue kept inside the night grade (ADR 0075: no uniform blue wash; 0 = luminance-only). Applied with the night, so daytime is unchanged; a habitat light profile's gradeChroma overrides it |
<!-- bible:end backdrops-grade -->

## Weather, surface interaction and environmental memory

Weather, season and surfaces are separate states. A transition changes light, wind and precipitation first;
exposed surfaces then accumulate water or snow and sheltered ground reacts less. Mud needs absorbent soil;
puddles need low ground. Pooling and snow depth do not jump when the weather changes. Exposed leaves and
sakura petals land and remain; wind and contacts move existing deposits rather than spawning new piles.

Steps, landings and resting contacts use the creature's world position, scale and movement. The contacted
surface decides whether to bend grass, scatter dry dust, displace leaves, compress snow, splash a puddle or
leave a damp track. Rain strikes the highest exposed receiver. Soil, canopies, hard objects and water do
not share the same effect. Surface sounds follow the same events and have their own gain and mute.

The weather solver uses bounded tile-local cells and sweeps a shared world grid at a fixed rate. Transfers
cross connected, near-level seams, not voids. The save retains quantized wetness and deposits with the tile
instance and local orientation; turns and moves preserve that tile's material, deletion does not leave
detached state behind. The save retains a bounded set of branded ground marks until they fade; it never stores
flying particles or transitory ripples. Authored starting deposits are used when a world has no surface save.

Puddles outlast the rain that made them. Rain rings start at individual impacts and are weaker than rings
from a creature at the bank. Leaves and petals that reach the pond float; litter on the ground can be picked
back up by a gust or a landing. Snow gathers on exposed ground and the tops of plants, while fresh snowfall
softens footprints and warmth melts the cover into wet ground.

<!-- bible:begin reactive-surfaces -->
> Generated from `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `weather.transition` | 2.5 | Seconds for the precipitation and seasonal envelope to ease toward a new state |
| `weather.density` | 320 |  |
| `weather.rainSpeed` | 7.5 |  |
| `weather.snowSpeed` | 0.9 |  |
| `weather.height` | 1.5 | Emission height above the tallest object (m) |
| `weather.rainColor` | water_shallow | Palette key (preferred) or #rrggbb |
| `weather.snowColor` | water_foam | Palette key (preferred) or #rrggbb |
| `weather.overcastColor` | fill_cool | Palette key (preferred) or #rrggbb |
| `weather.overcast` | 0.44 |  |
| `weather.temperature.curve.spring` | 11 |  |
| `weather.temperature.curve.summer` | 22 |  |
| `weather.temperature.curve.autumn` | 8 |  |
| `weather.temperature.curve.winter` | -3 |  |
| `weather.temperature.dayAmp` | 4 | Day/night swing (±°C), warmest at 15:00 |
| `weather.drying.seconds` | 90 | How long the explicit "drying" phase lasts after rain or snow stops |
| `weather.cycle` | [{"season":"summer","mode":"clear","intensity":0,"seconds":110},{"season":"summer","mode":"rain","intensity":0.78,"seconds":52},{"season":"autumn","mode":"clear","intensity":0,"seconds":145},{"season":"winter","mode":"snow","intensity":0.82,"seconds":82},{"season":"winter","mode":"clear","intensity":0,"seconds":45},{"season":"spring","mode":"rain","intensity":0.48,"seconds":46},{"season":"spring","mode":"clear","intensity":0,"seconds":130}] |  |
| `surfaces.hz` | 8 | Fixed surface simulation ticks per second |
| `surfaces.wetting` | 0.115 |  |
| `surfaces.evaporation` | 0.019 |  |
| `surfaces.pooling` | 0.02 |  |
| `surfaces.draining` | 0.019 |  |
| `surfaces.puddleThreshold` | 0.23 |  |
| `surfaces.snowfall` | 0.044 |  |
| `surfaces.melt` | 0.011 |  |
| `surfaces.snowDepth` | 0.115 | Maximum packed depth (m) |
| `surfaces.leafDeposit` | 0.24 |  |
| `surfaces.leafDecay` | 0.0012 |  |
| `surfaces.leafDrift` | 0.022 |  |
| `surfaces.recovery` | 0.045 |  |
| `surfaces.grassRecovery` | 1.4 |  |
| `surfaces.trackLife` | 48 |  |
| `surfaces.shelter` | 0.88 |  |
| `surfaces.canopyRadius` | 0.27 | Relative canopy coverage radius (0.27 matches the canopy geometry) |
| `surfaces.contacts.carry` | 0.66 |  |
| `surfaces.contacts.dry` | 0.14 |  |
| `surfaces.contacts.deform` | 0.44 |  |
| `surfaces.contacts.scatter` | 0.55 |  |
| `surfaces.contacts.volume` | 0.2 |  |
| `surfaces.contacts.mute` | true |  |
| `surfaces.initial` | [{"tile":"amber_maple_grove","cell":5,"kind":"leaves","amount":0.36},{"tile":"amber_maple_grove","cell":6,"kind":"leaves","amount":0.42},{"tile":"amber_maple_grove","cell":9,"kind":"leaves","amount":0.32},{"tile":"amber_maple_grove","cell":10,"kind":"leaves","amount":0.4},{"tile":"amber_maple_grove","cell":13,"kind":"leaves","amount":0.22},{"tile":"amber_maple_grove","cell":14,"kind":"leaves","amount":0.28},{"tile":"autumn_woodland","cell":5,"kind":"leaves","amount":0.34},{"tile":"autumn_woodland","cell":6,"kind":"leaves","amount":0.38},{"tile":"autumn_woodland","cell":9,"kind":"leaves","amount":0.3},{"tile":"autumn_woodland","cell":10,"kind":"leaves","amount":0.34},{"tile":"autumn_woodland","cell":13,"kind":"leaves","amount":0.24},{"tile":"autumn_woodland","cell":14,"kind":"leaves","amount":0.28},{"tile":"leaf_meadow","cell":5,"kind":"leaves","amount":0.24},{"tile":"leaf_meadow","cell":6,"kind":"leaves","amount":0.28},{"tile":"leaf_meadow","cell":9,"kind":"leaves","amount":0.26},{"tile":"leaf_meadow","cell":10,"kind":"leaves","amount":0.3},{"tile":"leaf_meadow","cell":13,"kind":"leaves","amount":0.2},{"tile":"leaf_meadow","cell":14,"kind":"leaves","amount":0.22},{"tile":"leaf_meadow","cell":1,"kind":"leaves","amount":0.18},{"tile":"leaf_meadow","cell":4,"kind":"leaves","amount":0.18},{"tile":"pumpkin_patch","cell":11,"kind":"leaves","amount":0.24},{"tile":"pumpkin_patch","cell":14,"kind":"leaves","amount":0.3},{"tile":"pumpkin_patch","cell":15,"kind":"leaves","amount":0.2},{"tile":"pumpkin_patch","cell":8,"kind":"leaves","amount":0.14},{"tile":"acorn_garden","cell":5,"kind":"leaves","amount":0.3},{"tile":"acorn_garden","cell":6,"kind":"leaves","amount":0.34},{"tile":"acorn_garden","cell":9,"kind":"leaves","amount":0.28},{"tile":"acorn_garden","cell":10,"kind":"leaves","amount":0.32},{"tile":"acorn_garden","cell":13,"kind":"leaves","amount":0.24},{"tile":"acorn_garden","cell":14,"kind":"leaves","amount":0.26},{"tile":"hollow_log_retreat","cell":9,"kind":"leaves","amount":0.34},{"tile":"hollow_log_retreat","cell":10,"kind":"leaves","amount":0.32},{"tile":"hollow_log_retreat","cell":13,"kind":"leaves","amount":0.28},{"tile":"hollow_log_retreat","cell":14,"kind":"leaves","amount":0.26},{"tile":"hollow_log_retreat","cell":6,"kind":"leaves","amount":0.2},{"tile":"woodland_crossing","cell":4,"kind":"leaves","amount":0.22},{"tile":"woodland_crossing","cell":8,"kind":"leaves","amount":0.2},{"tile":"woodland_crossing","cell":7,"kind":"leaves","amount":0.2},{"tile":"woodland_crossing","cell":11,"kind":"leaves","amount":0.18},{"tile":"woodland_crossing","cell":12,"kind":"leaves","amount":0.14},{"tile":"woodland_crossing","cell":0,"kind":"leaves","amount":0.14},{"tile":"golden_spring","cell":0,"kind":"leaves","amount":0.2},{"tile":"golden_spring","cell":3,"kind":"leaves","amount":0.22},{"tile":"golden_spring","cell":12,"kind":"leaves","amount":0.18},{"tile":"golden_spring","cell":15,"kind":"leaves","amount":0.2},{"tile":"golden_spring","cell":8,"kind":"leaves","amount":0.14},{"tile":"amber_pond","cell":12,"kind":"leaves","amount":0.2},{"tile":"amber_pond","cell":15,"kind":"leaves","amount":0.22},{"tile":"amber_pond","cell":0,"kind":"leaves","amount":0.14},{"tile":"amber_pond","cell":3,"kind":"leaves","amount":0.14},{"tile":"frost_grove","cell":0,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":1,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":2,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":3,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":4,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":5,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":6,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":7,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":8,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":9,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":10,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":11,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":12,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":13,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":14,"kind":"snow","amount":0.68},{"tile":"frost_grove","cell":15,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":0,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":1,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":2,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":3,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":4,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":5,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":6,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":7,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":8,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":9,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":10,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":11,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":12,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":13,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":14,"kind":"snow","amount":0.68},{"tile":"crystal_cliff","cell":15,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":0,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":1,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":2,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":3,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":4,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":5,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":6,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":7,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":8,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":9,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":10,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":11,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":12,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":13,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":14,"kind":"snow","amount":0.68},{"tile":"frozen_willow","cell":15,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":0,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":1,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":2,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":3,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":4,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":5,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":6,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":7,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":8,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":9,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":10,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":11,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":12,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":13,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":14,"kind":"snow","amount":0.68},{"tile":"alpine_cottage","cell":15,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":0,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":1,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":2,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":3,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":4,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":5,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":6,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":7,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":8,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":9,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":10,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":11,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":12,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":13,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":14,"kind":"snow","amount":0.68},{"tile":"snow_plaza","cell":15,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":0,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":1,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":2,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":3,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":4,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":5,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":6,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":7,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":8,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":9,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":10,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":11,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":12,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":13,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":14,"kind":"snow","amount":0.68},{"tile":"snowy_slope","cell":15,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":0,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":1,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":2,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":3,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":4,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":7,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":8,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":11,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":12,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":13,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":14,"kind":"snow","amount":0.68},{"tile":"frost_lake","cell":15,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":0,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":1,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":2,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":3,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":4,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":5,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":6,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":7,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":8,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":9,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":10,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":11,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":12,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":13,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":14,"kind":"snow","amount":0.68},{"tile":"warm_hearth","cell":15,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":0,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":1,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":2,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":3,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":4,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":5,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":6,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":7,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":8,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":9,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":10,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":11,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":12,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":13,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":14,"kind":"snow","amount":0.68},{"tile":"igloo_retreat","cell":15,"kind":"snow","amount":0.68}] |  |
| `surfaces.profiles.g.kind` | grass |  |
| `surfaces.profiles.g.retention` | 0.35 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.g.softness` | 0.42 | How much a contact may deform and mark this ground |
| `surfaces.profiles.g.snowGrip` | 1 | How readily falling snow settles on this surface |
| `surfaces.profiles.g.porosity` | 0.78 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.p.kind` | stone |  |
| `surfaces.profiles.p.retention` | 0.19 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.p.softness` | 0.08 | How much a contact may deform and mark this ground |
| `surfaces.profiles.p.snowGrip` | 0.66 | How readily falling snow settles on this surface |
| `surfaces.profiles.p.porosity` | 0.22 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.s.kind` | soil |  |
| `surfaces.profiles.s.retention` | 0.9 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.s.softness` | 0.88 | How much a contact may deform and mark this ground |
| `surfaces.profiles.s.snowGrip` | 0.88 | How readily falling snow settles on this surface |
| `surfaces.profiles.s.porosity` | 0.92 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.w.kind` | water |  |
| `surfaces.profiles.w.retention` | 0 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.w.softness` | 0 | How much a contact may deform and mark this ground |
| `surfaces.profiles.w.snowGrip` | 0 | How readily falling snow settles on this surface |
| `surfaces.profiles.w.porosity` | 0 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.a.kind` | sand |  |
| `surfaces.profiles.a.retention` | 0.18 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.a.softness` | 0.64 | How much a contact may deform and mark this ground |
| `surfaces.profiles.a.snowGrip` | 0.45 | How readily falling snow settles on this surface |
| `surfaces.profiles.a.porosity` | 0.58 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.n.kind` | stone |  |
| `surfaces.profiles.n.retention` | 0.08 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.n.softness` | 0.55 | How much a contact may deform and mark this ground |
| `surfaces.profiles.n.snowGrip` | 0.95 | How readily falling snow settles on this surface |
| `surfaces.profiles.n.porosity` | 0.12 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.profiles.d.kind` | sand |  |
| `surfaces.profiles.d.retention` | 0.07 | Depression capacity: share of maximum puddle coverage a surface cell can hold |
| `surfaces.profiles.d.softness` | 0.72 | How much a contact may deform and mark this ground |
| `surfaces.profiles.d.snowGrip` | 0.48 | How readily falling snow settles on this surface |
| `surfaces.profiles.d.porosity` | 0.62 | How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark) |
| `surfaces.puddleDecay` | 0.0042 | Slow loss of standing water per second at 1x sun; puddles outlive the fast surface wetness |
| `surfaces.refill` | 0.045 | Snowfall refill of a footprint per second at full snowfall and full sky |
| `surfaces.layerBand` | 0.125 | Largest vertical gap (m) between a contact and a surface cell for the contact to stamp it; keeps stacked levels apart |
| `surfaces.rippleLayers` | [0.25, 0.5, 0.75] | Rain intensities at which the 2nd, 3rd and 4th ripple layers switch on (the 1st is on in any rain) |
| `surfaces.freezing` | 0 | Temperature (°C) below which snow does not melt |
| `surfaces.meltRange` | 8 | Degrees above freezing at which snow melts at the authored `melt` rate |
| `surfaces.splashGap` | [0.16, 0.05] | Seconds between ground rain splashes at the lightest and at the heaviest rain: impact rate follows intensity |
| `surfaces.look.dampDark` | 0.52 | Albedo lost to wetness on a fully porous surface |
| `surfaces.look.gloss` | 0.34 | Lowest roughness a damp (not flooded) surface reaches: wet reads as sheen, never as plastic |
| `surfaces.look.rippleStrength` | 0.45 | Normal tilt of rain ripples inside puddles |
| `surfaces.look.snowNormal` | 0.9 | Strength of the snow-thickness normal |
| `surfaces.look.snowShade` | 0.2 | How much thin snow shows the ground and thick snow cools in its shadows |
| `surfaces.look.slopeCut` | [0.5, 0.86] | Surface up-normal range over which accumulation fades out on steep faces [none, full] |
| `surfaces.look.puddleTint` | 0.28 | Brightness of the standing-water tint (a scale on the water shallow colour): a dark tint reads as depth next to merely wet ground |
| `surfaces.look.puddleMix` | 0.85 | How completely a full puddle replaces the ground colour |
| `surfaces.look.puddleEdge` | 0.05 | Depth band above the threshold over which the puddle edge fades in: small = ragged puddle, large = clean sheet |
| `surfaces.look.puddleRough` | 0.14 | Roughness of a full puddle (low = the sky reflects in it) |
| `surfaces.look.trackScale` | 1 | Size of a wet or muddy footprint glyph against the true contact radius, so prints stay readable at diorama scale |
| `surfaces.look.trackOpacity` | 0.4 | Opacity of a bare-soil, wet or muddy footprint glyph (snow prints keep snowTrackOpacity): low values keep resting spots from reading as a dark mud disc |
| `surfaces.look.snowTrackScale` | 3.2 | Size of a snow footprint glyph against its (landing-compressed) contact radius, so prints read at diorama scale |
| `surfaces.look.snowTrackPit` | 0.72 | Darkness of the blue-shaded pit inside a snow footprint |
| `surfaces.look.snowTrackMound` | 0.8 | How much brighter than the surrounding cover the displaced snow rim reads on its lit flank |
| `surfaces.look.snowTrackOpacity` | 0.82 | Opacity of the displaced snow rim around a footprint |
| `surfaces.look.snowCatch` | [0.3, 0.8] | Surface up-normal range over which objects start to hold snow [first flecks, holds a full cap]: low values cover curved tops early, steep sides never |
| `surfaces.look.snowBlue` | 0.28 | Cool blue cast of snow on the shaded, tilted side of an object against its lit, flat top |
| `surfaces.look.snowBury` | 0.11 | Height (m) of grass blade bases buried under a full snow sheet |
| `surfaces.look.snowTip` | 0.75 | How much of a grass tuft tip and stem top is dusted white once the snow sheet is thick |
<!-- bible:end reactive-surfaces -->

## Checking a lighting change

1. Scrub the hour in the Studio and look at dawn, midday, golden hour, dusk and night.
2. Check forms still read in the shadow side and the flat-ink silhouette still works.
3. Capture the scene at day, golden hour and night for the candidate; the Review workspace's *Scene set* freezes the
   clock at fixed hours so shots are comparable.
4. Check that no colour in the sky, sun or hemisphere is a literal hex: keys only.
