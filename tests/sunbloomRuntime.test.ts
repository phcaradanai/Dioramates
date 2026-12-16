/**
 * H06 Sunbloom Desert runtime: optional wind-driven sand (schema, lanes, poses, pooled InstancedMesh) and
 * wind-eroded dry sand footprints/deformation in the shared SurfaceState. Pure Node tests; no browser required.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SceneAtmosphere } from '../src/core/schema.ts';
import {
  CHANNEL,
  SAND_DRY_SNOW_MAX,
  SAND_DRY_WET_MAX,
  SAND_WIND_BOOST,
  SAND_WIND_SATURATION,
  SurfaceState,
  type SurfaceCell,
} from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import {
  SAND_MAX_HEIGHT,
  SAND_MIN_HEIGHT,
  WIND_SAND_DEFAULT_ACCENT,
  WIND_SAND_DEFAULT_COLOR,
  WIND_SAND_MAX,
  WIND_SAND_TRIANGLES_PER_GRAIN,
  WindSand,
  buildSandLanes,
  sandPose,
  type SandBounds,
} from '../src/render/windSand.ts';
import { fresh, withTiles } from './helpers.ts';

const BOUNDS: SandBounds = { minX: -3, maxX: 3, minZ: -2, maxZ: 4 };
const SQUARE: SandBounds = { minX: -2, maxX: 2, minZ: -2, maxZ: 2 };
const libOf = (c = fresh()) => new MaterialLibrary(c, createWorldUniforms());

describe('H06 windSand atmosphere schema', () => {
  it('is optional with no emitted defaults, so scenes without it parse exactly as before', () => {
    expect(SceneAtmosphere.parse({})).toEqual({});
    expect(SceneAtmosphere.parse({}).windSand).toBeUndefined();
    expect(SceneAtmosphere.parse({ windSand: {} }).windSand).toEqual({});
    expect(SceneAtmosphere.parse({ windSand: { density: 0 } }).windSand).toEqual({ density: 0 });
    const full = SceneAtmosphere.parse({ windSand: { density: 160, speed: 1.2, size: 1.4, color: 'sun_dust_gold', accent: '#ffccaa' } });
    expect(full.windSand).toEqual({ density: 160, speed: 1.2, size: 1.4, color: 'sun_dust_gold', accent: '#ffccaa' });
    // The defaults named in the schema docs are really in the palette the lead added.
    const c = fresh();
    expect(c.palette.colors[WIND_SAND_DEFAULT_COLOR]).toBeDefined();
    expect(c.palette.colors[WIND_SAND_DEFAULT_ACCENT]).toBeDefined();
  });

  it('rejects out-of-range authoring instead of clamping silently', () => {
    const bad = [
      { density: -1 }, { density: 161 }, { density: 1.5 }, { density: 2.2 },
      { speed: 0.1 }, { speed: 3.1 }, { speed: Number.NaN },
      { size: 0.3 }, { size: 2.1 },
      { color: '' }, { accent: '' },
    ];
    for (const windSand of bad) expect(() => SceneAtmosphere.parse({ windSand }), JSON.stringify(windSand)).toThrow();
  });
});

describe('H06 wind-driven sand lanes and poses (pure helpers)', () => {
  it('lays out deterministic lanes inset inside arbitrary world bounds and respects the 160-grain pool', () => {
    const a = buildSandLanes(BOUNDS, 64, 42);
    expect(a).toEqual(buildSandLanes(BOUNDS, 64, 42));
    expect(a).toHaveLength(64);
    expect(a).not.toEqual(buildSandLanes(BOUNDS, 64, 43));
    expect(buildSandLanes(BOUNDS, 4)).toEqual(buildSandLanes(BOUNDS, 4, 0));
    expect(buildSandLanes(BOUNDS, 0, 42)).toEqual([]);
    expect(buildSandLanes(BOUNDS, -8, 42)).toEqual([]);
    expect(buildSandLanes(BOUNDS, 999, 42)).toHaveLength(WIND_SAND_MAX);
    expect(buildSandLanes(BOUNDS, 999, 42)).toHaveLength(160);
    // Too small for even the 5 cm safety inset + travel radius: no lanes rather than out-of-bounds grains.
    expect(buildSandLanes({ minX: -0.02, maxX: 0.02, minZ: 0, maxZ: 4 }, 12, 1)).toEqual([]);
    for (const lane of a) {
      expect(lane.radius).toBeGreaterThan(0);
      expect(lane.cx - lane.radius).toBeGreaterThanOrEqual(BOUNDS.minX - 1e-9);
      expect(lane.cx + lane.radius).toBeLessThanOrEqual(BOUNDS.maxX + 1e-9);
      expect(lane.cz - lane.radius).toBeGreaterThanOrEqual(BOUNDS.minZ - 1e-9);
      expect(lane.cz + lane.radius).toBeLessThanOrEqual(BOUNDS.maxZ + 1e-9);
      expect([0, 1]).toContain(lane.color);
      for (const [wx, wz] of [[1, 0], [0, 1], [-0.6, 0.8], [0, 0]]) {
        for (const t of [0, 0.73, 5, 33.3, 1234.5]) {
          const p = sandPose(lane, t, { windX: wx, windZ: wz, gust: 0.8 });
          expect(Math.hypot(p.x - lane.cx, p.z - lane.cz)).toBeLessThanOrEqual(lane.radius + 1e-9);
          expect(p.x).toBeGreaterThanOrEqual(BOUNDS.minX - 1e-9);
          expect(p.x).toBeLessThanOrEqual(BOUNDS.maxX + 1e-9);
          expect(p.z).toBeGreaterThanOrEqual(BOUNDS.minZ - 1e-9);
          expect(p.z).toBeLessThanOrEqual(BOUNDS.maxZ + 1e-9);
          // Every grain hugs the ground: 3-20 cm above its terrain height.
          expect(p.y - lane.groundY).toBeGreaterThanOrEqual(SAND_MIN_HEIGHT - 1e-12);
          expect(p.y - lane.groundY).toBeLessThanOrEqual(SAND_MAX_HEIGHT + 1e-12);
          expect(p.scale).toBeGreaterThanOrEqual(0);
          expect(p.scale).toBeLessThanOrEqual(1.121);
          expect([p.x, p.y, p.z, p.yaw, p.roll, p.pitch, p.scale].every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('restricts lanes to dry land when predicates are supplied and follows live terrain height', () => {
    const groundAt = (x: number, _z: number) => 1.5 + 0.1 * x;
    const landAt = (x: number, _z: number) => x < 0.8; // east side is water
    const lanes = buildSandLanes(BOUNDS, 40, 7, groundAt, landAt);
    expect(lanes.length).toBeGreaterThan(5);
    for (const lane of lanes) {
      // build-time rim sampling rejects any anchor whose whole travel disk could touch water
      expect(lane.cx + lane.radius).toBeLessThanOrEqual(0.8 + 1e-9);
      expect(lane.groundY).toBeCloseTo(groundAt(lane.cx, lane.cz), 10);
      const p = sandPose(lane, 2.3, { windX: 3, windZ: 4, gust: 1, groundAt });
      expect(p.x).toBeLessThanOrEqual(0.8 + 1e-9);
      const delta = p.y - groundAt(p.x, p.z);
      expect(delta).toBeGreaterThanOrEqual(SAND_MIN_HEIGHT - 1e-12);
      expect(delta).toBeLessThanOrEqual(SAND_MAX_HEIGHT + 1e-12);
    }
    expect(buildSandLanes(BOUNDS, 20, 7, () => undefined)).toEqual([]);
    expect(buildSandLanes(BOUNDS, 20, 7, () => 0, () => false)).toEqual([]);
    expect(buildSandLanes(BOUNDS, 20, 7, () => 0, () => true)).toHaveLength(20);
  });

  it('drives direction, pace, gust lift and breathing from the shared wind vector and stays deterministic', () => {
    const lanes = buildSandLanes(SQUARE, 8, 11);
    expect(lanes).toHaveLength(8);
    const lane = lanes[0];
    const env = { windX: 0.16, windZ: -0.09, gust: 0.4 };
    expect(sandPose(lane, 1.7, env)).toEqual(sandPose(lane, 1.7, env));
    // Wind direction turns the run: east wind and north wind give different xz at the same instant.
    const east = sandPose(lane, 1.7, { windX: 1, windZ: 0, gust: 0.4 });
    const north = sandPose(lane, 1.7, { windX: 0, windZ: 1, gust: 0.4 });
    expect(Math.hypot(east.x - north.x, east.z - north.z)).toBeGreaterThan(1e-4);
    // Authored speed and wind magnitude both quicken the loop.
    const slow = sandPose(lane, 1.7, { speed: 1, windX: 1, windZ: 0, gust: 0 });
    const fast = sandPose(lane, 1.7, { speed: 2, windX: 1, windZ: 0, gust: 0 });
    expect(Math.hypot(fast.x - slow.x, fast.z - slow.z)).toBeGreaterThan(1e-4);
    const still = sandPose(lane, 1.7, { speed: 1, windX: 0, windZ: 0, gust: 0 });
    const breezy = sandPose(lane, 1.7, { speed: 1, windX: 1, windZ: 0, gust: 0 });
    expect(Math.hypot(breezy.x - still.x, breezy.z - still.z)).toBeGreaterThan(1e-4);
    // A gust breathes lift upward: at a frozen loop position (speed 0), average height is higher with gust 1 than 0.
    let calmLift = 0, gustLift = 0;
    for (let k = 0; k < 160; k++) {
      const t = k * 0.31;
      calmLift += sandPose(lane, t, { speed: 0, windX: 1, windZ: 0, gust: 0 }).y - lane.groundY;
      gustLift += sandPose(lane, t, { speed: 0, windX: 1, windZ: 0, gust: 1 }).y - lane.groundY;
    }
    expect(gustLift / 160).toBeGreaterThan(calmLift / 160 + 0.004);
    // Grains fade to zero scale at the loop ends (no respawn pop) and breathe near full size mid-run.
    const pace = 0.55; // speed 1, zero wind, zero gust
    const midT = (0.5 - lane.phase) / (lane.rate * pace);
    const startT = ((1 - lane.phase) % 1) / (lane.rate * pace);
    const mid = sandPose(lane, midT, { speed: 1, windX: 0, windZ: 0, gust: 0 });
    const start = sandPose(lane, startT, { speed: 1, windX: 0, windZ: 0, gust: 0 });
    expect(mid.scale).toBeGreaterThan(0.8);
    expect(start.scale).toBeLessThan(0.02);
    expect(sandPose(lane, 2, { windX: 0.2, windZ: -0.1 })).not.toEqual(sandPose(lane, 2.4, { windX: 0.2, windZ: -0.1 }));
  });
});

describe('H06 pooled wind-driven sand renderer', () => {
  it('allocates nothing when windSand is absent or density is 0', () => {
    const c = fresh();
    delete c.scene.atmosphere;
    const lib = libOf(c);
    const idle = new WindSand();
    expect(idle.group.name).toBe('wind-driven sand');
    idle.configure(c, lib, SQUARE);
    expect(idle.hasMesh).toBe(false);
    expect(idle.group.children).toHaveLength(0);
    expect(idle.authoredCount).toBe(0);
    expect(idle.active).toBe(0);
    expect(() => idle.update(1 / 60, 1, { quality: 1, overview: false })).not.toThrow();
    c.scene.atmosphere = { windSand: { density: 0 } };
    const zero = new WindSand();
    zero.configure(c, lib, SQUARE, () => 0, () => true);
    expect(zero.hasMesh).toBe(false);
    expect(zero.group.children).toHaveLength(0);
    zero.update(1 / 60, 1, { quality: 1, particleScale: 1, overview: false });
    expect(zero.active).toBe(0);
    idle.dispose();
    zero.dispose();
  });

  it('creates one opaque low-poly InstancedMesh, scales with adaptive quality/particle budget, hides in overview and disposes', () => {
    const c = fresh();
    delete c.scene.atmosphere;
    c.scene.atmosphere = { windSand: { density: 12, speed: 1.2, size: 1.25 } };
    const lib = libOf(c);
    const field = new WindSand();
    field.configure(c, lib, SQUARE, () => 0.5, () => true);
    expect(field.hasMesh).toBe(true);
    expect(field.group.children).toHaveLength(1);
    expect(field.authoredCount).toBe(12);
    expect(field.active).toBe(0);
    const mesh = field.group.children[0] as THREE.InstancedMesh;
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.castShadow).toBe(false);
    expect(mesh.receiveShadow).toBe(false);
    expect(mesh.material).toMatchObject({ transparent: false, depthWrite: true });
    expect(mesh.instanceColor).not.toBeNull();
    // Bounded low-poly budget: 20 triangles per rounded grain.
    const triCount = (mesh.geometry.getIndex() ? mesh.geometry.index!.count : mesh.geometry.attributes.position.count) / 3;
    expect(triCount).toBe(WIND_SAND_TRIANGLES_PER_GRAIN);
    expect(triCount).toBeLessThan(40);
    expect(mesh.instanceMatrix.count).toBe(field.authoredCount);
    field.update(1 / 60, 2, { quality: 1, particleScale: 1, overview: false, windX: 0.16, windZ: -0.09, gust: 0.2, groundAt: () => 0.5 });
    expect(field.active).toBe(12);
    expect(mesh.count).toBe(12);
    expect(mesh.visible).toBe(true);
    const m = new THREE.Matrix4(), pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(pos, quat, scl);
      expect(pos.y - 0.5).toBeGreaterThanOrEqual(SAND_MIN_HEIGHT - 1e-6);
      expect(pos.y - 0.5).toBeLessThanOrEqual(SAND_MAX_HEIGHT + 1e-6);
      expect(pos.x).toBeGreaterThanOrEqual(SQUARE.minX - 1e-6);
      expect(pos.x).toBeLessThanOrEqual(SQUARE.maxX + 1e-6);
      expect(pos.z).toBeGreaterThanOrEqual(SQUARE.minZ - 1e-6);
      expect(pos.z).toBeLessThanOrEqual(SQUARE.maxZ + 1e-6);
      expect(scl.x).toBeGreaterThanOrEqual(0);
    }
    // round(authored x clamp(effectScale) x clamp(particleScale)); overview hides everything.
    field.update(1 / 60, 2.1, { quality: 0.75, particleScale: 1, overview: false });
    expect(field.active).toBe(9);
    expect(mesh.count).toBe(9);
    field.update(1 / 60, 2.2, { quality: 0.5, particleScale: 1, overview: false });
    expect(field.active).toBe(6);
    field.update(1 / 60, 2.3, { quality: 1, particleScale: 0.5, overview: false });
    expect(field.active).toBe(6);
    field.update(1 / 60, 2.4, { quality: 0.75, particleScale: 0.75, overview: false });
    expect(field.active).toBe(Math.round(12 * 0.75 * 0.75));
    field.update(1 / 60, 2.5, { quality: 1, particleScale: 1, overview: true });
    expect(field.active).toBe(0);
    expect(mesh.count).toBe(0);
    expect(mesh.visible).toBe(false);
    // Deterministic pose: identical inputs produce identical instance matrices.
    const sample = { quality: 1, particleScale: 1, overview: false, windX: 0.12, windZ: 0.07, gust: 0.3, groundAt: () => 0.5 };
    field.update(1 / 60, 3, sample);
    const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
    mesh.getMatrixAt(0, m1);
    field.update(1 / 60, 3, sample);
    mesh.getMatrixAt(0, m2);
    expect(Array.from(m1.elements)).toEqual(Array.from(m2.elements));
    // A content change rebuilds the single pooled mesh; removing windSand clears and disposes it.
    c.scene.atmosphere = { windSand: { density: 6 } };
    field.configure(c, lib, SQUARE, () => 0.5, () => true);
    expect(field.group.children).toHaveLength(1);
    expect(field.authoredCount).toBe(6);
    c.scene.atmosphere = {};
    field.configure(c, lib, SQUARE);
    expect(field.group.children).toHaveLength(0);
    expect(field.hasMesh).toBe(false);
    expect(field.active).toBe(0);
    field.dispose();
  });
});

const SAND = { kind: 'sand' as const, retention: 0.06, softness: 0.62, snowGrip: 0.5, porosity: 0.6 };
function surfaceFixture(code: 'a' | 's' = 'a') {
  const content = withTiles([{}]);
  const n = content.standards.tile.cellsPerSide;
  content.tiles.types.meadow.cells = Array(n).fill(code.repeat(n));
  if (code === 'a') content.environment.surfaces.profiles.a = SAND;
  return { content, tiles: resolveTiles(content).tiles };
}
const deformOf = (s: SurfaceState, c: SurfaceCell) => s.data[c.index + CHANNEL.deform];

describe('H06 wind-eroded sand footprints and deformation', () => {
  it('speeds dry-sand deformation recovery and dry footprint fade up to the clamp, keeps still air exact and stays bounded', () => {
    const a = surfaceFixture(), b = surfaceFixture(), d = surfaceFixture(), e = surfaceFixture();
    const still = new SurfaceState(a.content, a.tiles);
    const windy = new SurfaceState(b.content, b.tiles);
    const calm = new SurfaceState(d.content, d.tiles);
    const maxed = new SurfaceState(e.content, e.tiles);
    const ca = still.cells.find((cell) => still.profile(cell).kind === 'sand')!;
    const cb = windy.at(ca.x, ca.z)!, cd = calm.at(ca.x, ca.z)!, ce = maxed.at(ca.x, ca.z)!;
    const stamp = (s: SurfaceState, cell: SurfaceCell) => s.contact(cell, cell.x, cell.z, 0.2, 1, 0.08, 0, cell.y);
    // Dry sand: a step stamps the shared dry-soil glyph and returns real dust for the existing creature dust burst.
    const ra = stamp(still, ca), rb = stamp(windy, cb), rd = stamp(calm, cd), re = stamp(maxed, ce);
    for (const r of [ra, rb, rd, re]) {
      expect(r.kind).toBe('sand');
      expect(r.dust).toBeGreaterThan(0);
      expect(r.powder).toBe(0);
      expect(r.splash).toBe(0);
    }
    expect(still.marks[0]).toMatchObject({ kind: 'soil', radius: 0.08 });
    const initialDeform = deformOf(still, ca);
    const initialAlpha = still.marks[0].alpha;
    expect(initialDeform).toBeGreaterThan(0);
    expect(initialAlpha).toBeGreaterThan(0.9);
    // Same elapsed time: still air (no wind), still air (explicit zeros) and saturated wind (stronger than the clamp).
    const dt = 0.8;
    still.advance(dt, 0, 0, 0, 0);
    calm.advance(dt, 0, 0, 0, 0);
    windy.advance(dt, 0, 0, SAND_WIND_SATURATION * 4, 0);
    maxed.advance(dt, 0, 0, 50, 0);
    const ds = deformOf(still, ca), dw = deformOf(windy, cb), dc = deformOf(calm, cd), dm = deformOf(maxed, ce);
    expect(ds).toBeGreaterThan(0);
    expect(dw).toBeGreaterThan(0);
    expect(dc).toBe(ds);
    expect(dw).toBeLessThan(ds);
    expect(dw).toBeGreaterThanOrEqual(0);
    expect(dw).toBeLessThanOrEqual(1);
    // Both wind strengths clamp to the same maximum boost (1 + SAND_WIND_BOOST = 1.6x base rate).
    expect(SAND_WIND_BOOST).toBe(0.6);
    expect(dm).toBe(dw);
    expect(still.marks[0].alpha).toBe(calm.marks[0].alpha);
    expect(windy.marks[0].alpha).toBeLessThan(still.marks[0].alpha);
    expect(maxed.marks[0].alpha).toBe(windy.marks[0].alpha);
    // The boost matches the documented formula: both the deformation decrement and the footprint fade run at
    // exactly 1 + SAND_WIND_BOOST (1.6x) the still-air base rate, with no other channel changed.
    expect(initialDeform - dw).toBeGreaterThan(0);
    expect(initialDeform - ds).toBeGreaterThan(0);
    expect((initialDeform - dw) / (initialDeform - ds)).toBeCloseTo(1 + SAND_WIND_BOOST, 4);
    expect(still.marks[0].alpha).toBeLessThan(initialAlpha);
    expect(windy.marks[0].alpha).toBeLessThan(still.marks[0].alpha);
    expect((initialAlpha - windy.marks[0].alpha) / (initialAlpha - still.marks[0].alpha)).toBeCloseTo(1 + SAND_WIND_BOOST, 4);
    // faded footprint stays in [0,1] and eventually returns to clean sand
    for (let i = 0; i < 240; i++) windy.advance(0.25, 0, 0, 0.8, 0);
    expect(Math.max(...windy.marks.map((mark) => mark.alpha))).toBe(0);
    expect(deformOf(windy, cb)).toBe(0);
    for (let i = 0; i < windy.marks.length; i++) {
      expect(windy.marks[i].alpha).toBeGreaterThanOrEqual(0);
      expect(windy.marks[i].alpha).toBeLessThanOrEqual(1);
    }
    for (const value of windy.data) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it('leaves wet sand marks/deformation and non-sand soil exactly unchanged by wind', () => {
    // Damp sand: rain first, then a wet/mud footprint; wind may blow but must not accelerate wet prints.
    const a = surfaceFixture(), b = surfaceFixture();
    const stillWet = new SurfaceState(a.content, a.tiles);
    const windyWet = new SurfaceState(b.content, b.tiles);
    const ca = stillWet.cells.find((cell) => stillWet.profile(cell).kind === 'sand')!;
    const cb = windyWet.at(ca.x, ca.z)!;
    for (let i = 0; i < 100; i++) {
      stillWet.advance(0.25, 0.8, 0, 0, 0, 22);
      windyWet.advance(0.25, 0.8, 0, 0, 0, 22);
    }
    expect(stillWet.data[ca.index + CHANNEL.wet]).toBeGreaterThan(0.6);
    const ra = stillWet.contact(ca, ca.x, ca.z, 0.9, 1, 0.08, 0, ca.y);
    const rb = windyWet.contact(cb, cb.x, cb.z, 0.9, 1, 0.08, 0, cb.y);
    expect(ra.kind).toBe('sand');
    expect(rb.kind).toBe('sand');
    const markA = stillWet.marks[stillWet.marks.length - 1];
    const markB = windyWet.marks[windyWet.marks.length - 1];
    expect(['wet', 'mud']).toContain(markA.kind);
    expect(stillWet.data[ca.index + CHANNEL.wet]).toBeGreaterThan(SAND_DRY_WET_MAX);
    expect(stillWet.data[ca.index + CHANNEL.snow]).toBeLessThan(SAND_DRY_SNOW_MAX);
    for (let i = 0; i < 2; i++) {
      stillWet.advance(0.25, 0, 0, 0, 0, 22);
      windyWet.advance(0.25, 0, 0, 1, 0, 22);
    }
    expect(stillWet.data[ca.index + CHANNEL.wet]).toBeGreaterThan(SAND_DRY_WET_MAX);
    expect(Array.from(windyWet.data)).toEqual(Array.from(stillWet.data));
    expect(markB.alpha).toBe(markA.alpha);

    // Non-sand soil: strong wind changes nothing in the packed surface state or the footprint fade.
    const c = surfaceFixture('s'), d = surfaceFixture('s');
    const stillSoil = new SurfaceState(c.content, c.tiles);
    const windySoil = new SurfaceState(d.content, d.tiles);
    const sa = stillSoil.cells.find((cell) => stillSoil.profile(cell).kind === 'soil')!;
    const sb = windySoil.at(sa.x, sa.z)!;
    expect(stillSoil.profile(sa).kind).toBe('soil');
    const r1 = stillSoil.contact(sa, sa.x, sa.z, 0.3, 1, 0.08, 0, sa.y);
    const r2 = windySoil.contact(sb, sb.x, sb.z, 0.3, 1, 0.08, 0, sb.y);
    expect(r1.kind).toBe('soil');
    expect(r2.kind).toBe('soil');
    expect(stillSoil.marks[0].kind).toBe('soil');
    const before = deformOf(stillSoil, sa);
    expect(before).toBeGreaterThan(0);
    stillSoil.advance(0.8, 0, 0, 0, 0);
    windySoil.advance(0.8, 0, 0, SAND_WIND_SATURATION * 5, 0);
    expect(deformOf(windySoil, sb)).toBe(deformOf(stillSoil, sa));
    expect(windySoil.marks[0].alpha).toBe(stillSoil.marks[0].alpha);
    expect(Array.from(windySoil.data)).toEqual(Array.from(stillSoil.data));
  });
});
