import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { restPose } from '../src/core/anim.ts';
import { activateComposition } from '../src/core/compositions.ts';
import { NavGrid } from '../src/core/nav.ts';
import { creatureBodyHeight, creatureBodyWidth, objectHeight, scaleIssues } from '../src/core/scale.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { CurletRig } from '../src/render/creature.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { buildHuman, measureCreature } from '../src/render/scale.ts';
import { fresh, loadContent } from './helpers.ts';

const c0 = loadContent();
const measured = measureCreature(c0);
const errors = (c = c0, measure = measureCreature(c)) => validateContent(c, { measure }).issues.filter((i) => i.severity === 'error');
const placed = (c = c0) => {
  const { tiles } = resolveTiles(c);
  return resolveSlots(c, tiles).slots;
};

describe('the World Scale Standard (ADR 0022)', () => {
  it('keeps 1 world unit = 1 m and the 175 cm calibration human', () => {
    const s = c0.standards.scale;
    expect(s.metersPerUnit).toBe(1);
    expect(s.human.height).toBeCloseTo(1.75, 6);
    expect(s.human.eyeHeight).toBeLessThan(s.human.height);
    expect(s.human.shoulderWidth).toBeGreaterThan(0.3);
    expect(c0.standards.tile.size).toBe(2); // a 2 m tile
  });

  it('defines a real-world height range for every object category in use', () => {
    for (const [id, o] of Object.entries(c0.objects.objects)) expect(c0.standards.scale.categories[o.category], `${id}: ${o.category}`).toBeDefined();
    for (const [cat, r] of Object.entries(c0.standards.scale.categories)) expect(r.height[0], cat).toBeLessThan(r.height[1]);
  });

  it('is clean on the shipped content, measured creature included', () => {
    expect(errors()).toEqual([]);
  });
});

describe('the creature size limit', () => {
  it('stands at most 100 cm in every normal standing or resting pose, permanent features included', () => {
    const limit = c0.standards.scale.creature.maxHeight;
    expect(limit).toBe(1);
    expect(measured.height).toBeLessThanOrEqual(limit);
    for (const k of c0.standards.scale.creature.restClips) expect(measured.byClip[k], k).toBeLessThanOrEqual(limit);
    expect(measured.rest).toBeLessThanOrEqual(limit);
  });

  it('is measured from the real rig: the curl and the bud count, so it is taller than the body alone', () => {
    expect(measured.height).toBeGreaterThan(creatureBodyHeight(c0) * 1.3);
    expect(measured.rest).toBeGreaterThan(creatureBodyHeight(c0));
    expect(Object.keys(measured.byClip).sort()).toEqual(Object.keys(c0.animation.clips).sort());
    expect(c0.standards.scale.creature.restClips).toContain(measured.tallestClip === 'rest pose' ? 'idle' : measured.tallestClip);
  });

  it('never lets a leap or a stretch carry it above the calibration human', () => {
    expect(measured.peak).toBeGreaterThan(measured.height); // a hop or startle does leave the ground
    expect(measured.peak).toBeLessThanOrEqual(c0.standards.scale.creature.maxPeakHeight);
    expect(c0.standards.scale.creature.maxPeakHeight).toBeLessThanOrEqual(c0.standards.scale.human.height);
  });

  it('is smaller than every tree by at least the standard ratio, and smaller than the human', () => {
    const smallest = Math.min(...placed().filter((s) => c0.objects.objects[s.fill.object].category === 'tree').map((s) => c0.objects.objects[s.fill.object].height * s.scale));
    expect(smallest / measured.height).toBeGreaterThanOrEqual(c0.standards.scale.treeToCreatureMin);
    expect(measured.height).toBeLessThan(c0.standards.scale.human.height);
  });

  it('has the declared body width in metres (standards.units.creatureBodyWidth)', () => {
    expect(creatureBodyWidth(c0)).toBeCloseTo(c0.standards.units.creatureBodyWidth, 1);
    expect(measured.width).toBeGreaterThan(creatureBodyWidth(c0) * 0.8);
    expect(measured.width).toBeLessThan(creatureBodyWidth(c0) * 1.4);
  });

  it('does not depend on rarity: every variant and finish measures the same height', () => {
    expect(new Set(Object.values(c0.creature.variants).map((v) => v.rarity)).size).toBeGreaterThan(1);
    for (const v of Object.keys(c0.creature.variants)) {
      const m = measureCreature(c0, { variant: v, samples: 6 });
      expect(m.height, v).toBeCloseTo(measured.height, 2);
    }
    expect(c0.standards.scale.creature.sizeFollowsRarity).toBe(false);
  });

  it('ignores the contact blob and the night halo (flat helpers, not the body)', () => {
    const lib = new MaterialLibrary(c0, createWorldUniforms());
    const rig = new CurletRig(c0.creature, lib.creature(c0.creature.species, c0.creature.defaultVariant), createBlobMaterial(0.3, 0.5));
    rig.applyPose(restPose(c0.animation), 0);
    const before = rig.solidBounds().clone();
    rig.halo.visible = true;
    rig.halo.scale.setScalar(40);
    rig.root.updateMatrixWorld(true);
    expect(rig.solidBounds().equals(before)).toBe(true);
    expect(before.max.y).toBeGreaterThan(0.5);
    expect(before.min.y).toBeGreaterThanOrEqual(-0.01); // stands on the ground
  });

  it('scales with creature.scale and with nothing else', () => {
    const c = fresh();
    c.creature.scale = c.creature.scale * 1.25;
    const m = measureCreature(c, { samples: 6 });
    expect(m.height / measured.height).toBeCloseTo(1.25, 2);
  });
});

describe('the validator enforces the standard', () => {
  it('rejects a creature taller than 100 cm, measured and declared', () => {
    const c = fresh();
    c.creature.scale = 1.2; // the Milestone 02 hero: ~1.1 m at rest and ~1.4 m in motion
    const msgs = errors(c).map((e) => e.message).join('\n');
    expect(msgs).toMatch(/stands \d+ cm tall in "[a-z_ ]+" \(permanent features included\); the limit is 100 cm/);
  });

  it('rejects a body that alone is taller than 100 cm even without a measurement', () => {
    const c = fresh();
    c.creature.scale = 1.6;
    const r = scaleIssues(c, { slots: placed(c) }).issues;
    expect(r.some((i) => i.severity === 'error' && /the body alone/.test(i.message))).toBe(true);
  });

  it('rejects a rarity that changes size', () => {
    const c = fresh();
    c.standards.scale.creature.sizeFollowsRarity = true;
    expect(errors(c).map((e) => e.message).join('\n')).toMatch(/sizeFollowsRarity must stay false/);
  });

  it('rejects an object outside the real-world range of its category', () => {
    const c = fresh();
    c.objects.objects.mushroom_cluster.scale = 5; // a 1.3 m mushroom
    c.objects.objects.tree_round.scale = 0.4; // a 90 cm "tree"
    const msgs = errors(c).map((e) => e.message).join('\n');
    expect(msgs).toMatch(/objects\.mushroom_cluster|a mushroom is/);
    expect(msgs).toMatch(/a tree is 300 cm to 700 cm/);
  });

  it('rejects trees that are not visibly taller than the creature', () => {
    const c = fresh();
    c.standards.scale.treeToCreatureMin = 6;
    expect(errors(c).map((e) => e.message).join('\n')).toMatch(/smallest tree is \d+ cm tall, less than 6 x the creature/);
  });

  it('warns about a placement that stretches an object past its category range', () => {
    const c = fresh();
    c.scene.tiles[0].slots.sw = { object: 'mushroom_cluster', scale: 6 };
    const r = scaleIssues(c, { slots: placed(c) }).issues;
    expect(r.some((i) => i.severity === 'warning' && /as placed/.test(i.message))).toBe(true);
  });

  it('warns when the creature measurement is missing a part (a stale or partial rig)', () => {
    const r = scaleIssues(c0, { slots: placed(), measure: { ...measured, height: 0.2, rest: 0.2, byClip: {}, peak: 0.2 } }).issues;
    expect(r.some((i) => /missed a part/.test(i.message))).toBe(true);
  });
});

describe('metric scale reaches every consumer through the slot scale', () => {
  it('multiplies the object scale into the placement scale', () => {
    for (const s of placed()) {
      const fillScale = c0.scene.tiles.find((t) => t.id === s.tileId)!.slots[s.slotId].scale ?? 1;
      expect(s.scale, `${s.tileId}.${s.slotId}`).toBeCloseTo(fillScale * c0.objects.objects[s.fill.object].scale, 9);
    }
  });

  it('gives every placed object its category height in metres', () => {
    for (const s of placed()) {
      const o = c0.objects.objects[s.fill.object];
      const h = o.height * s.scale;
      const r = c0.standards.scale.categories[o.category].height;
      expect(h, `${s.tileId}.${s.slotId} ${s.fill.object}`).toBeGreaterThanOrEqual(r[0] * 0.75);
      expect(h, `${s.tileId}.${s.slotId} ${s.fill.object}`).toBeLessThanOrEqual(r[1] * 1.25);
    }
  });

  it('blocks navigation with the metric footprint: a bigger object blocks more cells', () => {
    const count = (scale: number) => {
      const c = fresh();
      // the metric-footprint oracle lives on the parked original layout (tree at mound.c)
      activateComposition(c.scene, 'original');
      c.objects.objects.tree_round.scale = scale;
      const { tiles } = resolveTiles(c);
      const { slots } = resolveSlots(c, tiles);
      const nav = new NavGrid(c, tiles, slots);
      return [...nav.cells.values()].filter((x) => x.blockedBy === 'mound.c').length;
    };
    expect(count(2.4)).toBeGreaterThan(count(1.2));
  });

  it('measures objects in metres', () => {
    expect(objectHeight(c0, 'tree_round')).toBeCloseTo(c0.objects.objects.tree_round.height * c0.objects.objects.tree_round.scale, 9);
    expect(objectHeight(c0, 'no_such_object')).toBe(0);
  });
});

describe('the rig is a metric rig', () => {
  it('has its root scale equal to creature.scale (design size to metres)', () => {
    const lib = new MaterialLibrary(c0, createWorldUniforms());
    const rig = new CurletRig(c0.creature, lib.creature(c0.creature.species, c0.creature.defaultVariant), createBlobMaterial(0.3, 0.5));
    expect(rig.root.scale.x).toBeCloseTo(c0.creature.scale, 9);
    expect(rig.worldHeight).toBeCloseTo(c0.creature.body.height * c0.creature.scale, 9);
    expect(new THREE.Box3().setFromObject(rig.root).isEmpty()).toBe(false);
  });
});

describe('the calibration human', () => {
  const human = buildHuman(c0.standards.scale.human, new THREE.MeshBasicMaterial());
  const box = new THREE.Box3().setFromObject(human);

  it('stands exactly as tall as the standard, on the ground', () => {
    expect(box.max.y).toBeCloseTo(c0.standards.scale.human.height, 5);
    expect(box.min.y).toBeCloseTo(0, 5);
  });

  it('is as wide at the shoulders as the standard', () => {
    expect(box.max.x - box.min.x).toBeCloseTo(c0.standards.scale.human.shoulderWidth, 2);
  });

  it('follows the standard when it changes', () => {
    const tall = buildHuman({ height: 1.9, shoulderWidth: 0.5, eyeHeight: 1.78 }, new THREE.MeshBasicMaterial());
    expect(new THREE.Box3().setFromObject(tall).max.y).toBeCloseTo(1.9, 5);
  });

  it('is clearly taller than the creature and shorter than the smallest tree', () => {
    expect(box.max.y).toBeGreaterThan(measured.height * 1.5);
    const trees = placed().filter((s) => c0.objects.objects[s.fill.object].category === 'tree').map((s) => c0.objects.objects[s.fill.object].height * s.scale);
    expect(Math.min(...trees)).toBeGreaterThan(box.max.y);
  });
});

describe('the creature-focus cutaway (ADR 0022)', () => {
  const issues = (c = c0) => scaleIssues(c, { slots: placed(c), measure: measured }).issues.filter((i) => i.area === 'environment.camera.cutaway');

  it('is on, and its clear core covers at least half the creature', () => {
    const cut = c0.environment.camera.cutaway;
    expect(cut.enabled).toBe(true);
    expect(cut.radius * (1 - cut.softness)).toBeGreaterThanOrEqual(0.5 * measured.height);
    expect(issues()).toEqual([]);
  });

  it('cuts foliage only: the crowns of every tree, never bark, ground or the creature', () => {
    const flagged = Object.entries(c0.materials.materials).filter(([, d]) => d.cutaway).map(([k]) => k);
    expect(flagged.length).toBeGreaterThan(0);
    for (const k of flagged) expect(k, k).toMatch(/^(leaf_|pine_)/);
    for (const k of ['bark', 'bark_dark', 'soil', 'grass_cap', 'stone']) expect(c0.materials.materials[k].cutaway, k).toBeFalsy();
    // every crown material of every tree variant is covered, so no variant becomes a wall the creature hides behind
    for (const id of ['tree_round', 'tree_pine']) {
      const o = c0.objects.objects[id];
      const used = new Set<string>(o.parts.filter((p) => /leaf|pine/.test(p.material)).map((p) => p.material));
      for (const v of Object.values(o.variants)) for (const m of Object.values(v.materials ?? {})) used.add(m);
      for (const m of used) if (/^(leaf|pine)/.test(m)) expect(c0.materials.materials[m].cutaway, `${id}: ${m}`).toBe(true);
    }
  });

  it('warns when the hole is smaller than the creature, or when nothing can be cut open', () => {
    const small = fresh();
    small.environment.camera.cutaway.radius = 0.4;
    expect(issues(small).some((i) => i.severity === 'warning' && /less than half the creature/.test(i.message))).toBe(true);
    const none = fresh();
    for (const d of Object.values(none.materials.materials)) delete d.cutaway;
    expect(issues(none).some((i) => /no material has/.test(i.message))).toBe(true);
    const off = fresh();
    off.environment.camera.cutaway.enabled = false;
    for (const d of Object.values(off.materials.materials)) delete d.cutaway;
    expect(issues(off)).toEqual([]);
  });

  it('keeps the hole closed where nothing lies behind it: the always-cut backing covers the creature, not more than the hole', () => {
    const cut = c0.environment.camera.cutaway;
    expect(cut.backing).toBeGreaterThanOrEqual(0.4 * measured.height);
    expect(cut.backing).toBeLessThanOrEqual(cut.radius);
    const thin = fresh();
    thin.environment.camera.cutaway.backing = 0.2;
    expect(issues(thin).some((i) => i.severity === 'warning' && /backing radius .* less than 40 %/.test(i.message))).toBe(true);
    const wide = fresh();
    wide.environment.camera.cutaway.backing = 1.2;
    expect(issues(wide).some((i) => /larger than the hole radius/.test(i.message))).toBe(true);
  });

  it('old content without a cutaway block still parses, with the default on', async () => {
    const { EnvironmentSchema } = await import('../src/core/schema.ts');
    const raw = JSON.parse(JSON.stringify(c0.environment)) as { camera: { cutaway?: unknown } };
    delete raw.camera.cutaway;
    const parsed = EnvironmentSchema.parse(raw);
    expect(parsed.camera.cutaway.enabled).toBe(true);
    expect(parsed.camera.cutaway.radius).toBeGreaterThan(0);
    expect(parsed.camera.cutaway.backing).toBeGreaterThan(0);
    // a cutaway block saved before `backing` existed gets the default too
    const mid = JSON.parse(JSON.stringify(c0.environment)) as { camera: { cutaway: Record<string, unknown> } };
    delete mid.camera.cutaway.backing;
    expect(EnvironmentSchema.parse(mid).camera.cutaway.backing).toBe(0.4);
  });
});
