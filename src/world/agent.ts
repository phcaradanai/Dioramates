/**
 * CreatureAgent: binds the pure Brain + Animator to the world (navigation, facing, events) and drives
 * the render rig. One agent per creature in the scene.
 */
import * as THREE from 'three';
import { owningHabitat } from '../core/worldLayout.ts';
import type { Content, StepT } from '../core/schema.ts';
import { Animator, type Pose } from '../core/anim.ts';
import { Brain, type BrainHost } from '../core/brain.ts';
import type { NavCell, NavGrid, Poi } from '../core/nav.ts';
import { Rng, clamp, damp, dampAngle, smoothDampAngle, wrapAngle } from '../core/rng.ts';
import { settleYaw } from '../core/facing.ts';
import {
  JumpPoseLayer, canonicalJumpMotion, jumpMotionIssue, planJump, sampleJumpEdge,
  type JumpGround, type JumpMotion, type JumpPhase, type JumpPlan, type JumpRefusal,
} from '../core/jump.ts';
import { noticeBlock, noticeChance } from '../core/stimulus.ts';
import { familyMotion } from '../core/families.ts';
import type { CreatureWeather } from '../core/creatureWeather.ts';
import type { CreatureRig } from '../render/creatureRig.ts';
import { PHYSICS_DT, CHARACTER_SKIN, type PhysicsCharacter } from './characterPhysics.ts';
import type { PhysicalWorld, Support } from './physicalWorld.ts';

type GotoStep = Extract<StepT, { do: 'goto' }>;

/** How far (m) below the feet the touchdown probe looks for the support Rapier called ground (its grounded reach is ~0.05 m). */
const LANDING_REACH = 0.1;
const GROUND_DROP_MAX = 0.12;
/** Seconds a walk keeps playing through a slow tick while the creature is still being driven (no walk/idle flicker). */
const WALK_HOLD = 0.18;

/** How close (m) the walk comes to an uphill waypoint before it stops and hops the seam instead of stepping it up. */
const SEAM_HOP_APPROACH = 0.5;
/** Scale the authored vertical hop without changing its reach, recovery, or horizontal gait. */
function scaledJumpMotion(motion: JumpMotion, scale: number): JumpMotion {
  const hop = structuredClone(motion);
  hop.apexMin *= scale;
  hop.apexPerMeter *= scale;
  hop.apexMax *= scale;
  return hop;
}


/** A seam hop in progress: what the route was when it launched, to pick up where it left off after the landing. */
interface SeamHop {
  /** the step the brain was running: only it owns the rest of the route */
  step: Brain['current'];
  /** the uphill cell the hop crosses — a landing still short of it walks the seam instead of hopping again */
  crossCell: NavCell;
  /** the route's original destination point */
  dest: [number, number];
  /** the goto's facing to restore after the landing */
  finalYaw: number | null;
  /** takeoff position: a landing back beside it means the hop was stopped mid-flight */
  tookOff: [number, number];
}

interface AgentMotion {
  walkSpeed: number;
  hopHeight: number;
  turnRate: number;
  radius: number;
  height: number;
}

export interface WorldContact {
  kind: 'step' | 'land' | 'rest' | 'bump';
  position: THREE.Vector3;
  direction: THREE.Vector3;
  intensity: number;
  radius: number;
  surface: string;
  colliderId: string;
  terrain: boolean;
}

export interface AgentWorld {
  nav: NavGrid;
  navFor?(species: string): NavGrid;
  physical: PhysicalWorld;
  pois: Poi[];
  time: number;
  /** 0 = day … 1 = full night */
  night: number;
  cameraPosition: THREE.Vector3;
  isNight(): boolean;
  nearestEntity(x: number, z: number, maxDist: number): THREE.Vector3 | null;
  playerTarget: THREE.Vector3 | null;
  emote(kind: string, agent: CreatureAgent): void;
  event(name: string, agent: CreatureAgent): void;
  surfaceContact?(agent: CreatureAgent, contact: WorldContact): void;
  /** Optional (scene.atmosphere.breeze.creatures): how friends feel the wind; with `windAt`, the wind where they stand. */
  breeze?: { lean: number; roll: number; flutter: number; squint: number } | null;
  windAt?(x: number, z: number): { x: number; z: number; gust: number };
  /** Living World (ADR 0066): a stimulus just started a reaction — friends nearby may follow the look. */
  noticed?(agent: CreatureAgent, kind: string, point: THREE.Vector3): void;
}

/** Pose channels the wind layer touches (restored after presentation). */
const BREEZE_CHANNELS = ['lean', 'roll', 'curlSway', 'leaf', 'tailWag', 'eyeOpen'] as const;

export class CreatureAgent implements BrainHost {
  readonly id: string;
  readonly name: string;
  readonly species: string;
  variant: string;
  rig: CreatureRig;
  anim: Animator;
  brain: Brain;
  world: AgentWorld;
  content: Content;
  private motion: AgentMotion;
  readonly pos = new THREE.Vector3();
  private readonly prevPos = new THREE.Vector3();
  physical: PhysicsCharacter;
  yaw = 0;
  speed = 0;
  private accel = 0;
  private commandedSpeed = 0;
  private blockedFor = 0;
  private bumpCollider: string | null = null;
  /** Bounce velocity (m/s) from a friend that walked into this one; decays on its own (see `nudge`). */
  private slowFor = 0;
  private walkingClip = false;
  private nudgeX = 0;
  private nudgeZ = 0;
  private turnRate = 0;
  /** 0..1 progress of the crouch before it sets off from rest */
  private windup = 0;
  /**
   * The editable tunables of this creature's jump (versioned canonical tuning, see core/jump.ts). Change fields freely:
   * each `requestJump` validates the tuning and then works from a snapshot, so a hop already under way is not disturbed.
   */
  jumpMotion: JumpMotion = canonicalJumpMotion();
  /** Why the last `requestJump` said no (null after a yes) */
  lastJumpRefusal: JumpRefusal | null = null;
  private jumpState: JumpPhase = 'grounded';
  private jumpPlan: JumpPlan | null = null;
  private jumpTuning: JumpMotion = canonicalJumpMotion();
  private jumpClock = 0;
  private jumpLanding = 0;
  private readonly jumpDest = new THREE.Vector3();
  private jumpDriveX = 0;
  private jumpDriveZ = 0;
  private jumpLayer: JumpPoseLayer;
  /** Where the last stimulus it noticed happened: the target of `face` and `goto` steps that say "stimulus" */
  readonly stimulus = new THREE.Vector3();
  private hasStimulus = false;
  /** Per reaction with a trigger: stimuli that happened, that were within range, and that it noticed (soak / diagnostics) */
  readonly perceived: Record<string, { heard: number; near: number; noticed: number; missed: { asleep: number; reacting: number; busy: number; cooldown: number; roll: number } }> = {};
  /** How many times a noticed stimulus made it walk over to look (soak / diagnostics) */
  stimulusWalks = 0;
  /** Shake-off in progress (P03 WP5): seconds left on the roll animation, 0 = none. */
  private shakeClock = 0;
  private shakeTime = 0.85;
  private shakeStrength = 0;
  private shakeWeather: CreatureWeather | null = null;
  private shakeSprayed = false;
  /** Spray published at the shake-off's first crest (0..1): the creature-weather system reads and zeroes it. */
  shakeSpray = 0;
  private targetYaw: number | null = null;
  private path: [number, number, number][] = [];
  private pathIdx = 0;
  private desiredSpeed = 0;
  private stopDist = 0;
  private finalYaw: number | null = null;
  /** The route climb under way — a seam handed to `requestJump`, with what it takes to resume the walk after the landing. */
  private seamHop: SeamHop | null = null;
  /** One attempt per crossing: the route array and the index of the uphill waypoint it already tried to hop. */
  private seamTriedRoute: [number, number, number][] | null = null;
  private seamTriedIdx = -1;
  /** True when the last route was given up against an obstacle instead of reaching its destination. */
  private blockedStop = false;
  poi: Poi | null = null;
  /** When set (Studio animation scrubbing), this pose is shown instead of the animator output. */
  poseOverride: Pose | null = null;
  private idleKind: 'look' | 'still' | 'rest' | 'sleep' = 'look';
  private rng: Rng;
  private visits = new Map<string, number>();
  private poiUse = new Map<string, number>();
  private lookAt: THREE.Vector3 | null = null;
  private lookTimer = 0;
  // settling to face the camera (content: creature.motion.facing)
  private idleFor = 0;
  private settleDecided = false;
  private settleTo: number | null = null;
  private settleClock = 0;
  private settleTurn = false;
  private settleVel = { v: 0 };
  /** how many pauses have ended with a turn to face the camera (soak / diagnostics) */
  settles = 0;
  /** how many seam hops the autonomous walk has launched (soak / diagnostics) */
  seamHops = 0;
  private readonly contactPoint = new THREE.Vector3();
  /** How far (m) a body family's rig is lowered so its soles meet the support when the capsule hangs on a lip. */
  private groundDrop = 0;
  private footA = new THREE.Vector3();
  private footB = new THREE.Vector3();
  pose: Pose;
  /** extra visual offsets from world reactions (e.g. ripples) */
  paused = false;
  /**
   * Adaptive simulation activity (Bible 16, ADR 0039): the world's AdaptiveRuntime sets the level and the minimum
   * interval between brain decisions. Motion, physics, animation and passive ledger ticks are never skipped — only
   * the non-urgent AI decision cadence changes, so a creature cannot teleport or lose its path when the camera moves.
   */
  simLevel: 'high' | 'reduced' | 'dormant' = 'high';
  aiInterval = 0;
  private aiAccum = 0;
  /** Diagnostic counters: visual animation evaluations and rig pose applications (should stop while hidden). */
  animEvaluations = 0;
  poseApplications = 0;

  constructor(opts: { id: string; name: string; species: string; variant: string; rig: CreatureRig; content: Content; world: AgentWorld; spawn: NavCell; seed: number }) {
    this.id = opts.id;
    this.name = opts.name;
    this.species = opts.species;
    this.variant = opts.variant;
    this.rig = opts.rig;
    this.content = opts.content;
    this.motion = familyMotion(opts.content, opts.species);
    this.world = opts.world;
    this.rng = new Rng(opts.seed);
    this.anim = new Animator(opts.content.animation, opts.seed + 1);
    this.brain = new Brain(opts.content.behavior, opts.seed + 2);
    this.applySignature(opts.content);
    this.pos.set(opts.spawn.x, opts.spawn.y, opts.spawn.z);
    this.prevPos.copy(this.pos);
    this.physical = this.world.physical.createCharacter(this.pos.x, this.pos.y, this.pos.z, this.motion);
    this.jumpMotion = scaledJumpMotion(this.jumpMotion, this.motion.hopHeight / opts.content.creature.motion.hopHeight);
    this.yaw = this.rng.range(-0.6, 0.6) + opts.content.environment.camera.presets[opts.content.environment.camera.default].yaw * Math.PI / 180;
    this.pose = this.anim.pose;
    this.jumpLayer = new JumpPoseLayer(opts.content.animation);
    this.anim.onEvent = (name) => {
      if (name.startsWith('emote:')) this.world.emote(name.slice(6), this);
      else this.world.event(name, this);
    };
  }

  setContent(content: Content): void {
    const oldMotion = this.motion;
    this.content = content;
    this.motion = familyMotion(content, this.species);
    this.anim.setDef(content.animation);
    this.brain.setDef(content.behavior);
    this.applySignature(content);
    this.jumpLayer.setDef(content.animation);
    if (oldMotion.radius !== this.motion.radius || oldMotion.height !== this.motion.height) this.rebindPhysical();
  }

  // ───────────────────────────────────────────── jump

  /** Where the hop is in its sequence: crouch and face the landing, launch and fly until the physical touchdown, settle. */
  get jumpPhase(): JumpPhase {
    return this.jumpState;
  }

  /** The plan of the hop in progress (launch speed, flight ticks, air speed), null when grounded. */
  get jumpPlanned(): Readonly<JumpPlan> | null {
    return this.jumpPlan;
  }

  /**
   * Hop to the supported point (x, z). Refused (false, with `lastJumpRefusal`) unless the hop is physically possible and
   * policy-safe: it must be standing still on support, the landing must be real support (the surface the cast finds, not a
   * nav height) within reach and step limits, the straight edge must stay on walkable terrain with no level change beyond
   * one step (so no water wall or cliff fence is ever crossed, however high the arc), and a terrain-to-terrain hop must also
   * stay inside the nav's reachable region. Normal routing is untouched: this never reads or widens `NavGrid` policy.
   * On success the agent crouches and faces the landing, launches through the physical character, flies on the same
   * driver and recovers after the physical touchdown.
   */
  requestJump(x: number, z: number): boolean {
    const refuse = (why: JumpRefusal) => {
      this.lastJumpRefusal = why;
      return false;
    };
    const m = this.jumpMotion;
    if (this.jumpState !== 'grounded' || !this.physical.grounded || this.poseOverride || this.speed > 0.1) return refuse('busy');
    if (jumpMotionIssue(m)) return refuse('tuning');
    if (!Number.isFinite(x) || !Number.isFinite(z)) return refuse('target');
    const world = this.world.physical, nav = this.routeGrid, cfg = this.physical.config;
    const { x: ox, y: oy, z: oz } = this.pos;
    const dist = Math.hypot(x - ox, z - oz);
    if (dist < m.minReach || dist > m.maxReach) return refuse('reach');
    const land = world.supportAt(x, oy + m.maxRise + 0.05, z, m.maxRise + m.maxDrop + 0.1);
    const spot = world.layout.sample(x, z);
    if (!land || !spot?.walkable || (land.terrain && Math.abs(land.y - spot.y) > 0.03)) return refuse('support');
    // terrain to terrain is a routed hop: both ends on walkable nav cells within one level step, connected by a normal path
    const takeoff = world.supportAt(ox, oy + 0.05, oz, 0.2);
    const routed = !!takeoff?.terrain && land.terrain;
    if (routed) {
      const from = this.cellHere(), to = nav.cellAt(x, z);
      if (!from || !to?.walkable || Math.abs(to.level - from.level) > nav.maxStep || !nav.findPath(from, to)) return refuse('region');
    }
    const ground: JumpGround = {
      sample: (sx, sz) => world.layout.sample(sx, sz),
      routable: routed ? (sx, sz) => nav.cellAt(sx, sz)?.walkable === true : undefined,
    };
    const edge = sampleJumpEdge(ground, ox, oz, x, z, cfg.radius, cfg.maxStep);
    if ('refusal' in edge) return refuse(edge.refusal);
    const plan = planJump(m, cfg.gravity, PHYSICS_DT, dist, land.y - oy, (arc) =>
      edge.profile.every((s) => !s.interior || arc(s.d) >= s.y - oy + m.clearance));
    if ('refusal' in plan) return refuse(plan.refusal);
    this.lastJumpRefusal = null;
    this.jumpTuning = structuredClone(m);
    this.jumpPlan = plan;
    this.jumpDest.set(x, land.y, z);
    this.jumpState = 'anticipation';
    this.jumpClock = this.jumpLanding = 0;
    this.path = [];
    this.pathIdx = 0;
    this.commandedSpeed = 0;
    this.finalYaw = null;
    this.targetYaw = Math.atan2(x - ox, z - oz);
    this.settleTurn = false;
    this.settleDecided = true;
    this.settleTo = null;
    this.anim.stopAction();
    this.lookAt = new THREE.Vector3(x, land.y + 0.3, z);
    this.lookTimer = m.anticipation.time + m.anticipation.alignWait + plan.flightTime + m.recovery.time;
    return true;
  }

  /**
   * A seam in the route: the current waypoint stands one step higher. Once the walk has carried it to within
   * `SEAM_HOP_APPROACH` of the lip, the crossing belongs to a hop: it stops, keeps facing the landing, and asks
   * `requestJump` — the crouch that plays is the cue. One attempt per crossing: whatever refuses the hop (support,
   * policy, power) marks the crossing tried, and the ordinary collision-driven walk steps the seam up on its own;
   * only a mid-bounce 'busy' is retried. Returns false while the crossing owns the motion (the walk speed is zeroed).
   */
  private stepSeamHop(wp: readonly [number, number, number], dist: number): boolean {
    if (dist > SEAM_HOP_APPROACH) return true;
    if (this.path === this.seamTriedRoute && this.pathIdx === this.seamTriedIdx) return true;
    const nav = this.routeGrid;
    const to = nav.cellAt(wp[0], wp[2]);
    const from = nav.cellAt(this.pos.x, this.pos.z);
    if (!from?.walkable || !to?.walkable || to.level - from.level !== 1) return true;
    if (this.speed <= 0.1) {
      const m = this.jumpMotion;
      // the uphill cell centre sits barely past the seam: a target inside `minReach` is stretched along the bearing
      let x = wp[0], z = wp[2];
      if (dist < m.minReach) {
        const s = (m.minReach + 0.04) / (dist || 1);
        x = this.pos.x + (wp[0] - this.pos.x) * s;
        z = this.pos.z + (wp[2] - this.pos.z) * s;
      }
      const last = this.path[this.path.length - 1];
      // snapshot before `requestJump`: it clears the route and the goto's facing along with it
      const step = this.brain.current, finalYaw = this.finalYaw, tookOff: [number, number] = [this.pos.x, this.pos.z];
      if (this.requestJump(x, z)) {
        this.seamHops++;
        this.seamHop = { step, crossCell: to, dest: [last[0], last[2]], finalYaw, tookOff };
      } else if (this.lastJumpRefusal !== 'busy') {
        this.seamTriedRoute = this.path;
        this.seamTriedIdx = this.pathIdx;
      }
    }
    return false;
  }

  /**
   * The seam hop landed: pick the route up where it left off. Replan from the landing to the destination the goto
   * was walking to, restore its facing, and carry on as the same motion — the goto's own speed, stop distance and
   * poi survived the hop untouched. The route is dropped where it landed when the goto that launched the hop is no
   * longer running, or when the hop made no progress (it clipped something the planner could not see): the brain
   * decides what happens next. A landing still short of the crossing walks the rest of it — never hop the same seam
   * twice.
   */
  private resumeSeamRoute(seam: SeamHop): void {
    if (this.brain.current !== seam.step) return;
    if (Math.hypot(this.pos.x - seam.tookOff[0], this.pos.z - seam.tookOff[1]) < 0.15) return;
    const nav = this.routeGrid;
    const start = this.cellHere();
    const destCell = nav.cellAt(seam.dest[0], seam.dest[1]);
    if (!start || !destCell?.walkable) return;
    const cells = nav.findPath(start, destCell);
    if (!cells) return;
    const pts = nav.smoothPath(cells, [this.pos.x, this.pos.z]);
    if (destCell === cells[cells.length - 1] && (pts.length < 2 || nav.lineOfSight(pts[pts.length - 2][0], pts[pts.length - 2][2], seam.dest[0], seam.dest[1])))
      pts[pts.length - 1] = [seam.dest[0], pts[pts.length - 1][1], seam.dest[1]];
    this.path = pts;
    this.pathIdx = Math.min(1, pts.length - 1);
    this.blockedFor = 0;
    this.finalYaw = seam.finalYaw;
    for (let i = this.pathIdx; i < pts.length; i++) {
      if (nav.cellAt(pts[i][0], pts[i][2]) === seam.crossCell) {
        this.seamTriedRoute = pts;
        this.seamTriedIdx = i;
        break;
      }
    }
  }

  private get routeGrid(): NavGrid {
    return this.world.navFor?.(this.species) ?? this.world.nav;
  }

  /**
   * Neutral fixture walk: straight at (x, z) at walking speed. No A*, no nav policy; collision stays physical, so a solid in
   * the way blocks it (and the usual blocked timer ends the walk). Ignored while a hop is in progress.
   */
  trialWalk(x: number, z: number): void {
    if (this.jumpState !== 'grounded' || !Number.isFinite(x) || !Number.isFinite(z)) return;
    this.path = [[x, this.pos.y, z]];
    this.pathIdx = 0;
    this.blockedFor = 0;
    this.blockedStop = false;
    this.stopDist = 0;
    this.finalYaw = null;
    this.poi = null;
    this.desiredSpeed = this.motion.walkSpeed;
    this.idleKind = 'look';
  }

  private endJump(): void {
    this.jumpState = 'grounded';
    this.jumpPlan = null;
    this.jumpClock = this.jumpLanding = 0;
    this.jumpDriveX = this.jumpDriveZ = 0;
    this.windup = 0;
    const seam = this.seamHop;
    this.seamHop = null;
    if (seam) this.resumeSeamRoute(seam);
  }

  /** Before the physical step: the crouch clock, the launch, and the horizontal drive toward the landing while in the air. */
  private stepJumpBefore(dt: number): void {
    const m = this.jumpTuning, plan = this.jumpPlan;
    this.jumpDriveX = this.jumpDriveZ = 0;
    if (this.jumpState === 'anticipation' && plan) {
      this.jumpClock += dt;
      const t = m.anticipation;
      const faced = Math.abs(wrapAngle(Math.atan2(this.jumpDest.x - this.pos.x, this.jumpDest.z - this.pos.z) - this.yaw)) <= t.faceTolerance;
      if (this.jumpClock >= t.time && (faced || this.jumpClock >= t.time + t.alignWait)) {
        if (this.physical.jump(plan.launchSpeed)) {
          this.jumpState = 'airborne';
          this.jumpClock = 0;
        } else {
          this.lastJumpRefusal = 'launch';
          this.endJump();
        }
      }
    }
    if (this.jumpState === 'airborne' && plan) {
      const rx = this.jumpDest.x - this.pos.x, rz = this.jumpDest.z - this.pos.z;
      const left = Math.hypot(rx, rz);
      if (left > 1e-6) {
        const step = Math.min(plan.airSpeed * dt, left) / left;
        this.jumpDriveX = rx * step;
        this.jumpDriveZ = rz * step;
      }
    }
  }

  /** After the physical step: the physical touchdown ends the flight, then the recovery clock runs out. */
  private stepJumpAfter(dt: number): void {
    const m = this.jumpTuning, plan = this.jumpPlan;
    if (this.jumpState === 'airborne' && plan) {
      this.jumpClock += dt;
      if (this.physical.grounded) {
        this.jumpState = 'recovery';
        this.jumpClock = 0;
        this.jumpLanding = this.physical.landingSpeed;
      } else if (this.jumpClock > plan.flightTime + m.airborneGrace) this.endJump(); // never stuck in the air: gravity carries on, the brain takes over
    } else if (this.jumpState === 'recovery') {
      this.jumpClock += dt;
      if (this.jumpClock >= m.recovery.time) this.endJump();
    }
  }

  // ───────────────────────────────────────────── BrainHost

  /** Capsule radius (m): how much room this friend takes up. */
  get bodyRadius(): number {
    return this.physical.config.radius;
  }

  /** 0 for an awake friend; near 1 for one that is resting or asleep and should not be shoved around. */
  get restingShare(): number {
    return !this.path.length && (this.idleKind === 'rest' || this.idleKind === 'sleep') ? 1 : 0;
  }

  /** Spring away: add bounce velocity (m/s). Ignored mid-hop. */
  nudge(vx: number, vz: number): void {
    if (this.jumpState !== 'grounded') return;
    this.nudgeX += vx;
    this.nudgeZ += vz;
    const m = Math.hypot(this.nudgeX, this.nudgeZ);
    const cap = this.motion.walkSpeed * 2.2;
    if (m > cap) { this.nudgeX *= cap / m; this.nudgeZ *= cap / m; }
  }

  isNight(): boolean {
    return this.world.isNight();
  }

  private cellHere(): NavCell | undefined {
    const nav = this.routeGrid;
    const c = nav.cellAt(this.pos.x, this.pos.z);
    return c?.walkable ? c : nav.nearestWalkable(this.pos.x, this.pos.z, 1.5);
  }

  goto(step: GotoStep): boolean {
    const nav = this.routeGrid;
    const start = this.cellHere();
    if (!start) return false;
    const reach = nav.reachable(start);
    let dest: NavCell | undefined;
    let destPoint: [number, number] | null = null;
    this.finalYaw = null;
    this.blockedStop = false;
    this.stopDist = step.near ?? 0;
    this.poi = null;
    if (step.target === 'poi') {
      const cands = this.world.pois.filter((p) => (!step.tag || p.tags.includes(step.tag)) && p.cell && reach.has(nav.get(p.cell.gx, p.cell.gz)!));
      if (!cands.length) return false;
      const habitat = owningHabitat(this.content, start.tileId);
      const local = this.brain.current?.id === 'explore_object'
        ? this.content.behavior.living?.discoveries?.[habitat] : undefined;
      const favorites = local && this.rng.chance(local.chance)
        ? cands.filter(p => owningHabitat(this.content, p.tileId) === habitat && local.tags.some(tag => p.tags.includes(tag))) : [];
      const scored = (favorites.length ? favorites : cands).map((p) => {
        const d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
        const used = this.poiUse.get(p.id) ?? -1e9;
        const recency = Math.max(0, 1 - (this.world.time - used) / 240);
        return { p, s: this.rng.next() * 1.2 - d * 0.12 - recency * 1.5 };
      });
      scored.sort((a, b) => b.s - a.s);
      const poi = scored[0].p;
      this.poi = poi;
      this.poiUse.set(poi.id, this.world.time);
      if (favorites.length && local) this.brain.continueWith(local.steps);
      dest = nav.get(poi.cell!.gx, poi.cell!.gz)!;
      destPoint = [poi.x, poi.z];
      this.finalYaw = poi.facing;
    } else if (step.target === 'random' || step.target === 'explore') {
      const radius = step.radius ?? 2;
      const pool = [...reach].filter((c) => c !== start && Math.hypot(c.x - this.pos.x, c.z - this.pos.z) <= radius && Math.hypot(c.x - this.pos.x, c.z - this.pos.z) > 0.6);
      if (!pool.length) return false;
      if (step.target === 'explore') {
        pool.sort((a, b) => (this.visits.get(a.key) ?? 0) - (this.visits.get(b.key) ?? 0) + (this.rng.next() - 0.5) * 2.5);
        dest = pool[Math.floor(this.rng.next() * Math.min(5, pool.length))];
      } else dest = this.rng.pick(pool);
      destPoint = [dest.x + this.rng.range(-0.12, 0.12), dest.z + this.rng.range(-0.12, 0.12)];
    } else if (step.target === 'player') {
      const t = this.world.playerTarget;
      if (!t) return false;
      dest = nav.cellAt(t.x, t.z);
      if (!dest?.walkable || !reach.has(dest)) dest = [...reach].sort((a, b) => Math.hypot(a.x - t.x, a.z - t.z) - Math.hypot(b.x - t.x, b.z - t.z))[0];
      destPoint = [t.x, t.z];
    } else if (step.target === 'stimulus') {
      if (!this.hasStimulus) return false;
      const s = this.stimulus;
      if (step.near && this.brain.current?.id === 'greet_friend') {
        // Walk to an open spot beside the inviter. Stopping short of the final waypoint
        // alone can send a short route around a fence and straight through the friend's spot.
        const camera = this.world.cameraPosition;
        const dx = camera.x - s.x, dz = camera.z - s.z;
        const len = Math.hypot(dx, dz) || 1;
        let best = Infinity;
        for (const cell of reach) {
          const x = cell.x - s.x, z = cell.z - s.z;
          const distance = Math.hypot(x, z);
          if (distance < step.near || distance > step.near + nav.cs * nav.sub) continue;
          const travel = Math.hypot(cell.x - this.pos.x, cell.z - this.pos.z);
          const score = travel + Math.abs(x * dx + z * dz) / len + distance - step.near;
          // Prefer a direct view but allow an approach around low scenery.
          const cost = score + (nav.lineOfSight(cell.x, cell.z, s.x, s.z, 0) ? 0 : step.near);
          if (cost >= best) continue;
          dest = cell;
          best = cost;
        }
        if (!dest || dest === start) return true; // already together or no safe approach: answer in place
        this.stopDist = 0;
      } else {
        dest = nav.cellAt(s.x, s.z);
        if (!dest?.walkable || !reach.has(dest)) dest = [...reach].sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
        destPoint = [s.x, s.z];
      }
      this.lookAt = s.clone();
      this.lookTimer = 4;
    } else if (step.target === 'entity') {
      const e = this.world.nearestEntity(this.pos.x, this.pos.z, 4);
      if (!e) return false;
      dest = [...reach].sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
      destPoint = [dest.x, dest.z];
      this.lookAt = e.clone();
    }
    if (!dest) return false;
    const cells = nav.findPath(start, dest);
    if (!cells) return false;
    const here = nav.cellAt(this.pos.x, this.pos.z);
    const pts = nav.smoothPath(cells, here?.walkable ? [this.pos.x, this.pos.z] : undefined);
    if (!here?.walkable) pts.unshift([this.pos.x, this.pos.y, this.pos.z]);
    if (destPoint && nav.cellAt(destPoint[0], destPoint[1]) === dest) {
      const from = pts.at(-2) ?? pts[0];
      if (nav.lineOfSight(from[0], from[2], destPoint[0], destPoint[1])) pts[pts.length - 1] = [destPoint[0], dest.y, destPoint[1]];
    }
    this.path = pts;
    this.pathIdx = Math.min(1, pts.length - 1);
    this.blockedFor = 0;
    const energy = this.brain.needs.energy;
    this.desiredSpeed = this.motion.walkSpeed * (step.speed ?? 1) * (0.75 + 0.35 * energy);
    this.idleKind = 'look';
    if (step.target === 'stimulus') this.stimulusWalks++;
    return true;
  }

  moving(): boolean {
    return this.path.length > 0;
  }

  /** True when the last route ended against an obstacle instead of at its destination — a blocked arrival, not a reached one. */
  get blocked(): boolean {
    return this.blockedStop;
  }

  /** Walk to a spot (nearest reachable cell) and stay around there: a gathering. Returns whether a path exists. */
  gatherAt(x: number, y: number, z: number, holdSeconds: number): boolean {
    this.stimulus.set(x, y, z);
    this.hasStimulus = true;
    this.brain.interrupt(holdSeconds);
    this.poi = null;
    return this.goto({ do: 'goto', target: 'stimulus', speed: 0.9 } as Parameters<CreatureAgent['goto']>[0]);
  }

  /** A passing glance yields to scripted gaze, sleep and jump anticipation. */
  noticeFriend(other: CreatureAgent, duration: number): void {
    if (this.lookTimer || this.brain.sleeping || this.jumpState !== 'grounded' || this.poseOverride) return;
    this.glanceAt(other.pos.x, other.pos.y + other.motion.height / 2, other.pos.z, duration);
  }

  /** A glance that yields like noticeFriend's (scripted gaze, sleep, hops, pose preview): true if it took. */
  glanceIfFree(p: THREE.Vector3, seconds: number): boolean {
    if (this.lookTimer || this.brain.sleeping || this.jumpState !== 'grounded' || this.poseOverride) return false;
    this.glanceAt(p.x, p.y, p.z, seconds);
    return true;
  }

  /** Where the cursor invites the eyes (null = nowhere); the lowest gaze priority, under every scripted look. */
  private cursorGaze: THREE.Vector3 | null = null;
  private cursorLooking = false;
  private cursorHold = 0;
  private readonly cursorLook = new THREE.Vector3();
  /** Living World: the world offers the cursor (or the camera, when the cursor is on this friend). Returns whether it is looking at it. */
  setCursorGaze(p: THREE.Vector3 | null): boolean {
    this.cursorGaze = p;
    return this.cursorLooking;
  }

  /** Turn the head toward a point for a moment (a friend nearby, something interesting). */
  glanceAt(x: number, y: number, z: number, seconds: number): void {
    this.lookAt = new THREE.Vector3(x, y, z);
    this.lookTimer = seconds;
  }

  face(target: 'poi' | 'camera' | 'entity' | 'water' | 'random' | 'stimulus'): void {
    let yaw: number | null = null;
    const toward = (x: number, z: number) => Math.atan2(x - this.pos.x, z - this.pos.z);
    if (target === 'stimulus' && this.hasStimulus) {
      yaw = toward(this.stimulus.x, this.stimulus.z);
      this.lookAt = this.stimulus.clone();
      this.lookTimer = 4;
    } else if (target === 'poi' && this.poi) yaw = this.poi.facing;
    else if (target === 'camera') yaw = toward(this.world.cameraPosition.x, this.world.cameraPosition.z);
    else if (target === 'water' && this.poi) yaw = toward(this.poi.focus[0], this.poi.focus[2]);
    else if (target === 'entity') {
      const e = this.world.nearestEntity(this.pos.x, this.pos.z, 5);
      if (e) {
        yaw = toward(e.x, e.z);
        this.lookAt = e.clone();
        this.lookTimer = 3;
      }
    } else if (target === 'random') yaw = this.rng.range(-Math.PI, Math.PI);
    this.targetYaw = yaw;
    this.settleDecided = true; // an explicit facing wins over the idle settle
    this.settleTo = null;
    if (target === 'poi' && this.poi) {
      this.lookAt = new THREE.Vector3(...this.poi.focus);
      this.lookTimer = 4;
    }
    if (target === 'camera') {
      this.lookAt = this.world.cameraPosition.clone();
      this.lookTimer = 3;
    }
  }

  turning(): boolean {
    return this.targetYaw !== null && Math.abs(wrapAngle(this.targetYaw - this.yaw)) > 0.08;
  }

  playClip(name: string): number {
    return this.anim.play(name, this.tempo);
  }

  /** Gesture playback rate of this body form (behavior.signatures[species].tempo; 1 = the authored speed). */
  tempo = 1;

  /** This body form's own flourish and tempo (Art & Feeling First, ADR 0060); none = the shared gestures at authored speed. */
  private applySignature(content: Content): void {
    const sig = content.behavior.signatures && Object.hasOwn(content.behavior.signatures, this.species) ? content.behavior.signatures[this.species] : undefined;
    this.brain.signature = sig?.steps ?? null;
    this.tempo = sig?.tempo ?? 1;
  }

  clipDone(): boolean {
    return this.anim.actionDone();
  }

  idle(kind: 'look' | 'still' | 'rest' | 'sleep'): void {
    this.idleKind = kind;
  }

  emote(kind: string): void {
    this.world.emote(kind, this);
  }

  /**
   * Something happened in the world at (x, y, z): a leaf or a petal reached the ground. A reaction that listens for it
   * (content: behavior.reactions.*.trigger) may start, depending on how close it was, how curious the creature is and
   * what it is doing. Returns true if it did.
   */
  perceive(kind: string, x: number, y: number, z: number): boolean {
    return this.perceiveStimulus(kind, x, y, z, 1);
  }

  /**
   * The world changed around the creature: rain set in, it walked up to a puddle or a settling patch of snow, a
   * butterfly drifted close. The world calls this on the transition itself, not every frame, and passes what the
   * reaction should be about — the shelter to head for, the puddle to splash in. `strength` 0..1 scales how likely the
   * creature is to notice it (0 = it never does). Returns true if a reaction started.
   */
  context(kind: string, position: THREE.Vector3, strength = 1): boolean {
    return this.perceiveStimulus(kind, position.x, position.y, position.z, clamp(strength, 0, 1));
  }

  /** Why the last stimulus was not taken: busy (a behaviour it would not put down, a reaction, mid-hop) or it chose not to; null = taken. */
  lastMiss: 'busy' | 'ignored' | null = null;

  private perceiveStimulus(kind: string, x: number, y: number, z: number, chanceScale: number): boolean {
    // busy (worth trying again soon) only when a listening reaction was blocked by what it is doing; a declined roll, or
    // nothing listening, is 'ignored' — one roll per moment, never one per retry
    this.lastMiss = 'busy';
    if (this.paused || this.jumpState !== 'grounded') return false;
    let declined = false, blocked = false;
    const dist = Math.hypot(x - this.pos.x, z - this.pos.z);
    const cur = this.brain.current;
    const state = { dist, curiosity: this.brain.needs.curiosity, sleeping: this.brain.sleeping, current: cur ? { kind: cur.kind, id: cur.id } : null };
    for (const [name, r] of Object.entries(this.content.behavior.reactions)) {
      const t = r.trigger;
      if (!t || !(t.stimuli as readonly string[]).includes(kind)) continue;
      const seen = (this.perceived[name] ??= { heard: 0, near: 0, noticed: 0, missed: { asleep: 0, reacting: 0, busy: 0, cooldown: 0, roll: 0 } });
      seen.heard++;
      if (dist <= t.radius) seen.near++;
      const block = noticeBlock(t, state);
      if (block) {
        if (block !== 'far') seen.missed[block]++;
        if (block === 'reacting' || block === 'busy') blocked = true;
        continue;
      }
      if (!this.rng.chance(noticeChance(t, state) * chanceScale)) {
        declined = true;
        seen.missed.roll++;
        continue;
      }
      if (this.brain.react(name, this)) {
        this.stimulus.set(x, y, z);
        this.hasStimulus = true;
        this.poi = null; // what it looks at now is the stimulus, not the object it was visiting
        seen.noticed++;
        this.world.noticed?.(this, kind, this.stimulus);
        this.lastMiss = null;
        return true;
      }
      seen.missed.cooldown++; // the reaction's own cooldown (or a reaction in progress) said no
      blocked = true;
    }
    this.lastMiss = declined || !blocked ? 'ignored' : 'busy';
    return false;
  }

  special(name: string, duration = 2): number {
    this.world.event(name, this);
    return duration;
  }

  stop(): void {
    this.path = [];
    this.anim.stopAction();
  }

  // ───────────────────────────────────────────── per frame

  update(dt: number, presentation = true): void {
    this.prevPos.copy(this.pos);
    const motion = this.motion;
    const travelProfile = this.content.families.families[this.species]?.travel;
    const jumping = this.jumpState !== 'grounded';
    let aiDt = dt;
    if (this.aiInterval > 0) {
      this.aiAccum += dt;
      if (this.aiAccum + 1e-9 < this.aiInterval) aiDt = 0;
      else { aiDt = this.aiAccum; this.aiAccum = 0; }
    } else this.aiAccum = 0;
    if (!this.paused && !jumping && aiDt > 0) this.brain.update(aiDt, this);

    // follow path
    let wantSpeed = 0;
    let dx = 0, dz = 0, dist = 0;
    if (this.path.length && !jumping) {
      const wp = this.path[this.pathIdx];
      dx = wp[0] - this.pos.x;
      dz = wp[2] - this.pos.z;
      dist = Math.hypot(dx, dz);
      const isLast = this.pathIdx === this.path.length - 1;
      const remaining = dist + this.remainingAfter(this.pathIdx);
      if ((isLast && (dist < 0.05 || remaining <= this.stopDist)) || (!isLast && dist < 0.025)) {
        if (isLast) {
          this.path = [];
          this.blockedStop = false;
          // the goto's own facing wins over the stale walk bearing at the destination (an explicit turn still overrides: it sets targetYaw after)
          if (this.finalYaw !== null) this.targetYaw = this.finalYaw;
        } else this.pathIdx++;
        dist = 0;
      } else {
        const want = Math.atan2(dx, dz);
        const err = Math.abs(wrapAngle(want - this.yaw));
        this.targetYaw = want;
        wantSpeed = this.desiredSpeed * clamp(1 - err / 1.2, 0, 1) * clamp(remaining / 0.35, 0.35, 1);
        if (!this.lookTimer) this.lookAt = new THREE.Vector3(wp[0], this.pos.y + 0.3, wp[2]);
        // the waypoint ahead stands a step higher: the crossing belongs to a hop, not to the walk
        if (!this.stepSeamHop(wp, dist)) wantSpeed = 0;
      }
    }
    // anticipation: standing still, it crouches a moment before it sets off (the animator draws the crouch)
    const ant = this.content.animation.procedural.inertia.anticipation;
    if (wantSpeed > 0.05 && this.commandedSpeed < 0.04 && ant.time > 0) {
      this.windup = Math.min(1, this.windup + dt / ant.time);
      if (this.windup < 1) wantSpeed = 0;
    } else this.windup = 0;
    this.stepJumpBefore(dt);
    if (this.jumpState === 'anticipation') this.windup = clamp(this.jumpClock / Math.max(1e-6, this.jumpTuning.anticipation.time), 0, 1);
    this.commandedSpeed = damp(this.commandedSpeed, wantSpeed, wantSpeed > this.commandedSpeed ? travelProfile?.drive ?? 4 : travelProfile?.brake ?? 7, dt);
    this.settleToCamera(dt);
    const prevYaw = this.yaw;
    if (this.targetYaw !== null) {
      // a settle turn eases in from rest and out onto its target at a limited speed; a walking turn follows its path quickly
      this.yaw = this.settleTurn
        ? smoothDampAngle(this.yaw, this.targetYaw, this.settleVel, this.content.creature.motion.facing.turnTime, this.content.creature.motion.facing.turnSpeed * (this.motion.turnRate / this.content.creature.motion.turnRate) * (Math.PI / 180), dt)
        : dampAngle(this.yaw, this.targetYaw, motion.turnRate, dt);
      // a settle turn is finished only once it has come to rest (a hard stop at speed would read as a twitch)
      const arrived = this.settleTurn ? Math.abs(wrapAngle(this.targetYaw - this.yaw)) < 0.01 && Math.abs(this.settleVel.v) < 0.03 : !this.turning();
      if (!this.path.length && arrived) {
        this.targetYaw = null;
        this.settleTurn = false;
        this.settleVel.v = 0;
      }
    }
    this.turnRate = dt > 0 ? wrapAngle(this.yaw - prevYaw) / dt : 0;
    // Facing eases toward the route, but translation follows the checked segment, not a curved shortcut through a corner.
    const travel = dist ? Math.min(dist, this.commandedSpeed * dt) / dist : 0;
    const driveX = jumping ? this.jumpDriveX : dx * travel, driveZ = jumping ? this.jumpDriveZ : dz * travel;
    // a bounce from a friend adds to the walk and fades quickly: they spring apart, nothing is dragged
    let bounceX = 0, bounceZ = 0;
    if (this.nudgeX !== 0 || this.nudgeZ !== 0) {
      bounceX = this.nudgeX * dt; bounceZ = this.nudgeZ * dt;
      const fade = Math.exp(-this.content.creature.motion.crowd.decay * dt);
      this.nudgeX *= fade; this.nudgeZ *= fade;
      if (Math.abs(this.nudgeX) + Math.abs(this.nudgeZ) < 1e-3) this.nudgeX = this.nudgeZ = 0;
    }
    this.physical.advance(driveX + bounceX, driveZ + bounceZ);
    const { feet, velocity, wall } = this.physical;
    this.pos.set(feet.x, feet.y, feet.z);
    this.stepJumpAfter(dt);
    const prevSpeed = this.speed;
    this.speed = Math.hypot(velocity.x, velocity.z);
    this.accel = (this.speed - prevSpeed) / dt;
    if (this.path.length && wantSpeed > 0.05 && this.speed < this.commandedSpeed * 0.2) {
      this.blockedFor += dt;
      if (this.blockedFor > 0.45) {
        this.blockedStop = true;
        this.stop();
      }
    } else this.blockedFor = 0;
    if (this.speed > 0.002) {
      const cell = this.routeGrid.cellAt(this.pos.x, this.pos.z);
      if (cell) this.visits.set(cell.key, (this.visits.get(cell.key) ?? 0) + dt);
    }
    if (wall && !this.poseOverride) {
      const hit = this.world.physical.describe(wall.collider);
      if (hit.colliderId !== this.bumpCollider) {
        const force = -(driveX * wall.normal1.x + driveZ * wall.normal1.z) / (motion.walkSpeed * dt);
        this.world.surfaceContact?.(this, {
          ...hit, kind: 'bump', terrain: false, radius: this.physical.config.radius,
          position: new THREE.Vector3().copy(wall.witness1),
          direction: new THREE.Vector3(driveX, 0, driveZ).normalize(), intensity: clamp(force, 0, 1),
        });
      }
      this.bumpCollider = hit.colliderId;
    } else if (this.commandedSpeed < 0.03 || this.speed > this.commandedSpeed * 0.8) this.bumpCollider = null;
    if (this.pos.y < this.world.physical.fallLimit) {
      const safe = this.routeGrid.nearestWalkable(this.pos.x, this.pos.z, Infinity);
      if (safe) this.teleport(safe);
    }

    // Visual presentation: animation evaluation, rig posing, shake, support settle. Logical-only hidden updates skip
    // all of this; the brain, path following, steering, physics and contacts above still run every substep.
    if (!presentation) return;
    // base clip from locomotion / idle state
    let base = 'idle';
    if (this.jumpState !== 'grounded') base = 'idle'; // the hop is the physical translation: no gait, no rest pose under it
    else if ((this.speed > 0.06 || (this.walkingClip && this.slowFor < WALK_HOLD && this.commandedSpeed > 0.05)) && this.physical.grounded) base = 'walk';
    else if (this.idleKind === 'rest') base = 'rest';
    else if (this.idleKind === 'sleep') base = 'sleep';
    // a step that stalls for a tick must not flick walk→idle→walk: it leaves the walk only after a real pause
    this.slowFor = this.speed > 0.06 ? 0 : this.slowFor + dt;
    this.walkingClip = base === 'walk';
    this.anim.setBase(base);

    // gaze
    const free = !this.path.length && this.jumpState === 'grounded' && (this.idleKind === 'look' || this.idleKind === 'still') && !this.brain.sleeping;
    if (this.lookTimer > 0) {
      this.lookTimer = Math.max(0, this.lookTimer - dt);
      if (!this.lookTimer) this.lookAt = null;
      this.cursorLooking = false;
    } else if (this.cursorGaze && free) {
      // eye contact with the cursor: eyes and head follow it; held a moment off to the side, the body turns to it too
      this.lookAt = this.cursorLook.set(this.cursorGaze.x, this.cursorGaze.y + 0.15, this.cursorGaze.z);
      this.cursorLooking = true;
      this.cursorHold += dt;
      const yawTo = wrapAngle(Math.atan2(this.cursorGaze.x - this.pos.x, this.cursorGaze.z - this.pos.z) - this.yaw);
      if (this.cursorHold > 0.9 && this.targetYaw === null && this.brain.current?.kind !== 'reaction' && Math.abs(yawTo) > 0.55) {
        this.targetYaw = this.yaw + yawTo * 0.8;
        this.settleDecided = true;
        this.settleTo = null;
        this.cursorHold = 0;
      }
    } else if (this.cursorLooking) {
      this.cursorLooking = false;
      this.cursorHold = 0;
      this.lookAt = null;
    } else if (!this.path.length && this.idleKind === 'look' && this.rng.chance(dt * 0.25)) {
      const e = this.world.nearestEntity(this.pos.x, this.pos.z, 2.5);
      this.lookAt = e ? e.clone() : this.rng.chance(0.4) ? this.world.cameraPosition.clone() : null;
      this.lookTimer = this.rng.range(1.5, 3.5);
    }
    let look: { yaw: number; pitch: number } | null = null;
    if (this.lookAt) {
      const dx = this.lookAt.x - this.pos.x, dz = this.lookAt.z - this.pos.z;
      const dy = this.lookAt.y - (this.pos.y + 0.45);
      const yawTo = wrapAngle(Math.atan2(dx, dz) - this.yaw);
      look = { yaw: yawTo, pitch: clamp(Math.atan2(dy, Math.hypot(dx, dz)) / 0.8, -1, 1) };
    }

    const n = this.brain.needs;
    if (this.poseOverride) {
      // Studio animation preview / pose inspection: an explicit pose replaces the animator output
      this.rig.root.position.copy(this.pos);
      this.rig.root.rotation.y = this.yaw;
      this.rig.applyPose(this.poseOverride, this.world.night, undefined, dt);
      return;
    }
    // while hopping the animator sees a body at rest: the translation is the physical world's, the dressing is the jump layer's
    const hopping = this.jumpState !== 'grounded';
    this.animEvaluations++;
    const pose = this.pose = this.anim.update(dt, {
      speed: hopping ? 0 : this.speed,
      accel: hopping ? 0 : this.accel,
      turn: this.turnRate,
      stride: (travelProfile?.stride ?? 1) * motion.walkSpeed * (this.content.animation.clips.walk?.duration ?? 0.6),
      energy: n.energy,
      joy: n.joy,
      curiosity: n.curiosity,
      look,
      windup: this.windup,
    });
    // Lean into a moving turn. The animator's pose is reused, so restore it after presentation.
    const restRoll = pose.roll;
    if (travelProfile && !hopping && base === 'walk') {
      pose.roll = (restRoll ?? 0) - travelProfile.bank * clamp(this.turnRate / motion.turnRate, -1, 1)
        * clamp(this.speed / motion.walkSpeed, 0, 1);
    }
    const windSaved = this.applyBreeze(pose, dt);
    this.jumpLayer.apply(pose, this.jumpTuning, {
      phase: this.jumpState, anticipation: this.windup, vy: this.physical.vy,
      launchSpeed: this.jumpPlan?.launchSpeed ?? 0, landing: this.jumpLanding,
    }, dt);
    this.jumpLanding = 0;
    this.rig.root.position.copy(this.pos);
    this.rig.root.rotation.y = this.yaw;
    this.poseApplications++;
    this.rig.applyPose(pose, this.world.night, this.anim.reach, dt);
    pose.roll = restRoll;
    if (windSaved) for (let i = 0; i < BREEZE_CHANNELS.length; i++) pose[BREEZE_CHANNELS[i]] = windSaved[i];
    this.settleOnSupport(dt);
    if (this.shakeClock > 0) this.stepShake(dt);
    this.emitContacts();
  }

  private readonly windSaved: number[] = [];
  private windClock = 0;
  /**
   * The wind on the body (ADR 0065): lean into a gust that hits the face, brace sideways against one from the side, leaf,
   * curl, ears and tail flutter, eyes narrow facing into it. Added on top of the animator's pose; the caller restores the
   * touched channels after presentation. Returns null when there is no breeze.
   */
  private applyBreeze(pose: Record<string, number>, dt: number): number[] | null {
    const bc = this.world.breeze;
    if (!bc || !this.world.windAt || this.shakeClock > 0) return null;
    const w = this.world.windAt(this.pos.x, this.pos.z);
    const drift = Math.hypot(w.x, w.z);
    if (drift < 1e-6) return null;
    const f = clamp(w.gust + 0.12, 0, 1.2);
    const dx = w.x / drift, dz = w.z / drift;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const front = dx * fx + dz * fz; // > 0: the wind comes from behind
    const side = dx * fz - dz * fx;
    this.windClock += dt;
    const saved = this.windSaved;
    for (let i = 0; i < BREEZE_CHANNELS.length; i++) saved[i] = pose[BREEZE_CHANNELS[i]] ?? 0;
    const t = this.windClock;
    const ph = this.id.length * 1.7;
    const flick = Math.sin(t * 11 + ph) * 0.6 + Math.sin(t * 17.3 + ph * 2.1) * 0.4;
    pose.lean = (pose.lean ?? 0) + Math.max(0, -front) * f * bc.lean - Math.max(0, front) * f * bc.lean * 0.3;
    pose.roll = (pose.roll ?? 0) + side * f * bc.roll;
    pose.curlSway = (pose.curlSway ?? 0) + (side * 0.6 + flick * 0.5) * f * bc.flutter;
    pose.leaf = (pose.leaf ?? 0) + (Math.max(0, -front) * 0.7 + flick * 0.4) * f * bc.flutter;
    pose.tailWag = (pose.tailWag ?? 0) + flick * f * bc.flutter / 40;
    pose.eyeOpen = (pose.eyeOpen ?? 1) * (1 - bc.squint * clamp(w.gust, 0, 1) * Math.max(0, -front));
    return saved;
  }

  /**
   * A capsule wider than the ledge it stands on rests with its centre past the lip, so the feet hang above the lower
   * ground they actually stand over. Probe the support under each sole and lower the rig onto it (Curlet is untouched).
   */
  private settleOnSupport(dt: number): void {
    if (this.species === 'curlet') return;
    let target = 0;
    if (this.physical.grounded) {
      const ground = this.world.physical;
      const a = this.rig.footWorld(0, this.footA);
      const sa = ground.supportAt(a.x, this.pos.y + 0.1, a.z, 0.1 + GROUND_DROP_MAX);
      const b = this.rig.footWorld(1, this.footB);
      const sb = ground.supportAt(b.x, this.pos.y + 0.1, b.z, 0.1 + GROUND_DROP_MAX);
      if (sa && sb) target = clamp(this.pos.y - Math.max(sa.y, sb.y), 0, GROUND_DROP_MAX);
    }
    const drop = target - this.groundDrop;
    const contact = Math.min(Math.max(0, drop), CHARACTER_SKIN);
    this.groundDrop += contact + (drop - contact) * Math.min(1, dt * 14);
    // Keep the posed sole within the contact tolerance during a grounded step.
    if (this.physical.grounded) this.groundDrop = Math.max(this.groundDrop, 0.001);
    this.rig.root.position.y = this.pos.y - this.groundDrop;
  }

  /** Rig contacts may choose when and where to probe, but cannot write a mark without physical support. */
  private emitContacts(): void {
    const hook = this.world.surfaceContact;
    if (!hook || !this.physical.grounded) return;
    // Curlet keeps its authored anatomy-sized prints; other families derive them from their collider.
    const curlet = this.species === 'curlet';
    const d = this.content.creature;
    const bodyPrint = curlet ? (d.body.width / 2) * d.scale : this.motion.radius * 1.7;
    const ground = this.world.physical;
    const { velocity, landingSpeed } = this.physical;
    const landed = landingSpeed > ground.config.gravity * PHYSICS_DT * 2;
    const send = (kind: WorldContact['kind'], point: THREE.Vector3, support: Support, intensity: number, radius: number) => {
      const direction = new THREE.Vector3(velocity.x, 0, velocity.z);
      if (direction.lengthSq() > 1e-6) direction.normalize();
      else if (kind === 'land') direction.set(0, -1, 0);
      else direction.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      hook.call(this.world, this, {
        kind, position: new THREE.Vector3(point.x, support.y, point.z), direction, intensity, radius,
        surface: support.surface, colliderId: support.colliderId, terrain: support.terrain,
      });
    };
    if (landed) {
      const { x, y, z } = this.pos;
      // Rapier reports the capsule grounded while the feet can still hover up to ~0.05 m over support (measured 0.0498 at every
      // landing speed; a lip contact is the same), so the touchdown probe must reach past that, not just 0.045 below the feet.
      const support = ground.supportAt(x, y + 0.045, z, 0.045 + LANDING_REACH);
      if (support) send('land', this.pos, support, Math.min(1, landingSpeed / Math.sqrt(2 * ground.config.gravity * (curlet ? ground.config.height : this.motion.height))), bodyPrint);
    }
    for (const { kind, foot, intensity } of this.anim.contacts) {
      if ((kind === 'land' && landed) || (kind === 'step' && this.speed < 0.06)) continue;
      const fl = this.rig.footWorld(0, this.footA);
      const fr = this.rig.footWorld(1, this.footB);
      const point = kind === 'step' ? (foot === 0 ? fl : fr)
        : this.contactPoint.set((fl.x + fr.x) / 2, Math.min(fl.y, fr.y), (fl.z + fr.z) / 2);
      // Rig points are at the foot mesh centres, not the soles.
      const sole = curlet ? point.y - (d.feet.size[1] / 2) * d.scale : point.y;
      const support = curlet ? ground.supportAt(point.x, sole + 0.045, point.z, 0.09) : ground.supportAt(point.x, point.y + 0.045, point.z, 0.12);
      const stepPrint = curlet ? (Math.sqrt(d.feet.size[0] * d.feet.size[2]) / 2) * d.scale : this.motion.radius * 0.35;
      if (support) send(kind, point, support, intensity, kind === 'step' ? stepPrint : bodyPrint);
    }
  }

  /** True while a shake-off animation is playing (P03 WP5). */
  get shakeActive(): boolean {
    return this.shakeClock > 0;
  }

  /**
   * Start a shake-off. The creature-weather system calls this when a loaded coat has stopped (or turned in place)
   * and asked for it; `weather` is the coat being shaken, `seconds` the play time. Never restarts mid-shake.
   */
  beginShake(strength: number, weather: CreatureWeather, seconds: number): void {
    if (this.shakeClock > 0) return;
    this.shakeStrength = clamp(strength, 0.15, 1);
    this.shakeWeather = weather;
    this.shakeTime = Math.max(0.2, seconds);
    this.shakeClock = this.shakeTime;
    this.shakeSprayed = false;
    this.shakeSpray = 0;
  }

  /**
   * One frame of the shake-off: an eased roll oscillation added on the rig pivot after the pose — a short
   * anticipation lean, then a decaying wiggle. The load comes off the coat while it plays, and the first crest
   * publishes the spray the system turns into an `EnvEvent.shake` puff.
   */
  private stepShake(dt: number): void {
    const total = this.shakeTime;
    const elapsed = total - this.shakeClock;
    this.shakeClock = Math.max(0, this.shakeClock - dt);
    const wx = this.shakeWeather;
    if (!wx) return;
    const k = Math.min(1, elapsed / total);
    let roll = 0;
    const leanEnd = 0.12;
    if (k < leanEnd) {
      // anticipation: it stiffens and leans into the shake
      roll = this.shakeStrength * 0.12 * (k / leanEnd);
    } else {
      const o = (k - leanEnd) / (1 - leanEnd);
      roll = this.shakeStrength * (0.12 + 0.45 * Math.sin(o * Math.PI * 5) * Math.exp(-o * 3));
      if (!this.shakeSprayed && o >= 0.1) {
        this.shakeSprayed = true;
        this.shakeSpray = this.shakeStrength;
      }
      // the motion works the load off (and flings a little water with it)
      wx.snow = Math.max(0, wx.snow - this.shakeStrength * 1.35 * dt);
      wx.wet = Math.max(0, wx.wet - this.shakeStrength * 0.25 * dt);
    }
    this.rig.pivot.rotation.z += roll;
  }

  interpolate(alpha: number, presentation = true): void {
    if (!presentation) return;
    this.rig.root.position.lerpVectors(this.prevPos, this.pos, alpha);
    this.rig.root.position.y -= this.groundDrop;
  }

  rebindPhysical(): void {
    const vy = this.physical.vy;
    this.physical.dispose();
    this.physical = this.world.physical.createCharacter(this.pos.x, this.pos.y, this.pos.z, this.motion);
    this.physical.vy = vy;
    const here = this.world.physical.layout.sample(this.pos.x, this.pos.z);
    if (this.physical.intersectsStatic() || (here && (!here.walkable || this.pos.y < here.y - 0.02))) {
      const safe = this.routeGrid.nearestWalkable(this.pos.x, this.pos.z, Infinity);
      if (safe) this.teleport(safe);
    }
    this.bumpCollider = null;
    this.stop();
    this.endJump();
    this.brain.current = null;
  }

  /**
   * A pause that has gone on a moment sometimes ends with the creature turning to show its face to the camera:
   * the eyes find the lens first, the body follows a beat later (anticipation before the turn). Only while it
   * has nothing of its own to face (no point of interest, no explicit `face`), and never while it sleeps.
   */
  private settleToCamera(dt: number): void {
    const f = this.content.creature.motion.facing;
    const free = f.enabled && this.jumpState === 'grounded' && !this.path.length && this.speed < 0.02 && this.poi === null && (this.idleKind === 'look' || this.idleKind === 'still');
    if (!free) {
      this.idleFor = 0;
      this.settleDecided = false;
      this.settleTo = null;
      this.settleClock = 0;
      return;
    }
    this.idleFor += dt;
    const cam = this.world.cameraPosition;
    if (!this.settleDecided && this.targetYaw === null && this.idleFor > f.delay) {
      this.settleDecided = true;
      this.settleTo = settleYaw(f, this.yaw, Math.atan2(cam.x - this.pos.x, cam.z - this.pos.z), this.rng);
      if (this.settleTo !== null) {
        this.settles++;
        this.settleClock = f.lookLead;
        this.lookAt = cam.clone();
        this.lookTimer = f.lookLead + 2.2;
      }
    }
    if (this.settleTo !== null) {
      this.settleClock -= dt;
      if (this.settleClock <= 0) {
        this.targetYaw = this.settleTo;
        this.settleTurn = true;
        this.settleVel.v = 0;
        this.settleTo = null;
      }
    }
  }

  /** Current path (world points) for the Studio nav overlay. */
  pathPoints(): readonly [number, number, number][] {
    return this.path;
  }

  private remainingAfter(i: number): number {
    let d = 0;
    for (let k = i; k < this.path.length - 1; k++) d += Math.hypot(this.path[k + 1][0] - this.path[k][0], this.path[k + 1][2] - this.path[k][2]);
    return d;
  }

  /** Place the agent on a cell immediately (Studio "spawn here"). */
  teleport(cell: NavCell): void {
    this.path = [];
    this.endJump();
    this.jumpLayer.reset();
    this.commandedSpeed = this.speed = this.blockedFor = 0;
    this.pos.set(cell.x, cell.y, cell.z);
    this.prevPos.copy(this.pos);
    this.physical.reset(cell.x, cell.y, cell.z);
    this.rig.root.position.copy(this.pos);
  }

  get stateLabel(): string {
    const c = this.brain.current;
    if (!c) return 'choosing…';
    return `${c.kind === 'reaction' ? '⚡ ' : ''}${c.kind === 'behavior' ? this.content.behavior.behaviors[c.id]?.label ?? c.id : c.id}${this.brain.sleeping ? ' (asleep)' : ''}`;
  }
}
