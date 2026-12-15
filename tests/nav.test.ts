import { describe, expect, it } from 'vitest';
import { activateComposition } from '../src/core/compositions.ts';
import type { Content } from '../src/core/schema.ts';
import { NavGrid, computePois, type NavCell } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { Rng } from '../src/core/rng.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { loadContent, withTiles } from './helpers.ts';

function build(c: Content) {
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const layout = buildPhysicalLayout(c, tiles, slots);
  const nav = new NavGrid(c, tiles, slots, layout);
  return { tiles, slots, layout, nav };
}

/** Cheapest cost from `from` to every reachable cell by plain Dijkstra over nav.neighbors: the oracle for A*. */
function dijkstra(nav: NavGrid, from: NavCell): Map<NavCell, number> {
  const dist = new Map<NavCell, number>([[from, 0]]);
  const open = new Set<NavCell>([from]);
  while (open.size) {
    let cur!: NavCell;
    for (const c of open) if (!cur || dist.get(c)! < dist.get(cur)!) cur = c;
    open.delete(cur);
    for (const { cell, cost } of nav.neighbors(cur)) {
      const d = dist.get(cur)! + cost;
      if (d < (dist.get(cell) ?? Infinity)) {
        dist.set(cell, d);
        open.add(cell);
      }
    }
  }
  return dist;
}

function pathCost(nav: NavGrid, path: NavCell[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const step = nav.neighbors(path[i - 1]).find((n) => n.cell === path[i]);
    if (!step) throw new Error(`path step ${path[i - 1].key} -> ${path[i].key} is not a legal move`);
    total += step.cost;
  }
  return total;
}

const c0 = loadContent();
// The pre-garden milestone geometry these nav contracts were written against is parked in the bank.
activateComposition(c0.scene, 'original');
const world = build(c0);
const mainIsland = world.nav.components()[0];

describe('the shipped scene', () => {
  it('is one connected walkable island', () => {
    expect(world.nav.components()).toHaveLength(1);
    expect(world.nav.walkableCount()).toBe(mainIsland.length);
    expect(world.nav.walkableCount()).toBeGreaterThan(world.nav.cells.size / 2);
  });

  it('matches raised caps and denies the lowered pond bed', () => {
    const levelHeight = c0.standards.tile.levelHeight;
    const mound = [...world.nav.cells.values()].filter((cell) => cell.tileId === 'mound' && cell.walkable);
    expect(mound.length).toBeGreaterThan(0);
    for (const cell of mound) expect(cell.y, cell.key).toBeCloseTo(levelHeight);
    const bed = world.nav.cellAt(2, 2)!;
    expect(bed.tileId).toBe('pond');
    expect(bed.y).toBeLessThan(-c0.standards.tile.waterDepth);
    expect(bed.terrainWalkable).toBe(false);
  });

  it('identifies the solid collider or policy blocking a navigation cell', () => {
    const solid = new Set(world.layout.colliders.filter((c) => c.kind !== 'terrain').map((c) => c.id));
    const blocked = [...world.nav.cells.values()].filter((c) => c.terrainWalkable && !c.walkable);
    expect(blocked.length).toBeGreaterThan(0);
    // a cell is blocked by a solid object, or sealed as a pocket (a dead end smaller than a surface cell)
    for (const cell of blocked) expect(cell.blockedBy === 'pocket' || solid.has(cell.blockedBy!), `${cell.key} blocked by ${cell.blockedBy}`).toBe(true);
    for (const cell of world.nav.cells.values()) if (cell.walkable) expect(cell.blockedBy).toBeUndefined();
  });

  it('seals pockets smaller than one surface cell and keeps every other region', () => {
    const { nav } = world;
    const pockets = [...nav.cells.values()].filter((c) => c.blockedBy === 'pocket');
    // sealing must be what a creature would feel: no walkable region is left that is smaller than a surface cell
    for (const comp of nav.components()) expect(comp.length, 'region size').toBeGreaterThanOrEqual(nav.sub * nav.sub);
    for (const cell of pockets) {
      expect(cell.terrainWalkable).toBe(true);
      expect(cell.walkable).toBe(false);
    }
  });

  it('runs navigation on sub-cells of the surface grid (standards.tile.navSubdivision)', () => {
    const { nav } = world;
    const std = c0.standards.tile;
    expect(nav.sub).toBe(std.navSubdivision);
    expect(nav.m).toBe(std.cellsPerSide * std.navSubdivision);
    expect(nav.cs).toBeCloseTo(std.size / nav.m, 9);
    // every sub-cell carries the surface code of its parent surface cell
    for (const cell of nav.cells.values()) expect(cell.code).toBe(world.tiles.find((t) => t.id === cell.tileId)!.cells[cell.pr][cell.pc]);
  });

  it('answers height and nearest-walkable queries', () => {
    const cell = mainIsland[0];
    expect(world.nav.heightAt(cell.x, cell.z)).toBeCloseTo(cell.y);
    expect(world.nav.heightAt(1000, 1000)).toBeUndefined();
    const near = world.nav.nearestWalkable(cell.x, cell.z)!;
    expect(near.walkable).toBe(true);
  });

  it('gives every point of interest with a cell a walkable, reachable cell', () => {
    const { pois } = computePois(c0, world.tiles, world.slots, world.nav);
    expect(pois.length).toBeGreaterThan(0);
    const reach = world.nav.reachable(mainIsland[0]);
    const withCell = pois.filter((p) => p.cell);
    expect(withCell.length).toBeGreaterThan(0);
    for (const p of withCell) {
      expect(p.cell!.walkable, p.id).toBe(true);
      expect(reach.has(p.cell!), `${p.id} reachable`).toBe(true);
    }
    expect(new Set(pois.map((p) => p.id)).size, 'POI ids are unique').toBe(pois.length);
  });

  it('keeps the three obstructed forest observations reachable without aiming into the obstruction', () => {
    const { nav, tiles, slots } = world;
    const { pois } = computePois(c0, tiles, slots, nav);
    const reachable = nav.reachable(mainIsland[0]);
    for (const id of ['pines.e.observe', 'meadow_west.nw.observe', 'corner.s.observe']) {
      const point = pois.find((p) => p.id === id)!;
      expect(point, id).toBeDefined();
      expect(reachable.has(point.cell!), id).toBe(true);
      expect([point.x, point.z]).toEqual([point.cell!.x, point.cell!.z]);
    }
  });
});

describe('path finding', () => {
  const rng = new Rng(2024);
  const pairs = Array.from({ length: 25 }, () => [rng.pick(mainIsland), rng.pick(mainIsland)] as const);

  it('finds a legal path between any two cells of the island', () => {
    for (const [a, b] of pairs) {
      const path = world.nav.findPath(a, b);
      expect(path, `${a.key} -> ${b.key}`).not.toBeNull();
      expect(path![0]).toBe(a);
      expect(path![path!.length - 1]).toBe(b);
      for (let i = 1; i < path!.length; i++) {
        const p = path![i - 1], q = path![i];
        const dx = q.gx - p.gx, dz = q.gz - p.gz;
        expect(q.walkable).toBe(true);
        expect(Math.max(Math.abs(dx), Math.abs(dz)), 'one cell at a time').toBe(1);
        expect(Math.abs(q.level - p.level), 'step height').toBeLessThanOrEqual(world.nav.maxStep);
        if (dx !== 0 && dz !== 0) {
          // never cut a corner
          expect(world.nav.get(p.gx + dx, p.gz)!.walkable).toBe(true);
          expect(world.nav.get(p.gx, p.gz + dz)!.walkable).toBe(true);
        }
      }
    }
  });

  it('finds the cheapest path (A* agrees with Dijkstra)', () => {
    for (const [a, b] of pairs) {
      const path = world.nav.findPath(a, b)!;
      expect(pathCost(world.nav, path), `${a.key} -> ${b.key}`).toBeCloseTo(dijkstra(world.nav, a).get(b)!, 9);
    }
  });

  it('handles the trivial and impossible cases', () => {
    const a = mainIsland[0];
    expect(world.nav.findPath(a, a)).toEqual([a]);
    const water = [...world.nav.cells.values()].find((c) => !c.walkable)!;
    expect(world.nav.findPath(a, water)).toBeNull();
    expect(world.nav.findPath(water, a)).toBeNull();
  });

  it('smooths a path into a few waypoints, each one cell away (a move A* already proved legal) or in clear sight', () => {
    const oneCell = world.nav.cs * Math.SQRT2 + 1e-6;
    let shorter = 0;
    for (const [a, b] of pairs.slice(0, 10)) {
      const path = world.nav.findPath(a, b)!;
      const pts = world.nav.smoothPath(path);
      expect(pts.length).toBeLessThanOrEqual(path.length);
      if (pts.length < path.length) shorter++;
      expect(pts[0]).toEqual([a.x, a.y, a.z]);
      expect(pts[pts.length - 1]).toEqual([b.x, b.y, b.z]);
      for (let i = 1; i < pts.length; i++) {
        const [p, q] = [pts[i - 1], pts[i]];
        const adjacent = Math.hypot(p[0] - q[0], p[2] - q[2]) <= oneCell;
        expect(adjacent || world.nav.lineOfSight(p[0], p[2], q[0], q[2]), `waypoint ${i} of ${a.key} -> ${b.key}`).toBe(true);
      }
    }
    expect(shorter, 'smoothing should remove at least some cells').toBeGreaterThan(0);
  });

  it('picks the same random walkable cell for the same seed', () => {
    expect(world.nav.randomWalkable(new Rng(5))!.key).toBe(world.nav.randomWalkable(new Rng(5))!.key);
  });
});

describe('connectivity follows the tile standard', () => {
  it('splits into islands when tiles do not touch, and joins when they do', () => {
    expect(build(withTiles([{ x: 0 }, { x: 2 }])).nav.components()).toHaveLength(2);
    const joined = build(withTiles([{ x: 0 }, { x: 1 }, { x: 2 }])).nav;
    expect(joined.components()).toHaveLength(1);
    expect(joined.walkableCount()).toBe(3 * joined.m * joined.m);
  });

  it('lets a creature climb a step but not a cliff', () => {
    const max = c0.standards.tile.maxStepLevels;
    expect(build(withTiles([{}, { level: max }])).nav.components()).toHaveLength(1);
    expect(build(withTiles([{}, { level: max + 1 }])).nav.components()).toHaveLength(2);
  });

  it('keeps a pond closed: its water is never part of the walkable area', () => {
    const { nav, layout } = build(withTiles([{ type: 'meadow' }, { type: 'pond', x: 1 }]));
    const water = [...nav.cells.values()].filter((c) => layout.sample(c.x, c.z)?.water);
    expect(water.length).toBeGreaterThan(0);
    expect(water.every((c) => !c.walkable)).toBe(true);
    expect(nav.components()).toHaveLength(1);
  });
});
