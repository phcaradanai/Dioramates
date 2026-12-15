/**
 * Creature bend field for grass and flowers: a coarse grid of damped springs, not a body per blade.
 * Every pusher (a creature) drags a leaning target into the cells around it; the cells chase that target and, once
 * it has gone, spring back upright with a single soft overshoot. The shader reads the grid as a texture
 * (`uBend`), so any number of blades share one lookup. Pure: no three.js; the renderer owns the texture upload.
 *
 * Cost: at most `window`² cells (64² by default), stepped at a fixed rate, and only while something is bent or pushing.
 */
import type { GrassDefT } from './envSchema.ts';

export interface Pusher {
  x: number;
  z: number;
  radius: number;
  /** Bend target at the pusher, 0..1 of the maximum lean. */
  strength: number;
  /** Velocity (m/s): while walking the lean follows the movement direction instead of radiating out. */
  vx: number;
  vz: number;
  /** 0..1 blend from radial parting (standing) to movement direction (walking). */
  move: number;
}

export const makePusher = (): Pusher => ({ x: 0, z: 0, radius: 0.25, strength: 0, vx: 0, vz: 0, move: 0 });

/** Below this energy a cell is considered at rest (and snapped to exactly upright). */
const REST = 1e-3;
const MAX_STEPS = 4;

export class BendField {
  cols = 1;
  rows = 1;
  x0 = 0;
  z0 = 0;
  cell = 0.125;
  /** RGBA8, rg = bend × 0.5 + 0.5 (128 = upright). Row r is z0 + r × cell. */
  data = new Uint8Array(4);
  private bx = new Float32Array(1);
  private bz = new Float32Array(1);
  private vx = new Float32Array(1);
  private vz = new Float32Array(1);
  /** Sim time of the last substep (advances only as substeps run, so a stall does not age the field). */
  private now = 0;
  /** Per cell: `now` when a pusher last touched it, so a wake holds its shape after the pusher has gone. */
  private touched = new Float32Array(1);
  private acc = 0;
  private live = false;
  /** Rows and columns that may hold motion: [r0, r1, c0, c1] inclusive; r0 > r1 = nothing. */
  private box = [1, 0, 1, 0];

  private cfg: GrassDefT['spring'];

  constructor(cfg: GrassDefT['spring']) {
    this.cfg = cfg;
    this.clearData();
  }

  configure(cfg: GrassDefT['spring']): void {
    this.cfg = cfg;
  }

  /** Cover the rectangle [minX, maxX] × [minZ, maxZ]. Grows the cell size rather than the grid past `window` cells. */
  setBounds(minX: number, minZ: number, maxX: number, maxZ: number): void {
    const { window, cellM } = this.cfg;
    const cell = Math.max(cellM, Math.max(maxX - minX, maxZ - minZ) / window);
    const cols = Math.max(1, Math.min(window, Math.ceil((maxX - minX) / cell)));
    const rows = Math.max(1, Math.min(window, Math.ceil((maxZ - minZ) / cell)));
    this.x0 = minX;
    this.z0 = minZ;
    this.cell = cell;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.bx = new Float32Array(n);
    this.bz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.touched = new Float32Array(n);
    this.data = new Uint8Array(n * 4);
    this.clearData();
    this.box = [1, 0, 1, 0];
    this.acc = 0;
    this.live = false;
  }

  /** Whether the texture needs another upload since the last `step` that returned true. */
  get active(): boolean {
    return this.live;
  }

  /** Bend vector at a world position (nearest cell), for tests and CPU-side readers. */
  sample(x: number, z: number, out: { x: number; z: number }): void {
    const c = Math.min(this.cols - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)));
    const r = Math.min(this.rows - 1, Math.max(0, Math.floor((z - this.z0) / this.cell)));
    out.x = this.bx[r * this.cols + c];
    out.z = this.bz[r * this.cols + c];
  }

  /**
   * Advance by `dt` seconds with fixed substeps of 1 / hz. Returns true when `data` changed and should be re-uploaded.
   * `pushers[0..count)` are applied every substep.
   */
  step(dt: number, pushers: readonly Pusher[], count: number): boolean {
    const h = 1 / this.cfg.hz;
    this.acc = Math.min(this.acc + dt, h * MAX_STEPS);
    let changed = false;
    while (this.acc >= h) {
      this.acc -= h;
      if (this.substep(h, pushers, count)) changed = true;
    }
    if (changed) this.encode();
    return changed;
  }

  private substep(h: number, pushers: readonly Pusher[], count: number): boolean {
    const { k, c: damping, holdS, holdRate } = this.cfg;
    const { cols, rows, cell, bx, bz, vx, vz } = this;
    this.now += h;
    let [r0, r1, c0, c1] = this.box;
    // pushers lean their neighbourhood: a spring force toward the pushed target, so the lean builds smoothly
    for (let p = 0; p < count; p++) {
      const s = pushers[p];
      if (s.strength <= 0) continue;
      const pc0 = Math.max(0, Math.floor((s.x - s.radius - this.x0) / cell));
      const pc1 = Math.min(cols - 1, Math.floor((s.x + s.radius - this.x0) / cell));
      const pr0 = Math.max(0, Math.floor((s.z - s.radius - this.z0) / cell));
      const pr1 = Math.min(rows - 1, Math.floor((s.z + s.radius - this.z0) / cell));
      if (pc0 > pc1 || pr0 > pr1) continue;
      if (r0 > r1) [r0, r1, c0, c1] = [pr0, pr1, pc0, pc1];
      else [r0, r1, c0, c1] = [Math.min(r0, pr0), Math.max(r1, pr1), Math.min(c0, pc0), Math.max(c1, pc1)];
      const inner = s.radius * 0.35;
      for (let r = pr0; r <= pr1; r++) {
        const dz = this.z0 + (r + 0.5) * cell - s.z;
        for (let cc = pc0; cc <= pc1; cc++) {
          const dx = this.x0 + (cc + 0.5) * cell - s.x;
          const d = Math.hypot(dx, dz);
          if (d >= s.radius) continue;
          const t = Math.min(1, Math.max(0, (d - inner) / (s.radius - inner)));
          const fall = 1 - t * t * (3 - 2 * t);
          // leaning direction: away from a standing body (a gentle parting), blended towards the
          // movement direction while it walks, so the wake runs along the path instead of radiating out
          const inv = 1 / Math.max(d, 1e-4);
          let lx = dx * inv;
          let lz = dz * inv;
          if (s.move > 0) {
            const vl = Math.hypot(s.vx, s.vz);
            if (vl > 1e-6) {
              lx = lx * (1 - s.move) + (s.vx / vl) * s.move;
              lz = lz * (1 - s.move) + (s.vz / vl) * s.move;
              const ll = Math.hypot(lx, lz);
              lx /= ll;
              lz /= ll;
            }
          }
          const push = s.strength * fall * Math.min(1, d / (s.radius * 0.25));
          const i = r * cols + cc;
          vx[i] += h * k * lx * push;
          vz[i] += h * k * lz * push;
          this.touched[i] = this.now;
        }
      }
    }
    if (r0 > r1) return false;
    // damped spring on every cell that may hold motion
    let n0 = rows, n1 = -1, m0 = cols, m1 = -1;
    for (let r = r0; r <= r1; r++) {
      for (let cc = c0; cc <= c1; cc++) {
        const i = r * cols + cc;
        // a cell a pusher just left keeps most of its bend for `holdS`: the spring stiffness alone is throttled,
        // so position and velocity stay continuous through the release (no pop, no jitter)
        const hold = this.now - this.touched[i] < holdS ? holdRate : 1;
        vx[i] += h * (-k * hold * bx[i] - damping * vx[i]);
        vz[i] += h * (-k * hold * bz[i] - damping * vz[i]);
        bx[i] += h * vx[i];
        bz[i] += h * vz[i];
        if (Math.abs(bx[i]) + Math.abs(bz[i]) + (Math.abs(vx[i]) + Math.abs(vz[i])) * 0.2 < REST) {
          bx[i] = bz[i] = vx[i] = vz[i] = 0;
        } else {
          if (r < n0) n0 = r;
          if (r > n1) n1 = r;
          if (cc < m0) m0 = cc;
          if (cc > m1) m1 = cc;
        }
      }
    }
    const wasLive = this.live;
    this.live = n1 >= 0;
    // keep a one-cell skirt so a pusher's next substep never reaches outside the box
    this.box = n1 >= 0 ? [Math.max(0, n0 - 1), Math.min(rows - 1, n1 + 1), Math.max(0, m0 - 1), Math.min(cols - 1, m1 + 1)] : [1, 0, 1, 0];
    return this.live || wasLive;
  }

  private encode(): void {
    const { cols, rows, bx, bz, data } = this;
    const n = cols * rows;
    for (let i = 0; i < n; i++) {
      data[i * 4] = Math.round(128 + 127 * Math.max(-1, Math.min(1, bx[i])));
      data[i * 4 + 1] = Math.round(128 + 127 * Math.max(-1, Math.min(1, bz[i])));
    }
  }

  private clearData(): void {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = 128;
      this.data[i + 1] = 128;
      this.data[i + 2] = 0;
      this.data[i + 3] = 255;
    }
  }
}
