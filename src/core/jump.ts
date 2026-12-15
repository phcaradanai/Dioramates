/**
 * Jump motion (pure logic, no three.js, no Rapier): the versioned tuning a creature's jump is authored with, the
 * ballistic plan derived from it, the ground profile that proves a hop stays on routable ground, and the pose layer
 * that dresses the flight. The translation itself is never authored here: the plan only picks a launch speed and an
 * air speed from the world's gravity and the fixed physics step, and the physical world then moves the capsule.
 *
 * Phases (Bible 06 cue → event → settle): `anticipation` crouches and faces the landing, `airborne` is the launch,
 * the flight and the touchdown (the physical landing ends it), `recovery` takes the weight and settles.
 */
import type { Content } from './schema.ts';
import { clamp, damp } from './rng.ts';
import curletJump from '../../content/creatures/curlet.jump.json';

export type JumpPhase = 'grounded' | 'anticipation' | 'airborne' | 'recovery';

export const JUMP_MOTION_VERSION = 1;

/** The editable tunables of one creature's jump (content/creatures/curlet.jump.json). Every number is finite, see `jumpMotionIssue`. */
export interface JumpMotion {
  version: number;
  /** Fastest upward launch the legs give (m/s): with gravity this caps how high the arc can go */
  maxLaunchSpeed: number;
  /** Shortest / longest horizontal hop from feet to landing point (m) */
  minReach: number;
  maxReach: number;
  /** Highest step up / deepest step down a hop may take (m); the tile level rule still applies on top */
  maxRise: number;
  maxDrop: number;
  /** Fastest horizontal speed in the air (m/s) */
  maxAirSpeed: number;
  /** Arc peak above the higher of takeoff and landing: apexMin + apexPerMeter * reach (m), raised up to apexMax when the hop needs more time or clearance */
  apexMin: number;
  apexPerMeter: number;
  apexMax: number;
  /** How far the arc must clear the ground it crosses away from the two ends (m) */
  clearance: number;
  anticipation: {
    /** Crouch time before it launches (s) */
    time: number;
    /** Extra squash at the bottom of the crouch, on top of the walk-start crouch */
    squash: number;
    /** It launches once its heading is within this many radians of the landing */
    faceTolerance: number;
    /** Longest it waits to finish turning before it launches anyway (s) */
    alignWait: number;
  };
  recovery: {
    /** Time it stays put after touching down (s) */
    time: number;
  };
  /** How long past the planned flight a hop may stay in the air before the agent gives the phase up (s) */
  airborneGrace: number;
  pose: {
    /** Squash channel at full launch speed (stretch, positive = taller) */
    stretch: number;
    /** Foot lift channel when the legs are tucked (0..1) and how quickly they tuck (1/s) */
    tuck: number;
    tuckRate: number;
    /** Scale of the touchdown squash impulse (1 = the content's landing squash) */
    landing: number;
  };
}

/** The first thing wrong with a tuning, or null: unknown version, a non-finite or negative number, an inverted pair. */
export function jumpMotionIssue(m: JumpMotion): string | null {
  if (m.version !== JUMP_MOTION_VERSION) return `version ${String(m.version)} is not ${JUMP_MOTION_VERSION}`;
  const walk = (o: object, path: string): string | null => {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'version') continue;
      if (v !== null && typeof v === 'object') {
        const bad = walk(v, `${path}${k}.`);
        if (bad) return bad;
      } else if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return `${path}${k} must be a finite number >= 0`;
    }
    return null;
  };
  const bad = walk(m, '');
  if (bad) return bad;
  if (m.maxLaunchSpeed <= 0 || m.maxAirSpeed <= 0 || m.maxReach <= 0 || m.apexMax <= 0) return 'speeds, reach and apex must be positive';
  if (m.pose.tuck > 1) return 'pose.tuck is a 0..1 foot lift';
  if (m.minReach > m.maxReach) return 'minReach exceeds maxReach';
  if (m.apexMin > m.apexMax) return 'apexMin exceeds apexMax';
  return null;
}

const canonical = curletJump as JumpMotion;
const issue = jumpMotionIssue(canonical);
if (issue) throw new Error(`content/creatures/curlet.jump.json: ${issue}`);

/** A fresh copy of the Curlet's authored hop tuning, safe to edit per agent. */
export function canonicalJumpMotion(): JumpMotion {
  return structuredClone(canonical);
}

export type JumpRefusal =
  | 'busy' | 'tuning' | 'target' | 'reach' | 'rise' | 'drop' | 'support' | 'policy' | 'region' | 'power' | 'speed' | 'clearance' | 'launch';

/** A hop worked out for the fixed physics step: how fast to leave the ground and how fast to travel across it. */
export interface JumpPlan {
  /** Horizontal distance (m) and landing support height above the takeoff feet (m) */
  distance: number;
  rise: number;
  /** Upward speed handed to the physical character at takeoff (m/s) */
  launchSpeed: number;
  /** Fixed steps in the air, and the same in seconds */
  ticks: number;
  flightTime: number;
  /** Horizontal speed held in the air (m/s) */
  airSpeed: number;
  /** Highest feet height above the takeoff feet (m) */
  peak: number;
  /** Feet height above takeoff after this many fixed steps (continuous in `tick`) */
  heightAt(tick: number): number;
}

/**
 * Plan a hop with the physical character's own integrator: `jump(v0)` sets the upward speed, and every step then does
 * v -= g·dt followed by y += v·dt, so the height after i steps is v0·i·dt − g·dt²·i(i+1)/2. The peak starts at
 * `apexMin + apexPerMeter·reach` over the higher end and is raised stepwise until the hop is slow enough in the air
 * (and, when `clears` is given, until the arc clears the ground it crosses). Returns the refusal when the tuning
 * cannot do it: too far, too high a step, not enough launch speed.
 */
export function planJump(
  m: JumpMotion, gravity: number, dt: number, distance: number, rise: number,
  clears?: (arcAt: (d: number) => number, plan: JumpPlan) => boolean,
): JumpPlan | { refusal: JumpRefusal } {
  if (!(distance >= m.minReach && distance <= m.maxReach)) return { refusal: 'reach' };
  // the capsule rests a hair off the ground (contact skin), so a ledge of exactly maxRise measures a few micrometres over
  if (rise > m.maxRise + 0.005) return { refusal: 'rise' };
  if (rise < -m.maxDrop - 0.005) return { refusal: 'drop' };
  const base = clamp(m.apexMin + m.apexPerMeter * distance, m.apexMin, m.apexMax);
  const top = Math.max(rise, 0);
  const STEPS = 6;
  let why: JumpRefusal = 'speed';
  for (let k = 0; k <= STEPS; k++) {
    const apex = base + ((m.apexMax - base) * k) / STEPS;
    const v0 = Math.sqrt(2 * gravity * (top + apex));
    if (v0 > m.maxLaunchSpeed) {
      if (k === 0) why = 'power';
      break;
    }
    const heightAt = (i: number) => v0 * i * dt - (gravity * dt * dt * i * (i + 1)) / 2;
    let n = Math.floor(v0 / (gravity * dt)) + 1; // first step past the apex, then count down to the landing height
    while (n < 3000 && heightAt(n) > rise) n++;
    if (n >= 3000) break;
    const airSpeed = distance / (n * dt);
    if (airSpeed > m.maxAirSpeed) {
      why = 'speed';
      continue;
    }
    const apexTick = v0 / (gravity * dt);
    const plan: JumpPlan = {
      distance, rise, launchSpeed: v0, ticks: n, flightTime: n * dt, airSpeed,
      peak: Math.max(heightAt(Math.floor(apexTick)), heightAt(Math.ceil(apexTick))), heightAt,
    };
    if (clears && !clears((d) => heightAt(d / (airSpeed * dt)), plan)) {
      why = 'clearance';
      continue;
    }
    return plan;
  }
  return { refusal: why };
}

/** The ground a hop is allowed to cross: the physical layout's terrain, and optionally the routable nav cells. */
export interface JumpGround {
  sample(x: number, z: number): { y: number; walkable: boolean } | undefined;
  /** When given, every sample must also be on a routable nav cell (terrain to terrain hops stay inside the walkable region) */
  routable?(x: number, z: number): boolean;
}

export interface EdgeSample {
  /** Distance from the takeoff point along the hop (m) */
  d: number;
  /** Highest ground under the body at that distance (m, world) */
  y: number;
  /** False in the stretch under the takeoff and landing ends, where the body is meant to touch down */
  interior: boolean;
}

/**
 * Walk the straight edge of a hop at 5 cm spacing on three lines (centre and one body radius to each side) and prove it
 * never leaves walkable terrain and never changes level by more than the step the creature may take. Water (blocked
 * policy) is unwalkable terrain and a cliff is a level change beyond `maxStep`, so a hop whose arc could clear a policy
 * fence is still refused: the fence is never an obstacle to jump, it is where routing says the creature does not go.
 * `refusal: 'region'` means the edge leaves the nav's walkable cells.
 */
export function sampleJumpEdge(
  ground: JumpGround, ax: number, az: number, bx: number, bz: number, radius: number, maxStep: number, spacing = 0.05,
): { profile: EdgeSample[] } | { refusal: 'policy' | 'region' } {
  const len = Math.hypot(bx - ax, bz - az);
  const ux = len > 0 ? (bx - ax) / len : 0, uz = len > 0 ? (bz - az) / len : 1;
  const steps = Math.max(1, Math.ceil(len / spacing));
  const prev = [NaN, NaN, NaN];
  const offsets = [0, radius, -radius];
  const profile: EdgeSample[] = [];
  for (let i = 0; i <= steps; i++) {
    const d = (len * i) / steps;
    let top = -Infinity;
    for (let l = 0; l < 3; l++) {
      const x = ax + ux * d - uz * offsets[l], z = az + uz * d + ux * offsets[l];
      const s = ground.sample(x, z);
      if (!s || !s.walkable) return { refusal: 'policy' };
      if (Math.abs(s.y - prev[l]) > maxStep + 0.01) return { refusal: 'policy' };
      if (ground.routable && !ground.routable(x, z)) return { refusal: 'region' };
      prev[l] = s.y;
      top = Math.max(top, s.y);
    }
    profile.push({ d, y: top, interior: d >= radius && len - d >= radius });
  }
  return { profile };
}

/** The pose state a hop hands the layer each fixed step. */
export interface JumpPoseState {
  phase: JumpPhase;
  /** Crouch progress 0..1 during anticipation */
  anticipation: number;
  /** Vertical speed of the physical character (m/s) */
  vy: number;
  /** The plan's launch speed (m/s); 0 when no hop is planned */
  launchSpeed: number;
  /** Touchdown speed on the step it lands (m/s), else 0 */
  landing: number;
}

interface Spring { x: number; v: number }

const smoothstep = (t: number) => t * t * (3 - 2 * t);

function stepSpring(s: Spring, target: number, k: number, c: number, dt: number): void {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    s.v += (-k * (s.x - target) - c * s.v) * h;
    s.x += s.v * h;
  }
}

/**
 * Dresses a hop on top of the animator's pose without moving the body: the crouch bottom, the stretch off the ground, the
 * tucked legs, the curl and leaf lagging the vertical speed, and the weight taken on touchdown. The springs are the
 * content's own (curl / leaf spring, anticipation crouch, landing squash), so a hop settles the way a walk does. Every
 * offset springs back to rest, so the layer goes quiet by itself and costs nothing while the creature is not hopping.
 */
export class JumpPoseLayer {
  private readonly crouch: Spring = { x: 0, v: 0 };
  private readonly squash: Spring = { x: 0, v: 0 };
  private readonly curl: Spring = { x: 0, v: 0 };
  private readonly leaf: Spring = { x: 0, v: 0 };
  private tuck = 0;
  private def: Content['animation'];

  constructor(def: Content['animation']) {
    this.def = def;
  }

  setDef(def: Content['animation']): void {
    this.def = def;
  }

  reset(): void {
    for (const s of [this.crouch, this.squash, this.curl, this.leaf]) s.x = s.v = 0;
    this.tuck = 0;
  }

  /** True while any offset is still moving */
  get active(): boolean {
    return (
      this.tuck > 1e-3 ||
      Math.abs(this.crouch.x) > 1e-3 || Math.abs(this.crouch.v) > 1e-3 ||
      Math.abs(this.squash.x) > 1e-3 || Math.abs(this.squash.v) > 1e-3 ||
      Math.abs(this.curl.x) > 1e-3 || Math.abs(this.curl.v) > 1e-3 ||
      Math.abs(this.leaf.x) > 1e-3 || Math.abs(this.leaf.v) > 1e-3
    );
  }

  apply(pose: Record<string, number>, m: JumpMotion, s: JumpPoseState, dt: number): void {
    if (s.phase === 'grounded' && !this.active) return;
    const p = this.def.procedural;
    const inr = p.inertia;
    const air = s.phase === 'airborne';
    const ant = inr.anticipation;
    // the physical landing is the one cause of the squash: a fast enough touchdown kicks the spring, like the animator's lift crossing
    if (s.landing > inr.squash.landingMin) this.squash.v += Math.min(4, s.landing) * inr.squash.landing * m.pose.landing;
    const bottom = s.phase === 'anticipation' ? smoothstep(clamp(s.anticipation / 0.8, 0, 1)) : 0;
    stepSpring(this.crouch, bottom, ant.stiffness, ant.damping, dt);
    const rising = air && s.launchSpeed > 0 ? clamp(s.vy / s.launchSpeed, 0, 1) : 0;
    stepSpring(this.squash, -m.pose.stretch * rising, inr.squash.stiffness, inr.squash.damping, dt);
    this.tuck = damp(this.tuck, air ? 1 : 0, m.pose.tuckRate, dt);
    // follow-through in the air: the curl and its leaf lag the vertical speed — dragged back as it rises, flopping
    // forward as it falls — and spring back past rest on touchdown, with the same springs a walk settles with
    const fl = p.flight, cs = p.curlSpring, ls = p.leafSpring;
    stepSpring(this.curl, -s.vy * fl.curlPerVy * cs.response, cs.stiffness, cs.damping, dt);
    stepSpring(this.leaf, -s.vy * fl.leafPerVy * ls.response, ls.stiffness, ls.damping, dt);

    pose.squash += this.squash.x + this.crouch.x * m.anticipation.squash;
    pose.curlBend += this.curl.x;
    if (pose.leaf !== undefined) pose.leaf += this.leaf.x;
    const lift = m.pose.tuck * this.tuck;
    pose.footL = Math.max(pose.footL, lift);
    pose.footR = Math.max(pose.footR, lift);
    for (const [k, c] of Object.entries(this.def.channels)) if (k in pose) pose[k] = clamp(pose[k], c.min, c.max);
  }
}
