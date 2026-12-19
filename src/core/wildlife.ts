/**
 * Habitat wildlife (Bible 06 "Wildlife"): the Three-free rules behind small visiting creatures — dragonflies that hover
 * over water, frogs that sit on and hop between pond surfaces, bees that visit blossom. Everything numeric lives in
 * `environment.vfx.wildlife` (content) and the per-scene counts live in `scene.wildlife`; this file only holds the
 * logic, so it can be unit-tested without WebGL.
 *
 * Presentation only: nothing here is saved, owns a reward, blocks navigation or changes a creature's behaviour.
 */
import type { PondRect } from './waterLayers.ts';
import { Rng } from './rng.ts';

export const WILDLIFE_KINDS = ['dragonfly', 'frog', 'bee'] as const;
export type WildlifeKind = (typeof WILDLIFE_KINDS)[number];

/** Per-kind tuning as authored in content/environment.json → vfx.wildlife (metres, seconds, m/s). */
export interface WildlifeTuning {
  /** Flight speed while travelling between anchors (m/s). */
  speed: number;
  /** Seconds spent at an anchor before the next decision. */
  restSeconds: [number, number];
  /** Seconds away (out of view) between visits. */
  awaySeconds: [number, number];
  /** Height above the anchor surface while resting in the air (m). Frogs ignore this (they rest on the water). */
  hoverHeight: [number, number];
  /** Frogs only: peak height of a hop (m). */
  hopArc: number;
  /** Frogs only: seconds for one hop. */
  hopSeconds: number;
  /** Ripple strength a frog leaves on water when it lands (0..1, fed to the water ripple buffer). */
  splashStrength: number;
  /** Out during the day (true for dragonflies and bees), out at night (frogs), or both. */
  activity: 'day' | 'night' | 'any';
  /** Storms keep everything tucked away above this value (0..1); rain can still bring frogs out (they like rain). */
  stormMax: number;
}

/** Shared environment read each presented tick. Night and storm are the world's existing 0..1 signals. */
export interface WildlifeEnvSignal {
  night: number;
  storm: number;
}

/** True when a creature of this kind is allowed out right now. Day and night thresholds are fixed by the design. */
export function wildlifeOut(tuning: WildlifeTuning, env: WildlifeEnvSignal): boolean {
  if (env.storm > tuning.stormMax) return false;
  const night = env.night >= 0.45;
  if (tuning.activity === 'day') return !night;
  if (tuning.activity === 'night') return night;
  return true;
}

export type WildlifePhase = 'away' | 'fly' | 'rest' | 'leave';

export interface WildlifeClock {
  phase: WildlifePhase;
  /** Seconds left in the current away or rest period (fly and leave use arrival, not time). */
  timer: number;
}

export interface ClockInput {
  dt: number;
  out: boolean;
  /** True on the tick the creature reached its current target (set by the renderer). */
  arrived: boolean;
}

/** What the renderer should do after one clock step. `pick` = choose a new anchor and fly there. */
export interface ClockStep {
  clock: WildlifeClock;
  pick: 'none' | 'anchor' | 'exit';
}

/**
 * The pure visit clock: away → fly (to an anchor) → rest → fly again or leave → away. It never invents durations:
 * `rand` draws from the tuning ranges. Deterministic for a seeded Rng.
 */
export function stepWildlifeClock(clock: WildlifeClock, input: ClockInput, tuning: WildlifeTuning, rng: Rng): ClockStep {
  const { dt, out, arrived } = input;
  switch (clock.phase) {
    case 'away': {
      const timer = clock.timer - dt;
      if (out && timer <= 0) return { clock: { phase: 'fly', timer: 0 }, pick: 'anchor' };
      // waiting out of view: the timer never goes negative, so a creature that is held back by weather leaves at once
      return { clock: { phase: 'away', timer: Math.max(0, timer) }, pick: 'none' };
    }
    case 'fly': {
      if (!out) return { clock: { phase: 'leave', timer: 0 }, pick: 'exit' };
      if (arrived) return { clock: { phase: 'rest', timer: rng.range(tuning.restSeconds[0], tuning.restSeconds[1]) }, pick: 'none' };
      return { clock: clock, pick: 'none' };
    }
    case 'rest': {
      if (!out) return { clock: { phase: 'leave', timer: 0 }, pick: 'exit' };
      const timer = clock.timer - dt;
      if (timer <= 0) return { clock: { phase: 'fly', timer: 0 }, pick: 'anchor' };
      return { clock: { phase: 'rest', timer }, pick: 'none' };
    }
    case 'leave': {
      if (arrived) return { clock: { phase: 'away', timer: rng.range(tuning.awaySeconds[0], tuning.awaySeconds[1]) }, pick: 'none' };
      return { clock: clock, pick: 'none' };
    }
  }
}

/** A point inside a pond's open water, kept `margin` metres inside the shoreline. Uses the rect's flat extents. */
export function samplePondPoint(rect: PondRect, rng: Rng, margin: number): { x: number; y: number; z: number } {
  const hx = Math.max(0, rect.hx - margin);
  const hz = Math.max(0, rect.hz - margin);
  return { x: rect.cx + rng.range(-hx, hx), y: rect.y, z: rect.cz + rng.range(-hz, hz) };
}

/** Smooth 0..1 ease for a travel segment (used for hops and flights); clamped. */
export function easeInOut(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

/** Ballistic height offset for a hop: 0 at both ends, `arc` at the middle. */
export function hopHeight(t: number, arc: number): number {
  const u = Math.min(1, Math.max(0, t));
  return 4 * arc * u * (1 - u);
}

/** Choose between the anchors a kind may visit. Returns -1 when none is available (the creature then stays away). */
export function pickAnchor(count: number, rng: Rng, avoid = -1): number {
  if (count <= 0) return -1;
  if (count === 1) return 0;
  let i = rng.int(0, count - 1);
  if (i === avoid) i = (i + 1 + rng.int(0, count - 2)) % count;
  return i;
}
