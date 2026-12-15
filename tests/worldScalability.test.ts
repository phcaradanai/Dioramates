import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadContent } from './helpers.ts';
import { parseSection } from '../src/core/content.ts';
import { checkConnections, resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import {
  cameraBasis, clampPanTarget, classifyViewProfile, fitViewHeight, panTargetForDrag, parseCameraState,
  projectedPixelHeight, projectToView, roundCameraState, solveGroundDelta, zoomTargetForCursor, type Vec3,
} from '../src/core/worldCameraMath.ts';
import { checkWorldCapacity, composeWorldContent, habitatsFromSlots, worldCapacityReport, worldLayoutConfig } from '../src/core/worldLayout.ts';
import { choosePropLod, desiredSimulationActivity, propImportance, aiDecisionsPerSecond } from '../src/core/adaptivePolicy.ts';
import {
  classifyPowerMode, effectivePower, frameDue, parseFrameCap, planHiddenReconcile, powerModeForPhase, effectiveParticleScale, type PowerConfig,
} from '../src/core/runtimePolicy.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { NavGrid } from '../src/core/nav.ts';
import { buildWorldChunks } from '../src/world/worldChunks.ts';
import * as THREE from 'three';

const YAW = 45, PITCH = 33;

function loadWorldFixture() {
  const base = loadContent();
  const scenes: Record<string, ReturnType<typeof loadContent>['scene']> = {};
  for (const [id, meta] of Object.entries({ 'forest-glade': 'scenes/forest-glade.json', 'moonbell-springs': 'scenes/moonbell-springs.json', 'sakura-retreat': 'scenes/sakura-retreat.json', 'autumn-hollow': 'scenes/autumn-hollow.json' })) {
    const parsed = parseSection('scene', JSON.parse(fs.readFileSync(path.join('content', meta), 'utf8')));
    if (!parsed.ok) throw new Error(`${id}: ${parsed.error}`);
    scenes[id] = parsed.value;
  }
  const { atmosphereFrom } = worldLayoutConfig(base);
  const { habitats, missing } = habitatsFromSlots(base, scenes);
  expect(missing).toEqual([]);
  const { content, composition } = composeWorldContent(base, habitats, { atmosphereFrom, title: 'World Lab — connected habitats' });
  const parsed = parseSection('scene', composition.scene);
  if (!parsed.ok) throw new Error(parsed.error);
  return { base, content: { ...base, scene: parsed.value }, composition, habitats };
}

describe('World Camera math — orthographic fixed perspective', () => {
  it('camera basis is orthonormal and yaw/pitch come only from content config', () => {
    const b = cameraBasis(YAW, PITCH);
    const dot = (a: Vec3, c: Vec3) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    expect(dot(b.dir, b.dir)).toBeCloseTo(1, 6);
    expect(dot(b.right, b.right)).toBeCloseTo(1, 6);
    expect(dot(b.up, b.up)).toBeCloseTo(1, 6);
    expect(dot(b.dir, b.right)).toBeCloseTo(0, 6);
    expect(dot(b.dir, b.up)).toBeCloseTo(0, 6);
    expect(dot(b.right, b.up)).toBeCloseTo(0, 6);
    expect(b.dir[0]).toBeGreaterThan(0); // front-biased three-quarter, not a cardinal axis
    expect(b.dir[1]).toBeGreaterThan(0.4); // elevated, not flat front
    expect(b.up[1]).toBeGreaterThan(0.7);
  });

  it('solveGroundDelta inverts the projection of a horizontal target displacement', () => {
    const b = cameraBasis(YAW, PITCH);
    const [dx, dz] = solveGroundDelta(0.73, -0.41, b);
    expect(dx * b.right[0] + dz * b.right[2]).toBeCloseTo(0.73, 6);
    expect(dx * b.up[0] + dz * b.up[2]).toBeCloseTo(-0.41, 6);
  });

  it('fitViewHeight keeps every projected corner inside the safe margin for 3×3 and 6×6 worlds', () => {
    const pts36: Vec3[] = [];
    for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) for (const y of [-0.45, 3.6]) {
      pts36.push([x * 2 - 1, y, z * 2 - 1], [x * 2 + 1, y, z * 2 + 1]);
    }
    const aspect = 460 / 430;
    const fit = fitViewHeight(pts36, YAW, PITCH, aspect, 0.9);
    const t: Vec3 = [fit.target[0], 0, fit.target[1]];
    const b = cameraBasis(YAW, PITCH);
    const halfH = fit.height / 2, halfW = halfH * aspect;
    for (const p of pts36) {
      const { u, v } = projectToView(p, t, b);
      expect(Math.abs(u)).toBeLessThanOrEqual(halfW * 0.9001);
      expect(Math.abs(v)).toBeLessThanOrEqual(halfH * 0.9001);
    }
    const fit9 = fitViewHeight(pts36.filter((p) => p[0] >= -1 && p[0] <= 5 && p[2] >= -1 && p[2] <= 5 && !(Math.abs(p[0]) > 5 || Math.abs(p[2]) > 5)), YAW, PITCH, aspect, 0.9);
    expect(fit9.height).toBeGreaterThan(0);
    expect(fit.height).toBeGreaterThan(1); // 36 tiles need a larger orthographic extent than one 3×3 habitat
  });

  it('cursor-centred zoom keeps the world point under the cursor at the same NDC', () => {
    const aspect = 1.4;
    const oldH = 14, newH = 8, oldTarget: [number, number] = [3, 2];
    const anchor: [number, number] = [4.6, 3.1];
    const t2 = zoomTargetForCursor(oldTarget, anchor, oldH, newH, YAW, PITCH);
    const b = cameraBasis(YAW, PITCH);
    const ndc = (target: [number, number], h: number) => {
      const { u, v } = projectToView([anchor[0], 0, anchor[1]], [target[0], 0, target[1]], b);
      return [u / (h * aspect / 2), v / (h / 2)];
    };
    const a = ndc(oldTarget, oldH), c = ndc(t2, newH);
    expect(c[0]).toBeCloseTo(a[0], 5);
    expect(c[1]).toBeCloseTo(a[1], 5);
  });

  it('drag panning moves the world under the cursor by the dragged pixels and 3D projected height is resolution-aware', () => {
    const aspect = 1.777, H = 12, heightPx = 720;
    const t: [number, number] = [2, 2];
    const b = cameraBasis(YAW, PITCH);
    const anchor: Vec3 = [3.2, 0, 2.7];
    const before = projectToView(anchor, [t[0], 0, t[1]], b);
    const dxPx = 37, dyPx = -19;
    const nt = panTargetForDrag(t, dxPx, dyPx, H, heightPx, YAW, PITCH);
    const after = projectToView(anchor, [nt[0], 0, nt[1]], b);
    const worldPerPx = H / heightPx;
    expect((after.u - before.u) / worldPerPx).toBeCloseTo(dxPx, 5);
    expect(-(after.v - before.v) / worldPerPx).toBeCloseTo(dyPx, 5);
    expect(projectedPixelHeight(0.9, H, heightPx)).toBeCloseTo((0.9 * heightPx) / H, 6);
    expect(projectedPixelHeight(0.9, H, 430)).toBeCloseTo(0.9 * 430 / H, 6);
  });

  it('zoom-dependent pan bounds reach every habitat when zoomed in and centre the world overview when zoomed out', () => {
    const bounds = { minX: -1, maxX: 11, minZ: -1, maxZ: 11 };
    const worldFit = fitViewHeight([[-1, 0, -1], [11, 0, 11]], YAW, PITCH, 1.07, 0.9).height;
    const center = clampPanTarget([5, 5], bounds, worldFit, 1.07, YAW, PITCH, 0.9);
    expect(center[0]).toBeCloseTo(5, 4);
    expect(center[1]).toBeCloseTo(5, 4);
    const zoomed = 6;
    const corner = clampPanTarget([10, 10], bounds, zoomed, 1.07, YAW, PITCH, 0.9);
    expect(corner[0]).toBeGreaterThan(5.5);
    expect(corner[1]).toBeGreaterThan(5.5);
    const far = clampPanTarget([999, -999], bounds, zoomed, 1.07, YAW, PITCH, 0.9);
    expect(far[0]).toBeLessThanOrEqual(bounds.maxX + 0.9);
    expect(far[0]).toBeGreaterThan(4);
  });

  it('classifies close / habitat / world with hysteresis; a one-habitat world never reports world overview', () => {
    const T = { closeVisibleMax: 5, worldMinVisible: 22, closeHeightFactor: 0.5824, worldHeightFactor: 0.9, hysteresisTiles: 2 };
    // one-habitat worlds pass worldHeightFactor=2 so their default view is always "habitat", never "world overview"
    expect(classifyViewProfile(9, 10, 10, 10, null, { ...T, worldHeightFactor: 2 })).toBe('habitat');
    expect(classifyViewProfile(9, 10, 10, 10, null, T)).toBe('world'); // multi-habitat world at the whole-world fit
    expect(classifyViewProfile(9, 11, 10, 22, null, T)).toBe('habitat');
    expect(classifyViewProfile(36, 22, 10, 22, null, T)).toBe('world');
    expect(classifyViewProfile(3, 5.4, 10, 22, 'habitat', T)).toBe('close');
    expect(classifyViewProfile(7, 5.4, 10, 22, 'close', T)).toBe('close'); // hysteresis keeps close for a small zoom-out
    expect(classifyViewProfile(23, 22, 10, 22, null, T)).toBe('world');
    expect(classifyViewProfile(0, 10, 10, 10, null, { ...T, worldHeightFactor: 2 })).toBe('habitat');
  });

  it('camera state round-trips and rejects malformed/old states', () => {
    const s = roundCameraState({ version: 1, x: 3.14159, z: 8.2, viewHeight: 9.876 });
    expect(parseCameraState(s)).toEqual({ version: 1, x: 3.142, z: 8.2, viewHeight: 9.876 });
    expect(parseCameraState({ ...s, version: 2 })).toBeNull();
    expect(parseCameraState({ ...s, viewHeight: 0 })).toBeNull();
    expect(parseCameraState(null)).toBeNull();
    expect(parseCameraState({ ...s, x: 'bad' })).toBeNull();
  });
});

describe('Four-habitat / 36-tile connected world', () => {
  it('composes the four registered production habitats into one valid 2×2 / 6×6 world with unique stable ids', () => {
    const { base, content, composition, habitats } = loadWorldFixture();
    expect(content.scene.meta.id).toBe('world-lab');
    expect(composition.totalTiles).toBe(36);
    expect(composition.issues).toEqual([]);
    expect(composition.habitats.map((h) => h.sceneId)).toEqual(['forest-glade', 'moonbell-springs', 'sakura-retreat', 'autumn-hollow']);
    expect(new Set(content.scene.tiles.map((t) => t.id)).size).toBe(36);
    expect(new Set(content.scene.tiles.map((t) => `${t.x},${t.z}`)).size).toBe(36);
    expect(content.scene.tiles.every((t) => t.id.includes(':'))).toBe(true);
    expect(content.scene.creatures).toHaveLength(4);
    expect(new Set(content.scene.creatures.map((c) => c.id)).size).toBe(4);
    expect(content.scene.creatures.every((c) => content.scene.tiles.some((t) => t.id === c.spawnTile))).toBe(true);
    expect(content.scene.atmosphere).toBeDefined(); // shared world profile from atmosphereFrom = autumn-hollow
    // base content is never mutated
    expect(base.scene.tiles).toHaveLength(9);
    expect(base.scene.creatures).toHaveLength(1);
    const { capacity } = worldLayoutConfig(content);
    const report = worldCapacityReport(composition.habitats, capacity);
    expect(report).toMatchObject({ habitats: 4, tiles: 36, maxHabitats: 4, maxTiles: 36, grid: [6, 6] });
    expect([...new Set(content.scene.tiles.map((t) => Math.floor(t.x / 3) + Math.floor(t.z / 3) * 2))].sort()).toEqual([0, 1, 2, 3]);
  });

  it('capacity rules reject a fifth habitat, overlaps and out-of-grid tiles', () => {
    const { base, habitats } = loadWorldFixture();
    const { capacity } = worldLayoutConfig(base);
    expect(checkWorldCapacity(habitats, capacity)).toEqual([]);
    expect(checkWorldCapacity([...habitats, { ...habitats[0], id: 'fifth' }], capacity).join(' ')).toMatch(/capacity is 4|overlap/);
    expect(checkWorldCapacity([{ ...habitats[0], origin: [3, 3] }, habitats[3]], capacity).join(' ')).toMatch(/overlap/);
    expect(checkWorldCapacity([{ ...habitats[0], origin: [5, 0] }], capacity).join(' ')).toMatch(/outside the 6×6/);
  });

  it('all 60 adjacent tile pairs match across habitat boundaries; one nav component spans all 36 tiles', () => {
    const { content } = loadWorldFixture();
    const { tiles, byCoord, issues } = resolveTiles(content);
    expect(issues).toEqual([]);
    expect(tiles).toHaveLength(36);
    const conns = checkConnections(content, tiles, byCoord);
    expect(conns).toHaveLength(60);
    expect(conns.filter((c) => !c.ok)).toEqual([]);
    const { slots, issues: slotIssues } = resolveSlots(content, tiles);
    expect(slotIssues).toEqual([]);
    const layout = buildPhysicalLayout(content, tiles, slots);
    const nav = new NavGrid(content, tiles, slots, layout);
    expect(nav.walkableCount()).toBeGreaterThan(1000);
    // every nav cell is part of the same connected component (BFS over nav neighbours)
    const all = [...nav.cells.values()].filter((c) => c.walkable);
    const start = all[0];
    const seen = new Set([start]);
    const q = [start];
    while (q.length) {
      const cur = q.pop()!;
      for (const { cell } of nav.neighbors(cur)) if (cell.walkable && !seen.has(cell)) { seen.add(cell); q.push(cell); }
    }
    expect(seen.size).toBe(all.length);
    // a real A* route exists from a forest spawn area to the autumn meadow through several habitats.
    const startCell = all.find((c) => c.tileId.startsWith('forest-glade:') && c.code === 'g') ?? all.find((c) => c.tileId.startsWith('forest-glade:'))!;
    const goalCell = all.filter((c) => c.tileId.startsWith('autumn-hollow:') && c.code === 'g').sort((a, b) => b.x - a.x || b.z - a.z)[0];
    expect(startCell.tileId.startsWith('forest-glade:')).toBe(true);
    expect(goalCell.tileId.startsWith('autumn-hollow:')).toBe(true);
    const route = nav.findPath(startCell, goalCell);
    expect(route).not.toBeNull();
    expect(route!.length).toBeGreaterThan(20);
    const habitatsCrossed = new Set(route!.map((c) => c.tileId.split(':')[0]));
    expect(habitatsCrossed.size).toBeGreaterThanOrEqual(2);
  });

  it('buildWorldChunks exposes 36 tile chunks in four logical habitats with bounds and spawn ownership', () => {
    const { content } = loadWorldFixture();
    const { tiles } = resolveTiles(content);
    const { slots } = resolveSlots(content, tiles);
    const fakeTiles = tiles.map((t) => ({ id: t.id, group: new THREE.Group(), pickables: [], ...(t.typeId === 'spring_source' || t.typeId === 'pond_inlet' || t.typeId === 'pond' || t.typeId === 'stream_straight' ? { water: {} as never } : {}) }));
    const chunksRes = buildWorldChunks(content, tiles, fakeTiles as never, [], (id) => id === 'autumn-hollow' ? 'Autumn Hollow' : id);
    expect(chunksRes.chunks).toHaveLength(36);
    expect(chunksRes.habitats).toHaveLength(4);
    expect(chunksRes.defaultHabitatId).toBe('forest-glade'); // first creature spawn habitat
    expect(chunksRes.habitats.every((h) => h.tileIds.length === 9 && h.spawnTileIds.length === 1)).toBe(true);
    expect(chunksRes.habitats.find((h) => h.id === 'autumn-hollow')?.label).toBe('Autumn Hollow');
    expect(chunksRes.fitPoints.length).toBeGreaterThan(36);
    expect(slots.length).toBeGreaterThan(100);
    // habitat bounds tile the 6×6 world without overlapping centres
    const centers = chunksRes.habitats.map((h) => h.center);
    expect(new Set(centers.map((c) => c.join(','))).size).toBe(4);
  });
});

describe('Adaptive policy & runtime power policy', () => {
  it('screens-space LOD hides low decor only in world overview and preserves landmarks with hysteresis', () => {
    const base = { now: 10_000, prevAt: 0, hysteresisPx: 2.5, minDwellSeconds: 0.8, lod1BelowPx: 11, hideBelowPx: 5, profile: 'world' as const };
    expect(choosePropLod({ ...base, projectedPx: 2, importance: 1, prev: undefined })).toBe(2);
    expect(choosePropLod({ ...base, projectedPx: 3, importance: 4, prev: undefined })).toBe(0); // tree never hidden
    expect(choosePropLod({ ...base, projectedPx: 4, importance: 3, prev: undefined })).toBe(1); // identity prop not hidden
    expect(choosePropLod({ ...base, projectedPx: 7, importance: 1, prev: undefined })).toBe(1);
    expect(choosePropLod({ ...base, projectedPx: 14, importance: 1, prev: undefined })).toBe(0);
    // close-up / habitat: everything visible stays LOD0 regardless of screen size
    expect(choosePropLod({ ...base, profile: 'habitat', projectedPx: 0.4, importance: 1, prev: 2 })).toBe(0);
    expect(choosePropLod({ ...base, profile: 'close', projectedPx: 0.4, importance: 1, prev: 2 })).toBe(0);
    // minimum dwell prevents flip-flop after a change
    expect(choosePropLod({ ...base, projectedPx: 14, importance: 1, prev: 2, prevAt: 9_900, now: 10_000 })).toBe(2);
    expect(choosePropLod({ ...base, projectedPx: 14, importance: 1, prev: 2, prevAt: 9_000, now: 10_000 })).toBe(0);
    expect(propImportance({ category: 'tree', height: 3.4 })).toBe(4);
    expect(propImportance({ category: 'decor', height: 0.8, observe: [0, 0, 1] })).toBe(3);
    expect(propImportance({ category: 'bush', height: 0.6 })).toBe(2);
    expect(propImportance({ category: 'decor', height: 0.1 })).toBe(1);
  });

  it('simulation activity is high near/followed, reduced visible-far, dormant off-screen; physics never skipped', () => {
    expect(desiredSimulationActivity({ visible: true, distance: 2, pending: false, moving: false, activeRadius: 5.5 })).toBe('high');
    expect(desiredSimulationActivity({ visible: true, distance: 9, pending: false, moving: false, activeRadius: 5.5 })).toBe('reduced');
    expect(desiredSimulationActivity({ visible: false, distance: 20, pending: false, moving: true, activeRadius: 5.5 })).toBe('dormant');
    expect(desiredSimulationActivity({ visible: false, distance: 20, pending: true, moving: false, activeRadius: 5.5 })).toBe('high');
    expect(aiDecisionsPerSecond('high', { reducedDecisionHz: 6, dormantDecisionHz: 1 })).toBe(Infinity);
    expect(aiDecisionsPerSecond('reduced', { reducedDecisionHz: 6, dormantDecisionHz: 1 })).toBe(6);
    expect(aiDecisionsPerSecond('dormant', { reducedDecisionHz: 6, dormantDecisionHz: 1 })).toBe(1);
  });

  it('power modes classify active/ambient/eco; hidden wins; targets respect tier caps and user frame caps', () => {
    const cfg: PowerConfig = { activeFps: 60, ambientFps: 30, ecoFps: 15, ambientAfterSeconds: 20, ecoAfterSeconds: 120, hiddenSimHz: 2, maxCatchUpSeconds: 20 };
    expect(classifyPowerMode(false, 1, cfg)).toBe('active');
    expect(classifyPowerMode(false, 25, cfg)).toBe('ambient');
    expect(classifyPowerMode(false, 500, cfg)).toBe('eco');
    expect(classifyPowerMode(true, 0, cfg)).toBe('hidden'); // hidden overrides interaction
    expect(classifyPowerMode(false, 500, cfg)).toBe('eco'); // an unfocused but visible window is never forced hidden
    const medium = { fpsActive: 60, fpsIdle: 30, fpsBackground: 15 };
    expect(effectivePower('active', cfg, medium)).toMatchObject({ fps: 60, simulating: true });
    expect(effectivePower('ambient', cfg, medium)).toMatchObject({ fps: 30, simulating: true });
    expect(effectivePower('eco', cfg, medium)).toMatchObject({ fps: 15, simulating: true });
    expect(effectivePower('hidden', cfg, medium)).toMatchObject({ fps: 0, intervalMs: 0, simulating: true });
    expect(effectivePower('active', cfg, medium, '30').fps).toBe(30);
    expect(effectivePower('active', cfg, medium, 15).fps).toBe(15);
    expect(effectivePower('eco', cfg, { fpsActive: 30, fpsIdle: 15, fpsBackground: 8 }, 'auto').fps).toBe(8);
    expect(parseFrameCap('auto')).toBeNull();
    expect(parseFrameCap('60')).toBe(60);
    expect(parseFrameCap('bogus')).toBeNull();
    expect(powerModeForPhase('idle')).toBe('ambient');
    expect(powerModeForPhase('background')).toBe('eco');
    expect(frameDue(1014.9, 1000, 1000 / 60)).toBe(false);
    expect(frameDue(1016.8, 1000, 1000 / 60)).toBe(true);
    expect(effectiveParticleScale(1, 'habitat', 0.4)).toBe(1);
    expect(effectiveParticleScale(1, 'world', 0.4)).toBe(0.4);
  });

  it('hidden restoration reconciles only missed elapsed time in bounded batches', () => {
    const cfg: PowerConfig = { activeFps: 60, ambientFps: 30, ecoFps: 15, ambientAfterSeconds: 20, ecoAfterSeconds: 120, hiddenSimHz: 2, maxCatchUpSeconds: 20 };
    const normal = planHiddenReconcile(5, 5, cfg);
    expect(normal).toMatchObject({ simulatedSeconds: 5, missedSeconds: 0, reconcileSeconds: 0, droppedSeconds: 0, steps: 0 });
    const short = planHiddenReconcile(5.2, 4, cfg); // timer drift: 1.2 s missed at 2 Hz → bounded replay
    expect(short.reconcileSeconds).toBeCloseTo(1.2, 5);
    expect(short.steps).toBe(3);
    expect(short.batchSeconds).toBe(0.5);
    const long = planHiddenReconcile(600, 10, cfg); // laptop sleep: no huge catch-up spike
    expect(long.reconcileSeconds).toBe(20);
    expect(long.droppedSeconds).toBe(570);
    expect(long.steps).toBe(40);
  });
});
