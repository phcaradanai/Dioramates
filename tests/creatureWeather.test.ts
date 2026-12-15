import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHANNEL, SurfaceState } from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { Weather } from '../src/core/weather.ts';
import { EnvEvent, EnvEventBus, type EnvEventHandler } from '../src/core/envEvents.ts';
import { CreatureWeather, type CreatureWeatherInputs } from '../src/core/creatureWeather.ts';
import { CreatureWeatherSystem, type CreatureWeatherHost } from '../src/world/creatureWeatherSystem.ts';
import type { CreatureAgent } from '../src/world/agent.ts';
import { loadContent, withTiles } from './helpers.ts';

const cfg = loadContent().environment.creatureWeather;

const inputs = (over: Partial<CreatureWeatherInputs> = {}): CreatureWeatherInputs => ({
  rain: 0, snowfall: 0, puddle: 0, groundWet: 0, sky: 1, speed: 0, grounded: true, turning: false, temperature: 12, ...over,
});

function run(w: CreatureWeather, seconds: number, over: Partial<CreatureWeatherInputs> = {}, dt = 0.25): void {
  const inp = inputs(over);
  for (let t = 0; t < seconds; t += dt) w.step(dt, inp, cfg);
}

// ───────────────────────────────────────────── the pure coat state

describe('creature weather state (WP5)', () => {
  it('soaks in the rain and dries slowly after, faster in warm air than in the cold', () => {
    const w = new CreatureWeather();
    run(w, 20, { rain: 1 });
    expect(w.wet).toBeGreaterThan(0.5);
    const warm = new CreatureWeather();
    warm.wet = 1;
    run(warm, 60, { temperature: 22 });
    const cold = new CreatureWeather();
    cold.wet = 1;
    run(cold, 60, { temperature: -3 });
    expect(warm.wet).toBeLessThan(cold.wet);
    expect(cold.wet).toBeGreaterThan(0.5);
  });

  it('a puddle underfoot and damp ground seep into the coat even without rain', () => {
    const w = new CreatureWeather();
    run(w, 30, { puddle: 1 });
    expect(w.wet).toBeGreaterThan(0.5);
    const g = new CreatureWeather();
    run(g, 30, { groundWet: 1 });
    expect(g.wet).toBeGreaterThan(0.1);
  });

  it('snow settles only on a creature that stands still, and movement works it off', () => {
    const w = new CreatureWeather();
    run(w, 40, { snowfall: 1, temperature: -3 });
    expect(w.snow).toBeGreaterThan(0.9);
    expect(w.snowHead + w.snowBack).toBeCloseTo(w.snow, 5);
    expect(w.snowHead).toBeGreaterThan(w.snowBack); // it settles head-first
    // a slow amble is below the shed speed: the load holds
    const amble = new CreatureWeather();
    amble.snow = 0.8;
    run(amble, 5, { snowfall: 0, speed: 0.2, temperature: -3 });
    expect(amble.snow).toBeCloseTo(0.8, 4);
    // a trot sheds it
    const trot = new CreatureWeather();
    trot.snow = 0.8;
    run(trot, 5, { speed: 0.6, temperature: -3 });
    expect(trot.snow).toBeCloseTo(0, 4);
    // airborne, nothing settles
    const hop = new CreatureWeather();
    run(hop, 40, { snowfall: 1, grounded: false, temperature: -3 });
    expect(hop.snow).toBe(0);
  });
  it('exposes the exact snow mass each step loses to grounded movement, and nothing else', () => {
    // a trot: the shed is the actual pre/post clamp delta, not a nominal rate
    const trot = new CreatureWeather();
    trot.snow = 0.8;
    trot.step(0.25, inputs({ speed: 0.6, temperature: -3 }), cfg);
    expect(trot.shed).toBeGreaterThan(0);
    expect(trot.shed).toBeCloseTo(cfg.snowShed * 0.65 * 0.25, 6);
    // nearly bare: the clamp bites, so the shed is capped at the mass that really left the coat
    const bare = new CreatureWeather();
    bare.snow = 0.01;
    bare.step(0.25, inputs({ speed: 0.6, temperature: -3 }), cfg);
    expect(bare.snow).toBe(0);
    expect(bare.shed).toBeCloseTo(0.01, 6);
    // standing still under falling snow accumulates without shedding
    const still = new CreatureWeather();
    still.step(0.25, inputs({ snowfall: 1, temperature: -3 }), cfg);
    expect(still.snow).toBeGreaterThan(0);
    expect(still.shed).toBe(0);
    // a thaw melts mass off the coat but sheds nothing
    const thaw = new CreatureWeather();
    thaw.snow = 0.8;
    thaw.step(0.25, inputs({ temperature: 10 }), cfg);
    expect(thaw.snow).toBeLessThan(0.8);
    expect(thaw.shed).toBe(0);
    // and the field resets with the coat
    trot.reset();
    expect(trot.shed).toBe(0);
  });

  it('a thaw melts the snow load into wetness', () => {
    const w = new CreatureWeather();
    w.snow = 1;
    w.wet = 0.5;
    run(w, 30, { temperature: 10 });
    expect(w.snow).toBeLessThan(0.6);
    const bare = new CreatureWeather();
    bare.wet = 0.5;
    run(bare, 30, { temperature: 10 });
    expect(w.wet).toBeGreaterThan(bare.wet); // the melt keeps the coat damp longer
  });

  it('asks to shake only when a loaded coat has stopped or is turning in place', () => {
    const stopped = new CreatureWeather();
    stopped.wet = 0.8;
    stopped.step(0.25, inputs(), cfg);
    expect(stopped.shakeRequest).toBeGreaterThan(0.35);
    const walking = new CreatureWeather();
    walking.wet = 0.8;
    walking.step(0.25, inputs({ speed: 0.5 }), cfg);
    expect(walking.shakeRequest).toBe(0);
    const pivoting = new CreatureWeather();
    pivoting.wet = 0.8;
    pivoting.step(0.25, inputs({ speed: 0.4, turning: true }), cfg);
    expect(pivoting.shakeRequest).toBeGreaterThan(0);
    const light = new CreatureWeather();
    light.wet = 0.3;
    light.step(0.25, inputs(), cfg);
    expect(light.shakeRequest).toBe(0);
  });

  it('drips from a soaked coat once the rain has moved on, never while it falls', () => {
    const w = new CreatureWeather();
    w.wet = 0.9;
    w.step(0.25, inputs(), cfg);
    expect(w.drip).toBeGreaterThan(0.8);
    w.step(0.25, inputs({ rain: 0.5 }), cfg);
    expect(w.drip).toBe(0);
  });

  it('resets to a dry, clean coat', () => {
    const w = new CreatureWeather();
    run(w, 40, { rain: 1, snowfall: 1, temperature: -3 });
    w.shakeRequest = 0.7;
    w.reset();
    expect(w).toMatchObject({ wet: 0, snow: 0, snowHead: 0, snowBack: 0, shakeRequest: 0, drip: 0 });
  });
});

// ───────────────────────────────────────────── the world system (fake host, real bus + surface + weather)

/** Test double for CreatureAgent: exactly the members the system touches, all typed. */
interface FakeAgent {
  pos: THREE.Vector3;
  yaw: number;
  speed: number;
  paused: boolean;
  /** Set to false to simulate a creature too busy to notice the falling snow. */
  busy: boolean;
  physical: { grounded: boolean };
  turning: () => boolean;
  rig: FakeRig;
  perceive: (kind: string, x: number, y: number, z: number) => boolean;
  context: (kind: string, position: THREE.Vector3, strength?: number) => boolean;
  shakeActive: boolean;
  shakeSpray: number;
  beginShake: (strength: number, weather: CreatureWeather, seconds: number) => void;
  shakes: { strength: number; seconds: number }[];
  notices: { kind: string; x: number; y: number; z: number; strength?: number }[];
}

interface FakeRig {
  worldHeight: number;
  weatherWrites: { wet: number; snow: number; face: number; time: number }[];
  lookWrites: { porosity: number; glossFloor: number; facePad: number }[];
  setWeather: (wet: number, snow: number, face: number, time: number) => void;
  setWeatherLook: (porosity: number, glossFloor: number, facePad: number) => void;
}

function fakeAgent(): FakeAgent {
  const rig: FakeRig = {
    worldHeight: 0.5,
    weatherWrites: [],
    lookWrites: [],
    setWeather(wet, snow, face, time) {
      rig.weatherWrites.push({ wet, snow, face, time });
    },
    setWeatherLook(porosity, glossFloor, facePad) {
      rig.lookWrites.push({ porosity, glossFloor, facePad });
    },
  };
  const agent: FakeAgent = {
    pos: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    speed: 0,
    paused: false,
    busy: false,
    physical: { grounded: true },
    turning: () => false,
    rig,
    perceive(kind, x, y, z) {
      agent.notices.push({ kind, x, y, z });
      return true;
    },
    context(kind, position, strength) {
      if (agent.busy) return false; // a busy creature misses the notice entirely
      agent.notices.push({ kind, x: position.x, y: position.y, z: position.z, strength });
      return true;
    },
    shakeActive: false,
    shakeSpray: 0,
    beginShake(strength, _weather, seconds) {
      agent.shakes.push({ strength, seconds });
      agent.shakeSpray = strength; // stand-in for the crest that publishes the spray
    },
    shakes: [],
    notices: [],
  };
  return agent;
}

function makeSystem() {
  const content = withTiles([{}]);
  const surface = new SurfaceState(content, resolveTiles(content).tiles);
  const weather = new Weather(content.environment.weather);
  weather.setPreview('clear', 0);
  weather.step(30);
  const bus = new EnvEventBus();
  const agent = fakeAgent();
  let clock = 0;
  // One boundary cast: the fake implements every member the system touches.
  const creature = agent as unknown as CreatureAgent;
  const host: CreatureWeatherHost = {
    envBus: bus,
    weather,
    surface: () => surface,
    agents: () => [creature],
    time: () => clock,
  };
  const sys = new CreatureWeatherSystem(content.environment.creatureWeather, host);
  const drain = () => {
    const table: Array<EnvEventHandler | undefined> = new Array(10);
    const hits: { type: number; x: number; y: number; z: number; a: number; b: number; source: number }[] = [];
    for (const t of [EnvEvent.shake, EnvEvent.drip, EnvEvent.powder]) {
      table[t] = (x, y, z, a, b, source) => hits.push({ type: t, x, y, z, a, b, source });
    }
    bus.drain(table);
    return hits;
  };
  return {
    sys, surface, weather, bus, agent, drain,
    tick: (dt: number) => {
      clock += dt;
      sys.update(dt);
    },
  };
}

describe('creature weather system (WP5)', () => {
  it('a soaked creature that stops shakes itself off: one animation, one spray event', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot with a dry coat
    m.sys.weatherOf(0)!.wet = 0.9;
    m.tick(0.25);
    expect(m.agent.shakes).toHaveLength(1);
    expect(m.agent.shakes[0].strength).toBeGreaterThan(0.3);
    expect(m.agent.shakes[0].seconds).toBe(cfg.shakeTime);
    const events = m.drain();
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe(EnvEvent.shake);
    expect(events[0].a).toBeGreaterThan(0.3);
    expect(events[0].source).toBe(0);
  });

  it('the shake is rate-limited: no second one before the cooldown, a fresh one after', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.sys.weatherOf(0)!.wet = 0.9;
    m.tick(0.25);
    for (let t = 0; t < cfg.shakeCooldown - 1; t += 0.5) m.tick(0.5);
    expect(m.agent.shakes).toHaveLength(1);
    for (let t = 0; t < 4; t += 0.5) m.tick(0.5);
    expect(m.agent.shakes.length).toBeGreaterThan(1);
  });

  it('writes the coat to the rig every update', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    expect(m.agent.rig.weatherWrites).toHaveLength(1);
    m.sys.weatherOf(0)!.wet = 0.4;
    m.tick(0.25);
    expect(m.agent.rig.weatherWrites).toHaveLength(2);
    const write = m.agent.rig.weatherWrites[1];
    expect(write.wet).toBeGreaterThan(0.38); // the soak, less one tick of drying
    expect(write.wet).toBeLessThanOrEqual(0.4);
    expect(write.face).toBe(cfg.faceMask);
    expect(write.time).toBe(0.5);
    m.tick(0.25);
    expect(m.agent.rig.weatherWrites).toHaveLength(3);
  });

  it('drips once the coat is soaked and the rain has moved on', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.sys.weatherOf(0)!.wet = 0.95;
    for (let t = 0; t < 4; t += 0.25) m.tick(0.25);
    expect(m.drain().some((e) => e.type === EnvEvent.drip)).toBe(true);
  });

  it('a warm thaw melts the load off a motionless creature without one powder event', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.weather.temperature = 12;
    m.sys.weatherOf(0)!.snow = 0.9;
    for (let t = 0; t < 6; t += 0.25) m.tick(0.25);
    expect(m.sys.weatherOf(0)!.snow).toBeLessThan(0.9); // mass really is leaving the coat
    expect(m.drain().some((e) => e.type === EnvEvent.powder)).toBe(false);
  });

  it('sub-quantum interrupted movement conserves its carry: mass is banked, never double-spent', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.weather.temperature = -3;
    m.sys.weatherOf(0)!.snow = 0.8;
    m.agent.speed = 0.42; // a slow trot: each tick sheds less than one powder quantum
    const perTick = cfg.snowShed * 0.2 * 0.25;
    const moves = Math.ceil(cfg.powderMass / perTick); // moving ticks it takes to bank one quantum
    m.tick(0.25);
    expect(m.drain().some((e) => e.type === EnvEvent.powder)).toBe(false); // sub-quantum, banked
    m.agent.speed = 0; // stopped: the carry must survive, still no premature puff
    for (let t = 0; t < 2.5; t += 0.25) m.tick(0.25);
    expect(m.drain().some((e) => e.type === EnvEvent.powder)).toBe(false);
    m.agent.speed = 0.42; // movement resumes
    for (let i = 0; i < moves - 2; i++) m.tick(0.25); // the banked carry is still under one quantum
    expect(m.drain().some((e) => e.type === EnvEvent.powder)).toBe(false);
    m.tick(0.25); // the moves-th moving tick crosses the quantum: exactly one puff, one quantum spent
    const first = m.drain().filter((e) => e.type === EnvEvent.powder);
    expect(first).toHaveLength(1);
    expect(first[0].a).toBeCloseTo(cfg.powderMass, 6); // a is the true emitted mass, not the render strength
    for (let t = 0; t < 4.25; t += 0.25) m.tick(0.25); // 17 more moving ticks
    const total = first.length + m.drain().filter((e) => e.type === EnvEvent.powder).length;
    const shed = 0.8 - m.sys.weatherOf(0)!.snow;
    const moved = (moves + 17) * perTick; // every moving tick at the 0.42 m/s trot
    expect(shed).toBeCloseTo(moved, 5); // only movement ever removed mass
    expect(total).toBe(Math.floor(moved / cfg.powderMass)); // banked carry ⇒ exact floor accounting, no double-spend
  });

  it('powder puffs from the upper back, just off the coat behind the body, above the support', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.weather.temperature = -3;
    m.agent.yaw = Math.PI / 2; // facing +x: forward = (sin, cos) of yaw, so the back sits at -x
    m.sys.weatherOf(0)!.snow = 0.8;
    m.agent.speed = 0.6; // a trot banks one quantum every couple of ticks
    let events = m.drain().filter((e) => e.type === EnvEvent.powder);
    for (let i = 0; i < 8 && events.length === 0; i++) {
      m.tick(0.25);
      events = m.drain().filter((e) => e.type === EnvEvent.powder);
    }
    expect(events).toHaveLength(1); // the first puff, emitted on the tick the banked carry crossed one quantum
    const e = events[0];
    expect(e.x).toBeCloseTo(-0.16, 5); // just behind the body along -forward
    expect(e.z).toBeCloseTo(0, 5);
    expect(e.y).toBeCloseTo(0.35, 5); // rig worldHeight 0.5 × 0.7: above the grounded support
    expect(e.y).toBeGreaterThan(0.2);
    expect(e.a).toBeCloseTo(cfg.powderMass, 6);
    expect(e.b).toBeGreaterThan(0.5); // the render response strength rides in b, not the tiny mass
    // the causal ring logs the exact emission position, not the feet
    const entry = m.sys.dump().at(-1)!;
    expect(entry.kind).toBe('powder');
    expect(entry.x).toBeCloseTo(-0.16, 5);
    expect(entry.y).toBeCloseTo(0.35, 5);
    expect(entry.z).toBeCloseTo(0, 5);
  });

  it('falling snow is pointed out once per episode, only where it reaches the coat', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.weather.temperature = -3;
    m.weather.setPreview('snow', 0.95);
    m.weather.step(10); // past the transition: full snowfall
    m.agent.busy = true;
    m.tick(0.25);
    m.tick(0.25);
    expect(m.agent.notices.filter((n) => n.kind === 'snowfall')).toHaveLength(0); // too busy: the episode latch must not close on a missed roll
    m.agent.busy = false;
    m.tick(0.25);
    const seen = m.agent.notices.filter((n) => n.kind === 'snowfall');
    expect(seen).toHaveLength(1); // noticed: exactly one stimulus this episode
    expect(seen[0].y).toBeGreaterThan(0.5); // the position is the sky above the creature, so `face stimulus` looks up at the flakes
    expect(seen[0].strength).toBeGreaterThan(0.4); // the exposure reaching the coat scales the notice
    m.tick(0.25);
    m.tick(0.25);
    expect(m.agent.notices.filter((n) => n.kind === 'snowfall')).toHaveLength(1); // latched for the rest of the episode
    m.weather.setPreview('clear', 1);
    m.weather.step(10);
    m.tick(0.25); // the snowfall on the creature died away: the latch re-arms
    m.weather.setPreview('snow', 0.95);
    m.weather.step(10);
    m.tick(0.25);
    expect(m.agent.notices.filter((n) => n.kind === 'snowfall')).toHaveLength(2); // a new episode notices again
  });

  it('settled litter alone raises no notice: only a real, accepted lift event does', () => {
    const m = makeSystem();
    m.surface.seed('leaves', 0, 0, 0.6); // litter lying on the ground, nothing lifting it
    for (let t = 0; t < 8; t += 0.25) m.tick(0.25);
    expect(m.agent.notices).toHaveLength(0);
    expect(m.sys.gustHeard).toBe(0);
  });

  it('a real lift event routes its launch position to the creature', () => {
    const m = makeSystem();
    m.sys.onLitterLift(0.5, 0.375, 0.5); // 0.375 is exact in the log's Float32 storage
    expect(m.agent.notices.map((n) => n.kind)).toEqual(['gust_leaf']);
    expect(m.agent.notices[0]).toMatchObject({ x: 0.5, y: 0.375, z: 0.5 });
    expect(m.sys.gustHeard).toBe(1);
    expect(m.sys.gustNoticed).toBe(1);
    expect(m.sys.dump()).toEqual([expect.objectContaining({ kind: 'gust_leaf', x: 0.5, y: 0.375, z: 0.5 })]);
  });

  it('routes canopy snow releases to the creature as a stimulus', () => {
    const m = makeSystem();
    m.sys.onSnowRelease(0.5, 0.4, 0.5);
    expect(m.agent.notices.map((n) => n.kind)).toEqual(['snow_release']);
    expect(m.sys.snowHeard).toBe(1);
    expect(m.sys.snowNoticed).toBe(1);
  });

  it('reset clears the coats, counters and the causal ring', () => {
    const m = makeSystem();
    m.tick(0.25); // creates the slot
    m.sys.weatherOf(0)!.wet = 0.9;
    m.tick(0.25);
    expect(m.sys.dump().length).toBeGreaterThan(0);
    m.sys.reset();
    expect(m.sys.dump()).toHaveLength(0);
    expect(m.sys.weatherOf(0)).toBeUndefined();
    expect(m.sys.shakes).toBe(0);
    m.tick(0.25);
    expect(m.sys.weatherOf(0)!.wet).toBeLessThan(0.05); // a fresh, dry coat
  });
});

describe('save compatibility (WP5)', () => {
  it('creature weather never touches the version-1 surface snapshot', () => {
    const content = withTiles([{}]);
    const tiles = resolveTiles(content).tiles;
    const s = new SurfaceState(content, tiles);
    s.seed('puddle', 0, 0, 0.8); // something in the world worth keeping
    const before = JSON.stringify(s.snapshot());

    const weather = new Weather(content.environment.weather);
    weather.setPreview('rain', 0.9);
    weather.step(30);
    const agent = fakeAgent();
    agent.speed = 0.5;
    const creature = agent as unknown as CreatureAgent; // same boundary cast as makeSystem
    const bus = new EnvEventBus();
    const sys = new CreatureWeatherSystem(content.environment.creatureWeather, {
      envBus: bus, weather, surface: () => s, agents: () => [creature], time: () => 0,
    });
    sys.update(0.25); // creates the slot
    // soak it, load it, shake it, drip it, powder it — nothing may land in the save
    for (let t = 0; t < 30; t += 0.25) {
      sys.weatherOf(0)!.wet = 0.95;
      sys.weatherOf(0)!.snow = 0.8;
      sys.update(0.25);
    }
    bus.drain(new Array(10));
    const snap = s.snapshot();
    expect(snap.version).toBe(1);
    expect(JSON.stringify(snap)).toBe(before);
    expect(s.data[s.at(0, 0)!.index + CHANNEL.water]).toBeGreaterThan(0); // the puddle itself survived
  });
});
