/**
 * Character motion (Milestone 02, Bible 06): planted feet, body inertia, anticipation, landings, breathing, posture.
 * Everything here is Node-pure: the animator and the gait are plain functions of time and speed, so the rules the
 * brief asks for ("no foot sliding", "weight and ground contact", "not a mechanical sine loop") are measured,
 * not eyeballed.
 */
import { describe, expect, it } from 'vitest';
import { Animator, type AnimInput } from '../src/core/anim.ts';
import { footReach, gaitReach, inSwing } from '../src/core/gait.ts';
import { parseSection } from '../src/core/content.ts';
import { damp } from '../src/core/rng.ts';
import { fresh, loadContent } from './helpers.ts';

const DT = 1 / 60;

type Content = ReturnType<typeof fresh>;
/** Breathing frozen to a metronome, so a test about something else does not measure the breath. */
const idleBase = (c: Content) => {
  c.animation.procedural.breath.variation = 0;
  c.animation.procedural.breath.sigh = { every: [0, 0], scale: 1 };
};
/** No breathing at all. */
const noBreath = (c: Content) => {
  idleBase(c);
  c.animation.procedural.breath.amount = 0;
};

/** The agent's own locomotion law, reproduced: speed eases toward a target, the walk cycle follows the speed. */
function makeSim(opts: { seed?: number; energy?: number; mutate?: (c: ReturnType<typeof fresh>) => void } = {}) {
  const c = fresh();
  opts.mutate?.(c);
  const anim = new Animator(c.animation, opts.seed ?? 3);
  const stride = c.creature.motion.walkSpeed * c.animation.clips.walk.duration;
  const ant = c.animation.procedural.inertia.anticipation;
  let speed = 0, windup = 0, z = 0, t = 0;
  const frames: { t: number; speed: number; z: number; pose: Record<string, number>; reach: number[]; windup: number }[] = [];
  const step = (want: number, extra: Partial<AnimInput> = {}) => {
    let w = want;
    if (w > 0.05 && speed < 0.04 && ant.time > 0) {
      windup = Math.min(1, windup + DT / ant.time);
      if (windup < 1) w = 0;
    } else windup = 0;
    const prev = speed;
    speed = damp(speed, w, w > speed ? 4 : 7, DT);
    const accel = (speed - prev) / DT;
    anim.setBase(speed > 0.06 ? 'walk' : 'idle');
    const pose = { ...anim.update(DT, { speed, accel, turn: 0, stride, energy: opts.energy ?? 0.8, joy: 0.6, curiosity: 0.5, look: null, windup, ...extra }) };
    z += speed * DT;
    t += DT;
    frames.push({ t, speed, z, pose, reach: [...anim.reach], windup });
  };
  const run = (seconds: number, want: number, extra?: Partial<AnimInput>) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) step(want, extra);
  };
  return { c, anim, frames, run, step, stride, walkSpeed: c.creature.motion.walkSpeed };
}

describe('gait: a planted foot stays planted', () => {
  const def = { enabled: true, swing: [[0, 0.5], [0.5, 1]] as [number, number][], maxReach: 0.24, startPhase: 0.25 };

  it('reaches half the stance travel, never more than the limit, and nothing at rest', () => {
    expect(gaitReach(def, 0.9, 0.62)).toBeCloseTo((0.9 * 0.62) / 4, 9);
    expect(gaitReach(def, 5, 5)).toBe(def.maxReach);
    expect(gaitReach(def, 0, 0.62)).toBe(0);
    expect(gaitReach({ ...def, enabled: false }, 0.9, 0.62)).toBe(0);
    expect(footReach(0.3, [0, 0.5], 0)).toBe(0);
  });

  it('in stance the foot moves backward under the body at exactly the body speed', () => {
    const v = 0.9, period = 0.62, reach = gaitReach(def, v, period);
    // the right foot is planted for phases [0, 0.5): world position = body travel + offset
    let worst = 0;
    const dphase = 1 / 600;
    for (let p = 0.001; p < 0.499 - dphase; p += dphase) {
      const dz0 = footReach(p, def.swing[1], reach), dz1 = footReach(p + dphase, def.swing[1], reach);
      const body = v * dphase * period;
      worst = Math.max(worst, Math.abs(body + (dz1 - dz0)));
    }
    expect(worst).toBeLessThan(1e-9);
  });

  it('the two feet alternate: while one is in the air the other is down, and each spends half the cycle in the air', () => {
    let airL = 0, both = 0, neither = 0;
    for (let p = 0; p < 1; p += 0.001) {
      const l = inSwing(p, def.swing[0]), r = inSwing(p, def.swing[1]);
      if (l) airL++;
      if (l && r) both++;
      if (!l && !r) neither++;
    }
    expect(both).toBe(0);
    expect(neither).toBe(0);
    expect(Math.abs(airL - 500)).toBeLessThan(3);
  });

  it('is continuous across every phase boundary: no foot ever jumps', () => {
    const reach = 0.14;
    for (const win of def.swing) {
      let worst = 0, prev = footReach(0, win, reach);
      for (let p = 0.0005; p <= 1.0005; p += 0.0005) {
        const v = footReach(p, win, reach);
        worst = Math.max(worst, Math.abs(v - prev));
        prev = v;
      }
      expect(worst).toBeLessThan(0.01); // a 0.0005 phase step moves a foot by a hair, never a pop
    }
  });

  it('the shipped walk clip lifts each foot exactly while the gait says it is in the air', () => {
    const sim = makeSim();
    sim.run(1, 0);
    sim.run(3, 0.9);
    const { swing } = sim.c.animation.procedural.gait;
    let wrong = 0, total = 0;
    // steady part only; the phase is read back from the clip time, so check lifted <=> in swing with a small margin
    const anim = new Animator(sim.c.animation, 1);
    anim.setBase('walk');
    for (let i = 0; i < 400; i++) {
      const pose = { ...anim.update(DT, { speed: sim.walkSpeed, accel: 0, turn: 0, stride: sim.stride, energy: 0.8, joy: 0.5, curiosity: 0.5, look: null }) };
      if (i < 40) continue; // let the crossfade finish
      const phase = sim.c.animation.procedural.gait.startPhase + (i * DT * (sim.walkSpeed / (sim.stride / sim.c.animation.clips.walk.duration))) / sim.c.animation.clips.walk.duration;
      for (const [k, key] of [[0, 'footL'], [1, 'footR']] as const) {
        const lifted = pose[key] > 0.05;
        const swinging = inSwing(phase, swing[k]);
        const margin = 0.06; // a few percent either side of a boundary the eases make ambiguous
        const nearEdge = [swing[k][0], swing[k][1]].some((e) => Math.min(Math.abs(((phase % 1) + 1 - e) % 1), Math.abs((e - (phase % 1) + 1) % 1)) < margin);
        if (nearEdge) continue;
        total++;
        if (lifted !== swinging) wrong++;
      }
    }
    expect(total).toBeGreaterThan(300);
    expect(wrong).toBe(0);
  });

  it('Animator: at constant speed a planted foot does not move in the world at all', () => {
    const sim = makeSim();
    sim.run(1, 0);
    sim.run(4, sim.walkSpeed);
    let worst = 0, checked = 0;
    for (let i = 1; i < sim.frames.length; i++) {
      const a = sim.frames[i - 1], b = sim.frames[i];
      if (a.t < 2.5) continue; // speed has settled
      for (const [k, key] of [[0, 'footL'], [1, 'footR']] as const) {
        if (a.pose[key] < 0.005 && b.pose[key] < 0.005) {
          worst = Math.max(worst, Math.abs(b.z + b.reach[k] - (a.z + a.reach[k])));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(worst).toBeLessThan(0.0005); // the body moves 0.015 u a frame: the foot moves under 3% of that
  });

  it('Animator: it holds while speeding up and slowing down too (the case a fixed stride gets wrong)', () => {
    const sim = makeSim();
    sim.run(0.8, 0);
    sim.run(2, sim.walkSpeed * 0.45); // slow walk: the cycle slows down with it
    sim.run(2, sim.walkSpeed * 1.1);
    sim.run(2, sim.walkSpeed * 0.6);
    // the walk cycle slows with the creature down to 0.35 of walking speed and no further; below that (the first and last
    // ~0.15 s of a walk) the cycle rate is held and the foot may creep a little: bounded separately
    const lockedFrom = sim.walkSpeed * 0.4;
    let slid = 0, checked = 0, creep = 0;
    for (let i = 1; i < sim.frames.length; i++) {
      const a = sim.frames[i - 1], b = sim.frames[i];
      if (b.speed < 0.05) continue;
      for (const [k, key] of [[0, 'footL'], [1, 'footR']] as const) {
        if (a.pose[key] < 0.005 && b.pose[key] < 0.005) {
          const drift = Math.abs(b.z + b.reach[k] - (a.z + a.reach[k]));
          if (b.speed >= lockedFrom) {
            slid = Math.max(slid, drift / Math.max(1e-6, b.speed * DT));
            checked++;
          } else creep = Math.max(creep, drift);
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    expect(slid).toBeLessThan(0.1); // a planted foot moves less than a tenth of what the body does, even while the speed changes
    expect(creep).toBeLessThan(0.01); // and in the slow transitions it creeps under a centimetre-ish per frame
  });

  it('a walk starts mid-step: neither foot pops away from home, and no foot jumps while it gets going', () => {
    const sim = makeSim();
    sim.run(1, 0);
    sim.run(1.5, sim.walkSpeed);
    const first = sim.frames.find((f) => f.reach[0] !== 0 || f.reach[1] !== 0)!;
    expect(Math.abs(first.reach[0])).toBeLessThan(0.02);
    expect(Math.abs(first.reach[1])).toBeLessThan(0.02);
    for (let i = 1; i < sim.frames.length; i++) {
      for (let k = 0; k < 2; k++) expect(Math.abs(sim.frames[i].reach[k] - sim.frames[i - 1].reach[k]), `frame ${i} foot ${k}`).toBeLessThan(0.03);
    }
  });

  it('holds through speed ramps too: a planted foot keeps its world spot while the walk speeds up and slows down', () => {
    // the regression this file exists for: the closed-form reach crept up to a hundredth of a unit per frame while
    // the cycle rate was clamped in the slow band at each end of a walk; an anchored foot does not move at all,
    // whatever the speed is doing
    const sim = makeSim();
    sim.run(1, 0);
    sim.run(1.5, sim.walkSpeed * 0.45);
    sim.run(1.5, sim.walkSpeed * 1.1);
    sim.run(1.5, sim.walkSpeed * 0.5);
    sim.run(1.5, 0);
    let worst = 0, checked = 0;
    for (let i = 1; i < sim.frames.length; i++) {
      const a = sim.frames[i - 1], b = sim.frames[i];
      if (b.speed < 0.06) continue; // below the walk threshold the base is still idle: the launch, not the gait
      for (const [k, key] of [[0, 'footL'], [1, 'footR']] as const) {
        if (a.pose[key] < 0.005 && b.pose[key] < 0.005) {
          worst = Math.max(worst, Math.abs(b.z + b.reach[k] - (a.z + a.reach[k])));
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(worst).toBeLessThan(5e-4); // the planted spot holds to well under a hundredth of a frame's travel
  });

  it('a walk interrupted on the spot ends with one last small eased step home, never a skate', () => {
    const c = fresh();
    const anim = new Animator(c.animation, 3);
    const walkSpeed = c.creature.motion.walkSpeed;
    const input = (speed: number): AnimInput => ({ speed, accel: 0, turn: 0, stride: walkSpeed * c.animation.clips.walk.duration, energy: 0.8, joy: 0.6, curiosity: 0.5, look: null });
    anim.setBase('walk');
    // cruise until a foot is planted well away from home: the stride it gets caught mid-way through
    let frames = 0;
    while (frames < 600) {
      const pose = { ...anim.update(DT, input(walkSpeed)) };
      frames++;
      const plantedOut = (pose.footL < 0.02 && Math.abs(anim.reach[0]) > 0.05) || (pose.footR < 0.02 && Math.abs(anim.reach[1]) > 0.05);
      if (frames > 90 && plantedOut) break;
    }
    expect(Math.max(...anim.reach.map(Math.abs))).toBeGreaterThan(0.03);
    // blocked mid-stride: the base goes idle while a foot is still out
    anim.setBase('idle');
    const reach: number[][] = [], foot: number[][] = [];
    for (let i = 0; i < Math.round(1.2 / DT); i++) {
      const pose = { ...anim.update(DT, input(0)) };
      reach.push([...anim.reach]);
      foot.push([pose.footL, pose.footR]);
    }
    expect(Math.max(...reach[reach.length - 1].map(Math.abs))).toBeLessThan(0.005); // home
    for (let i = 1; i < reach.length; i++) for (let k = 0; k < 2; k++)
      expect(Math.abs(reach[i][k] - reach[i - 1][k]), `frame ${i} foot ${k}`).toBeLessThan(0.03); // no frame ever jumps
    // the caught foot steps home eased, lifting as it comes in — not a skate along the ground
    const lifted = foot.some((f, i) => reach[i].some((r) => Math.abs(r) > 0.01) && Math.max(...f) > 0.07);
    expect(lifted).toBe(true);
    // and it is quiet afterwards
    for (let i = Math.round(0.8 / DT); i < reach.length; i++) expect(Math.max(...reach[i].map(Math.abs))).toBeLessThan(0.005);
  });

  it('feet are at home when it stands still, and the reach stays finite and bounded over a whole day of moves', () => {
    const sim = makeSim();
    sim.run(1, 0);
    expect(sim.frames[sim.frames.length - 1].reach).toEqual([0, 0]);
    for (let k = 0; k < 40; k++) {
      sim.run(1 + (k % 3), k % 2 ? sim.walkSpeed * (0.5 + (k % 5) * 0.2) : 0);
    }
    for (const f of sim.frames) for (const r of f.reach) {
      expect(Number.isFinite(r)).toBe(true);
      expect(Math.abs(r)).toBeLessThanOrEqual(sim.c.animation.procedural.gait.maxReach + 1e-9);
    }
    sim.run(2, 0);
    expect(Math.abs(sim.frames[sim.frames.length - 1].reach[0])).toBeLessThan(0.01);
  });
});

describe('body inertia: weight, anticipation and follow-through', () => {
  it('pitches into a start and rocks back when it brakes, then settles to where it was', () => {
    const sim = makeSim({ mutate: idleBase });
    sim.run(1, 0);
    const restLean = sim.frames[sim.frames.length - 1].pose.lean;
    sim.run(3, sim.walkSpeed);
    const steadyLean = sim.frames.slice(-30).reduce((s, f) => s + f.pose.lean, 0) / 30;
    // leaning into the start: more forward than when it is cruising
    const launch = sim.frames.filter((f) => f.t > 1.1 && f.t < 1.9).reduce((m, f) => Math.max(m, f.pose.lean), -99);
    expect(launch).toBeGreaterThan(steadyLean + 0.5);
    sim.run(2.5, 0);
    const brake = sim.frames.filter((f) => f.t > 4.0 && f.t < 5.0).reduce((m, f) => Math.min(m, f.pose.lean - steadyLean), 99);
    expect(brake).toBeLessThan(-0.5); // the body is thrown back relative to cruising while it brakes
    const settled = sim.frames[sim.frames.length - 1].pose.lean;
    expect(Math.abs(settled - restLean)).toBeLessThan(0.3);
  });

  it('crouches before it sets off, and sets off only after the crouch', () => {
    const sim = makeSim({ mutate: noBreath });
    sim.run(1, 0);
    const before = sim.frames[sim.frames.length - 1].pose.squash;
    sim.run(0.4, sim.walkSpeed);
    const ant = sim.c.animation.procedural.inertia.anticipation;
    const crouching = sim.frames.filter((f) => f.t > 1 && f.speed < 0.02 && f.windup > 0);
    expect(crouching.length).toBeGreaterThan(Math.floor((ant.time / DT) * 0.8));
    // the body sinks while it crouches ...
    const bottom = Math.max(...crouching.map((f) => f.pose.squash));
    expect(bottom).toBeGreaterThan(before + ant.squash * 0.5);
    // ... rocks back while it does ...
    const lean0 = sim.frames.find((f) => f.t > 0.99)!.pose.lean;
    expect(Math.min(...crouching.map((f) => f.pose.lean))).toBeLessThan(lean0 - ant.lean * 0.5);
    // ... and springs back up past rest when it sets off, instead of just stopping
    const after = sim.frames.filter((f) => f.t > 1 + ant.time && f.t < 1 + ant.time + 0.35);
    expect(Math.min(...after.map((f) => f.pose.squash))).toBeLessThan(before - 0.003);
    // ... and the first moment it moves is the moment the crouch ends, not before
    const firstMove = sim.frames.find((f) => f.speed > 0.05)!;
    expect(firstMove.t - 1).toBeGreaterThan(ant.time * 0.9);
    expect(firstMove.t - 1).toBeLessThan(ant.time + 0.12);
  });

  it('wind-up off means it sets off at once (the content decides)', () => {
    const sim = makeSim({ mutate: (c) => { c.animation.procedural.inertia.anticipation.time = 0; } });
    sim.run(0.5, 0);
    sim.run(0.3, sim.walkSpeed);
    expect(sim.frames.find((f) => f.speed > 0.05)!.t - 0.5).toBeLessThan(0.1);
  });

  it('banks into a turn and levels out again when it stops turning', () => {
    const sim = makeSim({ mutate: idleBase });
    sim.run(1, 0);
    // the walk's own roll rocks ±5 with a zero mean over a cycle, so a long window reads the bank alone
    const mean = (seconds: number) => {
      const win = sim.frames.slice(-Math.round(seconds / DT));
      return win.reduce((s, f) => s + f.pose.roll, 0) / win.length;
    };
    sim.run(8, sim.walkSpeed, { turn: 1 });
    expect(mean(7)).toBeLessThan(-1.5); // turning with a positive yaw rate: it tips into the turn
    sim.run(8, sim.walkSpeed, { turn: -1 });
    expect(mean(7)).toBeGreaterThan(1.5);
    sim.run(4, sim.walkSpeed, { turn: 0 });
    expect(Math.abs(mean(3.5))).toBeLessThan(1); // level again, nothing left over
  });

  it('a hop lands with a rebound: the body keeps settling after the authored squash has ended', () => {
    const run = (landing: number) => {
      const sim = makeSim({ mutate: (c) => { idleBase(c); c.animation.procedural.inertia.squash.landing = landing; } });
      sim.run(0.5, 0);
      const dur = sim.anim.play('hop', 1);
      sim.run(dur + 0.9, 0);
      return sim.frames.map((f) => f.pose.squash);
    };
    // same inputs, same breath: what the landing spring adds is exactly the difference
    const withSpring = run(0.25), without = run(0);
    const hop = loadContent().animation.clips.hop;
    const from = Math.round((0.5 + hop.duration - 0.1) / DT);
    let rebound = 0;
    for (let i = from; i < withSpring.length; i++) rebound = Math.max(rebound, Math.abs(withSpring[i] - without[i]));
    expect(rebound).toBeGreaterThan(0.015); // it takes its weight on landing and keeps settling for a beat
    expect(rebound).toBeLessThan(0.08); // a rebound, not a bounce
    // and it is all gone a little later
    expect(Math.abs(withSpring[withSpring.length - 1] - without[without.length - 1])).toBeLessThan(0.0005);
  });

  it('the small steps of a walk are not landings (they would double up with the clip)', () => {
    const sim = makeSim({ mutate: idleBase });
    sim.run(1, 0);
    sim.run(3, sim.walkSpeed);
    const withLanding = sim.frames.slice(-120).map((f) => f.pose.squash);
    const noLanding = makeSim({ mutate: (c) => { idleBase(c); c.animation.procedural.inertia.squash.landing = 0; } });
    noLanding.run(1, 0);
    noLanding.run(3, noLanding.walkSpeed);
    const b = noLanding.frames.slice(-120).map((f) => f.pose.squash);
    for (let i = 0; i < b.length; i++) expect(Math.abs(withLanding[i] - b[i])).toBeLessThan(1e-9);
  });

  it('every motion layer settles: a start, a stop and a hop leave nothing swinging', () => {
    const sim = makeSim({ mutate: noBreath });
    sim.run(0.5, 0);
    sim.run(2, sim.walkSpeed);
    sim.run(1, 0);
    sim.anim.play('hop', 1);
    sim.run(4, 0);
    // nothing a move drives is left swinging: every spring but the tail is back at rest and not moving
    for (const name of ['leanS', 'squashS', 'crouchS', 'curlBendS', 'curlSwayS', 'leafS'] as const) {
      const sp = (sim.anim as unknown as Record<string, { x: number; v: number }>)[name];
      const degrees = ['leanS', 'curlBendS', 'curlSwayS', 'leafS'].includes(name); // these springs are in degrees, the rest in channel units
      expect(Math.abs(sp.x), `${name}.x`).toBeLessThan(degrees ? 0.05 : 1e-3);
      expect(Math.abs(sp.v), `${name}.v`).toBeLessThan(degrees ? 0.2 : 1e-2);
    }
    // the tail is the one part meant to keep moving at rest: a gentle sway on its own clock, bounded and slow
    const tail = (sim.anim as unknown as Record<string, { x: number; v: number }>).tailS;
    const sway = 0.15 * sim.c.animation.procedural.tailSpring.response;
    expect(Math.abs(tail.x), 'tailS.x').toBeLessThanOrEqual(sway + 0.05);
    expect(Math.abs(tail.v), 'tailS.v').toBeLessThanOrEqual(sway * 8 + 0.2);
  });
});

describe('breathing is not a metronome', () => {
  /** The breath alone: the squash of a run minus the squash of the same run with the breath switched off. */
  function breath(mutate: (c: Content) => void, seconds = 120) {
    const quiet = (c: Content) => {
      c.animation.procedural.blink.min = 99;
      c.animation.procedural.blink.max = 100;
    };
    const a = makeSim({ mutate: (c) => { quiet(c); mutate(c); } });
    const b = makeSim({ mutate: (c) => { quiet(c); mutate(c); noBreath(c); } });
    a.run(seconds, 0);
    b.run(seconds, 0);
    const sig = a.frames.map((f, i) => f.pose.squash - b.frames[i].pose.squash);
    const times: number[] = [], amp: number[] = [];
    for (let i = 3; i < sig.length - 3; i++) {
      if (sig[i] > 0 && sig[i] >= sig[i - 1] && sig[i] > sig[i + 1] && sig[i] > sig[i - 3] && sig[i] > sig[i + 3]) {
        times.push(a.frames[i].t);
        amp.push(sig[i]);
      }
    }
    return { gaps: times.slice(1).map((t, i) => t - times[i]), amp, sig };
  }
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);

  it('a metronome (variation 0, no skew, no sighs) repeats exactly', () => {
    const { gaps, amp } = breath((c) => {
      c.animation.procedural.breath = { ...c.animation.procedural.breath, variation: 0, skew: 0, sigh: { every: [0, 0], scale: 1 } };
    });
    expect(gaps.length).toBeGreaterThan(20);
    expect(spread(gaps)).toBeLessThan(0.05);
    expect(spread(amp)).toBeLessThan(0.0003);
  });

  it('the shipped breathing drifts in rhythm and in depth, and stays gentle', () => {
    const { gaps, amp } = breath(() => {});
    const c = loadContent().animation.procedural.breath;
    expect(spread(gaps)).toBeGreaterThan(0.25);
    expect(spread(amp)).toBeGreaterThan(c.amount * 0.4);
    expect(Math.max(...amp)).toBeLessThanOrEqual(c.amount * (1 + c.variation * 0.3) * c.sigh.scale + 0.002);
    // still a breath: always centred on rest, never a shudder
    for (const g of gaps) expect(g).toBeGreaterThan(2);
    for (const g of gaps) expect(g).toBeLessThan(6);
  });

  it('now and then one breath is a deeper sigh, and not more often than the content says', () => {
    const c = loadContent().animation.procedural.breath;
    const seconds = 300;
    const { amp } = breath(() => {}, seconds);
    const deep = amp.filter((a) => a > c.amount * 1.5).length;
    expect(deep).toBeGreaterThanOrEqual(Math.floor(seconds / (c.sigh.every[1] + 6)));
    expect(deep).toBeLessThanOrEqual(Math.ceil(seconds / c.sigh.every[0]));
  });

  it('a breath is quicker in than out (the skew), and an even one is symmetric', () => {
    const skewed = breath((c) => { c.animation.procedural.breath.variation = 0; c.animation.procedural.breath.sigh = { every: [0, 0], scale: 1 }; c.animation.procedural.breath.skew = 0.4; }, 60).sig;
    const even = breath((c) => { c.animation.procedural.breath.variation = 0; c.animation.procedural.breath.sigh = { every: [0, 0], scale: 1 }; c.animation.procedural.breath.skew = 0; }, 60).sig;
    // time spent going down (squash falling = growing taller = breathing in) versus going up, over the whole run
    const frac = (s: number[]) => s.slice(1).filter((v, i) => v < s[i]).length / (s.length - 1);
    expect(Math.abs(frac(even) - 0.5)).toBeLessThan(0.02);
    expect(frac(skewed)).toBeLessThan(0.45);
  });

  it('adding breathing variation does not reshuffle the blinks', () => {
    const blinkTimes = (mutate: (c: Content) => void) => {
      const sim = makeSim({ seed: 11, mutate });
      sim.run(60, 0);
      const t: number[] = [];
      for (let i = 1; i < sim.frames.length; i++) if (sim.frames[i].pose.eyeOpen < 0.5 && sim.frames[i - 1].pose.eyeOpen >= 0.5) t.push(Math.round(sim.frames[i].t * 10));
      return t;
    };
    const flat = blinkTimes(idleBase);
    const lively = blinkTimes(() => {});
    expect(lively).toEqual(flat);
    expect(flat.length).toBeGreaterThan(5);
  });
});

describe('posture: how it feels shows in how it sits', () => {
  const rest = (energy: number) => {
    const sim = makeSim({ energy, mutate: (c) => { c.animation.procedural.breath.variation = 0; c.animation.procedural.breath.amount = 0; c.animation.procedural.breath.sigh = { every: [0, 0], scale: 1 }; } });
    sim.run(2, 0);
    return sim.frames[sim.frames.length - 1].pose;
  };
  it('a tired creature sits flatter and its leaf droops; a rested one does neither', () => {
    const tired = rest(0.05), fresher = rest(0.9);
    expect(tired.squash).toBeGreaterThan(fresher.squash + 0.02);
    expect(tired.leaf).toBeLessThan(fresher.leaf - 6);
  });
});

describe('expression: a blink is not a shutter, and a glance gathers where it looks', () => {
  it('the right eye leads the left back open on a blink (an asymmetry, not two shutters)', () => {
    const sim = makeSim({ seed: 5 });
    sim.run(30, 0);
    expect(sim.frames.some((f) => f.pose.eyeOpen < 0.9 && f.pose.peek > 0.1)).toBe(true);
  });

  it('the blink asymmetry never pries a sleeping eye open', () => {
    const c = fresh();
    const anim = new Animator(c.animation, 5);
    const input: AnimInput = { speed: 0, accel: 0, turn: 0, stride: c.creature.motion.walkSpeed * c.animation.clips.walk.duration, energy: 0.8, joy: 0.6, curiosity: 0.5, look: null };
    anim.setBase('sleep');
    const raw = anim as unknown as Record<string, number>;
    let asleep = 0, blinking = 0;
    for (let i = 0; i < Math.round(30 / DT); i++) {
      const pose = { ...anim.update(DT, input) };
      if (pose.eyeSleep >= 0.5) {
        asleep++;
        if (raw.blinkT >= 0) blinking++;
        expect(pose.peek, `frame ${i}`).toBeLessThanOrEqual(0.01);
      }
    }
    expect(asleep).toBeGreaterThan(1000); // it really got to sleep
    expect(blinking).toBeGreaterThan(3); // blinks do fire in its sleep — the sleepy gate is what keeps them shut
  });

  it('glances wander, but gather around whatever it is looking at', () => {
    const sim = makeSim({ seed: 7 });
    sim.run(12, 0, { look: { yaw: 0.5, pitch: 0 } });
    const after = sim.frames.filter((f) => f.t > 2).map((f) => f.pose.lookX);
    const mean = after.reduce((s, v) => s + v, 0) / after.length;
    expect(mean).toBeGreaterThan(0.68); // gaze alone holds it near 0.57; the wandering glance is biased toward the target
    expect(Math.max(...after) - Math.min(...after)).toBeGreaterThan(0.08); // it still wanders, it does not stare
  });
});

describe('the animator under any input', () => {
  it('stays finite and inside its channel limits through a long random stream of moves, hops and moods', () => {
    const c = loadContent();
    const sim = makeSim({ seed: 21 });
    let s = 12345;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const clips = Object.keys(c.animation.clips).filter((k) => !c.animation.clips[k].loop);
    for (let k = 0; k < 120; k++) {
      if (rnd() < 0.25) sim.anim.play(clips[Math.floor(rnd() * clips.length)], 0.8 + rnd() * 0.6);
      sim.run(0.3 + rnd() * 2.5, rnd() < 0.5 ? 0 : sim.walkSpeed * (0.4 + rnd()), { energy: rnd(), joy: rnd(), curiosity: rnd(), turn: (rnd() - 0.5) * 4 });
    }
    for (const f of sim.frames) {
      for (const [k, v] of Object.entries(f.pose)) {
        const ch = c.animation.channels[k];
        expect(Number.isFinite(v), k).toBe(true);
        if (ch) expect(v >= ch.min - 1e-9 && v <= ch.max + 1e-9, `${k}=${v}`).toBe(true);
      }
    }
  });
});

describe('older animation sections keep parsing', () => {
  it('an animation saved before this pass gets a metronome breath, no gait, no inertia and no posture', () => {
    const old = structuredClone(loadContent().animation) as unknown as { procedural: Record<string, Record<string, unknown>> };
    for (const k of ['gait', 'inertia', 'posture']) delete old.procedural[k];
    for (const k of ['variation', 'skew', 'sigh']) delete old.procedural.breath[k];
    const r = parseSection('animation', old);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const p = r.value.procedural;
      expect(p.gait.enabled).toBe(false);
      expect(p.inertia.anticipation.time).toBe(0);
      expect(p.breath.variation).toBe(0);
      expect(p.posture.slump).toBe(0);
    }
  });
});
