import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection, sceneFileFor } from '../src/core/content.ts';
import { computePois } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import type { Content } from '../src/core/schema.ts';
import { checkConnections, resolveSlots, resolveTiles, rotateCells, validateTileType } from '../src/core/tiles.ts';
import { validateContent } from '../src/core/validate.ts';
import { fresh, loadPropModels } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const fixtures = physicsTestSuite();
const H05_TILE_IDS = ['frost_grove', 'crystal_cliff', 'frozen_willow', 'alpine_cottage', 'snow_plaza', 'snowy_slope', 'frost_lake', 'warm_hearth', 'igloo_retreat'] as const;
const H05_GLBS = ['frost_snow_mound', 'frost_snow_pavers', 'frost_snowcap_rocks', 'frost_berry_tuft', 'frost_crystal_cluster', 'frost_wooden_sled', 'frost_bench', 'frost_hearth_base', 'frost_lantern_post', 'frost_plaza_gateway', 'frost_crystal_cliff', 'frost_alpine_cottage', 'frost_igloo_retreat'] as const;

function loadFrost(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/frostveil-village.json'), 'utf8'));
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

describe('Habitat 05: Frostveil Village', () => {
  it('registers distinct provisional alpine habitat and reuses owner pine/frozen willow derivatives unchanged', () => {
    expect(HABITAT_SCENES['frostveil-village']).toEqual({ label: 'Frostveil Village', file: 'scenes/frostveil-village.json' });
    expect(sceneFileFor('frostveil-village')).toBe('scenes/frostveil-village.json');
    const c = loadFrost();
    expect(c.scene.meta).toMatchObject({ id: 'frostveil-village', title: 'Frostveil Village', status: 'provisional' });
    expect(c.scene.creatures).toEqual([{ id: 'curlet-1', species: 'curlet', variant: 'peach', name: 'Mallow', spawnTile: 'snow_plaza' }]);
    expect(c.scene.treeSelection?.map((t) => t.object)).toEqual(['frost_alpine_pine', 'hybrid_tree_frozen']);
    const pine = c.objects.objects.frost_alpine_pine!;
    expect(pine.visual?.mesh).toBe('assets/environment/tree-lab/tree_v4.runtime.glb');
    expect(pine.visual?.representation).toBe('mesh');
    expect(pine.parts).toEqual([]);
    expect(pine.particles).toBeUndefined();
    expect(c.objects.objects.hybrid_tree_frozen?.visual?.mesh).toBe('assets/environment/tree-lab/tree_frozen.runtime.glb');
    for (const f of ['assets/models_mesh/trees/tree_frozen_v1.glb', 'assets/models_mesh/trees/tree_pine _v1.glb']) expect(fs.existsSync(f), f).toBe(true);
    for (const f of ['assets/environment/tree-lab/tree_v4.runtime.glb', 'assets/environment/tree-lab/tree_frozen.runtime.glb']) expect(fs.existsSync(path.join('public', f)), f).toBe(true);
  });

  it('authors exactly nine reusable snow tiles and a raised three-tile alpine ridge on existing tile levels', () => {
    const c = loadFrost();
    expect(c.scene.tiles).toHaveLength(9);
    expect(c.scene.tiles.map((t) => t.id)).toEqual([...H05_TILE_IDS]);
    expect(c.scene.tiles.map((t) => t.type)).toEqual([...H05_TILE_IDS]);
    expect(c.scene.tiles.map((t) => [t.x, t.z])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    expect(c.scene.tiles.map((t) => t.level)).toEqual([0, 1, 1, 0, 0, 1, 0, 0, 0]);
    for (const tile of c.scene.tiles) {
      const type = c.tiles.types[tile.type]!;
      expect(type, tile.id).toBeDefined();
      expect(type.cap).toBe('frost_snow_cap');
      expect(type.body).toBe('frost_slate');
      expect(tile.type === 'frost_lake' ? type.cells.join('') : type.cells.join('')).toBe(tile.type === 'frost_lake' ? 'nnnnnwwnnwwnnnnn' : 'n'.repeat(16));
      expect(c.tiles.surfaces.n).toMatchObject({ id: 'snow', walkable: true, ground: true });
      expect(c.environment.surfaces.profiles.n).toBeDefined();
      const solo = loadFrost();
      solo.scene.tiles = [{ ...tile, x: 1, z: 1 }];
      const resolved = resolveTiles(solo);
      expect(resolved.issues, tile.id).toEqual([]);
      const { slots, issues } = resolveSlots(solo, resolved.tiles);
      expect(issues, tile.id).toEqual([]);
      expect(slots.length, tile.id).toBeGreaterThanOrEqual(3);
      expect(buildPhysicalLayout(solo, resolved.tiles, slots).colliders.length, tile.id).toBeGreaterThan(0);
      for (let r = 0; r < 4; r++) expect(validateTileType(tile.type + '@rot' + r, rotateCells(type.cells, r), solo), tile.id + '@rot' + r).toEqual([]);
    }
  });

  it('validates with zero errors and zero spatial warnings, one connected nav component and real solid/passable classification', () => {
    const c = loadFrost();
    const report = validateContent(c);
    expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    const h05warn = report.issues.filter((i) => i.severity === 'warning' && i.message.includes('frozen_willow.e'));
    expect(h05warn).toEqual([]);
    // Global content advisories (skills, families, behavior) are not habitat spatial warnings.
    expect(report.issues.filter((i) => i.severity === 'warning' && i.area.startsWith('spatial.'))).toEqual([]);
    expect(report.stats.badConnections).toBe(0);
    expect(report.stats.navComponents).toBe(1);
    expect(report.stats.reachablePois).toBeGreaterThanOrEqual(18);
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { nav, layout } = fixtures.scene(c);
    expect(nav.components().length).toBe(1);
    expect(nav.walkableCount()).toBeGreaterThan(250);
    const { pois } = computePois(c, tiles, slots, nav);
    expect(pois.filter((p) => !p.cell).every((p) => p.id.endsWith('.perch'))).toBe(true);
    const solid = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    for (const id of ['frost_grove.nw', 'frost_grove.sw', 'crystal_cliff.c', 'frozen_willow.e', 'frozen_willow.se', 'alpine_cottage.c', 'snow_plaza.nw', 'snow_plaza.e', 'frost_lake.nw', 'warm_hearth.c', 'warm_hearth.w', 'warm_hearth.s', 'warm_hearth.ne', 'igloo_retreat.c']) expect(solid.has(id), id + ' should be solid').toBe(true);
    for (const id of ['frost_grove.ne', 'frost_grove.e', 'crystal_cliff.sw', 'crystal_cliff.se', 'frozen_willow.ne', 'frozen_willow.s', 'alpine_cottage.sw', 'alpine_cottage.se', 'alpine_cottage.s', 'snow_plaza.c', 'snow_plaza.ne', 'snow_plaza.sw', 'snowy_slope.c', 'snowy_slope.sw', 'snowy_slope.se', 'snowy_slope.ne', 'snowy_slope.nw', 'frost_lake.ne', 'frost_lake.sw', 'frost_lake.se', 'warm_hearth.nw', 'igloo_retreat.se', 'igloo_retreat.s', 'igloo_retreat.sw']) expect(solid.has(id), id + ' should stay passable').toBe(false);
  });

  it('joins raised snow terraces with single-level transitions, routes the resident up to Snowy Slope and blocks frozen-lake water', () => {
    const c = loadFrost();
    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const reports = checkConnections(c, tiles, byCoord);
    expect(reports).toHaveLength(12);
    expect(reports.every((e) => e.ok && e.mismatches.length === 0)).toBe(true);
    expect(reports.some((e) => Math.abs(e.levelDiff) === 1)).toBe(true);
    expect(reports.every((e) => Math.abs(e.levelDiff) <= 1)).toBe(true);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const raised = ['crystal_cliff', 'frozen_willow', 'snowy_slope'];
    for (const id of H05_TILE_IDS) {
      const tile = tiles.find((t) => t.id === id)!;
      expect(tile.origin[1], id).toBe(raised.includes(id) ? 0.25 : 0);
    }
    const plaza = tiles.find((t) => t.id === 'snow_plaza')!;
    const slope = tiles.find((t) => t.id === 'snowy_slope')!;
    expect(layout.sample(plaza.origin[0], plaza.origin[2])?.y).toBeCloseTo(0, 5);
    expect(layout.sample(slope.origin[0] + .42, slope.origin[2] + .22)?.y).toBeCloseTo(.25, 5);
    const lake = tiles.find((t) => t.id === 'frost_lake')!;
    expect(layout.sample(lake.origin[0], lake.origin[2])).toMatchObject({ water: true, walkable: false, y: -.16 });
    expect(layout.sample(lake.origin[0] - .72, lake.origin[2] - .58)).toMatchObject({ water: false, walkable: true });
    const { agent, world, nav, physical } = fixtures.actor(c);
    const start = nav.nearestWalkable(plaza.origin[0] - .1, plaza.origin[2] + .1);
    const goal = nav.nearestWalkable(slope.origin[0] + .42, slope.origin[2] + .22);
    expect(start?.tileId).toBe('snow_plaza');
    expect(goal?.tileId).toBe('snowy_slope');
    agent.teleport(start!);
    world.playerTarget = agent.pos.clone().set(goal!.x, goal!.y, goal!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let peak = 0;
    for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water, 'Curlet must never enter the frozen lake as liquid traversal').toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      peak = Math.max(peak, agent.pos.y);
    }
    expect(peak).toBeGreaterThan(.23);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(.2);
  });

  it('contains authored winter atmosphere, snow seeds, frozen water and runtime hearth definitions', () => {
    const c = loadFrost();
    const a = c.scene.atmosphere!;
    expect(a.defaultSeason).toBe('winter');
    expect(a.weatherStart).toEqual({ mode: 'snow', intensity: .5 });
    expect(a.water).toMatchObject({ shallow: 'frost_lake_pale', deep: 'frost_lake_deep', foam: 'frost_lake_glint', frozen: true, causticStrength: 0 });
    expect(a.floating).toMatchObject({ initial: 0, ambientMax: 0, shoreRate: 0, petalChance: 0 });
    const seeds = c.environment.surfaces.initial.filter((x) => x.kind === 'snow' && x.tile === 'snow_plaza');
    expect(seeds).toHaveLength(16);
    expect(seeds.every((x) => x.amount === .68)).toBe(true);
    expect(c.environment.surfaces.initial.filter((x) => x.kind === 'snow' && H05_TILE_IDS.includes(x.tile as typeof H05_TILE_IDS[number]))).toHaveLength(140);
    expect(c.environment.surfaces.initial.filter((x) => x.kind === 'snow' && x.tile === 'frost_lake')).toHaveLength(12);
    expect(c.objects.objects.frost_hearth_base?.hearth).toMatchObject({ intensity: 1.05, radius: 1.45, height: .11, flames: 3, embers: 10, smoke: 4 });
    for (const key of ['frost_snow_top', 'frost_lake_pale', 'frost_crystal_aqua', 'frost_window_glow', 'frost_ember_orange', 'frost_ember_gold']) expect(c.palette.colors[key], 'palette ' + key).toBeDefined();
    for (const key of ['frost_snow_cap', 'frost_roof_timber', 'frost_window_warm', 'frost_ember_orange', 'frost_crystal_blue', 'frost_igloo_block']) expect(c.materials.materials[key], 'material ' + key).toBeDefined();
    expect(c.materials.materials.frost_window_warm).toMatchObject({ color: 'frost_window_glow', emissive: 'frost_window_glow' });
  });

  it('loads all13 original winter GLBs with UV/normal/COLOR_0, registered material slots and lightweight budgets', async () => {
    const c = loadFrost();
    await expect(loadPropModels(c)).resolves.toBeUndefined();
    for (const id of H05_GLBS) expect(c.objects.objects[id], id).toBeDefined();
    const dir = path.resolve('public/assets/environment/frostveil');
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()).toEqual([...H05_GLBS].map((id) => id + '.glb').sort());
    let total = 0;
    for (const id of H05_GLBS) {
      const obj = c.objects.objects[id]!;
      expect(obj.status).toBe('provisional');
      expect(obj.parts).toEqual([]);
      expect(obj.model?.path, id).toBe('assets/environment/frostveil/' + id + '.glb');
      const file = path.join('public', obj.model!.path);
      expect(fs.existsSync(file), file).toBe(true);
      const bytes = fs.statSync(file).size;
      total += bytes;
      expect(bytes, id + ' size').toBeLessThan(1.6 * 1024 * 1024);
      const json = glbJson(file);
      expect(json.meshes?.length ?? 0, id).toBeGreaterThan(0);
      const mats = new Set((json.materials ?? []).map((m) => m.name));
      expect(mats.size, id).toBeGreaterThan(0);
      for (const m of mats) expect(c.materials.materials[m!], id + ': ' + m).toBeDefined();
      for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) {
        expect(p.attributes?.POSITION, id).toBeDefined();
        expect(p.attributes?.NORMAL, id).toBeDefined();
        expect(p.attributes?.TEXCOORD_0, id).toBeDefined();
        expect(p.attributes?.COLOR_0, id).toBeDefined();
      }
    }
    expect(total).toBeLessThan(4 * 1024 * 1024);
    expect(c.objects.objects.frost_berry_tuft?.model?.swayMaterials).toEqual(['frost_pine_deep', 'frost_pine_mid', 'frost_holly']);
    expect(c.objects.objects.frost_igloo_retreat?.anchors?.rest?.tags).toContain('warm');
  });
});
