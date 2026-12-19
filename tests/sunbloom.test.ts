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
const H06_TILE_IDS = ['sunbloom_grove', 'sandstone_canyon', 'sun_temple', 'golden_dunes', 'sun_plaza', 'hidden_oasis', 'succulent_garden', 'fossil_excavation', 'nomad_retreat'] as const;
const H06_GLBS = ['sun_sun_mosaic', 'sun_sun_pavers', 'sun_sandstone_column', 'sun_desert_bloom', 'sun_succulent_rosette', 'sun_cactus_round', 'sun_saguaro_small', 'sun_oasis_reeds', 'sun_sandstone_rocks', 'sun_archaeology_fragments', 'sun_dune_large', 'sun_sandstone_canyon', 'sun_fossil_skeleton', 'sun_sun_temple', 'sun_nomad_retreat'] as const;

function loadSun(): Content {
  const c = fresh();
  const raw = JSON.parse(fs.readFileSync(path.resolve('content/scenes/sunbloom-desert.json'), 'utf8'));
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

describe('Habitat 06: Sunbloom Desert', () => {
  it('registers distinct provisional fantasy desert habitat and reuses the suitable owner flowering saguaro unchanged', () => {
    expect(HABITAT_SCENES['sunbloom-desert']).toEqual({ label: 'Sunbloom Desert', file: 'scenes/sunbloom-desert.json' });
    expect(sceneFileFor('sunbloom-desert')).toBe('scenes/sunbloom-desert.json');
    const c = loadSun();
    expect(c.scene.meta).toMatchObject({ id: 'sunbloom-desert', title: 'Sunbloom Desert', status: 'provisional' });
    expect(c.scene.creatures).toEqual([{ id: 'curlet-1', species: 'curlet', variant: 'butter', name: 'Saffron', spawnTile: 'sun_plaza' }]);
    expect(c.scene.treeSelection?.map((t) => t.object)).toEqual(['sun_saguaro']);
    expect(c.objects.objects.sun_shade_tree).toBeUndefined();
    expect(c.objects.objects.sun_oasis_palm).toBeUndefined();
    expect(c.scene.tiles[0]?.slots?.w?.object).toBe('sun_saguaro');
    expect(c.scene.tiles[0]?.slots?.ne?.object).toBe('sun_saguaro');
    expect(c.objects.objects.sun_saguaro?.visual?.mesh).toBe('assets/environment/tree-lab/tree_cactus.runtime.glb');
    expect(c.objects.objects.sun_saguaro?.parts).toEqual([]);
    expect(fs.existsSync('assets/models_mesh/trees/tree_cactus_v1.glb')).toBe(true);
    expect(fs.existsSync(path.join('public', 'assets/environment/tree-lab/tree_cactus.runtime.glb'))).toBe(true);
    expect(c.scene.treeSelection?.[0]?.note).toContain('removed because their unchanged tree-scale crowns completely occluded');
  });

  it('authors exactly nine reusable desert tiles with asymmetric raised canyon ridge and separate dune crest', () => {
    const c = loadSun();
    expect(c.scene.tiles).toHaveLength(9);
    expect(c.scene.tiles.map((t) => t.id)).toEqual([...H06_TILE_IDS]);
    expect(c.scene.tiles.map((t) => t.type)).toEqual([...H06_TILE_IDS]);
    expect(c.scene.tiles.map((t) => [t.x, t.z])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]]);
    expect(c.scene.tiles.map((t) => t.level)).toEqual([0, 1, 1, 1, 0, 0, 0, 0, 0]);
    for (const tile of c.scene.tiles) {
      const type = c.tiles.types[tile.type]!;
      expect(type, tile.id).toBeDefined();
      expect(type.cap).toBe('sun_sand_cap');
      expect(type.body).toBe('sun_sandstone_body');
      expect(type.cells.join('')).toBe(tile.type === 'hidden_oasis' ? 'dddd' + 'dwwd' + 'dwwd' + 'dddd' : 'd'.repeat(16));
      expect(c.tiles.surfaces.d).toMatchObject({ id: 'desert_sand', walkable: true, ground: true });
      expect(c.environment.surfaces.profiles.d).toMatchObject({ kind: 'sand', retention: .07, softness: .72 });
      const solo = loadSun();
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

  it('validates without H06 errors/warnings, connects one nav component and keeps authored solids/passables distinct', () => {
    const c = loadSun();
    const report = validateContent(c);
    expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(report.issues.filter((i) => i.severity === 'warning' && /sunbloom|sun_|sunshade|adobe/.test(i.message))).toEqual([]);
    expect(report.stats.badConnections).toBe(0);
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const { nav, layout } = fixtures.scene(c);
    expect(nav.components().length).toBe(1);
    expect(nav.walkableCount()).toBeGreaterThan(250);
    const { pois } = computePois(c, tiles, slots, nav);
    expect(pois.length).toBeGreaterThanOrEqual(8);
    expect(pois.filter((p) => !p.cell).every((p) => p.id.endsWith('.perch'))).toBe(true);
    const solid = new Set(layout.colliders.filter((col) => col.kind === 'object').map((col) => col.id));
    // nomad_retreat.nw sandstone rocks were removed: the enlarged nomad shelter fills the tile and the rocks would
    // penetrate its collider by 37 cm (ADR 0044).
    for (const id of ['sunbloom_grove.w', 'sunbloom_grove.ne', 'sandstone_canyon.c', 'sandstone_canyon.sw', 'sun_temple.c', 'sun_plaza.nw', 'sun_plaza.ne', 'hidden_oasis.ne', 'succulent_garden.nw', 'fossil_excavation.c', 'fossil_excavation.nw', 'nomad_retreat.c']) expect(solid.has(id), id + ' should be solid').toBe(true);
    for (const id of ['sunbloom_grove.sw', 'sunbloom_grove.e', 'sunbloom_grove.s', 'sandstone_canyon.se', 'sun_temple.sw', 'sun_temple.se', 'golden_dunes.c', 'golden_dunes.nw', 'sun_plaza.c', 'sun_plaza.w', 'sun_plaza.s', 'sun_plaza.sw', 'hidden_oasis.sw', 'hidden_oasis.nw', 'hidden_oasis.s', 'succulent_garden.c', 'succulent_garden.sw', 'succulent_garden.ne', 'fossil_excavation.se', 'fossil_excavation.ne', 'nomad_retreat.sw', 'nomad_retreat.se', 'nomad_retreat.ne']) expect(solid.has(id), id + ' should remain passable').toBe(false);
  });

  it('allows real Curlet traversal onto the raised dune crest and along a temple approach while water stays blocked', () => {
    const c = loadSun();
    const { tiles, byCoord } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const reports = checkConnections(c, tiles, byCoord);
    expect(reports).toHaveLength(12);
    expect(reports.every((e) => e.ok && e.mismatches.length === 0)).toBe(true);
    expect(reports.some((e) => Math.abs(e.levelDiff) === 1)).toBe(true);
    expect(reports.every((e) => Math.abs(e.levelDiff) <= 1)).toBe(true);
    const layout = buildPhysicalLayout(c, tiles, slots);
    const raised = ['sandstone_canyon', 'sun_temple', 'golden_dunes'];
    for (const id of H06_TILE_IDS) {
      const tile = tiles.find((t) => t.id === id)!;
      expect(tile.origin[1], id).toBe(raised.includes(id) ? .25 : 0);
    }
    const plaza = tiles.find((t) => t.id === 'sun_plaza')!;
    const dunes = tiles.find((t) => t.id === 'golden_dunes')!;
    const oasis = tiles.find((t) => t.id === 'hidden_oasis')!;
    expect(layout.sample(plaza.origin[0], plaza.origin[2])?.y).toBeCloseTo(0, 5);
    expect(layout.sample(dunes.origin[0] + .22, dunes.origin[2] + .2)?.y).toBeCloseTo(.25, 5);
    expect(layout.sample(oasis.origin[0], oasis.origin[2])).toMatchObject({ water: true, walkable: false });
    expect(layout.sample(oasis.origin[0] - .69, oasis.origin[2] + .62)).toMatchObject({ water: false, walkable: true });
    const { agent, world, nav, physical } = fixtures.actor(c);
    // Real tick-driven walk from open Sun Plaza up onto the raised wind-sculpted dune terrace.
    const start = nav.nearestWalkable(plaza.origin[0] - .17, plaza.origin[2] + .12);
    const duneGoal = nav.nearestWalkable(dunes.origin[0] + .23, dunes.origin[2] + .22);
    expect(start?.tileId).toBe('sun_plaza');
    expect(duneGoal?.tileId).toBe('golden_dunes');
    agent.teleport(start!);
    world.playerTarget = agent.pos.clone().set(duneGoal!.x, duneGoal!.y, duneGoal!.z);
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let peak = 0;
    for (let i = 0; i < 900 && (agent.moving() || agent.jumpPhase !== 'grounded'); i++) {
      tickAgent(agent, world);
      const surface = physical.layout.sample(agent.pos.x, agent.pos.z);
      expect(surface?.water, 'Curlet must never walk on blocked oasis water').toBe(false);
      expect(agent.physical.intersectsStatic()).toBe(false);
      peak = Math.max(peak, agent.pos.y);
    }
    expect(peak).toBeGreaterThan(.23);
    expect(agent.pos.distanceTo(world.playerTarget)).toBeLessThan(.2);
    // Temple approach: there is a genuine nav route from Sun Plaza to the observer anchor on raised Sun Temple, outside its solid sanctuary.
    const temple = tiles.find((t) => t.id === 'sun_temple')!;
    const anchor = c.objects.objects.sun_sun_temple!.anchors!.observe!.pos!;
    const visitor = nav.nearestWalkable(temple.origin[0] + anchor[0], temple.origin[2] + anchor[2]);
    expect(visitor?.tileId).toBe('sun_temple');
    expect(layout.sample(visitor!.x, visitor!.z)).toMatchObject({ walkable: true, water: false });
    expect(visitor!.y).toBeCloseTo(.25, 5);
    const pathToTemple = nav.findPath(nav.nearestWalkable(dunes.origin[0] + .23, dunes.origin[2] + .22)!, visitor!);
    expect(pathToTemple).not.toBeNull();
    expect(pathToTemple!.length).toBeGreaterThan(3);
  });

  it('contains clear desert atmosphere with opt-in wind sand, turquoise oasis, slow cloth sway and no H06 snow seeds', () => {
    const c = loadSun();
    const a = c.scene.atmosphere!;
    expect(a.defaultSeason).toBe('summer');
    expect(a.startHour).toBeCloseTo(16.25, 5);
    expect(a.weatherStart).toEqual({ mode: 'clear', intensity: 0 });
    expect(a.windSand).toEqual({ density: 36, speed: 1, size: 1, color: 'sun_dust_gold', accent: 'sun_dust_peach' });
    expect(a.water).toMatchObject({ shallow: 'sun_oasis_shallow', deep: 'sun_oasis_deep', foam: 'sun_oasis_foam', reflectionColor: 'sun_oasis_glint', causticStrength: .42 });
    expect(a.water?.frozen).toBeUndefined();
    expect(a.marine).toMatchObject({ fish: 2, speed: .65 });
    expect(a.floating).toMatchObject({ initial: 3, cap: 24, ambientMax: 5 });
    expect(c.environment.surfaces.initial.filter((x) => H06_TILE_IDS.includes(x.tile as typeof H06_TILE_IDS[number]))).toHaveLength(0);
    expect(c.palette.colors.sun_sand_top?.hex).toMatch(/^#[0-9A-F]{6}$/i);
    // ADR 0067 adds 31 terrain colors and 12 habitat material remaps to the shared catalog; ADR 0075 four moonlight colors;
    // ADR 0078 four lava colors (core, hot glow, crust, basalt bed).
    expect(Object.keys(c.palette.colors)).toHaveLength(299 + 13 * 12 + 4 + 4);
    expect(Object.keys(c.materials.materials)).toHaveLength(176 + 195);
    for (const key of ['sun_sand_cap', 'sun_terracotta', 'sun_gold', 'sun_amber_glow', 'sun_coral_fabric', 'sun_ivory_fabric', 'sun_coral_fabric_rug', 'sun_bone_ivory', 'sun_cactus', 'sun_succulent_rose']) expect(c.materials.materials[key], 'material ' + key).toBeDefined();
    expect(c.materials.materials.sun_amber_glow).toMatchObject({ color: 'sun_flower_gold', emissive: 'sun_flower_gold' });
    for (const id of ['sun_nomad_retreat', 'sun_sun_temple', 'sun_oasis_reeds', 'sun_desert_bloom']) {
      const obj = c.objects.objects[id]!;
      expect(obj.sway, id + ' sway').toBeDefined();
      expect(obj.model?.swayMaterials?.length, id + ' swayMaterials').toBeGreaterThan(0);
      for (const m of obj.model!.swayMaterials!) expect(c.materials.materials[m], id + ': ' + m).toBeDefined();
    }
    expect(c.objects.objects.sun_nomad_retreat?.model?.swayMaterials).toEqual(['sun_ivory_fabric', 'sun_coral_fabric']);
    expect(c.objects.objects.sun_nomad_retreat?.sway).toEqual({ amount: .12, speed: .48 });
    expect(c.objects.objects.sun_nomad_retreat?.anchors?.rest?.tags).toEqual(expect.arrayContaining(['rest', 'shade', 'warm']));
  });

  it('loads all15 original desert GLBs with UV/normals/COLOR_0, registered material slots and measured budgets', async () => {
    const c = loadSun();
    await expect(loadPropModels(c)).resolves.toBeUndefined();
    const dir = path.resolve('public/assets/environment/sunbloom');
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.glb')).sort()).toEqual([...H06_GLBS].map((id) => id + '.glb').sort());
    let total = 0;
    const seen = new Set<string>();
    for (const id of H06_GLBS) {
      const obj = c.objects.objects[id]!;
      expect(obj.status).toBe('provisional');
      expect(obj.parts).toEqual([]);
      expect(obj.model?.path, id).toBe('assets/environment/sunbloom/' + id + '.glb');
      const file = path.join('public', obj.model!.path);
      expect(fs.existsSync(file), file).toBe(true);
      const bytes = fs.statSync(file).size;
      total += bytes;
      expect(bytes, id + ' size').toBeLessThan(1.5 * 1024 * 1024);
      const json = glbJson(file);
      expect(json.meshes?.length ?? 0, id).toBeGreaterThan(0);
      const mats = new Set((json.materials ?? []).map((m) => m.name));
      expect(mats.size, id).toBeGreaterThan(0);
      for (const m of mats) { expect(c.materials.materials[m!], id + ': ' + m).toBeDefined(); seen.add(m!); }
      for (const m of json.meshes ?? []) for (const p of m.primitives ?? []) {
        expect(p.attributes?.POSITION, id).toBeDefined();
        expect(p.attributes?.NORMAL, id).toBeDefined();
        expect(p.attributes?.TEXCOORD_0, id).toBeDefined();
        expect(p.attributes?.COLOR_0, id).toBeDefined();
      }
    }
    expect(total).toBeLessThan(7 * 1024 * 1024);
    expect(seen.size).toBeGreaterThanOrEqual(20);
    expect(c.objects.objects.sun_dune_large?.collider).toEqual({ shape: 'none' });
    expect(c.objects.objects.sun_fossil_skeleton?.footprint.blocks).toBe(true);
  });
});
