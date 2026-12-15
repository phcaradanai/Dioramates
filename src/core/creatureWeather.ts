/**
 * Per-creature weather state (P03 WP5). Pure data + a pure, allocation-free `step`: the caller owns one reused
 * `CreatureWeatherInputs` scratch object. The class never touches the world (no events, no particles, no shaders) —
 * the creature-weather system (`src/world/creatureWeatherSystem.ts`) feeds it exposure readings and consumes the
 * results. Transient by design: never saved, never in `SurfaceState.snapshot()`.
 */

/** Knobs the step rules read; shipped values live in `content/environment.json` `creatureWeather`. */
export interface CreatureWeatherCfg {
  wetRate: number;
  dryRate: number;
  snowRate: number;
  snowSpeed: number;
  snowShedSpeed: number;
  snowShed: number;
  meltRate: number;
  shakeThreshold: number;
  dripPerSecond: number;
}

/** One frame of exposure readings for a single creature (reused scratch, see `step`). */
export interface CreatureWeatherInputs {
  /** Rain reaching the creature after shelter (0..1) */
  rain: number;
  /** Snowfall reaching the creature after shelter (0..1) */
  snowfall: number;
  /** Standing water under the feet (0..1 of the puddle threshold) */
  puddle: number;
  /** Damp ground under the feet (0..1) */
  groundWet: number;
  /** 1 = open sky, 0 = fully sheltered */
  sky: number;
  /** Horizontal speed (m/s) */
  speed: number;
  grounded: boolean;
  /** Turning in place this frame (slow speed but real yaw change) */
  turning: boolean;
  /** Air temperature (°C) */
  temperature: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export class CreatureWeather {
  /** 0..1 how soaked the coat is; drives darkening, sheen and drips */
  wet = 0;
  /** 0..1 snow mass resting on the body */
  snow = 0;
  /** 0..1 share of that snow that sits on the head (face region is always masked out) */
  snowHead = 0;
  /** 0..1 share of that snow that sits on the back */
  snowBack = 0;
  /** 0..1 strength of a pending shake-off; the animation consumes it and sets it back to 0 */
  shakeRequest = 0;
  /** 0..1 drip emission strength this frame */
  drip = 0;
  /** 0..1 snow mass lost this frame to grounded movement (the movement-shedding clamp only — never accumulation, melt or shake) */
  shed = 0;
  /** Private: eased split of `snow` between head and back (kept out of the consumer contract) */
  private headShare = 0.55;

  reset(): void {
    this.wet = 0;
    this.snow = 0;
    this.snowHead = 0;
    this.snowBack = 0;
    this.shakeRequest = 0;
    this.drip = 0;
    this.shed = 0;
    this.headShare = 0.55;
  }

  /**
   * Advance the coat by `dt` seconds. `in` is caller-owned scratch (never stored). All rules from the P03 brief:
   * rain and puddles soak; warmth dries; snow settles only on a creature that stands (nearly) still under falling
   * snow; warmth melts it into wetness; moving sheds it; a loaded, stopped creature asks to shake itself off.
   */
  step(dt: number, inp: CreatureWeatherInputs, cfg: CreatureWeatherCfg): void {
    // ── wetness: rain soaks the coat; standing water and damp ground seep in while grounded
    const soak = inp.rain + inp.puddle * 0.55 + inp.groundWet * 0.12;
    if (soak > 0) this.wet = clamp01(this.wet + soak * cfg.wetRate * dt);
    else {
      // drying scales with warmth: a mild day clears the coat, a freezing night barely dries it
      const warmth = clamp01((inp.temperature + 3) / 14);
      this.wet = Math.max(0, this.wet - cfg.dryRate * (0.4 + 0.6 * warmth) * dt);
    }

    // ── snow: only a creature that stands (nearly) still, on the ground, under falling snow collects a load
    const still = inp.grounded && inp.speed < cfg.snowSpeed;
    if (still && inp.snowfall > 0) this.snow = clamp01(this.snow + inp.snowfall * cfg.snowRate * dt);
    // warmth above ~1 °C melts the load and wets the coat with it — only real snow mass can become wetness
    if (inp.temperature > 1 && this.snow > 0) {
      const melt = Math.min(this.snow, cfg.meltRate * Math.min(1, (inp.temperature - 1) / 8) * dt);
      this.snow -= melt;
      this.wet = clamp01(this.wet + melt * 0.5);
    }
    // moving through the world works the load off, faster the faster the walk
    this.shed = 0;
    if (inp.grounded && inp.speed > cfg.snowShedSpeed) {
      const before = this.snow;
      this.snow = Math.max(0, this.snow - cfg.snowShed * Math.min(1, (inp.speed - cfg.snowShedSpeed) / 0.4) * dt);
      this.shed = before - this.snow; // the actual clamped delta: what the powder accounting downstream spends
    }

    // ── head/back split: accumulating settles head-first, shedding leaves the head for last
    const headTarget = still && inp.snowfall > 0 ? 0.55 : 0.4;
    this.headShare += (headTarget - this.headShare) * (1 - Math.exp(-dt * 0.5));
    this.snowHead = this.snow * this.headShare;
    this.snowBack = this.snow * (1 - this.headShare);

    // ── shake-off: a loaded or soaked creature that has stopped (or is turning in place) wants to shake
    const mass = this.snow + this.wet;
    if (
      this.shakeRequest <= 0 &&
      mass > cfg.shakeThreshold &&
      inp.grounded &&
      (inp.speed < 0.05 || inp.turning)
    ) {
      this.shakeRequest = Math.min(1, 0.5 + 0.5 * Math.min(1, mass - cfg.shakeThreshold));
    }

    // ── drips: a soaked coat keeps dripping for a while after the rain has moved on
    this.drip = this.wet > 0.45 && inp.rain < 0.02 ? Math.min(1, (this.wet - 0.45) / 0.4) : 0;
  }
}
