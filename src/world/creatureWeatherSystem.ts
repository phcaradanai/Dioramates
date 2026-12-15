/**
 * Creature-weather system (P03 WP5): the bridge between the environment and every creature's coat.
 * Per agent it owns one `CreatureWeather` and a few timers, and once per frame it:
 *   - reads exposure (shelter `sky`, rain/snow reaching the spot, puddle and damp ground under the feet),
 *   - steps the coat state and writes it to the rig uniforms (darkening, snow cap, face mask),
 *   - starts the shake-off animation when a loaded creature has stopped, and pushes its spray as `EnvEvent.shake`,
 *   - rate-limits drips (`EnvEvent.drip`) onto the bus and spends banked movement-shed mass as bounded powder
 *     puffs (`EnvEvent.powder`), one quantum per frame at most,
 *   - perceives `gust_leaf` when the world reports litter actually lifted off the ground beside it.
 * Snow falling off a canopy is routed in by the world's `snowRelease` handler (`onSnowRelease`), gust launches by
 * its `litterLift` handler (`onLitterLift`) — pushed only when the particle pool accepted the launch.
 * Pure simulation: no DOM, no WebGL — the world supplies the host functions. Counters and a small stimulus ring
 * record the causal chain for diagnostics; `dump()` allocates, and only when called.
 */
import * as THREE from 'three';
import { CHANNEL, type SurfaceCell, type SurfaceState } from '../core/surfaces.ts';
import { EnvEvent, type EnvEventBus } from '../core/envEvents.ts';
import { CreatureWeather, type CreatureWeatherInputs } from '../core/creatureWeather.ts';
import type { CreatureWeatherT } from '../core/envSchema.ts';
import type { Weather } from '../core/weather.ts';
import type { CreatureAgent } from './agent.ts';

/** What the system needs from the world. Function-valued so the world can hand over late-bound state. */
export interface CreatureWeatherHost {
  envBus: EnvEventBus;
  weather: Weather;
  surface(): SurfaceState | undefined;
  agents(): readonly CreatureAgent[];
  /** world clock in seconds */
  time(): number;
}

/** Kinds stored in the stimulus ring; keep in sync with `dump()`. */
const LOG_KINDS = ['shake', 'drip', 'powder', 'snow_release', 'gust_leaf', 'snowfall'] as const;
const LOG_CAP = 64;

interface Slot {
  weather: CreatureWeather;
  shakeCooldown: number;
  dripCarry: number;
  powderCarry: number;
  /** Episode latch for the `snowfall` stimulus: true from the first real notice until the snowfall on this creature dies away. */
  snowfallSeen: boolean;
}

export class CreatureWeatherSystem {
  cfg: CreatureWeatherT;
  private readonly host: CreatureWeatherHost;
  private readonly slots: Slot[] = [];
  /** One reused exposure scratch (hot path: allocation-free). */
  private readonly inputs: CreatureWeatherInputs = { rain: 0, snowfall: 0, puddle: 0, groundWet: 0, sky: 1, speed: 0, grounded: true, turning: false, temperature: 0 };
  /** One reused stimulus position scratch (hot path: allocation-free). */
  private readonly stimulusPoint = new THREE.Vector3();

  // causal evidence: counters plus a fixed stimulus ring
  shakes = 0;
  drips = 0;
  powders = 0;
  snowHeard = 0;
  snowNoticed = 0;
  gustHeard = 0;
  gustNoticed = 0;
  wetPeak = 0;
  snowPeak = 0;
  private readonly logT = new Float64Array(LOG_CAP);
  private readonly logX = new Float32Array(LOG_CAP);
  private readonly logY = new Float32Array(LOG_CAP);
  private readonly logZ = new Float32Array(LOG_CAP);
  private readonly logK = new Uint8Array(LOG_CAP);
  private readonly logA = new Uint8Array(LOG_CAP);
  private logHead = 0;
  private logCount = 0;

  constructor(cfg: CreatureWeatherT, host: CreatureWeatherHost) {
    this.cfg = cfg;
    this.host = host;
  }

  /** Live content edit of the knobs (the Studio writes `environment.creatureWeather`). */
  configure(cfg: CreatureWeatherT): void {
    this.cfg = cfg;
    for (const a of this.host.agents()) a.rig.setWeatherLook(cfg.porosity, cfg.glossFloor, cfg.faceMaskRadius);
  }

  /** Creatures were rebuilt: every coat starts dry and clean. */
  reset(): void {
    this.slots.length = 0;
    this.shakes = 0;
    this.drips = 0;
    this.powders = 0;
    this.snowHeard = 0;
    this.snowNoticed = 0;
    this.gustHeard = 0;
    this.gustNoticed = 0;
    this.wetPeak = 0;
    this.snowPeak = 0;
    this.logHead = 0;
    this.logCount = 0;
  }

  /** Coat state of one agent (by index in the world's agent list), for reaction context scaling. */
  weatherOf(index: number): CreatureWeather | undefined {
    return this.slots[index]?.weather;
  }

  /** How wet one agent's coat is (0..1) — the world scales puddle curiosity down for an already-soaked creature. */
  wetOf(agent: CreatureAgent): number {
    const agents = this.host.agents();
    for (let i = 0; i < agents.length; i++) {
      if (agents[i] === agent) return this.slots[i]?.weather.wet ?? 0;
    }
    return 0;
  }

  /** The world's `snowRelease` handler routes every canopy / prop release here: creatures may notice the little fall. */
  onSnowRelease(x: number, y: number, z: number): void {
    for (const a of this.host.agents()) {
      this.snowHeard++;
      this.log('snow_release', x, y, z, -1);
      if (a.perceive('snow_release', x, y, z)) this.snowNoticed++;
    }
  }

  /**
   * The world's `litterLift` handler routes every accepted gust launch here: the world pushes the event only when the
   * particle pool accepted the emit, so this is a real leaf taking flight, never settled litter or a refused spawn.
   * The notice roll (radius, chance, cooldown) belongs to the reaction's trigger, as for any leaf landing.
   */
  onLitterLift(x: number, y: number, z: number): void {
    for (const a of this.host.agents()) {
      this.gustHeard++;
      this.log('gust_leaf', x, y, z, -1);
      if (a.perceive('gust_leaf', x, y, z)) this.gustNoticed++;
    }
  }

  /**
   * Once per world update, AFTER the agents have moved (the world calls it right after the agent update loop; the
   * events it pushes are drained by the same frame's bus drain). Steps every coat, writes the rig uniforms, and
   * turns the results into events and stimuli.
   */
  update(dt: number): void {
    const surface = this.host.surface();
    const weather = this.host.weather;
    const agents = this.host.agents();
    if (!surface) return;
    const cfg = this.cfg;
    const time = this.host.time();
    while (this.slots.length < agents.length) {
      this.slots.push({ weather: new CreatureWeather(), shakeCooldown: 0, dripCarry: 0, powderCarry: 0, snowfallSeen: false });
    }
    const inp = this.inputs;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const s = this.slots[i];

      // exposure: shelter shades the spot, the ground under the feet decides puddles and seeping damp
      const cell: SurfaceCell | undefined = surface.at(a.pos.x, a.pos.z);
      const sky = cell?.sky ?? 1;
      inp.rain = weather.rain * sky;
      inp.snowfall = weather.snow * sky;
      inp.sky = sky;
      inp.speed = a.speed;
      inp.grounded = a.physical.grounded;
      inp.turning = a.turning();
      inp.temperature = weather.temperature;
      inp.puddle = 0;
      inp.groundWet = 0;
      if (cell && inp.grounded) {
        const idx = cell.index;
        inp.puddle = Math.min(1, surface.data[idx + CHANNEL.water] / Math.max(1e-4, surface.config.puddleThreshold));
        inp.groundWet = surface.data[idx + CHANNEL.wet];
      }

      s.weather.step(dt, inp, cfg);
      const wx = s.weather;
      if (wx.wet > this.wetPeak) this.wetPeak = wx.wet;
      if (wx.snow > this.snowPeak) this.snowPeak = wx.snow;
      a.rig.setWeather(wx.wet, wx.snow, cfg.faceMask, time);

      // shake-off: the coat asked for it, the animation plays it, this frame's spray becomes one event
      s.shakeCooldown = Math.max(0, s.shakeCooldown - dt);
      if (wx.shakeRequest > 0) {
        if (s.shakeCooldown <= 0 && !a.shakeActive && !a.paused) {
          a.beginShake(wx.shakeRequest, wx, cfg.shakeTime);
          s.shakeCooldown = cfg.shakeCooldown;
          this.shakes++;
          this.log('shake', a.pos.x, a.pos.y, a.pos.z, i);
        }
        wx.shakeRequest = 0; // consumed either way: a cooling-down creature does not bank the request
      }
      if (a.shakeSpray > 0) {
        this.host.envBus.push(
          EnvEvent.shake, a.pos.x, a.pos.y + a.rig.worldHeight * 0.55, a.pos.z,
          a.shakeSpray, Math.min(1, wx.wet + wx.snow), i,
        );
        a.shakeSpray = 0;
      }

      // drips: a soaked coat keeps shedding drops for a while after the rain moved on
      if (wx.drip > 0 && weather.rain < 0.05) {
        s.dripCarry += wx.drip * cfg.dripPerSecond * dt;
        if (s.dripCarry >= 1) {
          s.dripCarry = 0;
          this.drips++;
          // a slow deterministic sway so consecutive drops do not fall on the exact same spot
          const sway = Math.sin(time * 2.7 + i * 1.7) * 0.16;
          this.host.envBus.push(EnvEvent.drip, a.pos.x + sway, a.pos.y + a.rig.worldHeight * 0.5, a.pos.z - sway * 0.5, wx.drip * 0.5, 0, i);
          this.log('drip', a.pos.x, a.pos.y, a.pos.z, i);
        }
      } else s.dripCarry = 0;

      // powder: grounded movement sheds real snow mass; the system banks it and puffs off one bounded quantum.
      // Sub-quantum carry survives stop/slow frames, so interrupted movement keeps its progress and never double-spends.
      s.powderCarry += wx.shed;
      if (s.powderCarry >= cfg.powderMass) {
        s.powderCarry -= cfg.powderMass;
        this.powders++;
        // upper back, just off the coat: behind the body along -forward, at a rig-height-scaled ~0.36 m above support
        const ox = a.pos.x - Math.sin(a.yaw) * 0.16;
        const oy = a.pos.y + a.rig.worldHeight * 0.7;
        const oz = a.pos.z - Math.cos(a.yaw) * 0.16;
        // a = the true mass emitted (small); b = render response strength, so the puff still reads on screen
        this.host.envBus.push(EnvEvent.powder, ox, oy, oz, cfg.powderMass, Math.min(1, wx.snow * 1.6), i);
        this.log('powder', ox, oy, oz, i);
      }

      // falling snow on the coat: once per snowfall episode the system points the creature at the sky above it
      // (the stimulus sits over its head, so `face stimulus` looks up at the flakes), and a reaction can settle
      // it down long enough for the load to build. Only where snow actually reaches the coat — open-enough sky —
      // and the episode latch closes only on a real notice, so a busy or reacting creature retries next frame
      // instead of spending its one settle on a missed roll. The latch re-arms when the snowfall on it dies away.
      if (inp.snowfall > 0.4 && inp.sky > 0.7) {
        if (!s.snowfallSeen && a.context('snowfall', this.stimulusPoint.set(a.pos.x, a.pos.y + a.rig.worldHeight + 0.45, a.pos.z), inp.snowfall)) {
          s.snowfallSeen = true;
          this.log('snowfall', a.pos.x, a.pos.y + a.rig.worldHeight, a.pos.z, i);
        }
      } else if (inp.snowfall < 0.15) s.snowfallSeen = false;
    }
  }

  /** Record one stimulus event in the causal ring (hot path: no allocation). */
  private log(kind: (typeof LOG_KINDS)[number], x: number, y: number, z: number, agent: number): void {
    this.logT[this.logHead] = this.host.time();
    this.logX[this.logHead] = x;
    this.logY[this.logHead] = y;
    this.logZ[this.logHead] = z;
    this.logK[this.logHead] = LOG_KINDS.indexOf(kind);
    this.logA[this.logHead] = agent;
    this.logHead = (this.logHead + 1) % LOG_CAP;
    this.logCount = Math.min(LOG_CAP, this.logCount + 1);
  }

  /**
   * The most recent stimulus events, oldest first: { kind, t, x, y, z, agent }. Allocates — diagnostics only
   * (evidence capture, soak tests). Time is the world clock in seconds.
   */
  dump(): { kind: (typeof LOG_KINDS)[number]; t: number; x: number; y: number; z: number; agent: number }[] {
    const out: { kind: (typeof LOG_KINDS)[number]; t: number; x: number; y: number; z: number; agent: number }[] = [];
    for (let n = 0; n < this.logCount; n++) {
      const i = (this.logHead - this.logCount + n + LOG_CAP * 2) % LOG_CAP;
      out.push({ kind: LOG_KINDS[this.logK[i]], t: this.logT[i], x: this.logX[i], y: this.logY[i], z: this.logZ[i], agent: this.logA[i] });
    }
    return out;
  }
}
