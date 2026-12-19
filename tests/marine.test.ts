import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { EnvironmentSchema, ObjectDef, SceneAtmosphere, SlotFill } from '../src/core/schema.ts';
import { CHANNEL, SurfaceState } from '../src/core/surfaces.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { FloatingSchema, WaterLayersSchema } from '../src/core/waterSchema.ts';
import type { PondRect } from '../src/core/waterLayers.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { waterParams } from '../src/render/terrain.ts';
import { CAUSTIC_DEFAULTS, WaterSurface, causticQualityFactor, type WaterParams } from '../src/render/water.ts';
import { MarineLife, buildFishLanes, fishPose } from '../src/render/marine.ts';
import { fresh } from './helpers.ts';

const RECT: PondRect = { cx: 4, cz: 2, hx: 0.57, hz: 0.57, radius: 0.26, y: -0.075 };
const layers = WaterLayersSchema.parse({});
const floating = FloatingSchema.parse({});

const params = (over: Partial<WaterParams> = {}): WaterParams => ({
  shallow: new THREE.Color('#9fd8e6'), deep: new THREE.Color('#4f8fa8'), foam: new THREE.Color('#ffffff'),
  opacity: 0.94, waveSpeed: 1, waveScale: 1, rippleStrength: 1,
  layers, floating,
  leafColors: [new THREE.Color('#c96f2b'), new THREE.Color('#6a9a3a')], petalColors: [new THREE.Color('#f2b6c6')],
  ...over,
});
const surface = (over: Partial<WaterParams> = {}, rect: PondRect = RECT) =>
  new WaterSurface(new THREE.PlaneGeometry(1, 1), rect, params(over), createWorldUniforms());
const uniformsOf = (s: WaterSurface) => (s as unknown as { uniforms: Record<string, { value: unknown }> }).uniforms;
const libOf = (c = fresh()) => new MaterialLibrary(c, createWorldUniforms());

describe('H04 shared runtime schema', () => {
  it('keeps every new atmosphere field optional, so scenes without them parse exactly as before', () => {
    expect(SceneAtmosphere.parse({})).toEqual({});
    const atmo = SceneAtmosphere.parse({
      water: { causticStrength: 0.45, causticScale: 6.4, causticSpeed: 1.1, causticTint: 'sun_warm', waveSpeed: 1.2, waveScale: 1.4, rippleStrength: 1.8 },
      marine: { fish: 8, speed: 1.2, colors: ['coral_gold', '#ffccaa'] },
    });
    expect(atmo.water).toMatchObject({ causticStrength: 0.45, causticScale: 6.4, causticSpeed: 1.1, causticTint: 'sun_warm', waveSpeed: 1.2, waveScale: 1.4, rippleStrength: 1.8 });
    expect(atmo.marine).toEqual({ fish: 8, speed: 1.2, colors: ['coral_gold', '#ffccaa'] });
    // Bounds reject out-of-range authoring instead of silently clamping.
    expect(() => SceneAtmosphere.parse({ water: { causticStrength: 1.1 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ water: { causticStrength: -0.1 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ water: { causticScale: 1.9 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ water: { causticScale: 12.1 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ water: { causticSpeed: 4.1 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ marine: { fish: 25 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ marine: { fish: -1 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ marine: { fish: 1.5 } })).toThrow();
    expect(() => SceneAtmosphere.parse({ marine: { fish: 4, colors: ['a', 'b', 'c', 'd', 'e'] } })).toThrow();
    expect(SceneAtmosphere.parse({ marine: {} }).marine).toEqual({});
  });

  it('accepts the sand surface kind, the placement submerged flag and the object-level submerged default', () => {
    const c = fresh();
    const sand = { kind: 'sand', retention: 0.06, softness: 0.62, snowGrip: 0.5, porosity: 0.6 };
    const env = EnvironmentSchema.parse({ ...c.environment, surfaces: { ...c.environment.surfaces, profiles: { ...c.environment.surfaces.profiles, a: sand } } });
    expect(env.surfaces.profiles.a).toEqual(sand);
    expect(() => EnvironmentSchema.parse({ ...c.environment, surfaces: { ...c.environment.surfaces, profiles: { ...c.environment.surfaces.profiles, bad: { ...sand, kind: 'lava' } } } })).toThrow();
    expect(SlotFill.parse({ object: 'x', submerged: true })).toMatchObject({ object: 'x', submerged: true });
    expect(SlotFill.parse({ object: 'x' }).submerged).toBeUndefined();
    const obj = c.objects.objects[Object.keys(c.objects.objects)[0]];
    expect(ObjectDef.parse({ ...obj, submerged: true }).submerged).toBe(true);
    expect(ObjectDef.parse(obj).submerged).toBeUndefined();
  });
});

describe('H04 production caustic water term', () => {
  it('defaults to zero effective caustics with content defaults and bumps the shader program cache key', () => {
    const s = surface();
    const u = uniformsOf(s);
    expect(s.material.customProgramCacheKey()).toBe('pb-water-v6');
    expect(s.baseCausticStrength).toBe(0);
    expect(u.uCausticStrength.value).toBe(0);
    expect(u.uCausticScale.value).toBeCloseTo(CAUSTIC_DEFAULTS.scale, 6);
    expect(u.uCausticSpeed.value).toBeCloseTo(CAUSTIC_DEFAULTS.speed, 6);
    expect(causticQualityFactor(1)).toBe(1);
    expect(causticQualityFactor(0.8)).toBeCloseTo(0.75, 6);
    expect(causticQualityFactor(0.5)).toBe(0);
    expect(causticQualityFactor(0.35)).toBe(0);
    expect(causticQualityFactor(0.1)).toBe(0);
  });

  it('scales the shader strength by the water quality factor while keeping the authored base inspectable', () => {
    const s = surface({ causticStrength: 0.8, causticScale: 7, causticSpeed: 2, causticTint: new THREE.Color('#ffcc88') });
    const u = uniformsOf(s);
    expect(s.baseCausticStrength).toBeCloseTo(0.8, 6);
    expect(s.causticQuality).toBe(1);
    expect(u.uCausticStrength.value).toBeCloseTo(0.8, 6);
    expect(u.uCausticScale.value).toBe(7);
    expect(u.uCausticSpeed.value).toBe(2);
    expect((u.uCausticColor.value as THREE.Color).getHex()).toBe(new THREE.Color('#ffcc88').getHex());
    s.setQuality(0.8); // Medium budget
    expect(s.causticQuality).toBeCloseTo(0.75, 6);
    expect(u.uCausticStrength.value).toBeCloseTo(0.6, 6);
    expect(s.baseCausticStrength).toBeCloseTo(0.8, 6);
    s.setQuality(0.5); // Low budget / eco: off
    expect(s.causticQuality).toBe(0);
    expect(u.uCausticStrength.value).toBe(0);
    expect(s.baseCausticStrength).toBeCloseTo(0.8, 6);
    s.setQuality(1);
    expect(u.uCausticStrength.value).toBeCloseTo(0.8, 6);
    // A later setParams keeps the current quality factor and replaces the base.
    s.setQuality(0.8);
    s.setParams(params({ causticStrength: 0.5 }));
    expect(s.baseCausticStrength).toBeCloseTo(0.5, 6);
    expect(u.uCausticStrength.value).toBeCloseTo(0.375, 6);
  });

  it('injects the procedural caustic term into the existing water shader, gated by uniform strength', () => {
    const s = surface({ causticStrength: 0.5 });
    const shader = {
      uniforms: {} as Record<string, THREE.IUniform>,
      vertexShader: 'void main() {\n#include <common>\n#include <worldpos_vertex>\n}',
      fragmentShader: 'void main() {\n#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>\n}',
    };
    s.material.onBeforeCompile(shader as never, {} as never);
    expect(shader.uniforms.uCausticStrength).toBe(uniformsOf(s).uCausticStrength);
    expect(shader.fragmentShader).toContain('uniform float uCausticStrength;');
    expect(shader.fragmentShader).toContain('uniform vec3 uCausticColor;');
    expect(shader.fragmentShader).toContain('float wCaustic(vec2 p, float t)');
    expect(shader.fragmentShader).toContain('wNoise(');
    expect(shader.fragmentShader).toContain('if (uCausticStrength > 0.0)');
    expect(shader.fragmentShader).toContain('(1.0 - depthT) * (1.0 - foam * 0.9)');
    expect(shader.fragmentShader).toContain('wCaustic(wp * uCausticScale, uTime * uCausticSpeed)');
    expect(shader.fragmentShader).not.toMatch(/uRndCaustic|rndCaustic|R&D/);
    expect(shader.vertexShader).toContain('vWaterWorld');
    // The default water still compiles the same program; the caustic branch simply never runs at strength 0.
    expect(surface().material.customProgramCacheKey()).toBe(surface().material.customProgramCacheKey());
  });

  it('plumbs atmosphere water overrides and caustic defaults through waterParams()', () => {
    const c = fresh();
    const lib = libOf(c);
    const w = c.environment.vfx.water;
    delete c.scene.atmosphere;
    const plain = waterParams(c, lib);
    expect(plain.causticStrength).toBe(0);
    expect(plain.causticScale).toBe(CAUSTIC_DEFAULTS.scale);
    expect(plain.causticSpeed).toBe(CAUSTIC_DEFAULTS.speed);
    expect(plain.causticTint?.getHex()).toBe(lib.color('sun_warm').getHex());
    expect(plain.waveSpeed).toBe(w.waveSpeed);
    expect(plain.waveScale).toBe(w.waveScale);
    expect(plain.rippleStrength).toBe(w.rippleStrength);
    c.scene.atmosphere = { water: { causticStrength: 0.4, causticTint: '#ffd27a', waveSpeed: 1.25, waveScale: 1.6, rippleStrength: 2.1 } };
    const tuned = waterParams(c, lib);
    expect(tuned.causticStrength).toBe(0.4);
    expect(tuned.causticScale).toBe(CAUSTIC_DEFAULTS.scale);
    expect(tuned.causticSpeed).toBe(CAUSTIC_DEFAULTS.speed);
    expect(tuned.causticTint?.getHex()).toBe(lib.color('#ffd27a').getHex());
    expect(tuned.waveSpeed).toBe(1.25);
    expect(tuned.waveScale).toBe(1.6);
    expect(tuned.rippleStrength).toBe(2.1);
  });
});

describe('H04 sand surface and existing mark kinds', () => {
  const SAND = { kind: 'sand' as const, retention: 0.06, softness: 0.62, snowGrip: 0.5, porosity: 0.6 };

  it('takes rain wetness, keeps standing water below the puddle threshold and stamps fading sand footprints using existing mark kinds only', () => {
    const c = fresh();
    // Temporarily treat the shared grass cells as sand so the test does not depend on in-progress H04 content.
    c.environment.surfaces.profiles.g = SAND;
    const { tiles } = resolveTiles(c);
    const s = new SurfaceState(c, tiles);
    const cell = s.cells.find((entry) => s.profile(entry).kind === 'sand')!;
    expect(cell).toBeDefined();
    const cfg = c.environment.surfaces;
    // Dry sand: a step leaves a readable bare-sand print (existing 'soil' saved kind) and a little dust.
    const dry = s.contact(cell, cell.x, cell.z, 0.4, 1, 0.08, 0, cell.y);
    expect(dry.kind).toBe('sand');
    expect(dry.dust).toBeGreaterThan(0);
    expect(s.marks[0]).toMatchObject({ kind: 'soil', radius: 0.08 });
    expect(s.marks[0].alpha).toBeGreaterThan(0.9);
    // Rain soaks sand: wetness rises, yet its low retention never reaches the standing-puddle threshold.
    for (let i = 0; i < 100; i++) s.advance(0.25, 0.8, 0, 0, 0, 22);
    const wet = s.data[cell.index + CHANNEL.wet];
    const pool = s.data[cell.index + CHANNEL.water];
    expect(wet).toBeGreaterThan(0.6);
    expect(pool).toBeLessThanOrEqual(cfg.puddleThreshold);
    expect(pool).toBeLessThanOrEqual(SAND.retention + 1e-6);
    // Damp sand: the same step now stamps the shared wet-print glyph kinds (mud/wet), never a new save enum.
    const damp = s.contact(cell, cell.x, cell.z, 0.9, 1, 0.08, 0, cell.y);
    expect(damp.splash).toBe(0);
    const freshMark = s.marks.reduce((a, b) => (b.kind !== 'soil' ? b : a), s.marks[0]);
    expect(['mud', 'wet']).toContain(freshMark.kind);
    const snap = s.snapshot();
    for (const tile of Object.values(snap.tiles)) for (const mark of tile.marks ?? []) expect(['snow', 'mud', 'wet', 'soil']).toContain(mark[0]);
    expect(snap.version).toBe(1);
    // Footprints are bounded: after the rain stops and the sun comes out, sand dries and the marks fade out.
    for (let i = 0; i < 480; i++) s.advance(0.25, 0, 0, 0, 0, 22);
    expect(Math.max(...s.marks.map((m) => m.alpha))).toBeLessThan(0.25);
    expect(s.marks.length).toBeLessThanOrEqual(120);
  });
});

describe('H04 submerged object placement', () => {
  it('places fill.submerged on the pond bed, lets fill override the object default and keeps onWater unchanged', () => {
    const c = fresh();
    const objId = Object.keys(c.objects.objects)[0];
    const typeId = Object.keys(c.tiles.types)[0];
    const depth = c.standards.tile.waterDepth;
    const run = (slot: Record<string, unknown>, patch?: Record<string, unknown>) => {
      const cc = fresh();
      cc.objects.objects[objId] = { ...cc.objects.objects[objId], onWater: false, submerged: false, ...patch };
      cc.scene.tiles = [{ id: 't0', type: typeId, x: 0, z: 0, rot: 0, level: 0, slots: { c: { object: objId, ...slot } } }];
      const { tiles } = resolveTiles(cc);
      const { slots } = resolveSlots(cc, tiles);
      return { y: slots[0].pos[1], base: tiles[0].origin[1] };
    };
    expect(run({ submerged: true }).y).toBeCloseTo(run({ submerged: true }).base - (depth + 0.085), 6);
    expect(run({ submerged: true }, { onWater: true }).y).toBeCloseTo(run({ submerged: true }, { onWater: true }).base - (depth + 0.085), 6);
    // Object default applies when the placement says nothing; an explicit placement false overrides it.
    expect(run({}, { submerged: true }).y).toBeCloseTo(-(depth + 0.085), 6);
    expect(run({ submerged: false }, { submerged: true }).y).toBeCloseTo(0, 6);
    // Existing onWater floats at the water line, grounded stays on the cap.
    expect(run({}, { onWater: true }).y).toBeCloseTo(-depth, 6);
    expect(run({}).y).toBeCloseTo(0, 6);
  });
});

describe('H04 marine fish silhouettes', () => {
  const rects: PondRect[] = [
    { cx: 1, cz: 2, hx: 0.57, hz: 0.57, radius: 0.26, y: -0.075 },
    { cx: 5, cz: 0, hx: 0.16, hz: 0.16, radius: 0.1, y: -0.075 }, // too small for a lane
    { cx: 8, cz: 2, hx: 0.7, hz: 0.45, radius: 0.22, y: -0.14 },
  ];

  it('lays out deterministic lanes inside the usable water rects, skips tiny ponds and respects the 24-fish pool', () => {
    const a = buildFishLanes(rects, 8, 42);
    expect(a).toEqual(buildFishLanes(rects, 8, 42));
    expect(a).toHaveLength(8);
    for (const lane of a) {
      const host = rects.find((r) => r.y === lane.surfaceY && r.hx > 0.2)!;
      expect(host).toBeDefined();
      expect(lane.cx + lane.ax).toBeLessThanOrEqual(host.cx + host.hx - 0.16 + 1e-9);
      expect(lane.cx - lane.ax).toBeGreaterThanOrEqual(host.cx - host.hx + 0.16 - 1e-9);
      expect(lane.cz + lane.az).toBeLessThanOrEqual(host.cz + host.hz - 0.16 + 1e-9);
      expect(lane.cz - lane.az).toBeGreaterThanOrEqual(host.cz - host.hz + 0.16 - 1e-9);
    }
    expect(a.some((lane) => lane.cx < 3)).toBe(true);
    expect(a.some((lane) => lane.cx > 6)).toBe(true);
    expect(a.some((lane) => Math.abs(lane.cx - 5) < 0.2 && Math.abs(lane.cz) < 0.2)).toBe(false);
    expect(buildFishLanes(rects, 0, 42)).toEqual([]);
    expect(buildFishLanes([rects[1]], 5, 42)).toEqual([]);
    expect(buildFishLanes(rects, 99, 42)).toHaveLength(24);
    expect(buildFishLanes(rects, 4, 42)).not.toEqual(buildFishLanes(rects, 4, 43));
    expect(buildFishLanes(rects, 4)).toEqual(buildFishLanes(rects, 4, 0));
  });

  it('swims deterministic gentle elliptical paths that stay between the water surface and the pond bed', () => {
    const lanes = buildFishLanes(rects, 12, 7);
    for (const lane of lanes) {
      for (const t of [0, 1.3, 10, 100, 1000]) {
        const p = fishPose(lane, t);
        expect(fishPose(lane, t)).toEqual(p);
        const dx = (p.x - lane.cx) / lane.ax, dz = (p.z - lane.cz) / lane.az;
        expect(dx * dx + dz * dz).toBeCloseTo(1, 6);
        expect(Number.isFinite(p.yaw)).toBe(true);
        const halfHeight = lane.size * 0.26;
        // Below the water surface and above the pond bed (the pond's 0.085 m water column).
        expect(p.y + halfHeight).toBeLessThan(lane.surfaceY - 0.004);
        expect(p.y - halfHeight).toBeGreaterThan(lane.surfaceY - 0.085);
      }
    }
    const lane = lanes[0];
    expect(fishPose(lane, 5)).not.toEqual(fishPose(lane, 5.5));
    const frozen = fishPose(lane, 5, 0), later = fishPose(lane, 50, 0);
    expect(frozen.x).toBeCloseTo(later.x, 12);
    expect(frozen.z).toBeCloseTo(later.z, 12);
    const faster = fishPose(lane, 5, 2);
    const slow = fishPose(lane, 5, 1);
    // Cadence is the only difference: the same instant on a doubled speed lands on a different angle of the same ellipse.
    expect(Math.hypot(faster.x - slow.x, faster.z - slow.z)).toBeGreaterThan(1e-4);
  });

  it('allocates a single pooled mesh only when fish > 0, scales active count by quality, hides in overview and disposes cleanly', () => {
    const c = fresh();
    const lib = libOf(c);
    const waters = [{ rect: rects[0] }, { rect: rects[2] }] as unknown as Parameters<MarineLife['configure']>[2];
    expect(c.scene.atmosphere?.marine).toBeUndefined();
    const idle = new MarineLife();
    idle.configure(c, lib, waters);
    expect(idle.hasMesh).toBe(false);
    expect(idle.group.children).toHaveLength(0);
    expect(idle.active).toBe(0);

    c.scene.atmosphere = { marine: { fish: 8, colors: ['coral_gold', 'coral_peach', 'coral_aqua'] } };
    const school = new MarineLife();
    school.configure(c, lib, waters);
    expect(school.hasMesh).toBe(true);
    expect(school.group.children).toHaveLength(1);
    expect(school.authoredCount).toBe(8);
    const mesh = school.group.children[0] as THREE.InstancedMesh;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(false);
    expect(mesh.material).toMatchObject({ transparent: false, depthWrite: true });
    expect(mesh.instanceColor).not.toBeNull();
    // Low-poly budget: plump body + tapered tail merged well under 100 triangles.
    const triCount = (mesh.geometry.getIndex() ? mesh.geometry.index!.count : mesh.geometry.attributes.position.count) / 3;
    expect(triCount).toBeGreaterThan(20);
    expect(triCount).toBeLessThan(100);

    school.update(1 / 60, 2, { quality: 1, overview: false, windX: 0.1, windZ: 0.05 });
    expect(school.active).toBe(8);
    expect(mesh.count).toBe(8);
    expect(mesh.visible).toBe(true);
    school.update(1 / 60, 2.1, { quality: 0.75, overview: false });
    expect(school.active).toBe(6);
    expect(mesh.count).toBe(6);
    school.update(1 / 60, 2.2, { quality: 0.5, overview: false });
    expect(school.active).toBe(4);
    school.update(1 / 60, 2.3, { quality: 0.35, overview: true });
    expect(school.active).toBe(0);
    expect(mesh.visible).toBe(false);
    // Deterministic pose: the same time produces the same instance matrix.
    school.update(1 / 60, 3, { quality: 1, overview: false });
    const m1 = new THREE.Matrix4(); mesh.getMatrixAt(0, m1);
    school.update(1 / 60, 3, { quality: 1, overview: false });
    const m2 = new THREE.Matrix4(); mesh.getMatrixAt(0, m2);
    expect(Array.from(m1.elements)).toEqual(Array.from(m2.elements));
    // A content change rebuilds the single pooled mesh with the new authored count...
    c.scene.atmosphere = { marine: { fish: 4 } };
    school.configure(c, lib, waters);
    expect(school.group.children).toHaveLength(1);
    expect(school.authoredCount).toBe(4);
    // ...and removing the school clears and disposes it.
    c.scene.atmosphere = {};
    school.configure(c, lib, waters);
    expect(school.group.children).toHaveLength(0);
    expect(school.hasMesh).toBe(false);
    school.dispose();
    idle.dispose();
  });
});

describe('wandering koi (scene.atmosphere.marine.wander)', () => {
  const pond: PondRect = { cx: 1, cz: 2, hx: 0.9, hz: 0.7, radius: 0.3, y: -0.075 };
  const inPond = (x: number, z: number) =>
    Math.abs(x - pond.cx) <= pond.hx - 0.16 + 1e-6 && Math.abs(z - pond.cz) <= pond.hz - 0.16 + 1e-6;

  it('keeps every wandering koi inside the water for a long run, with no shore contact', () => {
    const lanes = buildFishLanes([pond], 4, 11, true);
    expect(lanes.length).toBe(4);
    for (const lane of lanes) {
      expect(lane.wander).toBeDefined();
      for (let k = 0; k < 2000; k++) {
        const p = fishPose(lane, k * 0.6);
        expect(inPond(p.x, p.z)).toBe(true);
        expect(p.y).toBeLessThan(lane.surfaceY);
        expect(p.y).toBeGreaterThan(lane.surfaceY - 0.085);
      }
    }
  });

  it('roams most of the pond rather than looping on the spot, at a believable swimming pace', () => {
    const lanes = buildFishLanes([pond], 4, 11, true);
    for (const lane of lanes) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      let total = 0, prev = fishPose(lane, 0, 3.5), n = 0;
      for (let k = 1; k <= 600; k++) {
        const p = fishPose(lane, k * 0.5, 3.5);
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
        total += Math.hypot(p.x - prev.x, p.z - prev.z);
        prev = p; n++;
      }
      // Five minutes of clock: the path covers well over half of the swimmable width and depth.
      expect(maxX - minX).toBeGreaterThan(0.6 * (pond.hx - 0.16));
      expect(maxZ - minZ).toBeGreaterThan(0.6 * (pond.hz - 0.16));
      const meanSpeed = total / (n * 0.5);
      expect(meanSpeed).toBeGreaterThan(0.08);
      expect(meanSpeed).toBeLessThan(0.6);
    }
  });

  it('does not repeat within a short window, is deterministic, and reports a heading and speed for the tail', () => {
    const [lane] = buildFishLanes([pond], 1, 5, true);
    expect(fishPose(lane, 40)).toEqual(fishPose(lane, 40));
    const a = fishPose(lane, 30), b = fishPose(lane, 90);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.05);
    for (let k = 0; k < 50; k++) {
      const p = fishPose(lane, k * 1.7);
      expect(Number.isFinite(p.yaw)).toBe(true);
      expect(p.speed).toBeGreaterThanOrEqual(0);
    }
  });

  it('uses the koi model (one bent mesh, per-koi wave) only when wander is set, and keeps the default school as before', () => {
    const c = fresh();
    const lib = libOf(c);
    const rect = { ...pond };
    const waters = [{
      rect,
      contains: (x: number, z: number, m: number) => Math.abs(x - rect.cx) <= rect.hx - m && Math.abs(z - rect.cz) <= rect.hz - m,
      ripple: () => false,
    }] as unknown as Parameters<MarineLife['configure']>[2];
    c.scene.atmosphere = { marine: { fish: 3, speed: 1, colors: ['coral_gold'] } };
    const plain = new MarineLife();
    plain.configure(c, lib, waters);
    expect(plain.group.children).toHaveLength(1);
    expect(plain.swimsAsKoi).toBe(false);
    plain.clear();

    c.scene.atmosphere = { marine: { fish: 3, speed: 1, colors: ['coral_gold'], wander: { tailWagRad: 0.35, tailHz: 1.6 } } };
    const koi = new MarineLife();
    koi.configure(c, lib, waters);
    expect(koi.group.children).toHaveLength(1);
    expect(koi.swimsAsKoi).toBe(true);
    koi.update(1 / 60, 3, { quality: 1, overview: false });
    expect(koi.active).toBe(3);
    koi.update(1 / 60, 3, { quality: 1, overview: true });
    expect(koi.active).toBe(0);
    expect((koi.group.children[0] as THREE.InstancedMesh).visible).toBe(false);
    koi.clear();
    expect(koi.group.children).toHaveLength(0);
    expect(koi.swimsAsKoi).toBe(false);
  });
});
