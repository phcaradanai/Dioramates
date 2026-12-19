import { hasGardenLighting } from './gardenFixtures.ts';
/**
 * Art & Feeling First (2026-12-18) — Forest Glade light profile contract. The golden scene carries its own day-cycle
 * light (`scene.atmosphere.light`); the six original companion scenes retain the shared light. These checks hold
 * the art intent that a later edit must not silently undo: the day reads as an arc (warm low sun at golden hour,
 * neutral high sun at noon), the sun — not the flat environment light — shapes the evening, and night keeps colour.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SceneSchema } from '../src/core/schema.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const scenes = fs.readdirSync('content/scenes').filter((f) => f.endsWith('.json'));
const glade = SceneSchema.parse(JSON.parse(fs.readFileSync(path.join('content/scenes', 'forest-glade.json'), 'utf8')));
const light = glade.atmosphere!.light!;
const hex = (ref: string) => new THREE.Color(ref.startsWith('#') ? ref : content.palette.colors[ref]!.hex);
const warmth = (ref: string) => { const c = hex(ref); return c.r - c.b; };
const key = (label: string) => light.timeKeys!.find((k) => k.label === label)!;

describe('Forest Glade light profile (golden scene)', () => {
  it('the glade and garden scenes opt into local lighting', () => {
    for (const f of scenes) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      expect(!!s.atmosphere?.light, f).toBe(hasGardenLighting(f));
    }
  });
  it('keys are ordered, cover the whole day and reference real palette colours', () => {
    const hours = light.timeKeys!.map((k) => k.hour);
    expect(hours[0]).toBe(0);
    expect(hours.at(-1)).toBe(24);
    expect([...hours].sort((a, b) => a - b)).toEqual(hours);
    for (const k of light.timeKeys!) for (const ref of [k.sunColor, k.hemiSky, k.hemiGround, k.skyTop, k.skyBottom]) expect(ref.startsWith('#') || !!content.palette.colors[ref], ref).toBe(true);
  });
  it('the day is an arc: golden hour and sunset are warmer and lower than noon', () => {
    expect(warmth(key('Golden hour').sunColor)).toBeGreaterThan(warmth(key('Noon').sunColor) + 0.2);
    expect(warmth(key('Sunset').sunColor)).toBeGreaterThan(warmth(key('Golden hour').sunColor));
    expect(key('Golden hour').sunElevation).toBeLessThan(key('Noon').sunElevation / 2);
  });
  it('warm key, cool fill: the golden-hour sky fill is cooler than its sun (complementary temperature)', () => {
    expect(warmth(key('Golden hour').hemiSky)).toBeLessThan(warmth(key('Golden hour').sunColor) - 0.3);
  });
  it('the sun shapes the evening: environment light drops at golden hour so long shadows read', () => {
    expect(key('Golden hour').envIntensity).toBeLessThan(key('Noon').envIntensity * 0.7);
    for (const label of ['Noon', 'Golden hour']) expect(key(label).sunIntensity).toBeGreaterThanOrEqual(content.environment.timeKeys.find((k) => k.label === label)!.sunIntensity);
  });
  it('night keeps colour: a grade no stronger than the shared one, with hue preserved', () => {
    // ADR 0075 brought the shared night to the Glade's approach (0.30, hue kept), so the two may now be equal
    expect(light.nightGrade!.strength).toBeLessThanOrEqual(content.environment.nightGrade.strength);
    expect(light.gradeChroma).toBeGreaterThan(0.3);
  });
  it('cloud shadows are visible and cool here, neutral elsewhere', () => {
    expect(light.cloudShadow!.opacity).toBeGreaterThan(content.environment.vfx.clouds.shadowOpacity);
    expect(warmth(light.cloudShadow!.cool)).toBeLessThan(0);
  });
});

describe('Forest Glade trodden path (Art & Feeling First, slice 3)', () => {
  it('only the golden scene remembers where a creature walked; the others keep the shared grass recovery', () => {
    for (const f of scenes) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      expect(!!s.atmosphere?.trail, f).toBe(f === 'forest-glade.json');
    }
  });
  it('pressed grass stays for many seconds (it sprang back in under one) and the swath is lighter than the meadow', () => {
    const trail = glade.atmosphere!.trail!;
    expect(1 / trail.recovery).toBeGreaterThan(10);
    expect(1 / content.environment.surfaces.grassRecovery).toBeLessThan(1);
    const t = hex(trail.tint);
    expect((t.r + t.g + t.b) / 3 * 1.32).toBeGreaterThan(1); // the shader lifts the swath by 1.32×
    expect(trail.strength).toBeGreaterThan(0);
  });
});

describe('Forest Glade warm night light (Art & Feeling First, slice 4)', () => {
  it('the glade and gardens opt into firefly light pools', () => {
    for (const f of scenes) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      expect(!!s.atmosphere?.night?.pool, f).toBe(hasGardenLighting(f));
    }
    const pool = glade.atmosphere!.night!.pool!;
    expect(warmth(pool.color)).toBeGreaterThan(warmth(content.environment.vfx.fireflies.color));
  });
  it('fireflies keep their metric size under the orthographic World Camera (they were drawn ~2 px wide)', () => {
    const src = fs.readFileSync('src/render/ambient.ts', 'utf8');
    expect(src).toContain('projectionMatrix[2][3] == 0.0');
  });
  it('a pool lights only ground: none over the island edge, and it never writes the window alpha', async () => {
    const { Ambient } = await import('../src/render/ambient.ts');
    const amb = new Ambient();
    const bounds = new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
    amb.build({ butterflies: 0, fireflies: 6, birds: 0, butterflyColors: [], birdColors: [], fireflyColor: new THREE.Color(1, 1, 0.6), fireflySize: 0.24, bounds, pool: { radius: 0.5, strength: 1, color: new THREE.Color(1, 0.7, 0.3) } });
    const env = { bounds, night: 1, storm: 0, creature: null, bud: null, flowers: [], perches: [], heightAt: (x: number) => (x < 0 ? 0 : undefined) };
    for (let i = 0; i < 30; i++) amb.update(1 / 30, i / 30, env, 600);
    const internals = amb as unknown as { poolAlpha: Float32Array; ffPos: Float32Array; pools: THREE.InstancedMesh };
    for (let i = 0; i < internals.poolAlpha.length; i++) {
      if (internals.ffPos[i * 3] >= 0) expect(internals.poolAlpha[i]).toBe(0);
    }
    expect(Math.max(...internals.poolAlpha)).toBeGreaterThan(0);
    const m = internals.pools.material as THREE.ShaderMaterial;
    expect(m.blendSrcAlpha).toBe(THREE.ZeroFactor);
    expect(m.blendDstAlpha).toBe(THREE.OneFactor);
  });
});

describe('Forest Glade dawn mist (Art & Feeling First, slice 6, ADR 0063)', () => {
  it('the glade and gardens opt into dawn mist', () => {
    for (const f of scenes) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      expect(!!s.atmosphere?.mist, f).toBe(hasGardenLighting(f));
    }
  });
  it('gathers before sunrise, is thickest after it and has burnt off by mid-morning; none at noon or night', async () => {
    const { mistAmount } = await import('../src/core/atmosphere.ts');
    const hours = glade.atmosphere!.mist!.hours;
    const sunrise = glade.atmosphere!.light!.timeKeys!.find((k) => k.label === "Sunrise")!.hour;
    expect(hours[0]).toBeLessThan(sunrise);
    expect(hours[2]).toBeLessThan(10);
    expect(mistAmount(hours[1], hours)).toBe(1);
    for (const h of [0, 3, 13, 18, 22]) expect(mistAmount(h, hours)).toBe(0);
    expect(mistAmount(hours[0] + 0.5, hours)).toBeGreaterThan(0);
    expect(mistAmount(8.5, hours)).toBeLessThan(mistAmount(7, hours));
    expect(mistAmount(7, [9, 8, 10])).toBe(0); // malformed order: no mist, never a jump
  });
  it('is drawn in the world shader (no extra pass), keeps the tile sides clear, and is off in neutral-light portraits', () => {
    const mat = fs.readFileSync('src/render/materials.ts', 'utf8');
    expect(mat).toContain('outgoingLight = pbMist( outgoingLight, vPbWorld );');
    expect(mat).toMatch(/smoothstep\(uMistShape\.y - 0\.18, uMistShape\.y - 0\.02, wp\.y\)/);
    const world = fs.readFileSync('src/world/world.ts', 'utf8');
    expect(world).toContain('u.uMist.value.w = 0;');
    expect(world).toContain('u.uMist.value.w = savedMist;');
  });
});
