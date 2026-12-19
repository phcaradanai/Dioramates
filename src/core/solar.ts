import { Color, Vector3 } from 'three';
import { smoothstep } from './rng.ts';
import type { SolarConfigT } from './schema.ts';

const DEG = Math.PI / 180;
const DAY = 86_400_000;
const TAU = 2 * Math.PI;

export interface SolarLocation {
  latitude: number;
  longitude: number;
}

export function localHour(date: Date): number {
  return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600 + date.getMilliseconds() / 3_600_000;
}

/** World axes follow the existing compass: +X east, +Y up, -Z north. */
function horizontal(out: Vector3, latitude: number, declination: number, hourAngle: number): Vector3 {
  const c = Math.cos(declination);
  const s = Math.sin(declination);
  const meridian = c * Math.cos(hourAngle);
  return out.set(
    -c * Math.sin(hourAngle),
    Math.sin(latitude) * s + Math.cos(latitude) * meridian,
    Math.sin(latitude) * meridian - Math.cos(latitude) * s,
  ).normalize();
}

export type ArtisticArc = SolarConfigT['artisticArc'];

/**
 * The default artistic sun: a great circle tilted (90° - peak) from the zenith toward the south. Daylight hours map
 * linearly onto hour angles -90°..90° (east horizon, south meridian, west horizon); the night hours continue the same
 * circle below the horizon, so direction and elevation are continuous through sunrise, sunset and midnight.
 * Both azimuth and elevation change: the sun climbs from the eastern horizon to near the zenith and descends again.
 */
export function artisticSunDirection(arc: ArtisticArc, hour: number, out = new Vector3()): Vector3 {
  const h = ((hour % 24) + 24) % 24;
  const day = arc.sunsetHour - arc.sunriseHour;
  const sinceRise = (((h - arc.sunriseHour) % 24) + 24) % 24;
  const hourAngle = sinceRise <= day
    ? (sinceRise / day - 0.5) * Math.PI
    : Math.PI / 2 + ((sinceRise - day) / (24 - day)) * Math.PI;
  return horizontal(out, (90 - arc.peakElevation) * DEG, 0, hourAngle);
}

/** Elevation in degrees of a world-space direction toward the sun (+Y up). */
export function elevationOf(direction: Vector3): number {
  return Math.asin(Math.max(-1, Math.min(1, direction.y))) / DEG;
}

/** NOAA fractional-year approximation. UTC offset follows the sampled local date, including DST. */
function geographic(out: Vector3, location: SolarLocation, date: Date, hour: number, offset: number): Vector3 {
  const year = date.getFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const days = (Date.UTC(year + 1, 0, 1) - yearStart) / DAY;
  const day = (Date.UTC(year, date.getMonth(), date.getDate()) - yearStart) / DAY;
  const g = TAU * (day + (hour - 12) / 24) / days;
  const c1 = Math.cos(g), s1 = Math.sin(g), c2 = Math.cos(2 * g), s2 = Math.sin(2 * g);
  const equation = 229.18 * (0.000075 + 0.001868 * c1 - 0.032077 * s1 - 0.014615 * c2 - 0.040849 * s2);
  const decl = 0.006918 - 0.399912 * c1 + 0.070257 * s1 - 0.006758 * c2 + 0.000907 * s2
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const solarMinutes = hour * 60 + equation + 4 * location.longitude + offset;
  return horizontal(out, location.latitude * DEG, decl, (solarMinutes / 4 - 180) * DEG);
}

export interface MoonState {
  /** World → moon. Always the exact opposite of the sun: one shared orbit, 180° apart. */
  direction: Vector3;
  color: Color;
  azimuth: number;
  elevation: number;
  visibility: number;
  intensity: number;
}

export type CelestialSource = 'sun' | 'moon' | 'none';

/** Compass azimuth (0 = north/−Z, 90 = east/+X) of a world direction. */
export function azimuthOf(direction: Vector3): number {
  return (Math.atan2(direction.x, -direction.z) / DEG + 360) % 360;
}

/**
 * Maps the clock onto the hour the authored colour keys (environment and habitat `timeKeys`) expect, so their
 * sunrise, golden hour and dusk colours land on the arc's real sunrise and sunset. Daylight [sunrise, sunset] maps
 * linearly onto the palette's [sunrise, sunset]; night continues linearly. Continuous and monotonic over 24 h.
 */
export function paletteHourFor(arc: ArtisticArc, palette: { sunrise: number; sunset: number }, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const day = arc.sunsetHour - arc.sunriseHour;
  const pDay = palette.sunset - palette.sunrise;
  const since = (((h - arc.sunriseHour) % 24) + 24) % 24;
  const mapped = since <= day
    ? palette.sunrise + (since / day) * pDay
    : palette.sunset + ((since - day) / (24 - day)) * (24 - pDay);
  return ((mapped % 24) + 24) % 24;
}

/**
 * The single celestial state every renderer reads (Bible 07): one shared orbit, the sun on it and the moon exactly
 * opposite, their visibility, the active direct-light source and the weather attenuation. Colours and intensities
 * are completed by `applySolarState` (render/lighting.ts) from the authored palette.
 */
export class CelestialState {
  readonly color = new Color();
  intensity = 0;
  readonly direction = new Vector3();
  readonly moon: MoonState = { direction: new Vector3(), color: new Color(), azimuth: 0, elevation: 0, visibility: 0, intensity: 0 };
  azimuth = 0;
  elevation = 0;
  daylight = 0;
  twilight = 0;
  hour = 0;
  /** 0..1 position on the shared orbit (0 = sunrise); the moon is at phase + 0.5. */
  phase = 0;
  timestamp = 0;
  cloudAttenuation = 1;
  scattering = 0;
  /** Hemisphere (ambient) intensity after weather, written by the light rig. */
  ambient = 0;
  /**
   * Which body supplies the one shared directional light, its shadow and the scattering pass this frame. Decided
   * from geometry alone (whichever body is above the horizon), never from intensity, so a cloud-dimmed sun stays
   * the sun. Exactly one body can be above the horizon because they are opposite.
   */
  active: CelestialSource = 'none';

  update(config: SolarConfigT, date: Date, hour: number, location: SolarLocation | null, weatherAttenuation: number): void {
    this.hour = ((hour % 24) + 24) % 24;
    this.timestamp = date.getTime();
    this.cloudAttenuation = weatherAttenuation;
    if (location) {
      geographic(this.direction, location, date, this.hour, date.getTimezoneOffset());
    } else {
      artisticSunDirection(config.artisticArc, this.hour, this.direction);
    }
    const arc = config.artisticArc;
    this.phase = ((((this.hour - arc.sunriseHour) % 24) + 24) % 24) / 24;
    this.measure(config);
  }

  /** Derives every angle and visibility from `direction`; also used by the developer direction override. */
  measure(config: SolarConfigT): void {
    this.azimuth = azimuthOf(this.direction);
    this.elevation = elevationOf(this.direction);
    this.daylight = smoothstep(0, config.fullLightElevation, this.elevation);
    this.twilight = smoothstep(config.twilightElevation, config.fullLightElevation, this.elevation);
    this.scattering = 0;
    // The moon shares the orbit, exactly opposite. Its light fades in only as the sun's twilight ends, so the two
    // never cast competing shadows: at sunset and sunrise both are at the horizon with zero direct light.
    const moon = this.moon;
    moon.direction.copy(this.direction).negate();
    moon.azimuth = azimuthOf(moon.direction);
    moon.elevation = -this.elevation;
    moon.visibility = (1 - this.twilight) * smoothstep(0, config.moon.fullElevation, moon.direction.y);
    moon.intensity = config.moon.intensity * moon.visibility;
    this.active = this.direction.y > 0 ? 'sun' : moon.direction.y > 0 ? 'moon' : 'none';
  }

  /** World → the active body (the sun when neither is up, which only happens exactly on the horizon). */
  get activeDirection(): Vector3 {
    return this.active === 'moon' ? this.moon.direction : this.direction;
  }
}
