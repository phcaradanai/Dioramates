/**
 * Pocket Biomes — canonical content schemas.
 *
 * This module is the single typed definition of every machine-readable content file in /content.
 * It is shared by: the runtime (validation on load), the Studio (editing + validation),
 * tools/validate.ts (CI-style checks), tools/gen-schemas.ts (JSON Schema for editors/agents)
 * and tools/bible-sync.ts (generated Bible tables).
 *
 * Rules (see bible/README.md):
 *  - Numbers that define the look/feel live in /content JSON, never hard-coded in render code.
 *  - Adding a field = update this schema + the JSON + (if it is a standard) the Bible generated block.
 *  - Only erasable TypeScript syntax here (runs directly under Node type-stripping).
 */
import { z } from 'zod';
import { CREATURE_WEATHER_DEFAULT, CreatureWeatherSchema, DRYING_DEFAULT, FOLIAGE_DEFAULT, FoliageSchema, GROUND_SURFACE_DEFAULT, GrassDef, GroundSurfaceSchema, GroundWeatherSchema, LeafLitterSchema, PETAL_DEFAULT, PetalSchema, TEMPERATURE_DEFAULT, WindDef } from './envSchema.ts';
import { PlacementDef, SPATIAL_DEFAULT, SpatialStandardsSchema } from './spatialSchema.ts';
import { FloatingSchema, WaterLayersSchema } from './waterSchema.ts';
import { CapacityRuleSchema } from './capacity.ts';

// ───────────────────────────────────────────────────────────── primitives
export const Vec2 = z.tuple([z.number(), z.number()]);
export const Vec3 = z.tuple([z.number(), z.number(), z.number()]);
export const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb');
const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'kebab-case id');
/**
 * Dotted localization key into the locale catalogs (e.g. `creature.curlet.name`, `habitat.forest.tile.forest_clearing.name`).
 * Content definitions carry the stable keys; `locales/<locale>/*.json` carry the player-facing text.
 *
 * Enforcement: the schema validates the *shape* of every key that is present and requires it on the families and economy
 * definitions (an old review-queue candidate never contained an unkeyed families/economy snapshot). Collection, tile-type
 * and Curlet-colour fields stay optional here so older candidates keep parsing; `validateContentLocalization` in
 * `src/i18n/content-validation.ts` (run by `npm run i18n:check`, part of `npm run check`) requires the keys on the
 * working content for every player-facing definition. Adding a creature/habitat/tile/reward therefore needs data +
 * catalogs only, never a core engine change.
 */
export const LocalizationKey = z
  .string()
  .regex(/^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+)+$/, 'dotted localization key (lowercase segments, e.g. creature.curlet.name)')
  .describe('Stable dotted localization key in the locale catalogs; player-facing text lives there, never in engine code');
/** A palette key (preferred) or a literal #rrggbb (discouraged; flagged by the palette audit). */
export const ColorRef = z.string().min(1).describe('Palette key (preferred) or #rrggbb');

/** Tuning for one wildlife kind (environment.vfx.wildlife.<kind>); see src/core/wildlife.ts for the meaning of each field. */
export const WildlifeKindSchema = z.object({
  speed: z.number().min(0).max(4),
  restSeconds: Vec2,
  awaySeconds: Vec2,
  hoverHeight: Vec2,
  hopArc: z.number().min(0).max(1),
  hopSeconds: z.number().min(0.2).max(4),
  splashStrength: z.number().min(0).max(1),
  activity: z.enum(['day', 'night', 'any']),
  stormMax: z.number().min(0).max(1),
  colors: z.array(ColorRef).min(1).max(3).describe('Ordered slots: [body, accent, wing-or-belly]'),
});
export const Status = z.enum(['provisional', 'candidate', 'approved', 'rejected', 'deprecated']);
export const Rarity = z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']);
export type RarityId = z.infer<typeof Rarity>;
export const ObjectCategory = z.enum(['tree', 'bush', 'rock', 'flower', 'mushroom', 'log', 'water', 'decor']);
export type ObjectCategoryId = z.infer<typeof ObjectCategory>;
export type StatusId = z.infer<typeof Status>;

export const Meta = z.object({
  id: z.string(),
  title: z.string(),
  version: z.number().int().min(1),
  status: Status.describe('Approval state of this content file. Only "approved" may be treated as a production standard.'),
  bible: z.string().describe('Bible document that governs this file'),
  notes: z.string().optional(),
});
const doc = { $schema: z.string().optional(), meta: Meta };

// ───────────────────────────────────────────────────────────── standards
export const StandardsSchema = z.object({
  ...doc,
  units: z.object({ unit: z.string(), creatureBodyWidth: z.number(), note: z.string() }),
  tile: z.object({
    size: z.number().positive().describe('Tile footprint edge length (u)'),
    cellsPerSide: z.number().int().min(2).max(8).describe('Navigation/surface cells per tile edge'),
    levelHeight: z.number().positive().describe('Height of one elevation level (u)'),
    minLevel: z.number().int(),
    maxLevel: z.number().int(),
    maxStepLevels: z.number().int().min(0).describe('Max level difference a creature can hop across'),
    baseDepth: z.number().positive().describe('Depth of the slab below level 0 (u)'),
    gap: z.number().min(0).describe('Visible seam between neighbouring tiles (u)'),
    capThickness: z.number().positive(),
    capBevel: z.number().positive(),
    cornerRadius: z.number().positive(),
    bodyInset: z.number().min(0),
    bodyRadius: z.number().positive(),
    waterDepth: z.number().positive().describe('Water surface below the cap top (u)'),
    waterBank: z.number().min(0).describe('How far the pond opening grows past its water cells (u)'),
    navSubdivision: z.number().int().min(1).max(4).default(1).describe('Navigation cells per surface cell, per axis. The surface grid stays cellsPerSide x cellsPerSide; paths and blocking run on this finer grid, so a creature smaller than a surface cell can pass between props'),
    navClearance: z.number().min(0).default(0.175).describe('Extra radius (m) added around a solid footprint when it blocks navigation cells: how close a creature centre may come to a solid'),
    physicalClearance: z.number().min(0).optional().describe('Navigation blocking margin (m) beyond the creature capsule radius (M04). The one active clearance knob; old files without it keep their former navClearance, read as a conservative total blocking radius'),
    slots: z.record(z.string(), Vec2).describe('Named object slots in tile-local x,z (u), origin = tile centre'),
  }),
  geometry: z.object({
    minBevelRatio: z.number().describe('Rounded parts: bevel/round radius >= ratio * smallest dimension'),
    creaseAngleDeg: z.number(),
    sphereSegments: Vec2,
    latheSegments: z.number().int(),
    vertexAO: z.object({ ground: z.number(), downFacing: z.number() }),
    tessellation: z
      .object({
        enabled: z.boolean().describe('Scale the segment counts of every part by its size, so a 2 cm petal does not get the segments of a 70 cm crown'),
        fullAt: z.number().positive().describe('The largest half-extent (u) that still gets the full sphere and lathe segments; a smaller part gets sqrt(extent / fullAt) of them'),
        floor: z.number().min(0.1).max(1).describe('The least share of the segments any part keeps (the builders keep their own floors on top: 8 x 6 for a sphere, 8 around a lathe)'),
      })
      .default({ enabled: false, fullAt: 0.3, floor: 0.34 })
      .describe('Controlled polygon density: segments follow the on-screen size of a part, not a global constant. A part below the floor of its own builder is unaffected'),
  }),
  palette: z.object({
    maxChroma: z.number().describe('OKLCH chroma ceiling for base colours'),
    accentMaxChroma: z.number().describe('OKLCH chroma ceiling for colours flagged accent'),
    minLightness: z.number(),
    maxLightness: z.number(),
  }),
  creature: z.object({
    heightRange: Vec2,
    widthRange: Vec2,
    eyeLineRange: Vec2,
    maxSignatureFeatures: z.number().int(),
    maxDetailFeatures: z.number().int(),
  }),
  scale: z
    .object({
      metersPerUnit: z.number().positive().describe('Metres in one world unit. The standard is 1: a unit is a metre, a tile is 2 m across and the calibration human is 1.75 u tall'),
      human: z.object({
        height: z.number().positive().describe('Calibration mannequin (m): the proposed human reference every size is judged against'),
        shoulderWidth: z.number().positive(),
        eyeHeight: z.number().positive(),
      }),
      creature: z.object({
        maxHeight: z.number().positive().describe('No creature may stand taller than this in a normal standing or resting pose, permanent features (curl, bud, leaf, ears) included (m)'),
        restClips: z.array(z.string()).describe('Animation clips whose poses count as normal standing or resting; the tallest pose among them is the creature height'),
        maxPeakHeight: z.number().positive().default(1.75).describe('Not even a leap or a stretch may carry a creature above this height (m): the calibration human'),
        sizeFollowsRarity: z.boolean().describe('Must stay false: rarity, variants, finishes and placements never change a creature size'),
      }),
      treeToCreatureMin: z.number().positive().describe('A tree must be at least this many times taller than the tallest creature, so creatures are visibly smaller than trees'),
      categories: z
        .record(z.string(), z.object({ height: Vec2.describe('Plausible height range (m) of a fully grown object of this category, at placement scale 1'), note: z.string() }))
        .describe('Real-world proportion ranges per object category (key = object category)'),
    })
    .default({
      metersPerUnit: 1,
      human: { height: 1.75, shoulderWidth: 0.46, eyeHeight: 1.63 },
      creature: { maxHeight: 1, maxPeakHeight: 1.75, restClips: ['idle', 'walk', 'rest', 'sleep', 'sit_rest', 'observe'], sizeFollowsRarity: false },
      treeToCreatureMin: 3,
      categories: {
        tree: { height: [3, 7], note: 'A young to mid-sized tree: clearly taller than a person.' },
        bush: { height: [0.5, 1.6], note: 'Knee to head height.' },
        rock: { height: [0.2, 1], note: 'Boulders, not pebbles.' },
        flower: { height: [0.15, 1.5], note: 'Meadow flowers 0.2 to 0.5 m; reeds and cattails reach 1.5 m.' },
        mushroom: { height: [0.06, 0.3], note: 'Real mushrooms are small; a fantasy glowcap may reach 0.3 m.' },
        log: { height: [0.25, 0.7], note: 'A fallen log or a stump.' },
        water: { height: [0, 0.15], note: 'Lily pads and floating plants.' },
        decor: { height: [0.05, 2], note: 'Anything else.' },
      },
    })
    .describe('World Scale Standard (ADR 0022): metric units, the calibration human, the creature size limit and the real-world proportion ranges'),
  spatial: SpatialStandardsSchema.default(SPATIAL_DEFAULT),
  camera: z.object({ pitchDeg: z.number(), yawDeg: z.number(), fov: z.number() }),
  performance: z.object({
    budgets: z.object({
      sceneTriangles: z.number(),
      creatureTriangles: z.number(),
      drawCalls: z.number(),
      jsHeapMB: z.number(),
      idleCpuPercent: z.number(),
      memoryMB: z.number(),
    }),
  }),
  naming: z.record(z.string(), z.string()),
});

// ───────────────────────────────────────────────────────────── palette & materials
export const PaletteSchema = z.object({
  ...doc,
  groups: z.record(z.string(), z.string()),
  colors: z.record(
    z.string(),
    z.object({ hex: Hex, group: z.string(), role: z.string(), accent: z.boolean().optional() }),
  ),
});

export const MaterialDef = z.object({
  extends: z.string().optional(),
  type: z.enum(['standard', 'physical']).optional(),
  color: ColorRef.optional(),
  roughness: z.number().min(0).max(1).optional(),
  metalness: z.number().min(0).max(1).optional(),
  envIntensity: z.number().min(0).optional(),
  sheen: z.number().min(0).max(1).optional(),
  sheenRoughness: z.number().min(0).max(1).optional(),
  sheenColor: ColorRef.optional(),
  clearcoat: z.number().min(0).max(1).optional(),
  clearcoatRoughness: z.number().min(0).max(1).optional(),
  iridescence: z.number().min(0).max(1).optional(),
  emissive: ColorRef.optional(),
  emissiveIntensity: z.number().min(0).optional(),
  nightEmissive: z.number().min(0).optional().describe('Extra emissive intensity at full night'),
  wind: z.number().min(0).optional().describe('Vertex wind sway weight (instanced foliage)'),
  groundBake: z.boolean().optional().describe('Multiplies its colour by the baked ground light (contact shadows, shade pools, turf patchwork) at its world position'),
  snowBlade: z.boolean().optional().describe('Grass blades: bases are buried by a thick snow sheet and the tips are dusted white (needs groundBake)'),
  snowCatch: z.boolean().optional().describe('Carries snow on its upward-facing parts, following the snow load of the crown or plant it belongs to (flowers, bushes, reeds); stone, moss, wood and cutaway foliage always do'),
  cutaway: z.boolean().optional().describe('Foliage that may be cut open (dithered) where it hangs between the camera and the creature, so a creature behind a tree crown stays visible'),
  waterFlow: Vec2.optional().describe('Animated cascade flow speed [u, v] in the shared world shader (waterfalls and spring sheets)'),
  terrainFinish: z.object({
    shade: ColorRef,
    light: ColorRef,
    patchScale: z.number().positive().max(2).describe('Repeats per metre of the shared low-frequency patch field'),
    grainScale: z.number().positive().max(4).describe('Repeats per metre of the shared fine-grain field'),
    grain: z.number().min(0).max(0.35).describe('Fine texture contrast'),
    roughness: z.number().min(0).max(0.25).describe('Fine texture variation in roughness'),
    vertex: z.number().min(0).max(0.25).describe('Strength of low-frequency vertex tint and bevel shading'),
    strata: z.number().min(0).max(2).optional().describe('Compress the texture vertically on cut soil or stone walls'),
    shore: z.object({
      color: ColorRef,
      strength: z.number().min(0).max(1),
    }).optional().describe('Tint mixed in over the baked shoreline gradient on groundBake materials'),
  }).optional().describe('An opaque, world-space surface finish driven by the shared procedural texture'),
  note: z.string().optional(),
});
export type MaterialDefT = z.infer<typeof MaterialDef>;
export const MaterialsSchema = z.object({
  ...doc,
  materials: z.record(z.string(), MaterialDef),
  finishes: z.record(z.string(), MaterialDef).describe('Creature surface finishes (rarity presentation)'),
  gardens: z.record(kebab, z.object({
    grass: z.tuple([ColorRef, ColorRef]),
    flowers: z.array(ColorRef).min(2),
    crown: ColorRef,
    bark: ColorRef,
    dye: z.number().min(0).max(1),
    motion: z.object({
      trunkBend: z.number().min(0).max(1), branchSway: z.number().min(0).max(1),
      flutter: z.number().min(0).max(1), rootHold: z.number().min(0).max(1), crownStart: z.number().min(0).max(1),
    }).optional().describe('Bend profile for metric tree meshes without an atlas motion recipe'),
    props: z.record(z.string(), z.string()),
  })).optional().describe('Local scatter palette, tree glaze and prop material swaps by owning habitat'),
  terrainByHabitat: z.record(z.string(), z.record(z.string(), z.string())).optional()
    .describe('Habitat id to terrain material remaps; player reward remaps take precedence'),
  terrainToneMix: z.number().min(0).max(1).optional()
    .describe('Weight of the procedural ramp over the material base color'),
  terrainShore: z.object({
    width: z.number().positive().max(1).describe('Width of sediment and damp ground from the waterline in metres'),
    breakup: z.number().min(0).max(0.25).describe('Maximum shoreline width perturbation in metres'),
    scale: z.number().positive().max(15).describe('Spatial frequency of the broken shoreline'),
  }).optional(),
});

// ───────────────────────────────────────────────────────────── tiles
export const SurfaceDef = z.object({
  id: z.string(),
  label: z.string(),
  walkable: z.boolean(),
  ground: z.boolean().describe('Solid ground (can meet other ground surfaces at a tile edge)'),
  cost: z.number().min(0),
  scatter: z.object({ grass: z.number(), flowers: z.number(), pebbles: z.number() }),
});
export const TileTypeDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the tile label (starter and placed tiles show this to the player), e.g. tile.meadow.name. Optional in the schema so older review-queue candidates keep parsing; required on the working content by content localization validation (i18n:check).'),
  description: z.string().optional(),
  cells: z.array(z.string()).describe('Surface codes, rows north→south, columns west→east'),
  cap: z.string().describe('Material for the top cap'),
  body: z.string().describe('Material for the slab body'),
  waterShape: z.enum(['pond', 'stream', 'basin']).optional().describe('Open-water shape profile: pond (closed), stream (channel), basin (inlet widening into a rounded pool)'),
  waterFlow: Vec2.optional().describe('Water surface current [x, z] in tile-local space (rotates with the tile)'),
  tags: z.array(z.string()).optional(),
  status: Status.optional(),
});
export const TilesSchema = z.object({
  ...doc,
  surfaces: z.record(z.string(), SurfaceDef).describe('Keyed by single-character cell code'),
  edgeCompat: z.array(z.tuple([z.string(), z.string()])).describe('Cell codes allowed to face each other across an edge'),
  path: z.object({
    stonesPerCell: z.number().int(),
    radius: Vec2,
    height: z.number(),
    jitter: z.number(),
    materials: z.array(z.string()),
  }),
  scatter: z.object({
    grassPerCell: z.number(),
    grassHeight: z.number().min(0.05).max(2).default(1).describe('Height of every grass tuft against its modelled 30 cm blade (1 = original). Short grass keeps the creatures\' feet in view'),
    flowersPerCell: z.number(),
    pebblesPerCell: z.number(),
    grassMaterials: z.array(z.string()),
    flowerColors: z.array(ColorRef),
    detail: z
      .object({
        grassBlade: z.tuple([z.number().int().min(3), z.number().int().min(2)]).describe('Segments around and along one grass blade (a tuft is four blades). Fewer segments = far fewer triangles; a blade is a few pixels wide on the desktop'),
        petal: z.tuple([z.number().int().min(8), z.number().int().min(6)]).describe('Segments around and along one flower petal (five to a flower; the floor is 8 x 6)'),
        pebble: z.tuple([z.number().int().min(8), z.number().int().min(6)]).describe('Segments of a pebble (the floor is 8 x 6)'),
      })
      .default({ grassBlade: [12, 8], petal: [10, 6], pebble: [10, 7] })
      .describe('Tessellation of the scatter meshes: controlled polygon density. The defaults are the Milestone 01 values'),
    clumping: z
      .object({
        enabled: z.boolean().describe('Grass in clumps and flowers in drifts, placed from the world position, instead of an even scatter'),
        fieldScale: z.number().positive().describe('Size of the lush and dry patches (u)'),
        grass: z.object({
          spacing: z.number().positive().describe('Grid spacing of the clump centres (u)'),
          floor: z.number().min(0).max(1).describe('Chance that a clump grows in the driest ground (1 = everywhere)'),
          perClump: Vec2.describe('Tufts in one clump, fewest and most'),
          radius: z.number().positive().describe('Spread of a clump (u, one standard deviation)'),
          singles: z.number().min(0).describe('Loose single tufts per cell between the clumps'),
          lush: z.number().min(0).max(1).describe('How much taller and deeper in colour the tufts grow in lush ground'),
        }),
        flowers: z.object({
          spacing: z.number().positive().describe('Grid spacing of the drift centres (u)'),
          chance: z.number().min(0).max(1).describe('Chance that a drift grows where the ground is lush'),
          perDrift: Vec2.describe('Flowers in one drift, fewest and most'),
          radius: z.number().positive().describe('Spread of a drift (u, one standard deviation)'),
          accent: z.number().min(0).max(1).describe('Share of a drift in a second colour'),
        }),
      })
      .default({
        enabled: false,
        fieldScale: 0.9,
        grass: { spacing: 0.5, floor: 0.35, perClump: [3, 8], radius: 0.1, singles: 0.5, lush: 0.5 },
        flowers: { spacing: 1.1, chance: 0.6, perDrift: [3, 6], radius: 0.14, accent: 0.2 },
      }),
  }),
  ground: z
    .object({
      enabled: z.boolean().describe('Bake the ground light into one world-space texture; props then draw no blob shadow of their own'),
      resolution: z.number().int().min(64).max(2048).describe('Texels along the longer side of the diorama'),
      margin: z.number().min(0).describe('Border around the tiles (u)'),
      tint: z.object({
        lightness: z.number().min(0).max(0.5).describe('Turf patchwork: lighter and darker (fraction of the colour)'),
        warmth: z.number().min(0).max(0.5).describe('Turf patchwork: yellower and bluer (fraction of the colour)'),
        scale: z.number().positive().describe('Size of the patches (u)'),
      }),
      contact: z.object({
        color: ColorRef.describe('Colour the shadow multiplies toward at full strength: cool, never black'),
        radiusScale: z.number().positive().describe('Pool radius = prop footprint radius x this + pad'),
        pad: z.number().min(0).describe('Added to every contact pool radius (u)'),
      }),
      canopy: z.object({
        minHeight: z.number().min(0).describe('Props at least this tall also throw a broad shade pool (u)'),
        radiusPerHeight: z.number().min(0).describe('Pool radius per unit of height (u)'),
        opacity: z.number().min(0).max(1).describe('How dark the middle of a canopy pool gets'),
        softness: z.number().min(0).max(1).describe('0 = flat disc, 1 = pure bell'),
      }),
    })
    .default({
      enabled: false,
      resolution: 384,
      margin: 0.6,
      tint: { lightness: 0.06, warmth: 0.04, scale: 1.1 },
      contact: { color: '#4a3a63', radiusScale: 1.9, pad: 0.08 },
      canopy: { minHeight: 1.2, radiusPerHeight: 0.32, opacity: 0.18, softness: 0.9 },
    }),
  types: z.record(z.string(), TileTypeDef),
});

// ───────────────────────────────────────────────────────────── objects
export const ShapeId = z.enum([
  'sphere', 'roundedBox', 'cylinder', 'cone', 'dome', 'capsule', 'torus', 'leaf', 'disc', 'padDisc',
]);
export const PartDef = z.object({
  id: z.string().optional(),
  shape: ShapeId,
  size: z.array(z.number()).min(1).max(3),
  material: z.string(),
  pos: Vec3.optional(),
  rot: Vec3.optional().describe('Euler XYZ in degrees'),
  scale: z.union([z.number(), Vec3]).optional(),
  params: z.record(z.string(), z.number()).optional(),
  ao: z.number().min(0).max(1).optional(),
  sway: z.number().min(0).max(2).optional().describe('0 = rigid, 1 = canopy sway'),
  shadow: z.boolean().optional(),
  ring: z
    .object({
      count: z.number().int().min(1),
      radius: z.number(),
      jitter: z.number().optional(),
      yJitter: z.number().optional(),
      scaleJitter: z.number().optional(),
      seed: z.number().optional(),
      tilt: z.number().optional().describe('Degrees: tilt each copy outward'),
      phase: z.number().optional(),
    })
    .optional()
    .describe('Replicate this part around the local Y axis'),
});
export type PartDefT = z.infer<typeof PartDef>;
export const AnchorDef = z.object({ pos: Vec3, facing: z.number().describe('Yaw in degrees, 0 = +Z'), tags: z.array(z.string()) });
export const ParticleDef = z.object({
  kind: z.enum(['leaf', 'petal', 'mist', 'none']),
  colors: z.array(ColorRef),
  rate: z.number().describe('Particles per minute in calm wind'),
  emitHeight: Vec2,
  emitRadius: z.number(),
});
const PropModel = z.object({
  path: z.string().regex(/^assets\/environment\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.glb$/),
  metersPerUnit: z.number().positive().describe('Metres per object design unit when the GLB was authored. Placement and collider scale still come from the object.'),
  swayMaterials: z.array(z.string()).optional().describe('Source material names that receive canopy wind'),
});
export const Representation = z.enum(['mesh', 'billboard', 'multiview', 'blend', 'layered', 'auto']).describe(
  'Visual representation: mesh = textured 3D, billboard = single camera-facing view, multiview = nearest baked azimuth, blend = two views cross-faded, layered = blend plus wind, auto = nearest baked azimuth or 3D depending on screen size and pitch. Never affects identity, physics, navigation, behaviour or saves',
);
export type RepresentationT = z.infer<typeof Representation>;
/** Optional baked 2.5D recipe plus its 3D runtime mesh. The physical contract stays on the object. */
const PropVisual = z.object({
  recipe: z.string().regex(/^assets\/environment\/visuals\/[a-z0-9_-]+\/impostor\.json$/).optional().describe('Optional baked impostor recipe (tools/trees/bake.mjs); absent means mesh-only display'),
  mesh: z.string().regex(/^assets\/environment\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.glb$/).describe('Source-faithful textured 3D reference/fallback, metres, ground pivot'),
  shadowMesh: z.string().regex(/^assets\/environment\/(?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.glb$/).optional().describe('Optional lighter derivative of the same model, same metres/pivot, used only to cast the sun shadow in mesh representation so a very heavy display mesh is not drawn twice. Never changes how the prop looks, only what the shadow map renders'),
  representation: Representation.describe('Default representation; the Studio and the desktop may override it for display'),
  seasonal: z.boolean().default(false).describe('Foliage takes the autumn tint'),
  lod: z
    .object({
      zoomStart: z.number().positive().describe('Return threshold in screen pixels per view texel (1 = displayed at 1:1)'),
      zoomEnd: z.number().positive().describe('Switch to geometry at this many screen pixels per view texel'),
      pitchStartDeg: z.number().min(0).describe('Return threshold in degrees away from the baked elevation'),
      pitchEndDeg: z.number().min(0).describe('Switch to geometry at this pitch error in degrees'),
    })
    .refine((v) => v.zoomStart < v.zoomEnd && v.pitchStartDeg < v.pitchEndDeg, { message: 'LOD return thresholds must be lower than the switch thresholds' })
    .default({ zoomStart: 0.65, zoomEnd: 0.9, pitchStartDeg: 4, pitchEndDeg: 8 })
    .describe('Exclusive impostor ↔ 3D hand-over: either upper threshold selects 3D; both lower thresholds must be met to return to the impostor'),
});
export type PropVisualT = z.infer<typeof PropVisual>;
export const VariantDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for this look when it is shown to the player; required for every variant of a player-addressable object (checked by content localization validation)'),
  rarity: Rarity.optional().describe('Optional capsule rarity; absent means unassigned and is never rolled or priced'),
  materials: z.record(z.string(), z.string()).optional(),
  particles: ParticleDef.optional(),
  model: PropModel.optional().describe('Authored model replaces the base and variant geometry, never the physical contract'),
  decor: z.array(PartDef).optional().describe('Cosmetic-only extra parts; never affect footprint/anchors'),
  status: Status.optional(),
});
export const ColliderDef = z.discriminatedUnion('shape', [
  z.object({ shape: z.literal('none') }).describe('Never collides'),
  z.object({ shape: z.literal('box'), offset: Vec3.describe('Centre, local'), size: Vec3.describe('Full extents (w, h, d), local') }),
  z.object({ shape: z.literal('cylinder'), offset: Vec3.describe('Centre, local'), radius: z.number().positive(), height: z.number().positive().describe('Full height') }),
]);
export type ColliderDefT = z.infer<typeof ColliderDef>;
/**
 * Optional runtime-owned hearth fire for a placed prop (H05 Frostveil Village). The authored model is the static
 * stone ring/logs; the shared hearth renderer adds layered stylised flames, embers, smoke and one soft warm light.
 * Purely visual: no collision, navigation, reward or save fields. Omitted = no effect allocated.
 */
export const HearthSchema = z.object({
  intensity: z.number().min(0).max(2).default(1).describe('Warmth/brightness multiplier of the fire and its light (0..2; default 1)'),
  radius: z.number().min(0.2).max(3).default(1.2).describe('Soft reach of the hearth light and local animation spread in metres (0.2..3; default 1.2)'),
  height: z.number().min(0).max(0.6).default(0.16).describe('Local height of the flame base above the prop origin in metres (0..0.6; default 0.16)'),
  flames: z.number().int().min(0).max(5).default(3).describe('Number of layered teardrop flames (integer 0..5; default 3)'),
  embers: z.number().int().min(0).max(24).default(8).describe('Pooled rising ember instances (integer 0..24; default 8)'),
  smoke: z.number().int().min(0).max(8).default(4).describe('Pooled rising smoke puffs (integer 0..8; default 4)'),
});
export type HearthDefT = z.infer<typeof HearthSchema>;
export const ObjectDef = z.object({
  rotor: z.object({
    parts: z.array(z.string().min(1)).min(1),
    pivot: Vec3,
    axis: z.enum(['x', 'y', 'z']),
    rate: z.number().describe('Still-air radians per second'),
    wind: z.number().describe('Additional radians per metre of local air motion'),
    response: z.number().positive().describe('Seconds for angular velocity to approach the moving wind'),
  }).optional().describe('Rigid ornamental motion on named parts, inside the fixed prop envelope'),
  hearth: HearthSchema.optional().describe('Optional runtime-owned fire effect anchored at the prop origin (visual only; omitted = none)'),
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the object name when it is shown to the player; required for player-addressable objects (restylable built-in looks, object rewards, paid/legacy object variants) — checked by content localization validation'),
  category: ObjectCategory,
  description: z.string().optional(),
  scale: z.number().positive().default(1).describe('Metric scale: design size to metres (1 u = 1 m). Multiplies geometry, footprint, anchors, particles and height of every placement of this object; a placement scale multiplies it again. `height` and the parts stay in design units, so the real height is height x scale'),
  footprint: z.object({ radius: z.number(), blocks: z.boolean() }),
  collider: ColliderDef.optional().describe('Authored collision shape (M04). Absent: an object with footprint.blocks keeps its legacy footprint cylinder'),
  walkableDeck: z.object({
    offset: Vec3.describe('Local centre of the walkable deck top surface at zero arch [x, y, z]'),
    size: Vec3.describe('Deck extents [lengthX, thicknessY, widthZ] in local design units'),
    arch: z.number().min(0).default(0).describe('Gentle parabolic rise at deck centre (design units)'),
    railHeight: z.number().min(0).default(0).describe('Side guard rail height along ±Z edges (0 = none)'),
    railThickness: z.number().positive().default(0.06).describe('Side guard rail thickness along Z'),
    surface: z.string().default('wood').describe('Semantic surface id for footstep contacts'),
  }).optional().describe('Walkable bridge or ramp deck over water or gaps; creates real terrain support and opens water boundary walls at deck ends'),
  height: z.number(),
  onWater: z.boolean().optional(),
  submerged: z.boolean().optional().describe('Sit every placement of this object on the pond bed (same depth as fill.submerged); a placement-level flag overrides it'),
  parts: z.array(PartDef),
  model: PropModel.optional().describe('Authored base geometry with the procedural parts retained for older snapshots and comparisons'),
  visual: PropVisual.optional().describe('Hybrid 2.5D visual; replaces parts and model for display only'),
  anchors: z.record(z.string(), AnchorDef).optional(),
  placement: PlacementDef.optional(),
  sway: z.object({ amount: z.number(), speed: z.number() }).optional(),
  particles: ParticleDef.optional(),
  interact: z.object({ observe: z.boolean(), shake: z.boolean() }).optional(),
  defaultVariant: z.string(),
  variants: z.record(z.string(), VariantDef),
  habitatThemes: z.object({
    habitats: z.array(kebab).describe('Compatible habitat theme ids; descriptive metadata only, not placement or rewards'),
    basis: z.string(),
    status: Status,
  }).optional(),
  status: Status.optional(),
});
export type ObjectDefT = z.infer<typeof ObjectDef>;
export const ObjectsSchema = z.object({ ...doc, objects: z.record(z.string(), ObjectDef) });

// ───────────────────────────────────────────────────────────── scene
export const SlotFill = z.object({
  object: z.string(),
  variant: z.string().optional(),
  rot: z.number().optional().describe('Yaw degrees (counter-clockwise seen from above, three.js rotation.y), added to the tile rotation'),
  scale: z.number().optional(),
  offset: Vec2.optional().describe('Fine offset from the slot anchor (u), tile-local'),
  submerged: z.boolean().optional().describe('Sit this placement on the pond bed below the water surface (waterDepth + bed offset) instead of on the cap: for coral and other underwater props; overrides ObjectDef.submerged'),
});
export type SlotFillT = z.infer<typeof SlotFill>;
export const TilePlacement = z.object({
  nameKey: LocalizationKey.optional(),
  id: z.string(),
  type: z.string(),
  x: z.number().int(),
  z: z.number().int(),
  rot: z.number().int().min(0).max(3).describe('Quarter turns clockwise (seen from above)'),
  level: z.number().int(),
  slots: z.record(z.string(), SlotFill),
});
export type TilePlacementT = z.infer<typeof TilePlacement>;
const CompositionLayout = z.object({
  label: z.string().min(1),
  story: z.string().min(1),
  guide: z.enum(['thirds', 'golden', 'symmetric']),
  focus: z.object({ tile: z.string(), slot: z.string().optional() }),
  tiles: z.array(TilePlacement).optional().describe('Parked tiles; the active layout instead uses scene.tiles'),
});

const Compositions = z.object({
  active: kebab,
  layouts: z.record(kebab, CompositionLayout),
}).superRefine(({ active, layouts }, ctx) => {
  if (!Object.hasOwn(layouts, active))
    ctx.addIssue({ code: 'custom', path: ['active'], message: 'Select a composition from layouts' });
  for (const [id, layout] of Object.entries(layouts)) {
    if ((id === active) !== (layout.tiles === undefined))
      ctx.addIssue({ code: 'custom', path: ['layouts', id, 'tiles'], message: id === active ? 'Active tiles belong in scene.tiles' : 'Parked layout needs its own tiles' });
  }
});

/** Owner-tree selection evidence required by the Mandatory Tree Asset Reuse Policy (AGENTS.md). */
export const TreeSelection = z.object({
  object: z.string().describe('Object id placed in this habitat scene'),
  role: z.string().describe('Landmark, grove, ornamental accent, placeholder...'),
  source: z.string().describe('Owner-supplied source file, or "none" with a reported-missing note'),
  runtime: z.string().optional().describe('Runtime or derived mesh actually displayed, where applicable'),
  representation: z.string().describe('Display representation and recipe, if any'),
  status: Status,
  note: z.string().optional(),
});
export type TreeSelectionT = z.infer<typeof TreeSelection>;

/**
 * Optional per-habitat atmosphere profile (H03+). Values live in the scene file so a seasonal habitat can open
 * in its own season/hour and tune the shared leaf, water and floating-debris fields without changing other scenes.
 * Omitted = the shared world cycle and the global `environment` values, exactly as before.
 */
const SceneLeafOverride = LeafLitterSchema.partial().extend({
  rateScale: z.number().min(0).max(4).optional().describe('Multiplier on each plant\'s authored leaf emission rate (autumn leaf-fall)'),
  groundLife: z.number().min(1).max(30).optional().describe('Seconds a landed leaf rests visibly before it fades'),
  fallSpeed: z.number().min(0.02).max(2).optional().describe('Terminal fall speed (m/s) of a leaf particle'),
  flutter: z.number().min(0).max(4).optional().describe('Side-to-side flutter of a falling leaf'),
  life: z.number().min(1).max(60).optional().describe('Seconds a leaf particle lives in the air'),
  landRipple: z.number().min(0).max(2).optional().describe('Ripple strength when a leaf lands on water'),
});
export const SceneAtmosphere = z.object({
  defaultSeason: z.enum(['spring', 'summer', 'autumn', 'winter']).optional().describe('Season preview the habitat opens with; Studio/Desktop weather previews still override it and "World cycle" returns to the shared cycle'),
  weatherStart: z.object({
    mode: z.enum(['clear', 'rain', 'snow']),
    intensity: z.number().min(0).max(1),
  }).optional().describe('Opening weather preview for this habitat (applied through the shared setPreview path after defaultSeason; Studio/Desktop previews still override it; omitted = shared weather cycle)'),
  mist: z.object({
    color: ColorRef.describe('Mist colour: pale and a little warmer than the dawn sky'),
    density: z.number().min(0).max(1).describe('How opaque the mist is at the ground at its peak (0 = none)'),
    height: z.number().min(0.05).max(2).describe('Thickness (m): the height over which the mist thins to a third'),
    scale: z.number().min(0.1).max(5).describe('Patch scale (1/m): higher = smaller drifting patches'),
    drift: z.number().min(0).max(1).describe('Drift speed of the patches (m/s)'),
    hours: z.tuple([z.number().min(0).max(24), z.number().min(0).max(24), z.number().min(0).max(24)]).describe('Clock hours: mist starts gathering, is thickest, has burnt off'),
    rain: z.number().min(0).max(1).optional().describe('Mist that rolls in with the rain: opacity at full rain (any hour); omitted = 0, rain thins the dawn mist instead'),
  }).optional().describe('Art & Feeling First: low ground mist at dawn for this habitat (Forest Glade). Omitted = none'),
  breeze: z.object({
    trees: z.object({
      gain: z.number().min(0).max(30).describe('How wide the trees lean and swing downwind, as a multiple of their recipe motion'),
    }).optional().describe('Let this habitat\'s trees move in the shared wind (vertex motion only; owner models and their look are untouched). Omitted = trees stand still'),
    bushes: z.number().min(0).max(10).optional().describe('Multiplier on how far bushes and other slow plants lean in the wind and gusts (1 = as authored)'),
    streaks: z.object({
      count: z.number().int().min(1).max(16).describe('Most air streaks at once'),
      color: ColorRef.describe('Streak colour: a pale, airy white'),
      opacity: z.number().min(0).max(1),
      width: z.number().min(0.005).max(0.3).describe('Ribbon width at its widest (m)'),
      length: z.number().min(0.05).max(1).describe('Trail length as a fraction of the path'),
      curl: z.number().min(0).max(1).describe('Radius of the loop each streak makes on its way (m)'),
      height: Vec2.describe('Height over the ground [min, max] (m)'),
      travel: z.number().min(0.5).max(12).describe('How far a streak travels (m)'),
      life: z.number().min(0.5).max(10).describe('Seconds a streak lives'),
    }).optional().describe('Soft air streaks that ride each gust across the island. Omitted = none'),
    creatures: z.object({
      lean: z.number().min(0).max(25).describe('Degrees a friend leans into a full gust that hits its face'),
      roll: z.number().min(0).max(20).describe('Degrees it braces sideways against a gust from the side'),
      flutter: z.number().min(0).max(30).describe('Degrees its leaf, curl, ears and tail flutter in a gust'),
      squint: z.number().min(0).max(1).describe('How far its eyes narrow facing into a gust'),
    }).optional().describe('Friends feel the wind: lean, brace, flutter and squint with the gust where they stand. Omitted = none'),
    sound: z.number().min(0).max(1).optional().describe('Volume of a soft wind swell that follows each gust (only when game sound is on). Omitted = none'),
  }).optional().describe('Art & Feeling First (technique visible-breeze): make the wind felt in this habitat. Omitted = as before'),
  weather: z.object({
    storm: z.object({
      minRain: z.number().min(0.1).max(1).describe('Rain level at and above which lightning can strike'),
      every: Vec2.describe('Seconds between strikes at full rain [min, max]; lighter storms strike less often'),
      thunderDelay: Vec2.describe('Seconds between a flash and its thunder [min, max]'),
      flash: z.number().min(0).max(3).describe('How much a strike brightens the whole scene (exposure boost at the peak)'),
    }).optional(),
    rainbow: z.object({
      afterRain: z.number().min(0).max(1).describe('The shower must have reached this rain level for a rainbow to follow'),
      fadeIn: z.number().min(0.5).max(30),
      hold: z.number().min(0).max(120),
      fadeOut: z.number().min(0.5).max(60),
      opacity: z.number().min(0).max(1).describe('Peak opacity of the rainbow'),
      radius: z.number().min(1).max(12).describe('Radius (m) of the arc behind the island'),
    }).optional(),
  }).optional().describe('Art & Feeling First (technique storm-flash-and-rainbow): lightning and thunder in heavy rain, a rainbow after a shower. Omitted = neither'),
  night: z.object({
    pool: z.object({
      radius: z.number().min(0.05).max(1.5).describe('Radius (m) of the warm pool of light a firefly casts on the ground under it'),
      strength: z.number().min(0).max(2).describe('Brightness of the pool (additive; 0 = none)'),
      color: ColorRef.describe('Pool colour: warmer than the firefly itself, the lamp-light the night gathers around'),
    }).optional(),
  }).optional().describe('Art & Feeling First: warm light at night for this habitat (Forest Glade). Omitted = the shared night, nothing added'),
  moon: z.object({
    intensity: z.number().min(0).max(2).describe('Multiplier on environment.solar.moon.intensity for this habitat (0 = no direct moonlight)'),
    color: ColorRef.optional().describe('Moonlight colour with the moon high; omitted = environment.solar.moon.color'),
    horizonColor: ColorRef.optional().describe('Moonlight colour with the moon near the horizon; omitted = environment.solar.moon.horizonColor'),
    rays: z.number().min(0).max(2).optional().describe('Multiplier on the moonlight scattering in this habitat (default 1)'),
  }).optional().describe('Dual celestial orbit (ADR 0075): this habitat\'s moonlight character. The moon always follows the shared orbit; only colour and strength vary. Omitted = the shared moonlight'),
  trail: z.object({
    recovery: z.number().min(0.01).max(2).describe('How fast pressed grass stands back up here (per second); overrides environment.surfaces.grassRecovery for this habitat only'),
    strength: z.number().min(0).max(1).describe('How strongly a trodden swath shows on the grass ground (0 = invisible)'),
    tint: ColorRef.describe('Multiplier colour for trodden grass ground: lighter and warmer than the meadow, the sheen of flattened blades'),
  }).optional().describe('Art & Feeling First: the meadow remembers where a creature walked for a while (Forest Glade). Omitted = the shared behaviour, nothing drawn'),
  startHour: z.number().min(0).max(24).optional().describe('Initial clock hour for this habitat (the shared clock still advances)'),
  leaves: SceneLeafOverride.optional().describe('Per-habitat overrides for the shared falling-leaf field (still pooled, instanced and quality-scaled)'),
  floating: FloatingSchema.partial().optional().describe('Per-habitat overrides for the shared floating-debris pool'),
  water: z.object({
    shallow: ColorRef.optional(),
    deep: ColorRef.optional(),
    foam: ColorRef.optional(),
    opacity: z.number().min(0.5).max(1).optional(),
    roughness: z.number().min(0.02).max(0.5).optional(),
    envIntensity: z.number().min(0).max(2.5).optional(),
    reflectionColor: ColorRef.optional().describe('Warm canopy/sky sheen colour layered over the water\'s IBL reflection'),
    reflectionStrength: z.number().min(0).max(1).optional().describe('Strength of the Fresnel-weighted stylized reflection sheen (0 = off, the default for older scenes)'),
    waveSpeed: z.number().min(0).max(6).optional().describe('Per-habitat override of the shared ambient wave speed; omitted = environment.vfx.water.waveSpeed'),
    waveScale: z.number().min(0.05).max(8).optional().describe('Per-habitat override of the shared ambient wave scale; omitted = environment.vfx.water.waveScale'),
    rippleStrength: z.number().min(0).max(8).optional().describe('Per-habitat override of the shared ripple normal strength; omitted = environment.vfx.water.rippleStrength'),
    radiance: z.number().min(0).max(1).optional().describe('Light emitted by luminous currents, modulated by depth and moving ripples'),
    causticStrength: z.number().min(0).max(1).optional().describe('Authored strength (0..1) of the procedural caustic light network in the lit shallows; omitted = 0 (off, older scenes unchanged). The runtime multiplies it by the water quality factor'),
    causticScale: z.number().min(2).max(12).optional().describe('Spatial frequency of the caustic filament network in world metres; omitted = 5.2'),
    causticSpeed: z.number().min(0).max(4).optional().describe('Animation speed of the caustic network (0 = frozen still); omitted = 1.35'),
    causticTint: ColorRef.optional().describe('Palette colour (or #hex) of the caustic light; omitted = sun_warm'),
    drift: z.object({
      strength: z.number().min(0).max(1).describe('How bright the drifting cell outlines are (0 = off)'),
      scale: z.number().min(1).max(20).describe('Cells per metre'),
      speed: z.number().min(0).max(3).describe('How fast the cell outlines wobble and re-knit'),
      swirl: z.number().min(-0.5).max(0.5).describe('Turn rate of the whole pattern about the pond centre (rad/s): a lazy eddy'),
    }).optional().describe('Drifting cell outlines that make still water visibly move (technique moving-lake-cells); omitted = off'),
    frozen: z.boolean().optional().describe('Render the closed water tiles as a stylised frozen lake (matte ceramic ice: pale frost edge to deeper aqua centre, frost streaks and sparse cracks). Visual only: tiles stay blocked water for physics/navigation; omitted or false = ordinary liquid water'),
  }).optional().describe('Per-habitat pond look overrides (palette colours + reflection sheen); global vfx.water remains the default'),
  marine: z.object({
    fish: z.number().int().min(0).max(24).optional().describe('Small fish silhouettes swimming inside this world\'s water rects (0..24). Omitted or 0 = no fish mesh is created, so older scenes pay nothing'),
    speed: z.number().min(0).max(4).optional().describe('Multiplier on the gentle swim cadence (0 = still fish); omitted = 1'),
    colors: z.array(ColorRef).max(4).optional().describe('Palette colours (or #hex) assigned to the fish in order; omitted = coral_gold, coral_peach, coral_aqua'),
    wander: z.object({
      tailWagRad: z.number().min(0).max(1).describe('Tail wag amplitude about the tail joint (radians) at full swimming speed; a resting fish wags less'),
      tailHz: z.number().min(0.2).max(4).describe('Tail beat rate (Hz) while the fish is swimming'),
      bodyLength: z.number().min(0.05).max(0.8).optional().describe('Koi length in metres, nose to tail tip (omitted = 0.3). Koi are flat from above so the body fits the 8.5 cm water column'),
    }).optional().describe('Omitted = the original gentle elliptical swim (every existing scene). Present = wandering koi: they roam the whole pond on a non-repeating path with a tail wave'),
  }).optional().describe('Optional per-habitat marine life: one pooled opaque InstancedMesh of tiny fish, visual only (no collision, navigation, save fields or POIs)'),
  light: z.object({
    timeKeys: z.array(z.lazy(() => TimeKey)).min(2).optional().describe('This habitat\'s own day-cycle light keys (sun, sky, hemisphere, exposure, night by hour); omitted = environment.timeKeys'),
    dayGrade: z.object({ color: ColorRef, strength: z.number().min(0).max(0.5) }).optional().describe('Habitat day grade; omitted = environment.dayGrade'),
    nightGrade: z.object({ color: ColorRef, strength: z.number().min(0).max(1) }).optional().describe('Habitat night grade; omitted = environment.nightGrade'),
    gradeChroma: z.number().min(0).max(1).optional().describe('Share of each lit colour\'s own hue kept inside the grade (0 = the original luminance-only grade; higher keeps greens and pinks readable at night); omitted = 0'),
    cloudShadow: z.object({
      opacity: z.number().min(0).max(0.6).describe('Darkening at a cloud shadow centre (replaces environment.vfx.clouds.shadowOpacity for this habitat)'),
      cool: ColorRef.describe('Colour left under the cloud: the cool skylight where the sun is blocked'),
    }).optional().describe('Moving cloud shadows for this habitat; omitted = the shared neutral shadow'),
    heroNight: z.number().min(0).max(1).optional().describe('Share of the night grade that reaches creatures (1 = the full grade, the original); omitted = 1'),
  }).optional().describe('Optional per-habitat light profile (Art & Feeling First golden scene). Omitted = the shared environment light, exactly as before'),
  sunShafts: z.object({
    color: ColorRef.describe('Warm sunlit air where the shafts leave the canopy'),
    tipColor: ColorRef.optional().describe('Paler sunlit air at the dissolving far end of each shaft; omitted = color'),
    strength: z.number().min(0).max(0.5).describe('Brightness per unit of direct sunlight (0 = off)'),
    maxLength: z.number().positive().max(8).describe('Maximum shaft length in metres before it fades into the clearing'),
    canopyHeight: z.number().min(0).max(1).describe('Aperture height interpolated from the lower to the upper canopy bound'),
    shimmer: z.number().min(0).max(1).optional().describe('How much the silk strands gently breathe and drift in brightness; omitted = 0 keeps them still'),
    sway: z.number().min(0).max(0.35).optional().describe('Gentle sideways sway of the far end of each shaft in metres; omitted = 0'),
    motes: z.object({
      perBeam: z.number().int().min(0).max(16).describe('Glowing dust motes suspended in each shaft (0 = none)'),
      size: z.number().min(0.02).max(0.3).describe('Diameter of the largest mote in metres'),
      brightness: z.number().min(0).max(2).describe('Glow brightness per unit of shaft intensity'),
      color: ColorRef.optional().describe('Mote glow colour; omitted = tipColor when present, else color'),
    }).optional().describe('Warm motes drifting only inside the lit shafts; omitted = no motes'),
    beams: z.array(z.object({
      offset: z.number().min(-1.8).max(1.8).describe('Cross-sun offset as a fraction of the canopy radius; negative values sit toward the camera and values past ±1 place an authored light lane beside the crown'),
      width: z.number().positive().max(0.65).describe('Half-width of the soft ribbon at its far end, as a fraction of the canopy radius'),
      gain: z.number().min(0).max(1).describe('Relative brightness of this aperture'),
      height: z.number().min(0).max(1).optional().describe('Aperture height for this ribbon, interpolated from the lower to upper canopy bound; omitted = canopyHeight'),
      reach: z.number().min(0.25).max(1).optional().describe('Fraction of the available shaft length this ribbon travels; omitted = 1'),
    })).min(1).max(5),
  }).optional().describe('Optional stylized daylight shafts through canopy gaps in solo habitats'),
  windSand: z.object({
    density: z.number().int().min(0).max(160).optional().describe('Pooled drifting sand grains (integer 0..160). Omitted or 0 = no geometry or draw call is allocated, so older scenes pay nothing'),
    speed: z.number().min(0.2).max(3).optional().describe('Multiplier on the gentle wind-driven drift cadence (0.2..3; omitted = 1)'),
    size: z.number().min(0.4).max(2).optional().describe('Size multiplier for each grain (0.4..2; omitted = 1)'),
    color: ColorRef.optional().describe('Palette colour (or #hex) of the main sand grains; omitted = sun_dust_gold'),
    accent: ColorRef.optional().describe('Palette colour (or #hex) of the lighter accent flecks; omitted = sun_dust_peach'),
  }).optional().describe('Optional per-habitat wind-driven sand: one pooled opaque InstancedMesh of tiny warm grains skimming the ground inside the world bounds, visual only (no collision, navigation, save fields or POIs)'),
});
export type SceneAtmosphereT = z.infer<typeof SceneAtmosphere>;

export const SceneSchema = z.object({
  nameKey: LocalizationKey.optional(),
  ...doc,
  label: z.string(),
  seed: z.number().int(),
  tiles: z.array(TilePlacement),
  creatures: z.array(
    z.object({ id: z.string(), species: z.string(), variant: z.string(), name: z.string(), spawnTile: z.string() }),
  ),
  ambient: z.object({ butterflies: z.number().int(), fireflies: z.number().int(), birds: z.number().int(), clouds: z.number().int() }),
  // Optional visiting wildlife counts (src/core/wildlife.ts). Omitted or 0 = none: no geometry, no draw call, no RNG use.
  wildlife: z
    .object({
      dragonfly: z.number().int().min(0).max(4).default(0),
      frog: z.number().int().min(0).max(4).default(0),
      bee: z.number().int().min(0).max(6).default(0),
    })
    .optional()
    .describe('Visiting wildlife per kind (dragonflies hover over water, frogs hop between pond surfaces, bees visit blossom)'),
  scatterDensity: z.number().min(0).max(3),
  treeSelection: z.array(TreeSelection).optional().describe('Selected owner tree asset(s) and their sources for this habitat (Mandatory Tree Asset Reuse Policy)'),
  atmosphere: SceneAtmosphere.optional().describe('Optional seasonal atmosphere profile (season/hour, shared leaf/floating/water overrides); omitted = shared world defaults'),
  sceneByHabitat: z.record(kebab, kebab).optional().describe('Source scene IDs of composed habitat instances'),
  waterByHabitat: z.record(kebab, SceneAtmosphere.shape.water.unwrap()).optional()
    .describe('Connected garden water profiles derived from member scenes. Sky and weather stay global.'),
  compositions: Compositions.optional(),
});

// ───────────────────────────────────────────────────────────── creature
export const CreatureVariant = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for this colour-story look, e.g. creature.curlet.variant.peach.name (legacy save variant ids stay the record keys). Optional so older candidate snapshots keep parsing; required on the working content by content localization validation.'),
  rarity: Rarity,
  finish: z.string(),
  colors: z.object({
    body: ColorRef,
    belly: ColorRef,
    feet: ColorRef,
    curl: ColorRef,
    bud: ColorRef,
    cheek: ColorRef,
    eye: ColorRef,
  }),
  status: Status.optional(),
  note: z.string().optional(),
});
export const CreatureSchema = z.object({
  ...doc,
  species: z.string(),
  name: z.string(),
  epithet: z.string(),
  concept: z.string(),
  scale: z.number().positive().default(1).describe('Metric scale of the whole creature: design size to metres (1 u = 1 m). The creature is never enlarged to read at desktop-corner size; framing and silhouette do that (ADR 0022). Its height at rest must stay within standards.scale.creature.maxHeight'),
  personality: z.object({
    summary: z.string(),
    traits: z.array(z.string()),
    likes: z.array(z.string()),
    quirks: z.array(z.string()),
  }),
  silhouette: z.object({ signature: z.array(z.string()), details: z.array(z.string()) }),
  body: z.object({
    width: z.number(),
    height: z.number(),
    depth: z.number(),
    pear: z.number().describe('>0 = wider at the bottom'),
    flatBottom: z.number(),
    segments: Vec2,
  }),
  belly: z.object({ enabled: z.boolean(), size: Vec3, y: z.number() }),
  face: z.object({
    eyeLine: z.number().describe('Eye height as fraction of body height'),
    eyeSpacingDeg: z.number(),
    eyeSize: Vec2,
    highlight: z.number(),
    highlight2: z.number().default(0).describe('Radius of the small second eye highlight, lower on the eye (0 = none)'),
    cheekLine: z.number(),
    cheekSpacingDeg: z.number(),
    cheekSize: Vec2,
    mouthLine: z.number(),
    mouthSize: z.number(),
  }),
  curl: z.object({
    length: z.number(),
    baseRadius: z.number(),
    tipRadius: z.number(),
    rest: z.number().min(0).max(1).describe('Resting curl amount (0 straight .. 1 tight spiral)'),
    turns: z.number().describe('Total turning at full curl, in turns'),
    planeYawDeg: z.number(),
    leanDeg: z.number(),
    helix: z.number(),
    budRadius: z.number(),
    rings: z.number().int(),
    radial: z.number().int(),
  }),
  leaf: z
    .object({
      enabled: z.boolean(),
      along: z.number().describe('Where on the stem it grows (0 base .. 1 tip)'),
      length: z.number(),
      width: z.number(),
      thickness: z.number(),
      aroundDeg: z.number().describe('Which way it grows, around the stem: 0 = the side the curl leans toward, 180 = the opposite side'),
      liftDeg: z.number().describe('Resting angle: 0 straight out from the stem, + toward the tip, − drooping'),
      rollDeg: z.number().describe('Twist about its own length: 0 = flat face up, + turns the face toward the front'),
      fold: z.number().describe('Midrib fold: 0 flat .. 1 deep V'),
      bend: z.number().describe('Bend along its length: + curls up, − droops'),
    })
    .default({ enabled: false, along: 0.32, length: 0.26, width: 0.13, thickness: 0.03, aroundDeg: 180, liftDeg: 20, rollDeg: 0, fold: 0.3, bend: 0.25 })
    .describe('One leaf on the stem: the second silhouette feature, and the creature\'s most expressive part'),
  feet: z.object({ size: Vec3, spacing: z.number(), forward: z.number() }),
  tail: z.object({ radius: z.number(), height: z.number() }),
  motion: z.object({
    walkSpeed: z.number(),
    hopHeight: z.number(),
    turnRate: z.number(),
    radius: z.number().describe('Collision/clearance radius (u)'),
    physical: z
      .object({
        height: z.number().positive().describe('Standing collision capsule height (m), feet to top. Default: body.height x scale x metersPerUnit'),
        gravity: z.number().positive().describe('Downward acceleration (m/s²). Default: 9.81'),
        water: z.enum(['blocked', 'wade']).describe("'blocked': invisible boundary walls keep the creature out of the water; 'wade': it may enter, standing on the pond bed"),
      })
      .optional()
      .describe('Physical capsule and water policy (M04). The capsule radius is always derived: motion.radius x scale'),
    facing: z
      .object({
        enabled: z.boolean().describe('Pauses sometimes end with the creature turning to show its face to the camera'),
        chance: z.number().min(0).max(1).describe('Probability that a pause ends that way'),
        delay: z.number().min(0).describe('Seconds of standing still before it decides (s)'),
        lookLead: z.number().min(0).describe('Seconds the eyes lead the body when it turns (s)'),
        offsetDeg: z.tuple([z.number(), z.number()]).describe('How far off dead-on it settles, min and max, either side (deg): a three-quarter view reads better than a stare'),
        turnTime: z.number().positive().describe('Smoothing time of the settle turn: bigger is lazier (s)'),
        turnSpeed: z.number().positive().describe('Fastest the body turns while settling (deg/s)'),
        minTurnDeg: z.number().min(0).describe('Already within this many degrees of that: no turn (deg)'),
      })
      .default({ enabled: false, chance: 0.75, delay: 1.1, lookLead: 0.35, offsetDeg: [8, 32], turnTime: 0.5, turnSpeed: 150, minTurnDeg: 14 }),
    crowd: z
      .object({
        enabled: z.boolean().describe('Friends that walk into each other spring apart (equal and opposite) instead of passing through or dragging along'),
        spacing: z.number().min(1).describe('Personal space as a multiple of the two capsule radii: below it they start to part'),
        push: z.number().min(0).describe('Speed (m/s) a full overlap pushes them apart'),
        decay: z.number().positive().describe('How fast the bounce dies out (1/s): bigger is stiffer, smaller is bouncier'),
        restResist: z.number().min(0).max(1).describe('How much a friend resting or asleep resists being pushed: 1 never moves, 0 moves like an awake one'),
      })
      .default({ enabled: false, spacing: 1.15, push: 1.1, decay: 7, restResist: 0.85 }),
  }),
  economy: z.object({ basePointsPerMinute: z.number() }),
  defaultVariant: z.string(),
  variants: z.record(z.string(), CreatureVariant),
});
export type CreatureDefT = z.infer<typeof CreatureSchema>;

// ───────────────────────────────────────────────────────────── animation
export const KeyDef = z.union([z.tuple([z.number(), z.number()]), z.tuple([z.number(), z.number(), z.string()])]);
export const ClipDef = z.object({
  description: z.string().optional(),
  duration: z.number().positive(),
  loop: z.boolean(),
  tracks: z.record(z.string(), z.array(KeyDef)),
  events: z.array(z.object({ t: z.number(), name: z.string() })).optional(),
});
export type ClipDefT = z.infer<typeof ClipDef>;
export const AnimationSchema = z.object({
  ...doc,
  channels: z.record(z.string(), z.object({ label: z.string(), rest: z.number(), min: z.number(), max: z.number() })),
  procedural: z.object({
    breath: z.object({
      rate: z.number(),
      amount: z.number(),
      variation: z.number().min(0).max(1).default(0).describe('How much the rate and the depth of the breathing drift: 0 = a metronome'),
      skew: z.number().min(-0.8).max(0.8).default(0).describe('Shape of one breath: 0 = even, + = quick in and slow out'),
      sigh: z
        .object({ every: z.tuple([z.number(), z.number()]), scale: z.number() })
        .default({ every: [0, 0], scale: 1 })
        .describe('An occasional deeper breath: how often (s, min and max; 0 = never) and how much deeper'),
    }),
    blink: z.object({ min: z.number(), max: z.number(), duration: z.number(), doubleChance: z.number() }),
    saccade: z.object({ min: z.number(), max: z.number(), amount: z.number() }),
    curlSpring: z.object({ stiffness: z.number(), damping: z.number(), response: z.number() }),
    tailSpring: z.object({ stiffness: z.number(), damping: z.number(), response: z.number() }),
    leafSpring: z.object({ stiffness: z.number(), damping: z.number(), response: z.number() }).default({ stiffness: 70, damping: 6, response: 1 }),
    lookAt: z.object({ speed: z.number(), maxYawDeg: z.number() }),
    gait: z
      .object({
        enabled: z.boolean().describe('Planted feet stay planted while the body travels over them'),
        swing: z.array(z.tuple([z.number(), z.number()])).min(1).describe('Per foot (left, right): the part of the walk cycle it is in the air [start, end), as fractions. Must match the walk clip footL / footR tracks'),
        maxReach: z.number().positive().describe('Furthest a foot may travel from its home (u)'),
        startPhase: z.number().min(0).max(1).default(0).describe('Where in the walk cycle it starts from rest. 0.25 = one foot mid-swing and the other mid-stance, so both are at home and nothing pops'),
      })
      .default({ enabled: false, swing: [[0, 0.5], [0.5, 1]], maxReach: 0.24, startPhase: 0 }),
    inertia: z
      .object({
        lean: z.object({
          stiffness: z.number().positive(),
          damping: z.number().min(0),
          response: z.number().describe('Degrees of pitch per u/s² of acceleration: leans into a start, rocks back when braking, and settles with a little overshoot'),
        }),
        squash: z.object({
          stiffness: z.number().positive(),
          damping: z.number().min(0),
          brake: z.number().describe('Squash per u/s² of braking: weight pushes down when it stops'),
          landing: z.number().describe('Squash impulse per u/s of landing speed: a hop absorbs its landing and rebounds'),
          landingMin: z.number().min(0).describe('Slowest landing that counts (u/s): the little steps of a walk do not, a hop does'),
        }),
        anticipation: z.object({
          time: z.number().min(0).describe('Seconds it crouches before setting off from rest (0 = no wind-up)'),
          squash: z.number().describe('How far it sinks while it crouches'),
          lean: z.number().describe('Degrees it rocks back while it crouches'),
          stiffness: z.number().positive().default(260).describe('How quickly the crouch is reached; it springs back up past rest when it sets off'),
          damping: z.number().min(0).default(22),
        }),
      })
      .default({ lean: { stiffness: 60, damping: 8, response: 0 }, squash: { stiffness: 90, damping: 9, brake: 0, landing: 0, landingMin: 1 }, anticipation: { time: 0, squash: 0, lean: 0, stiffness: 260, damping: 22 } }),
    posture: z
      .object({
        slump: z.number().describe('How much flatter a tired creature sits (squash at zero energy)'),
        droop: z.number().describe('Degrees its leaf droops at zero energy'),
      })
      .default({ slump: 0, droop: 0 }),
    flight: z
      .object({
        curlPerVy: z.number().describe('Degrees of curlBend lagging each m/s of vertical speed in a hop: dragged back while it rises, flopping forward while it falls, settling past rest on touchdown. 0 = none'),
        leafPerVy: z.number().describe('Degrees of leaf lift lagging each m/s of vertical speed in a hop. 0 = none'),
      })
      .default({ curlPerVy: 0, leafPerVy: 0 }),
    bank: z
      .object({
        damp: z.number().positive().describe('How quickly the bank follows the turn rate (1/s): it eases in and out, never a jerk'),
        response: z.number().describe('Degrees of roll per rad/s of turning: it tips into a turn. 0 = no banking'),
        limit: z.number().positive().describe('Fastest turn rate the bank responds to (rad/s)'),
      })
      .default({ damp: 6, response: 0, limit: 2 }),
    fade: z.number(),
  }),
  clips: z.record(z.string(), ClipDef),
});
export type AnimationDefT = z.infer<typeof AnimationSchema>;

// ───────────────────────────────────────────────────────────── behaviour
export type StepT =
  | { do: 'goto'; target: 'poi' | 'random' | 'explore' | 'player' | 'entity' | 'stimulus'; tag?: string; radius?: number; near?: number; speed?: number }
  | { do: 'face'; target: 'poi' | 'camera' | 'entity' | 'water' | 'random' | 'stimulus' }
  | { do: 'anim'; clip: string; loops?: number; duration?: number }
  | { do: 'wait'; min: number; max: number; idle?: 'look' | 'still' | 'rest' | 'sleep' }
  | { do: 'emote'; kind: string }
  | { do: 'needs'; energy?: number; curiosity?: number; joy?: number }
  | { do: 'chance'; p: number; then: StepT[] }
  | { do: 'pick'; options: StepT[][] }
  | { do: 'special'; name: string; duration?: number }
  | { do: 'signature'; else?: StepT[] };
export const StepDef: z.ZodType<StepT> = z.lazy(() =>
  z.union([
    z.object({ do: z.literal('goto'), target: z.enum(['poi', 'random', 'explore', 'player', 'entity', 'stimulus']), tag: z.string().optional(), radius: z.number().optional(), near: z.number().optional(), speed: z.number().optional() }),
    z.object({ do: z.literal('face'), target: z.enum(['poi', 'camera', 'entity', 'water', 'random', 'stimulus']) }),
    z.object({ do: z.literal('anim'), clip: z.string(), loops: z.number().optional(), duration: z.number().optional() }),
    z.object({ do: z.literal('wait'), min: z.number(), max: z.number(), idle: z.enum(['look', 'still', 'rest', 'sleep']).optional() }),
    z.object({ do: z.literal('emote'), kind: z.string() }),
    z.object({ do: z.literal('needs'), energy: z.number().optional(), curiosity: z.number().optional(), joy: z.number().optional() }),
    z.object({ do: z.literal('chance'), p: z.number().min(0).max(1), then: z.array(StepDef) }),
    z.object({ do: z.literal('pick'), options: z.array(z.array(StepDef)) }),
    z.object({ do: z.literal('special'), name: z.string(), duration: z.number().optional() }),
    z.object({ do: z.literal('signature'), else: z.array(StepDef).optional() }).describe("This body form's own flourish (behavior.signatures[family]); `else` when it has none"),
  ]),
);
export const BehaviorDef = z.object({
  label: z.string(),
  description: z.string(),
  weight: z.number().min(0),
  cooldown: Vec2,
  when: z
    .object({
      minEnergy: z.number().optional(),
      maxEnergy: z.number().optional(),
      day: z.boolean().optional(),
      night: z.boolean().optional(),
      minJoy: z.number().optional(),
      minCuriosity: z.number().optional(),
    })
    .optional(),
  score: z.object({
    base: z.number(),
    fatigue: z.number().optional().describe('× (1 - energy)'),
    energy: z.number().optional().describe('× energy'),
    curiosity: z.number().optional(),
    joy: z.number().optional(),
    night: z.number().optional(),
    day: z.number().optional(),
  }),
  mode: z.enum(['active', 'rest', 'sleep', 'play']).describe('Drives need dynamics while running'),
  steps: z.array(StepDef),
});
export type BehaviorDefT = z.infer<typeof BehaviorDef>;
/** What in the world can set a reaction off (Bible 05, causal behaviour): a stimulus lands near the creature and it may notice. */
export const STIMULI = ['leaf', 'petal', 'rain', 'puddle', 'leaf_pile', 'snow', 'snow_release', 'gust_leaf', 'butterfly', 'snowfall', 'friend', 'thunder', 'gust', 'rainbow', 'sunset', 'shared', 'cursor'] as const;
export const ReactionTrigger = z.object({
  stimuli: z.array(z.enum(STIMULI)).min(1).describe('What in the world sets it off: a leaf or petal reaching the ground, rain setting in (the world passes the nearest reachable shelter as the position), a puddle / leaf pile / settling snow it walked up to, a crown shaking off its snow, leaves a gust picked up off the ground, a butterfly drifting close, snowfall settling on the creature itself (the sky above it is the position), a friend it has not greeted for a while coming close (the friend is the position; the friend answers a moment later), the rainbow appearing after a shower or the sun reaching the golden hour (a point toward it), a nearby friend noticing something (`shared`: the thing it noticed), the cursor coming back after a while away (`cursor`: the cursor)'),
  radius: z.number().positive().describe('How close to the creature it has to land to be noticed (u)'),
  chance: z.number().min(0).max(1).describe('Probability that a stimulus within range is noticed, before curiosity and distance'),
  curiosity: z.number().min(0).max(1).describe('How much its curiosity scales that chance: 0 = not at all; 1 = a bored creature notices nothing and a curious one twice as often'),
  falloff: z.number().min(0).max(1).default(0.5).describe('How much less likely it is at the very edge of the radius than right beside it'),
  interrupts: z.array(z.string()).describe('Behaviours it may interrupt. Between behaviours it always may; a sleeping creature never notices'),
});
export type ReactionTriggerT = z.infer<typeof ReactionTrigger>;
export const BehaviorSchema = z.object({
  ...doc,
  needs: z.record(
    z.string(),
    z.object({ label: z.string(), start: z.number(), active: z.number(), rest: z.number(), sleep: z.number(), play: z.number(), night: z.number() }),
  ),
  selection: z.object({
    temperature: z.number().describe('Softmax temperature: lower = more predictable choices'),
    repeatPenalty: z.number().describe('Score multiplier loss for recently chosen behaviours'),
    historySize: z.number().int(),
    idleGap: Vec2.default([1.5, 4.5]).describe('Seconds of quiet idling between behaviours (calm pacing)'),
  }),
  behaviors: z.record(z.string(), BehaviorDef),
  reactions: z.record(
    z.string(),
    z.object({ description: z.string(), cooldown: z.number(), priority: z.number(), steps: z.array(StepDef), sleeping: z.array(StepDef).optional(), trigger: ReactionTrigger.optional() }),
  ),
  signatures: z.record(z.string(), z.object({
    label: z.string().describe('The personality the flourish shows (matches the body form\'s talent)'),
    tempo: z.number().min(0.6).max(1.5).describe('Playback rate of this body form\'s gestures: >1 brisk, <1 slow and soft'),
    steps: z.array(StepDef).min(1).describe('The flourish a `signature` step plays'),
  })).optional().describe('Art & Feeling First: each body form\'s own way of greeting and being happy, keyed by family. Omitted = every family the same'),
  living: z.object({
    company: z.object({
      reply: z.tuple([z.number().positive(), z.number().positive()]),
      chance: z.number().min(0).max(1),
      tired: z.number().min(0).max(1),
      distance: z.number().positive(),
      play: z.object({ lead: z.array(StepDef), answer: z.array(StepDef) }),
      settle: z.object({ lead: z.array(StepDef), answer: z.array(StepDef) }),
      playfulTouch: z.array(StepDef),
      quietTouch: z.array(StepDef),
    }).optional().describe('Optional call and response after both friends accept a greeting, plus touch follow-through'),
    discoveries: z.record(kebab, z.object({
      tags: z.array(z.string()).min(1),
      chance: z.number().min(0).max(1),
      steps: z.array(StepDef).min(1),
    })).optional().describe('Local gestures after investigating a matching point of interest'),
    shared: z.object({
      stimuli: z.array(z.enum(STIMULI)).describe('What a friend notices that the friends near it turn to look at too'),
      radius: z.number().positive().describe('How far away a friend still follows the look (m)'),
      delay: z.tuple([z.number().nonnegative(), z.number().nonnegative()]).describe('Seconds before a friend follows the look: [min, max]'),
    }).optional().describe('Joint attention: one friend notices something, the others follow its gaze a beat later'),
    cursor: z.object({
      radius: z.number().positive().describe('How close to the cursor (on the ground) a friend keeps eye contact with it (m)'),
      greetAfter: z.number().nonnegative().describe('Seconds the cursor has to have been away for its return to earn a greeting'),
    }).optional().describe('Cursor awareness: idle, awake friends near the cursor follow it with their eyes; it is the lowest gaze priority'),
    rainbow: z.number().min(0).max(1).optional().describe('Rainbow visibility at which friends notice it (one `rainbow` stimulus per rainbow)'),
    staging: z.number().min(0).max(0.6).optional().describe('For a far-away moment (rainbow, sunset): how much of its turn a friend keeps toward the viewer, so the face still reads (0 = turns its back fully to the spectacle)'),
    sunsetLabel: z.string().optional().describe('The time-of-day key label at which friends may pause to watch the sun go down (one `sunset` stimulus per evening)'),
  }).optional().describe('Living World samples (ADR 0066): world moments and the player that friends react to. Omitted = none of it'),
});
export type BehaviorDocT = z.infer<typeof BehaviorSchema>;

// ───────────────────────────────────────────────────────────── environment
export const TimeKey = z.object({
  hour: z.number().min(0).max(24),
  label: z.string(),
  sunAzimuth: z.number(),
  sunElevation: z.number(),
  sunColor: ColorRef,
  sunIntensity: z.number(),
  shadowIntensity: z.number(),
  hemiSky: ColorRef,
  hemiGround: ColorRef,
  hemiIntensity: z.number(),
  envIntensity: z.number(),
  skyTop: ColorRef,
  skyBottom: ColorRef,
  exposure: z.number(),
  night: z.number().min(0).max(1),
});
export type TimeKeyT = z.infer<typeof TimeKey>;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export const PRECIPITATION = ['clear', 'rain', 'snow'] as const;
const Unit = z.number().min(0).max(1);
const Rate = z.number().min(0).max(5);
const WeatherPhase = z.object({
  season: z.enum(SEASONS),
  mode: z.enum(PRECIPITATION),
  intensity: Unit,
  seconds: z.number().min(1),
});
const WeatherDef = z.object({
  cycle: z.array(WeatherPhase).min(1),
  transition: z.number().positive().describe('Seconds for the precipitation and seasonal envelope to ease toward a new state'),
  density: z.number().int().min(0).max(512),
  rainSpeed: z.number().positive(),
  snowSpeed: z.number().positive(),
  height: z.number().positive().describe('Emission height above the tallest object (m)'),
  rainColor: ColorRef,
  snowColor: ColorRef,
  overcastColor: ColorRef.default('fill_cool'),
  overcast: Unit,
  ...GroundWeatherSchema.shape,
}).default({
  cycle: [{ season: 'summer', mode: 'clear', intensity: 0, seconds: 240 }],
  transition: 2.5, density: 320, rainSpeed: 7.5, snowSpeed: 0.9, height: 1.5,
  rainColor: 'water_shallow', snowColor: 'water_foam', overcastColor: 'fill_cool', overcast: 0.44,
  temperature: { curve: { ...TEMPERATURE_DEFAULT.curve }, dayAmp: TEMPERATURE_DEFAULT.dayAmp },
  drying: { ...DRYING_DEFAULT },
});
const SurfaceProfile = z.object({
  kind: z.enum(['grass', 'soil', 'stone', 'water', 'sand']),
  retention: Unit.describe('Depression capacity: share of maximum puddle coverage a surface cell can hold'),
  softness: Unit.describe('How much a contact may deform and mark this ground'),
  snowGrip: Unit.describe('How readily falling snow settles on this surface'),
  porosity: Unit.default(0.5).describe('How much a wet surface darkens and holds moisture: soil and turf soak, stone sheds (gloss, not dark)'),
});
const SurfaceDefWeather = z.object({
  hz: z.number().min(2).max(15).describe('Fixed surface simulation ticks per second'),
  wetting: Rate,
  evaporation: Rate,
  pooling: Rate,
  draining: Rate,
  puddleThreshold: Unit,
  snowfall: Rate,
  melt: Rate,
  snowDepth: z.number().min(0.01).max(0.3).describe('Maximum packed depth (m)'),
  leafDeposit: Unit,
  leafDecay: Rate,
  leafDrift: Rate,
  recovery: Rate,
  grassRecovery: Rate,
  trackLife: z.number().positive(),
  shelter: Unit,
  canopyRadius: z.number().positive().describe('Relative canopy coverage radius (0.27 matches the canopy geometry)'),
  contacts: z.object({ carry: Unit, dry: Rate, deform: Unit, scatter: Unit, volume: Unit, mute: z.boolean() }),
  initial: z.array(z.object({ tile: z.string(), cell: z.number().int().nonnegative(), kind: z.enum(['puddle', 'leaves', 'snow']), amount: Unit })).default([]),
  profiles: z.record(z.string(), SurfaceProfile),
  ...GroundSurfaceSchema.shape,
}).default({
  hz: 8, wetting: 0.115, evaporation: 0.014, pooling: 0.075, draining: 0.019, puddleThreshold: 0.23,
  snowfall: 0.044, melt: 0.011, snowDepth: 0.115, leafDeposit: 0.24, leafDecay: 0.0012, leafDrift: 0.022,
  recovery: 0.045, grassRecovery: 1.4, trackLife: 48, shelter: 0.88, canopyRadius: 0.27,
  contacts: { carry: 0.66, dry: 0.14, deform: 0.44, scatter: 0.55, volume: 0.2, mute: true },
  initial: [],
  profiles: {
    g: { kind: 'grass', retention: 0.35, softness: 0.42, snowGrip: 1, porosity: 0.78 },
    p: { kind: 'stone', retention: 0.19, softness: 0.08, snowGrip: 0.66, porosity: 0.22 },
    s: { kind: 'soil', retention: 0.9, softness: 0.88, snowGrip: 0.88, porosity: 0.92 },
    w: { kind: 'water', retention: 0, softness: 0, snowGrip: 0, porosity: 0 },
  },
  ...GROUND_SURFACE_DEFAULT,
});
export const AtmosphericSunlightSchema = z.object({
  tiers: z.record(z.enum(['low', 'medium', 'high']), z.object({
    steps: z.number().int().min(0).max(32),
    resolution: z.number().min(0).max(0.75),
    particles: z.number().min(0).max(1),
    samples: z.number().int().min(0).max(4),
  })),
  connectedLimit: z.object({ steps: z.number().int().min(1).max(32), resolution: z.number().positive().max(0.75) }),
  softness: z.number().positive().max(0.25),
  edge: z.number().positive(),
  depthTolerance: z.number().positive(),
  weatherCutoff: z.number().positive().max(1),
  daylightFade: z.number().positive().max(1),
  middayStrength: z.number().min(0).max(1),
  canopyClearance: z.number().min(0).max(2)
    .describe('Metres the sampling volume extends above the tallest measured object, so shafts start above the canopy'),
  groundFade: z.number().positive().max(1.5).describe('Metres above the terrain over which scattering fades in'),
  topFade: z.number().positive().max(2).describe('Metres below the volume top over which scattering fades out'),
  moonlight: z.number().min(0).max(1).describe('Default night scattering as a fraction of a profile\'s daytime strength (before the far dimmer moon intensity)'),
  moonTint: z.string().regex(/^#[0-9a-fA-F]{6}$/).describe('Default cool tint of night rays and motes (replaces the warm daytime tint, then × moon colour)'),
  minStrength: z.number().min(0).max(0.5).describe('Below this volume intensity the shafts cannot be seen in the final frame, so the pass is skipped (developer ray views still draw them)'),
  windDrift: z.number().min(0).max(1),
  particleThreshold: z.number().min(0).max(0.69),
  particleSize: z.number().positive().max(0.1),
  profiles: z.record(kebab, z.object({
    strength: z.number().min(0).max(3),
    density: z.number().min(0).max(2),
    height: z.number().positive().max(5).describe('Minimum volume height above the terrain; the measured canopy can raise it'),
    length: z.number().positive().max(12).describe('Minimum marched distance along the view ray; a taller volume lengthens it to reach the ground'),
    tint: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    particles: z.number().int().min(0).max(96),
    particleTint: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    moonlight: z.number().min(0).max(1).optional().describe('Moonlight scattering strength here; omitted = strength × atmosphericSunlight.moonlight'),
    moonTint: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe('Cool tint of night rays and motes here; omitted = atmosphericSunlight.moonTint'),
    directSky: z.boolean().optional().describe('False blocks the shared directional light within this sheltered habitat'),
  })),
});
export type AtmosphericSunlightT = z.infer<typeof AtmosphericSunlightSchema>;


export const SolarConfigSchema = z.object({
  artisticArc: z.object({
    sunriseHour: z.number().min(0).max(12).describe('Local hour the artistic sun crosses the eastern horizon'),
    sunsetHour: z.number().min(12).max(24).describe('Local hour it crosses the western horizon; solar noon is midway'),
    peakElevation: z.number().min(10).max(90).describe('Elevation in degrees at solar noon, due south of the zenith'),
    reference: z.array(z.tuple([z.number().min(0).max(24), z.number().min(-90).max(90)])).min(2)
      .describe('Artistic [hour, elevation°] targets the continuous arc must pass within the validator tolerance'),
    tolerance: z.number().positive().max(10).describe('Allowed degrees between the arc and each reference target'),
    palette: z.object({
      sunrise: z.number().min(0).max(12).describe('Hour of the colour keys\' sunrise'),
      sunset: z.number().min(12).max(24).describe('Hour of the colour keys\' sunset'),
    }).optional().describe('Where the authored colour keys put sunrise and sunset: the clock is remapped so they land on the arc\'s real horizon crossings. Omitted = no remap'),
  }).describe('Default 24-hour sun path: a tilted great circle from the east horizon, over the south, to the west horizon'),
  studioKeyFollow: z.number().min(0).max(1)
    .describe('How far the image-based key softbox climbs toward a sun that is above it (0 = fixed elevation, 1 = with the sun)'),
  studioKeyStep: z.number().min(1).max(20).describe('Degrees between re-bakes of the image-based key elevation'),
  fullLightElevation: z.number().positive().max(40),
  twilightElevation: z.number().min(-24).negative(),
  shadowIntervalMs: z.number().min(0).max(250),
  shadowChangeDegrees: z.number().positive().max(2),
  overcastFill: z.number().min(0).max(1),
  moon: z.object({
    fullElevation: z.number().positive().max(1).describe('Moon height (world-up component) at which its light reaches full strength'),
    intensity: z.number().min(0).max(1).describe('Direct moonlight intensity at full strength (the sun key is ~3)'),
    color: ColorRef.describe('Moonlight with the moon high: silver white / pale blue'),
    horizonColor: ColorRef.describe('Moonlight with the moon low: cool lavender / soft indigo'),
  }).describe('The moon shares the sun\'s orbit exactly opposite it (ADR 0075); only its light is configured here'),
});
export type SolarConfigT = z.infer<typeof SolarConfigSchema>;


export const EnvironmentSchema = z.object({
  solar: SolarConfigSchema.optional(),
  atmosphericSunlight: AtmosphericSunlightSchema.optional(),
  ...doc,
  clock: z.object({
    mode: z.enum(['accelerated', 'local', 'fixed']),
    cycleMinutes: z.number().positive(),
    startHour: z.number(),
    fixedHour: z.number(),
  }),
  timeKeys: z.array(TimeKey),
  shadows: z.object({ radius: z.number(), bias: z.number(), normalBias: z.number(), extent: z.number() }),
  fill: z.object({ color: ColorRef, intensity: z.number(), azimuth: z.number(), elevation: z.number() }),
  studio: z
    .object({
      enabled: z.boolean().describe('false = three\'s RoomEnvironment (the Milestone 01 look)'),
      blur: z.number().min(0).max(0.5).describe('PMREM blur sigma: higher = a softer, broader reflection'),
      sky: z.object({
        top: z.string(),
        horizon: z.string(),
        ground: z.string(),
        topIntensity: z.number(),
        horizonIntensity: z.number(),
        groundIntensity: z.number(),
      }),
      lights: z.array(
        z.object({
          id: z.string(),
          color: z.string(),
          intensity: z.number().describe('Radiance of the softbox (HDR: above 1 is a light)'),
          azimuthDeg: z.number().describe('0 = the sun\'s direction (the whole studio is turned to the sun every frame)'),
          elevationDeg: z.number(),
          size: z.number().describe('Edge of the square softbox at 10 units'),
          softness: z.number().min(0).max(1).describe('0 = hard disc, 1 = smooth glow'),
        }),
      ),
    })
    .default({
      enabled: false,
      blur: 0.04,
      sky: { top: '#e8f1ff', horizon: '#fff3e3', ground: '#d9c8ad', topIntensity: 0.85, horizonIntensity: 0.7, groundIntensity: 0.35 },
      lights: [],
    })
    .describe('Miniature photo-studio image-based light: soft gradient dome plus softboxes (Bible 07)'),
  haze: z
    .object({
      density: z.number().min(0).max(0.2).describe('Exponential density per metre of camera distance; 0 = off'),
    })
    .default({ density: 0 })
    .describe('Atmospheric depth: every world material drifts toward the sky horizon colour with distance, so layered depth reads without moving anything'),
  toy: z.object({
    ink: z.string().regex(/^#[0-9a-f]{6}$/i),
    edge: z.number().min(0.01).max(1),
    strength: z.number().min(0).max(1),
    shade: z.number().min(0).max(1),
    spawnGap: z.number().nonnegative(),
    dockLift: z.number().min(0).max(0.1),
    glanceSeconds: z.number().positive(),
    rustle: z.number().min(0).max(1),
  }).optional(),
  dayGrade: z
    .object({
      color: ColorRef.describe('Warm tint the lit colours drift toward by day (luminance-normalised)'),
      strength: z.number().min(0).max(0.5).describe('0 = no grade; the share of every daytime lit colour replaced by its luminance in the tint: lowers saturation and warms the whole world together'),
    })
    .default({ color: '#FFE6C8', strength: 0 })
    .describe('V01 soft day grade: one shared, reversible colour pass so greens, pinks and browns sit in one muted, warm palette (0 = off)'),
  nightGrade: z
    .object({
      color: ColorRef.describe('Moonlight tint the lit colours drift toward at night (luminance-normalised)'),
      strength: z.number().min(0).max(1).describe('0 = no grade; 1 = fully monochrome tint at full night'),
      chroma: z.number().min(0).max(1).optional()
        .describe('Share of each lit colour\'s own hue kept inside the night grade (ADR 0075: no uniform blue wash; 0 = luminance-only). Applied with the night, so daytime is unchanged; a habitat light profile\'s gradeChroma overrides it'),
    })
    .default({ color: 'night_grade', strength: 0.5 })
    .describe('Night colour grade in the world shader. Emissive light (bud, fireflies, glowcaps) is excluded so it stays warm.'),
  wind: WindDef,
  grass: GrassDef,
  weather: WeatherDef,
  surfaces: SurfaceDefWeather,
  foliage: FoliageSchema.default({ snow: { ...FOLIAGE_DEFAULT.snow }, grid: { ...FOLIAGE_DEFAULT.grid } }),
  creatureWeather: CreatureWeatherSchema.default({ ...CREATURE_WEATHER_DEFAULT }).describe('Weather carried on the creature itself (P03 WP5): a soaked coat darkens and drips, snow settles on a standing creature, a loaded one shakes off'),
  camera: z.object({
    default: z.string(),
    presets: z.record(
      z.string(),
      z.object({ label: z.string(), yaw: z.number(), pitch: z.number(), fov: z.number(), zoom: z.number(), target: Vec3 }),
    ),
    framings: z
      .record(
        z.enum(['diorama', 'cozy', 'creature']),
        z.object({
          zoom: z.number().positive().describe('Zoom relative to the distance that fits the whole diorama'),
          follow: z.number().min(0).max(1).describe('How far the camera target moves from the diorama centre toward the creature (0 = fixed, 1 = on the creature)'),
        }),
      )
      .default({ diorama: { zoom: 1, follow: 0 }, cozy: { zoom: 1.8, follow: 0.35 }, creature: { zoom: 3.2, follow: 0.9 } })
      .describe('Framings shared by the Studio and the desktop window. A creature is 0.9 m tall in a 6 m diorama (ADR 0022): it reads through framing, never through size'),
    cutaway: z
      .object({
        enabled: z.boolean().describe('Cut a see-through hole in `cutaway` materials where they hide the creature'),
        radius: z.number().positive().describe('Radius (m) of the hole around the line of sight to the creature'),
        softness: z.number().min(0).max(1).describe('Share of the radius over which the hole fades out (0 = hard edge)'),
        fadeDistance: z.number().positive().describe('Distance (m) in front of the creature over which the hole fades in, so nothing beside the creature pops'),
        backing: z
          .number()
          .positive()
          .default(0.4)
          .describe(
            'Radius (m) around the line of sight that is always cut, because the creature itself is behind it. Further out the hole is cut only where ground lies behind it (inside the diorama footprint), so a creature at the edge never opens a window onto the backdrop or, in the desktop window, onto the desktop',
          ),
      })
      .default({ enabled: true, radius: 0.85, softness: 0.45, fadeDistance: 0.8, backing: 0.4 })
      .describe('Creature-focus cutaway: tall foliage between the camera and the creature gets a dithered hole, so a creature walking behind a crown never disappears (ADR 0022)'),
    world: z
      .object({
        projection: z.literal('orthographic').describe('The gameplay camera is orthographic (Bible 16, ADR 0038)'),
        yaw: z.number().describe('Fixed camera yaw in degrees. 45° is the approved Hero 3/4 composition, not strict isometric'),
        pitch: z.number().min(8).max(80).describe('Fixed camera elevation in degrees. Player input never changes yaw or pitch'),
        margin: z.number().min(0.5).max(0.995).describe('Share of the viewport the fit points may occupy when fitting a habitat or the world'),
        panMargin: z.number().min(0).max(10).describe('Extra world metres the visible rectangle may overhang the outer world bounds when panning'),
        damping: z.number().positive().describe('Exponential damping rate for zoom transitions (1/s)'),
        panDamping: z.number().positive().describe('Exponential damping rate for pan/focus transitions (1/s)'),
        closeHeightFactor: z.number().min(0.15).max(0.9).describe('Close-up orthographic height as a fraction of the default habitat-fit height'),
        worldHeightFactor: z.number().min(0.7).max(1.2).describe('At or above this fraction of the whole-world fit height the view classifies as world overview'),
        closeVisibleMax: z.number().int().min(1).max(8).describe('Maximum visible tile chunks that still count as close-up'),
        worldMinVisible: z.number().int().min(1).max(64).describe('Minimum visible tile chunks that count as world overview'),
        hysteresisTiles: z.number().int().min(0).max(8).describe('Extra visible tiles granted to the previous label before switching (prevents flicker)'),
        zoomOutMax: z.number().min(1).max(3).describe('Maximum zoom-out as a multiple of the whole-world fit height'),
        minZoomIn: z.number().min(0.2).max(1).describe('Closest zoom as a fraction of the close-up height'),
      })
      .default({ projection: 'orthographic', yaw: 45, pitch: 33, margin: 0.9, panMargin: 0.9, damping: 8.5, panDamping: 13, closeHeightFactor: 0.52, worldHeightFactor: 0.9, closeVisibleMax: 5, worldMinVisible: 22, hysteresisTiles: 2, zoomOutMax: 1.35, minZoomIn: 0.75 })
      .describe('Orthographic fixed-perspective World Camera (Bible 16). Free pan/zoom/focus; yaw and pitch are never player-controlled')
  }),
  backdrops: z.record(
    z.string(),
    z.object({ label: z.string(), mode: z.enum(['sky', 'gradient', 'transparent']), top: ColorRef.optional(), bottom: ColorRef.optional() }),
  ),
  world: z
    .object({
      capacity: z.object({
        maxHabitats: z.number().int().min(1).max(8),
        tilesPerHabitat: z.number().int().min(9).max(9),
        maxTiles: z.number().int().min(9).max(72),
        grid: z.tuple([z.number().int().min(3).max(12), z.number().int().min(3).max(12)]),
      }).describe('Initial supported world capacity: 4 connected 3×3 habitats = 36 tiles in a 6×6 arrangement'),
      slots: z.array(z.object({
        scene: z.string().describe('Registered Habitat scene id used for this slot'),
        origin: z.tuple([z.number().int().min(0).max(9), z.number().int().min(0).max(9)]).describe('Tile-grid origin of this habitat inside the 6×6 world (top-left tile coordinate)'),
      })).describe('Connected-world slot layout. A solo habitat is a one-slot world; the Lab uses the four production habitats'),
      atmosphereFrom: z.string().nullable().default(null).describe('Habitat scene whose optional atmosphere profile supplies the shared world season/hour/water/leaf tuning in multi-habitat worlds (one shared global season and weather)'),
    })
    .default({
      capacity: { maxHabitats: 4, tilesPerHabitat: 9, maxTiles: 36, grid: [6, 6] as [number, number] },
      slots: [
        { scene: 'forest-glade', origin: [0, 0] as [number, number] },
        { scene: 'moonbell-springs', origin: [3, 0] as [number, number] },
        { scene: 'sakura-retreat', origin: [0, 3] as [number, number] },
        { scene: 'autumn-hollow', origin: [3, 3] as [number, number] },
      ],
      atmosphereFrom: 'autumn-hollow',
    })
    .describe('Persistent-world layout and capacity (Bible 16 Pillar 2). Rendering chunks are separate from logical world ownership'),
  adaptive: z
    .object({
      overview: z.object({
        cullMargin: z.number().min(0).max(4).describe('Extra world metres a chunk may lie outside the frustum before it is culled'),
        lod1BelowPx: z.number().min(1).max(120).describe('World overview: projected height below which ordinary props drop from LOD0 to LOD1'),
        hideBelowPx: z.number().min(0.5).max(80).describe('World overview: projected height below which low-importance decor drops to LOD2 (culled)'),
        hysteresisPx: z.number().min(0).max(20).describe('Screen-space LOD hysteresis in pixels'),
        minDwellSeconds: z.number().min(0).max(10).describe('Minimum time a prop stays at a new LOD before changing again'),
        particleScale: z.number().min(0.05).max(1).describe('Rendered particle/precipitation budget multiplier in world overview (weather state itself keeps running)'),
        vegetationScale: z.number().min(0).max(1).describe('Scatter/grass instance draw fraction in world overview'),
        shadows: z.boolean().describe('Keep directional shadow-map casters in world overview; false relies on shading/contact shadows there'),
        post: z.boolean().describe('Keep post-processing (GTAO composer) in world overview'),
      }),
      simulation: z.object({
        activeRadius: z.number().min(1).max(30).describe('Creatures within this ground radius of the camera target, visible and interacting, run high-activity AI'),
        reducedDecisionHz: z.number().min(0.5).max(30).describe('Visible distant creatures: brain decision tick rate; motion/physics continue every tick'),
        dormantDecisionHz: z.number().min(0.1).max(10).describe('Off-screen non-interacting creatures: brain decision tick rate; logical progression and path follow continue'),
        keepPhysicsEveryTick: z.boolean().describe('Physics/motion stays every tick for all creatures so LOD never teleports a creature or breaks navigation'),
      }),
    })
    .default({
      overview: { cullMargin: 0.8, lod1BelowPx: 24, hideBelowPx: 14, hysteresisPx: 3, minDwellSeconds: 0.8, particleScale: 0.3, vegetationScale: 0.18, shadows: false, post: false },
      simulation: { activeRadius: 5.5, reducedDecisionHz: 6, dormantDecisionHz: 1, keepPhysicsEveryTick: true },
    })
    .describe('Central adaptive rendering & simulation policy (Bible 16 Pillar 5, ADR 0039). Targets are provisional; measured results live in reports/world-scalability'),
  vfx: z.object({
    leaves: z.object({
      rateScale: z.number(),
      fallSpeed: z.number(),
      flutter: z.number(),
      life: z.number(),
      groundLife: z.number(),
      landRipple: z.number().min(0).default(0).describe('Strength of the ripple when a leaf or a petal lands on water (0 = none)'),
      ...LeafLitterSchema.shape,
    }),
    petals: PetalSchema.default({ ...PETAL_DEFAULT }),
    fireflies: z.object({ color: ColorRef, size: z.number(), speed: z.number(), budAttraction: z.number() }),
    butterflies: z.object({ colors: z.array(ColorRef), speed: z.number(), landChance: z.number() }),
    birds: z.object({ visitEvery: Vec2, stay: Vec2, colors: z.array(ColorRef) }),
    // Habitat wildlife (src/core/wildlife.ts): per-kind tuning. colors are ordered [body, accent, wing/belly]; a scene opts in by count only.
    wildlife: z.object({
      dragonfly: WildlifeKindSchema,
      frog: WildlifeKindSchema,
      bee: WildlifeKindSchema,
    }).optional().describe('Visiting wildlife tuning shared by every habitat that asks for it (scene.wildlife chooses the counts)'),
    clouds: z.object({ speed: z.number(), height: z.number(), scale: z.number(), shadowOpacity: z.number(), area: z.number() }),
    water: z.object({
      shallow: ColorRef,
      deep: ColorRef,
      foam: ColorRef,
      waveSpeed: z.number(),
      waveScale: z.number(),
      rippleStrength: z.number(),
      opacity: z.number(),
    }).extend(WaterLayersSchema.shape),
    floating: FloatingSchema.default(() => FloatingSchema.parse({})),
    emotes: z.object({ scale: z.number(), rise: z.number(), life: z.number() }),
    contactShadow: z.object({ opacity: z.number(), softness: z.number(), footScale: z.number().positive().default(1).describe('Scale of the soft shadow under a creature against its old size: below 1 keeps it inside the feet') }),
    dust: z.object({ enabled: z.boolean(), opacity: z.number() }),
  }),
});
export type EnvironmentDefT = z.infer<typeof EnvironmentSchema>;

// ───────────────────────────────────────────────────────────── economy
export const EconomySchema = z.object({
  ...doc,
  currency: z.object({ id: z.string(), name: z.string(), plural: z.string(), icon: z.string() }),
  rarities: z.record(
    z.string(),
    z.object({ label: z.string(), nameKey: LocalizationKey.describe('Catalog key for the rarity name, e.g. rarity.common.name'), color: ColorRef, weight: z.number(), pointsMultiplier: z.number(), order: z.number().int() }),
  ),
  passive: z.object({
    moodBonus: z.number().describe('Extra multiplier at full joy'),
    sleepMultiplier: z.number(),
    offlineEfficiency: z.number(),
    offlineCapHours: z.number(),
    popupEvery: Vec2,
  }),
  eggs: z.record(
    z.string(),
    z.object({
      label: z.string(),
      nameKey: LocalizationKey.describe('Catalog key for the egg name, e.g. egg.meadow_egg.name'),
      cost: z.number(),
      hatchMinutes: z.number(),
      pool: z.array(z.object({ species: z.string(), weight: z.number() })),
      rarityWeights: z.record(z.string(), z.number()),
      status: Status,
    }),
  ),
  colorGacha: z.object({ cost: z.number(), rerollCost: z.number(), status: Status, note: z.string() }),
  objectVariants: z.array(z.object({ object: z.string(), variant: z.string(), cost: z.number(), status: Status })),
  tileUnlocks: z.array(z.object({ id: z.string(), label: z.string(), nameKey: LocalizationKey.describe('Catalog key for the shop tile unlock name, e.g. tile_unlock.expand_meadow.name'), type: z.string(), cost: z.number(), status: Status })),
  incubator: z.object({
    startSlots: z.number().int().min(1),
    maxSlots: z.number().int().min(1),
    slotCost: z.number().min(0),
  }).describe('Egg slots: startSlots at a fresh start, one more per slotCost purchase, up to maxSlots'),
  onboarding: z.object({
    firstEgg: z.string().describe('Egg id granted free during onboarding'),
    firstEggHatchMinutes: z.number().positive(),
    firstCreature: z.object({ species: z.string(), rarity: z.string() }).optional().describe('Game Bible: the first egg of a new player always hatches this friend (Common Curlet), a variant they have not met'),
  }),
  hatchNames: z.array(z.string().min(1)).min(1).describe('Name pool for hatched creatures, first unused name wins'),
});
export type EconomyDefT = z.infer<typeof EconomySchema>;

// ───────────────────────────────────────────────────────────── desktop
export const QualityTier = z.object({
  label: z.string(),
  pixelRatio: z.number(),
  shadows: z.boolean(),
  shadowMapSize: z.number().int(),
  ao: z.boolean(),
  antialias: z.boolean(),
  fpsActive: z.number(),
  fpsIdle: z.number(),
  fpsBackground: z.number(),
  particleScale: z.number(),
  grassScale: z.number(),
});
export type QualityTierT = z.infer<typeof QualityTier>;
/** User-controlled graphics quality (ADR 0040). Low/Medium/High are representation budgets only — never gameplay. */
export const GRAPHICS_QUALITIES = ['low', 'medium', 'high'] as const;
export const GraphicsQualitySchema = z.enum(GRAPHICS_QUALITIES);
export type GraphicsQualityT = z.infer<typeof GraphicsQualitySchema>;
/** Supported render FPS limits (caps/targets, not guarantees). */
export const RENDER_FPS = [15, 22, 30, 60] as const;
export const RenderFPSSchema = z.union([z.literal(15), z.literal(22), z.literal(30), z.literal(60)]);
export type RenderFPST = z.infer<typeof RenderFPSSchema>;
export const BackgroundPolicySchema = z.enum(['constant', 'adaptive']);
export type BackgroundPolicyT = z.infer<typeof BackgroundPolicySchema>;

/**
 * Inspectable per-quality graphics budget. Every field is either a working renderer lever or an explicit statement
 * that the system is fixed/unavailable in the current orthographic renderer (never a placeholder that pretends to work).
 */
export const GraphicsBudgetSchema = z.object({
  label: z.string(),
  summary: z.string(),
  renderScale: z.number().min(0.5).max(2).describe('Multiplier on devicePixelRatio (effective pixel ratio capped at 2): the effective render scale'),
  shadows: z.boolean().describe('Real-time directional shadow maps (non-essential presentation; never gameplay objects)'),
  shadowMapSize: z.number().int().min(256).max(4096),
  shadowCasterBudget: z.number().int().min(0).max(8192).describe('Maximum prop meshes allowed to cast real-time shadows; 0 = none. Tiles/landmarks keep their cast state'),
  overviewShadows: z.boolean().describe('Whether dynamic shadows survive the full-world overview guard'),
  contactShadows: z.literal('baked').describe('Baked ground/prop contact shading; not independently downgraded at runtime'),
  ambientOcclusion: z.boolean().describe('Always false under the orthographic World Camera (GTAO is perspective-only and skipped, ADR 0038)'),
  antialias: z.boolean().describe('MSAA is fixed at renderer creation (true); renderScale varies effective sampling'),
  postProcessing: z.boolean().describe('Post pass availability; AO/post is unavailable under orthographic, so false'),
  textureResolution: z.literal('native').describe('Shared native texture set; the renderer has no runtime texture-downscale lever'),
  vegetationDensity: z.number().min(0.1).max(1.5).describe('Scatter density multiplier applied when the scatter geometry is built'),
  waterComplexity: z.number().min(0.1).max(1.5).describe('Water ripple/impact quality scalar (existing WaterSurface.setQuality path); shader itself is unchanged'),
  particleDensity: z.number().min(0.1).max(1.5).describe('Owner for rain/snow/mist/ambient particle budgets'),
  effectComplexity: z.number().min(0.1).max(1.5).describe('Environmental effect scalar (ambient life/emote & effect budgets; see runtime documentation)'),
  lod1BelowPx: z.number().min(1).max(200).describe('Projected prop size (px) below which shadow casting drops before the overview guard'),
  hideBelowPx: z.number().min(1).max(200).describe('Projected prop size (px) below which the prop is hidden'),
  hysteresisPx: z.number().min(0).max(50),
  overviewVegetationScale: z.number().min(0).max(1).describe('Scatter density fraction retained while the effective overview guard is active'),
  overviewParticleScale: z.number().min(0).max(1).describe('Particle fraction retained while the effective overview guard is active'),
});
export type GraphicsBudgetT = z.infer<typeof GraphicsBudgetSchema>;
export const PerformanceSettingsSchema = z.object({
  graphicsQuality: GraphicsQualitySchema,
  focusedFps: RenderFPSSchema,
  unfocusedFps: RenderFPSSchema,
  backgroundPolicy: BackgroundPolicySchema,
  adaptiveGraphics: z.boolean(),
});
export type PerformanceSettingsT = z.infer<typeof PerformanceSettingsSchema>;
export const PerformancePresetSchema = PerformanceSettingsSchema.extend({ label: z.string(), summary: z.string() });
export type PerformancePresetT = z.infer<typeof PerformancePresetSchema>;

export const DesktopSchema = z.object({
  ...doc,
  window: z.object({
    width: z.number().int(),
    height: z.number().int(),
    minSize: Vec2,
    maxSize: Vec2,
    corner: z.enum(['top-left', 'top-right', 'bottom-left', 'bottom-right']),
    margin: z.number().int(),
    alwaysOnTop: z.boolean(),
    clickThrough: z.enum(['smart', 'always', 'never']),
    showInTaskbar: z.boolean(),
    presets: z
      .array(z.object({ id: z.string(), label: z.string(), size: Vec2 }))
      .min(1)
      .default([
        { id: 'mini', label: 'Mini', size: [480, 460] },
        { id: 'standard', label: 'Standard', size: [640, 600] },
        { id: 'max', label: 'Max', size: [960, 720] },
      ])
      .describe('Fixed window presets in logical pixels (V02): the player switches between these instead of resizing freely. Each preset has its own designed layout; the shell never opens a preset that does not fit the monitor work area (it steps down and says so)'),
    defaultPreset: z.string().default('standard').describe('Preset id a new player starts with'),
  }),
  camera: z.object({
    framing: z.enum(['diorama', 'cozy', 'creature']),
    zoom: z.number(),
    zoomRange: Vec2,
    revision: z.number().int().min(1).default(1).describe('Raise it when the default camera changes materially (a new scale, say): a framing or zoom the user saved under an older revision is dropped once, so everyone sees the new default'),
  }),
  quality: z.object({ default: z.string(), tiers: z.record(z.string(), QualityTier) }),
  graphics: z
    .object({
      default: z.enum(['low', 'medium', 'high']).describe('Default user-controlled graphics quality (ADR 0040)'),
      notes: z.string(),
      presets: z.object({
        low: GraphicsBudgetSchema,
        medium: GraphicsBudgetSchema,
        high: GraphicsBudgetSchema,
      }),
    })
    .describe('Inspectable user-controlled graphics budgets (Low / Medium / High). Numerical budgets are provisional until measured; unsupported systems are declared explicitly, never faked'),
  performance: z
    .object({
      defaultPreset: z.enum(['eco', 'balanced', 'beautiful', 'performance']).describe('Initial combined performance preset; Balanced is the proposed default'),
      notes: z.string(),
      presets: z.object({
        eco: PerformancePresetSchema,
        balanced: PerformancePresetSchema,
        beautiful: PerformancePresetSchema,
        performance: PerformancePresetSchema,
      }),
      adaptive: z.object({
        windowSeconds: z.number().min(0.25).max(30).describe('Length of one adaptive pressure observation window'),
        downshiftWindows: z.number().int().min(1).max(20).describe('Consecutive pressured windows required before one step down (hysteresis)'),
        downshiftLoadRatio: z.number().min(0.1).max(1.5).describe('Sustained CPU frame work above this fraction of the frame interval is pressure'),
        gpuDownshiftRatio: z.number().min(0.1).max(2).describe('Sustained GPU timer time above this fraction of the frame interval is pressure (when the timer is measurable)'),
        intervalDownshiftRatio: z.number().min(1).max(2).describe('Sustained rendered-frame interval above this multiple of the target interval is pressure (cadence not held)'),
        intervalCalmRatio: z.number().min(1).max(2).describe('Rendered-frame interval must be at or below this multiple of the target interval to count as calm'),
        upshiftLoadRatio: z.number().min(0.05).max(1).describe('Sustained CPU/GPU work below this fraction of the interval counts as calm'),
        upshiftWindows: z.number().int().min(1).max(30).describe('Consecutive calm windows required before recovering one step'),
        cooldownSeconds: z.number().min(0).max(120).describe('Minimum time between adaptive graphics changes (anti-oscillation)'),
        historyLimit: z.number().int().min(1).max(200),
      }),
    })
    .describe('User-controlled frame rate, background policy and optional adaptive graphics (ADR 0040)'),
  adaptive: z.object({
    enabled: z.boolean(),
    sampleSeconds: z.number(),
    downshiftFrameMs: z.number(),
    upshiftFrameMs: z.number(),
    hiddenSimHz: z.number(),
    idleAfterSeconds: z.number(),
  }),
  power: z
    .object({
      activeFps: z.number().min(1).max(144).describe('Target frame rate while the player is interacting'),
      ambientFps: z.number().min(1).max(120).describe('Target frame rate while the window is visible but idle (an unfocused window is NOT hidden)'),
      ecoFps: z.number().min(1).max(60).describe('Target frame rate after a long idle period'),
      ambientAfterSeconds: z.number().min(1).describe('Seconds without interaction before active → ambient'),
      ecoAfterSeconds: z.number().min(2).describe('Seconds without interaction before ambient → eco'),
      hiddenSimHz: z.number().min(0.5).max(30).describe('Simulation reconciliation rate while hidden/minimised; rendering is suspended'),
      maxCatchUpSeconds: z.number().min(0).max(120).describe('Maximum hidden-time gap replayed in one restoration reconciliation batch (no unbounded catch-up spike)'),
    })
    .default({ activeFps: 60, ambientFps: 30, ecoFps: 15, ambientAfterSeconds: 20, ecoAfterSeconds: 120, hiddenSimHz: 2, maxCatchUpSeconds: 20 })
    .describe('Central desktop power policy (Bible 16 Pillar 6): active / ambient / eco targets, gated by the active quality tier and any user frame cap; hidden stops rendering and only reconciles simulation'),
  hud: z.object({ showPoints: z.boolean(), fadeAfterSeconds: z.number() }),
  channel: z.enum(['working', 'approved']),
});
export type DesktopDefT = z.infer<typeof DesktopSchema>;

// ───────────────────────────────────────────────────────────── techniques (the production Technique Library)
export const TECHNIQUE_CATEGORIES = [
  'rounded-geometry',
  'materials-gradients',
  'lighting-shadows-ao',
  'vegetation-placement',
  'creature-expression-animation',
  'water-wind-vfx',
  'behavior-environment',
  'performance-optimization',
] as const;
export const TechniqueCategory = z.enum(TECHNIQUE_CATEGORIES);
export type TechniqueCategoryId = z.infer<typeof TechniqueCategory>;
export const TechniqueStatus = z
  .enum(['studied', 'trial', 'validated', 'rejected'])
  .describe('studied = read about, not used · trial = implemented, still being judged · validated = measurably improved this project (evidence required) · rejected = tried or reviewed and not adopted');
export const TechniqueSource = z.object({
  name: z.string(),
  url: z.string().optional(),
  license: z.string().describe('SPDX id, "educational-only", "unknown" or "n/a" (first-party)'),
  use: z.enum(['first-party', 'adapted', 'idea-only', 'study-only', 'not-reviewed']).describe('adapted = code or API used under its license · idea-only = the idea was re-implemented from scratch · study-only = look, never copy · not-reviewed = listed but never read'),
  note: z.string().optional(),
});
export const TechniqueSchema = z.object({
  title: z.string(),
  category: TechniqueCategory,
  status: TechniqueStatus,
  version: z.number().int().min(1).describe('Bump when the implementation or its parameters change'),
  updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD'),
  summary: z.string().describe('One or two sentences: what it is and why it works'),
  tags: z.array(z.string()),
  sources: z.array(TechniqueSource),
  implementation: z.object({ files: z.array(z.string()), usage: z.string() }).optional().describe('Reusable code in this repo and how to call it. Required for validated techniques.'),
  parameters: z.array(z.object({ name: z.string(), where: z.string().describe('content path or Studio control'), note: z.string() })),
  evidence: z.array(z.string()).describe('Visual examples: project-relative image paths'),
  measured: z.array(z.object({ metric: z.string(), before: z.string(), after: z.string(), method: z.string() })),
  limitations: z.array(z.string()),
  decision: z.string().optional().describe('ADR file name in bible/decisions/'),
});
export type TechniqueT = z.infer<typeof TechniqueSchema>;
/** The research log: every outside reference that was considered, how far we actually read it, and what came of it. */
export const ResearchSourceSchema = z.object({
  name: z.string(),
  url: z.string().optional(),
  license: z.string(),
  review: z
    .enum(['read', 'second-hand', 'not-reviewed'])
    .describe('read = the primary source was read here · second-hand = findings relayed by a reading assistant, not verified · not-reviewed = never read, so nothing may be claimed about it'),
  installed: z
    .boolean()
    .describe('true only for a source whose skills were installed under ADR 0021 (then `skillSource` names its entry in skills.sources); every other outside source stays study material (ADR 0013)'),
  skillSource: kebab.optional().describe('id in skills.sources when `installed` is true'),
  outcome: z.string(),
});
export type ResearchSourceT = z.infer<typeof ResearchSourceSchema>;
export const TechniquesSchema = z.object({
  ...doc,
  techniques: z.record(kebab, TechniqueSchema),
  research: z.record(kebab, ResearchSourceSchema),
});
export type TechniquesT = z.infer<typeof TechniquesSchema>;

// ───────────────────────────────────────────────────────────── skills (the project-scope specialist skill registry, ADR 0021)
export const SKILL_ROLES = [
  '3D Artist',
  'Environment Artist',
  'Character and Motion Artist',
  'VFX Artist',
  'Technical Artist',
  'Living World Engineer',
  'Visual QA Reviewer',
] as const;
export const SkillRole = z.enum(SKILL_ROLES).describe('Responsibility the skill serves. A role is a hat one agent wears, not a separate agent');
export type SkillRoleId = z.infer<typeof SkillRole>;
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
export const SkillSourceSchema = z.object({
  name: z.string(),
  repo: z.string().url(),
  commit: z.string().regex(/^[0-9a-f]{40}$/, 'a full 40-character commit id'),
  version: z.string().describe('Version the source itself declares (package.json, plugin manifest, tag) or "unversioned"'),
  license: z.string().describe('SPDX id; the validator only accepts permissive ones (MIT, Apache-2.0, BSD, ISC)'),
  licenseFiles: z.array(z.string()).describe('License/notice files kept in .claude/skills/_third_party/<source>/'),
  requires: z.string().describe('What the skills need on the machine (an application version, a runtime) or "nothing"'),
  group: z.enum(['A', 'B', 'C', 'D', 'E']).describe('Group of the Milestone 03 brief the source belongs to'),
  inspection: z.object({
    date: ymd,
    scan: z.string().describe('What the automated scan of the copied text found, and what was done about it'),
    executables: z.array(z.string()).describe('Scripts and tools that ship in the source, and whether they are run'),
    notes: z.string(),
  }),
  excluded: z.array(z.string()).describe('What was deliberately not copied (demos, vendored libraries, binaries, installers) and why'),
});
export type SkillSourceT = z.infer<typeof SkillSourceSchema>;
export const SkillUseSchema = z.object({
  task: z.string().describe('The concrete task the skill was loaded for'),
  implementation: z.array(z.string()).describe('Project files that came out of it'),
  evidence: z.array(z.string()).describe('Reports, screenshots or recordings that show the result'),
  result: z.string(),
});
export const SkillBenchmarkSchema = z.object({
  question: z.string(),
  without: z.string().describe('What the same task produced without the skill (the existing result or a control run)'),
  with: z.string().describe('What it produced with the skill'),
  verdict: z.enum(['improved', 'no-change', 'worse', 'inconclusive']),
  evidence: z.array(z.string()),
});
export const SkillSchema = z.object({
  source: kebab,
  path: z.string().describe('Folder inside the source repository'),
  role: SkillRole,
  summary: z.string().describe('What this project uses it for (not a copy of its own description)'),
  status: z
    .enum(['installed', 'used', 'validated', 'rejected'])
    .describe('installed = copied and inspected, not yet used on a task · used = loaded and followed for a real task here · validated = a benchmark or measurement shows it improved the result · rejected = tried or judged and not adopted'),
  loadedVia: z.enum(['skill-tool', 'read-file', 'not-yet']).describe('How an agent actually loaded it: the Skill tool, or reading SKILL.md directly when the session listing did not offer it'),
  inspection: z.object({
    bodyRead: z.enum(['full', 'outline', 'not-yet']).describe('How much of the SKILL.md body and references a human-readable pass covered before the first use'),
    scriptsRead: z.array(z.string()).describe('Scripts read in full before they were run (a script that was not read is never run)'),
  }),
  exclude: z.array(z.string()).default([]).describe('Paths inside the skill folder that are not copied (prefixes)'),
  install: z.object({ files: z.number().int().min(1), bytes: z.number().int().min(1), scripts: z.number().int().min(0).describe('Executable scripts (.py .mjs .cjs .js .sh) that ship in the folder; only those listed in inspection.scriptsRead were read before running'), treeHash: z.string().regex(/^[0-9a-f]{64}$/) }).optional().describe('Written by tools/skills.ts: what is on disk in .claude/skills/<id>/'),
  uses: z.array(SkillUseSchema),
  benchmark: SkillBenchmarkSchema.optional(),
  overlaps: z.array(z.string()).describe('Other installed skills that cover part of the same ground, and which one leads'),
  limitations: z.array(z.string()),
});
export type SkillT = z.infer<typeof SkillSchema>;
export const SkillsSchema = z.object({
  ...doc,
  sources: z.record(kebab, SkillSourceSchema),
  skills: z.record(kebab, SkillSchema),
  skipped: z.array(z.object({ source: kebab, name: z.string(), reason: z.string() })).describe('Skills that exist in a source and were considered but not installed'),
});
export type SkillsT = z.infer<typeof SkillsSchema>;

// ───────────────────────────────────────────────────────────── collection (Content & Collection V1.0 catalog)
/** Catalog status: playable = live in the runtime today · provisional = bound to real registry content, awaiting integration or Studio approval · planned = concept only, no binding, never acquirable. */
export const CatalogStatus = z.enum(['playable', 'provisional', 'planned']);
export type CatalogStatusId = z.infer<typeof CatalogStatus>;
/** The twelve skin groups; the catalog holds exactly five skins in each. */
export const SKIN_GROUPS = ['everyday', 'nature', 'food', 'animals', 'occupations', 'adventure', 'fantasy', 'ocean', 'technology', 'festival', 'celestial', 'mythical'] as const;
export const SkinGroup = z.enum(SKIN_GROUPS).describe('Skin group the design belongs to (one of twelve; five skins each)');
/** Body anatomy slots every family definition must restrict (chapter 05 keeps the rig honest per family). */
export const ANATOMY_KEYS = ['horns', 'tails', 'fur', 'whiskers', 'ears', 'eyes', 'mouth', 'cheeks', 'noses', 'pattern', 'accessory'] as const;
const AnatomyId = z.string().regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/);
const AnatomyOption = z.array(AnatomyId).min(1).describe('Socket options this family allows; use "none" if absent');
export const BodyFamilyDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the body-form name, e.g. creature.curlet.name. Optional in the schema for older candidate snapshots; required on the working content by content localization validation (i18n:check).'),
  descriptionKey: LocalizationKey.optional().describe('Catalog key for the body-form concept sentence, e.g. creature.curlet.description. Optional for older candidate snapshots; required by content localization validation.'),
  status: CatalogStatus,
  concept: z.string().describe('Silhouette and character of the family in one or two sentences'),
  anatomy: z.object({
    horns: AnatomyOption,
    tails: AnatomyOption,
    fur: AnatomyOption,
    whiskers: AnatomyOption,
    ears: AnatomyOption,
    eyes: AnatomyOption,
    mouth: AnatomyOption,
    cheeks: AnatomyOption,
    noses: AnatomyOption,
    pattern: AnatomyOption,
    accessory: AnatomyOption,
  }).describe('Socket restrictions for all eleven anatomy keys'),
  sockets: z
    .record(
      kebab,
      z.object({
        label: z.string(),
        allow: AnatomyOption.describe('Anatomy option ids that may attach at this anchor; each must exist in this family\'s anatomy'),
      }),
    )
    .describe('Semantic attachment anchors (head-top, crown-side, tail-root, ...): bound to authored nodes or measured surface points when a future mesh is integrated; the procedural Curlet rig resolves them by surface measurement'),
});
export type BodyFamilyT = z.infer<typeof BodyFamilyDef>;
export const HabitatTileDef = z.object({
  id: AnatomyId.describe('Stable logical tile id inside the habitat (tile rewards reuse these ids)'),
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the authored tile name, e.g. habitat.forest.tile.forest_clearing.name. Optional in the schema for older candidate snapshots; required by content localization validation (i18n:check).'),
  tile: z.string().optional().describe('Registry tile type (tiles.types) this logical tile is bound to; required for every tile of a playable/provisional habitat, forbidden for planned ones'),
  description: z.string().describe('Role and look of this tile in the habitat'),
  descriptionKey: LocalizationKey.optional().describe('Catalog key for the authored tile description, e.g. habitat.forest.tile.forest_clearing.description. Optional for older candidate snapshots; required by content localization validation.'),
});
export type HabitatTileT = z.infer<typeof HabitatTileDef>;
export const CatalogApproval = z.object({
  status: z.literal('approved'),
  registry: z.string().min(1).describe('Human approval record reference for this exact art/catalog entry; never set by an agent'),
}).describe('Explicit human approval evidence required before an entry may be sold in a paid random pool');
export const HabitatDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the habitat theme name, e.g. habitat.forest.name. Optional in the schema for older candidate snapshots; required on the working content by content localization validation (i18n:check).'),
  status: CatalogStatus,
  approval: CatalogApproval.optional(),
  theme: z.string().describe('One-line theme statement'),
  atmosphere: z.string().describe('Mood, light and colour intent'),
  materials: z.array(z.string()).min(1).describe('Existing material registry keys the theme draws from (validated against materials.materials)'),
  landmarks: z.array(z.string()).min(1).describe('Named landmark concepts'),
  decor: z.array(z.string()).min(1).describe('Decor and prop concepts'),
  environment: z.string().describe('Weather, ambient and time-of-day intent'),
  rarity: Rarity.describe('Capsule rarity of this habitat theme'),
  interactions: z.array(z.string()).min(1).describe('Creature interaction hooks the theme wants'),
  tiles: z.array(HabitatTileDef).length(9).describe('Exactly nine logical tile definitions — the diorama footprint'),
});
export type HabitatT = z.infer<typeof HabitatDef>;
export const SkinDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the skin name, e.g. skin.morning-peach.name. Optional in the schema for older candidate snapshots; required by content localization validation (i18n:check).'),
  rarity: Rarity,
  status: CatalogStatus,
  approval: CatalogApproval.optional(),
  bodies: z.array(kebab).min(1).describe('Body family ids the design fits; equipping requires the creature species to be one of them'),
  family: SkinGroup,
  concept: z.string().describe('The named visually distinct design concept'),
  presentation: z
    .object({
      finish: z.string().describe('materials.finishes key'),
      pattern: z.enum(['sunrise', 'seed', 'sprig', 'lantern', 'petal', 'ribbon', 'star', 'arc']).optional().describe('Coat pattern identity the style system paints over the bound model (surface-only, no geometry); required on acquirable skins so a style is an identity, not a recolor'),
      colors: z.object({ body: ColorRef, belly: ColorRef, feet: ColorRef, curl: ColorRef, bud: ColorRef, cheek: ColorRef, eye: ColorRef }),
    })
    .describe('Same contract as CreatureVariant: finish plus the seven palette slots. For planned skins these are the design anchors (validated palette keys); for bound skins the acquired look'),
  attachments: z
    .array(
      z.object({
        socket: kebab.describe('Semantic anchor this design requires (must exist on every listed body)'),
        option: AnatomyId.describe('Anatomy option that attaches there (must be in that socket\'s allowlist on every listed body)'),
        note: z.string().optional(),
      }),
    )
    .optional()
    .describe('Accessory shape requirements for future bodies; forbidden on bound skins (the Curlet renders variants with surface-only patterns, so accessory geometry would intersect or float)'),
  binding: z
    .object({
      species: z.string().describe('Creature species id the skin is acquired as'),
      variant: z.string().describe('creature.variants key the skin unlocks'),
    })
    .optional()
    .describe('Required when status is not "planned"; forbidden when it is'),
});
export type SkinT = z.infer<typeof SkinDef>;
export const TileRewardDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the capsule tile reward name, e.g. tile_reward.forest_clearing.name. Optional in the schema for older candidate snapshots; required by content localization validation (i18n:check).'),
  rarity: Rarity,
  habitat: kebab.describe('habitat the tile belongs to (habitats key; must not be planned)'),
  tile: z.string().describe('Registry tile type id (tiles.types) the reward places'),
  materials: z
    .record(z.string(), z.string())
    .optional()
    .describe('Material remap for the placed tile; topology is unchanged. Both materials must exist in the registry.'),
  status: CatalogStatus.describe('playable/provisional rewards can be rolled; planned ones never'),
  approval: CatalogApproval.optional(),
});
export type TileRewardT = z.infer<typeof TileRewardDef>;
export const ObjectRewardDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the capsule decoration reward name, e.g. decor_reward.flower_white.name. Optional in the schema for older candidate snapshots; required by content localization validation (i18n:check).'),
  rarity: Rarity,
  object: z.string().describe('objects.objects key'),
  variant: z.string().describe('Variant of that object the reward places'),
  status: CatalogStatus,
  approval: CatalogApproval.optional(),
});
export type ObjectRewardT = z.infer<typeof ObjectRewardDef>;
export const CapsuleDef = z.object({
  label: z.string(),
  nameKey: LocalizationKey.optional().describe('Catalog key for the capsule name, e.g. capsule.habitat.name. Optional in the schema for older candidate snapshots; required by content localization validation (i18n:check).'),
  cost: z.number().int().min(0).describe('Dew cost of one capsule'),
  rarityWeights: z.record(kebab, z.number().min(0)).describe('Roll: pick a rarity tier by these weights (they must sum to exactly 100), then uniformly among the acquirable rewards of this capsule kind and tier; every weighted tier needs at least one acquirable entry'),
  note: z.string().optional(),
  saleEnabled: z.boolean().optional().describe('Explicit switch allowing this capsule to be sold; requires complete human-approved pools for every weighted rarity'),
});
export const CollectionSchema = z.object({
  ...doc,
  habitats: z.record(kebab, HabitatDef).describe('The eighteen habitat themes; nine logical tiles each'),
  bodies: z.record(kebab, BodyFamilyDef).describe('The seven body families with their anatomy socket restrictions'),
  skins: z.record(kebab, SkinDef).describe('Sixty named skin concepts, five per group; only bound ones are acquirable'),
  tileRewards: z.record(z.string(), TileRewardDef).describe('Capsule tile rewards; ids must match a logical tile of their habitat'),
  objectRewards: z.record(z.string(), ObjectRewardDef).describe('Capsule object rewards bound to existing object variants'),
  capsules: z.object({
    habitat: CapsuleDef.describe('Habitat capsule: rolls a tile or decoration'),
    style: CapsuleDef.describe('Style capsule: rolls a skin'),
  }),
  capsuleReveal: z.object({
    egg: z.number().int().min(300).max(1000).describe('Neutral Creature Egg buildup in milliseconds'),
    standard: z.number().int().min(300).max(1000).describe('Common and Uncommon capsule buildup in milliseconds'),
    rare: z.number().int().min(300).max(1000).describe('Rare capsule buildup in milliseconds'),
    epic: z.number().int().min(300).max(1000).describe('Epic capsule buildup in milliseconds'),
    legendary: z.number().int().min(300).max(1000).describe('Legendary capsule buildup in milliseconds'),
    holdMs: z.number().int().min(80).max(300),
    openMs: z.number().int().min(60).max(220),
    settleMs: z.number().int().min(240).max(800),
    shards: z.object({
      standard: z.number().int().min(0).max(16),
      rare: z.number().int().min(0).max(16),
      epic: z.number().int().min(0).max(16),
      legendary: z.number().int().min(0).max(16),
    }),
  }).optional().describe('Presentation only. Older collection snapshots without a recipe show the result directly.'),
  capacities: z
    .array(
      z.object({
        tiles: z.number().int().min(1).describe('Cumulative unlocked land slots at this expansion tier'),
        creatures: z.number().int().min(1).describe('Deprecated legacy field kept only so historical save migrations still parse; runtime monster capacity is derived solely from currently placed tiles'),
        cost: z.number().int().min(0).describe('Dew cost to purchase this land expansion from the previous tier; the first tier must be 0'),
      }),
    )
    .min(1)
    .max(16)
    .describe('World land expansion tiers in purchase order: cumulative unlocked land slots and their Dew price. Extra tiers extend the world without code changes; prices are preserved from the approved economy.'),
  habitatCapacity: CapacityRuleSchema,
  exchangeDew: z.record(kebab, z.number().int().min(0)).describe('Dew granted for exchanging a duplicate, by rarity; one entry per economy.rarities key'),
});
export type CollectionT = z.infer<typeof CollectionSchema>;

// ───────────────────────────────────────────────────────────── families
/** A secondary-motion appendage (ear, horn, wing, tail, nose): one pivot, a damped spring, four drives. */
export const FamilyPartDef = z.object({
  node: z.string().describe('GLB node (a mesh or a group of meshes) that moves as one piece'),
  kind: z.enum(['ear', 'horn', 'wing', 'tail', 'nose']),
  pivot: z.string().describe('socket_* node whose position is the pivot the part rotates about'),
  hz: z.number().min(0.5).max(12).default(4).describe('Spring frequency (Hz)'),
  zeta: z.number().min(0.05).max(1.5).default(0.45).describe('Damping ratio: below 1 overshoots, which is the follow-through'),
  velPitch: z.number().default(0).describe('Degrees of pitch per unit/s of body lift velocity (negative trails behind a rising body)'),
  velRoll: z.number().default(0).describe('Degrees of roll per unit/s of lift velocity, mirrored across the body (the sign follows the pivot side): + lifts a wing or horn tip and pulls an ear in toward the head, − lets a wing trail down and flares an ear out'),
  leanPitch: z.number().default(0).describe('Degrees of pitch per degree of body lean'),
  wagYaw: z.number().default(0).describe('Degrees of yaw per unit of the tailWag channel'),
  swayDeg: z.number().min(0).default(0).describe('Idle sway amplitude (degrees): roll for ears/horns/wings, yaw for tail/nose'),
  swayHz: z.number().min(0).default(0.4),
  maxDeg: z.number().positive().default(35).describe('Hard clamp on every axis (degrees)'),
});

export const NativeVariantDef = z.object({
  id: z.string().describe('Stable board/variant ID, e.g. CUR-001 or PIP-009'),
  slug: z.string(),
  label: z.string(),
  nameKey: LocalizationKey.describe('Catalog key for this native look, keyed by its stable slug: creature.<species>.variant.<slug>.name'),
  rarity: z.string(),
  approval: z.enum(['approved', 'provisional']).describe('approved = human visually approved; provisional = R2/unapproved runtime test asset'),
  glb: z.string().describe('Runtime GLB URL relative to the web root, e.g. assets/creature/variants/curlet/CUR-001.runtime.glb'),
  sourceGlb: z.string().describe('Authoritative source GLB path in assets/creature/variants/'),
  sourceBlend: z.string().describe('Authoritative editable Blender source path'),
  materialPreset: z.string().optional(),
  commit: z.string().optional(),
});
export type NativeVariantDefT = z.infer<typeof NativeVariantDef>;

export const FamilyDef = z.object({
  design: z.object({
    core: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]).describe('Authored core body width, height and depth in metres, excluding appendages'),
    eyeLine: z.number().min(0.3).max(0.7).describe('Eye height from the bottom of this body, as a fraction of core height'),
    mouthDrop: z.number().positive().optional().describe('Override the shared mouth drop when a snout needs room'),
  }),
  label: z.string(),
  nameKey: LocalizationKey.describe('Catalog key for the body-form name, e.g. creature.curlet.name'),
  descriptionKey: LocalizationKey.describe('Catalog key for the body-form concept sentence, e.g. creature.curlet.description'),
  kind: z.enum(['curlet', 'glb']).describe('"curlet" is the procedural CurletRig (content/creatures/curlet*.json); "glb" is a FamilyRig over a frozen runtime model'),
  model: z
    .object({
      glb: z.string().describe('Runtime GLB URL relative to the web root, e.g. assets/creature/pipkin/pipkin.runtime.glb'),
      prep: z.string().describe('Prep report beside it (collider, sockets, bounds); tools/validate.ts checks the collider against it'),
    })
    .optional(),
  travel: z.object({
    bodyRadius: z.number().positive().describe('Body mesh clearance at solid objects, in metres'),
    stride: z.number().positive(), drive: z.number().positive(),
    brake: z.number().positive(), bank: z.number().nonnegative(),
  }).optional(),
  locomotion: z.enum(['hop', 'waddle', 'stomp', 'glide', 'flutter', 'inch']),
  speed: z
    .object({
      walk: z.number().positive().describe('Multiplier on creature.motion.walkSpeed'),
      hop: z.number().positive().describe('Multiplier on the lift channel (hop height, and the foot lift that follows it)'),
      turn: z.number().positive().describe('Multiplier on creature.motion.turnRate'),
    })
    .describe('Family scales on the shared creature motion numbers'),
  collider: z
    .object({
      radius: z.number().positive().describe('Capsule radius (m, world)'),
      height: z.number().positive().describe('Capsule height (m, world); never above standards.scale.creature.maxHeight'),
    })
    .describe('Physical capsule in world metres. For a glb family it must equal the prep report; for curlet it equals physicalMotion()'),
  squash: z
    .object({
      min: z.number().max(0).describe('Stretch limit (squash channel, negative)'),
      max: z.number().min(0).describe('Squash limit (squash channel, positive)'),
      volume: z.number().min(0).max(1).describe('Sideways growth per unit of squash (0.5 keeps the volume)'),
    })
    .optional(),
  leanMax: z.number().positive().optional().describe('Largest body lean/roll/twist the rig shows (degrees)'),
  gait: z
    .object({
      stepHeight: z.number().min(0).describe('How far a foot rises per unit of the footL/footR channel (m)'),
      stepForward: z.number().describe('How far a foot swings forward per unit of the foot channel (m)'),
      stride: z.number().positive().describe('Multiplier on the Animator reach (world units) the foot is shifted by'),
      rollPerStep: z.number().describe('Degrees of body roll per unit of (footL − footR): the waddle'),
      stretchPerStep: z.number().describe('Body length stretch per unit of (footL − footR): the inchworm wave'),
    })
    .optional(),
  face: z
    .object({
      eyes: z.tuple([z.string(), z.string()]).describe('The two eye meshes, in either order (the rig sorts them by x); the x<0 eye is the one that opens on a peek'),
      cheeks: z.array(z.string()),
      mouth: z.string().optional().describe('Omit for a family with no mouth mesh'),
      look: z.number().min(0).describe('Eye travel for lookX/lookY = ±1 (m)'),
      blinkMin: z.number().min(0.02).max(0.5).describe('Eye height scale when closed'),
      mouthGain: z.number().min(0).describe('Mouth height change per unit of mouthOpen'),
      cheekGain: z.number().min(0).describe('Cheek emissive intensity at cheekGlow = 1'),
    })
    .optional(),
  meshes: z
    .object({
      body: z.string(),
      feet: z.array(z.object({ node: z.string(), gait: z.number().int().min(0).max(1).describe('0 follows footL/reach[0], 1 follows footR/reach[1]; a four-footed family pairs diagonals') })),
    })
    .optional(),
  parts: z.array(FamilyPartDef).default([]),
  sockets: z.array(z.string()).default([]).describe('socket_* nodes the runtime GLB must carry'),
  ao: z
    .object({ body: z.tuple([z.number(), z.number()]), feet: z.tuple([z.number(), z.number()]) })
    .optional()
    .describe('Baked vertex AO [strength, downFacing] for the body and feet, the same bake the Curlet uses'),
  preview: z
    .record(z.enum(['idle', 'walk', 'turn', 'hop', 'sleep', 'interact', 'happy']), z.string())
    .optional()
    .describe('Animation clip each preview state samples (turn is procedural and ignores it)'),
  variants: z
    .record(z.string(), NativeVariantDef)
    .optional()
    .describe('All native collectible creature variants belonging to this body family'),
});
export type FamilyDefT = z.infer<typeof FamilyDef>;
export type FamilyPartDefT = z.infer<typeof FamilyPartDef>;

export const FamiliesSchema = z.object({
  ...doc,
  design: z.object({
    coreVolumeRoot: z.number().positive().describe('Target cube root of the core bounding volume in metres'),
    review: z.object({
      verticalSpan: z.number().positive().describe('Fixed orthographic review height in metres'),
      centerY: z.number().nonnegative().describe('Review camera target height in metres'),
      yaw: z.number().min(0).max(90).describe('Three-quarter camera yaw in degrees'),
    }),
    face: z.object({
      eyeWidth: z.number().positive(), eyeHeight: z.number().positive(), eyeSpacing: z.number().positive(),
      mouthWidth: z.number().positive(), mouthDrop: z.number().positive(),
      cheekWidth: z.number().positive(), cheekHeight: z.number().positive(),
      cheekSpacing: z.number().positive(), cheekDrop: z.number().positive(), surfaceOffset: z.number().positive(),
    }),
  }).describe('Shared provisional designer-toy body and face proportions'),
  families: z.record(kebab, FamilyDef).describe('Body families by species id: curlet plus the six frozen GLB families'),
});
export type FamiliesT = z.infer<typeof FamiliesSchema>;

// ───────────────────────────────────────────────────────────── registry
export const SECTION_SCHEMAS = {
  standards: StandardsSchema,
  palette: PaletteSchema,
  materials: MaterialsSchema,
  tiles: TilesSchema,
  objects: ObjectsSchema,
  scene: SceneSchema,
  creature: CreatureSchema,
  animation: AnimationSchema,
  behavior: BehaviorSchema,
  environment: EnvironmentSchema,
  economy: EconomySchema,
  collection: CollectionSchema,
  families: FamiliesSchema,
  desktop: DesktopSchema,
  techniques: TechniquesSchema,
  skills: SkillsSchema,
} as const;
export type SectionKey = keyof typeof SECTION_SCHEMAS;
export type Content = { [K in SectionKey]: z.infer<(typeof SECTION_SCHEMAS)[K]> };
export type StandardsT = Content['standards'];
export type PaletteT = Content['palette'];
export type MaterialsT = Content['materials'];
export type TilesT = Content['tiles'];
export type ObjectsT = Content['objects'];
export type SceneT = Content['scene'];
