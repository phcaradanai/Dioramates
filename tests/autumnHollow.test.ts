import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection, sceneFileFor } from '../src/core/content.ts';
import { atmosphereFloating, atmosphereLeaves, atmosphereStartHour } from '../src/core/atmosphere.ts';
import { computePois, NavGrid } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { scaleIssues } from '../src/core/scale.ts';
import type { Content } from '../src/core/schema.ts';
import { CHANNEL, SurfaceState } from '../src/core/surfaces.ts';
import { checkConnections, resolveSlots, resolveTiles, rotateCells, validateTileType } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh, loadPropModels } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();

const AUTUMN_TILE_IDS = [
  'amber_maple_grove', 'golden_spring', 'autumn_woodland',
  'pumpkin_patch', 'woodland_crossing', 'leaf_meadow',
  'acorn_garden', 'amber_pond', 'hollow_log_retreat',
] as const;
const AUTUMN_TILE_TYPES = ['meadow', 'spring_source', 'meadow', 'meadow', 'stream_straight', 'meadow', 'meadow', 'pond_inlet', 'meadow'] as const;
const NEW_AUTUMN_GLBS = [
  'woodland_waterfall', 'woodland_bridge', 'hollow_log_retreat', 'lantern_post', 'pumpkin_patch', 'rustic_fence', 'tree_stump',
  'fallen_branch', 'woodland_mushrooms', 'acorn_forage', 'autumn_rocks', 'autumn_bush', 'autumn_leaf_pile', 'cattail_reeds',
] as const;
const NEW_OBJECTS = [
  'autumn_maple_tree', 'autumn_golden_tree', ...NEW_AUTUMN_GLBS,
] as const;

function loadAutumn(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/autumn-hollow.json'), 'utf8'));
  const parsed = parseSection('scene', raw);
  if (!parsed.ok) throw new Error(parsed.error);
  c.scene = parsed.value;
  return c;
}

function glbJson(file: string): { materials?: { name?: string }[]; meshes?: unknown[]; nodes?: unknown[] } {
  const buf = fs.readFileSync(file);
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  const len = buf.readUInt32LE(12);
  expect(buf.toString('ascii', 16, 20)).toBe('JSON');
  return JSON.parse(buf.toString('utf8', 20, 20 + len));
}

describe('Habitat 03: Autumn Hollow', () => {
  it('is registered as a distinct provisional habitat scene alongside existing scenes without redesigning them', () => {
    expect(HABITAT_SCENES['autumn-hollow']).toEqual({ label: 'Autumn Hollow', file: 'scenes/autumn-hollow.json' });
    expect(sceneFileFor('autumn-hollow')).toBe('scenes/autumn-hollow.json');
    expect(sceneFileFor('sakura-retreat')).toBe('scenes/sakura-retreat.json');
    expect(sceneFileFor('moonbell-springs')).toBe('scenes/moonbell-springs.json');
    expect(sceneFileFor(null)).toBe('scenes/forest-glade.json');
    const c = loadAutumn();
    expect(c.scene.meta).toMatchObject({ id: 'autumn-hollow', title: 'Autumn Hollow', status: 'provisional' });
    expect(c.scene.label).toBe('Autumn Hollow');
    expect(c.scene.meta.notes).toContain('Autumn-Hollow-concept.png');
    expect(c.scene.meta.notes).toContain('tree_maple_v1.glb');
    // H02 was not edited into an autumn scene and keeps its own atmosphere-free record.
    const sakura = parseSection('scene', JSON.parse(fs.readFileSync(path.resolve('content/scenes/sakura-retreat.json'), 'utf8')));
    expect(sakura.ok).toBe(true);
    // ADR 0075 lets it carry a moon profile; ADR 0077 adds only the koi school (atmosphere.marine): no season, leaves, hour or water look
    if (sakura.ok) expect(Object.keys(sakura.value.atmosphere ?? {}).filter((k) => k !== 'moon' && k !== 'marine')).toEqual([]);
    const moonbell = parseSection('scene', JSON.parse(fs.readFileSync(path.resolve('content/scenes/moonbell-springs.json'), 'utf8')));
    expect(moonbell.ok).toBe(true);
    if (moonbell.ok) expect(moonbell.value.atmosphere).toBeUndefined();
  });

  it('defines exactly nine reusable modular tiles in 3x3 row-major order using existing terrain bases', () => {
    const c = loadAutumn();
    expect(c.scene.tiles).toHaveLength(9);
    expect(c.scene.tiles.map((t) => t.id)).toEqual([...AUTUMN_TILE_IDS]);
    expect(c.scene.tiles.map((t) => t.type)).toEqual([...AUTUMN_TILE_TYPES]);
    expect(c.scene.tiles.map((t) => [t.x, t.z])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    for (const t of c.scene.tiles) {
      expect(c.tiles.types[t.type], t.id).toBeDefined();
      expect(t.rot).toBe(0);
      expect(t.level).toBe(0);
      expect(Object.keys(t.slots).length, t.id).toBeGreaterThan(0);
    }
    // Every one of the nine tiles resolves, has valid slots and builds a complete physical layout when reused alone.
    for (const tile of c.scene.tiles) {
      const solo = loadAutumn();
      solo.scene.tiles = [{ ...tile, x: 1, z: 1 }];
      const resolved = resolveTiles(solo);
      expect(resolved.issues, tile.id).toEqual([]);
      expect(resolveSlots(solo, resolved.tiles).issues, tile.id).toEqual([]);
      const { slots } = resolveSlots(solo, resolved.tiles);
      const layout = buildPhysicalLayout(solo, resolved.tiles, slots);
      expect(layout.colliders.length, tile.id).toBeGreaterThan(0);
    }
  });

  it('validates with zero errors, zero scene warnings, nine modular tiles and a single navigation component', () => {
    const c = loadAutumn();
    const report = validateContent(c);
    const errors = report.issues.filter((i) => i.severity === 'error');
    const sceneWarns = report.issues.filter((i) => i.severity === 'warning' && (i.area.startsWith('scene') || i.area === 'nav' || i.area.startsWith('palette') || i.area.startsWith('scale')));
    expect(errors).toEqual([]);
    expect(sceneWarns).toEqual([]);
    expect(report.stats.tiles).toBe(9);
    expect(report.stats.badConnections).toBe(0);
    expect(report.stats.navComponents).toBe(1);
    expect(report.stats.reachablePois).toBeGreaterThanOrEqual(12);
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { layout, nav } = fixtures.scene(c);
    expect(nav.components().length).toBe(1);
    expect(nav.walkableCount()).toBeGreaterThan(260);
    const { pois } = computePois(c, tiles, slots, nav);
    // Every anchor-tagged rest/observe POI on open ground is reachable; only tree perches are off-grid by design.
    const unreachable = pois.filter((p) => !p.cell);
    expect(unreachable.every((p) => p.id.endsWith('.perch')), unreachable.map((p) => p.id).join(', ')).toBe(true);
    expect(layout.colliders.filter((col) => col.kind === 'object').length).toBeGreaterThan(12);
  });

  it('keeps water tiles reusable in all four rotations and joins Golden Spring -> Woodland Crossing -> Amber Pond over a dry arched bridge', () => {
    const c = loadAutumn();
    for (const id of ['spring_source', 'stream_straight', 'pond_inlet'] as const) {
      const def = c.tiles.types[id];
      expect(def, id).toBeDefined();
      for (let r = 0; r < 4; r++) expect(validateTileType(`${id}@rot${r}`, rotateCells(def.cells, r), c), `${id}@rot${r}`).toEqual([]);
    }
    const custom = loadAutumn();
    custom.scene.tiles = [
      { id: 'pond_west', type: 'pond_inlet', x: 0, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'crossing_mid', type: 'stream_straight', x: 1, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'spring_east', type: 'spring_source', x: 2, z: 0, rot: 1, level: 0, slots: {} },
    ];
    const rotated = resolveTiles(custom);
    expect(rotated.issues).toEqual([]);
    expect(checkConnections(custom, rotated.tiles, rotated.byCoord).every((e) => e.ok)).toBe(true);

    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    expect(checkConnections(c, tiles, byCoord).every((e) => e.ok)).toBe(true);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const a2 = tiles.find((t) => t.id === 'golden_spring')!;
    const b2 = tiles.find((t) => t.id === 'woodland_crossing')!;
    const c2 = tiles.find((t) => t.id === 'amber_pond')!;
    expect(layout.sample(a2.origin[0], a2.origin[2] + 0.4)?.water).toBe(true);
    expect(layout.sample(b2.origin[0], b2.origin[2] + 0.72)?.water).toBe(true);
    expect(layout.sample(c2.origin[0], c2.origin[2] + 0.05)?.water).toBe(true);
    const peak = layout.sample(b2.origin[0], b2.origin[2]);
    const approach = layout.sample(b2.origin[0] - 0.52, b2.origin[2]);
    expect(peak?.water).toBe(false);
    expect(peak?.walkable).toBe(true);
    expect(peak?.id).toBe('wood');
    expect(peak!.y).toBeGreaterThan(0.11);
    expect(approach?.walkable).toBe(true);
    expect(peak!.y).toBeGreaterThan(approach!.y + 0.04);
  });

  it('routes a real physical creature from Pumpkin Patch across the Woodland Crossing bridge to Leaf Meadow and the Hollow-log Retreat rest anchor', () => {
    const c = loadAutumn();
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { agent, world, nav, physical } = fixtures.actor(c);
    const b1 = tiles.find((t) => t.id === 'pumpkin_patch')!;
    const b2 = tiles.find((t) => t.id === 'woodland_crossing')!;
    const b3 = tiles.find((t) => t.id === 'leaf_meadow')!;
    const { pois } = computePois(c, tiles, slots, nav);
    const retreatRest = pois.find((p) => p.id === 'hollow_log_retreat.c.rest');
    expect(retreatRest?.cell, 'hollow_log_retreat.c.rest POI must be walkable').toBeDefined();
    const start = nav.nearestWalkable(b1.origin[0] + 0.58, b1.origin[2]);
    const goal = nav.nearestWalkable(b3.origin[0] - 0.55, b3.origin[2]);
    expect(start!.tileId).toBe('pumpkin_patch');
    expect(goal!.tileId).toBe('leaf_meadow');
    agent.teleport(start!);
    world.playerTarget = agent.pos.clone().set(goal!.x, goal!.y, goal!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let crossedBridgeCenter = false;
    let peakBridgeY = 0;
    for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const { x, y, z } = agent.pos;
      const surface = physical.layout.sample(x, z);
      expect(surface?.water, `creature stepped into water at (${x.toFixed(2)}, ${z.toFixed(2)})`).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      if (Math.abs(x - b2.origin[0]) < 0.25 && Math.abs(z - b2.origin[2]) < 0.45) {
        crossedBridgeCenter = true;
        peakBridgeY = Math.max(peakBridgeY, y);
      }
    }
    expect(crossedBridgeCenter, 'creature should traverse the rustic woodland bridge span over the stream').toBe(true);
    expect(peakBridgeY, 'creature feet should rise over the arched wooden deck').toBeGreaterThan(0.08);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.15);

    // Continue into Hollow-log Retreat and rest at the den anchor in front of the log opening.
    world.playerTarget = agent.pos.clone().set(retreatRest!.cell!.x, retreatRest!.cell!.y, retreatRest!.cell!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
    }
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.18);
  });

  it('blocks water entry at Amber Pond and keeps solid trees/rocks/logs/lanterns solid while passable autumn flora and garden edging stay non-blocking', () => {
    const c = loadAutumn();
    const { layout, nav, physical } = fixtures.scene(c);
    const c2 = resolveTiles(c).tiles.find((t) => t.id === 'amber_pond')!;
    const sx = c2.origin[0];
    const sz = c2.origin[2] + 0.85;
    const startSurf = layout.sample(sx, sz);
    expect(startSurf?.walkable).toBe(true);
    expect(startSurf?.water).toBe(false);
    const cap = physical.createCharacter(sx, startSurf!.y, sz);
    let hitWall = false;
    for (let i = 0; i < 140; i++) {
      cap.advance(0, -1.2 * PHYSICS_DT);
      physical.step();
      if (cap.wall) hitWall = true;
      expect(layout.sample(cap.feet.x, cap.feet.z)?.water).toBe(false);
    }
    expect(hitWall, 'water boundary wall must stop the capsule before Amber Pond water').toBe(true);
    expect(cap.feet.z).toBeGreaterThan(c2.origin[2] + 0.50);

    const solidIds = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    // hollow_log_retreat.e / .w were removed: the enlarged creature shelter fills that part of the tile, and
    // placing the old rocks/stump there penetrates its collider by 49-54 cm (ADR 0044).
    // The A3 golden tree moved from autumn_woodland.c to leaf_meadow.c at offset [0, -0.6], preserving the
    // centred single-tree grove while clearing the enlarged retreat and neighbouring canopies.
    for (const id of ['amber_maple_grove.c', 'amber_maple_grove.se', 'amber_maple_grove.nw', 'golden_spring.c', 'golden_spring.sw', 'pumpkin_patch.c', 'pumpkin_patch.nw', 'amber_pond.nw', 'hollow_log_retreat.c', 'leaf_meadow.c']) {
      expect(solidIds.has(id), `${id} should be a solid object collider`).toBe(true);
    }
    for (const id of ['amber_maple_grove.e', 'amber_maple_grove.w', 'amber_maple_grove.ne', 'amber_maple_grove.s', 'golden_spring.se', 'golden_spring.nw', 'pumpkin_patch.w', 'pumpkin_patch.sw', 'pumpkin_patch.n', 'woodland_crossing.nw', 'woodland_crossing.sw', 'acorn_garden.c', 'amber_pond.ne', 'amber_pond.sw', 'hollow_log_retreat.nw', 'hollow_log_retreat.s']) {
      expect(solidIds.has(id), `${id} should stay passable`).toBe(false);
    }
    expect(solidIds.has('woodland_crossing.c')).toBe(false); // the bridge is a walkable deck, not a blocking box
    expect(nav.walkableCount()).toBeGreaterThan(260);
  });

  it('drives the autumn identity through a scene atmosphere profile: season/hour, leaf field, floating leaves, animated water look and rain-wet literature values', () => {
    const c = loadAutumn();
    const atmo = c.scene.atmosphere!;
    expect(atmo.defaultSeason).toBe('autumn');
    expect(atmo.startHour).toBe(16.2);
    const baseLeaves = c.environment.vfx.leaves;
    const baseFloating = c.environment.vfx.floating;
    // The shared environment stays the global default; the habitat overlays a copy.
    expect(baseLeaves.cap).toBe(90);
    expect(baseLeaves.rateScale).toBe(1);
    expect(baseFloating.initial).toBe(5);
    expect(baseFloating.petalChance).toBe(0.35);
    expect(c.environment.vfx.water.shallow).toBe('water_shallow');
    const effLeaves = atmosphereLeaves(baseLeaves, atmo);
    const effFloating = atmosphereFloating(baseFloating, atmo);
    expect(effLeaves.cap).toBe(110);
    expect(effLeaves.rateScale).toBe(1.3);
    expect(effLeaves.fallSpeed).toBe(0.27);
    expect(effLeaves.tumble).toBe(1.2);
    expect(effLeaves.groundLife).toBe(9);
    expect(effLeaves.detachBurst).toBe(16);
    expect(effFloating.initial).toBe(11);
    expect(effFloating.petalChance).toBe(0);
    expect(effFloating.leafColors).toEqual(['leaf_autumn_a', 'leaf_autumn_b', 'leaf_autumn_c', 'leaf_autumn_c']);
    expect(effFloating.shoreRate).toBe(5.5);
    // No mutation of the shared defaults.
    expect(baseLeaves.cap).toBe(90);
    expect(baseFloating.initial).toBe(5);
    expect(atmosphereStartHour(9.5, atmo)).toBe(16.2);
    // Scenes without a profile keep the global defaults exactly.
    expect(atmosphereLeaves(baseLeaves, undefined)).toEqual(baseLeaves);
    expect(atmosphereFloating(baseFloating, undefined)).toEqual(baseFloating);
    expect(atmosphereStartHour(9.5, undefined)).toBe(9.5);
    // Water profile: autumn palette + efficient Fresnel reflection sheen, bounded and opt-in.
    expect(atmo.water).toMatchObject({ shallow: 'autumn_water_shallow', deep: 'autumn_water_deep', foam: 'autumn_water_foam', reflectionStrength: 0.3 });
    expect(atmo.water!.reflectionStrength!).toBeGreaterThan(0);
    expect(atmo.water!.reflectionStrength!).toBeLessThanOrEqual(1);
    for (const color of ['autumn_water_shallow', 'autumn_water_deep', 'autumn_water_foam', 'leaf_autumn_a', 'leaf_autumn_b', 'leaf_autumn_c', 'pumpkin_orange', 'rope_tan', 'acorn_nut']) {
      expect(c.palette.colors[color]?.hex, color).toMatch(/^#[0-9A-F]{6}$/i);
    }
    // Every new and reused autumn material resolves to a palette colour.
    for (const id of NEW_OBJECTS) {
      const obj = c.objects.objects[id]!;
      for (const mat of obj.model?.swayMaterials ?? []) expect(c.materials.materials[mat], `${id}: ${mat}`).toBeDefined();
      for (const part of obj.particles?.colors ?? []) expect(c.palette.colors[part], `${id}: particle ${part}`).toBeDefined();
    }
  });

  it('accumulates initial and deposited autumn leaves, drifts them with wind, wets them in rain and scatters local litter when a creature moves through it', () => {
    const c = loadAutumn();
    const { tiles } = resolveTiles(c);
    const surface = new SurfaceState(c, tiles);
    // Initial leaf accumulation: 50 authored leaf patches on H03 tiles only (other scenes ignore unknown tile ids).
    const h03 = new Set<string>(AUTUMN_TILE_IDS);
    const seeds = c.environment.surfaces.initial.filter((s) => h03.has(s.tile));
    expect(seeds).toHaveLength(50);
    expect(seeds.every((s) => s.kind === 'leaves' && s.amount > 0 && s.amount <= 1)).toBe(true);
    // H05 Frostveil later authored snow seeds in the same global initial-surface list. Keep H03's exclusive leaf ownership strict, but permit only the nine declared H05 tile ids carrying snow, so unknown or cross-habitat seeds still fail this guard.
    const h05SnowTiles = new Set(['frost_grove', 'crystal_cliff', 'frozen_willow', 'alpine_cottage', 'snow_plaza', 'snowy_slope', 'frost_lake', 'warm_hearth', 'igloo_retreat']);
    expect(c.environment.surfaces.initial.every((s) => s.tile.startsWith('amber_') || s.tile.startsWith('autumn_') || s.tile.startsWith('golden_') || s.tile.startsWith('leaf_') || s.tile.startsWith('pumpkin_') || s.tile.startsWith('woodland_') || s.tile.startsWith('acorn_') || s.tile.startsWith('hollow_') || (h05SnowTiles.has(s.tile) && s.kind === 'snow'))).toBe(true);
    const first = surface.summary();
    expect(first.leaves).toBeGreaterThan(0.05);
    // Amber Maple Grove centre carries an initial fallen-leaf patch (canonical cell 10, amount .40).
    const grove = tiles.find((t) => t.id === 'amber_maple_grove')!;
    const cell = surface.at(grove.origin[0], grove.origin[2])!;
    expect(cell.code).toBe('g');
    const before = surface.data[cell.index + CHANNEL.leaf];
    expect(before).toBeGreaterThan(0.3);
    // A creature foot/landing through the leaf cover displaces local litter (the same response the world's kickLitter uses).
    const response = surface.contact(cell, cell.x, cell.z, 0, 1, 0.08, 0, cell.y);
    expect(response.leaves).toBeGreaterThan(0.1);
    expect(response.petals).toBe(0);
    expect(surface.data[cell.index + CHANNEL.leaf]).toBeCloseTo(before - response.leaves, 5);
    expect(surface.summary().leaves).toBeLessThan(first.leaves);
    // Re-depositing a new leaf patch raises accumulation again.
    const afterKick = surface.data[cell.index + CHANNEL.leaf];
    surface.deposit(cell.x, cell.z, 'leaf', 0.2);
    expect(surface.data[cell.index + CHANNEL.leaf]).toBeCloseTo(afterKick + 0.2, 5);
    // Wind drifts settled leaves across walkable cells (no per-leaf rigid bodies involved).
    const bare = loadAutumn();
    bare.environment.surfaces.initial = [];
    const wind = new SurfaceState(bare, tiles);
    const meadow = tiles.find((t) => t.id === 'leaf_meadow')!;
    const src = wind.at(meadow.origin[0] + 0.25, meadow.origin[2] + 0.25)!;
    const dst = wind.at(src.x + wind.cellSize, src.z)!;
    wind.seed('leaves', src.x, src.z, 0.8);
    expect(wind.data[src.index + CHANNEL.leaf]).toBeGreaterThan(0.7);
    wind.advance(4, 0, 0, 1.2, 0, 12);
    expect(wind.data[src.index + CHANNEL.leaf]).toBeLessThan(0.8);
    expect(wind.data[dst.index + CHANNEL.leaf]).toBeGreaterThan(0.02);
    // Rain-wet ground: the same shared surface field stores wetness/puddles while leaves keep their channel.
    wind.advance(3, 0.85, 0, 0.2, 0, 8);
    const wet = wind.summary();
    expect(wet.wetness).toBeGreaterThan(0.01);
    expect(wet.leaves).toBeGreaterThan(0);
    expect(wet.snow).toBe(0);
  });

  it('reuses the owner-supplied autumn maple for every tree, records sources, and keeps representation swaps free of gameplay effects', () => {
    const c = loadAutumn();
    const ownerRaw = path.resolve('assets/models_mesh/trees/tree_maple_v1.glb');
    expect(fs.existsSync(ownerRaw)).toBe(true);
    expect(fs.existsSync(path.resolve('public/assets/environment/tree-lab/tree_v2.runtime.glb'))).toBe(true);
    for (const id of ['autumn_maple_tree', 'autumn_golden_tree'] as const) {
      const tree = c.objects.objects[id]!;
      expect(tree.status).toBe('provisional');
      expect(tree.category).toBe('tree');
      expect(tree.visual?.recipe).toBe('assets/environment/visuals/tree_v2/impostor.json');
      expect(tree.visual?.mesh).toBe('assets/environment/tree-lab/tree_v2.runtime.glb');
      expect(tree.visual?.representation).toBe('blend');
      expect(tree.particles?.kind).toBe('leaf');
      expect(tree.interact?.shake).toBe(true);
      expect(tree.visual?.mesh).not.toMatch(/\/autumn\//);
    }
    // The original hybrid registry entry keeps its source-faithful mesh default; no generated maple assets exist.
    expect(c.objects.objects.hybrid_tree_v2!.visual?.representation).toBe('mesh');
    expect(c.objects.objects.hybrid_tree_v2!.visual?.mesh).toBe('assets/environment/tree-lab/tree_v2.fidelity.glb');
    const treeObjects = Object.values(c.objects.objects).filter((o) => o.category === 'tree');
    expect(treeObjects.some((o) => o.model?.path?.includes('/autumn/'))).toBe(false);
    // tree_stump is a cut-stump prop, not a tree; no generated maple/sakura/tree GLB may exist here.
    expect(fs.readdirSync(path.resolve('public/assets/environment/autumn')).some((f) => /maple|sakura|^tree(?!_stump)/i.test(f) && /\.glb$/i.test(f))).toBe(false);

    const ts = c.scene.treeSelection ?? [];
    expect(ts.map((t) => t.object)).toEqual(['autumn_maple_tree', 'autumn_golden_tree']);
    for (const t of ts) {
      expect(t.source).toBe('assets/models_mesh/trees/tree_maple_v1.glb');
      expect(t.runtime).toBe('assets/environment/tree-lab/tree_v2.runtime.glb');
      expect(t.status).toBe('provisional');
      expect(t.representation).toContain('blend');
    }
    // All placed trees sit in the 3.1–4.0 m real-world tree standard (3.0 m hard minimum in validate).
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const sc = scaleIssues(c, { slots });
    expect(sc.issues.filter((i) => i.severity === 'error')).toEqual([]);
    // Two placed owner maples (A1 hero + one A3 grove tree): the enlarged retreat and three-tree canopy overlap
    // required removing the extra same-tile crowns (ADR 0044; provisional until owner review).
    const placedTrees = c.scene.tiles.flatMap((t) => Object.values(t.slots).filter((x) => x.object === 'autumn_maple_tree' || x.object === 'autumn_golden_tree').map((x) => ({ tile: t.id, slot: x })));
    expect(placedTrees).toHaveLength(2);
    for (const p of placedTrees) {
      const obj = c.objects.objects[p.slot.object]!;
      const placedHeight = obj.height * (p.slot.scale ?? 1);
      expect(placedHeight, `${p.tile} tree height`).toBeGreaterThanOrEqual(3.0);
      expect(placedHeight).toBeLessThanOrEqual(4.0);
    }

    // Owner-tree swap contract: representation/mesh choice never alters colliders or navigation.
    const baseLayout = buildPhysicalLayout(c, tiles, slots);
    const baseNav = new NavGrid(c, tiles, slots, baseLayout);
    const swapped = loadAutumn();
    const tree = swapped.objects.objects.autumn_golden_tree!;
    tree.visual = { mesh: 'assets/environment/tree-lab/tree_v2.fidelity.glb', representation: 'mesh', seasonal: false, lod: { zoomStart: 1, zoomEnd: 2, pitchStartDeg: 8, pitchEndDeg: 20 } };
    const swappedLayout = buildPhysicalLayout(swapped, tiles, slots);
    const swappedNav = new NavGrid(swapped, tiles, slots, swappedLayout);
    expect(swappedLayout.colliders.length).toBe(baseLayout.colliders.length);
    expect(swappedNav.walkableCount()).toBe(baseNav.walkableCount());
    expect(swappedNav.components().length).toBe(1);
  });

  it('loads all 14 new autumn GLBs cleanly, registers their materials, keeps each under the lightweight limit and carries the waterfall flow / wet-weather materials', async () => {
    const c = loadAutumn();
    await expect(loadPropModels(c)).resolves.toBeUndefined();
    for (const id of NEW_OBJECTS) expect(c.objects.objects[id], id).toBeDefined();
    expect(NEW_OBJECTS).toHaveLength(16);
    expect(NEW_AUTUMN_GLBS).toHaveLength(14);
    const dir = path.resolve('public/assets/environment/autumn');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
    expect(files).toEqual([...NEW_AUTUMN_GLBS].map((id) => `${id}.glb`).sort());
    let bytes = 0;
    for (const id of NEW_AUTUMN_GLBS) {
      const obj = c.objects.objects[id]!;
      expect(obj.model?.path, id).toBe(`assets/environment/autumn/${id}.glb`);
      const file = path.join('public', obj.model!.path);
      expect(fs.existsSync(file), file).toBe(true);
      const size = fs.statSync(file).size;
      expect(size, `${id} size`).toBeLessThan(2.6 * 1024 * 1024);
      bytes += size;
      const json = glbJson(file);
      expect(json.meshes?.length ?? 0).toBeGreaterThan(0);
      const mats = (json.materials ?? []).map((m) => m.name);
      expect(mats.length, id).toBeGreaterThan(0);
      for (const m of mats) expect(c.materials.materials[m!], `${id}: material ${m}`).toBeDefined();
    }
    expect(bytes).toBeLessThan(20 * 1024 * 1024);
    // Flow + wet-weather identity lives in the shared material library, not in per-habitat shader copies.
    const wf = c.materials.materials.autumn_waterfall_sheet!;
    expect(wf.extends).toBe('waterfall_sheet');
    expect(c.materials.materials.waterfall_sheet!.waterFlow).toEqual([0, -1.6]);
    expect(wf.color).toBe('autumn_water_shallow');
    expect(c.materials.materials.autumn_basin_water?.extends).toBe('basin_water');
    expect(c.materials.materials.autumn_basin_water?.color).toBe('autumn_water_shallow');
    expect(c.materials.materials.waterfall_sheet?.waterFlow).toEqual([0, -1.6]); // original H02 material untouched
    for (const id of ['pumpkin_orange', 'pumpkin_orange_dark', 'pumpkin_stem', 'rope_tan', 'acorn_nut', 'acorn_cap', 'hollow_bark_shadow']) {
      expect(c.materials.materials[id], id).toBeDefined();
    }
    for (const id of ['pumpkin_orange', 'pumpkin_orange_dark', 'rope_tan', 'hollow_bark_shadow', 'autumn_waterfall_sheet', 'autumn_basin_water']) {
      expect((c.materials.materials[id] as { snowCatch?: boolean }).snowCatch ?? c.materials.materials[id]!.extends, id).toBeTruthy();
    }
    // Waterfall GLB uses the autumn flow material; bridge uses rope + timber; hollow log uses the warm lantern.
    const wfMats = (glbJson(path.join(dir, 'woodland_waterfall.glb')).materials ?? []).map((m) => m.name);
    expect(wfMats).toContain('autumn_waterfall_sheet');
    expect(wfMats).toContain('autumn_basin_water');
    const bridgeMats = (glbJson(path.join(dir, 'woodland_bridge.glb')).materials ?? []).map((m) => m.name);
    expect(bridgeMats).toContain('rope_tan');
    expect(bridgeMats).toContain('bridge_wood');
    const logMats = (glbJson(path.join(dir, 'hollow_log_retreat.glb')).materials ?? []).map((m) => m.name);
    expect(logMats).toContain('lantern_globe');
    expect(logMats).toContain('nest_cushion');
    const pumpkinMats = (glbJson(path.join(dir, 'pumpkin_patch.glb')).materials ?? []).map((m) => m.name);
    expect(pumpkinMats).toContain('pumpkin_orange');
  });
});
