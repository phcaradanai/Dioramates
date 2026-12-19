/**
 * H05 Frostveil Village shared-runtime contract: opening weather preview, frozen lake material + shader, and the
 * visual-only hearth ambient field. Node-pure: materials/pools are constructed and inspected without a GL context.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { HearthSchema, ObjectDef, SceneAtmosphere } from '../src/core/schema.ts';
import { CHANNEL, SurfaceState } from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { Weather, applyWeatherStart } from '../src/core/weather.ts';
import type { PondRect } from '../src/core/waterLayers.ts';
import { FloatingSchema, WaterLayersSchema } from '../src/core/waterSchema.ts';
import {
  HEARTH_ANCHOR_OFFSET, HEARTH_FALLBACK, HEARTH_LIGHT, HearthField, hearthAnchor, hearthBudget,
  hearthLightReach, hearthLightStrength,
} from '../src/render/hearth.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { precipitationCount } from '../src/render/precipitation.ts';
import { waterParams } from '../src/render/terrain.ts';
import { ICE_DEFAULTS, WATER_PROGRAM_KEY, WaterSurface, type WaterParams } from '../src/render/water.ts';
import { fresh } from './helpers.ts';

const RECT: PondRect = { cx: 4, cz: 2, hx: 0.57, hz: 0.57, radius: 0.26, y: -0.075 };
const layers = WaterLayersSchema.parse({});
const floating = FloatingSchema.parse({});
const baseParams = (over: Partial<WaterParams> = {}): WaterParams => ({
  shallow: new THREE.Color('#9fd8e6'), deep: new THREE.Color('#4f8fa8'), foam: new THREE.Color('#ffffff'),
  opacity: 0.94, waveSpeed: 1, waveScale: 1, rippleStrength: 1, layers, floating,
  leafColors: [new THREE.Color('#c96f2b'), new THREE.Color('#6a9a3a')], petalColors: [new THREE.Color('#f2b6c6')],
  ...over,
});
const uniformsOf = (s: WaterSurface) => (s as unknown as { uniforms: Record<string, { value: unknown }> }).uniforms;
const hexOf = (c: unknown) => (c as THREE.Color).getHex();

describe('H05 opening weather preview', () => {
  it('keeps weatherStart optional and bounded in the shared scene atmosphere schema', () => {
    expect(SceneAtmosphere.parse({})).toEqual({});
    expect(SceneAtmosphere.parse({ weatherStart: { mode: 'snow', intensity: 0.5 } }).weatherStart).toEqual({ mode: 'snow', intensity: 0.5 });
    expect(SceneAtmosphere.parse({ weatherStart: { mode: 'clear', intensity: 0 } }).weatherStart).toEqual({ mode: 'clear', intensity: 0 });
    expect(SceneAtmosphere.parse({ weatherStart: { mode: 'rain', intensity: 1 } }).weatherStart).toEqual({ mode: 'rain', intensity: 1 });
    expect(() => SceneAtmosphere.parse({ weatherStart: { mode: 'hail', intensity: 0.5 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ weatherStart: { mode: 'snow', intensity: 1.01 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ weatherStart: { mode: 'snow', intensity: -0.01 } })).toThrow();
  });

  it('opens light snow quickly after defaultSeason, leaves omitted scenes on the shared cycle, and lets explicit previews override', () => {
    const env = fresh().environment;
    const opening = SceneAtmosphere.parse({ defaultSeason: 'winter', weatherStart: { mode: 'snow', intensity: 0.5 } });
    // Omitted weatherStart: applyWeatherStart is a no-op and the opened cycle matches a plain Weather instance.
    const cycle = new Weather(env.weather), plain = new Weather(env.weather);
    expect(cycle.previewMode).toBeUndefined();
    applyWeatherStart(plain, undefined);
    expect(plain.previewMode).toBeUndefined();
    for (let i = 0; i < 12; i++) { cycle.step(0.5, 15); plain.step(0.5, 15); }
    expect(plain.snow).toBe(cycle.snow);
    expect(plain.rain).toBe(cycle.rain);
    expect(plain.season).toBe(cycle.season);

    // PocketWorld's constructor order: setSeason(defaultSeason) then weather.setPreview(weatherStart.mode, intensity).
    const w = new Weather(env.weather);
    if (opening.defaultSeason) w.setSeason(opening.defaultSeason);
    applyWeatherStart(w, opening.weatherStart);
    expect(w.previewMode).toBe('snow');
    expect(w.previewIntensity).toBe(0.5);
    expect(w.previewSeasonName).toBe('winter');
    w.step(0.4, 15);
    expect(w.snow).toBeGreaterThan(0.15);
    expect(w.precipType).toBe('snow');
    expect(precipitationCount(env.weather.density, w.snow, 0.8)).toBeGreaterThan(20);
    for (let i = 0; i < 26; i++) w.step(0.1, 15);
    expect(w.snow).toBeGreaterThan(0.46);
    expect(w.snow).toBeLessThanOrEqual(0.5);

    // An explicit Studio/Desktop preview overwrites the opening preview through the same slot.
    w.setPreview('clear', 1);
    expect(w.previewMode).toBe('clear');
    for (let i = 0; i < 25; i++) w.step(0.1, 15);
    expect(w.snow).toBeLessThan(0.05);
    w.setPreview('rain', 0.8);
    expect(w.previewMode).toBe('rain');
    expect(w.previewIntensity).toBe(0.8);
    w.setPreview(null);
    expect(w.previewMode).toBeUndefined();
  });

  it('builds an accumulating snow mantle on exposed winter ground within a few seconds of the opening snowfall', () => {
    const c = fresh();
    const w = new Weather(c.environment.weather);
    w.setSeason('winter');
    applyWeatherStart(w, { mode: 'snow', intensity: 0.5 });
    const tiles = resolveTiles(c).tiles.slice(0, 1);
    const surface = new SurfaceState(c, tiles);
    expect(c.environment.surfaces.snowfall).toBeGreaterThan(0);
    expect(surface.summary().snow).toBe(0);
    let exposedSnow = 0;
    for (let i = 0; i < 60; i++) {
      w.step(0.1, 3);
      surface.advance(0.1, w.rain, w.snow, 0, 0, w.temperature);
      if (i === 59) {
        const cell = surface.cells.find((entry) => surface.profile(entry).kind !== 'water')!;
        exposedSnow = surface.data[cell.index + CHANNEL.snow];
      }
    }
    expect(w.snow).toBeGreaterThan(0.46);
    expect(w.temperature).toBeLessThan(0);
    expect(exposedSnow).toBeGreaterThan(0.05);
    expect(surface.summary().snow).toBeGreaterThan(0.03);
  });
});

describe('H05 frozen lake surface', () => {
  it('keeps water.frozen optional so older scenes leave the liquid path unchanged', () => {
    expect(SceneAtmosphere.parse({}).water).toBeUndefined();
    expect(SceneAtmosphere.parse({ water: {} }).water?.frozen).toBeUndefined();
    expect(SceneAtmosphere.parse({ water: { frozen: true } }).water?.frozen).toBe(true);
    expect(SceneAtmosphere.parse({ water: { frozen: false } }).water?.frozen).toBe(false);
    expect(() => SceneAtmosphere.parse({ water: { frozen: 'ice' } })).toThrow();
  });

  it('resolves the frost_lake_* palette keys through waterParams only when frozen', () => {
    const c = fresh();
    const lib = new MaterialLibrary(c, createWorldUniforms());
    delete c.scene.atmosphere;
    const plain = waterParams(c, lib);
    expect(plain.frozen).toBe(false);
    expect(plain.icePale).toBeUndefined();
    expect(plain.iceDeep).toBeUndefined();
    expect(plain.iceGlint).toBeUndefined();
    expect(plain.iceCrack).toBeUndefined();
    // Override the working palette copy so the test proves waterParams resolves each palette key (the authored
    // fallback hexes happen to equal the current palette values).
    const paletteOverrides: Record<string, string> = {
      frost_lake_pale: '#d4ebf7', frost_lake_deep: '#5ca8d6', frost_lake_glint: '#f2fcff', frost_lake_crack: '#dff5ff',
    };
    for (const [key, hex] of Object.entries(paletteOverrides)) c.palette.colors[key]!.hex = hex;
    c.scene.atmosphere = { water: { frozen: true } };
    const frozen = waterParams(c, lib);
    expect(frozen.frozen).toBe(true);
    const pairs: [keyof WaterParams, string, keyof typeof ICE_DEFAULTS][] = [
      ['icePale', 'frost_lake_pale', 'pale'], ['iceDeep', 'frost_lake_deep', 'deep'],
      ['iceGlint', 'frost_lake_glint', 'glint'], ['iceCrack', 'frost_lake_crack', 'crack'],
    ];
    for (const [field, paletteKey, fallbackKey] of pairs) {
      const expected = paletteOverrides[paletteKey]!;
      expect(hexOf(frozen[field]), String(field)).toBe(new THREE.Color(expected).getHex());
      expect(hexOf(frozen[field])).not.toBe(new THREE.Color(ICE_DEFAULTS[fallbackKey]).getHex());
    }
    expect(frozen.icePale!.getHex()).not.toBe(frozen.iceDeep!.getHex());
    // The resolved colours reach the constructed ice material's uniforms.
    const ice = new WaterSurface(new THREE.PlaneGeometry(1, 1), RECT, frozen, createWorldUniforms());
    const u = uniformsOf(ice);
    for (const [field] of pairs) expect(hexOf(frozen[field])).toBe((u[`u${String(field)[0].toUpperCase()}${String(field).slice(1)}`].value as THREE.Color).getHex());
    ice.dispose();
  });

  it('creates an opaque matte-glossy pb-ice-v1-solar material for frozen:true while the default stays pb-water-v6 liquid', () => {
    const world = createWorldUniforms();
    const liquidGeo = new THREE.PlaneGeometry(1, 1);
    const liquid = new WaterSurface(liquidGeo, RECT, baseParams(), world);
    expect(liquid.frozen).toBe(false);
    expect(liquid.material.customProgramCacheKey()).toBe(WATER_PROGRAM_KEY);
    expect(liquid.material.customProgramCacheKey()).toBe('pb-water-v6');
    expect(liquid.material.transparent).toBe(true);
    expect(liquid.material.depthWrite).toBe(false);
    expect(liquid.material.roughness).toBeCloseTo(0.18, 6);
    expect(liquid.mesh.name).toBe('water');
    expect(liquid.mesh.children).toHaveLength(1);
    liquid.dispose();

    const iceGeo = new THREE.PlaneGeometry(1, 1);
    const ice = new WaterSurface(iceGeo, RECT, baseParams({ frozen: true }), world);
    expect(ice.frozen).toBe(true);
    expect(ice.material.customProgramCacheKey()).toBe(ICE_DEFAULTS.programKey);
    expect(ice.material.customProgramCacheKey()).toBe('pb-ice-v1-solar');
    expect(ice.material.name).toBe('ice');
    expect(ice.mesh.name).toBe('ice');
    expect(ice.material.transparent).toBe(false);
    expect(ice.material.opacity).toBe(1);
    expect(ice.material.depthWrite).toBe(true);
    expect(ice.material.metalness).toBe(0);
    expect(ice.material.roughness).toBeGreaterThan(0.25);
    expect(ice.material.envMapIntensity).toBeGreaterThan(0);
    expect(ice.material.map).toBeNull();
    expect(ice.mesh.children).toHaveLength(0);
    // Fallback colours are used when a caller builds WaterParams directly without palette-resolved colours.
    const u = uniformsOf(ice);
    expect(hexOf(u.uIcePale.value)).toBe(new THREE.Color(ICE_DEFAULTS.pale).getHex());
    expect(hexOf(u.uIceDeep.value)).toBe(new THREE.Color(ICE_DEFAULTS.deep).getHex());
    expect(hexOf(u.uIceGlint.value)).toBe(new THREE.Color(ICE_DEFAULTS.glint).getHex());
    expect(hexOf(u.uIceCrack.value)).toBe(new THREE.Color(ICE_DEFAULTS.crack).getHex());
    expect((u.uIceRect.value as THREE.Vector4).toArray()).toEqual([RECT.cx, RECT.cz, RECT.hx, RECT.hz]);
    expect(u.uTime).toBe(world.uTime);
    // Frozen branch skips the liquid uniform set entirely.
    expect(u.uShallow).toBeUndefined();
    expect(u.uCausticStrength).toBeUndefined();
    const gd = vi.spyOn(iceGeo, 'dispose');
    const md = vi.spyOn(ice.material, 'dispose');
    ice.dispose();
    expect(gd).toHaveBeenCalledTimes(1);
    expect(md).toHaveBeenCalledTimes(1);
  });

  it('accepts no ripples, rain hits, bank contacts, leaf landings or debris updates when frozen', () => {
    const ice = new WaterSurface(new THREE.PlaneGeometry(1, 1), RECT, baseParams({ frozen: true }), createWorldUniforms());
    expect(ice.ripple(RECT.cx, RECT.cz, 1, 0)).toBe(false);
    expect(ice.rainHit(RECT.cx, RECT.cz, 0)).toBe(false);
    expect(ice.contact(RECT.cx, RECT.cz + RECT.hz + 0.05, 1, 0, 'step')).toBe(false);
    expect(ice.land('leaf', RECT.cx, RECT.cz, 0)).toBe(false);
    expect(ice.land('petal', RECT.cx, RECT.cz, 0)).toBe(false);
    ice.update(1 / 30, 3, { rain: 1, windX: 1, windZ: 0.5, gust: 0.8, litter: 1, quality: 0.4 });
    expect(ice.debris.count).toBe(0);
    expect(ice.ripples.live(0)).toBe(0);
    expect(ice.contains(RECT.cx, RECT.cz)).toBe(true);
    expect(ice.contains(RECT.cx + 2, RECT.cz)).toBe(false);
    ice.setQuality(0.2);
    ice.setParams(baseParams({ frozen: true, opacity: 0.6, roughness: 0.05 }));
    expect(ice.material.opacity).toBe(1);
    expect(ice.material.transparent).toBe(false);
    expect(ice.material.roughness).toBeGreaterThan(0.25);
    ice.dispose();
    // The same pond surface still produces rings when frozen is omitted.
    const liquid = new WaterSurface(new THREE.PlaneGeometry(1, 1), RECT, baseParams(), createWorldUniforms());
    expect(liquid.ripple(RECT.cx, RECT.cz, 0.8, 0)).toBe(true);
    expect(liquid.rainHit(RECT.cx, RECT.cz, 0)).toBe(true);
    liquid.dispose();
  });

  it('injects the procedural frost terms into MeshStandardMaterial with no caustic/ripple/water code and no textures', () => {
    const colors = { icePale: new THREE.Color('#c2e8f8'), iceDeep: new THREE.Color('#6ab8e4'), iceGlint: new THREE.Color('#e7fbff'), iceCrack: new THREE.Color('#daf6ff') };
    const ice = new WaterSurface(new THREE.PlaneGeometry(1, 1), RECT, baseParams({ frozen: true, ...colors }), createWorldUniforms());
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: 'void main() {\n#include <common>\n#include <worldpos_vertex>\n}',
      fragmentShader: 'void main() {\n#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>\n}',
    };
    ice.material.onBeforeCompile(shader as never, {} as never);
    const u = uniformsOf(ice);
    expect(shader.uniforms.uTime).toBe(u.uTime);
    expect(shader.uniforms.uIcePale).toBe(u.uIcePale);
    expect(shader.uniforms.uIceDeep).toBe(u.uIceDeep);
    expect(shader.uniforms.uIceGlint).toBe(u.uIceGlint);
    expect(shader.uniforms.uIceCrack).toBe(u.uIceCrack);
    expect(shader.uniforms.uIceRect).toBe(u.uIceRect);
    expect(shader.vertexShader).toContain('varying vec3 vIceWorld;');
    expect(shader.vertexShader).toContain('vIceWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    for (const token of [
      'uniform vec3 uIcePale;', 'uniform vec3 uIceDeep;', 'uniform vec3 uIceGlint;', 'uniform vec3 uIceCrack;',
      'uniform vec4 uIceRect;', 'float iceHash(vec2 p)', 'float iceNoise(vec2 p)', 'float iceSeg(vec2 p, vec2 a, vec2 b)',
      'vec3 iceCol = mix(uIceDeep, uIcePale,', 'iceCloud', 'iceStreak', 'iceCrackD', 'iceCrackHalo',
      'diffuseColor.rgb = iceCol;', 'float iceShimmer = pow(', 'roughnessFactor = clamp(roughnessFactor + (iceMilk - 0.5) * 0.07',
      'outgoingLight += uIceGlint * iceShimmer * 0.12;',
    ]) expect(shader.fragmentShader, token).toContain(token);
    expect(shader.fragmentShader).toContain('uTime * 0.24');
    expect(shader.fragmentShader).not.toContain('uCausticStrength');
    expect(shader.fragmentShader).not.toContain('wCaustic(');
    expect(shader.fragmentShader).not.toContain('wRing(');
    expect(shader.fragmentShader).not.toContain('wWaves(');
    expect(shader.fragmentShader).not.toContain('texture2D(');
    // No extra render target, pass or texture on the material/mesh.
    expect(ice.material.map).toBeNull();
    expect(ice.material.roughnessMap).toBeNull();
    expect(ice.material.emissiveMap).toBeNull();
    expect(ice.mesh.renderOrder).toBe(0);
    ice.dispose();
  });
});

describe('H05 hearth ambient field', () => {
  it('defaults and bounds the optional HearthSchema and keeps it omitted on plain objects', () => {
    expect(HearthSchema.parse({})).toEqual({ intensity: 1, radius: 1.2, height: 0.16, flames: 3, embers: 8, smoke: 4 });
    expect(HearthSchema.parse({ intensity: 0, radius: 0.2, height: 0, flames: 0, embers: 0, smoke: 0 })).toEqual({ intensity: 0, radius: 0.2, height: 0, flames: 0, embers: 0, smoke: 0 });
    expect(HearthSchema.parse({ intensity: 2, radius: 3, height: 0.6, flames: 5, embers: 24, smoke: 8 })).toEqual({ intensity: 2, radius: 3, height: 0.6, flames: 5, embers: 24, smoke: 8 });
    const bad: Record<string, number>[] = [
      { intensity: -0.01 }, { intensity: 2.01 }, { radius: 0.19 }, { radius: 3.01 }, { height: -0.01 }, { height: 0.61 },
      { flames: -1 }, { flames: 6 }, { flames: 1.5 }, { embers: -1 }, { embers: 25 }, { embers: 2.5 }, { smoke: -1 }, { smoke: 9 }, { smoke: 1.5 },
    ];
    for (const value of bad) expect(() => HearthSchema.parse(value), JSON.stringify(value)).toThrow();
    const defs = fresh().objects.objects;
    const plain = Object.values(defs).find((o) => o.hearth === undefined)!;
    expect(plain).toBeDefined();
    expect(ObjectDef.parse(plain).hearth).toBeUndefined();
    const withHearth = ObjectDef.parse({ ...plain, hearth: {} });
    expect(withHearth.hearth).toEqual({ intensity: 1, radius: 1.2, height: 0.16, flames: 3, embers: 8, smoke: 4 });
    expect(() => ObjectDef.parse({ ...plain, hearth: { intensity: 9 } })).toThrow();
    const authored = defs['frost_hearth_base'];
    expect(authored?.hearth).toBeDefined();
    expect(HearthSchema.parse(authored.hearth)).toEqual(authored.hearth);
  });

  it('exports pure anchor, light and adaptive-budget helpers that keep flames and light identity', () => {
    const anchor = hearthAnchor([2, 0.3, -1], 1.5, 0.1);
    expect(anchor[0]).toBe(2);
    expect(anchor[1]).toBeCloseTo(0.3 + (0.1 + HEARTH_ANCHOR_OFFSET) * 1.5, 9);
    expect(anchor[2]).toBe(-1);
    expect(hearthAnchor([0, 0, 0], 0, 0.2)[1]).toBeCloseTo(0.32, 9);
    const def = HearthSchema.parse({});
    expect(hearthBudget(def, 1, 1)).toEqual({ flames: 3, embers: 8, smoke: 4 });
    expect(hearthBudget(def, 0.3, 0.3)).toEqual({ flames: 3, embers: 1, smoke: 1 });
    expect(hearthBudget({ flames: 5, embers: 24, smoke: 8 }, 0.5, 0.5)).toEqual({ flames: 5, embers: 6, smoke: 2 });
    expect(hearthBudget({ flames: 5, embers: 24, smoke: 8 }, 0, 0)).toEqual({ flames: 5, embers: 0, smoke: 0 });
    expect(hearthBudget({ flames: 2, embers: 0, smoke: 0 }, 0.5, 0.5)).toEqual({ flames: 2, embers: 0, smoke: 0 });
    expect(hearthBudget(def, 4, 4)).toEqual(hearthBudget(def, 1, 1));
    expect(hearthLightStrength(1, 0)).toBeCloseTo(HEARTH_LIGHT.day, 9);
    expect(hearthLightStrength(1, 1)).toBeCloseTo(HEARTH_LIGHT.day + HEARTH_LIGHT.night, 9);
    expect(hearthLightStrength(1, 1)).toBeGreaterThan(hearthLightStrength(1, 0));
    expect(hearthLightStrength(1, 1)).toBeGreaterThan(hearthLightStrength(1, 0.5));
    expect(hearthLightStrength(1.05, 0.5)).toBeCloseTo(1.05 * (HEARTH_LIGHT.day + HEARTH_LIGHT.night * 0.5), 9);
    expect(hearthLightStrength(0, 1)).toBe(0);
    expect(hearthLightStrength(2, 1)).toBeCloseTo(2 * (HEARTH_LIGHT.day + HEARTH_LIGHT.night), 9);
    expect(hearthLightReach(1.45)).toBeCloseTo(1.45, 9);
    expect(hearthLightReach(1.45, 2)).toBeCloseTo(2.9, 9);
  });

  it('builds one shared group with modest instanced pools, animates flames and scales embers/smoke while disposing everything', () => {
    const def = HearthSchema.parse({ intensity: 1.2, radius: 1.45, height: 0.11, flames: 3, embers: 10, smoke: 4 });
    const colors = { orange: new THREE.Color(HEARTH_FALLBACK.orange), gold: new THREE.Color(HEARTH_FALLBACK.gold), red: new THREE.Color(HEARTH_FALLBACK.red), smoke: new THREE.Color(HEARTH_FALLBACK.smoke) };
    const field = new HearthField();
    expect(field.group.name).toBe('hearth');
    expect(field.hearthCount).toBe(0);
    expect(field.group.children).toHaveLength(0);
    expect(field.activeCounts).toEqual({ hearths: 0, lights: 0, flames: 0, embers: 0, smoke: 0 });
    field.configure([{ key: 'frostveil.hearth', pos: [1.5, 0.2, -0.5], scale: 1.5, yaw: 0.4, def }], colors);
    expect(field.hearthCount).toBe(1);
    expect(field.group.children).toHaveLength(1);
    expect(field.activeCounts).toEqual({ hearths: 1, lights: 1, flames: 3, embers: 10, smoke: 4 });
    const root = field.group.children[0] as THREE.Group;
    expect(root.name).toBe('hearth:frostveil.hearth');
    expect(root.position.x).toBeCloseTo(1.5, 9);
    expect(root.position.y).toBeCloseTo(0.2 + (0.11 + HEARTH_ANCHOR_OFFSET) * 1.5, 9);
    expect(root.position.z).toBeCloseTo(-0.5, 9);
    const flames = root.getObjectByName('hearth:flames') as THREE.InstancedMesh;
    const embers = root.getObjectByName('hearth:embers') as THREE.InstancedMesh;
    const smoke = root.getObjectByName('hearth:smoke') as THREE.InstancedMesh;
    expect(flames).toBeInstanceOf(THREE.InstancedMesh);
    expect(embers).toBeInstanceOf(THREE.InstancedMesh);
    expect(smoke).toBeInstanceOf(THREE.InstancedMesh);
    expect([flames.count, embers.count, smoke.count]).toEqual([3, 10, 4]);
    expect([flames.visible, embers.visible, smoke.visible]).toEqual([true, true, true]);
    expect(flames.instanceColor).not.toBeNull();
    const c0 = new THREE.Color();
    flames.getColorAt(0, c0);
    expect(c0.getHex()).toBe(colors.gold.getHex());
    embers.getColorAt(0, c0);
    expect(c0.getHex()).toBe(colors.gold.getHex());
    smoke.getColorAt(0, c0);
    // Smoke gets a deterministic per-puff brightness jitter around the frost_smoke palette colour.
    expect(c0.r).toBeGreaterThan(colors.smoke.r * 0.8);
    expect(c0.r).toBeLessThan(colors.smoke.r * 1.1);
    expect(c0.g).toBeGreaterThan(colors.smoke.g * 0.8);
    expect(c0.b).toBeGreaterThan(colors.smoke.b * 0.8);
    const lights: THREE.PointLight[] = [];
    const meshes: THREE.Mesh[] = [];
    let triangles = 0;
    root.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight) lights.push(o as THREE.PointLight);
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      meshes.push(mesh);
      const g = mesh.geometry;
      const tris = (g.index ? g.index.count : g.attributes.position.count) / 3;
      triangles += tris * ((mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1);
    });
    expect(meshes).toHaveLength(3); // 3 instanced draw calls: flames, embers, smoke
    expect(lights).toHaveLength(1);
    const light = lights[0];
    expect(light.castShadow).toBe(false);
    expect(light.distance).toBeCloseTo(1.45 * 1.5, 9);
    expect(light.intensity).toBeCloseTo(hearthLightStrength(1.2, 0), 9);
    expect(light.intensity).toBeGreaterThan(0);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(10000);
    expect(flames.material as THREE.Material).toBeInstanceOf(THREE.MeshBasicMaterial);
    expect((smoke.material as THREE.MeshBasicMaterial).transparent).toBe(true);
    expect((smoke.material as THREE.MeshBasicMaterial).opacity).toBeLessThan(0.3);
    expect((flames.material as THREE.MeshBasicMaterial).blending).toBe(THREE.NormalBlending);
    // Flames sway/bob/breathe over time; embers and smoke cycle; the light follows the night factor.
    const before = Array.from(flames.instanceMatrix.array);
    field.update(1 / 60, 1.25, { windX: 0.4, windZ: -0.25, night: 1, effectScale: 1, particleScale: 1 });
    const after = Array.from(flames.instanceMatrix.array);
    expect(after).not.toEqual(before);
    expect(after.every(Number.isFinite)).toBe(true);
    for (const mesh of [flames, embers, smoke]) expect(Array.from(mesh.instanceMatrix.array).every(Number.isFinite)).toBe(true);
    expect(light.intensity).toBeCloseTo(hearthLightStrength(1.2, 1), 9);
    expect(light.intensity).toBeGreaterThan(hearthLightStrength(1.2, 0));

    // Adaptive thinning: embers/smoke shrink, flames and the single light keep their authored identity.
    field.update(1 / 60, 2, { windX: 0, windZ: 0, night: 0.5, effectScale: 0.5, particleScale: 0.5 });
    expect(field.activeCounts).toEqual({ hearths: 1, lights: 1, flames: 3, embers: 3, smoke: 1 });
    expect([flames.count, embers.count, smoke.count]).toEqual([3, 3, 1]);
    expect(light.intensity).toBeCloseTo(hearthLightStrength(1.2, 0.5), 9);
    field.update(1 / 60, 3, { windX: 0, windZ: 0, night: 1, effectScale: 0, particleScale: 0 });
    expect(field.activeCounts).toEqual({ hearths: 1, lights: 1, flames: 3, embers: 0, smoke: 0 });
    expect([flames.visible, embers.visible, smoke.visible]).toEqual([true, false, false]);
    expect(light.intensity).toBeCloseTo(hearthLightStrength(1.2, 1), 9);
    field.update(1 / 60, 4, { windX: 0.2, windZ: 0.1, night: 0.2, effectScale: 1, particleScale: 1 });
    expect(field.activeCounts).toEqual({ hearths: 1, lights: 1, flames: 3, embers: 10, smoke: 4 });

    const gd = vi.spyOn(flames.geometry, 'dispose');
    const fm = vi.spyOn(flames.material as THREE.Material, 'dispose');
    const em = vi.spyOn(embers.material as THREE.Material, 'dispose');
    const sm = vi.spyOn(smoke.material as THREE.Material, 'dispose');
    field.dispose();
    expect(gd).toHaveBeenCalledTimes(1);
    expect(fm).toHaveBeenCalledTimes(1);
    expect(em).toHaveBeenCalledTimes(1);
    expect(sm).toHaveBeenCalledTimes(1);
    expect(field.hearthCount).toBe(0);
    expect(field.group.children).toHaveLength(0);
    expect(field.activeCounts).toEqual({ hearths: 0, lights: 0, flames: 0, embers: 0, smoke: 0 });

    // Two hearths -> two lights, summed pools; zero authored embers/smoke simply allocate no mesh.
    field.configure([
      { key: 'a', pos: [0, 0, 0], scale: 1, def },
      { key: 'b', pos: [2, 0, 0], scale: 1, def: { ...def, flames: 1, embers: 0, smoke: 0, intensity: 0 } },
    ], colors);
    expect(field.hearthCount).toBe(2);
    expect(field.activeCounts).toEqual({ hearths: 2, lights: 2, flames: 4, embers: 10, smoke: 4 });
    const lightIntensities: number[] = [];
    field.group.traverse((o) => { if ((o as THREE.PointLight).isPointLight) lightIntensities.push((o as THREE.PointLight).intensity); });
    expect(lightIntensities).toHaveLength(2); // one light per hearth, including the zero-intensity one
    expect(lightIntensities.filter((value) => value > 0)).toHaveLength(1);
    expect(lightIntensities.filter((value) => value === 0)).toHaveLength(1);
    field.dispose();
  });

  it('wires the opening preview, frozen fish exclusion and hearth presentation into PocketWorld', () => {
    const src = fs.readFileSync(path.resolve('src/world/world.ts'), 'utf8');
    const seasonAt = src.indexOf('if (atmo?.defaultSeason) this.weather.setSeason(atmo.defaultSeason)');
    const startAt = src.indexOf('applyWeatherStart(this.weather, atmo?.weatherStart)');
    expect(seasonAt).toBeGreaterThan(-1);
    expect(startAt).toBeGreaterThan(seasonAt);
    expect(src).toContain('setWeatherPreview(mode: WeatherMode | null, intensity?: number): void { this.weather.setPreview(mode, intensity); }');
    expect(src).toContain('this.rebuildHearths();');
    expect(src).toContain('this.waters.filter((w) => !w.frozen)');
    expect(src).toContain('this.ambient.group, this.hearth.group, this.overlayGroup');
    expect(src).toContain('this.hearth.update(dt, this.time, {');
    expect(src).toContain('this.emotes.group, this.ambient.group, this.hearth.group]');
    expect(src).toContain("[this.hearth.group, 'hearth glow'],");
    expect(src).toContain('this.hearth.dispose();');
  });
});
