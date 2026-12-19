import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection } from '../src/core/content.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { NavGrid, computePois } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { composeWorldContent, owningHabitat } from '../src/core/worldLayout.ts';
import { validateLayout } from '../src/core/placement.ts';
import { Brain, type BrainHost } from '../src/core/brain.ts';
import { BUNDLED_MESSAGES } from '../src/i18n/catalogs.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { waterParams } from '../src/render/terrain.ts';
import { terrainMaterialKey } from '../src/render/terrainFinish.ts';
import { gardenIds } from './gardenFixtures.ts';
import { loadContent } from './helpers.ts';

const base = loadContent();
const gardens = gardenIds.map(id => {
  const parsed = parseSection('scene', JSON.parse(fs.readFileSync('content/' + HABITAT_SCENES[id].file, 'utf8')));
  if (!parsed.ok) throw Error(parsed.error);
  return { id, scene: parsed.value };
});

const origins = base.environment.world.slots;
function gardenGroup(start: number) {
  return origins.map(({ origin }, i) => {
    const { id, scene } = gardens[(start + i) % gardens.length];
    return { id, scene, sceneId: id, label: scene.label, origin };
  });
}
const composedGroups = Array.from({ length: Math.ceil(gardens.length / origins.length) }, (_, index) => {
  const start = index * origins.length;
  const habitats = gardenGroup(start);
  const { content, composition } = composeWorldContent(base, habitats, { atmosphereFrom: habitats[0].id, title: 'Living gardens validation' });
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const layout = buildPhysicalLayout(content, tiles, slots);
  const nav = new NavGrid(content, tiles, slots, layout);
  const { pois, issues: poiIssues } = computePois(content, tiles, slots, nav);
  return { id: 'G' + (index + 1), start, habitats, content, composition, tiles, slots, layout, nav, pois, poiIssues };
});

describe('Living gardens', () => {
  it('adds 117 distinct named placements with unique local light, terrain and water recipes', () => {
    expect(new Set(gardens.flatMap(g => g.scene.tiles.map(t => t.id))).size).toBe(117);
    for (const values of [
      gardens.map(g => JSON.stringify(g.scene.atmosphere?.light)),
      gardens.map(g => g.scene.atmosphere?.water?.deep),
      gardens.map(g => base.materials.terrainByHabitat?.[g.id].grass_cap),
    ]) expect(new Set(values).size).toBe(13);
    const shell = fs.readFileSync('electron/main.cjs', 'utf8');
    const registry = JSON.parse(fs.readFileSync('content/registry.json', 'utf8')) as { habitats: typeof HABITAT_SCENES };
    expect(shell).toContain("path.join(DIRS.working, 'registry.json')");
    expect(registry.habitats).toEqual(HABITAT_SCENES);
    for (const [id, entry] of Object.entries(registry.habitats))
      expect(JSON.parse(fs.readFileSync('content/' + entry.file, 'utf8')).meta.id, id).toBe(id);
  });

  it.each(gardens)('$id has a connected crossing, reachable local activity and bilingual catalog keys', ({ id, scene }) => {
    expect(scene.meta.id).toBe(id);
    expect(scene.meta.status).toBe('provisional');
    expect(scene.tiles).toHaveLength(9);
    expect(scene.nameKey).toBe('shell.habitat.' + id + '.name');
    for (const tile of scene.tiles) expect(tile.nameKey).toBe('place.' + tile.id + '.name');
    for (const locale of ['en-US', 'th-TH']) {
      for (const row of [scene, ...scene.tiles]) expect(BUNDLED_MESSAGES[locale][row.nameKey!]).toBeTruthy();
    }
    expect(BUNDLED_MESSAGES['en-US'][scene.nameKey!]).toBe(scene.label);
    const c = { ...base, scene };
    expect(validateLayout(c).counts.error).toBe(0);
    const { tiles } = resolveTiles(c);
    const { slots } = resolveSlots(c, tiles);
    const nav = new NavGrid(c, tiles, slots, buildPhysicalLayout(c, tiles, slots));
    expect(nav.components()).toHaveLength(1);
    const { pois } = computePois(c, tiles, slots, nav);
    const visit = c.behavior.living!.discoveries![id];
    expect(pois.some(p => p.cell && p.tags.includes('observe') && visit.tags.some(t => p.tags.includes(t)))).toBe(true);
    expect(pois.some(p => p.cell && p.tags.includes('pond'))).toBe(true);
    const tree = scene.treeSelection![0];
    expect(fs.existsSync(tree.source)).toBe(true);
    expect(slots.some(s => s.fill.object === tree.object && c.objects.objects[s.fill.object].visual?.mesh === tree.runtime)).toBe(true);
  });

  it('preserves local colors across 36-tile worlds and gives player looks priority', () => {
    const origins = base.environment.world.slots;
    for (let start = 0; start < gardens.length; start += origins.length) {
      const habitats = origins.map(({ origin }, i) => {
        const { id, scene } = gardens[(start + i) % gardens.length];
        return { id, scene, sceneId: id, label: scene.label, origin };
      });
      const { content, composition } = composeWorldContent(base, habitats);
      expect(composition.issues).toEqual([]);
      expect(content.scene.tiles).toHaveLength(36);
      const { tiles } = resolveTiles(content);
      const lib = new MaterialLibrary(content, createWorldUniforms());
      for (const tile of tiles) {
        const owner = owningHabitat(content, tile.id);
        const recipe = habitats.find(h => h.id === owner)!.scene.atmosphere!.water!;
        const water = waterParams(content, lib, tile.id);
        expect(water.deep.getHex()).toBe(lib.color(recipe.deep!).getHex());
        expect(water.radiance).toBe(recipe.radiance ?? 0);
        expect(terrainMaterialKey(content, tile, 'grass_cap')).toBe(base.materials.terrainByHabitat![owner].grass_cap);
        expect(terrainMaterialKey(content, tile, 'grass_cap', { grass_cap: 'soil' })).toBe('soil');
      }
    }
  });
});

// Integration coverage added during the 2026-12-18 recovery. These assertions describe known provisional
// layouts honestly: every 36-tile composition keeps one walkable component and all reachable POIs, while the
// spatial warnings below stay visible until a human decides whether the art should change (see
// reports/production/living-gardens/recovery and docs/production/living-gardens/).
// Re-measured after the 2026-12-18 habitat art correction (ADR 0072): every garden uses its required owner tree
// and its own layout. The wide savanna acacia (crown ~1.55x its height) and the banyan (~1.64x) are the natural owner
// silhouettes, so their DENSITY / SCALE_DOMINANCE / clearance notes are kept visible instead of shrinking the trees
// below the 3x-creature tree minimum (BL-0066). OPEN_SPACE notes mark the tree tiles that are deliberately full.
const KNOWN_SPATIAL_WARNINGS: Record<string, Record<string, number>> = {
  'forgotten-hollow': { OPEN_SPACE: 1, STRUCTURE_CLEARANCE: 1 },
  'oasis-ruins-sanctuary': { DENSITY: 1, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 1 },
  'countryside-waterfall-village': {},
  'fantasy-tea-garden': {}, 'frostland-kingdom': {}, 'pastel-french-garden': {},
  'golden-oasis': { DENSITY: 1, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 1 },
  'enchanted-twilight-forest': {},
  'mossy-sanctuary': { DENSITY: 1, OPEN_SPACE: 1, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 1 },
  'ember-valley': { OPEN_SPACE: 1 },
  'alien-lunar-garden': { OPEN_SPACE: 1 },
  'clockwork-botanical-garden': { OPEN_SPACE: 1 },
  'crystal-cavern': { OPEN_SPACE: 1 },
};
const KNOWN_GROUP_SPATIAL_WARNINGS: Record<string, Record<string, number>> = {
  G1: { DENSITY: 1, OPEN_SPACE: 1, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 2 },
  G2: { DENSITY: 1, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 1 },
  G3: { CANOPY_OVERLAP: 1, DENSITY: 1, OPEN_SPACE: 4, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 1 },
  G4: { DENSITY: 1, OPEN_SPACE: 2, SCALE_DOMINANCE: 1, STRUCTURE_CLEARANCE: 4 },
};
// Seam crossings with no direct walkable cell pair. The corrected layouts keep water and solid landmarks off the
// garden borders, so no seam in any staged group is walled off any more (the old template had five per group).
const KNOWN_ZERO_CROSSING_SEAMS: Record<string, string[]> = { G1: [], G2: [], G3: [], G4: [] };
// Decorative tree anchors (leaf fall, drips, snow caps, insect perches) under a full crown have no walkable cell
// nearby; they still play as ambient effects. The witch's cottage observe spot backs onto the hollow tree.
const KNOWN_POI_ISSUES: Record<string, string[]> = {
  G1: [
    'anchor oasis-ruins-sanctuary:jade_acacia_rise.c.insect-perch_0 has no walkable cell nearby',
    'anchor oasis-ruins-sanctuary:jade_acacia_rise.c.rain-drip_0 has no walkable cell nearby',
  ],
  G2: [],
  G3: [
    'anchor ember-valley:forge_cinder_tree.c.leaf-fall_0 has no walkable cell nearby',
    'anchor ember-valley:forge_cinder_tree.c.snow-cap_0 has no walkable cell nearby',
    'anchor ember-valley:forge_coal_bed.c.leaf-fall_0 has no walkable cell nearby',
    'anchor ember-valley:forge_coal_bed.c.snow-cap_0 has no walkable cell nearby',
  ],
  G4: [
    'anchor crystal-cavern:geode_amethyst_tree.c.leaf-fall_0 has no walkable cell nearby',
    'anchor crystal-cavern:geode_amethyst_tree.c.snow-cap_0 has no walkable cell nearby',
  ],
};
const countCodes = (issues: readonly { severity: string; code?: string }[]) => {
  const out: Record<string, number> = {};
  for (const issue of issues) if (issue.severity === 'warning') out[issue.code ?? 'UNKNOWN'] = (out[issue.code ?? 'UNKNOWN'] ?? 0) + 1;
  return out;
};

describe('Living gardens — 36-tile integration', () => {
  it('keeps every new garden free of errors and states its known spatial warnings', () => {
    for (const { id, scene } of gardens) {
      const report = validateLayout({ ...base, scene });
      expect(report.counts.error, id).toBe(0);
      expect(countCodes(report.issues), id).toEqual(KNOWN_SPATIAL_WARNINGS[id]);
    }
  });

  it.each(composedGroups)('$id composes four different gardens into 36 tiles with local water and shared atmosphere', (group) => {
    expect(group.composition.issues).toEqual([]);
    expect(group.composition.totalTiles).toBe(36);
    expect(group.content.scene.tiles).toHaveLength(36);
    expect(group.tiles).toHaveLength(36);
    const counts: Record<string, number> = {};
    for (const tile of group.tiles) { const owner = owningHabitat(group.content, tile.id); counts[owner] = (counts[owner] ?? 0) + 1; }
    expect(counts).toEqual(Object.fromEntries(group.habitats.map(h => [h.id, 9])));
    expect(group.content.scene.waterByHabitat).toEqual(Object.fromEntries(group.habitats.map(h => [h.id, h.scene.atmosphere!.water])));
    expect(group.content.scene.atmosphere).toEqual(group.habitats[0].scene.atmosphere);
  });

  it.each(composedGroups)('$id keeps one walkable navigation component and leaves only documented anchor warnings', (group) => {
    const components = group.nav.components();
    expect(components).toHaveLength(1);
    expect(components[0]).toHaveLength(group.nav.walkableCount());
    const reachable = new Set(components[0]);
    expect(group.pois.filter(p => p.cell && !reachable.has(p.cell)).map(p => p.id)).toEqual([]);
    expect(group.pois.some(p => p.cell && p.tags.includes('observe'))).toBe(true);
    expect([...group.poiIssues].sort()).toEqual([...KNOWN_POI_ISSUES[group.id]].sort());
  });

  it.each(composedGroups)('$id keeps adjacent tile elevations continuous across all 60 seams and explains blocked direct crossings', (group) => {
    const size = base.standards.tile.size;
    const byCoord = new Map(group.tiles.map(t => [t.placement.x + ',' + t.placement.z, t]));
    const crossing = new Map<string, number>();
    for (const cell of group.nav.cells.values()) {
      if (!cell.walkable) continue;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const neighbour = group.nav.cells.get((cell.gx + dx) + ',' + (cell.gz + dz));
        if (neighbour?.walkable && neighbour.tileId !== cell.tileId) {
          const key = cell.tileId + '>' + neighbour.tileId;
          crossing.set(key, (crossing.get(key) ?? 0) + 1);
        }
      }
    }
    const zero: string[] = [];
    let seams = 0, crossHabitatSeams = 0, physicalSamples = 0;
    for (const tile of group.tiles) {
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const next = byCoord.get((tile.placement.x + dx) + ',' + (tile.placement.z + dz));
        if (!next) continue;
        seams++;
        const key = tile.id + '>' + next.id;
        if (owningHabitat(group.content, tile.id) !== owningHabitat(group.content, next.id)) crossHabitatSeams++;
        expect(tile.level, key).toBe(next.level);
        expect(tile.origin[1], key).toBeCloseTo(next.origin[1], 9);
        if (dx === 1) {
          expect(tile.origin[0] + size, key).toBeCloseTo(next.origin[0], 9);
          expect(tile.origin[2], key).toBeCloseTo(next.origin[2], 9);
        } else {
          expect(tile.origin[2] + size, key).toBeCloseTo(next.origin[2], 9);
          expect(tile.origin[0], key).toBeCloseTo(next.origin[0], 9);
        }
        if (!(crossing.get(key) ?? 0)) zero.push(key);
        for (let s = 0.05; s < size; s += 0.1) {
          // Sample 8 cm either side of the shared edge, at the centre of the seam's tile span.
          const x = tile.origin[0] + (dx === 1 ? size / 2 - 0.08 : -size / 2 + s);
          const z = tile.origin[2] + (dx === 1 ? -size / 2 + s : size / 2 - 0.08);
          const a = group.layout.sample(x, z);
          const b = group.layout.sample(x + dx * 0.16, z + dz * 0.16);
          expect(!!a && !!b, key + ' @ ' + s.toFixed(2)).toBe(true);
          if (!a || !b || a.code === 'w' || b.code === 'w' || a.water || b.water) continue;
          physicalSamples++;
          expect(Math.abs(a.y - b.y), key + ' @ ' + s.toFixed(2)).toBeLessThan(1e-6);
        }
      }
    }
    expect(seams).toBe(60);
    expect(crossHabitatSeams).toBe(12);
    expect(physicalSamples).toBeGreaterThan(1000);
    expect(zero.sort()).toEqual([...KNOWN_ZERO_CROSSING_SEAMS[group.id]].sort());
    const crossZero = zero.filter(key => { const [a, b] = key.split('>'); return owningHabitat(group.content, a) !== owningHabitat(group.content, b); });
    expect(crossZero).toEqual([]);
  });

  it.each(composedGroups)('$id lets every habitat reach every other by real A* paths and surfaces only the known provisional warnings', (group) => {
    const reachable = new Set(group.nav.components()[0]);
    const anchors = new Map<string, typeof group.pois[number]>();
    for (const poi of group.pois) {
      if (poi.kind !== 'anchor' || !poi.cell || !reachable.has(poi.cell) || !poi.tags.includes('observe')) continue;
      const owner = owningHabitat(group.content, poi.tileId);
      if (!anchors.has(owner)) anchors.set(owner, poi);
    }
    expect([...anchors.keys()].sort()).toEqual(group.habitats.map(h => h.id).sort());
    const entries = [...anchors.entries()];
    for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
      const [from, a] = entries[i], [to, b] = entries[j];
      const path = group.nav.findPath(a.cell!, b.cell!);
      expect(path, from + ' -> ' + to).not.toBeNull();
      const visited = new Set(path!.map(cell => owningHabitat(group.content, cell.tileId)));
      expect(visited.has(from) && visited.has(to), from + ' -> ' + to).toBe(true);
    }
    const report = validateLayout(group.content);
    expect(report.counts.error, group.id).toBe(0);
    expect(countCodes(report.issues), group.id).toEqual(KNOWN_GROUP_SPATIAL_WARNINGS[group.id]);
  });
});

describe('Companion gestures', () => {
  it('preserves the greeting, then lets higher priority player touch interrupt a play invitation', () => {
    const brain = new Brain(base.behavior);
    const host = { stop() {} } as BrainHost;
    expect(brain.react('greet_friend', host)).toBe(true);
    const company = base.behavior.living!.company!;
    brain.continueWith(company.play.lead);
    expect(brain.current!.stack.at(-1)!.steps).toBe(base.behavior.reactions.greet_friend.steps);
    expect(brain.current!.stack[0].steps).toBe(company.play.lead);
    brain.needs.energy = 0.25;
    expect(brain.react('pet', host)).toBe(true);
    expect(brain.current!.stack[0].steps).toBe(company.quietTouch);
    expect(brain.current!.stack.some(frame => frame.steps === company.play.lead)).toBe(false);
    brain.needs.energy = 1;
    brain.bias = { rest_in_shade: 1.3 };
    expect(brain.prefersRest(company.tired)).toBe(true);
    brain.bias = { tail_chase: 1.3 };
    expect(brain.prefersRest(company.tired)).toBe(false);
  });
});
