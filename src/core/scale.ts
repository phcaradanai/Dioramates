/**
 * World Scale Standard (ADR 0022): the metric checks, pure. One world unit is `standards.scale.metersPerUnit` metres
 * (1 by default), the calibration human is 1.75 m, no creature stands taller than `creature.maxHeight`, and every
 * object keeps the real-world height range of its category. The creature's height comes from the built rig
 * (`measureCreature` in src/render/scale.ts); everything else is declared in content.
 */
import type { Content } from './schema.ts';
import type { ResolvedSlot } from './tiles.ts';

export interface ScaleIssue {
  severity: 'error' | 'warning';
  area: string;
  message: string;
}

/** What the built creature rig measures (all metres). */
export interface CreatureMeasure {
  /** Tallest pose among standards.scale.creature.restClips, permanent features (curl, bud, leaf) included */
  height: number;
  /** The clip that makes it */
  tallestClip: string;
  /** Height at the rest pose of the channels (no clip) */
  rest: number;
  /** Width (x) and depth (z) of the body at the rest pose, feet and tail included */
  width: number;
  depth: number;
  /** Tallest pose of each clip */
  byClip: Record<string, number>;
  /** The highest point any clip reaches, hops included (not limited: a jump is not a standing pose) */
  peak: number;
  peakClip: string;
}

/** Share of the category height range a single placement may overshoot before the validator warns (placements scale objects). */
export const PLACEMENT_TOLERANCE = 0.25;

const cm = (m: number) => `${Math.round(m * 100)} cm`;

/**
 * Key of standards.scale.categories that judges an object: its `placement.category` when the standards define a range
 * for it (building, landmark), otherwise its object category.
 */
export function scaleCategory(c: Pick<Content, 'standards'>, o: { category: string; placement?: { category?: string } }): string {
  const p = o.placement?.category;
  return p && c.standards.scale.categories[p] ? p : o.category;
}

/**
 * Design-space height (before object scale and metres-per-unit) measured from the object's real geometry:
 * the union of its rigid placement bounds and canopy envelope, falling back to the declared height.
 */
export function measuredDesignHeight(o: {
  height: number;
  placement?: {
    bounds?: { min: readonly number[]; max: readonly number[] };
    canopy?: { yMin: number; yMax: number };
  };
}): number {
  const b = o.placement?.bounds;
  const c = o.placement?.canopy;
  if (!b && !c) return o.height;
  let lo = b ? b.min[1] : c!.yMin;
  let hi = b ? b.max[1] : c!.yMax;
  if (c) {
    lo = Math.min(lo, c.yMin);
    hi = Math.max(hi, c.yMax);
  }
  const h = hi - lo;
  return h > 0 ? h : o.height;
}

/** Metric height (m) of an object at placement scale 1: measured design height x metric scale x metres per unit. */
export function objectHeight(c: Pick<Content, 'objects' | 'standards'>, id: string): number {
  const o = c.objects.objects[id];
  return o ? measuredDesignHeight(o) * o.scale * c.standards.scale.metersPerUnit : 0;
}

/** Declared creature height (m): the body only, a lower bound of what the rig measures. */
export function creatureBodyHeight(c: Pick<Content, 'creature' | 'standards'>): number {
  return c.creature.body.height * c.creature.scale * c.standards.scale.metersPerUnit;
}

export function creatureBodyWidth(c: Pick<Content, 'creature' | 'standards'>): number {
  return c.creature.body.width * c.creature.scale * c.standards.scale.metersPerUnit;
}

export function scaleIssues(
  c: Pick<Content, 'standards' | 'objects' | 'creature' | 'animation' | 'environment' | 'materials'>,
  opts: { slots?: ResolvedSlot[]; measure?: CreatureMeasure } = {},
): { issues: ScaleIssue[]; stats: Record<string, number> } {
  const issues: ScaleIssue[] = [];
  const err = (area: string, message: string) => issues.push({ severity: 'error', area, message });
  const warn = (area: string, message: string) => issues.push({ severity: 'warning', area, message });
  const s = c.standards.scale;
  const mpu = s.metersPerUnit;
  const stats: Record<string, number> = { humanHeightCm: Math.round(s.human.height * 100) };

  // ── creature: size is a property of the species, never of rarity, variant or placement
  if (s.creature.sizeFollowsRarity) err('standards.scale', 'creature.sizeFollowsRarity must stay false: rarity, variants and finishes never change a creature size');
  const declared = creatureBodyHeight(c);
  if (declared > s.creature.maxHeight) err('creature', `the body alone is ${cm(declared)} tall (body.height ${c.creature.body.height} x scale ${c.creature.scale}); the limit is ${cm(s.creature.maxHeight)}`);
  const bodyW = creatureBodyWidth(c);
  if (Math.abs(bodyW - c.standards.units.creatureBodyWidth) > 0.05 * c.standards.units.creatureBodyWidth) {
    warn('standards.units', `creatureBodyWidth is ${c.standards.units.creatureBodyWidth} m but body.width x scale is ${bodyW.toFixed(3)} m`);
  }
  const m = opts.measure;
  const restClips = s.creature.restClips.filter((k) => c.animation.clips[k]);
  if (!restClips.length) warn('standards.scale', 'none of standards.scale.creature.restClips exists in the animation clips: the creature height cannot be measured');
  let creatureHeight = declared;
  if (m) {
    creatureHeight = m.height;
    stats.creatureHeightCm = Math.round(m.height * 100);
    stats.creaturePeakCm = Math.round(m.peak * 100);
    if (m.height > s.creature.maxHeight) {
      err('creature', `stands ${cm(m.height)} tall in "${m.tallestClip}" (permanent features included); the limit is ${cm(s.creature.maxHeight)}`);
    }
    if (m.peak > s.creature.maxPeakHeight) warn('creature', `reaches ${cm(m.peak)} in "${m.peakClip}"; not even a leap or a stretch may go above ${cm(s.creature.maxPeakHeight)}`);
    if (m.height < declared * 0.95) warn('creature', `measured height ${cm(m.height)} is below the body height ${cm(declared)}: the measurement missed a part`);
  } else {
    stats.creatureHeightCm = Math.round(declared * 100);
  }

  // ── the creature stays visible behind foliage: the cutaway's clear core must cover the whole creature
  const cut = c.environment.camera.cutaway;
  if (cut.enabled) {
    const flagged = Object.values(c.materials.materials).filter((d) => d.cutaway).length;
    if (!flagged) warn('environment.camera.cutaway', 'is enabled but no material has `cutaway: true`, so nothing can be cut open');
    const core = cut.radius * (1 - cut.softness);
    if (core < 0.5 * creatureHeight) {
      warn('environment.camera.cutaway', `the clear core of the hole is ${cm(core)} (radius ${cm(cut.radius)} x (1 - softness ${cut.softness})), less than half the creature (${cm(creatureHeight)}): a creature behind foliage would be cut by the hole's dithered edge`);
    }
    if (cut.backing < 0.4 * creatureHeight) {
      warn('environment.camera.cutaway', `the backing radius ${cm(cut.backing)} is less than 40 % of the creature (${cm(creatureHeight)}): at the edge of the diorama, where the hole may open only around the creature, the creature itself would be cut`);
    }
    if (cut.backing > cut.radius) warn('environment.camera.cutaway', `the backing radius ${cm(cut.backing)} is larger than the hole radius ${cm(cut.radius)}`);
    stats.cutawayCoreCm = Math.round(core * 100);
  }

  // ── objects: the height range of their category, at placement scale 1 and as placed
  const cats = s.categories;
  for (const [id, o] of Object.entries(c.objects.objects)) {
    const key = scaleCategory(c, o);
    const range = cats[key]?.height;
    if (!range) {
      err(`objects.${id}`, `category "${key}" has no height range in standards.scale.categories`);
      continue;
    }
    const h = measuredDesignHeight(o) * o.scale * mpu;
    if (h < range[0] - 1e-9 || h > range[1] + 1e-9) {
      err(`objects.${id}`, `is ${cm(h)} tall (height ${o.height} x scale ${o.scale}); a ${o.category} is ${cm(range[0])} to ${cm(range[1])} in the real world (standards.scale.categories)`);
    }
  }
  if (opts.slots) {
    let smallestTree = Infinity;
    for (const slot of opts.slots) {
      const o = c.objects.objects[slot.fill.object];
      const range = o && cats[scaleCategory(c, o)]?.height;
      if (!o || !range) continue;
      const h = measuredDesignHeight(o) * slot.scale * mpu;
      if (o.category === 'tree') smallestTree = Math.min(smallestTree, h);
      const lo = range[0] * (1 - PLACEMENT_TOLERANCE), hi = range[1] * (1 + PLACEMENT_TOLERANCE);
      if (h < lo || h > hi) warn(`scene.${slot.tileId}.${slot.slotId}`, `${slot.fill.object} is ${cm(h)} tall as placed (scale ${slot.scale.toFixed(2)}); a ${scaleCategory(c, o)} is ${cm(range[0])} to ${cm(range[1])}`);
    }
    if (Number.isFinite(smallestTree)) {
      stats.smallestTreeCm = Math.round(smallestTree * 100);
      if (smallestTree < s.treeToCreatureMin * creatureHeight) {
        err('scene', `the smallest tree is ${cm(smallestTree)} tall, less than ${s.treeToCreatureMin} x the creature (${cm(creatureHeight)}): creatures must read visibly smaller than trees`);
      }
    }
  }
  return { issues, stats };
}
