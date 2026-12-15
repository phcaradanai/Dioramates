/**
 * Behaviour soak: fast-forward the living world (no rendering) and measure what the creature actually
 * did. Used by the Studio Simulation panel and by agents to check behaviour tuning objectively.
 * Reports land in reports/soak-*.json via POST /api/reports.
 */
import { awayFromCamera } from '../core/facing.ts';
import type { PocketWorld } from './world.ts';

/** A face counts as readable from the camera when the body is turned less than this far from the lens (deg). */
export const FACE_READABLE_DEG = 70;

export interface SoakReport {
  kind: 'soak';
  at: string;
  simMinutes: number;
  wallMs: number;
  days: number;
  counts: Record<string, number>;
  reactions: Record<string, number>;
  aborts: Record<string, number>;
  /** share of sim time per brain mode */
  modeShare: Record<string, number>;
  /** share of night time spent asleep */
  nightSleepShare: number;
  /** mean seconds between behaviour starts while awake in daytime */
  dayBehaviourEverySec: number;
  /** how the creature presents itself to the camera while awake and standing still */
  facing: { idleSeconds: number; readableShare: number; meanAwayDeg: number; settles: number };
  /**
   * Cause and effect (Bible 05): leaves that reached the ground, how many of those landed within the notice radius of
   * the creature, how many it noticed, how many made it walk over; sips of water and the ripples they rang.
   */
  causal: {
    leavesLanded: number;
    leavesOnWater: number;
    nearCreature: number;
    noticed: number;
    walkedOver: number;
    noticeShare: number;
    /** why the near ones that were not noticed were not: asleep, busy with something it would not put down, already reacting, on cooldown, lost the roll */
    missed: { asleep: number; reacting: number; busy: number; cooldown: number; roll: number };
    sips: number;
    sipRipples: number;
  };
  nanPositions: number;
  offNavSamples: number;
  maxParticles: number;
  maxEmotes: number;
  butterflyLandedAvg: number;
  maxUpdateMs: number;
  meanUpdateMs: number;
  neverFired: string[];
  log: string[];
}

export function runSoak(world: PocketWorld, simSeconds: number, opts: { dt?: number; startHour?: number } = {}): SoakReport {
  const dt = opts.dt ?? 1 / 30;
  const a = world.agents[0];
  if (!a) throw new Error('no creature in scene');
  const brain = a.brain;
  const counts: Record<string, number> = {};
  const reactions: Record<string, number> = {};
  const aborts: Record<string, number> = {};
  const log: string[] = [];
  const modeTime: Record<string, number> = {};
  let nightTime = 0, nightSleep = 0, dayAwakeTime = 0, dayStarts = 0;
  let idleTime = 0, idleReadable = 0, idleAway = 0;
  const settles0 = a.settles;
  const causal0 = { ...world.causal };
  const near0 = Object.values(a.perceived).reduce((s, p) => s + p.near, 0);
  const walks0 = a.stimulusWalks;
  const missed0 = { asleep: 0, reacting: 0, busy: 0, cooldown: 0, roll: 0 };
  for (const p of Object.values(a.perceived)) for (const k of Object.keys(missed0) as (keyof typeof missed0)[]) missed0[k] += p.missed[k];
  let nan = 0, offNav = 0, maxParticles = 0, maxEmotes = 0, landed = 0, samples = 0, maxMs = 0, sumMs = 0;
  const origNote = (brain as unknown as { note: (t: string) => void }).note.bind(brain);
  (brain as unknown as { note: (t: string) => void }).note = (text: string) => {
    if (text.startsWith('behaviour: ')) {
      const id = brain.current?.id ?? text.slice(11);
      counts[id] = (counts[id] ?? 0) + 1;
      if (!world.isNight()) dayStarts++;
    } else if (text.startsWith('reaction: ')) {
      const id = text.slice(10).split(' ')[0];
      reactions[id] = (reactions[id] ?? 0) + 1;
    }
    const m = text.match(/aborted (\S+)/);
    if (m) aborts[m[1]] = (aborts[m[1]] ?? 0) + 1;
    log.push(`${world.clock.hour.toFixed(2)}h ${text}`);
    if (log.length > 200) log.shift();
    origNote(text);
  };
  const wasPaused = world.clock.paused;
  world.clock.paused = false;
  if (opts.startHour !== undefined) world.clock.hour = opts.startHour;
  const startHour = world.clock.hour;
  const t0 = performance.now();
  const n = Math.round(simSeconds / dt);
  try {
    for (let i = 0; i < n; i++) {
      const s = performance.now();
      world.update(dt);
      const ms = performance.now() - s;
      maxMs = Math.max(maxMs, ms);
      sumMs += ms;
      const mode = brain.mode;
      modeTime[mode] = (modeTime[mode] ?? 0) + dt;
      if (world.isNight()) {
        nightTime += dt;
        if (brain.sleeping) nightSleep += dt;
      } else if (!brain.sleeping) dayAwakeTime += dt;
      if (!Number.isFinite(a.pos.x + a.pos.y + a.pos.z)) nan++;
      if (!brain.sleeping && !a.moving() && a.speed < 0.02) {
        const cam = world.cameraPosition;
        const away = awayFromCamera(a.yaw, Math.atan2(cam.x - a.pos.x, cam.z - a.pos.z));
        idleTime += dt;
        idleAway += away * dt;
        if (away < (FACE_READABLE_DEG * Math.PI) / 180) idleReadable += dt;
      }
      if (i % 15 === 0) {
        const cell = world.nav.cellAt(a.pos.x, a.pos.z);
        if (!cell || !cell.terrainWalkable) offNav++;
        maxParticles = Math.max(maxParticles, world.particles.count());
        maxEmotes = Math.max(maxEmotes, world.emotes.count());
        landed += world.ambient.landedButterflies();
        samples++;
      }
    }
  } finally {
    (brain as unknown as { note: (t: string) => void }).note = origNote;
    world.clock.paused = wasPaused;
  }
  const total = n * dt;
  const near = Object.values(a.perceived).reduce((s, p) => s + p.near, 0) - near0;
  const missed = { asleep: 0, reacting: 0, busy: 0, cooldown: 0, roll: 0 };
  for (const p of Object.values(a.perceived)) for (const k of Object.keys(missed) as (keyof typeof missed)[]) missed[k] += p.missed[k] - missed0[k];
  const noticed = world.causal.noticed - causal0.noticed;
  const hours = (total / 60) * (24 / world.clock.cycleMinutes) * world.clock.speed;
  return {
    kind: 'soak',
    at: new Date().toISOString(),
    simMinutes: +(total / 60).toFixed(2),
    wallMs: Math.round(performance.now() - t0),
    days: +(hours / 24).toFixed(2),
    counts,
    reactions,
    aborts,
    modeShare: Object.fromEntries(Object.entries(modeTime).map(([k, v]) => [k, +(v / total).toFixed(3)])),
    nightSleepShare: nightTime ? +(nightSleep / nightTime).toFixed(3) : 0,
    dayBehaviourEverySec: dayStarts ? +(dayAwakeTime / dayStarts).toFixed(1) : 0,
    facing: {
      idleSeconds: +idleTime.toFixed(1),
      readableShare: idleTime ? +(idleReadable / idleTime).toFixed(3) : 0,
      meanAwayDeg: idleTime ? +((idleAway / idleTime) * (180 / Math.PI)).toFixed(1) : 0,
      settles: a.settles - settles0,
    },
    causal: {
      leavesLanded: world.causal.landed - causal0.landed,
      leavesOnWater: world.causal.rippled - causal0.rippled,
      nearCreature: near,
      noticed,
      walkedOver: a.stimulusWalks - walks0,
      noticeShare: near ? +(noticed / near).toFixed(3) : 0,
      missed,
      sips: world.causal.sips - causal0.sips,
      sipRipples: world.causal.sipRipples - causal0.sipRipples,
    },
    nanPositions: nan,
    offNavSamples: offNav,
    maxParticles,
    maxEmotes,
    butterflyLandedAvg: samples ? +(landed / samples).toFixed(2) : 0,
    maxUpdateMs: +maxMs.toFixed(2),
    meanUpdateMs: +(sumMs / n).toFixed(3),
    neverFired: Object.keys(world.content.behavior.behaviors).filter((id) => !counts[id]),
    log: [`start ${startHour.toFixed(2)}h`, ...log.slice(-60)],
  };
}
