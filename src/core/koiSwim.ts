/**
 * Koi swimming model (ADR 0085, Sakura Retreat pond). Pure and Three-free: a stateful, deterministic steering model
 * stepped per presented frame. Each koi has real inertia: it accelerates and decelerates, glides after a tail burst,
 * rests, turns through a limited turn rate, avoids the shoreline and other koi, and occasionally rises to the surface
 * to sip. The renderer reads the result (heading, speed, body-wave amplitude, integrated tail phase) and is the only place
 * that turns it into pixels. Nothing here is saved, scored or shown to the player.
 *
 * Coordinates: world x/z in metres. heading is the direction of travel in the xz plane: the velocity is
 * (cos heading, sin heading) * speed. The renderer converts it to a yaw.
 */
import { Rng } from './rng.ts';

/** Authored swimming character. Every number here is content (scene.atmosphere.marine.swim), not code. */
export interface KoiTuning {
  /** Cruising speed (m/s). */
  cruise: number;
  /** Speed of a tail burst that starts a glide (m/s). */
  burst: number;
  /** Largest change of speed per second while speeding up or slowing (m/s²). */
  accel: number;
  /** Largest heading change per second (rad/s). */
  turnRate: number;
  /** Seconds of cruising between choices of glide or rest: [min, max]. */
  cruiseSeconds: readonly [number, number];
  /** Seconds between surface sips: [min, max]. */
  sipEvery: readonly [number, number];
  /** Tail beat rate (Hz) at full cruise; glides and rests beat more slowly. */
  beatHz: number;
}

export type KoiMode = 'cruise' | 'glide' | 'rest' | 'sip';
export type KoiSipPhase = 'up' | 'hold' | 'down';

export interface Koi {
  x: number;
  z: number;
  heading: number;
  speed: number;
  mode: KoiMode;
  /** Seconds left in the current glide or rest (or the sip's current phase). */
  modeLeft: number;
  /** Seconds of cruising left before the next glide-or-rest choice. */
  cruiseLeft: number;
  /** Seconds of tail burst left at the start of a glide (the koi accelerates toward burst speed during it). */
  burstLeft: number;
  /** Seconds until the next surface sip is allowed. */
  sipLeft: number;
  sipPhase: KoiSipPhase;
  target: { x: number; z: number };
  /** Seconds before a new target is chosen even if the koi has not arrived. */
  targetLeft: number;
  /** Body-wave amplitude (0..1), eased toward the mode's value. */
  amp: number;
  /** Integrated tail phase (radians); integrates, so a change of beat rate never jumps. */
  tailPhase: number;
  /** Body-centre depth below the water surface (m): the lane's normal depth, or shallow while sipping. */
  depth: number;
  /** Normal depth to return to after a sip. */
  baseDepth: number;
  /** Per-koi random stream (its own seed), so each koi's choices are deterministic and independent. */
  rng: Rng;
}

/** The world the koi lives in. The renderer supplies the water test and a sampler; the core never reads Three. */
export interface KoiWorld {
  /** True when (x, z) is open water at least `margin` metres from every shore. */
  contains(x: number, z: number, margin: number): boolean;
  /** A random open-water point with margin, drawn from the given stream, or null when none is found. */
  sample(rng: Rng, margin: number): { x: number; z: number } | null;
  /** Positions of the other koi (separation). */
  others: readonly { x: number; z: number }[];
}

/** Shoreline clearance for body centres (m). Keeps the whole koi, tail included, inside the water. */
export const KOI_MARGIN = 0.16;
/** Body-centre depth while sipping (m below the surface). */
export const KOI_SIP_DEPTH = 0.018;
/** Radius inside which two koi push each other apart (m). */
const KOI_SPACE = 0.22;
/** Radius around a koi's target that counts as arrived (m). */
const ARRIVE = 0.12;
/** Largest simulation step; a longer frame (after a pause) is taken in steps of this size. */
const MAX_STEP = 1 / 30;
/** Speed that counts as a full swim for wave amplitude and tail beat (m/s, relative to cruise). */
const FULL_BEAT = 0.9;

/** Build one koi at a random open-water point. Pure given the rng and the world. */
export function spawnKoi(world: KoiWorld, rng: Rng, tuning: KoiTuning, depth: number): Koi | null {
  const p = world.sample(rng, KOI_MARGIN);
  if (!p) return null;
  const heading = rng.range(0, Math.PI * 2);
  const k: Koi = {
    x: p.x,
    z: p.z,
    heading,
    speed: 0,
    mode: 'cruise',
    modeLeft: 0,
    cruiseLeft: rng.range(tuning.cruiseSeconds[0], tuning.cruiseSeconds[1]),
    burstLeft: 0,
    sipLeft: rng.range(tuning.sipEvery[0], tuning.sipEvery[1]),
    sipPhase: 'up',
    target: { x: p.x, z: p.z },
    targetLeft: 0,
    amp: 0.5,
    tailPhase: rng.range(0, Math.PI * 2),
    depth,
    baseDepth: depth,
    rng,
  };
  chooseTarget(k, world);
  return k;
}

/**
 * Advance one koi by dt seconds. Returns true on the frame a sip reaches the surface (the caller then emits one small
 * ripple at the koi's position). The step never leaves the water: a move that would cross a shore is refused.
 */
export function stepKoi(k: Koi, dtIn: number, world: KoiWorld, tuning: KoiTuning): boolean {
  let ripple = false;
  let left = Math.min(Math.max(dtIn, 0), 1);
  while (left > 1e-9) {
    const dt = Math.min(left, MAX_STEP);
    left -= dt;
    ripple = stepOnce(k, dt, world, tuning) || ripple;
  }
  return ripple;
}

function stepOnce(k: Koi, dt: number, world: KoiWorld, tuning: KoiTuning): boolean {
  let ripple = false;
  k.targetLeft -= dt;
  const toTarget = Math.hypot(k.target.x - k.x, k.target.z - k.z);
  if (k.targetLeft <= 0 || toTarget < ARRIVE || !world.contains(k.target.x, k.target.z, KOI_MARGIN)) chooseTarget(k, world);

  // Mode machine.
  if (k.mode === 'cruise') {
    k.cruiseLeft -= dt;
    k.sipLeft -= dt;
    if (k.sipLeft <= 0) startSip(k, world);
    else if (k.cruiseLeft <= 0) {
      const roll = k.rng.next();
      if (roll < 0.2) {
        k.mode = 'rest';
        k.modeLeft = k.rng.range(1.5, 3);
      } else if (roll < 0.55) {
        k.mode = 'glide';
        k.modeLeft = k.rng.range(1.2, 2);
        k.burstLeft = 0.35;
      } else {
        k.cruiseLeft = k.rng.range(tuning.cruiseSeconds[0], tuning.cruiseSeconds[1]);
      }
    }
  } else if (k.mode === 'glide' || k.mode === 'rest') {
    k.modeLeft -= dt;
    if (k.modeLeft <= 0) {
      k.mode = 'cruise';
      k.cruiseLeft = k.rng.range(tuning.cruiseSeconds[0], tuning.cruiseSeconds[1]);
    }
  } else {
    ripple = stepSip(k, dt, tuning);
  }

  // Heading: aim at the target, nudged away from close neighbours, turning no faster than turnRate.
  let vx = k.target.x - k.x, vz = k.target.z - k.z;
  const d = Math.hypot(vx, vz) || 1;
  vx /= d; vz /= d;
  for (const o of world.others) {
    const ox = k.x - o.x, oz = k.z - o.z;
    const od = Math.hypot(ox, oz);
    if (od > 1e-6 && od < KOI_SPACE) {
      const push = (KOI_SPACE - od) / KOI_SPACE * 0.8;
      vx += (ox / od) * push;
      vz += (oz / od) * push;
    }
  }
  const want = Math.atan2(vz, vx);
  const diff = wrapAngle(want - k.heading);
  const maxTurn = tuning.turnRate * dt;
  k.heading = wrapAngle(k.heading + Math.max(-maxTurn, Math.min(maxTurn, diff)));

  // Speed: accelerate or glide toward the mode's target. A sharp turn slows the koi a little, like a real fish.
  const turnFactor = Math.max(0.45, Math.cos(diff));
  let goal = 0;
  if (k.mode === 'cruise') goal = tuning.cruise * (0.85 + 0.15 * Math.sin(k.tailPhase * 0.2)) * turnFactor;
  else if (k.mode === 'sip') goal = 0.05;
  if (k.mode === 'glide') {
    if (k.burstLeft > 0) {
      // Tail burst: a quick acceleration toward burst speed, then the fins tuck and the koi coasts on drag.
      k.burstLeft -= dt;
      const step = 4 * tuning.accel * dt;
      k.speed += Math.max(-step, Math.min(step, tuning.burst - k.speed));
    } else {
      k.speed = Math.max(0, k.speed - 0.9 * k.speed * dt);
    }
  } else {
    const delta = goal - k.speed;
    const step = tuning.accel * dt;
    k.speed += Math.max(-step, Math.min(step, delta));
  }

  // Move; a step that would leave the water is refused and the koi picks a new target.
  const nx = k.x + Math.cos(k.heading) * k.speed * dt;
  const nz = k.z + Math.sin(k.heading) * k.speed * dt;
  if (world.contains(nx, nz, KOI_MARGIN * 0.5)) {
    k.x = nx;
    k.z = nz;
  } else {
    // Refused: the koi holds still this step and aims for a new point; its speed eases down rather than snapping to zero.
    k.targetLeft = 0;
  }

  // Body wave and tail beat: eased amplitude, beat rate from speed, phase integrated.
  const swim = Math.min(1, k.speed / FULL_BEAT);
  const ampGoal = k.mode === 'cruise' ? 0.4 + 0.6 * swim : k.mode === 'sip' ? 0.2 : k.mode === 'rest' ? 0.08 : 0.05;
  k.amp += Math.max(-4 * dt, Math.min(4 * dt, ampGoal - k.amp));
  const base = tuning.beatHz;
  const beatHz = k.mode === 'glide' ? base * 0.3 : k.mode === 'rest' ? base * 0.35 : base * (0.5 + 0.5 * swim);
  k.tailPhase = (k.tailPhase + 2 * Math.PI * beatHz * dt) % (Math.PI * 2);
  return ripple;
}

/** Sip: rise to just under the surface, hold (one ripple on arrival), then sink back to the normal depth. */
function stepSip(k: Koi, dt: number, tuning: KoiTuning): boolean {
  let ripple = false;
  k.modeLeft -= dt;
  if (k.sipPhase === 'up') {
    k.depth += (KOI_SIP_DEPTH - k.depth) * Math.min(1, 3 * dt);
    if (k.depth <= KOI_SIP_DEPTH + 0.004 || k.modeLeft <= 0) {
      k.sipPhase = 'hold';
      k.modeLeft = 0.5;
      ripple = true;
    }
  } else if (k.sipPhase === 'hold') {
    if (k.modeLeft <= 0) {
      k.sipPhase = 'down';
      k.modeLeft = 1.2;
    }
  } else {
    k.depth += (k.baseDepth - k.depth) * Math.min(1, 2.5 * dt);
    if (k.modeLeft <= 0 || Math.abs(k.depth - k.baseDepth) < 1e-4) {
      k.depth = k.baseDepth;
      k.mode = 'cruise';
      k.cruiseLeft = k.rng.range(tuning.cruiseSeconds[0], tuning.cruiseSeconds[1]);
      k.sipLeft = k.rng.range(tuning.sipEvery[0], tuning.sipEvery[1]);
    }
  }
  return ripple;
}

function startSip(k: Koi, world: KoiWorld): void {
  k.mode = 'sip';
  k.sipPhase = 'up';
  k.modeLeft = 1.6;
  chooseTarget(k, world);
  k.targetLeft = 4;
}

/**
 * A new target the koi can actually reach: the straight line from its position must stay in the water. Without this a
 * koi could aim across a gap between two joined pools and wait at the shore forever.
 */
function chooseTarget(k: Koi, world: KoiWorld): void {
  for (let i = 0; i < 30; i++) {
    const p = world.sample(k.rng, KOI_MARGIN);
    if (p && segmentOpen(world, k.x, k.z, p.x, p.z)) {
      k.target = p;
      break;
    }
  }
  k.targetLeft = k.rng.range(4, 9);
}

/** True when every sampled point of the segment keeps the shore margin (reaches the target along a straight path). */
function segmentOpen(world: KoiWorld, x0: number, z0: number, x1: number, z1: number): boolean {
  const n = 24;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!world.contains(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, KOI_MARGIN * 0.5)) return false;
  }
  return true;
}

function wrapAngle(a: number): number {
  let v = a % (Math.PI * 2);
  if (v > Math.PI) v -= Math.PI * 2;
  if (v < -Math.PI) v += Math.PI * 2;
  return v;
}
