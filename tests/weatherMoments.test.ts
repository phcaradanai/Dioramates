import { hasGardenLighting } from './gardenFixtures.ts';
/**
 * Technique pass from the learning videos (2026-12-18, ADR 0064): storm flash + thunder and the rainbow after a
 * shower (V48), drifting cells on still water (V36). Glade only; every other habitat must stay unchanged.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { WeatherMoments, flicker, rainbowEnvelope, type RainbowConfig, type StormConfig } from '../src/core/weatherMoments.ts';
import { loadContent } from './helpers.ts';

const storm: StormConfig = { minRain: 0.6, every: [7, 16], thunderDelay: [0.7, 1.6] };
const bow: RainbowConfig = { afterRain: 0.4, fadeIn: 5, hold: 30, fadeOut: 10 };
const run = (m: WeatherMoments, seconds: number, rain: number, sunUp = true, dt = 1 / 30) => {
  let claps = 0;
  let peakFlash = 0;
  for (let t = 0; t < seconds; t += dt) { claps += m.step(dt, rain, sunUp, storm, bow); peakFlash = Math.max(peakFlash, m.flash); }
  return { claps, peakFlash };
};

describe('storm: lightning, then thunder a beat later', () => {
  it('strikes only in heavy rain, and every strike is followed by its thunder', () => {
    const light = new WeatherMoments(3);
    expect(run(light, 120, 0.45).claps).toBe(0);
    const heavy = new WeatherMoments(3);
    const r = run(heavy, 120, 0.9);
    expect(heavy.strikes).toBeGreaterThanOrEqual(6);
    expect(r.claps).toBe(heavy.strikes);
    expect(r.peakFlash).toBeGreaterThan(0.9);
  });
  it('the flash is a quick double flicker that is gone within a second', () => {
    expect(flicker(0)).toBe(1);
    expect(flicker(0.12)).toBeLessThan(0.25);
    expect(flicker(0.17)).toBeGreaterThan(flicker(0.14)); // the second pulse
    expect(flicker(1)).toBe(0);
  });
  it('thunder never sounds on the same frame as its flash', () => {
    const m = new WeatherMoments(5);
    m.strike(storm);
    expect(m.step(1 / 30, 0, true, storm, undefined)).toBe(0);
    expect(run(m, 2, 0).claps).toBe(1);
  });
});

describe('rainbow after a shower', () => {
  it('fades in after a real shower ends in daylight, holds, and fades away', () => {
    const m = new WeatherMoments(1);
    run(m, 20, 0.7);
    run(m, 6, 0);
    expect(m.rainbow).toBeGreaterThan(0.95);
    run(m, 50, 0);
    expect(m.rainbow).toBe(0);
  });
  it('no rainbow after a drizzle, at night, or when the rain comes back', () => {
    const drizzle = new WeatherMoments(1);
    run(drizzle, 20, 0.2); run(drizzle, 10, 0);
    expect(drizzle.rainbow).toBe(0);
    const night = new WeatherMoments(1);
    run(night, 20, 0.7, false); run(night, 10, 0, false);
    expect(night.rainbow).toBe(0);
    const back = new WeatherMoments(1);
    run(back, 20, 0.7); run(back, 8, 0);
    run(back, 12, 0.6);
    expect(back.rainbow).toBe(0);
  });
  it('envelope is smooth and bounded', () => {
    for (let a = 0; a < 50; a += 0.5) { const v = rainbowEnvelope(a, bow); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(rainbowEnvelope(bow.fadeIn + 1, bow)).toBe(1);
  });
});

describe('content and runtime contract', () => {
  const scenes = fs.readdirSync('content/scenes').filter((f) => f.endsWith('.json'));
  it('the glade and gardens have storms, rainbows, rain mist and drifting water cells', () => {
    for (const f of scenes) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      const optedIn = hasGardenLighting(f);
      expect(!!s.atmosphere?.weather, f).toBe(optedIn);
      expect(!!s.atmosphere?.water?.drift, f).toBe(optedIn);
      expect(!!s.atmosphere?.mist?.rain, f).toBe(optedIn);
    }
  });
  it('friends startle at thunder unless asleep; the water layer is off by default; the rainbow writes no depth', async () => {
    const c = loadContent();
    const r = c.behavior.reactions.startle_thunder;
    expect(r.trigger?.stimuli).toEqual(['thunder']);
    expect(r.steps.some((s) => s.do === 'anim' && s.clip === 'startle')).toBe(true);
    expect(fs.readFileSync('src/render/water.ts', 'utf8')).toContain('uDrift: { value: new THREE.Vector4(params.drift?.strength ?? 0');
    const { Rainbow } = await import('../src/render/rainbow.ts');
    const bowMesh = new Rainbow();
    expect((bowMesh.mesh.material as { depthWrite: boolean }).depthWrite).toBe(false);
    expect(bowMesh.mesh.visible).toBe(false);
    bowMesh.dispose();
  });
});
