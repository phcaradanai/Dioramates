import { clamp, damp } from './rng.ts';
import type { EnvironmentDefT, PRECIPITATION, SEASONS } from './schema.ts';

export type Season = (typeof SEASONS)[number];
export type WeatherMode = (typeof PRECIPITATION)[number];
export type WeatherConfig = EnvironmentDefT['weather'];
export type WeatherPhase = 'clear' | 'rain' | 'snow' | 'drying';
export type PrecipType = 'none' | 'rain' | 'snow';
/** Authored opening preview for one habitat (scene.atmosphere.weatherStart). */
export interface WeatherStart {
  mode: WeatherMode;
  intensity: number;
}
/** Precipitation envelope below which the sky counts as dry. */
const WET_EPS = 0.02;

/**
 * Apply a habitat's optional opening weather preview through the shared setPreview path. Called by PocketWorld
 * after defaultSeason; omitted leaves the normal weather cycle untouched and a later Studio/Desktop preview simply
 * overwrites the same preview slot.
 */
export function applyWeatherStart(weather: Weather, start: WeatherStart | undefined): void {
  if (start) weather.setPreview(start.mode, start.intensity);
}

/** Weather follows its own clock; Studio previews redirect the current blend without resetting deposits. */
export class Weather {
  rain = 0;
  snow = 0;
  /** Air temperature (°C): the season curve blended with the season weights, plus a day swing. Never starts or stops precipitation. */
  temperature = 0;
  /** 1 right after precipitation stops, easing to 0 over `weather.drying.seconds`; 0 while it falls or once the ground has had time to dry. */
  drying = 0;
  phase: WeatherPhase = 'clear';
  precipType: PrecipType = 'none';
  season: Season;
  readonly seasons = { spring: 0, summer: 0, autumn: 0, winter: 0 };
  private config: WeatherConfig;
  private clock = 0;
  private cycleLength = 0;
  private preview: { mode: WeatherMode; intensity: number } | null = null;
  private previewSeason: Season | null = null;

  get previewMode(): WeatherMode | undefined { return this.preview?.mode; }
  get previewIntensity(): number { return this.preview?.intensity ?? 1; }
  get previewSeasonName(): Season | null { return this.previewSeason; }

  constructor(config: WeatherConfig) {
    this.config = config;
    this.configure(config);
    this.season = config.cycle[0].season;
    this.seasons[this.season] = 1;
  }

  configure(config: WeatherConfig): void {
    this.config = config;
    this.cycleLength = config.cycle.reduce((s, entry) => s + entry.seconds, 0);
    this.clock %= this.cycleLength;
  }

  setPreview(mode: WeatherMode | null, intensity = 1): void {
    this.preview = mode === null ? null : { mode, intensity: clamp(intensity, 0, 1) };
  }

  setSeason(season: Season | null): void { this.previewSeason = season; }

  /** `hour` (0..24, the world clock) adds the day swing to the temperature; omit it for the daily mean. */
  step(dt: number, hour = 15): void {
    if (!this.preview && !this.previewSeason) this.clock = (this.clock + dt) % this.cycleLength;
    let at = this.clock;
    let phase = this.config.cycle[0];
    for (const item of this.config.cycle) {
      phase = item;
      if (at < item.seconds) break;
      at -= item.seconds;
    }
    // Changing season in the Studio doesn't implicitly start precipitation.
    const target = this.preview ?? phase;
    this.season = this.previewSeason ?? phase.season;
    const rate = 3 / this.config.transition;
    const settle = (current: number, next: number) => {
      const v = damp(current, next, rate, dt);
      return Math.abs(v - next) < 0.001 ? next : v;
    };
    this.rain = settle(this.rain, target.mode === 'rain' ? target.intensity : 0);
    this.snow = settle(this.snow, target.mode === 'snow' ? target.intensity : 0);
    // Interpolate each weight with the same factor so the sum stays one even on rapid redirects.
    this.seasons.spring = damp(this.seasons.spring, Number(this.season === 'spring'), rate, dt);
    this.seasons.summer = damp(this.seasons.summer, Number(this.season === 'summer'), rate, dt);
    this.seasons.autumn = damp(this.seasons.autumn, Number(this.season === 'autumn'), rate, dt);
    this.seasons.winter = damp(this.seasons.winter, Number(this.season === 'winter'), rate, dt);

    const wet = Math.max(this.rain, this.snow);
    if (wet > WET_EPS) this.drying = 1;
    else this.drying = Math.max(0, this.drying - dt / this.config.drying.seconds);
    this.precipType = this.snow > WET_EPS && this.snow >= this.rain ? 'snow' : this.rain > WET_EPS ? 'rain' : 'none';
    this.phase = this.precipType !== 'none' ? this.precipType : this.drying > 0 ? 'drying' : 'clear';
    const t = this.config.temperature;
    const s = this.seasons;
    const mean = t.curve.spring * s.spring + t.curve.summer * s.summer + t.curve.autumn * s.autumn + t.curve.winter * s.winter;
    this.temperature = mean + t.dayAmp * Math.cos(((hour - 15) / 24) * Math.PI * 2);
  }
}
