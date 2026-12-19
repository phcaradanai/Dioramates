/**
 * Falling and resting litter (P03 WP4): when a source lets go of leaves or petals, when a gust lifts settled litter off the
 * ground, and how snow shaken off a crown reaches the ground. Everything works on the existing surface channels
 * (`SurfaceState` leaf / petal / snow) and the particle pools' caps: no per-leaf bodies and no state of its own beyond a few
 * counters.
 */
import type { LeafLitterT } from './envSchema.ts';
import { CHANNEL, type SurfaceCell, type SurfaceState } from './surfaces.ts';

/** Leaves a source lets go of per second while its gust burst lasts. */
const BURST_RATE = 6;

/**
 * Per-source gust trigger: the first time the local gust passes `detachThreshold` the source lets go of a burst of
 * leaves (or petals), spread over about a second; it re-arms once the gust has died down to half the threshold.
 */
export class GustBurst {
  private armed = new Uint8Array(0);
  private pending = new Float32Array(0);
  private frac = new Float32Array(0);

  resize(n: number): void {
    this.armed = new Uint8Array(n).fill(1);
    this.pending = new Float32Array(n);
    this.frac = new Float32Array(n);
  }

  /** Particles source `i` releases this tick. `scale` is the source's share (season, quality), `jitter` 0..1 varies the burst. */
  step(i: number, gust: number, dt: number, cfg: Pick<LeafLitterT, 'detachThreshold' | 'detachBurst'>, scale: number, jitter: number): number {
    if (this.armed[i]) {
      if (gust >= cfg.detachThreshold) {
        this.armed[i] = 0;
        this.pending[i] = Math.round(cfg.detachBurst * scale * (0.6 + 0.8 * jitter));
      }
    } else if (gust < cfg.detachThreshold * 0.5) this.armed[i] = 1;
    if (this.pending[i] <= 0) return 0;
    this.frac[i] += dt * BURST_RATE;
    const n = Math.min(this.pending[i], Math.floor(this.frac[i]));
    this.frac[i] -= n;
    this.pending[i] -= n;
    return n;
  }
}

/** Take `amount` of a cell's leaf or petal cover (clamped to what is there); returns what was taken and tells the surface it changed. */
export function takeLitter(surface: SurfaceState, cell: SurfaceCell, kind: 'leaf' | 'petal', amount: number): number {
  const d = surface.data, i = cell.index + CHANNEL[kind];
  const taken = Math.min(d[i], Math.max(0, amount));
  if (taken <= 0) return 0;
  d[i] -= taken;
  // the surface's own change protocol (revision, active) is private to it; re-seeding the leaf channel with its current value runs it
  surface.seed('leaves', cell.x, cell.z, d[cell.index + CHANNEL.leaf]);
  return taken;
}

/** Add `amount` of snow to the ground cell under (x, z), up to a full cell. False over water or off the ground. */
export function depositSnow(surface: SurfaceState, x: number, z: number, amount: number): boolean {
  const cell = surface.at(x, z);
  if (!cell || amount <= 0) return false;
  return surface.seed('snow', x, z, surface.data[cell.index + CHANNEL.snow] + amount);
}

export interface LiftTarget {
  /** Lets one lifted particle into the world at the cell (the pool may be full: return false then). */
  emit(kind: 'leaf' | 'petal', x: number, y: number, z: number, amount: number): boolean;
  /** Local gust strength 0..1 at a ground position. */
  gust(x: number, z: number): number;
  random(): number;
}

/** A gust that blows over settled litter picks some of it up: a few cells are looked at per frame, and lifts are budgeted per second. */
export class LitterLift {
  lifted = 0;
  private cursor = 0;
  private budget = 0;

  /** Returns the number of particles lifted this step. */
  step(dt: number, surface: SurfaceState, cfg: Pick<LeafLitterT, 'liftThreshold' | 'liftPerSecond' | 'liftTake'>, target: LiftTarget, cells = 48): number {
    this.budget = Math.min(2, this.budget + cfg.liftPerSecond * dt);
    const all = surface.cells, n = all.length, d = surface.data;
    if (!n || this.budget < 1) return 0;
    this.cursor %= n;
    let lifted = 0;
    const room = 1 - cfg.liftThreshold;
    for (let k = 0; k < Math.min(cells, n) && this.budget >= 1; k++) {
      const cell = all[this.cursor];
      this.cursor = (this.cursor + 1) % n;
      const leaf = d[cell.index + CHANNEL.leaf], petal = d[cell.index + CHANNEL.petal];
      if (leaf + petal < cfg.liftTake * 0.5) continue;
      const gust = target.gust(cell.x, cell.z);
      if (gust < cfg.liftThreshold || target.random() > 0.2 + 0.8 * (gust - cfg.liftThreshold) / Math.max(room, 1e-3)) continue;
      const kind = leaf >= petal ? 'leaf' : 'petal';
      const amount = Math.min(cfg.liftTake, kind === 'leaf' ? leaf : petal);
      const half = surface.cellSize * 0.5;
      if (!target.emit(kind, cell.x + (target.random() - 0.5) * half * 2, cell.y, cell.z + (target.random() - 0.5) * half * 2, amount)) break;
      takeLitter(surface, cell, kind, amount);
      this.budget -= 1;
      lifted++;
    }
    this.lifted += lifted;
    return lifted;
  }
}
