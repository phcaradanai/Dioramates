/**
 * Weather moments (technique `storm-flash-and-rainbow`, ADR 0064): the two beats a shower is remembered by.
 *
 *  - Storm: while the rain is heavy, lightning strikes at irregular intervals. Each strike is a quick double flicker of
 *    the whole scene's light, and the thunder follows a beat later (the delay is the distance of the strike).
 *  - Rainbow: after a real shower ends in daylight, a rainbow fades in slowly, holds, and fades away. Rain returning
 *    clears it early.
 *
 * Pure and deterministic (seeded): the world feeds it the rain level and whether the sun is up, and reads `flash`,
 * `rainbow` and the thunder claps it reports. Nothing here draws, plays or allocates per frame.
 */
import { Rng } from './rng.ts';

export interface StormConfig {
  /** rain level (0..1) at and above which lightning can strike */
  minRain: number;
  /** seconds between strikes at full rain [min, max]; lighter storms strike less often */
  every: [number, number];
  /** seconds between the flash and its thunder [min, max] */
  thunderDelay: [number, number];
}
export interface RainbowConfig {
  /** the shower must have reached this rain level for a rainbow to follow */
  afterRain: number;
  /** seconds: fade in, hold, fade out */
  fadeIn: number;
  hold: number;
  fadeOut: number;
}

export class WeatherMoments {
  /** 0..1 brightness of the current lightning flicker */
  flash = 0;
  /** 0..1 visibility of the rainbow */
  rainbow = 0;
  /** total thunder claps so far (a host plays/announces each new one) */
  claps = 0;
  /** total strikes so far */
  strikes = 0;
  private readonly rng: Rng;
  private nextStrike = -1;
  private sinceStrike = 99;
  private pendingThunder: number[] = [];
  private peakRain = 0;
  private bowAge = -1;

  constructor(seed = 11) {
    this.rng = new Rng(seed);
  }

  /** Advance by dt seconds. Returns the number of thunder claps that sounded during this step. */
  step(dt: number, rain: number, sunUp: boolean, storm: StormConfig | undefined, bow: RainbowConfig | undefined): number {
    let claps = 0;
    // ── storm
    this.sinceStrike += dt;
    if (storm && rain >= storm.minRain) {
      const heavy = Math.min(1, (rain - storm.minRain) / Math.max(0.05, 1 - storm.minRain));
      if (this.nextStrike < 0) this.nextStrike = this.rng.range(storm.every[0], storm.every[1]) * (1.6 - 0.6 * heavy) * 0.5;
      this.nextStrike -= dt;
      if (this.nextStrike <= 0) {
        this.sinceStrike = 0;
        this.strikes++;
        this.pendingThunder.push(this.rng.range(storm.thunderDelay[0], storm.thunderDelay[1]));
        this.nextStrike = this.rng.range(storm.every[0], storm.every[1]) * (1.6 - 0.6 * heavy);
      }
    } else this.nextStrike = -1;
    this.flash = flicker(this.sinceStrike);
    for (let i = this.pendingThunder.length - 1; i >= 0; i--) {
      this.pendingThunder[i] -= dt;
      if (this.pendingThunder[i] <= 0) { this.pendingThunder.splice(i, 1); claps++; }
    }
    this.claps += claps;
    // ── rainbow
    if (bow) {
      if (rain > 0.05) this.peakRain = Math.max(this.peakRain, rain);
      if (this.bowAge < 0 && rain < 0.05 && this.peakRain >= bow.afterRain && sunUp) { this.bowAge = 0; this.peakRain = 0; }
      if (this.bowAge >= 0) {
        // rain coming back (or the sun setting) skips straight to the fade out
        if ((rain > 0.15 || !sunUp) && this.bowAge < bow.fadeIn + bow.hold) this.bowAge = bow.fadeIn + bow.hold + (1 - this.rainbow) * bow.fadeOut;
        this.bowAge += dt;
        this.rainbow = rainbowEnvelope(this.bowAge, bow);
        if (this.bowAge >= bow.fadeIn + bow.hold + bow.fadeOut) { this.bowAge = -1; this.rainbow = 0; }
      }
      if (rain < 0.02 && this.bowAge < 0 && !sunUp) this.peakRain = 0; // a shower that ends at night leaves no rainbow for the morning
    } else { this.rainbow = 0; this.bowAge = -1; }
    return claps;
  }

  /** Start a strike now (Studio preview and evidence). */
  strike(storm: StormConfig): void {
    this.sinceStrike = 0;
    this.strikes++;
    this.pendingThunder.push(this.rng.range(storm.thunderDelay[0], storm.thunderDelay[1]));
  }
  /** Start the rainbow now (Studio preview and evidence). */
  showRainbow(): void {
    this.bowAge = 0;
  }
}

/** A lightning flicker: a bright first pulse, a dimmer second one 0.16 s later, both decaying fast. */
export function flicker(t: number): number {
  if (t < 0 || t > 0.9) return 0;
  const p1 = Math.exp(-t / 0.07);
  const t2 = t - 0.16;
  const p2 = t2 < 0 ? 0 : 0.55 * Math.exp(-t2 / 0.09) * Math.min(1, t2 / 0.015);
  return Math.min(1, p1 + p2);
}

export function rainbowEnvelope(age: number, bow: RainbowConfig): number {
  const s = (x: number) => { const c = Math.min(1, Math.max(0, x)); return c * c * (3 - 2 * c); };
  if (age < 0) return 0;
  if (age < bow.fadeIn) return s(age / bow.fadeIn);
  if (age < bow.fadeIn + bow.hold) return 1;
  return 1 - s((age - bow.fadeIn - bow.hold) / bow.fadeOut);
}
