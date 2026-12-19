/**
 * Navigation over the modular tile grid (pure logic, shared by runtime, Studio overlays, validator and tests).
 * Cells come from each tile's rotated surface grid; walkability and ground heights come from the
 * physical layout (bank shelves, pond beds, boundary walls), so navigation and physics agree.
 */
import type { Content } from './schema.ts';
import { type ResolvedTile, type ResolvedSlot, cellCenterLocal, waterRect } from './tiles.ts';
import { Rng } from './rng.ts';
import { buildPhysicalLayout, physicalMotion, type PhysicalLayout } from './physical.ts';

export interface NavCell {
  key: string;
  gx: number;
  gz: number;
  tileId: string;
  /** Navigation sub-cell column and row inside its tile (0 .. NavGrid.m - 1) */
  c: number;
  r: number;
  /** The surface cell this sub-cell belongs to (0 .. cellsPerSide - 1) */
  pc: number;
  pr: number;
  /** Surface code of the parent surface cell */
  code: string;
  terrainWalkable: boolean;
  walkable: boolean;
  cost: number;
  level: number;
  x: number;
  y: number;
  z: number;
  blockedBy?: string;
  tight?: boolean;
}

export interface Poi {
  id: string;
  kind: 'anchor' | 'pond';
  tags: string[];
  x: number;
  y: number;
  z: number;
  /** three.js yaw the creature should face when using this POI */
  facing: number;
  tileId: string;
  objectKey?: string;
  objectId?: string;
  /** World position of what to look at (object origin or water). */
  focus: [number, number, number];
  cell?: NavCell;
}

const ck = (gx: number, gz: number) => `${gx},${gz}`;
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class NavGrid {
  readonly cells = new Map<string, NavCell>();
  /** Navigation cell size (m): the surface cell size divided by the navigation subdivision */
  readonly cs: number;
  /** Surface cells per tile edge */
  readonly n: number;
  /** Navigation sub-cells per surface cell, per axis (standards.tile.navSubdivision) */
  readonly sub: number;
  /** Navigation cells per tile edge (n x sub) */
  readonly m: number;
  readonly size: number;
  readonly levelHeight: number;
  readonly maxStep: number;
  /** Total blocking radius (m): capsule radius + standards.tile.physicalClearance (a legacy navClearance total for old files) */
  readonly clearance: number;

  /**
   * Prefer full coat clearance. On a tight layout, use physical clearance and
   * make a narrow cell cost more than a detour across the whole grid. Keep
   * authored connectivity for bridges where even capsule discretisation splits
   * the graph. Rapier still sweeps the actual family shape on every substep.
   */
  static forBody(
    content: Content, tiles: ResolvedTile[], slots: ResolvedSlot[], layout: PhysicalLayout,
    base: NavGrid, shape: { radius: number; height: number; bodyRadius?: number },
  ): NavGrid {
    const wide = new NavGrid(content, tiles, slots, layout, shape);
    const connected = (grid: NavGrid) => {
      const start = Array.from(grid.cells.values()).find(cell => cell.walkable);
      return start && grid.reachable(start).size === grid.walkableCount();
    };
    if (connected(wide)) return wide;
    const capsule = new NavGrid(content, tiles, slots, layout, {
      radius: Math.min(shape.radius, shape.height / 2), height: shape.height,
    });
    const grid = connected(capsule) ? capsule : new NavGrid(content, tiles, slots, layout);
    for (const cell of grid.cells.values()) {
      if (!cell.walkable || wide.cells.get(cell.key)?.walkable) continue;
      cell.tight = true;
      cell.cost += base.cells.size;
    }
    return grid;
  }

  constructor(
    content: Pick<Content, 'standards' | 'tiles' | 'objects' | 'creature'>,
    tiles: ResolvedTile[],
    slots: ResolvedSlot[],
    layout: PhysicalLayout = buildPhysicalLayout(content, tiles, slots),
    capsule?: { radius: number; height: number; bodyRadius?: number },
  ) {
    const std = content.standards;
    this.n = std.tile.cellsPerSide;
    this.sub = std.tile.navSubdivision ?? 1;
    this.m = this.n * this.sub;
    this.size = std.tile.size;
    this.cs = this.size / this.m;
    this.levelHeight = std.tile.levelHeight;
    this.maxStep = std.tile.maxStepLevels;
    // One clearance knob: the creature capsule plus standards.tile.physicalClearance. Old canonical
    // files that predate physicalClearance keep their former navClearance, read as a conservative
    // TOTAL blocking radius — never smaller than the capsule itself.
    const motion = capsule ?? physicalMotion(content);
    this.clearance = std.tile.physicalClearance !== undefined
      ? motion.radius + std.tile.physicalClearance
      : Math.max(std.tile.navClearance ?? 0.175, motion.radius);
    for (const t of tiles) {
      for (let r = 0; r < this.m; r++) {
        for (let c = 0; c < this.m; c++) {
          const pc = Math.floor(c / this.sub), pr = Math.floor(r / this.sub);
          const code = t.cells[pr][pc];
          const surf = content.tiles.surfaces[code];
          const lx = -this.size / 2 + (c + 0.5) * this.cs;
          const lz = -this.size / 2 + (r + 0.5) * this.cs;
          const gx = t.placement.x * this.m + c;
          const gz = t.placement.z * this.m + r;
          // walkability and ground height come from the physical layout: the bank shelf, the pond
          // bed, walkable bridge decks and boundary walls are part of navigation, not just physics
          const s = layout.sample(t.origin[0] + lx, t.origin[2] + lz)!;
          const effCode = s.walkable && !s.water && code === 'w' ? s.code : code;
          const effSurf = content.tiles.surfaces[effCode];
          this.cells.set(ck(gx, gz), {
            key: ck(gx, gz), gx, gz, tileId: t.id, c, r, pc, pr, code: effCode,
            terrainWalkable: !!effSurf?.walkable, walkable: s.walkable, cost: effSurf?.cost ?? 1, level: t.level,
            x: t.origin[0] + lx, y: s.y, z: t.origin[2] + lz,
          });
        }
      }
    }
    // Objects and boundary walls block cells whose centre stands within the blocking radius of
    // their shape — but only when the collider's height range overlaps the capsule standing on
    // that cell: a high branch is a roof to walk under (whatever tile it stands on), and a cell
    // atop a cliff never meets the face below it. Terrain colliders never block: they are the
    // ground itself — a raised neighbouring cap is a step, not an obstacle, and the level crossing
    // is judged by the tile level rule below.
    // Clearance for the wider rendered body applies to solid props. Keep authored
    // shoreline and terrain clearance so a wider coat does not close a bridge.
    const bodyGap = Math.max(0, (capsule?.bodyRadius ?? motion.radius) - motion.radius);
    for (const col of layout.colliders) {
      if (col.kind === 'terrain') continue;
      const half = (col.shape === 'cylinder' ? col.height : col.size[1]) / 2;
      const lo = col.center[1] - half, hi = col.center[1] + half;
      const cos = Math.cos(col.yaw), sin = Math.sin(col.yaw);
      for (const cell of this.cells.values()) {
        if (!cell.walkable) continue;
        if (lo >= cell.y + motion.height || hi <= cell.y) continue;
        const dx = cell.x - col.center[0], dz = cell.z - col.center[2];
        const d = col.shape === 'cylinder'
          ? Math.hypot(dx, dz) - col.radius
          : Math.hypot(
              Math.max(Math.abs(dx * cos - dz * sin) - col.size[0] / 2, 0),
              Math.max(Math.abs(dx * sin + dz * cos) - col.size[2] / 2, 0),
            );
        if (d < this.clearance + (col.kind === 'object' ? bodyGap : 0)) {
          cell.walkable = false;
          cell.blockedBy = col.id;
        }
      }
    }
    // Pockets: a walkable region smaller than one surface cell cannot hold a creature. Seal it, so nothing spawns,
    // teleports or paths into a dead end (a corner between a trunk and the edge of the world, say).
    const minRegion = this.sub * this.sub;
    if (minRegion > 1) {
      for (const comp of this.components()) {
        if (comp.length >= minRegion) continue;
        for (const cell of comp) {
          cell.walkable = false;
          cell.blockedBy = 'pocket';
        }
      }
    }
  }

  get(gx: number, gz: number): NavCell | undefined {
    return this.cells.get(ck(gx, gz));
  }

  /** World → cell (any cell, walkable or not). */
  cellAt(x: number, z: number): NavCell | undefined {
    const gx = Math.floor((x + this.size / 2) / this.cs);
    const gz = Math.floor((z + this.size / 2) / this.cs);
    return this.get(gx, gz);
  }

  nearestWalkable(x: number, z: number, maxDist = 3): NavCell | undefined {
    let best: NavCell | undefined;
    let bd = maxDist * maxDist;
    for (const c of this.cells.values()) {
      if (!c.walkable) continue;
      const d = (c.x - x) ** 2 + (c.z - z) ** 2;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  /** Ground height (cap top) at a world point; undefined off the diorama. */
  heightAt(x: number, z: number): number | undefined {
    return this.cellAt(x, z)?.y;
  }

  neighbors(cell: NavCell): { cell: NavCell; cost: number }[] {
    const out: { cell: NavCell; cost: number }[] = [];
    for (const [dx, dz] of DIRS) {
      const nb = this.get(cell.gx + dx, cell.gz + dz);
      if (!nb || !nb.walkable) continue;
      if (Math.abs(nb.level - cell.level) > this.maxStep) continue;
      if (dx !== 0 && dz !== 0) {
        // no corner cutting
        const a = this.get(cell.gx + dx, cell.gz), b = this.get(cell.gx, cell.gz + dz);
        if (!a?.walkable || !b?.walkable) continue;
        if (Math.abs(a.level - cell.level) > 0 || Math.abs(b.level - cell.level) > 0) continue;
      }
      const dist = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
      const step = Math.abs(nb.level - cell.level) * 0.6;
      out.push({ cell: nb, cost: dist * (cell.cost + nb.cost) * 0.5 + step });
    }
    return out;
  }

  findPath(from: NavCell, to: NavCell): NavCell[] | null {
    if (!from.walkable || !to.walkable) return null;
    if (from === to) return [from];
    const g = new Map<NavCell, number>([[from, 0]]);
    const came = new Map<NavCell, NavCell>();
    const h = (c: NavCell) => Math.hypot(c.gx - to.gx, c.gz - to.gz) * 0.75;
    const heap = new MinHeap<NavCell>();
    heap.push(from, h(from));
    const closed = new Set<NavCell>();
    while (heap.size) {
      const cur = heap.pop()!;
      if (cur === to) {
        const path = [cur];
        let p = cur;
        while (came.has(p)) { p = came.get(p)!; path.push(p); }
        return path.reverse();
      }
      if (closed.has(cur)) continue;
      closed.add(cur);
      for (const { cell, cost } of this.neighbors(cur)) {
        const ng = g.get(cur)! + cost;
        if (ng < (g.get(cell) ?? Infinity)) {
          g.set(cell, ng);
          came.set(cell, cur);
          heap.push(cell, ng + h(cell));
        }
      }
    }
    return null;
  }

  reachable(from: NavCell): Set<NavCell> {
    const seen = new Set<NavCell>([from]);
    const stack = [from];
    while (stack.length) {
      const c = stack.pop()!;
      for (const { cell } of this.neighbors(c)) if (!seen.has(cell)) { seen.add(cell); stack.push(cell); }
    }
    return seen;
  }

  /** Connected components of walkable cells, largest first. */
  components(): NavCell[][] {
    const seen = new Set<NavCell>();
    const comps: NavCell[][] = [];
    for (const c of this.cells.values()) {
      if (!c.walkable || seen.has(c)) continue;
      const comp = [...this.reachable(c)];
      comp.forEach((x) => seen.add(x));
      comps.push(comp);
    }
    return comps.sort((a, b) => b.length - a.length);
  }

  /** Walkable straight segment with lateral clearance and no level changes > maxStep. */
  lineOfSight(ax: number, az: number, bx: number, bz: number, clearance = 0.16): boolean {
    const len = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.ceil(len / (this.cs * 0.25)));
    const px = -(bz - az) / (len || 1), pz = (bx - ax) / (len || 1);
    let lastLevel: number | undefined;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const o of [0, clearance, -clearance]) {
        const c = this.cellAt(x + px * o, z + pz * o);
        if (!c || !c.walkable || c.tight) return false;
        if (o === 0) {
          if (lastLevel !== undefined && c.level !== lastLevel) return false; // keep steps on cell centres
          lastLevel = c.level;
        }
      }
    }
    return true;
  }

  /** String-pull a cell path into a short list of world waypoints. */
  smoothPath(path: NavCell[], start?: [number, number]): [number, number, number][] {
    if (!path.length) return [];
    const pts: [number, number, number][] = path.map((c) => [c.x, c.y, c.z]);
    if (start) pts[0] = [start[0], path[0].y, start[1]];
    const out: [number, number, number][] = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.lineOfSight(pts[i][0], pts[i][2], pts[j][0], pts[j][2])) j--;
      out.push(pts[j]);
      i = j;
    }
    return out;
  }

  randomWalkable(rng: Rng, near?: { x: number; z: number; radius: number; from?: NavCell }): NavCell | undefined {
    let pool = [...this.cells.values()].filter((c) => c.walkable);
    if (near) pool = pool.filter((c) => Math.hypot(c.x - near.x, c.z - near.z) <= near.radius);
    if (near?.from) {
      const reach = this.reachable(near.from);
      pool = pool.filter((c) => reach.has(c));
    }
    return pool.length ? rng.pick(pool) : undefined;
  }

  walkableCount(): number {
    let n = 0;
    for (const c of this.cells.values()) if (c.walkable) n++;
    return n;
  }
}

/** Points of interest: object anchors (rotated with the object) and pond-edge play spots. */
export function computePois(
  content: Pick<Content, 'standards' | 'objects'>,
  tiles: ResolvedTile[],
  slots: ResolvedSlot[],
  nav: NavGrid,
): { pois: Poi[]; issues: string[] } {
  const pois: Poi[] = [];
  const issues: string[] = [];
  for (const s of slots) {
    const obj = content.objects.objects[s.fill.object];
    if (!obj?.anchors) continue;
    for (const [aid, a] of Object.entries(obj.anchors)) {
      const ax = a.pos[0] * s.scale, ay = a.pos[1] * s.scale, az = a.pos[2] * s.scale;
      const x = s.pos[0] + ax * Math.cos(s.yaw) + az * Math.sin(s.yaw);
      const z = s.pos[2] - ax * Math.sin(s.yaw) + az * Math.cos(s.yaw);
      const facing = s.yaw + (a.facing * Math.PI) / 180;
      const poi: Poi = {
        id: `${s.tileId}.${s.slotId}.${aid}`, kind: 'anchor', tags: a.tags, x, y: s.pos[1] + ay, z, facing,
        tileId: s.tileId, objectKey: `${s.tileId}.${s.slotId}`, objectId: s.fill.object, focus: [s.pos[0], s.pos[1] + obj.height * 0.4 * s.scale, s.pos[2]],
      };
      if (!a.tags.includes('perch') && !a.tags.includes('lily')) {
        let cell = nav.cellAt(x, z);
        if (!cell?.walkable) {
          // Allow one parent surface cell plus the capsule clearance to approach a blocked marker.
          // Use the safe cell centre, not a midpoint that can put the destination back inside the prop.
          const alt = nav.nearestWalkable(x, z, nav.cs * nav.sub + nav.clearance);
          if (!alt) { issues.push(`anchor ${poi.id} has no walkable cell nearby`); continue; }
          cell = alt;
          poi.x = alt.x; poi.z = alt.z;
        }
        poi.cell = cell;
        poi.y = cell.y;
      }
      pois.push(poi);
    }
  }
  // Pond play spots: one per surface cell that touches water, on the navigation sub-cell facing the water.
  for (const t of tiles) {
    const wr = waterRect(t.cells);
    if (!wr) continue;
    for (let r = 0; r < t.cells.length; r++) {
      for (let c = 0; c < t.cells.length; c++) {
        if (t.cells[r][c] === 'w') continue;
        const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dc, dr]) => t.cells[r + dr]?.[c + dc] === 'w');
        if (!touches) continue;
        const [dc, dr] = touches;
        const [lx, lz] = cellCenterLocal(c, r, content.standards);
        const surfaceCell = nav.size / nav.n;
        let cell = nav.cellAt(t.origin[0] + lx + dc * surfaceCell * 0.25, t.origin[2] + lz + dr * surfaceCell * 0.25);
        if (!cell?.walkable) cell = nav.nearestWalkable(t.origin[0] + lx, t.origin[2] + lz, surfaceCell);
        if (!cell?.walkable || cell.tileId !== t.id) continue;
        const facing = Math.atan2(dc, dr); // three.js yaw facing +X for dc=1
        const fx = cell.x + dc * nav.cs * 0.9, fz = cell.z + dr * nav.cs * 0.9;
        pois.push({
          id: `${t.id}.pond.${c}${r}`, kind: 'pond', tags: ['pond', 'play'],
          x: cell.x + dc * nav.cs * 0.12, y: cell.y, z: cell.z + dr * nav.cs * 0.12, facing,
          tileId: t.id, focus: [fx, cell.y - content.standards.tile.waterDepth, fz], cell,
        });
      }
    }
  }
  return { pois, issues };
}

class MinHeap<T> {
  private items: { v: T; p: number }[] = [];
  get size() { return this.items.length; }
  push(v: T, p: number) {
    const a = this.items;
    a.push({ v, p });
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (a[parent].p <= a[i].p) break;
      [a[parent], a[i]] = [a[i], a[parent]];
      i = parent;
    }
  }
  pop(): T | undefined {
    const a = this.items;
    if (!a.length) return undefined;
    const top = a[0].v;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l].p < a[m].p) m = l;
        if (r < a.length && a[r].p < a[m].p) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}
