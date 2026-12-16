/**
 * Spatial integrity (ADR 0044): ground anchoring, overlap, cross-tile collision, the connected 36-tile world, saves,
 * auto-fix undo/redo and intentional floating. Pure and deterministic: synthetic objects are cloned from the shipped
 * library with a `placement` block, so a failure points at the placement rules, not at a model file.
 */
import { describe, expect, it } from 'vitest';
import { fresh, loadContent, withTiles, type Placement } from './helpers.ts';
import { parseSection } from '../src/core/content.ts';
import type { Content, ObjectDefT } from '../src/core/schema.ts';
import type { PlacementDefT } from '../src/core/spatialSchema.ts';
import {
  applyFixPlan, deriveSpatialProfile, invertFixPlan, planAutoFix, resolvePlacementInstances, scaleReport, SpatialIndex,
  validateLayout, validatePlacement, type SpatialCode, type SpatialReport,
} from '../src/core/placement.ts';
import { spatialIssues } from '../src/core/validate.ts';
import { loadHabitatFixtures } from '../tools/spatial/fixtures.ts';
import { resolveSlots, resolveTiles, rotateLocal, slotAnchorOriginOffset } from '../src/core/tiles.ts';

type Fill = Placement['slots'][string];

/** Content with a few synthetic objects (clones of shipped ones with a placement block) on the given tiles. */
function scene(defs: Record<string, { base: string; patch?: Partial<ObjectDefT>; placement?: PlacementDefT }>, tiles: Partial<Placement>[]): Content {
  const c = withTiles(tiles);
  for (const [id, d] of Object.entries(defs)) {
    const o = structuredClone(c.objects.objects[d.base]);
    c.objects.objects[id] = { ...o, ...d.patch, ...(d.placement ? { placement: d.placement } : {}) };
  }
  return c;
}

const codes = (r: SpatialReport): SpatialCode[] => r.issues.map((i) => i.code);
const at = (slots: Record<string, Fill>, extra: Partial<Placement> = {}): Partial<Placement> => ({ slots, ...extra });
const TREE = { base: 'tree_round' } as const;

describe('ground anchoring', () => {
  it('1. an imported model whose trunk is off its origin stands on the slot point, not its origin', () => {
    const c = scene(
      { offset_tree: { ...TREE, placement: { groundAnchor: [0.8, 0, -0.5], bounds: { min: [-1, 0, -1], max: [1, 2, 1] } } }, plain_tree: TREE },
      [at({ c: { object: 'offset_tree' }, e: { object: 'plain_tree' } })],
    );
    const [off, plain] = resolvePlacementInstances(c);
    const slotPoint = [c.standards.tile.slots.c[0], c.standards.tile.slots.c[1]];
    expect(off.anchorWorld[0]).toBeCloseTo(slotPoint[0], 6);
    expect(off.anchorWorld[2]).toBeCloseTo(slotPoint[1], 6);
    // the model origin moved opposite to the anchor (scaled), the plain tree's origin is the slot point
    expect(off.worldX).toBeCloseTo(-0.8 * off.scale, 6);
    expect(off.worldZ).toBeCloseTo(0.5 * off.scale, 6);
    expect(plain.worldX).toBeCloseTo(plain.anchorWorld[0], 6);
  });

  it('2. floating palm regression: the coconut palm of Coral Lagoon stands on its tile', () => {
    const fx = loadHabitatFixtures();
    const lagoon = fx.habitats['coral-lagoon'];
    const palm = resolvePlacementInstances(lagoon).find((i) => i.ref.object === 'hybrid_tree_coconut');
    expect(palm).toBeDefined();
    // the measured trunk base of tree_coconut.runtime.glb (its root bone sits at -0.797, 0.840 off the bounds centre)
    expect(palm!.profile.anchorSource).not.toBe('origin');
    expect(palm!.profile.anchor[0]).toBeCloseTo(-0.86, 1);
    expect(palm!.profile.anchor[2]).toBeCloseTo(0.9, 1);
    const tile = lagoon.scene.tiles.find((t) => t.id === palm!.ref.tileId)!;
    const half = lagoon.standards.tile.size / 2;
    expect(Math.abs(palm!.anchorWorld[0] - tile.x * lagoon.standards.tile.size)).toBeLessThan(half);
    expect(Math.abs(palm!.anchorWorld[2] - tile.z * lagoon.standards.tile.size)).toBeLessThan(half);
    const r = validateLayout(lagoon);
    expect(r.issues.filter((i) => i.code === 'TILE_EDGE_UNSUPPORTED' && i.ref.object === 'hybrid_tree_coconut')).toEqual([]);
  });

  it('3. scaled and rotated placement keeps the anchor on the slot and the lowest point on the ground', () => {
    const anchor: [number, number, number] = [0.5, 0.1, 0.3];
    const c = scene(
      { t: { ...TREE, placement: { groundAnchor: anchor, bounds: { min: [-0.3, 0.1, -0.3], max: [1.3, 2.4, 0.9] } } } },
      [at({ c: { object: 't', rot: 90, scale: 1.2 } })],
    );
    const [i] = resolvePlacementInstances(c);
    expect(i.anchorWorld[0]).toBeCloseTo(0, 6);
    expect(i.anchorWorld[2]).toBeCloseTo(0, 6);
    expect(i.bounds.min[1]).toBeCloseTo(i.groundY, 6);
    expect(codes(validateLayout(c, { nav: false }))).not.toContain('GROUND_FLOATING');
    expect(codes(validateLayout(c, { nav: false }))).not.toContain('GROUND_SINKING');
  });

  it('3b. the gizmo origin-to-anchor offset matches resolveSlots for an off-centre anchor under scale, rotation and tile rotation', () => {
    for (const [fillRot, tileRot, scale] of [[0, 0, 1], [90, 0, 1.2], [-37, 1, 0.8], [180, 3, 1.5]] as const) {
      const c = scene(
        { t: { ...TREE, placement: { groundAnchor: [0.8, 0, -0.5], bounds: { min: [-1, 0, -1], max: [1, 2, 1] } } } },
        [{ slots: { c: { object: 't', offset: [0.2, -0.15], rot: fillRot, scale } }, rot: tileRot }],
      );
      const tile = resolveTiles(c).tiles[0];
      const { slots } = resolveSlots(c, [tile]);
      const obj = c.objects.objects.t;
      const resolvedScale = scale * (obj.scale ?? 1);
      const [ox, oz] = slotAnchorOriginOffset(obj, fillRot, resolvedScale);
      const [mx, mz] = rotateLocal(slots[0].pos[0] - tile.origin[0], slots[0].pos[2] - tile.origin[2], (4 - tileRot) % 4);
      const anchor = c.standards.tile.slots.c;
      const slotLocal = [anchor[0] + 0.2, anchor[1] - 0.15];
      expect(mx + ox).toBeCloseTo(slotLocal[0], 5);
      expect(mz + oz).toBeCloseTo(slotLocal[1], 5);
    }
  });

  it('4. raised tile: ground follows the level; an object past the tile edge is unsupported', () => {
    const c = scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't', offset: [0.7, 0] } }, { level: 2 })]);
    const [inCentre, past] = resolvePlacementInstances(c);
    expect(inCentre.groundY).toBeCloseTo(2 * c.standards.tile.levelHeight, 6);
    expect(inCentre.bounds.min[1]).toBeCloseTo(inCentre.groundY, 6);
    const r = validateLayout(c, { nav: false });
    expect(r.issues.some((i) => i.code === 'TILE_EDGE_UNSUPPORTED' && i.ref.slot === past.slot)).toBe(true);
    expect(r.issues.some((i) => i.code === 'TILE_EDGE_UNSUPPORTED' && i.ref.slot === inCentre.slot)).toBe(false);
  });
});

describe('overlap', () => {
  it('5. two trunks intersecting is a TRUNK_PENETRATION error naming both', () => {
    const c = scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't', offset: [-0.5, 0] } })]);
    const r = validateLayout(c, { nav: false });
    const hit = r.issues.find((i) => i.code === 'TRUNK_PENETRATION');
    expect(hit?.severity).toBe('error');
    expect(hit?.other).toBeDefined();
    expect(new Set([hit!.ref.slot, hit!.other!.slot])).toEqual(new Set(['c', 'e']));
  });

  it('6. crowns overlapping beyond the allowance are reported', () => {
    const crown = { canopy: { radius: 1.0, yMin: 1, yMax: 2.2 } };
    const c = scene({ t: { ...TREE, placement: crown } }, [at({ nw: { object: 't' }, ne: { object: 't', offset: [-0.5, 0] } })]);
    const hit = validateLayout(c, { nav: false }).issues.find((i) => i.code === 'CANOPY_OVERLAP');
    expect(hit).toBeDefined();
    expect(['warning', 'error']).toContain(hit!.severity);
    // the same trees far apart (one tile away) are fine
    const apart = scene({ t: { ...TREE, placement: crown } }, [at({ c: { object: 't' } }), at({ c: { object: 't' } })]);
    expect(codes(validateLayout(apart, { nav: false }))).not.toContain('CANOPY_OVERLAP');
  });

  it('7. soft vegetation may overlap within the limit and no further', () => {
    const base = fresh();
    const bush = base.objects.objects.bush_round;
    const sp = base.standards.spatial;
    const r = Math.max(bush.collider && bush.collider.shape === 'cylinder' ? bush.collider.radius : bush.footprint.radius, 0.01) * bush.scale;
    // penetration just inside the soft allowance (the trunk margin is part of the measured penetration)
    const allowed = Math.max(0, sp.overlap.softMaxShare * 0.9 * 2 * r - sp.overlap.trunkMargin);
    const gap = 2 * r - allowed;
    const mild = scene({}, [at({ w: { object: 'bush_round' }, e: { object: 'bush_round', offset: [-(1.2 - gap), 0] } })]);
    const deep = scene({}, [at({ w: { object: 'bush_round' }, e: { object: 'bush_round', offset: [-1.1, 0] } })]);
    expect(codes(validateLayout(mild, { nav: false }))).not.toContain('SOLID_INTERSECTION');
    expect(codes(validateLayout(deep, { nav: false }))).toContain('SOLID_INTERSECTION');
  });

  it('8. a tree growing through a building is rejected', () => {
    const c = scene(
      { hut: { base: 'cozy_nest', placement: { category: 'building' } }, t: TREE },
      [at({ c: { object: 'hut' }, e: { object: 't', offset: [-0.45, 0] } })],
    );
    const r = validateLayout(c, { nav: false });
    const hit = r.issues.find((i) => i.code === 'TRUNK_PENETRATION' || i.code === 'SOLID_INTERSECTION');
    expect(hit?.severity).toBe('error');
    expect(new Set([hit!.ref.object, hit!.other!.object])).toEqual(new Set(['hut', 't']));
  });

  it('9. objects on neighbouring tiles collide across the seam', () => {
    const c = scene({}, [
      { id: 'a', type: 'meadow', x: 0, z: 0, rot: 0, level: 0, slots: { e: { object: 'rock_cluster', offset: [0.35, 0] } } },
      { id: 'b', type: 'meadow', x: 1, z: 0, rot: 0, level: 0, slots: { w: { object: 'rock_cluster', offset: [-0.35, 0] } } },
    ]);
    const hit = validateLayout(c, { nav: false }).issues.find((i) => i.code === 'SOLID_INTERSECTION');
    expect(hit).toBeDefined();
    expect(new Set([hit!.ref.tileId, hit!.other!.tileId])).toEqual(new Set(['a', 'b']));
  });
});

describe('world and navigation', () => {
  it('10. the connected 36-tile world validates inside the time budget, deterministically', () => {
    const fx = loadHabitatFixtures();
    expect(fx.world).not.toBeNull();
    expect(fx.worldTiles).toBe(36);
    const world = fx.world!;
    validateLayout(world); // warm the profile cache and the resolved instances
    const t = performance.now();
    const a = validateLayout(world, { nav: false });
    const ms = performance.now() - t;
    expect(a.stats.tiles).toBe(36);
    expect(a.stats.instances).toBeGreaterThan(100);
    // the budget (standards.spatial.budgetMs) is a target; the test allows 4x for a loaded CI machine
    expect(ms).toBeLessThan(world.standards.spatial.budgetMs * 4);
    const b = validateLayout(world, { nav: false });
    expect(b.issues).toEqual(a.issues);
    // cross-tile pairs were tested through the spatial hash, not all-pairs
    const n = a.stats.instances;
    expect(a.stats.pairsTested).toBeLessThan((n * (n - 1)) / 2 / 4);
  });

  it('11. a connected habitat keeps its creature walkable area in one piece', () => {
    const fx = loadHabitatFixtures();
    for (const id of ['forest-glade', 'sakura-retreat']) {
      const r = validateLayout(fx.habitats[id]);
      expect(codes(r), id).not.toContain('NAV_DISCONNECTED');
      expect(codes(r), id).not.toContain('NAV_BLOCKED');
    }
  });

  it('12. save and load keep every placement identical', () => {
    const fx = loadHabitatFixtures();
    const c = fx.habitats['coral-lagoon'];
    const reloaded = parseSection('scene', JSON.parse(JSON.stringify(c.scene)));
    expect(reloaded.ok).toBe(true);
    if (!reloaded.ok) return;
    const before = resolvePlacementInstances(c);
    const after = resolvePlacementInstances({ ...c, scene: reloaded.value });
    expect(after.map((i) => [i.key, i.anchorWorld, i.groundY, i.bounds, i.yaw, i.scale])).toEqual(before.map((i) => [i.key, i.anchorWorld, i.groundY, i.bounds, i.yaw, i.scale]));
  });
});

describe('auto-fix', () => {
  const overlapping = () => scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't', offset: [-0.5, 0] } })]);

  it('13. a fix plan clears the finding, is deterministic, and undoes and redoes exactly', () => {
    const c = overlapping();
    const report = validateLayout(c, { nav: false });
    expect(codes(report)).toContain('TRUNK_PENETRATION');
    const plan = planAutoFix(c, report);
    expect(plan.patches.length).toBeGreaterThan(0);
    expect(planAutoFix(c, report)).toEqual(plan);
    const fixed = applyFixPlan(c.scene, plan);
    expect(codes(validateLayout({ ...c, scene: fixed }, { nav: false }))).not.toContain('TRUNK_PENETRATION');
    expect(c.scene.tiles[0].slots.e.offset).toEqual([-0.5, 0]); // the input scene is untouched
    const undone = applyFixPlan(fixed, invertFixPlan(plan));
    expect(undone).toEqual(c.scene);
    expect(applyFixPlan(undone, plan)).toEqual(fixed);
  });

  it('13b. an approved layout is never written', () => {
    const c = overlapping();
    c.scene.meta.status = 'approved';
    const plan = planAutoFix(c, validateLayout(c, { nav: false }));
    expect(plan.patches).toEqual([]);
    expect(plan.unresolved.length).toBeGreaterThan(0);
  });

  it('14. an intentionally floating object is exempt, an accidental one is not', () => {
    const hover = { groundAnchor: [0, 0, 0] as [number, number, number], bounds: { min: [-0.2, 0.5, -0.2] as [number, number, number], max: [0.2, 0.9, 0.2] as [number, number, number] } };
    const c = scene(
      { lantern: { base: 'rock_cluster', placement: { ...hover, floating: { intentional: true, height: 0.5 } } }, drift: { base: 'rock_cluster', placement: hover } },
      [at({ w: { object: 'lantern' }, e: { object: 'drift' } })],
    );
    // a bare `bounds` seats the object on the ground; only an authored anchor at the origin keeps the hover
    const floating = validateLayout(c, { nav: false }).issues.filter((i) => i.code === 'GROUND_FLOATING');
    expect(floating.map((i) => i.ref.object)).toEqual(['drift']);
  });
});

describe('placement queries', () => {
  it('validatePlacement previews a drag without touching the scene', () => {
    const c = scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't' } })]);
    const ok = validatePlacement(c, { tileId: 't0', slot: 'e', object: 't', offset: [0, 0.4] });
    const bad = validatePlacement(c, { tileId: 't0', slot: 'e', object: 't', offset: [-0.55, 0] });
    expect(codes(ok)).not.toContain('TRUNK_PENETRATION');
    expect(codes(bad)).toContain('TRUNK_PENETRATION');
    expect(c.scene.tiles[0].slots.e.offset).toBeUndefined();
  });

  it('the spatial index revalidates only the neighbourhood of a change', () => {
    const c = scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't', offset: [-0.5, 0] }, nw: { object: 't' } })]);
    const index = new SpatialIndex(c.standards.spatial.index.cell);
    const r = index.revalidate(c, ['t0/e']);
    expect(r.issues.some((i) => i.code === 'TRUNK_PENETRATION')).toBe(true);
    expect(r.stats.instances).toBe(1);
    expect(index.query({ x: 0, z: 0, radius: 0.2 }).map((i) => i.slot)).toContain('c');
  });

  it('deriveSpatialProfile honours overrides and does not share state with the cache', () => {
    const c = loadContent();
    const base = deriveSpatialProfile(c, 'tree_round');
    const over = deriveSpatialProfile(c, 'tree_round', { category: 'rock' });
    expect(over.category).toBe('rock');
    expect(deriveSpatialProfile(c, 'tree_round').category).toBe(base.category);
  });
});

describe('scale standard', () => {
  it('every adopted spatial target range sits inside the matching standards.scale.categories range', () => {
    const { standards } = loadContent();
    for (const [id, t] of Object.entries(standards.spatial.scaleTargets)) {
      if (!t.adopted || !t.category) continue;
      const cat = standards.scale.categories[t.category]?.height;
      expect(cat, `${id}: category ${t.category}`).toBeDefined();
      expect(t.adopted[0], id).toBeGreaterThanOrEqual(cat![0] - 1e-9);
      expect(t.adopted[1], id).toBeLessThanOrEqual(cat![1] + 1e-9);
    }
  });

  it('scaleReport measures an object at a candidate multiplier', () => {
    const c = loadContent();
    const one = scaleReport(c, { objectId: 'tree_round' });
    const big = scaleReport(c, { objectId: 'tree_round', scale: 1.2 });
    expect(big.measured.h).toBeCloseTo(one.measured.h * 1.2, 6);
    expect(big.canonical.h).toBeCloseTo(one.canonical.h, 6);
    expect(big.checks.length).toBeGreaterThan(0);
  });

  it('spatial errors fail validation by default and can be demoted explicitly', () => {
    const c = overlapping2();
    expect(c.standards.spatial.enforce).toBe(true);
    expect(spatialIssues(c).some((i) => i.area.startsWith('spatial.TRUNK_PENETRATION') && i.severity === 'error')).toBe(true);
    c.standards.spatial.enforce = false;
    const issues = spatialIssues(c);
    expect(issues.some((i) => i.area.startsWith('spatial.TRUNK_PENETRATION'))).toBe(true);
    expect(issues.every((i) => i.severity !== 'error')).toBe(true);
  });
});

function overlapping2(): Content {
  return scene({ t: TREE }, [at({ c: { object: 't' }, e: { object: 't', offset: [-0.5, 0] } })]);
}
