import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection, sceneFileFor } from '../src/core/content.ts';
import { computePois, NavGrid } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { scaleIssues } from '../src/core/scale.ts';
import type { Content } from '../src/core/schema.ts';
import { checkConnections, resolveSlots, resolveTiles, rotateCells, validateTileType } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh, loadPropModels } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();

const SAKURA_TILE_IDS = [
  'sakura_grove', 'bamboo_spring', 'sakura_pavilion',
  'lantern_garden', 'vermilion_crossing', 'peaceful_meadow',
  'zen_garden', 'koi_pond', 'cozy_retreat',
] as const;
const SAKURA_TILE_TYPES = ['meadow', 'spring_source', 'meadow', 'meadow', 'stream_straight', 'meadow', 'meadow', 'pond_inlet', 'meadow'] as const;
const NEW_OBJECTS = [
  'sakura_retreat_tree', 'bamboo_spring', 'bamboo_cluster', 'sakura_pavilion', 'stone_lantern',
  'vermilion_bridge', 'zen_sand_garden', 'koi_pond_life', 'cozy_tea_hut', 'sakura_blossom_cluster',
] as const;

function loadSakura(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/sakura-retreat.json'), 'utf8'));
  const parsed = parseSection('scene', raw);
  if (!parsed.ok) throw new Error(parsed.error);
  c.scene = parsed.value;
  return c;
}

describe('Habitat 02: Sakura Retreat', () => {
  it('is registered as a distinct provisional habitat scene without touching existing scenes', () => {
    expect(HABITAT_SCENES['sakura-retreat']).toEqual({ label: 'Sakura Retreat', file: 'scenes/sakura-retreat.json' });
    expect(sceneFileFor('sakura-retreat')).toBe('scenes/sakura-retreat.json');
    expect(sceneFileFor('moonbell-springs')).toBe('scenes/moonbell-springs.json');
    expect(sceneFileFor(null)).toBe('scenes/forest-glade.json');
    const c = loadSakura();
    expect(c.scene.meta).toMatchObject({ id: 'sakura-retreat', title: 'Sakura Retreat', status: 'provisional' });
    expect(c.scene.label).toBe('Sakura Retreat');
    expect(c.scene.meta.notes).toContain('Sakura-Retreat-concept.png');
  });

  it('defines exactly nine reusable modular tiles in 3x3 row-major order using existing terrain bases', () => {
    const c = loadSakura();
    expect(c.scene.tiles).toHaveLength(9);
    expect(c.scene.tiles.map((t) => t.id)).toEqual([...SAKURA_TILE_IDS]);
    expect(c.scene.tiles.map((t) => t.type)).toEqual([...SAKURA_TILE_TYPES]);
    expect(c.scene.tiles.map((t) => [t.x, t.z])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    for (const t of c.scene.tiles) {
      expect(c.tiles.types[t.type], t.id).toBeDefined();
      expect(t.rot).toBe(0);
      expect(t.level).toBe(0);
      expect(Object.keys(t.slots).length, t.id).toBeGreaterThan(0);
    }
    // Every one of the nine tiles resolves, has valid slots and builds a complete physical layout when reused alone.
    for (const tile of c.scene.tiles) {
      const solo = loadSakura();
      solo.scene.tiles = [{ ...tile, x: 1, z: 1 }];
      const resolved = resolveTiles(solo);
      expect(resolved.issues, tile.id).toEqual([]);
      expect(resolveSlots(solo, resolved.tiles).issues, tile.id).toEqual([]);
      const { slots } = resolveSlots(solo, resolved.tiles);
      const layout = buildPhysicalLayout(solo, resolved.tiles, slots);
      expect(layout.colliders.length, tile.id).toBeGreaterThan(0);
    }
  });

  it('validates with zero errors, zero scene warnings, 9 modular tiles and a single reachable navigation component', () => {
    const c = loadSakura();
    const report = validateContent(c);
    const errors = report.issues.filter((i) => i.severity === 'error');
    const sceneWarns = report.issues.filter((i) => i.severity === 'warning' && (i.area.startsWith('scene') || i.area === 'nav' || i.area.startsWith('palette') || i.area.startsWith('scale')));
    expect(errors).toEqual([]);
    expect(sceneWarns).toEqual([]);
    expect(c.scene.tiles).toHaveLength(9);
    expect(report.stats.badConnections).toBe(0);
    expect(report.stats.navComponents).toBe(1);
    expect(report.stats.reachablePois).toBeGreaterThanOrEqual(8);
  });

  it('keeps every water tile valid across all four rotations and independently rearrangeable', () => {
    const c = loadSakura();
    for (const id of ['spring_source', 'stream_straight', 'pond_inlet'] as const) {
      const def = c.tiles.types[id];
      expect(def, id).toBeDefined();
      for (let r = 0; r < 4; r++) expect(validateTileType(`${id}@rot${r}`, rotateCells(def.cells, r), c), `${id}@rot${r}`).toEqual([]);
    }
    // Independent reuse: rotate the three water tiles 90 degrees to make a valid east-to-west water chain.
    const custom = loadSakura();
    custom.scene.tiles = [
      { id: 'koi_west', type: 'pond_inlet', x: 0, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'crossing_mid', type: 'stream_straight', x: 1, z: 0, rot: 1, level: 0, slots: {} },
      { id: 'spring_east', type: 'spring_source', x: 2, z: 0, rot: 1, level: 0, slots: {} },
    ];
    const resolved = resolveTiles(custom);
    expect(resolved.issues).toEqual([]);
    expect(checkConnections(custom, resolved.tiles, resolved.byCoord).every((e) => e.ok)).toBe(true);
  });

  it('keeps continuous water flow Bamboo Spring -> Vermilion Crossing -> Koi Pond and a dry arched walkable bridge deck', () => {
    const c = loadSakura();
    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const conns = checkConnections(c, tiles, byCoord);
    expect(conns.every((e) => e.ok)).toBe(true);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const a2 = tiles.find((t) => t.id === 'bamboo_spring')!;
    const b2 = tiles.find((t) => t.id === 'vermilion_crossing')!;
    const c2 = tiles.find((t) => t.id === 'koi_pond')!;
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

  it('routes a real physical creature from Lantern Garden across the Vermilion Crossing bridge to Peaceful Meadow and the Cozy Retreat rest anchor', () => {
    const c = loadSakura();
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { agent, world, nav, physical } = fixtures.actor(c);
    const b1 = tiles.find((t) => t.id === 'lantern_garden')!;
    const b2 = tiles.find((t) => t.id === 'vermilion_crossing')!;
    const b3 = tiles.find((t) => t.id === 'peaceful_meadow')!;
    const { pois } = computePois(c, tiles, slots, nav);
    const cozyRest = pois.find((p) => p.id === 'cozy_retreat.c.rest');
    expect(cozyRest?.cell, 'cozy_retreat.c.rest POI must be walkable').toBeDefined();
    const start = nav.nearestWalkable(b1.origin[0] + 0.58, b1.origin[2])!;
    const goal = nav.nearestWalkable(b3.origin[0] - 0.55, b3.origin[2])!;
    expect(start.tileId).toBe('lantern_garden');
    expect(goal.tileId).toBe('peaceful_meadow');
    agent.teleport(start);
    world.playerTarget = agent.pos.clone().set(goal.x, goal.y, goal.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let crossedBridgeCenter = false;
    let peakBridgeY = 0;
    for (let i = 0; i < 800 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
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
    expect(crossedBridgeCenter, 'creature should traverse the vermilion bridge span over the stream').toBe(true);
    expect(peakBridgeY, 'creature feet should rise over the arched bridge deck').toBeGreaterThan(0.08);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.15);

    // Continue into Cozy Retreat and rest at the tea-hut anchor.
    world.playerTarget = agent.pos.clone().set(cozyRest!.cell!.x, cozyRest!.cell!.y, cozyRest!.cell!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    for (let i = 0; i < 800 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water).toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
    }
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.18);
  });

  it('rejects water entry at the Koi Pond and keeps solid user-facing props solid while passable flora and floating koi stay non-blocking', () => {
    const c = loadSakura();
    const { layout, nav, physical } = fixtures.scene(c);
    const c2 = resolveTiles(c).tiles.find((t) => t.id === 'koi_pond')!;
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
    expect(hitWall, 'water boundary wall must stop the capsule before koi-pond water').toBe(true);
    expect(cap.feet.z).toBeGreaterThan(c2.origin[2] + 0.50);

    const solidIds = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    for (const id of ['sakura_grove.c', 'bamboo_spring.c', 'sakura_pavilion.c', 'lantern_garden.c', 'cozy_retreat.c']) expect(solidIds.has(id), id).toBe(true);
    expect(solidIds.has('vermilion_crossing.w.nw')).toBe(false); // small bank trees use authored small colliders, not the NW slot id
    for (const id of ['sakura_grove.se', 'sakura_grove.s', 'lantern_garden.s', 'peaceful_meadow.s', 'koi_pond.c', 'koi_pond.e']) expect(solidIds.has(id), id).toBe(false);
    expect(nav.walkableCount()).toBeGreaterThan(260);
  });

  it('loads every new Sakura GLB cleanly, registers all materials, and preserves owner-tree identity across representations', async () => {
    const c = loadSakura();
    await expect(loadPropModels(c)).resolves.toBeUndefined();
    for (const id of NEW_OBJECTS) expect(c.objects.objects[id], id).toBeDefined();
    for (const id of ['sakura_pavilion', 'bamboo_spring', 'bamboo_cluster', 'stone_lantern', 'vermilion_bridge', 'zen_sand_garden', 'koi_pond_life', 'cozy_tea_hut', 'sakura_blossom_cluster']) {
      const obj = c.objects.objects[id]!;
      const modelPath = obj.model!.path;
      expect(modelPath).toMatch(/^assets\/environment\/sakura\/[a-z_]+\.glb$/);
      expect(fs.existsSync(path.join('public', modelPath)), modelPath).toBe(true);
      expect(fs.statSync(path.join('public', modelPath)).size).toBeLessThan(10 * 1024 * 1024);
      for (const mat of (obj.model!.swayMaterials ?? [])) expect(c.materials.materials[mat], `${id}: ${mat}`).toBeDefined();
    }
    const ownerTree = c.objects.objects.sakura_retreat_tree!;
    expect(ownerTree.status).toBe('provisional');
    expect(ownerTree.visual?.recipe).toBe('assets/environment/visuals/tree_v3/impostor.json');
    expect(ownerTree.visual?.mesh).toBe('assets/environment/tree-lab/tree_v3.runtime.glb');
    expect(ownerTree.visual?.representation).toBe('blend');
    // The four original hybrid trees keep their source-faithful mesh defaults untouched.
    for (const id of ['hybrid_tree_v1', 'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4']) expect(c.objects.objects[id]!.visual?.representation).toBe('mesh');

    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const sc = scaleIssues(c, { slots });
    expect(sc.issues.filter((i) => i.severity === 'error')).toEqual([]);

    // Owner-tree swap contract: representation and mesh choice never alter colliders or navigation.
    const baseLayout = buildPhysicalLayout(c, tiles, slots);
    const baseNav = new NavGrid(c, tiles, slots, baseLayout);
    const swapped = loadSakura();
    const tree = swapped.objects.objects.sakura_retreat_tree!;
    tree.visual = { mesh: 'assets/environment/tree-lab/tree_v3.fidelity.glb', representation: 'mesh', seasonal: false, lod: { zoomStart: 1, zoomEnd: 2, pitchStartDeg: 8, pitchEndDeg: 20 } };
    const swappedLayout = buildPhysicalLayout(swapped, tiles, slots);
    const swappedNav = new NavGrid(swapped, tiles, slots, swappedLayout);
    expect(swappedLayout.colliders.length).toBe(baseLayout.colliders.length);
    expect(swappedNav.walkableCount()).toBe(baseNav.walkableCount());
    expect(swappedNav.components().length).toBe(1);
  });
});
