/**
 * Snow carried by canopies, bushes and flower patches (P03 WP4, "object-local accumulation").
 *
 * Every plant that can hold snow is a source with a load 0..1. Snowfall fills the load, a thaw melts it, a gust or a bump
 * releases a share of it. The loads are written into a coarse top-down grid (RGBA8, one disc per source) that the shared
 * material samples by world position, so a crown's snow follows the crown's own shape and retreats where it was shaken off,
 * while everything else keeps the exposed-object mantle. Pure: no three.js; the renderer owns the texture upload.
 *
 *   r = load × radial falloff     g = 255 inside a source (the shader then trusts r instead of the global mantle)
 *   b = base height / FOLIAGE_Y_SCALE × 255     a = top height / FOLIAGE_Y_SCALE × 255
 *
 * Cost: a source stamps at most (2r / cell)² cells and only while a load changed, at most REBUILD_HZ times a second.
 */
import type { FoliageT } from './envSchema.ts';

/** Heights in the grid's b and a channels are stored in units of 1 / 255 of this many metres. */
export const FOLIAGE_Y_SCALE = 8;
export const REBUILD_HZ = 10;
/** The load a source centre keeps at its rim: a crown is a little thinner toward its edge. */
const RIM = 0.45;
const ONE = 1 / 255;

export interface FoliageSource {
  x: number;
  z: number;
  /** Plan radius (m) of the crown. */
  radius: number;
  /** Lowest and highest point (m) of the part of the plant that can carry snow. */
  base: number;
  top: number;
  /** The most snow this plant can hold, 0..1 (a flower holds less than a crown). */
  capacity: number;
}

export class FoliageSnow {
  cols = 1;
  rows = 1;
  x0 = 0;
  z0 = 0;
  cell = 0.1;
  /** RGBA8, row r is z0 + r × cell. */
  data = new Uint8Array(4);
  sources: FoliageSource[] = [];
  /** Snow held by each source, 0..1. */
  load = new Float32Array(0);
  /** Revision of `data`: the renderer re-uploads when it changes. */
  revision = 0;
  private wait = new Float32Array(0);
  private stamped = new Float32Array(0);
  private acc = 0;
  private dirty = false;
  private cfg: FoliageT;

  constructor(cfg: FoliageT) {
    this.cfg = cfg;
  }

  configure(cfg: FoliageT): void {
    this.cfg = cfg;
  }

  /** Cover [minX, maxX] × [minZ, maxZ]; the cell grows rather than the grid passing `window` cells. */
  setBounds(minX: number, minZ: number, maxX: number, maxZ: number): void {
    const { cellM, window } = this.cfg.grid;
    const cell = Math.max(cellM, Math.max(maxX - minX, maxZ - minZ) / window);
    this.cols = Math.max(1, Math.min(window, Math.ceil((maxX - minX) / cell)));
    this.rows = Math.max(1, Math.min(window, Math.ceil((maxZ - minZ) / cell)));
    this.x0 = minX;
    this.z0 = minZ;
    this.cell = cell;
    this.data = new Uint8Array(this.cols * this.rows * 4);
    this.rebuild();
  }

  /** Replace the sources. A source that stays where it was keeps its load (a rebuilt scene does not melt its snow). */
  setSources(next: readonly FoliageSource[]): void {
    const old = this.sources, oldLoad = this.load;
    this.sources = next.map((s) => ({ ...s }));
    this.load = new Float32Array(next.length);
    this.wait = new Float32Array(next.length);
    this.stamped = new Float32Array(next.length).fill(-1);
    for (let i = 0; i < next.length; i++) {
      const j = old.findIndex((o) => Math.abs(o.x - next[i].x) < 1e-3 && Math.abs(o.z - next[i].z) < 1e-3);
      if (j >= 0) this.load[i] = Math.min(oldLoad[j], next[i].capacity);
    }
    this.rebuild();
  }

  /** Snow held by anything, which tells a caller whether stepping is worth it. */
  get holding(): boolean {
    for (let i = 0; i < this.load.length; i++) if (this.load[i] > 0) return true;
    return false;
  }

  /** Fill sources toward `snow` (0..1 snowfall), melt them toward `warm` (0..1.5 of the authored melt). True when `data` was rebuilt. */
  step(dt: number, snow: number, warm = 1): boolean {
    const c = this.cfg.snow;
    for (let i = 0; i < this.load.length; i++) {
      if (this.wait[i] > 0) this.wait[i] = Math.max(0, this.wait[i] - dt);
      const cap = this.sources[i].capacity;
      const was = this.load[i];
      const gain = c.loadRate * snow * (cap - was);
      const loss = c.meltRate * warm * (1 - snow) * cap;
      this.load[i] = Math.min(cap, Math.max(0, was + (gain - loss) * dt));
      if (Math.abs(this.load[i] - this.stamped[i]) > ONE) this.dirty = true;
    }
    this.acc += dt;
    if (!this.dirty || this.acc < 1 / REBUILD_HZ) return false;
    this.acc = 0;
    this.rebuild();
    return true;
  }

  /**
   * Drop `fraction` of source `i`'s load. Nothing happens below `minLoad` or while the crown is still settling from its last
   * release. Returns the released mass (0..1); the local mask retreats at the next rebuild.
   */
  release(i: number, fraction: number): number {
    const c = this.cfg.snow;
    const was = this.load[i];
    if (!(was >= c.minLoad) || this.wait[i] > 0) return 0;
    const mass = was * Math.min(1, Math.max(0, fraction));
    this.load[i] = was - mass;
    this.wait[i] = c.cooldown;
    this.dirty = true;
    return mass;
  }

  /** Write every source into `data`. */
  rebuild(): void {
    const d = this.data, { cols, rows, x0, z0, cell } = this;
    d.fill(0);
    for (let i = 0; i < this.sources.length; i++) {
      const s = this.sources[i];
      this.stamped[i] = this.load[i];
      const r2 = s.radius * s.radius;
      const c0 = Math.max(0, Math.floor((s.x - s.radius - x0) / cell)), c1 = Math.min(cols - 1, Math.floor((s.x + s.radius - x0) / cell));
      const r0 = Math.max(0, Math.floor((s.z - s.radius - z0) / cell)), r1 = Math.min(rows - 1, Math.floor((s.z + s.radius - z0) / cell));
      const base = Math.round(Math.min(1, Math.max(0, s.base / FOLIAGE_Y_SCALE)) * 255);
      const top = Math.round(Math.min(1, Math.max(0, s.top / FOLIAGE_Y_SCALE)) * 255);
      for (let r = r0; r <= r1; r++) {
        const dz = z0 + (r + 0.5) * cell - s.z;
        for (let c = c0; c <= c1; c++) {
          const dx = x0 + (c + 0.5) * cell - s.x;
          const q = (dx * dx + dz * dz) / r2;
          if (q > 1) continue;
          const o = (r * cols + c) * 4;
          const value = Math.round(255 * this.load[i] * (1 - (1 - RIM) * q));
          if (d[o + 1] && d[o] >= value) continue; // a neighbouring crown with more snow keeps the cell
          d[o] = value;
          d[o + 1] = 255;
          d[o + 2] = base;
          d[o + 3] = top;
        }
      }
    }
    this.dirty = false;
    this.revision++;
  }

  /** Decoded snow load (0..1) at a world position: what the shader reads. 0 outside every source. */
  loadAt(x: number, z: number): number {
    const c = Math.floor((x - this.x0) / this.cell), r = Math.floor((z - this.z0) / this.cell);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return 0;
    return this.data[(r * this.cols + c) * 4] * ONE;
  }

  /** Index of the source whose disc holds (x, z), or -1. */
  sourceAt(x: number, z: number): number {
    let best = -1, bestQ = 1;
    for (let i = 0; i < this.sources.length; i++) {
      const s = this.sources[i];
      const q = ((x - s.x) ** 2 + (z - s.z) ** 2) / (s.radius * s.radius);
      if (q <= bestQ) { bestQ = q; best = i; }
    }
    return best;
  }
}
