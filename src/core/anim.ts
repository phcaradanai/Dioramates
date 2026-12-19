/**
 * Animation core (Bible 06): sparse keyframe clips over named pose channels, layered as
 *   rest → base loop (idle/walk/rest/sleep, crossfaded) → one-shot action (faded in/out)
 *   → mood bias → procedural layers (breath, blinks, saccades, gaze, secondary-motion springs, body inertia).
 * Pure logic; the render rig only reads the resulting Pose (and the per-foot reach for the gait).
 */
import type { AnimationDefT, ClipDefT } from './schema.ts';
import { footReach, gaitReach, inSwing } from './gait.ts';
import { Rng, clamp, damp } from './rng.ts';

export type Pose = Record<string, number>;
export type KeyT = [number, number] | [number, number, string];

const c1 = 1.70158, c3 = c1 + 1;
export const EASES: Record<string, (t: number) => number> = {
  linear: (t) => t,
  smooth: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  back: (t) => 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2,
  elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * Math.PI * 3.2) * Math.exp(-5.2 * t)),
  step: (t) => (t < 1 ? 0 : 1),
};

export function sampleTrack(keys: readonly KeyT[], t: number): number {
  if (!keys.length) return NaN;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i], k1 = keys[i + 1];
    if (t < k1[0]) {
      const span = k1[0] - k0[0];
      const u = span > 0 ? (t - k0[0]) / span : 1;
      const ease = EASES[(k1[2] as string) ?? 'linear'] ?? EASES.linear;
      return k0[1] + (k1[1] - k0[1]) * ease(u);
    }
  }
  return keys[keys.length - 1][1];
}

export function sampleClip(clip: ClipDefT, t: number, out: Pose = {}): Pose {
  for (const [ch, keys] of Object.entries(clip.tracks)) out[ch] = sampleTrack(keys as KeyT[], t);
  return out;
}

export function restPose(def: AnimationDefT): Pose {
  const p: Pose = {};
  for (const [k, c] of Object.entries(def.channels)) p[k] = c.rest;
  return p;
}

interface Layer {
  clip: string;
  time: number;
  weight: number;
  rate: number;
}

interface Spring {
  x: number;
  v: number;
}

export interface AnimInput {
  /** ground speed (u/s) */
  speed: number;
  /** forward acceleration (u/s²) */
  accel: number;
  /** yaw rate (rad/s) */
  turn: number;
  /** stride length per walk cycle (u) */
  stride: number;
  /** 0..1 needs, for expression bias */
  energy: number;
  joy: number;
  curiosity: number;
  /** gaze target relative to the body: yaw offset (rad) and pitch (−1..1) or null */
  look: { yaw: number; pitch: number } | null;
  /** 0..1 progress of the crouch before it sets off from rest (0 or absent = not winding up) */
  windup?: number;
}

const TAU = Math.PI * 2;
const smoothstep01 = (t: number): number => t * t * (3 - 2 * t);
/** A ground contact the animation produced this update: a foot planted (step), the body came down from the air (land) or it settled onto the ground (rest). */
export interface ContactEvent {
  kind: 'step' | 'land' | 'rest';
  /** which foot planted (step only): 0 = left, 1 = right; −1 for the body */
  foot: number;
  /** 0..1, measured from the animation: how high the foot lifted before it came down (step), how hard the body crossed the ground line (land), how far it pressed down (rest) */
  intensity: number;
}

// The ground lines the pose channels cross: a contact is a crossing of one of these, never a timer.
/** A foot is on the ground within this of its step rest (the rig lifts it ~5 cm/u per unit: ~2 mm up in the world). */
const FOOT_GROUND = 0.06;
/** The body is airborne above this lift — the same line the landing squash uses. */
const LIFT_GROUND = 0.015;
/** The body presses down onto the ground below this lift (rest clips settle at −0.03…−0.04). */
const REST_PRESS = -0.01;

export class Animator {
  def: AnimationDefT;
  readonly pose: Pose;
  private base: Layer = { clip: 'idle', time: 0, weight: 1, rate: 1 };
  private prevBase: Layer | null = null;
  private action: (Layer & { fadeOut: boolean; done: boolean }) | null = null;
  private fadingAction: Layer | null = null;
  private rng: Rng;
  private breath = 0;
  private breathAmp: number;
  private breathClock = 0;
  private sighIn = Infinity;
  private breathRng: Rng;
  private blinkIn: number;
  private blinkT = -1;
  private blinkDouble = false;
  private saccadeIn = 1;
  private sacX = 0;
  private sacY = 0;
  private sacTX = 0;
  private sacTY = 0;
  private gazeX = 0;
  private gazeY = 0;
  private bodyTwist = 0;
  private curlBendS: Spring = { x: 0, v: 0 };
  private curlSwayS: Spring = { x: 0, v: 0 };
  private tailS: Spring = { x: 0, v: 0 };
  private leafS: Spring = { x: 0, v: 0 };
  private leanS: Spring = { x: 0, v: 0 };
  private squashS: Spring = { x: 0, v: 0 };
  private crouchS: Spring = { x: 0, v: 0 };
  private lastLift = 0;
  private scratch: Pose = {};
  // the gait kept as anchors instead of a formula: where each foot landed, how far the body has travelled since,
  // and where each foot lifted from — so a planted foot holds exactly, whatever the speed is doing
  private footAnchor: [number, number] = [0, 0];
  private footTraveled: [number, number] = [0, 0];
  private footSwingFrom: [number, number] = [0, 0];
  private footWasSwing: [boolean, boolean] = [false, false];
  private lastGaitPhase = -1;
  private settleT = -1;
  private settleFrom: [number, number] = [0, 0];
  // clocks of their own, so no effect shares the breath's sine
  private tailClock = 0;
  private tailPhase = 0;
  private turnDamped = 0;
  private sighShape = false;
  /** Where each foot is along the walking direction, relative to its home (u): the gait, for the rig */
  readonly reach: number[] = [0, 0];
  /** Ground contacts the animation produced this update. Cleared at the start of each update, so stale contacts cannot carry over (into a scrub resume, for instance). */
  readonly contacts: ContactEvent[] = [];
  private prevFoot: [number, number] = [0, 0];
  private peakFoot: [number, number] = [0, 0];
  private prevRestLift = 0;
  onEvent: (name: string) => void = () => {};

  constructor(def: AnimationDefT, seed = 1) {
    this.def = def;
    this.pose = restPose(def);
    this.rng = new Rng(seed);
    // breathing has its own stream, so adding variation never reshuffles the blink and saccade sequences
    this.breathRng = new Rng(seed * 7919 + 13);
    this.breathAmp = def.procedural.breath.amount;
    this.blinkIn = this.rng.range(def.procedural.blink.min, def.procedural.blink.max);
    this.sighIn = this.nextSigh();
  }

  private nextSigh(): number {
    const [lo, hi] = this.def.procedural.breath.sigh.every;
    return hi > 0 ? this.breathRng.range(Math.min(lo, hi), hi) : Infinity;
  }

  setDef(def: AnimationDefT): void {
    this.def = def;
    if (!def.clips[this.base.clip]) this.base = { clip: 'idle', time: 0, weight: 1, rate: 1 };
    if (this.action && !def.clips[this.action.clip]) this.action = null;
  }

  get baseClip(): string {
    return this.base.clip;
  }
  get actionClip(): string | null {
    return this.action && !this.action.fadeOut ? this.action.clip : null;
  }
  get actionTime(): number {
    return this.action?.time ?? 0;
  }
  /** Visual animation clock (seconds within the current base clip loop); diagnostic only. */
  get time(): number {
    return this.base.time;
  }

  setBase(clip: string): void {
    if (clip === this.base.clip || !this.def.clips[clip]) return;
    this.prevBase = { ...this.base };
    // a walk starts mid-step, with one foot mid-swing and the other mid-stance, so both are at home when it begins
    const start = clip === 'walk' && this.def.procedural.gait.enabled ? this.def.procedural.gait.startPhase * this.def.clips[clip].duration : 0;
    this.base = { clip, time: start, weight: 0, rate: 1 };
  }

  /** Play a one-shot clip on the action layer. Returns its duration (s). */
  play(clip: string, rate = 1): number {
    const c = this.def.clips[clip];
    if (!c) return 0;
    if (this.action) this.fadingAction = { ...this.action };
    this.action = { clip, time: 0, weight: 0, rate, fadeOut: false, done: false };
    return c.duration / rate;
  }

  /** True once the current action has finished (or there is none). */
  actionDone(): boolean {
    return !this.action || this.action.done || this.action.fadeOut;
  }

  stopAction(): void {
    if (this.action) this.action.fadeOut = true;
  }

  private fireEvents(clip: ClipDefT, t0: number, t1: number, loop: boolean): void {
    if (!clip.events) return;
    for (const e of clip.events) {
      if (loop && t1 < t0) {
        if (e.t > t0 || e.t <= t1) this.onEvent(e.name);
      } else if (e.t > t0 && e.t <= t1) this.onEvent(e.name);
    }
  }

  update(dt: number, input: AnimInput): Pose {
    const def = this.def;
    const fade = Math.max(0.05, def.procedural.fade);
    const pose = this.pose;
    // one update = at most one contact per channel: the crossings below are the only source
    this.contacts.length = 0;
    for (const [k, c] of Object.entries(def.channels)) pose[k] = c.rest;

    // ── base layer (crossfade)
    const baseClip = def.clips[this.base.clip];
    let gaitPhase = 0, gaitPeriod = 1, gaitWeight = 0;
    if (baseClip) {
      let rate = 1;
      if (this.base.clip === 'walk') rate = clamp(input.speed / Math.max(0.05, input.stride / baseClip.duration), 0.35, 2.2);
      const t0 = this.base.time;
      this.base.time += dt * rate;
      if (baseClip.loop) this.base.time %= baseClip.duration;
      else this.base.time = Math.min(this.base.time, baseClip.duration);
      this.fireEvents(baseClip, t0, this.base.time, baseClip.loop);
      this.base.weight = Math.min(1, this.base.weight + dt / fade);
      if (this.prevBase) {
        const pc = def.clips[this.prevBase.clip];
        if (pc) {
          this.prevBase.time = pc.loop ? (this.prevBase.time + dt) % pc.duration : Math.min(pc.duration, this.prevBase.time + dt);
          this.blend(pose, pc, this.prevBase.time, 1);
        }
        if (this.base.weight >= 1) this.prevBase = null;
      }
      this.blend(pose, baseClip, this.base.time, this.prevBase ? this.base.weight : 1);
      // which walk cycle is on screen, how long it takes and how strongly (it fades in and out with the crossfade)
      if (this.base.clip === 'walk') {
        gaitPhase = this.base.time / baseClip.duration;
        gaitPeriod = baseClip.duration / rate;
        gaitWeight = 1; // the reach follows the real speed, so it is right from the first step; only the lifts are crossfaded
      } else if (this.prevBase?.clip === 'walk' && def.clips.walk) {
        gaitPhase = this.prevBase.time / def.clips.walk.duration;
        gaitPeriod = def.clips.walk.duration;
        gaitWeight = 1 - this.base.weight;
      }
    }

    // ── action layer
    if (this.fadingAction) {
      const fc = def.clips[this.fadingAction.clip];
      this.fadingAction.weight -= dt / fade;
      if (!fc || this.fadingAction.weight <= 0) this.fadingAction = null;
      else {
        this.fadingAction.time = Math.min(fc.duration, this.fadingAction.time + dt * this.fadingAction.rate);
        this.blend(pose, fc, this.fadingAction.time, this.fadingAction.weight);
      }
    }
    if (this.action) {
      const ac = def.clips[this.action.clip];
      if (!ac) this.action = null;
      else {
        const t0 = this.action.time;
        this.action.time += dt * this.action.rate;
        if (ac.loop) this.action.time %= ac.duration;
        this.fireEvents(ac, t0, this.action.time, ac.loop);
        const remaining = ac.duration - this.action.time;
        if (!ac.loop && remaining <= fade) this.action.done = true;
        if (this.action.fadeOut || (!ac.loop && remaining <= 0)) {
          this.action.weight -= dt / fade;
          this.action.done = true;
        } else {
          this.action.weight = Math.min(1, this.action.weight + dt / fade);
        }
        if (this.action.weight <= 0) this.action = null;
        else this.blend(pose, ac, Math.min(this.action.time, ac.duration), this.action.weight);
      }
    }

    // ── mood bias
    const sleepy = pose.eyeSleep ?? 0;
    pose.eyeOpen *= 0.8 + 0.2 * clamp(input.energy * 1.6, 0, 1);
    // the face follows the mood, not one pair of eyes all day: curious is a little wider; a very happy friend, standing
    // or sitting, narrows its eyes in contentment (never while a clip is already playing its own face)
    if (!this.action) {
      pose.eyeOpen *= 1 + clamp(input.curiosity - 0.6, 0, 0.4) * 0.35;
      if (input.speed < 0.05) pose.eyeHappy = Math.max(pose.eyeHappy ?? 0, clamp((input.joy - 0.82) * 2.2, 0, 0.45));
    }
    pose.mouthSmile += (input.joy - 0.5) * 0.45;
    pose.cheekGlow += (input.joy - 0.5) * 0.2;
    // posture: a tired creature sits flatter and its leaf droops
    const p = def.procedural;
    const tired = clamp(1 - input.energy * 2, 0, 1);
    pose.squash += tired * p.posture.slump;
    if (pose.leaf !== undefined) pose.leaf -= tired * p.posture.droop;

    // ── procedural: breath. Not a metronome: the rate drifts, each breath has its own depth, one in a while is a
    // deeper sigh, and a breath comes in quicker than it goes out
    const br = p.breath;
    this.breathClock += dt;
    const drift = 0.6 * Math.sin(this.breathClock * 0.23 + 1.3) + 0.4 * Math.sin(this.breathClock * 0.071 + 4.1);
    const rate = br.rate * (1 + br.variation * 0.35 * drift) * (sleepy > 0.5 ? 0.65 : 1);
    const prevBreath = this.breath;
    this.breath += dt * rate * TAU;
    this.sighIn -= dt;
    if (Math.floor(this.breath / TAU) > Math.floor(prevBreath / TAU)) {
      this.breathAmp = br.amount * (1 + br.variation * this.breathRng.range(-0.3, 0.3));
      this.sighShape = false;
      if (this.sighIn <= 0) {
        this.breathAmp *= br.sigh.scale;
        this.sighShape = true; // a sigh also lingers longer on the way out than an ordinary breath
        this.sighIn = this.nextSigh();
      }
    }
    const skew = br.skew * (this.sighShape ? 1.7 : 1);
    pose.squash += Math.sin(this.breath - skew * Math.sin(this.breath)) * this.breathAmp * (sleepy > 0.5 ? 1.8 : 1);

    // blinks (skipped while eyes are already closed)
    this.blinkIn -= dt;
    if (this.blinkIn <= 0 && this.blinkT < 0) {
      this.blinkT = 0;
      const second = this.blinkDouble;
      this.blinkDouble = !second && this.rng.chance(p.blink.doubleChance);
      this.blinkIn = this.blinkDouble ? 0.11 : this.rng.range(p.blink.min, p.blink.max) * (1.2 - input.energy * 0.4);
    }
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const u = this.blinkT / p.blink.duration;
      if (u >= 1) this.blinkT = -1;
      else {
        pose.eyeOpen *= 1 - Math.sin(Math.PI * u);
        // no blink is two shutters falling together: the right eye opens a touch before the left (the rig reads
        // peek as that eye) — and never while it sleeps, when peek would pry the eye open
        if (u > 0.62 && sleepy < 0.5) pose.peek = Math.max(pose.peek, Math.sin(Math.PI * ((u - 0.62) / 0.38)) * 0.5);
      }
    }

    // saccades + gaze
    this.saccadeIn -= dt;
    if (this.saccadeIn <= 0) {
      this.saccadeIn = this.rng.range(p.saccade.min, p.saccade.max) * (1.3 - input.curiosity * 0.6);
      // the glance wanders, but gathers around whatever it is looking at
      this.sacTX = this.rng.range(-1, 1) * p.saccade.amount * 0.9 + this.gazeX * 0.25;
      this.sacTY = this.rng.range(-1, 1) * p.saccade.amount * 0.6;
    }
    this.sacX = damp(this.sacX, this.sacTX, 22, dt);
    this.sacY = damp(this.sacY, this.sacTY, 22, dt);
    const maxYaw = (p.lookAt.maxYawDeg * Math.PI) / 180;
    const lookYaw = input.look ? clamp(input.look.yaw, -maxYaw, maxYaw) : 0;
    this.gazeX = damp(this.gazeX, input.look ? clamp(lookYaw / maxYaw, -1, 1) : 0, p.lookAt.speed * 2, dt);
    this.gazeY = damp(this.gazeY, input.look ? clamp(input.look.pitch, -1, 1) : 0, p.lookAt.speed * 2, dt);
    this.bodyTwist = damp(this.bodyTwist, (lookYaw * 180) / Math.PI * 0.45, p.lookAt.speed, dt);
    const awake = 1 - sleepy;
    pose.lookX += (this.gazeX * 0.75 + this.sacX) * awake;
    pose.lookY += (this.gazeY * 0.75 + this.sacY) * awake;
    pose.twist += this.bodyTwist * awake;

    // secondary motion springs (curl + tail) driven by acceleration, turning and hop velocity
    const prevLift = this.lastLift;
    const liftVel = dt > 0 ? (pose.lift - this.lastLift) / dt : 0;
    this.lastLift = pose.lift;
    const cs = p.curlSpring, ts = p.tailSpring;
    this.spring(this.curlBendS, (-input.accel * 6 - liftVel * 26) * cs.response, cs.stiffness, cs.damping, dt);
    this.spring(this.curlSwayS, -input.turn * 9 * cs.response, cs.stiffness, cs.damping, dt);
    // the tail sways on its own slow clock — never the breath's sine — and hands the wag over to the walk clip
    // while it walks, instead of doubling the clip's authored wag
    this.tailClock += dt;
    this.tailPhase += dt * TAU * 0.55 * (1 + 0.12 * Math.sin(this.tailClock * 0.23 + 1.7));
    const walkShare = def.clips.walk && input.stride > 0 ? clamp((input.speed * def.clips.walk.duration) / input.stride, 0, 1) : 0;
    this.spring(this.tailS, (input.turn * 0.25 + (1 - walkShare) * 0.15 * Math.sin(this.tailPhase)) * ts.response, ts.stiffness, ts.damping, dt);
    // the stem leaf lags behind a start or a hop (droops), springs up past rest on landing, and flutters when turning
    const ls = p.leafSpring;
    this.spring(this.leafS, (-input.accel * 7 - liftVel * 40 + Math.abs(input.turn) * 1.5) * ls.response, ls.stiffness, ls.damping, dt);
    if (pose.leaf !== undefined) pose.leaf += this.leafS.x;
    pose.curlBend += this.curlBendS.x;
    pose.curlSway += this.curlSwayS.x;
    pose.tailWag += this.tailS.x;

    // body inertia: it pitches into a start and rocks back when it brakes, sinks before it sets off, takes its weight
    // when it stops and when it lands, and every one of those settles with a little overshoot instead of stopping dead
    const inr = p.inertia;
    const ant = inr.anticipation;
    const crouch = ant.time > 0 && input.windup ? smoothstep01(clamp(input.windup / 0.8, 0, 1)) : 0;
    this.spring(this.leanS, input.accel * inr.lean.response, inr.lean.stiffness, inr.lean.damping, dt);
    // the landing squash and the world's land contact have one cause: the body crossing the ground line fast enough
    if (prevLift > LIFT_GROUND && pose.lift <= LIFT_GROUND && -liftVel > inr.squash.landingMin) {
      this.squashS.v += Math.min(4, -liftVel) * inr.squash.landing;
      this.contacts.push({ kind: 'land', foot: -1, intensity: clamp((-liftVel - inr.squash.landingMin) / (3 * inr.squash.landingMin), 0, 1) });
    }
    this.spring(this.squashS, Math.max(0, -input.accel) * inr.squash.brake, inr.squash.stiffness, inr.squash.damping, dt);
    // the crouch is its own, quicker spring: it sinks and rocks back to the bottom, and when it sets off it springs up past rest
    this.spring(this.crouchS, crouch, ant.stiffness, ant.damping, dt);
    pose.lean += this.leanS.x - this.crouchS.x * ant.lean;
    pose.squash += this.squashS.x + this.crouchS.x * ant.squash;
    // and it banks into a turn: a little roll with the yaw rate, damped, so a turn has weight and never a jerk
    const bank = p.bank;
    this.turnDamped = damp(this.turnDamped, input.turn, bank.damp, dt);
    pose.roll += clamp(this.turnDamped, -bank.limit, bank.limit) * -bank.response;

    for (const [k, c] of Object.entries(def.channels)) pose[k] = clamp(pose[k], c.min, c.max);

    // gait: where each foot is. A planted foot is anchored where it landed, and its offset then follows the body's
    // own travel, so its world position holds exactly at every speed — including the speed changes at the start and
    // the end of a walk, where the closed-form reach crept. A walk starting (or a phase scrub) re-anchors from the
    // closed form; and when the walk ends the feet take one last small eased step home instead of skating there.
    if (p.gait.enabled && gaitWeight > 0) {
      const reach = gaitReach(p.gait, input.speed, gaitPeriod);
      let dphase = gaitPhase - this.lastGaitPhase;
      if (dphase < -0.5) dphase += 1;
      const jumped = this.lastGaitPhase < 0 || Math.abs(dphase - dt / Math.max(1e-3, gaitPeriod)) > 0.1;
      for (let i = 0; i < this.reach.length; i++) {
        const win = p.gait.swing[i % p.gait.swing.length];
        if (jumped) {
          if (this.lastGaitPhase < 0) {
            // a fresh walk: the feet pick up from where they are standing, so nothing pops and nothing slides
            this.footAnchor[i] = this.reach[i];
            this.footSwingFrom[i] = this.reach[i];
          } else {
            // a scrub to another phase: resume from the closed form at the new phase
            this.footAnchor[i] = footReach(gaitPhase, win, reach);
            this.footSwingFrom[i] = this.footAnchor[i];
          }
          this.footTraveled[i] = 0;
        }
        if (inSwing(gaitPhase, win)) {
          if (!this.footWasSwing[i] && !jumped) this.footSwingFrom[i] = this.reach[i]; // it lifts off from where it stands
          const u = clamp((gaitPhase - win[0]) / Math.max(1e-3, win[1] - win[0]), 0, 1);
          this.reach[i] = this.footSwingFrom[i] + (reach - this.footSwingFrom[i]) * smoothstep01(u);
        } else {
          if (this.footWasSwing[i] && !jumped) {
            this.footAnchor[i] = this.reach[i]; // it lands where its swing ended, even if the stride target moved mid-air
            this.footTraveled[i] = 0;
          }
          this.footTraveled[i] += input.speed * dt;
          this.reach[i] = clamp(this.footAnchor[i] - this.footTraveled[i], -p.gait.maxReach, p.gait.maxReach);
        }
        this.footWasSwing[i] = inSwing(gaitPhase, win);
      }
      this.lastGaitPhase = gaitPhase;
      this.settleT = -1;
    } else {
      this.lastGaitPhase = -1;
      // no walk on screen: any foot away from home takes one last small eased step there, lifting as it goes
      if (this.settleT < 0 && (Math.abs(this.reach[0]) > 0.004 || Math.abs(this.reach[1]) > 0.004)) {
        this.settleT = 0;
        this.settleFrom[0] = this.reach[0];
        this.settleFrom[1] = this.reach[1];
      }
      if (this.settleT >= 0) {
        this.settleT += dt;
        const u = clamp(this.settleT / Math.max(0.08, fade * 1.5), 0, 1);
        for (let i = 0; i < 2; i++) {
          this.reach[i] = this.settleFrom[i] * (1 - smoothstep01(u));
          if (Math.abs(this.settleFrom[i]) > 0.004) {
            // the settling foot lifts as it steps home, more the further it had strayed
            const lift = Math.sin(Math.PI * u) * (0.15 + 0.45 * Math.min(1, Math.abs(this.settleFrom[i]) / p.gait.maxReach));
            if (i === 0) pose.footL = Math.max(pose.footL, lift);
            else pose.footR = Math.max(pose.footR, lift);
          }
        }
        if (u >= 1) this.settleT = -1;
      }
    }
    // ground contacts from the final pose channels: a foot plants when its step channel crosses back down to the
    // ground line, the body settles when its lift presses below the rest line — crossings, never timers
    for (let i = 0; i < 2; i++) {
      const v = i === 0 ? pose.footL : pose.footR;
      if (v > FOOT_GROUND) this.peakFoot[i] = Math.max(this.peakFoot[i], v);
      else if (this.prevFoot[i] > FOOT_GROUND) {
        this.contacts.push({ kind: 'step', foot: i, intensity: clamp(this.peakFoot[i], 0, 1) });
        this.peakFoot[i] = 0;
      }
      this.prevFoot[i] = v;
    }
    const liftCh = def.channels.lift;
    if (liftCh && pose.lift <= REST_PRESS && this.prevRestLift > REST_PRESS && this.prevRestLift <= LIFT_GROUND) {
      const press = Math.max(0.01, -Math.min(0, liftCh.min));
      this.contacts.push({ kind: 'rest', foot: -1, intensity: clamp(-pose.lift / press, 0, 1) });
    }
    this.prevRestLift = pose.lift;
    return pose;
  }

  private spring(s: Spring, target: number, k: number, c: number, dt: number) {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const a = -k * (s.x - target) - c * s.v;
      s.v += a * h;
      s.x += s.v * h;
    }
  }

  private blend(pose: Pose, clip: ClipDefT, t: number, w: number) {
    const s = sampleClip(clip, t, this.scratch);
    for (const ch of Object.keys(clip.tracks)) {
      const v = s[ch];
      if (Number.isFinite(v)) pose[ch] = pose[ch] + (v - pose[ch]) * w;
      delete s[ch];
    }
  }
}
