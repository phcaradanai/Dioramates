/**
 * Spatial integrity schemas (ADR 0044): the optional per-object `placement` block and the `standards.spatial`
 * thresholds. Pure zod, no imports from schema.ts (schema.ts imports this file). Every number a validator or the
 * auto-fixer uses lives in content/standards.json under `spatial`; the defaults below only keep an older standards
 * file parsing and are identical to the shipped file.
 */
import { z } from 'zod';

const V2 = z.tuple([z.number(), z.number()]);
const V3 = z.tuple([z.number(), z.number(), z.number()]);

export const PlacementCategory = z.enum([
  'tree', 'shrub', 'flora', 'rock', 'log', 'building', 'shelter', 'landmark', 'bridge', 'decor', 'groundcover', 'water', 'prop',
]);
export type PlacementCategoryId = z.infer<typeof PlacementCategory>;

export const SurfaceKind = z.enum(['ground', 'raised', 'slope', 'water', 'deck', 'snow', 'sand', 'ice', 'any']);
export type SurfaceKindId = z.infer<typeof SurfaceKind>;

/** Structural subset of an object definition the category/surface derivation needs (no schema.ts runtime import). */
export interface CategorySource {
  category: string;
  height: number;
  scale: number;
  walkableDeck?: unknown;
  anchors?: Record<string, { tags: readonly string[] }>;
  placement?: { category?: PlacementCategoryId; surfaces?: readonly SurfaceKindId[] };
}

/** Spatial placement category of an object: explicit `placement.category`, walkable deck, anchor tag, groundcover height, else object category. */
export function spatialCategoryOf(o: CategorySource, sp: { categoryFrom: { objectCategory: Record<string, PlacementCategoryId>; anchorTags: Record<string, PlacementCategoryId>; groundcoverMaxHeight: number } }, mpu: number): PlacementCategoryId {
  if (o.walkableDeck) return 'bridge';
  if (o.category === 'decor') {
    for (const [tag, cat] of Object.entries(sp.categoryFrom.anchorTags)) {
      if (o.anchors && Object.values(o.anchors).some((a) => a.tags.includes(tag))) return cat;
    }
    if (o.height * o.scale * mpu < sp.categoryFrom.groundcoverMaxHeight) return 'groundcover';
  }
  return sp.categoryFrom.objectCategory[o.category] ?? 'prop';
}

/** Surfaces an object may stand on: `placement.surfaces` (even partial) adds to the category defaults rather than replacing them. */
export function placementSurfaces(o: CategorySource, sp: { categories: Record<string, { surfaces: readonly SurfaceKindId[] }>; categoryFrom: { objectCategory: Record<string, PlacementCategoryId>; anchorTags: Record<string, PlacementCategoryId>; groundcoverMaxHeight: number } }, mpu: number): SurfaceKindId[] {
  const cat = o.placement?.category ?? spatialCategoryOf(o, sp, mpu);
  const base = sp.categories[cat]?.surfaces ?? sp.categories.prop?.surfaces ?? [];
  const extra = o.placement?.surfaces ?? [];
  return [...new Set([...base, ...extra])];
}

/**
 * Optional per-object spatial contract. Every field is optional with a derived default (see deriveSpatialProfile in
 * src/core/placement.ts). Coordinates are object-local metres BEFORE the placement scale, in the same frame as the
 * collider, anchors and walkableDeck.
 */
export const PlacementDef = z
  .object({
    category: PlacementCategory.optional().describe('Spatial category. Derived from the object category, anchor tags and walkableDeck when absent'),
    groundAnchor: V3.optional().describe('Local point that touches the ground [x, y, z]: the base of the trunk, the middle of a building floor. Default: bottom-centre of the rigid (non-animated) visual bounds. The resolved slot position puts THIS point on the tile slot'),
    bounds: z
      .object({ min: V3, max: V3 })
      .optional()
      .describe('Rigid (non-animated) visual bounds, local metres. Measured by tools/spatial/derive-bounds.mjs from the runtime GLB accessors, foliage excluded'),
    support: z.array(V3).optional().describe('Local points that must rest on supported ground (the corners of a building, the feet of a bridge). Default: the footprint ring'),
    footprint2d: z
      .object({
        shape: z.enum(['circle', 'obb']),
        radius: z.number().positive().optional().describe('Circle radius (m)'),
        size: V2.optional().describe('Oriented box [width x, depth z] (m)'),
        offset: V2.optional().describe('Footprint centre from the object origin [x, z] (m)'),
      })
      .optional()
      .describe('Solid ground footprint (the trunk base, the building plan). Default: the collider, then footprint.radius'),
    canopy: z
      .object({
        radius: z.number().positive(),
        yMin: z.number().describe('Underside of the crown above the ground anchor (m)'),
        yMax: z.number(),
        offset: V2.optional().describe('Crown centre from the object origin [x, z] (m)'),
      })
      .optional()
      .describe('Crown envelope: where foliage may overlap other foliage. Never an anchor and never solid'),
    clearance: z.number().min(0).optional().describe('Free ring (m) around the footprint that no other solid may enter'),
    navClearance: z.number().min(0).optional().describe('Extra radius (m) around the footprint kept free for the creature'),
    surfaces: z.array(SurfaceKind).optional().describe('Surfaces the object may stand on'),
    scaleRange: V2.optional().describe('Allowed instance scale multiplier [min, max] (the auto-fixer never leaves it)'),
    overlap: z
      .object({
        trunk: z.literal('reject').default('reject').describe('Solid footprints may never penetrate'),
        canopy: z.enum(['warn', 'reject', 'allow']).optional(),
        canopyMaxShare: z.number().min(0).max(1).optional().describe('Largest share of the smaller crown another crown may cover'),
        soft: z.boolean().optional().describe('Soft vegetation (grass, flowers): may overlap within the soft limit'),
        stack: z.enum(['none', 'onSupport']).optional().describe('onSupport: may stand on top of another object (a lantern on a deck)'),
      })
      .optional(),
    floating: z
      .object({ intentional: z.boolean(), height: z.number().min(0).optional().describe('Intended height of the lowest point above the ground (m)') })
      .optional()
      .describe('Marks an object that is meant to hover (floating lanterns, lily pads): exempt from GROUND_FLOATING'),
    attached: z.boolean().optional().describe('Hangs from or leans on another object: exempt from ground contact'),
    entrance: z.object({ offset: V2.describe('Local [x, z] of the doorstep'), width: z.number().positive() }).optional().describe('Creature entrance of a shelter or building'),
    interior: z.object({ size: V3.describe('Free interior [w, h, d] (m)') }).optional().describe('Usable interior a creature must fit in'),
  })
  .describe('Spatial contract (ADR 0044): ground anchor, footprint, crown, clearances and overlap policy');
export type PlacementDefT = z.infer<typeof PlacementDef>;

const CategoryPolicy = z.object({
  solid: z.boolean().describe('Has a solid footprint other solids may not penetrate'),
  trunk: z.boolean().describe('The footprint is a trunk: penetration reports TRUNK_PENETRATION'),
  soft: z.boolean().describe('Soft vegetation: overlap allowed within softMaxShare'),
  canopy: z.enum(['warn', 'reject', 'allow']),
  stack: z.enum(['none', 'onSupport']),
  surfaces: z.array(SurfaceKind),
  priority: z.number().int().describe('Higher stays put; the auto-fixer moves the lower-priority object of a pair'),
  scaleTarget: z.string().nullable().describe('Key of spatial.scaleTargets (or null: only the standards.scale.categories check applies)'),
});

const ScaleTarget = z.object({
  proposed: V2.describe('Provisional range from the brief (m)'),
  category: z.string().nullable().describe('Key of standards.scale.categories the adopted range must stay inside (null: none)'),
  adopted: V2.nullable().describe('Range after reconciliation with standards.scale.categories, the tile and the creature (null = rejected)'),
  hard: z.boolean().describe('true: a miss is a warning; false: an info (provisional target, still inside the validated standard)'),
  basis: z.string(),
});

export const SpatialStandardsSchema = z
  .object({
    enforce: z.boolean().describe('true: spatial errors fail `npm run validate`. false: legacy mode that demotes them to warnings'),
    index: z.object({ cell: z.number().positive().describe('Spatial hash cell edge (m)') }),
    ground: z.object({
      floatTolerance: z.number().min(0).describe('Lowest visual point may hover this far (m) above the ground before GROUND_FLOATING'),
      sinkTolerance: z.number().min(0).describe('Lowest visual point may sink this far (m) below the ground before GROUND_SINKING'),
      supportStep: z.number().min(0).describe('Support samples may differ this much (m) from the anchor ground before they count as unsupported'),
      supportMinShare: z.number().min(0).max(1).describe('Share of the footprint ring that must stay on the diorama (else TILE_EDGE_UNSUPPORTED)'),
      levelMinShare: z.number().min(0).max(1).describe('Share of the footprint ring that must rest at the anchor height on walkable ground (else UNSUPPORTED; a rim prop may overhang water)'),
      ringPoints: z.number().int().min(4).describe('Samples around a footprint'),
    }),
    overlap: z.object({
      trunkMargin: z.number().min(0).describe('Solid footprints closer than this (m) count as penetrating'),
      canopyWarnShare: z.number().min(0).max(1).describe('Crown overlap above this share of the smaller crown = CANOPY_OVERLAP'),
      canopyRejectShare: z.number().min(0).max(1).describe('Above this share a reject-policy pair is an error'),
      softMaxShare: z.number().min(0).max(1).describe('Soft vegetation may cover this share of each other'),
      verticalMargin: z.number().min(0).describe('Vertical separation (m) that makes two overlapping footprints independent'),
    }),
    clearance: z.object({
      structure: z.number().min(0).describe('Free ring (m) around a building/shelter footprint'),
      entranceDepth: z.number().min(0).describe('Free walkable run (m) in front of a doorstep'),
      entranceWidthMargin: z.number().min(0).describe('Entrance must be at least creature width x (1 + margin)'),
      bridgeWidthMargin: z.number().min(0).describe('Bridge deck must be at least creature width x (1 + margin)'),
      interiorMargin: z.number().min(0).describe('Shelter interior must exceed the creature by this share'),
    }),
    nav: z.object({
      minComponentCells: z.number().int().min(1).describe('A walkable region smaller than this many nav cells is a pocket, not a disconnected area'),
      clearance: z.number().min(0).describe('Default navigation clearance ring (m) derived around solid footprints when an object declares none'),
    }),
    density: z.object({
      maxSolidShare: z.number().min(0).max(1).describe('Solid footprint area share of a tile'),
      maxInstancesPerTile: z.number().int().min(1),
      maxCanopyShare: z.number().min(0).max(4).describe('Total crown area over tile area'),
    }),
    openSpace: z.object({ minWalkableShare: z.number().min(0).max(1).describe('Share of a land tile left walkable after solids and clearance') }),
    dominance: z.object({
      canopyToTileMax: z.number().positive().describe('Crown diameter / tile size above this = SCALE_DOMINANCE'),
      footprintToTileMax: z.number().positive().describe('Solid footprint diameter / tile size above this = SCALE_DOMINANCE'),
    }),
    scale: z.object({
      tolerance: z.number().min(0).describe('Share of the target range an instance may overshoot before SCALE_MISMATCH'),
    }),
    categories: z.record(z.string(), CategoryPolicy),
    categoryFrom: z.object({
      objectCategory: z.record(z.string(), PlacementCategory).describe('ObjectCategory -> placement category'),
      anchorTags: z.record(z.string(), PlacementCategory).describe('An anchor carrying this tag promotes the object to that category'),
      groundcoverMaxHeight: z.number().min(0).describe('A decor object lower than this (m) is groundcover'),
    }),
    scaleTargets: z.record(z.string(), ScaleTarget),
    derive: z.object({
      rigidWindMax: z.number().min(0).max(1).describe('A vertex whose _WIND channels all stay below this is rigid (trunk, rock)'),
      baseBand: z.number().positive().describe('Height band (m) above the lowest rigid vertex that defines the ground anchor and trunk radius'),
    }),
    fix: z.object({
      step: z.number().positive().describe('Search ring step (m) of the smallest-move search'),
      maxMove: z.number().positive().describe('Largest slot offset the auto-fixer may apply (m)'),
      scaleStep: z.number().positive().describe('Scale reduction step (share of the current scale)'),
      scaleRange: V2.describe('Instance scale multiplier the fixer may use when an object declares no placement.scaleRange [min, max]'),
      seed: z.number().int().describe('Tie-break seed: the fixer is deterministic'),
      maxPasses: z.number().int().min(1),
    }),
    budgetMs: z.number().positive().describe('Full-layout validation budget (ms) for a 36-tile world'),
  })
  .describe('Spatial Integrity thresholds (ADR 0044): ground anchoring, overlap, clearance, density and scale-target reconciliation');
export type SpatialStandardsT = z.infer<typeof SpatialStandardsSchema>;

/**
 * Threshold numbers mirror content/standards.json `spatial`; only there so a standards file that predates the
 * spatial section still parses. Category policies and scale targets stay empty here so no second registry lives
 * in code: an old file without the section gets the safe legacy defaults, while the current file owns the data.
 */
export const SPATIAL_DEFAULT: SpatialStandardsT = {
  enforce: true,
  index: { cell: 1 },
  ground: { floatTolerance: 0.03, sinkTolerance: 0.05, supportStep: 0.05, supportMinShare: 0.75, levelMinShare: 0.5, ringPoints: 8 },
  overlap: { trunkMargin: 0.02, canopyWarnShare: 0.35, canopyRejectShare: 0.7, softMaxShare: 0.8, verticalMargin: 0.05 },
  clearance: { structure: 0.1, entranceDepth: 0.4, entranceWidthMargin: 0.2, bridgeWidthMargin: 0.2, interiorMargin: 0.1 },
  nav: { minComponentCells: 4, clearance: 0.2 },
  density: { maxSolidShare: 0.65, maxInstancesPerTile: 9, maxCanopyShare: 4 },
  openSpace: { minWalkableShare: 0.4 },
  dominance: { canopyToTileMax: 2.2, footprintToTileMax: 1 },
  scale: { tolerance: 0.05 },
  categories: {},
  categoryFrom: { objectCategory: {}, anchorTags: {}, groundcoverMaxHeight: 0.12 },
  scaleTargets: {},
  derive: { rigidWindMax: 0.05, baseBand: 0.12 },
  fix: { step: 0.05, maxMove: 0.6, scaleStep: 0.05, scaleRange: [0.5, 1.7], seed: 1, maxPasses: 6 },
  budgetMs: 50,
};
