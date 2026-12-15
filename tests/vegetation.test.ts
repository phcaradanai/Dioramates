/**
 * VegetationSystem (P03 WP4): authored attachment anchors.
 *
 * The recipe anchors (leaf-fall, petal-fall, snow-accumulation, rain-drip) must be transformed once by the placed
 * transform (position, yaw, scale) at build and then drive shedding, snow release and canopy drips without any
 * per-frame geometry query. A plant without anchors keeps the procedural crown. All frames are seeded
 * (`random: () => const`) so positions are exact.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FOLIAGE_DEFAULT } from '../src/core/envSchema.ts';
import { EnvEvent, EnvEventBus, ENV_EVENT_TYPES, type EnvEventHandler } from '../src/core/envEvents.ts';
import { WindField } from '../src/core/wind.ts';
import { SurfaceState } from '../src/core/surfaces.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import type { ImpostorRecipe } from '../src/render/impostor.ts';
import type { ObjectDefT } from '../src/core/schema.ts';
import type { PropView } from '../src/render/props.ts';
import type { WorldUniforms } from '../src/render/materials.ts';
import { VegetationSystem, type AnchorSource, type VegetationFrame, type VegetationHost } from '../src/world/vegetationSystem.ts';
import { loadContent, withTiles } from './helpers.ts';

const leaves = loadContent().environment.vfx.leaves;
/** Drips per second at full strength, the authored `creatureWeather.dripPerSecond`. */
const DRIPS_PER_SECOND = 0.7;

function groundSurface(): SurfaceState {
  const content = withTiles([{}]);
  return new SurfaceState(content, resolveTiles(content).tiles);
}

type FakeAnchor = ImpostorRecipe['anchors'][number];
const anchor = (kind: string, position: number[], radius = 0.1): FakeAnchor => ({ id: 'a0', kind, position, radius });

/** The anchors a test props carry, keyed by the def object itself (set by `makeProp`, read by `anchorsFor`). */
const anchorsOf = new WeakMap<ObjectDefT, FakeAnchor[]>();
/** The same read-only shape `visualAnchors` gives the world: the recipe's anchors for a def, or none. */
const anchorsFor: AnchorSource = (def) => anchorsOf.get(def);

interface PropOpts {
  pos?: [number, number, number];
  yaw?: number;
  scale?: number;
  anchors?: FakeAnchor[];
}

function makeProp(o: PropOpts = {}): PropView {
  const [px = 0, py = 0, pz = 0] = o.pos ?? [0, 0, 0];
  // a locally authored fake object def: the test owns its shape, so the cast only silences the schema's breadth
  const def = {
    category: 'tree',
    footprint: { radius: 0.25 },
    height: 3.6,
    particles: { kind: 'leaf', colors: ['leaf_green_a'], rate: 600, emitHeight: [2, 2.9], emitRadius: 1.1 },
    variants: {},
  } as unknown as ObjectDefT;
  if (o.anchors) anchorsOf.set(def, o.anchors);
  const group = new THREE.Group();
  group.position.set(px, py, pz);
  group.rotation.y = o.yaw ?? 0;
  group.scale.setScalar(o.scale ?? 1);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  mesh.position.y = 0.5;
  group.add(mesh);
  return {
    def, group, pickables: [mesh], variant: '',
    slot: { tileId: 't0', slotId: 's0', fill: { object: 'x' }, pos: [px, py, pz], yaw: o.yaw ?? 0, scale: o.scale ?? 1, variant: '' },
    key: 'prop',
  } as unknown as PropView;
}

interface Spawn { kind: 'leaf' | 'petal'; x?: number; y?: number; z?: number }

function makeSystem(props: PropView[]) {
  const surface = groundSurface();
  const spawns: Spawn[] = [];
  const puffs: number[][] = [];
  const host: VegetationHost = {
    surface: () => surface,
    spawn: (_prop, kind, x, y, z) => { spawns.push({ kind, x, y, z }); },
    lift: () => false,
    puff: (x, y, z, count, size, spread) => { puffs.push([x, y, z, count, size, spread]); },
  };
  const bus = new EnvEventBus();
  const uniforms = { uFoliageSnow: { value: null as THREE.DataTexture | null }, uFoliageRect: { value: new THREE.Vector4() } } as unknown as WorldUniforms;
  const veg = new VegetationSystem(FOLIAGE_DEFAULT, leaves, DRIPS_PER_SECOND, host, bus, anchorsFor);
  veg.build(props, [-8, -8, 8, 8], uniforms);
  return { veg, bus, spawns, puffs, surface };
}

const wind = new WindField(); // unconfigured: calm, every sample's gust is 0

function frame(over: Partial<VegetationFrame> = {}): VegetationFrame {
  return {
    dt: 0.5, time: 0, wind, spring: 0, summer: 1, autumn: 0, snow: 0, rain: 0, drying: 0,
    temperature: 20, quality: 1, agents: [], random: () => 0, ...over,
  };
}

/** Drains the bus after each update like the world does: drips are recorded, snow releases route to the system's own handler. */
function sink(bus: EnvEventBus, veg: VegetationSystem, drips: number[][] = []) {
  const table: Array<EnvEventHandler | undefined> = new Array(ENV_EVENT_TYPES).fill(undefined);
  table[EnvEvent.drip] = (x, y, z, a, _b, source) => drips.push([x, y, z, a, source]);
  table[EnvEvent.snowRelease] = (x, y, z, a, b, source) => veg.onSnowEvent(x, y, z, a, b, source);
  return () => bus.drain(table);
}

describe('authored leaf-fall attachments', () => {
  it('sheds from the anchor transformed by the placed position, yaw and scale, with no per-frame allocation', () => {
    // local (0.5, 2, 0) under yaw π/2 and scale 2 lands at world (1, 4, 1); a seeded 0 jitters nothing
    const prop = makeProp({ pos: [1, 0, 2], yaw: Math.PI / 2, scale: 2, anchors: [anchor('leaf-fall', [0.5, 2, 0], 0.45)] });
    const { veg, spawns } = makeSystem([prop]);
    expect(veg.plants[0].fall).toBeInstanceOf(Float32Array); // flat, allocated once at build
    for (let i = 0; i < 10; i++) veg.update(frame());
    expect(spawns.length).toBeGreaterThan(0);
    for (const s of spawns) {
      expect(s.kind).toBe('leaf');
      expect(s.x).toBeCloseTo(1, 5);
      expect(s.y).toBeCloseTo(4, 5);
      expect(s.z).toBeCloseTo(1, 5);
    }
  });

  it('scales the anchor radius by the placed scale when it picks a point inside the attachment', () => {
    // seeded 0.5: index 0, angle π, rr = √0.5 × (0.45 × 2) = 0.6364 → the rim moved with the scale
    const prop = makeProp({ pos: [1, 0, 2], yaw: Math.PI / 2, scale: 2, anchors: [anchor('leaf-fall', [0.5, 2, 0], 0.45)] });
    const { veg, spawns } = makeSystem([prop]);
    veg.update(frame({ random: () => 0.5 }));
    expect(spawns.length).toBeGreaterThan(0);
    expect(spawns[0].x).toBeCloseTo(1 - Math.sqrt(0.5) * 0.9, 3);
    expect(spawns[0].y).toBeCloseTo(4, 5);
    expect(spawns[0].z).toBeCloseTo(1, 5);
  });
});

describe('authored petal-fall attachments', () => {
  it('emits petals even when the content default says leaf, and an anchor-less plant falls back to its crown', () => {
    const { veg, spawns } = makeSystem([makeProp({ anchors: [anchor('petal-fall', [0.3, 2.2, 0], 0.05)] })]);
    for (let i = 0; i < 10; i++) veg.update(frame({ spring: 1, summer: 0 }));
    expect(spawns.length).toBeGreaterThan(0);
    expect(spawns.every((s) => s.kind === 'petal')).toBe(true);
    for (const s of spawns) {
      expect(s.x).toBeCloseTo(0.3, 5);
      expect(s.y).toBeCloseTo(2.2, 5);
      expect(s.z).toBeCloseTo(0, 5);
    }

    const fallback = makeSystem([makeProp({})]);
    for (let i = 0; i < 10; i++) fallback.veg.update(frame({ spring: 1, summer: 0 }));
    expect(fallback.spawns.length).toBeGreaterThan(0);
    expect(fallback.spawns.every((s) => s.x === undefined)).toBe(true); // procedural crown, no attachment
  });
});

describe('canopy drips after rain', () => {
  it('a dry canopy never drips; a rained-on one drips from its authored tips while the world dries, then stops', () => {
    const { veg, bus } = makeSystem([makeProp({ pos: [1, 0, 1], anchors: [anchor('rain-drip', [0, 2.5, 0], 0.12)] })]);
    const drips: number[][] = [];
    const drain = sink(bus, veg, drips);

    // never rained: drying alone must not open the tap
    for (let i = 0; i < 10; i++) veg.update(frame({ drying: 1 }));
    drain();
    expect(drips).toHaveLength(0);

    // while it rains the canopy soaks but sheds nothing
    for (let i = 0; i < 10; i++) veg.update(frame({ rain: 0.8, drying: 1 }));
    drain();
    expect(drips).toHaveLength(0);

    // after the rain: bounded drips at the authored tip, sized by the drying envelope
    for (let i = 0; i < 20; i++) veg.update(frame({ drying: 1 }));
    drain();
    expect(drips.length).toBeGreaterThanOrEqual(6); // 0.7/s over 10 s
    expect(drips.length).toBeLessThanOrEqual(8);
    for (const [x, y, z, a, source] of drips) {
      expect(x).toBeCloseTo(1, 5);
      expect(y).toBeCloseTo(2.5, 5);
      expect(z).toBeCloseTo(1, 5);
      expect(a).toBeCloseTo(0.5, 5); // full drip strength → half size
      expect(source).toBe(0);
    }
    expect(veg.stats.drips).toBe(drips.length);

    // half-dried world: the drip strength halves with the envelope
    const mid = drips.length;
    for (let i = 0; i < 20; i++) veg.update(frame({ drying: 0.5 }));
    drain();
    expect(drips.length - mid).toBeGreaterThanOrEqual(2);
    expect(drips.length - mid).toBeLessThanOrEqual(5);
    expect(drips.at(-1)![3]).toBeCloseTo(0.25, 5);

    // dried out: nothing more
    const settled = drips.length;
    for (let i = 0; i < 20; i++) veg.update(frame({ drying: 0 }));
    drain();
    expect(drips).toHaveLength(settled);

    // a snow-covered canopy stays quiet even at full drying
    for (let i = 0; i < 4; i++) veg.update(frame({ snow: 0.8 }));
    drain();
    for (let i = 0; i < 20; i++) veg.update(frame({ drying: 1 }));
    drain();
    expect(drips).toHaveLength(settled);
  });
});

describe('snow released at authored caps', () => {
  it('sheds at the snow-accumulation cap, and at the crown bounds without one', () => {
    const capped = makeProp({ pos: [0, 0, 0], anchors: [anchor('snow-accumulation', [0, 3, 0.2], 0.6)] });
    const bare = makeProp({ pos: [4, 0, 4] });
    const { veg, puffs, bus } = makeSystem([capped, bare]);
    const drain = sink(bus, veg);
    // a long snowfall on a freezing day loads both crowns past the release threshold
    for (let i = 0; i < 30; i++) veg.update(frame({ snow: 1, temperature: -10 }));
    expect(veg.snow.load[0]).toBeGreaterThan(0.12);
    expect(veg.snow.load[1]).toBeGreaterThan(0.12);

    expect(veg.shake(0, 1)).toBe(true);
    drain();
    expect(puffs[0][0]).toBeCloseTo(0, 5); // the authored cap, transformed into world metres
    expect(puffs[0][1]).toBeCloseTo(3, 5);
    expect(puffs[0][2]).toBeCloseTo(0.2, 5);
    expect(veg.stats.groundSnow).toBeGreaterThan(0); // and its deposit ring lands on the ground below

    expect(veg.shake(1, 1)).toBe(true);
    drain();
    expect(puffs[1][0]).toBeCloseTo(4, 5); // crown-bounds fallback
    expect(puffs[1][1]).toBeCloseTo(0.82, 5); // top 1 − 18 % of the height above the slot
    expect(puffs[1][2]).toBeCloseTo(4, 5);
  });
});

describe('a touched plant', () => {
  it('lets go of a handful from its authored attachments, or from the crown without them', () => {
    const anchored = makeSystem([makeProp({ anchors: [anchor('leaf-fall', [0.2, 2, 0], 0.05)] })]);
    anchored.veg.update(frame()); // installs the seeded frame the release draws from
    anchored.spawns.length = 0;
    anchored.veg.release(0, 3);
    expect(anchored.spawns).toHaveLength(3);
    for (const s of anchored.spawns) {
      expect(s.kind).toBe('leaf');
      expect(s.x).toBeCloseTo(0.2, 5);
      expect(s.y).toBeCloseTo(2, 5);
      expect(s.z).toBeCloseTo(0, 5);
    }

    const bare = makeSystem([makeProp({})]);
    bare.veg.update(frame());
    bare.spawns.length = 0;
    bare.veg.release(0, 3);
    expect(bare.spawns).toHaveLength(3);
    expect(bare.spawns.every((s) => s.x === undefined)).toBe(true); // procedural crown fallback
  });
});
