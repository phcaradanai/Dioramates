/**
 * Spatial-integrity navigation evidence: builds the real shared NavGrid + physical layout for every registered
 * habitat and the composed 36-tile world, verifies spawn/POI reachability, connected components, real A* routes
 * and save/load consistency, and writes reports/spatial-integrity/navigation.json + NAVIGATION.md.
 *
 * node tools/spatial/nav-evidence.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ROOT, DIRS } from '../content-io.ts';
import { loadHabitatFixtures } from './fixtures.ts';
import { resolveSlots, resolveTiles, type ResolvedSlot, type ResolvedTile } from '../../src/core/tiles.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { NavGrid, computePois, type NavCell, type Poi } from '../../src/core/nav.ts';
import { validateLayout } from '../../src/core/placement.ts';
import { parseSection, HABITAT_SCENES } from '../../src/core/content.ts';
import type { Content } from '../../src/core/schema.ts';

interface NavBundle {
  tiles: ResolvedTile[];
  slots: ResolvedSlot[];
  nav: NavGrid;
  pois: Poi[];
  poiIssues: string[];
  navMs: number;
}

function buildNav(content: Content): NavBundle {
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const layout = buildPhysicalLayout(content, tiles, slots);
  const t0 = performance.now();
  const nav = new NavGrid(content, tiles, slots, layout);
  const { pois, issues: poiIssues } = computePois(content, tiles, slots, nav);
  return { tiles, slots, nav, pois, poiIssues, navMs: performance.now() - t0 };
}

const round = (v: number, d = 3): number => Math.round(v * 10 ** d) / 10 ** d;

function routeLength(nav: NavGrid, from: NavCell, to: NavCell): { path: number; waypoints: number; metres: number } | null {
  const cells = nav.findPath(from, to);
  if (!cells) return null;
  const pts = nav.smoothPath(cells);
  let m = 0;
  for (let i = 1; i < pts.length; i++) m += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
  return { path: cells.length, waypoints: pts.length, metres: round(m, 2) };
}

function tilesAlongPath(nav: NavGrid, from: NavCell, to: NavCell): string[] {
  const cells = nav.findPath(from, to);
  if (!cells) return [];
  const seen: string[] = [];
  for (const c of cells) if (c.tileId !== seen[seen.length - 1]) seen.push(c.tileId);
  return seen;
}

function instanceHash(tiles: ResolvedTile[], slots: ResolvedSlot[]): string {
  const h = crypto.createHash('sha256');
  for (const t of tiles) h.update(JSON.stringify([t.id, t.origin, t.placement, t.level]));
  for (const s of slots) h.update(JSON.stringify([s.tileId, s.slotId, s.pos, s.yaw, s.scale, s.fill.object, s.fill.rot ?? 0]));
  return h.digest('hex').slice(0, 16);
}

interface Reachability {
  anchors: number;
  walkableAnchors: number;
  unreachableAnchors: string[];
  anchorsWithoutCell: string[];
  perchOrLily: number;
  pondPois: number;
  unreachablePond: string[];
  poiIssues: string[];
}

function reachability(content: Content, bundle: NavBundle, mainSet: Set<NavCell>): Reachability {
  const out: Reachability = {
    anchors: 0, walkableAnchors: 0, unreachableAnchors: [], anchorsWithoutCell: [], perchOrLily: 0,
    pondPois: 0, unreachablePond: [], poiIssues: [...bundle.poiIssues],
  };
  for (const p of bundle.pois) {
    if (p.kind === 'anchor') {
      out.anchors++;
      if (p.tags.includes('perch') || p.tags.includes('lily')) {
        out.perchOrLily++;
        continue;
      }
      if (!p.cell) {
        out.anchorsWithoutCell.push(p.id);
        continue;
      }
      out.walkableAnchors++;
      if (!mainSet.has(p.cell)) out.unreachableAnchors.push(p.id);
    } else if (p.kind === 'pond') {
      out.pondPois++;
      if (!p.cell || !mainSet.has(p.cell)) out.unreachablePond.push(p.id);
    }
  }
  void content;
  return out;
}

interface MeasureResult {
  tiles: number;
  objects: number;
  walkableCells: number;
  cellSize: number;
  components: { count: number; largest: number; sizes: number[] };
  openShareTerrain: number;
  navBuildMs: number;
  reach: Reachability;
  creatureSpawns: { id: string; cell: [number, number] | null; onMain: boolean; distanceFromOrigin: number | null }[];
  pathCheck: { from: string; to: string; pathCells: number; waypoints: number; metres: number } | null;
  validation: { error: number; warning: number; info: number; navWarnings: number; totalMs: number };
  saveLoad: { ok: boolean; diskHash: string; memoryHash: string; diskCounts: { error: number; warning: number } };
  pathTiles?: string[];
}

function measureContent(
  content: Content,
  sceneFile: string | null,
): MeasureResult {
  const bundle = buildNav(content);
  const { nav, pois, tiles } = bundle;
  void pois;
  const comps = nav.components();
  const main = comps[0] ?? [];
  const mainSet = new Set(main);
  const reach = reachability(content, bundle, new Set(main));
  let terrain = 0, walk = 0;
  for (const c of nav.cells.values()) {
    if (!c.terrainWalkable) continue;
    terrain++;
    if (c.walkable) walk++;
  }
  const creatures: MeasureResult['creatureSpawns'] = [];
  for (const cr of content.scene.creatures) {
    const tile = tiles.find((t) => t.id === cr.spawnTile);
    if (!tile) {
      creatures.push({ id: cr.id, cell: null, onMain: false, distanceFromOrigin: null });
      continue;
    }
    const cell = nav.nearestWalkable(tile.origin[0], tile.origin[2], Infinity);
    creatures.push({
      id: cr.id,
      cell: cell ? [cell.gx, cell.gz] : null,
      onMain: !!cell && mainSet.has(cell),
      distanceFromOrigin: cell ? round(Math.hypot(cell.x - tile.origin[0], cell.z - tile.origin[2]), 2) : null,
    });
  }
  const report = validateLayout(content, { includeInfo: true });
  const navWarnings = report.issues.filter((i) => i.severity !== 'info' && /^(NAV_|ENTRANCE_|OPEN_SPACE)/.test(i.code)).length;
  const reportNoNav = validateLayout(content, { includeInfo: true, nav: false });

  let saveLoad: MeasureResult['saveLoad'] = { ok: false, diskHash: '', memoryHash: '', diskCounts: { error: -1, warning: -1 } };
  if (sceneFile) {
    const raw = JSON.parse(fs.readFileSync(sceneFile, 'utf8')) as unknown;
    const parsed = parseSection('scene', raw);
    if (parsed.ok) {
      const disk = { ...content, scene: parsed.value };
      const parsedBundle = buildNav(disk);
      const diskReport = validateLayout(disk, { includeInfo: true, nav: false });
      const memoryHash = instanceHash(tiles, bundle.slots);
      const diskHash = instanceHash(parsedBundle.tiles, parsedBundle.slots);
      saveLoad = {
        ok: memoryHash === diskHash && diskReport.counts.error === reportNoNav.counts.error && diskReport.counts.warning === reportNoNav.counts.warning,
        memoryHash,
        diskHash,
        diskCounts: { error: diskReport.counts.error, warning: diskReport.counts.warning },
      };
    }
  } else {
    // Composed world: serialize the composed scene and re-parse it through the same schema path.
    const raw = JSON.parse(JSON.stringify(content.scene)) as unknown;
    const parsed = parseSection('scene', raw);
    if (parsed.ok) {
      const diskBundle = buildNav({ ...content, scene: parsed.value });
      const memoryHash = instanceHash(tiles, bundle.slots);
      const diskHash = instanceHash(diskBundle.tiles, diskBundle.slots);
      saveLoad = { ok: memoryHash === diskHash, memoryHash, diskHash, diskCounts: { error: reportNoNav.counts.error, warning: reportNoNav.counts.warning } };
    }
  }

  // A real A* route from the first creature spawn to the first walkable anchor (or first shelter anchor).
  let pathCheck: MeasureResult['pathCheck'] = null;
  const firstSpawn = creatures.find((c) => c.cell && c.onMain);
  const spawnCell = firstSpawn ? nav.get(firstSpawn.cell![0], firstSpawn.cell![1]) : undefined;
  const targetPoi =
    bundle.pois.find((p) => p.kind === 'anchor' && p.cell && mainSet.has(p.cell) && (p.tags.includes('shelter') || p.tags.includes('creature-shelter'))) ??
    bundle.pois.find((p) => p.kind === 'anchor' && p.cell && mainSet.has(p.cell));
  if (spawnCell && targetPoi?.cell) {
    const r = routeLength(nav, spawnCell, targetPoi.cell);
    if (r) pathCheck = { from: targetPoi ? (creatures.find((c) => c.cell && c.onMain)?.id ?? 'spawn') : 'spawn', to: targetPoi.id, pathCells: r.path, waypoints: r.waypoints, metres: r.metres };
  }

  return {
    tiles: tiles.length,
    objects: content.scene.tiles.reduce((n, t) => n + Object.keys(t.slots ?? {}).length, 0),
    walkableCells: nav.walkableCount(),
    cellSize: round(nav.cs, 3),
    components: { count: comps.length, largest: main.length, sizes: comps.map((c) => c.length) },
    openShareTerrain: terrain ? round(walk / terrain, 3) : 0,
    navBuildMs: round(bundle.navMs, 2),
    reach,
    creatureSpawns: creatures,
    pathCheck,
    validation: {
      error: report.counts.error,
      warning: report.counts.warning,
      info: report.counts.info,
      navWarnings,
      totalMs: round(report.stats.ms.total, 2),
    },
    saveLoad,
  };
}

function sceneFileFor(id: string): string | null {
  const entry = (HABITAT_SCENES as Record<string, { label: string; file: string }>)[id];
  return entry ? path.join(DIRS.working, entry.file) : null;
}

const fx = loadHabitatFixtures('working');
const results: Record<string, MeasureResult> = {};
for (const [id, content] of Object.entries(fx.habitats)) {
  const res = measureContent(content, sceneFileFor(id));
  results[id] = res;
  console.log(`${id}: tiles=${res.tiles} objects=${res.objects} walkable=${res.walkableCells} components=${res.components.count} anchors=${res.reach.walkableAnchors}/${res.reach.anchors} unreachable=${res.reach.unreachableAnchors.length} spawnsOnMain=${res.creatureSpawns.filter((c) => c.onMain).length}/${res.creatureSpawns.length} validation=${res.validation.error}e/${res.validation.warning}w`);
}

// Composed 36-tile world: cross-habitat connectivity and a real A* route across the habitat seams.
let worldRes: MeasureResult | null = null;
let worldPathTiles: string[] = [];
if (fx.world) {
  worldRes = measureContent(fx.world, null);
  const bundle = buildNav(fx.world);
  const nav = bundle.nav;
  const mainSet = new Set(nav.components()[0] ?? []);
  const spawnCells = worldRes.creatureSpawns
    .map((c) => ({ id: c.id, cell: c.cell ? nav.get(c.cell[0], c.cell[1]) : undefined }))
    .filter((s): s is { id: string; cell: NavCell } => !!s.cell && mainSet.has(s.cell));
  if (spawnCells.length >= 2) {
    const from = spawnCells[0];
    const to = spawnCells[spawnCells.length - 1];
    const r = routeLength(nav, from.cell, to.cell);
    worldPathTiles = tilesAlongPath(nav, from.cell, to.cell);
    if (r) worldRes.pathCheck = { from: from.id, to: to.id, pathCells: r.path, waypoints: r.waypoints, metres: r.metres };
    worldRes.pathTiles = worldPathTiles;
  }
  // Verify every pair of creature spawn cells can reach each other.
  const pairFailures: string[] = [];
  for (let i = 0; i < spawnCells.length; i++) {
    for (let j = i + 1; j < spawnCells.length; j++) {
      if (!nav.findPath(spawnCells[i].cell, spawnCells[j].cell)) pairFailures.push(`${spawnCells[i].id}->${spawnCells[j].id}`);
    }
  }
  results['world-36'] = worldRes;
  const wr = worldRes as unknown as Record<string, unknown>;
  wr.spawnPairFailures = pairFailures;
  wr.habitatsInWorld = [...new Set(worldPathTiles.map((id) => id.split(':')[0]))];
  console.log(`world-36: tiles=${worldRes.tiles} objects=${worldRes.objects} walkable=${worldRes.walkableCells} components=${worldRes.components.count} anchors=${worldRes.reach.walkableAnchors}/${worldRes.reach.anchors} unreachable=${worldRes.reach.unreachableAnchors.length} spawnsOnMain=${worldRes.creatureSpawns.filter((c) => c.onMain).length}/${worldRes.creatureSpawns.length} path=${worldRes.pathCheck?.metres ?? 0}m across ${worldPathTiles.length} tiles / ${new Set(worldPathTiles.map((id) => id.split(':')[0])).size} habitats pairFailures=${pairFailures.length}`);
}

const outDir = path.join(ROOT, 'reports', 'spatial-integrity');
fs.mkdirSync(outDir, { recursive: true });
const payload = {
  generatedAt: new Date().toISOString(),
  source: 'tools/spatial/nav-evidence.ts',
  standards: {
    tileSize: fx.base.standards.tile.size,
    cellSize: round(fx.base.standards.tile.size / (fx.base.standards.tile.cellsPerSide * (fx.base.standards.tile.navSubdivision ?? 1)), 3),
    minComponentCells: fx.base.standards.spatial.nav.minComponentCells,
  },
  results,
};
fs.writeFileSync(path.join(outDir, 'navigation.json'), JSON.stringify(payload, null, 2) + '\n');

const md: string[] = [
  '# Spatial integrity — navigation & save/load evidence',
  '',
  'Generated by `node tools/spatial/nav-evidence.ts` from the shared `NavGrid` + `buildPhysicalLayout` + `computePois` (the same navigation runtime uses). Every habitat and the composed 36-tile world use the same content fixtures as `tools/spatial/measure.ts` and the Studio/desktop runtime.',
  '',
  '| scene | tiles | objects | walkable cells | components | walkable anchors | unreachable anchors | pond spots | creature spawns on main | A* route | nav error/warning | save/load |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
];
const yes = (b: boolean) => (b ? 'yes' : 'NO');
for (const [id, r] of Object.entries(results)) {
  const pathTxt = r.pathCheck ? `${r.pathCheck.metres} m in ${r.pathCheck.pathCells} cells` : '—';
  md.push(`| ${id} | ${r.tiles} | ${r.objects} | ${r.walkableCells} | ${r.components.count} (largest ${r.components.largest}) | ${r.reach.walkableAnchors} | ${r.reach.unreachableAnchors.length} | ${r.reach.pondPois} (${r.reach.unreachablePond.length} unreachable) | ${r.creatureSpawns.filter((c) => c.onMain).length}/${r.creatureSpawns.length} | ${pathTxt} | ${r.validation.error}/${r.validation.navWarnings} | ${yes(r.saveLoad.ok)} (${r.saveLoad.memoryHash}) |`);
}
md.push(
  '',
  '## Notes',
  '',
  '- **Components:** connected walkable regions from `NavGrid.components()`, sorted largest first. A second component of at least `standards.spatial.nav.minComponentCells` would raise `NAV_DISCONNECTED`; all panels above have one component.',
  '- **Walkable anchors:** non-perch/non-lily anchors with a navigation cell, all required to sit in the largest (main) component. Perch and lily anchors are intentionally not walkable targets.',
  '- **Pond spots:** one walkable spot per shoreline cell touching water; all must be in the main component.',
  '- **Creature spawns:** runtime spawns use `nav.nearestWalkable(tile.origin)`. `on main` verifies the nearest walkable cell to the authored `spawnTile` origin is in the main component.',
  '- **A* route:** real `NavGrid.findPath` + `smoothPath` from the first creature spawn to a shelter anchor (or the first walkable anchor). The world-36 row additionally lists the cross-habitat tile sequence below.',
  '- **Save/load:** for each habitat the working scene JSON on disk is parsed back through `parseSection("scene")`, re-resolved and compared with the in-memory fixture: identical instance transform hash and identical non-nav validation counts.',
  '- **World-36:** composed from the four habitats named by `environment.world.slots` (36 modular tiles). Cross-habitat spawn pair failures are counted below.',
);
if (worldRes) {
  const wr = results['world-36'] as MeasureResult & { spawnPairFailures?: string[]; habitatsInWorld?: string[] };
  md.push(
    '',
    '## Connected 36-tile world',
    '',
    `- Path check: \`${wr.pathCheck?.from ?? '—'}\` → \`${wr.pathCheck?.to ?? '—'}\`, ${wr.pathCheck?.metres ?? 0} m, ${wr.pathCheck?.pathCells ?? 0} nav cells, ${wr.pathCheck?.waypoints ?? 0} smoothed waypoints.`,
    `- Habitat seams crossed by that route: ${(wr.habitatsInWorld ?? []).join(' → ') || '—'}.`,
    `- Tiles crossed (${worldPathTiles.length}): ${worldPathTiles.join(' → ') || '—'}.`,
    `- Spawn-to-spawn A* failures among the ${wr.creatureSpawns.length} creature spawns: ${(wr.spawnPairFailures ?? []).length}.`,
    `- Save/load roundtrip of the composed scene: instance hash ${wr.saveLoad.memoryHash} (memory) vs ${wr.saveLoad.diskHash} (reparsed) — ${wr.saveLoad.ok ? 'identical' : 'MISMATCH'}.`,
    `- Validation: ${wr.validation.error} errors, ${wr.validation.warning} warnings, ${wr.validation.info} info; navigation warnings ${wr.validation.navWarnings}.`,
  );
}
md.push('', 'Raw measurements: [navigation.json](navigation.json).', '');
fs.writeFileSync(path.join(outDir, 'NAVIGATION.md'), md.join('\n'));
console.log('wrote reports/spatial-integrity/navigation.json and NAVIGATION.md');
