/**
 * Habitat wildlife renderer (Bible 06 "Wildlife"). Presentation only: it draws the rules in src/core/wildlife.ts.
 *
 * Each creature is a small group of at most three meshes (body, accent, wings), built once per configure from
 * procedural primitives in the existing ambient style, so the authored counts cost a handful of draw calls. Frogs
 * land on pond water and leave a real ripple through the world's water buffers (`env.splash`). Dragonflies hover
 * over water and bees visit the scene's flower tops. A scene without `scene.wildlife` builds nothing and draws nothing.
 *
 * Presentation is frozen while the window is hidden, like ambient life (the world's presentation groups), and the
 * whole system stands down in the effective world overview, where the creatures are sub-pixel.
 */
import * as THREE from 'three';
import { Rng, clamp, dampAngle, noise1 } from '../core/rng.ts';
import type { PondRect } from '../core/waterLayers.ts';
import {
  WILDLIFE_KINDS,
  easeInOut,
  hopHeight,
  pickAnchor,
  samplePondPoint,
  stepWildlifeClock,
  wildlifeOut,
  type WildlifeClock,
  type WildlifeKind,
  type WildlifeTuning,
} from '../core/wildlife.ts';
import { capsuleGeo, mergeAll, sphereGeo } from './geometry.ts';
import { setAoRole } from './ao.ts';

/** Water this wildlife may land on (a non-frozen WaterSurface: its rect and contains test). */
export interface WildlifeWater {
  readonly rect: PondRect;
  contains(x: number, z: number, margin?: number): boolean;
}

export interface WildlifeEnv {
  night: number;
  storm: number;
  /** Effective world overview: the whole system hides (the creatures are sub-pixel there). */
  overview: boolean;
  /** Adaptive quality scalar (graphics effectComplexity × ladder), 0..1: how many authored creatures are active. */
  quality: number;
  bounds: THREE.Box3;
  flowers: readonly THREE.Vector3[];
  waters: readonly WildlifeWater[];
  /** Lands a ripple at (x, z) on the water; the world routes it to the pond that contains the point. */
  splash?: (x: number, z: number, strength: number) => void;
}

export interface WildlifeConfig {
  counts: Partial<Record<WildlifeKind, number>>;
  tuning: Record<WildlifeKind, WildlifeTuning>;
  /** Resolved colours per kind, ordered [body, accent, wing-or-belly]. */
  colors: Record<WildlifeKind, THREE.Color[]>;
  seed: number;
}

interface SharedParts {
  body: THREE.BufferGeometry;
  bodyMat: THREE.Material;
  accent: THREE.BufferGeometry | null;
  accentMat: THREE.Material | null;
  wings: THREE.BufferGeometry | null;
  wingMat: THREE.Material | null;
}

interface Agent {
  kind: WildlifeKind;
  index: number;
  group: THREE.Group;
  wings: THREE.Mesh | null;
  rng: Rng;
  clock: WildlifeClock;
  /** Where the creature is (flyers: its airborne position; frogs: the pond point they sit on). */
  pos: THREE.Vector3;
  /** The anchor of the current visit or the exit point while leaving. */
  target: THREE.Vector3;
  from: THREE.Vector3;
  /** Progress along a frog hop (0..1); unused by flyers. */
  hop: number;
  yaw: number;
  seed: number;
  /** Index of the flower a bee is visiting (-1 when none). */
  flower: number;
}

const plain = (geo: THREE.BufferGeometry) => {
  geo.deleteAttribute('color');
  geo.deleteAttribute('sway');
  return geo;
};

/** Frogs sit a hair above the surface so they never clip into the water shader. */
const SURFACE_LIFT = 0.012;
/** Landing spots stay this far (m) inside a pond's shoreline. */
const LAND_MARGIN = 0.12;
/** Most creatures of one kind a scene may author (matches the schema caps). */
const MAX_PER_KIND = 8;

export class Wildlife {
  readonly group = new THREE.Group();
  private agents: Agent[] = [];
  private shared: Partial<Record<WildlifeKind, SharedParts>> = {};
  private disposables: { dispose(): void }[] = [];
  private tuning: Record<WildlifeKind, WildlifeTuning> | null = null;
  private seed = 1;

  constructor() {
    this.group.name = 'wildlife';
  }

  /** Authored creature count (0 = nothing built, no geometry and no draw calls). */
  get authoredCount(): number {
    return this.agents.length;
  }

  /** Rebuild from the scene counts and resolved palette. Disposes the previous build first. */
  configure(config: WildlifeConfig): void {
    this.clear();
    this.tuning = config.tuning;
    this.seed = config.seed;
    let index = 0;
    for (const kind of WILDLIFE_KINDS) {
      const n = Math.max(0, Math.min(MAX_PER_KIND, Math.floor(config.counts[kind] ?? 0)));
      if (n <= 0 || !config.colors[kind]?.length) continue;
      this.shared[kind] = this.buildParts(kind, config.colors[kind]);
      for (let i = 0; i < n; i++, index++) this.spawn(kind, index);
    }
  }

  private buildParts(kind: WildlifeKind, cols: THREE.Color[]): SharedParts {
    const body = cols[0];
    const accent = cols[1] ?? cols[0];
    const wing = cols[2] ?? cols[0];
    const bodyMat = new THREE.MeshStandardMaterial({ color: body, roughness: 0.55 });
    const accentMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.5 });
    const wingMat = new THREE.MeshStandardMaterial({ color: wing, roughness: 0.3, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    let bodyGeo: THREE.BufferGeometry;
    let accentGeo: THREE.BufferGeometry;
    let wingGeo: THREE.BufferGeometry | null = null;
    if (kind === 'dragonfly') {
      // a slim abdomen along +z with a head, and four thin wings in two pairs
      bodyGeo = plain(capsuleGeo(0.0065, 0.12)).rotateX(Math.PI / 2);
      accentGeo = plain(sphereGeo(0.011, 0.011, 0.011, {}, [10, 6])).translate(0, 0, 0.07);
      wingGeo = plain(
        mergeAll([
          sphereGeo(0.038, 0.0016, 0.012, {}, [12, 4]).translate(0.036, 0.004, 0.02),
          sphereGeo(0.038, 0.0016, 0.012, {}, [12, 4]).translate(-0.036, 0.004, 0.02),
          sphereGeo(0.034, 0.0016, 0.011, {}, [12, 4]).translate(0.034, 0.004, -0.03),
          sphereGeo(0.034, 0.0016, 0.011, {}, [12, 4]).translate(-0.034, 0.004, -0.03),
        ]),
      );
    } else if (kind === 'bee') {
      // a round body with a striped band and two translucent wings
      bodyGeo = plain(sphereGeo(0.022, 0.02, 0.028, {}, [12, 8]));
      accentGeo = plain(sphereGeo(0.0228, 0.0205, 0.0055, {}, [12, 6])).translate(0, 0, -0.004);
      wingGeo = plain(
        mergeAll([
          sphereGeo(0.02, 0.0012, 0.013, {}, [10, 4]).translate(0.014, 0.018, -0.012),
          sphereGeo(0.02, 0.0012, 0.013, {}, [10, 4]).translate(-0.014, 0.018, -0.012),
        ]),
      );
    } else {
      // a frog: a plump squat body, a pale belly and two eyes on top
      bodyGeo = plain(sphereGeo(0.05, 0.03, 0.058, {}, [16, 10]));
      accentGeo = plain(
        mergeAll([
          sphereGeo(0.044, 0.016, 0.05, {}, [12, 8]).translate(0, -0.012, 0.004),
          sphereGeo(0.011, 0.011, 0.011, {}, [8, 6]).translate(0.024, 0.026, 0.044),
          sphereGeo(0.011, 0.011, 0.011, {}, [8, 6]).translate(-0.024, 0.026, 0.044),
        ]),
      );
    }
    this.disposables.push(bodyMat, accentMat, wingMat, bodyGeo, accentGeo);
    if (wingGeo) this.disposables.push(wingGeo);
    return {
      body: bodyGeo,
      bodyMat,
      accent: accentGeo,
      accentMat,
      wings: wingGeo,
      wingMat: wingGeo ? wingMat : null,
    };
  }

  private spawn(kind: WildlifeKind, index: number): void {
    const sh = this.shared[kind]!;
    const group = new THREE.Group();
    group.name = `wildlife:${kind}`;
    group.add(new THREE.Mesh(sh.body, sh.bodyMat));
    if (sh.accent && sh.accentMat) group.add(new THREE.Mesh(sh.accent, sh.accentMat));
    let wings: THREE.Mesh | null = null;
    if (sh.wings && sh.wingMat) {
      wings = new THREE.Mesh(sh.wings, sh.wingMat);
      group.add(wings);
    }
    group.traverse((o) => {
      setAoRole(o, 'skip');
      (o as THREE.Mesh).castShadow = false;
      (o as THREE.Mesh).receiveShadow = false;
    });
    group.visible = false;
    this.group.add(group);
    const rng = new Rng(this.seed * 131 + index * 977 + 13);
    const t = this.tuning![kind];
    this.agents.push({
      kind,
      index,
      group,
      wings,
      rng,
      // the first visit comes after a random share of the normal away period, so creatures do not arrive in step
      clock: { phase: 'away', timer: rng.range(t.awaySeconds[0], t.awaySeconds[1]) * (0.2 + 0.6 * rng.next()) },
      pos: new THREE.Vector3(),
      target: new THREE.Vector3(),
      from: new THREE.Vector3(),
      hop: 0,
      yaw: 0,
      seed: rng.range(0, 100),
      flower: -1,
    });
  }

  /** Advance every creature by `dt` seconds of presented time. Safe with no creatures. */
  update(dt: number, time: number, env: WildlifeEnv): void {
    if (!this.tuning || !this.agents.length) return;
    const limit = env.overview ? 0 : Math.round(this.agents.length * clamp(env.quality, 0, 1));
    for (const a of this.agents) {
      if (a.index >= limit) {
        a.group.visible = false;
        continue;
      }
      this.tick(a, dt, time, env);
    }
  }

  private tick(a: Agent, dt: number, time: number, env: WildlifeEnv): void {
    const tuning = this.tuning![a.kind];
    const out = wildlifeOut(tuning, env);
    let arrived = false;
    if (a.clock.phase === 'fly' || a.clock.phase === 'leave') arrived = this.travel(a, dt, time, tuning, env);
    else if (a.clock.phase === 'rest') this.rest(a);
    const step = stepWildlifeClock(a.clock, { dt, out, arrived }, tuning, a.rng);
    a.clock = step.clock;
    if (step.pick === 'anchor') {
      if (!this.beginFlight(a, env, tuning)) a.clock = { phase: 'away', timer: tuning.awaySeconds[0] };
    } else if (step.pick === 'exit') this.beginExit(a, env, tuning);
    a.group.visible = a.clock.phase !== 'away';
    if (a.group.visible) this.pose(a, time, tuning);
  }

  /** Pick the next anchor for a visit and set up the first leg. False when the habitat offers no anchor. */
  private beginFlight(a: Agent, env: WildlifeEnv, tuning: WildlifeTuning): boolean {
    const wasHidden = !a.group.visible;
    if (a.kind === 'bee') {
      const i = pickAnchor(env.flowers.length, a.rng, a.flower);
      if (i < 0) return false;
      a.flower = i;
      const top = env.flowers[i];
      a.target.set(top.x, top.y + tuning.hoverHeight[0] + a.rng.next() * (tuning.hoverHeight[1] - tuning.hoverHeight[0]), top.z);
      if (wasHidden) this.enterFromEdge(a, env);
    } else {
      const pond = env.waters.length ? env.waters[a.rng.int(0, env.waters.length - 1)] : null;
      if (!pond) return false;
      const p = samplePondPoint(pond.rect, a.rng, LAND_MARGIN);
      if (a.kind === 'dragonfly') {
        a.target.set(p.x, pond.rect.y + tuning.hoverHeight[0] + a.rng.next() * (tuning.hoverHeight[1] - tuning.hoverHeight[0]), p.z);
        if (wasHidden) this.enterFromEdge(a, env);
      } else {
        // a frog hops onto the pond from another spot on the water, so it never pops into place
        a.target.set(p.x, pond.rect.y + SURFACE_LIFT, p.z);
        if (wasHidden) {
          const q = samplePondPoint(pond.rect, a.rng, LAND_MARGIN);
          a.pos.set(q.x, pond.rect.y + SURFACE_LIFT, q.z);
        }
      }
    }
    a.from.copy(a.pos);
    a.hop = 0;
    return true;
  }

  /** Begin leaving. Flyers fly off the diorama edge; a frog dives in with a splash and vanishes at once. */
  private beginExit(a: Agent, env: WildlifeEnv, tuning: WildlifeTuning): void {
    a.from.copy(a.pos);
    a.hop = 0;
    if (a.kind === 'frog') {
      env.splash?.(a.pos.x, a.pos.z, tuning.splashStrength);
      return;
    }
    const b = env.bounds;
    const west = a.rng.next() < 0.5;
    a.target.set(west ? b.min.x - 0.6 : b.max.x + 0.6, 1.2 + a.rng.next() * 0.4, a.rng.range(b.min.z, b.max.z));
  }

  private enterFromEdge(a: Agent, env: WildlifeEnv): void {
    const b = env.bounds;
    const west = a.rng.next() < 0.5;
    a.pos.set(west ? b.min.x - 0.6 : b.max.x + 0.6, 1.2 + a.rng.next() * 0.4, a.rng.range(b.min.z, b.max.z));
  }

  /** Move along the current leg. Returns true on the tick the leg completes. */
  private travel(a: Agent, dt: number, time: number, tuning: WildlifeTuning, env: WildlifeEnv): boolean {
    if (a.kind === 'frog') {
      if (a.clock.phase === 'leave') return true;
      a.hop = Math.min(1, a.hop + dt / tuning.hopSeconds);
      a.pos.lerpVectors(a.from, a.target, easeInOut(a.hop));
      a.pos.y += hopHeight(a.hop, tuning.hopArc);
      if (a.hop < 1) return false;
      a.pos.copy(a.target);
      env.splash?.(a.pos.x, a.pos.z, tuning.splashStrength);
      return true;
    }
    const to = a.target.clone().sub(a.pos);
    const dist = to.length();
    const step = tuning.speed * dt;
    if (dist <= step || dist < 1e-4) {
      a.pos.copy(a.target);
      return true;
    }
    to.multiplyScalar(step / dist);
    // a small wander so the flight never reads as a ruler line
    const wobble = noise1(time * 0.9 + a.seed, 1) * step * 0.6;
    a.pos.x += to.x + wobble;
    a.pos.y += to.y;
    a.pos.z += to.z - wobble * 0.5;
    a.yaw = dampAngle(a.yaw, Math.atan2(to.x, to.z), 6, dt);
    return false;
  }

  /** Stay put at the anchor: flyers keep the anchor point; the bob and bee circling are added in `pose`. */
  private rest(a: Agent): void {
    if (a.kind !== 'frog') a.pos.copy(a.target);
  }

  /** The mesh pose: heading, the hover bob, a bee's small circle, wing flutter and a frog's squat. */
  private pose(a: Agent, time: number, tuning: WildlifeTuning): void {
    const resting = a.clock.phase === 'rest';
    let x = a.pos.x, y = a.pos.y, z = a.pos.z;
    if (resting && a.kind === 'bee') {
      x += Math.cos(time * 2.1 + a.seed) * 0.025;
      z += Math.sin(time * 2.1 + a.seed) * 0.025;
    }
    if (resting && a.kind === 'dragonfly') y += Math.sin(time * 6 + a.seed) * 0.008;
    a.group.position.set(x, y, z);
    a.group.rotation.set(0, a.yaw, 0);
    if (a.kind === 'frog') {
      const sit = resting ? 1 : 0;
      a.group.scale.set(1 + sit * 0.02, 1 - sit * 0.12 + Math.sin(time * 2 + a.seed) * sit * 0.02, 1 + sit * 0.02);
    }
    if (a.wings) {
      const fast = a.kind === 'dragonfly' ? 52 : 38;
      const k = 0.5 + 0.5 * Math.sin(time * fast + a.seed);
      a.wings.scale.set(1, resting ? 0.35 + 0.25 * k : 0.25 + 0.75 * k, 1);
    }
    void tuning;
  }

  /** Diagnostics for the Studio runtime probe and the soak reports. */
  stats(): { authored: number; visible: number; flying: number; resting: number; away: number } {
    let visible = 0, flying = 0, resting = 0, away = 0;
    for (const a of this.agents) {
      if (a.group.visible) visible++;
      if (a.clock.phase === 'fly' || a.clock.phase === 'leave') flying++;
      else if (a.clock.phase === 'rest') resting++;
      else away++;
    }
    return { authored: this.agents.length, visible, flying, resting, away };
  }

  clear(): void {
    for (const a of this.agents) this.group.remove(a.group);
    this.agents = [];
    this.shared = {};
    this.tuning = null;
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }

  dispose(): void {
    this.clear();
  }
}
