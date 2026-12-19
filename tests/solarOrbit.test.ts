import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CelestialState, artisticSunDirection, elevationOf, localHour, paletteHourFor } from '../src/core/solar.ts';
import { LightRig, applySolarState, sampleTime, studioKeyElevation, studioYaw } from '../src/render/lighting.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { atmosphereStrength, marchLength, scatteringBounds } from '../src/render/sunScattering.ts';
import { directionFromShadowMatrix } from '../src/render/solarDebug.ts';
import { WorldClock } from '../src/world/world.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const { solar, clock } = content.environment;
const config = solar!;
const equinox = new Date(2026, 2, 20, 12);

describe('orbital sunlight', () => {
  it('moves east to west and drops below the horizon without a midnight direction seam', () => {
    const orbit = new CelestialState();
    const sample = (hour: number) => {
      orbit.update(config, equinox, hour, null, 1);
      return { dir: orbit.direction.clone(), el: orbit.elevation, daylight: orbit.daylight };
    };
    const morning = sample(8);
    const noon = sample((config.artisticArc.sunriseHour + config.artisticArc.sunsetHour) / 2);
    const evening = sample(17);
    expect(morning.dir.x).toBeGreaterThan(0);
    expect(evening.dir.x).toBeLessThan(0);
    expect(noon.el).toBeGreaterThan(morning.el);
    expect(noon.el).toBeGreaterThan(evening.el);
    expect(sample(21).daylight).toBe(0);
    expect(sample(0).el).toBeLessThan(0);
    expect(sample(23.999).dir.distanceTo(sample(0.001).dir)).toBeLessThan(0.001);
  });

  it('follows the artistic elevation profile: a three-dimensional arc, not a horizontal orbit', () => {
    const arc = config.artisticArc;
    for (const [hour, target] of arc.reference) {
      expect(Math.abs(elevationOf(artisticSunDirection(arc, hour)) - target), `elevation at ${hour}`).toBeLessThanOrEqual(arc.tolerance);
    }
    const noon = artisticSunDirection(arc, 12);
    expect(noon.y).toBeGreaterThanOrEqual(0.99);
    // sunrise in the east (+X), noon over the south (+Z, north is -Z), sunset in the west
    const rise = artisticSunDirection(arc, arc.sunriseHour + 0.01);
    const set = artisticSunDirection(arc, arc.sunsetHour - 0.01);
    expect(rise.x).toBeGreaterThan(0.99);
    expect(set.x).toBeLessThan(-0.99);
    expect(noon.z).toBeGreaterThan(0);
    // the vertical component climbs, then descends: a horizontal orbit would hold it constant
    const ys = [7.5, 9, 10.5, 12, 13.5, 15, 16.5].map((h) => artisticSunDirection(arc, h).y);
    expect(ys[3]).toBeGreaterThan(ys[2]);
    expect(ys[2]).toBeGreaterThan(ys[1]);
    expect(ys[1]).toBeGreaterThan(ys[0]);
    expect(ys[4]).toBeLessThan(ys[3]);
    expect(ys[6]).toBeLessThan(ys[5]);
    // ground shadows shorten as the sun climbs (length per metre of caster height = horizontal / vertical)
    const shadow = (h: number) => { const d = artisticSunDirection(arc, h); return Math.hypot(d.x, d.z) / d.y; };
    expect(shadow(12)).toBeLessThan(0.1);
    expect(shadow(10.5)).toBeLessThan(shadow(9));
    expect(shadow(9)).toBeLessThan(shadow(7.5));
    // continuous through sunrise, sunset and midnight
    for (const h of [arc.sunriseHour, arc.sunsetHour, 0]) {
      expect(artisticSunDirection(arc, h - 0.001).distanceTo(artisticSunDirection(arc, h + 0.001))).toBeLessThan(0.001);
    }
  });

  it('lights, shadows and the atmosphere share one three-dimensional direction', () => {
    const orbit = new CelestialState();
    orbit.update(config, equinox, 12, null, 1);
    const light = new THREE.DirectionalLight();
    const centre = new THREE.Vector3(0.4, 0, -0.3);
    light.position.copy(orbit.direction).multiplyScalar(16).add(centre);
    light.target.position.copy(centre);
    light.shadow.camera.up.set(0, 0, -1);
    light.updateMatrixWorld();
    light.target.updateMatrixWorld();
    light.shadow.updateMatrices(light);
    const recovered = directionFromShadowMatrix(light.shadow.matrix);
    expect(recovered.angleTo(orbit.direction) * 180 / Math.PI).toBeLessThan(0.05);
    expect(recovered.y).toBeGreaterThan(0.99);
  });

  it('re-bakes only the image-based key at a high sun, in coarse steps, never below its authored height', () => {
    const key = content.environment.studio.lights.find((l) => l.id === 'key')!;
    const arc = config.artisticArc;
    const noon = studioKeyElevation(artisticSunDirection(arc, 12), content);
    expect(Math.abs(noon - 85)).toBeLessThanOrEqual(config.studioKeyStep / 2);
    expect(studioKeyElevation(artisticSunDirection(arc, 7.5), content)).toBe(key.elevationDeg);
    expect(studioKeyElevation(artisticSunDirection(arc, 0), content)).toBe(key.elevationDeg);
    // quantised: a whole day produces only a handful of distinct bakes
    const bakes = new Set(Array.from({ length: 24 * 12 }, (_, i) => studioKeyElevation(artisticSunDirection(arc, i / 12), content)));
    expect(bakes.size).toBeLessThanOrEqual(Math.ceil((85 - key.elevationDeg) / config.studioKeyStep) + 2);
    expect(studioKeyElevation(artisticSunDirection(arc, 12), { ...content, environment: { ...content.environment, solar: { ...config, studioKeyFollow: 0 } } })).toBe(key.elevationDeg);
  });

  it('extends the atmosphere volume above the measured canopy and marches it down to the ground', () => {
    const cfg = content.environment.atmosphericSunlight!;
    const canopyTop = 3.4;
    const habitat = new THREE.Box3(new THREE.Vector3(-3, -0.5, -3), new THREE.Vector3(3, canopyTop, 3));
    const bounds = scatteringBounds(habitat, 0.5, 2.15, cfg);
    expect(bounds.max.y).toBeGreaterThanOrEqual(canopyTop + cfg.canopyClearance - 1e-9);
    expect(bounds.min.y).toBeLessThan(0);
    const pitch = 33 * Math.PI / 180;
    const view = new THREE.Vector3(0, -Math.sin(pitch), -Math.cos(pitch));
    expect(marchLength(bounds, 4.1, view) * Math.sin(pitch)).toBeGreaterThanOrEqual(bounds.max.y - bounds.min.y - 1e-9);
  });

  it('uses civil offset and date for opt-in latitude and longitude, including polar day and night', () => {
    const summer = new Date(2026, 5, 21, 12);
    const winter = new Date(2026, 11, 21, 12);
    const orbit = new CelestialState();
    const meridian = (date: Date) => -date.getTimezoneOffset() / 4;
    orbit.update(config, summer, 0, { latitude: 80, longitude: meridian(summer) }, 1);
    expect(orbit.elevation).toBeGreaterThan(10);
    orbit.update(config, winter, 12, { latitude: 80, longitude: meridian(winter) }, 1);
    expect(orbit.elevation).toBeLessThan(-10);
    orbit.update(config, equinox, 12, { latitude: 45, longitude: meridian(equinox) }, 1);
    expect(orbit.azimuth).toBeCloseTo(180, -1);
    expect(orbit.elevation).toBeCloseTo(45, 0);
  });

  it('re-samples the system date on startup, clock adjustment and midnight after resume', () => {
    const worldClock = new WorldClock();
    worldClock.configure({ ...clock, mode: 'local' });
    for (const date of [new Date(2026, 11, 18, 23, 59, 45), new Date(2026, 11, 19, 7, 39), new Date(2026, 11, 19, 0, 3)]) {
      worldClock.update(0, date.getTime());
      expect(worldClock.hour).toBe(localHour(date));
      expect(worldClock.date.getTime()).toBe(date.getTime());
    }
  });
});

describe('dual celestial orbit (ADR 0075)', () => {
  const lib = new MaterialLibrary(content, createWorldUniforms());
  const keys = content.environment.timeKeys;
  const arc = config.artisticArc;
  const scene = new THREE.Scene();
  const renderer = { toneMappingExposure: 1 } as unknown as THREE.WebGLRenderer;
  /** The same steps as PocketWorld.applyLighting with clear weather. */
  const lightAt = (hour: number, rig = new LightRig(), moonProfile = content.scene.atmosphere?.moon, cloud = 0) => {
    const orbit = new CelestialState();
    orbit.update(config, equinox, hour, null, 1 - cloud);
    const light = sampleTime(keys, arc.palette ? paletteHourFor(arc, arc.palette, hour) : hour, lib);
    applySolarState(light, orbit, config, keys[0], lib, moonProfile);
    rig.apply(light, content, lib, scene, renderer);
    return { orbit, light, rig };
  };
  const minutes = Array.from({ length: 1441 }, (_, i) => i / 60);

  it('puts the moon on the sun\'s orbit exactly opposite, every minute of the day', () => {
    const orbit = new CelestialState();
    for (const hour of minutes) {
      orbit.update(config, equinox, hour, null, 1);
      expect(orbit.moon.direction.dot(orbit.direction)).toBeCloseTo(-1, 9);
      expect(orbit.moon.elevation).toBeCloseTo(-orbit.elevation, 9);
      expect(orbit.active).toBe(orbit.elevation > 0 ? 'sun' : orbit.moon.elevation > 0 ? 'moon' : 'none');
    }
    orbit.update(config, equinox, 0, null, 1);
    expect(orbit.moon.elevation).toBeCloseTo(arc.peakElevation, 6); // overhead moon at midnight
    expect(orbit.moon.direction.z).toBeGreaterThan(0); // just south of the zenith, the same path the noon sun takes
    orbit.update(config, equinox, 21, null, 1);
    expect(orbit.moon.direction.x).toBeGreaterThan(0); // rising in the east as the sun set in the west
    expect(orbit.moon.elevation).toBeCloseTo(44.8, 0);
    orbit.update(config, equinox, 3, null, 1);
    expect(orbit.moon.direction.x).toBeLessThan(0); // descending toward the west
  });

  it('hands the one directional light over at the horizon with no step and no second shadow', () => {
    let previous = lightAt(0).rig.sun.intensity;
    let largest = 0;
    let handovers = 0;
    let owner = 'moon';
    const rig = new LightRig();
    for (const hour of minutes.slice(1)) {
      const { orbit } = lightAt(hour, rig);
      const intensity = rig.sun.intensity;
      largest = Math.max(largest, Math.abs(intensity - previous));
      if (orbit.active !== 'none' && orbit.active !== owner) {
        handovers++;
        owner = orbit.active;
        expect(previous).toBeLessThan(0.02);
        expect(intensity).toBeLessThan(0.02);
      }
      // the light is the active body's: never the sun's colour or direction while the moon owns it
      if (orbit.active === 'moon') expect(rig.keyDirection.dot(orbit.moon.direction)).toBeCloseTo(1, 9);
      if (orbit.active === 'sun') expect(rig.keyDirection.dot(orbit.direction)).toBeCloseTo(1, 9);
      previous = intensity;
    }
    expect(handovers).toBe(2);
    expect(largest).toBeLessThan(0.15); // per minute, against a ~3 daylight key
  });

  it('keeps night far dimmer than day, grades the moon by height and honours a habitat profile', () => {
    const noon = lightAt(12).rig.sun.intensity;
    const midnight = lightAt(0);
    expect(midnight.rig.sun.intensity).toBeGreaterThan(0);
    expect(midnight.rig.sun.intensity / noon).toBeLessThan(0.2);
    const low = lightAt(19.2).orbit.moon;
    const lowColor = low.color.clone();
    const highColor = midnight.orbit.moon.color.clone();
    const horizon = lib.color(config.moon.horizonColor);
    const zenith = lib.color(config.moon.color);
    const dist = (a: THREE.Color, b: THREE.Color) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
    expect(dist(lowColor, horizon)).toBeLessThan(dist(lowColor, zenith));
    expect(dist(highColor, zenith)).toBeLessThan(dist(highColor, horizon));
    const hollow = lightAt(0, new LightRig(), { intensity: 0.5, color: 'moonlight_indigo' });
    expect(hollow.rig.sun.intensity).toBeCloseTo(midnight.rig.sun.intensity * 0.5, 6);
    const overcast = lightAt(0, new LightRig(), undefined, 0.5);
    expect(overcast.rig.sun.intensity).toBeCloseTo(midnight.rig.sun.intensity * 0.5, 6);
    expect(overcast.orbit.moon.direction.dot(midnight.orbit.moon.direction)).toBeCloseTo(1, 9); // clouds never move it
  });

  it('turns the image-based studio to the active body\'s side by a continuous sweep through twilight', () => {
    const orbit = new CelestialState();
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    let previous = 0;
    let largest = 0;
    for (const [i, hour] of minutes.entries()) {
      orbit.update(config, equinox, hour, null, 1);
      const yaw = studioYaw(orbit, config);
      if (i) largest = Math.max(largest, Math.abs(wrap(yaw - previous)));
      previous = yaw;
      if (orbit.elevation > 0) expect(Math.abs(wrap(yaw - Math.atan2(orbit.direction.x, orbit.direction.z)))).toBeLessThan(1e-9);
      if (orbit.elevation < config.twilightElevation) {
        expect(Math.abs(wrap(yaw - Math.atan2(orbit.moon.direction.x, orbit.moon.direction.z)))).toBeLessThan(1e-9);
      }
    }
    expect(largest * 180 / Math.PI).toBeLessThan(8);
    // and the key softbox climbs after an overhead moon too
    orbit.update(config, equinox, 0, null, 1);
    expect(studioKeyElevation(orbit.moon.direction, content)).toBeGreaterThan(80);
  });

  it('gives night shafts the day\'s geometry at a far lower strength, and none with both bodies down', () => {
    const cfg = content.environment.atmosphericSunlight!;
    const profile = cfg.profiles['sakura-retreat'];
    const day = lightAt(9);
    const night = lightAt(21);
    const dayStrength = atmosphereStrength(day.light, 0, profile, cfg);
    const nightStrength = atmosphereStrength(night.light, 0, profile, cfg);
    expect(nightStrength).toBeGreaterThan(0);
    expect(nightStrength / dayStrength).toBeLessThan(0.1);
    expect(atmosphereStrength(night.light, 0, profile, cfg, 0)).toBe(0);
    expect(atmosphereStrength(night.light, 1, profile, cfg)).toBe(0); // heavy weather clears them
    const horizon = new CelestialState();
    horizon.update(config, equinox, arc.sunsetHour, null, 1);
    horizon.direction.set(-1, 0, 0);
    horizon.measure(config);
    expect(horizon.active).toBe('none');
    expect(atmosphereStrength({ ...day.light, solar: horizon }, 0, profile, cfg)).toBe(0);
  });

  it('lands the colour keys\' sunrise and sunset on the arc\'s horizon crossings, continuously', () => {
    const palette = arc.palette!;
    expect(paletteHourFor(arc, palette, arc.sunriseHour)).toBeCloseTo(palette.sunrise, 9);
    expect(paletteHourFor(arc, palette, arc.sunsetHour)).toBeCloseTo(palette.sunset, 9);
    let previous = paletteHourFor(arc, palette, 0);
    for (const hour of minutes.slice(1)) {
      const mapped = paletteHourFor(arc, palette, hour);
      const step = ((mapped - previous) % 24 + 24) % 24;
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(0.03);
      previous = mapped;
    }
  });
});
