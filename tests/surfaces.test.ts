import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHANNEL, SurfaceState, type SurfaceCell } from '../src/core/surfaces.ts';
import { resolveSlots, resolveTiles, rotateLocal } from '../src/core/tiles.ts';
import { Weather } from '../src/core/weather.ts';
import { PrecipitationField } from '../src/render/precipitationField.ts';
import { withTiles, type Placement } from './helpers.ts';

function fixture(placements: Partial<Placement>[], code = 's') {
  const content = withTiles(placements);
  const n = content.standards.tile.cellsPerSide;
  content.tiles.types.meadow.cells = Array(n).fill(code.repeat(n));
  return { content, tiles: resolveTiles(content).tiles };
}

const read = (s: SurfaceState, c: SurfaceCell, ch: keyof typeof CHANNEL) => s.data[c.index + CHANNEL[ch]];

describe('reactive surface memory', () => {
  it('pools rain only where exposed and recovers in clear weather', () => {
    const { content, tiles } = fixture([{}, { id: 'shelter' }]);
    const state = new SurfaceState(content, tiles);
    state.setShelter((c) => c.x < 1 ? 1 : 0);
    state.advance(120, 1, 0, 0, 0);
    const ponding = state.cells.find((c) => read(state, c, 'water') > state.config.puddleThreshold)!;
    expect(ponding.x).toBeLessThan(1);
    const sheltered = state.at(2, 0)!;
    expect(read(state, sheltered, 'water')).toBe(0);
    expect(read(state, sheltered, 'wet')).toBe(0);
    state.advance(300, 0, 0, 0, 0);
    expect(read(state, ponding, 'water')).toBe(0);
    expect(read(state, ponding, 'wet')).toBe(0);
  });

  it('hits the highest exposed material and shields the ground under a solid roof', () => {
    const { content, tiles } = fixture([{}]);
    const slotId = Object.keys(content.standards.tile.slots)[0];
    tiles[0].placement.slots[slotId] = { object: 'tree_pine' };
    const slot = resolveSlots(content, tiles).slots[0];
    const s = new SurfaceState(content, tiles);
    const group = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.8));
    roof.name = 'wood_roof';
    roof.position.y = 0.7;
    const pine = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8));
    pine.name = 'pine_a';
    pine.position.y = 1.2;
    group.add(roof, pine);
    const field = new PrecipitationField();
    field.build(s, [{ key: 't0.roof', tileId: 't0', slotId, objectId: slot.fill.object, variant: slot.variant, def: content.objects.objects[slot.fill.object], slot, group, pickables: [roof, pine] }]);
    expect(field.hit(s, [], 0, 0)).toEqual({ kind: 'foliage', y: expect.closeTo(1.55) });
    expect(field.hit(s, [], 0.65, 0)?.kind).toBe('roof');
    expect(field.hit(s, [], 0.97, 0)?.kind).toBe('soil');
    const sheltered = s.at(0.15, 0.15)!;
    sheltered.sky = field.exposure(sheltered, s);
    expect(sheltered.sky).toBe(0);
    s.advance(38, 1, 0, 0, 0);
    expect(read(s, sheltered, 'wet')).toBe(0);
    roof.geometry.dispose();
    pine.geometry.dispose();
  });

  it('splashes inside a puddle, then carries a wet track onto grass that recovers', () => {
    const { content, tiles } = fixture([{}, {}], 'g');
    const s = new SurfaceState(content, tiles);
    s.seed('puddle', 0, 0, 0.9);
    const splash = s.contact(s.at(0, 0)!, 0, 0, 0, 0.8, 0.05, 0);
    expect(splash.splash).toBeCloseTo(0.9);
    const grass = s.at(1.1, 0)!;
    s.contact(grass, 1.1, 0, 0, 0.8, 0.05, splash.carry);
    expect(s.marks[0]).toMatchObject({ x: 1.1, kind: 'wet' });
    expect(read(s, grass, 'wet')).toBeGreaterThan(0.1);
    expect(read(s, grass, 'grass')).toBeCloseTo(0.8);
    s.advance(8, 0, 0, 0, 0);
    expect(read(s, grass, 'grass')).toBe(0);
  });

  it('makes a depressed print and powder, then snowfall fills it and melt wets the soil', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    const c = s.at(0, 0)!;
    s.advance(30, 0, 1, 0, 0);
    const pack = read(s, c, 'snow');
    const result = s.contact(c, 0.09, 0.14, 1, 0.9, 0.07, 0);
    expect(result.powder).toBeGreaterThan(0.13);
    expect(read(s, c, 'snow')).toBeLessThan(pack);
    expect(read(s, c, 'deform')).toBeGreaterThan(0);
    expect(s.marks[0]).toMatchObject({ x: 0.09, z: 0.14, radius: 0.07, kind: 'snow' });
    s.advance(12, 0, 1, 0, 0);
    expect(read(s, c, 'deform')).toBe(0);
    // the print is still readable after a short fall, then new snow fills it completely
    expect(s.marks[0].alpha).toBeGreaterThan(0.2);
    expect(s.marks[0].radius).toBeLessThan(0.07);
    s.advance(30, 0, 1, 0, 0);
    expect(s.marks[0].alpha).toBe(0);
    s.advance(5, 0, 0, 0, 0);
    expect(read(s, c, 'wet')).toBeGreaterThan(0);
  });

  it('displaces settled leaf and petal mass; wind carries deposits across a flat seam, not a step or gap', () => {
    const { content, tiles } = fixture([{}, {}, { x: 2, level: 1 }, { x: 4 }]);
    const s = new SurfaceState(content, tiles);
    for (const kind of ['leaf', 'petal'] as const) s.deposit(0.8, 0.1, kind, 0.8);
    const c = s.at(0.8, 0.1)!;
    const result = s.contact(c, 0.8, 0.1, 0, 0.8, 0.08, 0);
    expect(result.leaves).toBeGreaterThan(0);
    expect(result.petals).toBeGreaterThan(0);
    expect(read(s, c, 'leaf') + result.leaves).toBeCloseTo(0.8);
    s.deposit(0.8, 0.1, 'leaf', result.leaves);
    s.advance(4, 0, 0, 0.75, 0);
    expect(read(s, s.at(1.1, 0.1)!, 'leaf')).toBeGreaterThan(0);
    expect(read(s, s.at(1.1, 0.1)!, 'petal')).toBeGreaterThan(0);
    s.advance(30, 0, 0, 1, 0);
    expect(read(s, s.at(3.1, 0.1)!, 'leaf')).toBe(0);
    expect(s.at(6, 0)).toBeUndefined();
    expect(read(s, s.at(7.1, 0.1)!, 'leaf')).toBe(0);
  });

  it('persists coverage and oriented contacts by tile identity across a move and rotation', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    s.seed('snow', -0.62, 0.13, 0.63);
    s.contact(s.at(-0.62, 0.13)!, -0.62, 0.13, 0.2, 0.7, 0.055, 0);
    const save = JSON.parse(JSON.stringify(s.snapshot()));
    const moved = fixture([{ x: 2, z: -2, rot: 1 }]);
    const t = new SurfaceState(moved.content, moved.tiles, save);
    const [u, v] = rotateLocal(-0.62, 0.13, 1);
    const x = 4 + u, z = -4 + v;
    expect(read(t, t.at(x, z)!, 'snow')).toBeCloseTo(read(s, s.at(-0.62, 0.13)!, 'snow'), 2);
    expect(t.marks[0].x).toBeCloseTo(x);
    expect(t.marks[0].z).toBeCloseTo(z);
    expect(t.marks[0].yaw).toBeCloseTo(0.2 - Math.PI / 2);
    expect(t.at(-0.62, 0.13)).toBeUndefined();
    expect(new SurfaceState(content, tiles).summary().snow).toBe(0);
    save.tiles.t0.coverage = '?'.repeat(save.tiles.t0.coverage.length);
    expect(new SurfaceState(content, tiles, save).summary().snow).toBe(0);
  });

  it('applies authored deposits at the rotated cell of a fresh tile, but does not respawn them on load', () => {
    const authored = fixture([{}]);
    const origin = new SurfaceState(authored.content, authored.tiles).at(-0.62, 0.13)!;
    const moved = fixture([{ x: 2, z: -2, rot: 1 }]);
    moved.content.environment.surfaces.initial = [{ tile: 't0', cell: origin.canonicalIndex, kind: 'leaves', amount: 0.6 }];
    const fresh = new SurfaceState(moved.content, moved.tiles);
    const [u, v] = rotateLocal(origin.x, origin.z, 1);
    const x = 4 + u, z = -4 + v;
    expect(read(fresh, fresh.at(x, z)!, 'leaf')).toBeCloseTo(0.6);
    fresh.seed('leaves', x, z, 0);
    const resumed = new SurfaceState(moved.content, moved.tiles, fresh.snapshot());
    expect(resumed.summary().leaves).toBe(0);
  });

  it('keeps memory bounded through 10,000 contacts and discards faded marks from saves', () => {
    const { content, tiles } = fixture([{}]);
    const s = new SurfaceState(content, tiles);
    const c = s.at(0, 0)!;
    for (let i = 0; i < 10_000; i++) s.contact(c, 0, 0, 0, 0.7, 0.055, 0);
    expect(s.marks).toHaveLength(120);
    expect(JSON.stringify(s.snapshot()).length).toBeLessThan(7_000);
    s.advance(3600, 0, 0, 0, 0);
    expect(Object.keys(s.snapshot().tiles)).toEqual([]);
  });
});

it('blends season and weather independently, and resumes the authored weather clock after preview', () => {
  const { content } = fixture([{}]);
  const c = content.environment.weather;
  c.cycle = [{ season: 'spring', mode: 'clear', seconds: 20, intensity: 0 }, { season: 'summer', mode: 'rain', seconds: 20, intensity: 1 }];
  const w = new Weather(c);
  w.step(18);
  w.setSeason('winter');
  w.setPreview('snow', 0.7);
  w.step(100);
  expect(w.seasons.winter).toBeCloseTo(1);
  expect(w.snow).toBeCloseTo(0.7);
  w.setSeason(null);
  w.setPreview(null);
  w.step(1);
  expect(w.rain).toBe(0);
  w.step(3);
  expect(w.rain).toBeGreaterThan(0);
  expect(w.season).toBe('summer');
  expect(Object.values(w.seasons).reduce((a, b) => a + b)).toBeCloseTo(1);
});
