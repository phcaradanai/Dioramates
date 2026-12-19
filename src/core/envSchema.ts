/**
 * Environment sub-schemas owned by the P03 living-environment packages (wind field, grass bend field).
 * `schema.ts` only imports them, so the work packages never edit the same schema block.
 * Every default equals the value shipped in content/environment.json: older candidates without these keys still parse.
 * Only erasable TypeScript syntax here (runs directly under Node type-stripping).
 */
import { z } from 'zod';

const Vec2 = z.tuple([z.number(), z.number()]);

/** How one plant class answers the shared wind field. Trees and grass read the SAME gust; only the response differs. */
export const WindClass = z.object({
  gain: z.number().min(0).describe('Multiplier on base sway + gust push'),
  flutter: z.number().min(0).describe('Multiplier on the fast per-vertex flutter and the turbulence term'),
  lag: z.number().min(0).describe('Metres the field is sampled upwind per metre of height: tips lag their roots, so the crown follows the trunk'),
  jitter: z.number().min(0).describe('Metres of per-instance offset in where the front is sampled: neighbours catch the same gust a beat apart'),
});

export const WindDef = z.object({
  strength: z.number().describe('Steady breeze (drives base sway, rain tilt and leaf drift)'),
  gustStrength: z.number().describe('Peak extra push of a gust crest'),
  gustEvery: Vec2.describe('Seconds between gust events [min, max]'),
  directionDeg: z.number().describe('Direction the wind blows towards; also the travel direction of the gust front'),
  speed: z.number().describe('Cloud-shadow drift multiplier'),
  front: z
    .object({
      wavelengthM: z.number().min(1).describe('Distance between gust-band crests along the wind (m). Larger than the diorama = one band at a time'),
      speedMps: z.number().min(0).describe('Speed the band travels along the wind (m/s)'),
      edge: z.number().min(0).max(0.95).describe('Band sharpness: the sine wave above this (0..1) becomes a gust, below it the air is calm'),
    })
    .default({ wavelengthM: 10, speedMps: 2.4, edge: 0.3 })
    .describe('The travelling gust front. One field drives trees, grass, flowers, leaves, rain and snow'),
  envelope: z
    .object({
      rise: z.number().min(0.05).describe('Seconds for a gust event to build up'),
      fall: z.number().min(0.05).describe('Seconds for a gust event to die away'),
    })
    .default({ rise: 1.6, fall: 3.2 })
    .describe('Time envelope of one gust event. The band is only felt while the envelope is up'),
  turbulence: z
    .object({
      amp: z.number().min(0).describe('Strength of the fast, spatially varying wobble'),
      freq: z.number().min(0).describe('Spatial frequency of the wobble (cycles per metre)'),
    })
    .default({ amp: 0.35, freq: 0.45 })
    .describe('Two summed sine octaves of small-scale turbulence on top of the front'),
  classes: z
    .object({
      grass: WindClass.describe('Grass, flowers, reeds: fast, short, little lag'),
      tree: WindClass.describe('Trees and bushes: slow, tall, tips lag the trunk'),
    })
    .default({
      grass: { gain: 1, flutter: 1, lag: 0, jitter: 0.5 },
      tree: { gain: 1, flutter: 1, lag: 0.35, jitter: 0.3 },
    })
    .describe('Per-class response. A plant is "grass" when its authored sway speed is fast, "tree" when it is slow, blended between'),
});

export const GrassDef = z.object({
  sway: z.number(),
  pushRadius: z.number().describe('Radius (m) over which a creature bends grass'),
  pushStrength: z.number().describe('Bend target at the creature (0..1 of the maximum tilt)'),
  pushIdle: z.number().min(0).max(1).default(0.35)
    .describe('Bend target fraction at a standstill: a standing creature parts the grass gently instead of blasting a radial wake'),
  pushWalkSpeed: z.number().min(0.05).default(0.4)
    .describe('Speed (m/s) at which the lean fully follows the movement direction; slower speeds blend towards the parting'),
  spring: z
    .object({
      k: z.number().min(0.1).describe('Spring stiffness (1/s²) pulling bent grass back upright'),
      c: z.number().min(0).describe('Damping (1/s). Slightly under critical: one soft overshoot, settled in about 2 s'),
      holdS: z.number().min(0).default(0).describe('Seconds a blade stays bent after the pusher leaves before the spring pulls it back (the visible trail)'),
      holdRate: z.number().min(0).max(1).default(1).describe('Fraction of the spring stiffness that acts during the hold: 1 = no hold, ~0.2 = a slow leak so the wake keeps its shape'),
      maxPushers: z.number().int().min(1).max(8).describe('Creatures that can bend grass at once'),
      window: z.number().int().min(8).max(64).describe('Largest bend-field edge in cells (the field covers the diorama footprint)'),
      cellM: z.number().min(0.05).describe('Bend-field cell size (m); grows if the diorama would need more than `window` cells'),
      hz: z.number().min(5).max(60).describe('Bend-field update rate'),
      angleDeg: z.number().min(0).max(89).describe('Maximum lean (deg) at full bend; wind and creature bend combined never tilt past it'),
    })
    .default({ k: 22, c: 4.2, holdS: 0, holdRate: 1, maxPushers: 4, window: 64, cellM: 0.125, hz: 30, angleDeg: 65 })
    .describe('Damped-spring recovery of grass bent by creatures'),
  look: z
    .object({
      shade: z.number().min(0).default(0).describe('Bend magnitude that reads as fully flattened (0 = no shading response)'),
      crush: z.number().min(0).max(1).default(0).describe('Root darkening at full flatten: trampled grass shows crushed, shaded roots'),
      sheen: z.number().min(0).default(0).describe('Tip lightening at full flatten: bent blades catch the light on their upper side'),
    })
    .default({ shade: 0, crush: 0, sheen: 0 })
    .describe('How bent grass shades, so a wake is a colour wedge, not just a displacement'),
});

export type WindDefT = z.infer<typeof WindDef>;
export type GrassDefT = z.infer<typeof GrassDef>;
export type WindClassT = z.infer<typeof WindClass>;

// ───────────────────────────── P03 ground weather (WP3): temperature, drying, puddle persistence, snow refill

const Unit = z.number().min(0).max(1);
/** Most particles a leaf or petal pool is built for; `cap` picks how many of them may be alive. */
export const MAX_LITTER_POOL = 256;
const Rate = z.number().min(0).max(5);

export const TEMPERATURE_DEFAULT = {
  curve: { spring: 11, summer: 22, autumn: 8, winter: -3 },
  dayAmp: 4,
} as const;
export const DRYING_DEFAULT = { seconds: 90 } as const;

/** Keys WP3 adds to `environment.weather`. Defaults equal the shipped content, so older candidates still parse. */
export const GroundWeatherSchema = z.object({
  temperature: z
    .object({
      curve: z.object({ spring: z.number(), summer: z.number(), autumn: z.number(), winter: z.number() }).describe('Air temperature (°C) by season; blended with the season weights'),
      dayAmp: z.number().min(0).describe('Day/night swing (±°C), warmest at 15:00'),
    })
    .default({ curve: { ...TEMPERATURE_DEFAULT.curve }, dayAmp: TEMPERATURE_DEFAULT.dayAmp })
    .describe('Drives melt speed and evaporation; it never starts or stops precipitation (the cycle does)'),
  drying: z
    .object({ seconds: z.number().min(1).describe('How long the explicit "drying" phase lasts after rain or snow stops') })
    .default({ seconds: DRYING_DEFAULT.seconds })
    .describe('The phase between "precipitation stopped" and "clear": the sky is dry, surfaces are not yet'),
});

export const GROUND_SURFACE_DEFAULT = {
  puddleDecay: 0.0042,
  refill: 0.045,
  layerBand: 0.125,
  rippleLayers: [0.25, 0.5, 0.75] as [number, number, number],
  freezing: 0,
  meltRange: 8,
  splashGap: [0.16, 0.05] as [number, number],
  look: {
    dampDark: 0.52, gloss: 0.34, rippleStrength: 0.45, snowNormal: 0.9, snowShade: 0.2, slopeCut: [0.5, 0.86] as [number, number],
    puddleTint: 0.28, puddleMix: 0.85, puddleEdge: 0.05, puddleRough: 0.14, trackScale: 2.0, trackOpacity: 1,
    snowTrackScale: 3.2, snowTrackPit: 0.72, snowTrackMound: 0.8, snowTrackOpacity: 0.82,
    snowCatch: [0.3, 0.8] as [number, number], snowBlue: 0.28, snowBury: 0.11, snowTip: 0.75,
  },
};

/** Keys WP3 adds to `environment.surfaces` (per-profile `porosity` is declared next to the profile). */
export const GroundSurfaceSchema = z.object({
  puddleDecay: Rate.default(GROUND_SURFACE_DEFAULT.puddleDecay).describe('Slow loss of standing water per second at 1x sun; puddles outlive the fast surface wetness'),
  refill: Rate.default(GROUND_SURFACE_DEFAULT.refill).describe('Snowfall refill of a footprint per second at full snowfall and full sky'),
  layerBand: z.number().positive().default(GROUND_SURFACE_DEFAULT.layerBand)
    .describe('Largest vertical gap (m) between a contact and a surface cell for the contact to stamp it; keeps stacked levels apart'),
  rippleLayers: z.tuple([Unit, Unit, Unit]).default(GROUND_SURFACE_DEFAULT.rippleLayers)
    .describe('Rain intensities at which the 2nd, 3rd and 4th ripple layers switch on (the 1st is on in any rain)'),
  freezing: z.number().default(GROUND_SURFACE_DEFAULT.freezing).describe('Temperature (°C) below which snow does not melt'),
  meltRange: z.number().positive().default(GROUND_SURFACE_DEFAULT.meltRange).describe('Degrees above freezing at which snow melts at the authored `melt` rate'),
  splashGap: z.tuple([z.number().positive(), z.number().positive()]).default(GROUND_SURFACE_DEFAULT.splashGap)
    .describe('Seconds between ground rain splashes at the lightest and at the heaviest rain: impact rate follows intensity'),
  look: z
    .object({
      dampDark: Unit.describe('Albedo lost to wetness on a fully porous surface'),
      gloss: Unit.describe('Lowest roughness a damp (not flooded) surface reaches: wet reads as sheen, never as plastic'),
      rippleStrength: z.number().min(0).max(1).describe('Normal tilt of rain ripples inside puddles'),
      snowNormal: z.number().min(0).max(4).describe('Strength of the snow-thickness normal'),
      snowShade: Unit.describe('How much thin snow shows the ground and thick snow cools in its shadows'),
      slopeCut: z.tuple([Unit, Unit]).describe('Surface up-normal range over which accumulation fades out on steep faces [none, full]'),
      puddleTint: Unit.describe('Brightness of the standing-water tint (a scale on the water shallow colour): a dark tint reads as depth next to merely wet ground'),
      puddleMix: Unit.describe('How completely a full puddle replaces the ground colour'),
      puddleEdge: z.number().min(0.01).max(0.3).describe('Depth band above the threshold over which the puddle edge fades in: small = ragged puddle, large = clean sheet'),
      puddleRough: Unit.describe('Roughness of a full puddle (low = the sky reflects in it)'),
      trackScale: z.number().min(0.5).max(8).describe('Size of a wet or muddy footprint glyph against the true contact radius, so prints stay readable at diorama scale'),
      trackOpacity: Unit.default(1).describe('Opacity of a bare-soil, wet or muddy footprint glyph (snow prints keep snowTrackOpacity): low values keep resting spots from reading as a dark mud disc'),
      snowTrackScale: z.number().min(0.5).max(8).describe('Size of a snow footprint glyph against its (landing-compressed) contact radius, so prints read at diorama scale'),
      snowTrackPit: Unit.describe('Darkness of the blue-shaded pit inside a snow footprint'),
      snowTrackMound: Unit.describe('How much brighter than the surrounding cover the displaced snow rim reads on its lit flank'),
      snowTrackOpacity: Unit.describe('Opacity of the displaced snow rim around a footprint'),
      snowCatch: z.tuple([Unit, Unit]).describe('Surface up-normal range over which objects start to hold snow [first flecks, holds a full cap]: low values cover curved tops early, steep sides never'),
      snowBlue: Unit.describe('Cool blue cast of snow on the shaded, tilted side of an object against its lit, flat top'),
      snowBury: z.number().min(0).max(0.4).describe('Height (m) of grass blade bases buried under a full snow sheet'),
      snowTip: Unit.describe('How much of a grass tuft tip and stem top is dusted white once the snow sheet is thick'),
    })
    .default(GROUND_SURFACE_DEFAULT.look),
});

// ───────────────────────────────────────────────────────────── WP4: leaves, petals, snow on foliage

export const LEAF_LITTER_DEFAULT = {
  cap: 90,
  size: 3.4,
  drag: 2.4,
  tumble: 1,
  updraft: 0.55,
  gustCarry: 6,
  detachThreshold: 0.35,
  detachBurst: 14,
  liftThreshold: 0.55,
  liftPerSecond: 6,
  liftTake: 0.1,
  settledDark: 0.22,
  settledDesat: 0.35,
} as const;

/** Keys WP4 adds to `environment.vfx.leaves` (cap and the wind coupling of the falling leaf). Defaults equal the shipped content. */
export const LeafLitterSchema = z.object({
  cap: z.number().int().min(8).max(MAX_LITTER_POOL).default(LEAF_LITTER_DEFAULT.cap).describe('Most leaves in the air or resting on the ground as a particle at once (instanced, no physics bodies)'),
  size: z.number().min(0.5).max(6).default(LEAF_LITTER_DEFAULT.size).describe('Visual scale of a leaf particle at the diorama presentation; the physical falling model is untouched. 3.4 renders a ~0.2 m blade ≈ 7 px at the 460x430 desktop scale (35 px/m)'),
  drag: z.number().min(0.2).max(10).default(LEAF_LITTER_DEFAULT.drag).describe('How fast (1/s) a leaf takes up the local wind: a kicked leaf loses its throw at this rate'),
  tumble: z.number().min(0).max(4).default(LEAF_LITTER_DEFAULT.tumble).describe('How much the air slipping past a leaf spins it and swings it side to side'),
  updraft: z.number().min(0).max(2).default(LEAF_LITTER_DEFAULT.updraft).describe('Upward speed (m/s) a leaf gains in a full gust front'),
  gustCarry: z.number().min(0).max(20).default(LEAF_LITTER_DEFAULT.gustCarry).describe('How much a full gust adds to the calm drift of a falling leaf (multiples of the drift)'),
  detachThreshold: Unit.default(LEAF_LITTER_DEFAULT.detachThreshold).describe('Local gust strength at which a tree or a flower patch lets go of a burst of leaves or petals'),
  detachBurst: z.number().int().min(0).max(24).default(LEAF_LITTER_DEFAULT.detachBurst).describe('Leaves or petals one source releases per gust front, before the quality scale'),
  liftThreshold: Unit.default(LEAF_LITTER_DEFAULT.liftThreshold).describe('Local gust strength above which a gust picks settled litter off the ground'),
  liftPerSecond: z.number().min(0).max(30).default(LEAF_LITTER_DEFAULT.liftPerSecond).describe('Most litter particles a gust lifts per second (they come out of the pool, so the cap still holds)'),
  liftTake: Unit.default(LEAF_LITTER_DEFAULT.liftTake).describe('Ground litter (0..1 of a tile cell) one lifted particle carries away and later puts back down'),
  settledDark: Unit.default(LEAF_LITTER_DEFAULT.settledDark).describe('How much darker than the airborne palette a settled leaf renders: the ground-contact tone'),
  settledDesat: Unit.default(LEAF_LITTER_DEFAULT.settledDesat).describe('How much of its colour a settled leaf loses toward grey: damp resting litter, not fresh canopy'),
});

export const PETAL_DEFAULT = { cap: 110, size: 4.5, fallSpeed: 0.21, flutter: 1.3, life: 10 } as const;

/** `environment.vfx.petals`: the same falling model as a leaf, lighter and flutterier. */
export const PetalSchema = z.object({
  cap: z.number().int().min(8).max(MAX_LITTER_POOL).describe('Most petals alive at once'),
  size: z.number().min(0.5).max(8).default(PETAL_DEFAULT.size).describe('Visual scale of a petal particle (petals are physically ~0.04 m; 4.5 renders ≈ 7 px at the 460x430 desktop scale)'),
  fallSpeed: z.number().min(0.02).max(2).describe('Terminal fall speed (m/s) of a petal'),
  flutter: z.number().min(0).max(4).describe('Side-to-side flutter of a petal'),
  life: z.number().min(1).max(60).describe('Seconds a petal lives before it fades'),
});

export const FOLIAGE_DEFAULT = {
  snow: { thawFrom: -2, thawRange: 12, loadRate: 0.014, meltRate: 0.01, minLoad: 0.12, shakeRelease: 0.85, gustThreshold: 0.92, gustRelease: 0.35, cooldown: 1.4, puffCount: 7, puffSize: 1, groundDeposit: 0.2, groundSpots: 3, perSecond: 8 },
  grid: { cellM: 0.08, window: 96 },
} as const;

/** `environment.foliage` (WP4): snow carried by canopies, bushes and flowers, and what happens when it is shaken off. */
export const FoliageSchema = z.object({
  snow: z.object({
    thawFrom: z.number().min(-30).max(30).describe('Air temperature (°C) above which snow on a crown starts to melt'),
    thawRange: z.number().min(1).max(60).describe('Degrees above `thawFrom` at which a crown melts at the authored rate (warmer melts faster, up to 1.5x)'),
    loadRate: z.number().min(0).max(1).describe('Share of a crown that fills with snow per second at full snowfall'),
    meltRate: z.number().min(0).max(1).describe('Share of a crown that melts away per second when it is not snowing'),
    minLoad: Unit.describe('Below this load a shaken crown has nothing to drop'),
    shakeRelease: Unit.describe('Share of its load a crown drops when it is bumped at full strength'),
    gustThreshold: Unit.describe('Local gust strength above which a loaded crown shakes some snow off by itself'),
    gustRelease: Unit.describe('Share of its load a crown drops when a gust shakes it'),
    cooldown: z.number().min(0).describe('Seconds a crown waits before it can drop snow again'),
    puffCount: z.number().int().min(0).max(24).describe('Snow puff particles a full-load crown releases, before the quality scale'),
    puffSize: z.number().min(0.1).max(4).describe('Size of the snow puff particles'),
    groundDeposit: Unit.describe('Ground snow a full release puts down under the crown (0..1 of a tile cell, shared by the spots)'),
    groundSpots: z.number().int().min(1).max(8).describe('Ground cells under a crown that receive that snow'),
    perSecond: z.number().min(1).max(30).describe('Most release events the world accepts per second (a bump spam cannot flood the particle pools)'),
  }),
  grid: z.object({
    cellM: z.number().min(0.03).max(0.5).describe('Cell size (m) of the texture that carries each crown\'s snow load'),
    window: z.number().int().min(16).max(256).describe('Most cells along one side of that texture; the cell grows to fit a larger diorama'),
  }),
});

export type LeafLitterT = z.infer<typeof LeafLitterSchema>;
export type PetalT = z.infer<typeof PetalSchema>;
export type FoliageT = z.infer<typeof FoliageSchema>;
export type GroundWeatherT = z.infer<typeof GroundWeatherSchema>;
export type GroundSurfaceT = z.infer<typeof GroundSurfaceSchema>;

// ─────────────────────────────────────────────────────── P03 WP5: weather on the creature itself

export const CREATURE_WEATHER_DEFAULT = {
  wetRate: 0.055,
  dryRate: 0.014,
  snowRate: 0.024,
  snowSpeed: 0.12,
  snowShedSpeed: 0.34,
  snowShed: 0.28,
  meltRate: 0.02,
  shakeThreshold: 0.55,
  shakeCooldown: 5,
  shakeTime: 0.85,
  faceMask: 0.9,
  faceMaskRadius: 0.14,
  porosity: 0.72,
  glossFloor: 0.34,
  dripPerSecond: 0.7,
  powderMass: 0.05,
  shelterSeekRadius: 4.2,
} as const;

/**
 * `environment.creatureWeather` (WP5): the coat of a creature that lives outdoors. Wetness darkens and glosses the
 * fur, snow settles on up-facing surfaces while the creature stands, and a loaded creature shakes itself off.
 * Defaults equal the shipped content, so older candidates still parse.
 */
export const CreatureWeatherSchema = z.object({
  wetRate: Rate.describe('Wetness gained per second from full soaking (rain on the coat, standing in a puddle, damp ground)'),
  dryRate: Rate.describe('Wetness lost per second on a mild day in the clear; scaled down by cold'),
  snowRate: Rate.describe('Snow load gained per second at full snowfall while standing still under open sky'),
  snowSpeed: z.number().min(0).max(2).describe('Speed (m/s) below which falling snow can settle on the creature'),
  snowShedSpeed: z.number().min(0).max(2).describe('Speed (m/s) above which movement starts working the snow load off'),
  snowShed: Rate.describe('Snow load shed per second at a full trot'),
  meltRate: Rate.describe('Snow load melted per degree band above 1 °C, turning into wetness'),
  shakeThreshold: Unit.describe('Combined wet + snow mass above which a stopped creature wants to shake off'),
  shakeCooldown: z.number().min(0).max(120).describe('Seconds between two shake-offs for the same creature'),
  shakeTime: z.number().min(0.2).max(5).describe('Seconds the shake-off animation plays'),
  faceMask: Unit.describe('How strongly the face region is protected from snow and rain marks: expressions stay readable'),
  faceMaskRadius: z.number().min(0).max(1).describe('Padding (m) around the mouth-to-eyes band kept clear'),
  porosity: Unit.describe('How porous the coat is: darkens more when wet (Lagarde-style), never plastic'),
  glossFloor: Unit.describe('Roughness floor wetness brings the coat down to (higher = less shiny)'),
  dripPerSecond: z.number().min(0).max(10).describe('Drips per second at full drip strength once the rain has stopped'),
  powderMass: z.number().min(0.005).max(0.5).default(CREATURE_WEATHER_DEFAULT.powderMass).describe('Snow mass movement must shed before one powder puff; sub-quantum carry is banked across frames'),
  shelterSeekRadius: z.number().min(1).max(12).describe('How far (m) a rain-soaked creature looks for a rain-safe spot'),
});

export type CreatureWeatherT = z.infer<typeof CreatureWeatherSchema>;
