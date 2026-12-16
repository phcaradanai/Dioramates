import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection, sceneFileFor } from '../src/core/content.ts';
import { computePois } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import type { Content } from '../src/core/schema.ts';
import { checkConnections, resolveSlots, resolveTiles, rotateCells, validateTileType } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { PHYSICS_DT } from '../src/world/characterPhysics.ts';
import { fresh, loadPropModels } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();
const H04_TILE_IDS = ['palm_cape', 'tidal_cove', 'sea_arch_shoal', 'shell_beach', 'coral_lagoon', 'coastal_pier', 'sunlit_sandbar', 'coral_garden', 'seashell_retreat'] as const;
const H04_GLBS = ['lagoon_coral_branch', 'lagoon_coral_fan', 'lagoon_coral_brain', 'lagoon_seagrass', 'lagoon_shell_scatter', 'lagoon_starfish', 'lagoon_driftwood', 'lagoon_coastal_rocks', 'lagoon_sea_arch', 'lagoon_pier', 'lagoon_seashell_retreat'] as const;

function loadCoral(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/coral-lagoon.json'), 'utf8'));
  const parsed = parseSection('scene', raw);
  if (!parsed.ok) throw new Error(parsed.error);
  c.scene = parsed.value;
  return c;
}
function glbJson(file: string): { materials?: { name?: string }[]; meshes?: { primitives?: { attributes?: Record<string, number> }[] }[] } {
  const buf = fs.readFileSync(file);
  expect(buf.toString('ascii', 0, 4)).toBe('glTF');
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.toString('utf8', 20, 20 + len));
}

describe('Habitat 04: Coral Lagoon', () => {
  it('registers a distinct provisional coastal habitat without changing prior scene records', () => {
    expect(HABITAT_SCENES['coral-lagoon']).toEqual({ label: 'Coral Lagoon', file: 'scenes/coral-lagoon.json' });
    expect(sceneFileFor('coral-lagoon')).toBe('scenes/coral-lagoon.json');
    expect(sceneFileFor('autumn-hollow')).toBe('scenes/autumn-hollow.json');
    const c = loadCoral();
    expect(c.scene.meta).toMatchObject({ id: 'coral-lagoon', title: 'Coral Lagoon', status: 'provisional' });
    expect(c.scene.meta.notes).toContain('Tropical Coastal Toy Diorama');
    expect(c.scene.treeSelection?.map((t) => t.object)).toEqual(['hybrid_tree_coconut', 'hybrid_tree_grape']);
    expect(c.scene.creatures).toEqual([{ id: 'curlet-1', species: 'curlet', variant: 'mint', name: 'Kai', spawnTile: 'sunlit_sandbar' }]);
  });

  it('authors exactly nine independently reusable sand-coastal tiles in row-major order', () => {
    const c = loadCoral();
    expect(c.scene.tiles).toHaveLength(9);
    expect(c.scene.tiles.map((t) => t.id)).toEqual([...H04_TILE_IDS]);
    expect(c.scene.tiles.map((t) => t.type)).toEqual([...H04_TILE_IDS]);
    expect(c.scene.tiles.map((t) => [t.x, t.z])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    for (const tile of c.scene.tiles) {
      const type = c.tiles.types[tile.type]!;
      expect(type, tile.id).toBeDefined();
      expect(type.cap).toBe('lagoon_sand_cap');
      expect(type.body).toBe('lagoon_sandstone');
      expect(new Set(type.cells.join(''))).toEqual(new Set(tile.type === 'coral_lagoon' || tile.type === 'coastal_pier' || tile.type === 'tidal_cove' || tile.type === 'sea_arch_shoal' || tile.type === 'coral_garden' ? ['a', 'w'] : ['a']));
      expect(c.tiles.surfaces.a).toMatchObject({ walkable: true, ground: true });
      expect(c.environment.surfaces.profiles.a?.kind).toBe('sand');
      // Each tile resolves alone with its own colliders/nav readable geometry: no central N-S river, grass or bridge.
      const solo = loadCoral();
      solo.scene.tiles = [{ ...tile, x: 1, z: 1 }];
      const resolved = resolveTiles(solo);
      expect(resolved.issues, tile.id).toEqual([]);
      const { slots, issues } = resolveSlots(solo, resolved.tiles);
      expect(issues, tile.id).toEqual([]);
      expect(slots.length, tile.id).toBeGreaterThanOrEqual(2);
      expect(buildPhysicalLayout(solo, resolved.tiles, slots).colliders.length, tile.id).toBeGreaterThan(0);
      for (let r = 0; r < 4; r++) expect(validateTileType(tile.type + '@rot' + r, rotateCells(type.cells, r), solo), tile.id + '@rot' + r).toEqual([]);
    }
  });

  it('validates with zero errors and warnings, a single connected nav component and reachable POIs', () => {
    const c = loadCoral();
    const report = validateContent(c);
    expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const navWarnings = report.issues.filter((i) => i.severity === 'warning' && i.area === 'nav');
    expect(navWarnings).toEqual([]);
    expect(report.stats.badConnections).toBe(0);
    expect(report.stats.navComponents).toBe(1);
    expect(report.stats.reachablePois).toBeGreaterThanOrEqual(18);
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { nav, layout } = fixtures.scene(c);
    expect(nav.components().length).toBe(1);
    expect(nav.walkableCount()).toBeGreaterThan(240);
    const { pois } = computePois(c, tiles, slots, nav);
    expect(pois.filter((p) => !p.cell).every((p) => p.id.endsWith('.perch'))).toBe(true);
    // Solid structures/rocks/logs/palms block; corals, shells, starfish and seagrass remain ambient and passable.
    const solid = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    for (const id of ['palm_cape.nw', 'palm_cape.s', 'shell_beach.sw', 'shell_beach.e', 'coral_lagoon.e', 'sea_arch_shoal.c', 'seashell_retreat.c']) expect(solid.has(id), id + ' should be solid').toBe(true);
    for (const id of ['palm_cape.c', 'palm_cape.e', 'tidal_cove.sw', 'coral_lagoon.c', 'coral_garden.nw', 'coastal_pier.c', 'sunlit_sandbar.ne', 'seashell_retreat.nw']) expect(solid.has(id), id + ' should stay passable').toBe(false);
  });

  it('joins Coral Lagoon -> Coastal Pier over real shallow water while the east bank and timber deck stay dry and walkable', () => {
    const c = loadCoral();
    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const reports = checkConnections(c, tiles, byCoord);
    expect(reports).toHaveLength(12);
    expect(reports.every((e) => e.ok)).toBe(true);
    expect(reports.every((e) => e.mismatches.length === 0)).toBe(true);
    const b2 = tiles.find((t) => t.id === 'coral_lagoon')!;
    const b3 = tiles.find((t) => t.id === 'coastal_pier')!;
    const layout = buildPhysicalLayout(c, tiles, slots);
    expect(layout.sample(b2.origin[0], b2.origin[2])?.water).toBe(true);
    // B3's basin is real water underneath, but the authored walkable pier overrides it with dry timber deck support.
    expect(layout.sample(b3.origin[0] - 0.82, b3.origin[2])?.water, 'exposed west neck remains open water').toBe(true);
    expect(layout.sample(b3.origin[0] + 0.72, b3.origin[2]), 'east bank is dry sand').toMatchObject({ water: false, walkable: true, code: 'a' });
    // Connected water crosses the seam: both basin necks meet at the shared edge between B2 and B3.
    const seamX = (b2.origin[0] + b3.origin[0]) / 2;
    expect(layout.sample(seamX - 0.12, b2.origin[2])?.water).toBe(true);
    expect(layout.sample(seamX + 0.12, b3.origin[2])?.water).toBe(true);
    // The pier is world-X aligned at the centre of B3, its centre sample resolves to the elevated dry timber deck.
    const pier = slots.find((s) => s.tileId === 'coastal_pier' && s.slotId === 'c')!;
    expect(pier.pos[0]).toBeCloseTo(b3.origin[0], 5);
    expect(pier.pos[2]).toBeCloseTo(b3.origin[2], 5);
    expect(Math.abs(Math.sin(pier.yaw))).toBeLessThan(1e-6);
    const onDeck = layout.sample(b3.origin[0], b3.origin[2]);
    expect(onDeck).toMatchObject({ walkable: true, water: false });
    expect(onDeck!.y).toBeGreaterThan(0.12);
    expect(layout.sample(b3.origin[0] + 0.86, b3.origin[2])).toMatchObject({ walkable: true, water: false });
    // Closed tide pools at A2/A3/C2 have curved water inside dry sand rims.
    for (const id of ['tidal_cove', 'sea_arch_shoal', 'coral_garden']) {
      const tile = tiles.find((t) => t.id === id)!;
      expect(layout.sample(tile.origin[0], tile.origin[2])?.water, id).toBe(true);
      expect(layout.sample(tile.origin[0] + 0.78, tile.origin[2] + 0.62)?.water, id + ' rim').toBe(false);
    }
  });

  it('routes the resident Curlet from the east sand onto the pier deck and stops at water boundaries', () => {
    const c = loadCoral();
    const { tiles } = resolveTiles(c);
    const b3 = tiles.find((t) => t.id === 'coastal_pier')!;
    const b2 = tiles.find((t) => t.id === 'coral_lagoon')!;
    const { agent, world, nav, physical } = fixtures.actor(c);
    const start = nav.nearestWalkable(b3.origin[0] + 0.86, b3.origin[2]);
    const goal = nav.nearestWalkable(b3.origin[0] - 0.38, b3.origin[2]);
    expect(start?.tileId).toBe('coastal_pier');
    expect(goal?.tileId).toBe('coastal_pier');
    agent.teleport(start!);
    world.playerTarget = agent.pos.clone().set(goal!.x, goal!.y, goal!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let peakDeckY = 0;
    let enteredDeck = false;
    for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water, 'Curlet must stay out of water while crossing the pier').toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      if (Math.abs(agent.pos.x - b3.origin[0]) < 0.42 && Math.abs(agent.pos.z - b3.origin[2]) < 0.3) { enteredDeck = true; peakDeckY = Math.max(peakDeckY, agent.pos.y); }
    }
    expect(enteredDeck, 'Curlet should walk onto the timber pier span').toBe(true);
    expect(peakDeckY, 'creature feet should rise onto the elevated walkable deck').toBeGreaterThan(0.12);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(0.2);
    expect(b2.origin[0]).toBeLessThan(b3.origin[0]);
    // Fresh capsule walking straight south from the dry north rim of Coral Lagoon is stopped by the waterline collider.
    const sx = b2.origin[0], sz = b2.origin[2] - 0.82;
    const rim = physical.layout.sample(sx, sz);
    expect(rim).toMatchObject({ walkable: true, water: false });
    const cap = physical.createCharacter(sx, rim!.y, sz);
    let hitWall = false;
    for (let i = 0; i < 150; i++) {
      cap.advance(0, 1.2 * PHYSICS_DT); physical.step();
      if (cap.wall) hitWall = true;
      expect(physical.layout.sample(cap.feet.x, cap.feet.z)?.water).toBe(false);
    }
    expect(hitWall).toBe(true);
    expect(cap.feet.z).toBeLessThan(b2.origin[2] - 0.46);
  });

  it('carries authored caustics, low-opacity turquoise shallows, marine silhouettes and sand profiles in scene content', () => {
    const c = loadCoral();
    const water = c.scene.atmosphere?.water;
    expect(water).toMatchObject({ shallow: 'lagoon_water_shallow', deep: 'lagoon_water_deep', foam: 'lagoon_water_foam', opacity: 0.68, causticStrength: 0.5, causticTint: 'lagoon_water_glint' });
    expect(c.scene.atmosphere?.marine).toEqual({ fish: 6, speed: 0.6, colors: ['coral_gold', 'coral_peach', 'coral_aqua', 'shell_pink'] });
    expect(c.scene.atmosphere?.floating?.petalChance).toBe(0);
    for (const key of ['lagoon_water_shallow', 'lagoon_water_deep', 'lagoon_water_foam', 'lagoon_water_glint', 'lagoon_sand', 'coral_pink', 'coral_lilac', 'shell_pink', 'seaweed_a']) expect(c.palette.colors[key], key).toBeDefined();
    for (const key of ['lagoon_sand_cap', 'lagoon_sandstone', 'lagoon_driftwood', 'coral_gold', 'coral_mint', 'shell_cream', 'pearl_white', 'seaweed_c']) expect(c.materials.materials[key], key).toBeDefined();
    expect(c.materials.materials.lagoon_sand_cap).toMatchObject({ color: 'lagoon_sand', groundBake: true });
    expect(c.objects.objects.hybrid_tree_coconut?.visual?.mesh).toBe('assets/environment/tree-lab/tree_coconut.runtime.glb');
    expect(c.objects.objects.hybrid_tree_grape?.visual?.mesh).toBe('assets/environment/tree-lab/tree_grape.runtime.glb');
  });

  it('loads all 11 authored coastal GLBs with UVs, normals, vertex colours, registered material slots and lightweight budgets', async () => {
    const c = loadCoral();
    await expect(loadPropModels(c)).resolves.toBeUndefined();
    for (const id of H04_GLBS) expect(c.objects.objects[id], id).toBeDefined();
    const dir = path.resolve('public/assets/environment/coral_lagoon');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort();
    expect(files).toEqual([...H04_GLBS].map((id) => id + '.glb').sort());
    let totalBytes = 0;
    for (const id of H04_GLBS) {
      const obj = c.objects.objects[id]!;
      expect(obj.status).toBe('provisional');
      expect(obj.parts).toEqual([]);
      expect(obj.model?.path, id).toBe('assets/environment/coral_lagoon/' + id + '.glb');
      const file = path.join('public', obj.model!.path);
      expect(fs.existsSync(file), file).toBe(true);
      const bytes = fs.statSync(file).size;
      totalBytes += bytes;
      expect(bytes, id + ' lightweight runtime GLB').toBeLessThan(800 * 1024);
      const json = glbJson(file);
      expect(json.meshes?.length ?? 0, id).toBeGreaterThan(0);
      const mats = new Set((json.materials ?? []).map((m) => m.name));
      expect(mats.size, id).toBeGreaterThan(0);
      for (const m of mats) expect(c.materials.materials[m!], id + ': material ' + m).toBeDefined();
      for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) {
        expect(p.attributes?.POSITION, id).toBeDefined();
        expect(p.attributes?.NORMAL, id).toBeDefined();
        expect(p.attributes?.TEXCOORD_0, id).toBeDefined();
        expect(p.attributes?.COLOR_0, id).toBeDefined();
      }
    }
    expect(totalBytes).toBeLessThan(4 * 1024 * 1024);
    expect(c.objects.objects.lagoon_seagrass?.model?.swayMaterials).toEqual(['seaweed_a', 'seaweed_b', 'seaweed_c']);
    expect(c.objects.objects.lagoon_pier?.walkableDeck).toMatchObject({ offset: [0, 0.16, 0], arch: 0, surface: 'wood' });
    expect(c.objects.objects.lagoon_seashell_retreat?.anchors?.rest?.tags).toContain('shelter');
  });
});
