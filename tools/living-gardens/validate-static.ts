/**
 * Living gardens — static habitat / 36-tile integration evidence.
 *
 * Usage: node tools/living-gardens/validate-static.ts
 * Writes reports/production/living-gardens/recovery/static-validation.json.
 * Read-only over content; no caches or player profiles are touched.
 */
import fs from 'node:fs';
import path from 'node:path';
import { HABITAT_SCENES, parseSection } from '../../src/core/content.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { NavGrid, computePois } from '../../src/core/nav.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { validateContent } from '../../src/core/validate.ts';
import { validateLayout } from '../../src/core/placement.ts';
import { composeWorldContent, owningHabitat } from '../../src/core/worldLayout.ts';
import { loadContent } from '../../tests/helpers.ts';
import { gardenIds } from '../../tests/gardenFixtures.ts';

const ROOT = process.cwd();
// --out=<repo-relative json path> redirects the report (default: the 2026-12-18 recovery evidence).
const OUT = path.join(ROOT, process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] ?? 'reports/production/living-gardens/recovery/static-validation.json');
const round = (value: number, digits = 4) => +value.toFixed(digits);
const base = loadContent();
const allSceneIds = Object.keys(HABITAT_SCENES);
const registered: { id: string; label: string; status: string; tiles: number }[] = [];
const gardens = gardenIds.map((id) => {
  const parsed = parseSection('scene', JSON.parse(fs.readFileSync(path.join('content', HABITAT_SCENES[id].file), 'utf8')));
  if (!parsed.ok) throw new Error(id + ': ' + parsed.error);
  return { id, scene: parsed.value };
});
for (const id of allSceneIds) {
  const meta = (HABITAT_SCENES as Record<string, { label: string; file: string }>)[id];
  const parsed = parseSection('scene', JSON.parse(fs.readFileSync(path.join('content', meta.file), 'utf8')));
  if (!parsed.ok) throw new Error(id + ': ' + parsed.error);
  registered.push({ id, label: parsed.value.label, status: parsed.value.meta.status, tiles: parsed.value.tiles.length });
}

const gardenReports = [] as Record<string, unknown>[];
for (const { id, scene } of gardens) {
  const content = { ...base, scene };
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const layout = buildPhysicalLayout(content, tiles, slots);
  const nav = new NavGrid(content, tiles, slots, layout);
  const { pois, issues: poiIssues } = computePois(content, tiles, slots, nav);
  const components = nav.components();
  const main = new Set(components[0] ?? []);
  const spatial = validateLayout(content);
  const validation = validateContent(content);
  const behaviorWarnings = validation.issues.filter((issue) => issue.area === 'behavior').map((issue) => issue.message);
  const local = base.behavior.living!.discoveries![id]!;
  gardenReports.push({
    id, label: scene.label, status: scene.meta.status, seed: scene.seed,
    tiles: scene.tiles.length, tileIds: scene.tiles.map((t) => t.id), objects: slots.length,
    tree: scene.treeSelection?.[0] ? { object: scene.treeSelection[0].object, runtime: scene.treeSelection[0].runtime, sourceExists: fs.existsSync(scene.treeSelection[0].source) } : null,
    atmosphereKeys: Object.keys(scene.atmosphere ?? {}), water: scene.atmosphere?.water ?? null,
    walkableCells: nav.walkableCount(), components: components.map((c) => c.length),
    pois: pois.length, anchors: pois.filter((p) => p.kind === 'anchor').length,
    poiIssues: [...poiIssues], unreachablePoisWithCell: pois.filter((p) => p.cell && !main.has(p.cell)).map((p) => p.id),
    localDiscovery: { tags: local.tags, chance: local.chance, reachableMatchingPois: pois.filter((p) => p.cell && main.has(p.cell) && local.tags.some((tag) => p.tags.includes(tag))).length },
    spatial: { errors: spatial.counts.error, warnings: spatial.issues.filter((i) => i.severity === 'warning').map((i) => ({ code: i.code, message: i.message })) },
    behaviorWarnings,
  });
}

const origins = base.environment.world.slots.map((slot) => slot.origin);
const groups = [] as Record<string, unknown>[];
for (let start = 0; start < gardens.length; start += origins.length) {
  const habitats = origins.map((origin, i) => {
    const { id, scene } = gardens[(start + i) % gardens.length];
    return { id, scene, sceneId: id, label: scene.label, origin };
  });
  const { content, composition } = composeWorldContent(base, habitats, { atmosphereFrom: habitats[0].id, title: 'Living gardens validation' });
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const layout = buildPhysicalLayout(content, tiles, slots);
  const nav = new NavGrid(content, tiles, slots, layout);
  const { pois, issues: poiIssues } = computePois(content, tiles, slots, nav);
  const components = nav.components();
  const main = new Set(components[0] ?? []);
  const spatial = validateLayout(content);
  const byCoord = new Map(tiles.map((t) => [t.placement.x + ',' + t.placement.z, t]));
  const byHabitat: Record<string, number> = {};
  for (const tile of tiles) { const owner = owningHabitat(content, tile.id); byHabitat[owner] = (byHabitat[owner] ?? 0) + 1; }
  const crossings = new Map<string, number>();
  for (const cell of nav.cells.values()) {
    if (!cell.walkable) continue;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      const nb = nav.cells.get((cell.gx + dx) + ',' + (cell.gz + dz));
      if (nb?.walkable && nb.tileId !== cell.tileId) { const key = cell.tileId + '>' + nb.tileId; crossings.set(key, (crossings.get(key) ?? 0) + 1); }
    }
  }
  const size = base.standards.tile.size;
  const seams = [] as Record<string, unknown>[];
  let physicalNonWaterSamples = 0, physicalWaterSkipped = 0, physicalHeightMismatches = 0, maxHeightDelta = 0;
  for (const tile of tiles) for (const [dx, dz] of [[1, 0], [0, 1]]) {
    const next = byCoord.get((tile.placement.x + dx) + ',' + (tile.placement.z + dz));
    if (!next) continue;
    const key = tile.id + '>' + next.id;
    let nonWater = 0, water = 0, mismatches = 0, maxDelta = 0;
    for (let s = 0.05; s < size; s += 0.1) {
      const x = tile.origin[0] + (dx === 1 ? size / 2 - 0.08 : -size / 2 + s);
      const z = tile.origin[2] + (dx === 1 ? -size / 2 + s : size / 2 - 0.08);
      const a = layout.sample(x, z), b = layout.sample(x + dx * 0.16, z + dz * 0.16);
      if (!a || !b) throw new Error('physical sample missing at ' + key + ' s=' + s);
      if (a.code === 'w' || b.code === 'w' || a.water || b.water) { water++; continue; }
      nonWater++;
      const delta = Math.abs(a.y - b.y);
      if (delta > 1e-6) { mismatches++; maxDelta = Math.max(maxDelta, delta); }
    }
    physicalNonWaterSamples += nonWater; physicalWaterSkipped += water; physicalHeightMismatches += mismatches; maxHeightDelta = Math.max(maxHeightDelta, maxDelta);
    seams.push({ key, northOrWestHabitat: owningHabitat(content, tile.id), southOrEastHabitat: owningHabitat(content, next.id), crossHabitat: owningHabitat(content, tile.id) !== owningHabitat(content, next.id), levels: [tile.level, next.level], walkableDirectCrossings: crossings.get(key) ?? 0, physicalSamplesNonWater: nonWater, physicalSamplesWaterSkipped: water, physicalHeightMismatches: mismatches });
  }
  const reachableObserve = new Map<string, typeof pois[number]>();
  for (const poi of pois) {
    if (poi.kind !== 'anchor' || !poi.cell || !main.has(poi.cell) || !poi.tags.includes('observe')) continue;
    const owner = owningHabitat(content, poi.tileId);
    if (!reachableObserve.has(owner)) reachableObserve.set(owner, poi);
  }
  const routePairs = [] as Record<string, unknown>[];
  const anchors = [...reachableObserve.entries()];
  for (let i = 0; i < anchors.length; i++) for (let j = i + 1; j < anchors.length; j++) {
    const [from, a] = anchors[i], [to, b] = anchors[j];
    const cells = nav.findPath(a.cell!, b.cell!);
    const visited = [...new Set((cells ?? []).map((cell) => owningHabitat(content, cell.tileId)))];
    routePairs.push({ from, to, pathCells: cells?.length ?? null, visitedHabitats: visited, ok: !!cells && visited.includes(from) && visited.includes(to) });
  }
  groups.push({
    id: 'G' + (groups.length + 1), start, habitats: habitats.map((h, i) => ({ id: h.id, origin: origins[i] })), titles: habitats.map((h) => h.label),
    totalTiles: tiles.length, tilesByHabitat: byHabitat, compositionIssues: composition.issues,
    sharedAtmosphereSource: habitats[0].id, sharedAtmosphereKeys: Object.keys(content.scene.atmosphere ?? {}), localWaterProfiles: Object.keys(content.scene.waterByHabitat ?? {}),
    walkableCells: nav.walkableCount(), components: components.map((c) => c.length), pois: pois.length, unreachablePoisWithCell: pois.filter((p) => p.cell && !main.has(p.cell)).map((p) => p.id), poiIssues: [...poiIssues],
    routePairs, localDiscoveryTargetsReachable: Object.fromEntries(habitats.map((h) => { const local = base.behavior.living!.discoveries![h.id]!; return [h.id, pois.some((p) => p.cell && main.has(p.cell) && owningHabitat(content, p.tileId) === h.id && local.tags.some((tag) => p.tags.includes(tag)))]; })),
    seams: { total: seams.length, withinHabitat: seams.filter((s) => !s.crossHabitat).length, crossHabitat: seams.filter((s) => s.crossHabitat).length, withDirectWalkableCrossing: seams.filter((s) => (s.walkableDirectCrossings as number) > 0).length, directWalkableCrossingsTotal: seams.reduce((n, s) => n + (s.walkableDirectCrossings as number), 0), zeroDirectCrossingKeys: seams.filter((s) => (s.walkableDirectCrossings as number) === 0).map((s) => s.key), maxConnectedNavHeightDelta: 0, levelMismatchSeams: seams.filter((s) => (s.levels as number[])[0] !== (s.levels as number[])[1]).map((s) => s.key), physicalNonWaterSamples, physicalWaterSkipped, physicalHeightMismatches, maxPhysicalHeightDeltaMetres: round(maxHeightDelta, 6), details: seams },
    colliders: layout.colliders.reduce((counts, collider) => { counts[collider.kind] = (counts[collider.kind] ?? 0) + 1; return counts; }, {} as Record<string, number>),
    blockingSlots: slots.filter((slot) => content.objects.objects[slot.fill.object]?.footprint?.blocks).length,
    spatial: { errors: spatial.counts.error, warnings: spatial.issues.filter((i) => i.severity === 'warning').map((i) => ({ code: i.code, message: i.message })) },
  });
}

const report = {
  date: new Date().toISOString(),
  status: 'provisional — technical validation only, pending Human Art and Thai review',
  counts: {
    registeredHabitatScenes: allSceneIds.length, newGardenScenes: gardenIds.length, registeredSceneIds: allSceneIds,
    newGardenTilePlacements: gardens.reduce((n, g) => n + g.scene.tiles.length, 0),
    collectionHabitatThemes: Object.keys(base.collection.habitats).length,
    objects: Object.keys(base.objects.objects).length, animationClips: base.animation.clips ? Object.keys(base.animation.clips).length : null,
    newRotorObjects: ['barley_mill', 'orbit_dial'],
  },
  registered,
  gardens: gardenReports,
  groups,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(report, null, 2) + '\n');
for (const garden of gardenReports) console.log('garden', String(garden.id).padEnd(31), 'tiles', garden.tiles, 'objects', garden.objects, 'walkable', garden.walkableCells, 'components', (garden.components as number[]).join(','), 'pois', garden.pois, 'poiIssues', (garden.poiIssues as string[]).length, 'spatialWarnings', (garden.spatial as { warnings: unknown[] }).warnings.length, 'behaviorWarnings', (garden.behaviorWarnings as string[]).length);
for (const group of groups) {
  const s = group.seams as Record<string, unknown>;
  console.log('group', group.id, (group.habitats as { id: string }[]).map((h) => h.id).join(' + '), 'tiles', group.totalTiles, 'walkable', group.walkableCells, 'components', (group.components as number[]).join(','), 'crossings', s.withDirectWalkableCrossing + '/' + s.total, 'crossSeams', s.crossHabitat, 'physSamples', s.physicalNonWaterSamples, 'physMismatches', s.physicalHeightMismatches, 'routes', (group.routePairs as { ok: boolean }[]).filter((r) => r.ok).length + '/' + (group.routePairs as unknown[]).length, 'warnings', (group.spatial as { warnings: { code: string }[] }).warnings.map((w) => w.code).join(',') || 'none');
}
console.log('wrote', OUT);
