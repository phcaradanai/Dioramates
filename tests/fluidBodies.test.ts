/**
 * Connected fluid bodies (ADR 0078). The join is derived from the placed tiles inside `resolveTiles`, so these tests
 * place real tile types (content/tiles.json) and read what every consumer would read: the effective cells, the
 * per-side fluid record, the bodies and the edge validation.
 */
import { describe, expect, it } from 'vitest';
import { checkConnections, resolveTiles, type ResolvedTile } from '../src/core/tiles.ts';
import { fluidBodies, fluidRect, isOpenableShape } from '../src/core/fluidBodies.ts';
import { withTiles } from './helpers.ts';

const at = (tiles: ResolvedTile[], id: string) => tiles.find((t) => t.id === id)!;
const row = (t: ResolvedTile, r: number) => t.cells[r];

describe('connected fluid bodies: joins', () => {
  it('two ponds side by side merge into one lake: the bank strip between them becomes water', () => {
    const c = withTiles([
      { id: 'west', type: 'pond', x: 0, z: 0 },
      { id: 'east', type: 'pond', x: 1, z: 0 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    const w = at(tiles, 'west'), e = at(tiles, 'east');
    // rows 1-2 are the water span; the east column of the west tile and the west column of the east tile open
    expect(row(w, 1)).toBe('swww');
    expect(row(w, 2)).toBe('swww');
    expect(row(w, 0)).toBe('gssg'); // corners and the far shore stay closed
    expect(row(e, 1)).toBe('wwws');
    expect(w.fluid?.e?.state).toBe('joined');
    expect(e.fluid?.w?.state).toBe('joined');
    expect(w.edges.e).toBe('gwwg');
    // one body, both tiles, same level
    const bodies = fluidBodies(tiles);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].members).toEqual(['east', 'west']);
    // and the edge validator accepts the join
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
  });

  it('joins are rotation-independent: rotated ponds still merge across the shared side', () => {
    const c = withTiles([
      { id: 'a', type: 'pond', x: 0, z: 0, rot: 1 },
      { id: 'b', type: 'pond', x: 1, z: 0, rot: 3 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'a').fluid?.e?.state).toBe('joined');
    expect(at(tiles, 'b').fluid?.w?.state).toBe('joined');
    expect(fluidBodies(tiles)).toHaveLength(1);
  });

  it('a north-south pair of ponds also merges (the join works on both axes)', () => {
    const c = withTiles([
      { id: 'top', type: 'pond', x: 0, z: 0 },
      { id: 'bottom', type: 'pond', x: 0, z: 1 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'top').fluid?.s?.state).toBe('joined');
    expect(at(tiles, 'bottom').fluid?.n?.state).toBe('joined');
    expect(at(tiles, 'bottom').cells[0]).toBe('gwwg');
  });

  it('a line of three ponds is one body; removing the middle tile splits it and closes both banks again', () => {
    const three = withTiles([
      { id: 'a', type: 'pond', x: 0, z: 0 },
      { id: 'b', type: 'pond', x: 1, z: 0 },
      { id: 'c', type: 'pond', x: 2, z: 0 },
    ]);
    const joined = resolveTiles(three);
    expect(fluidBodies(joined.tiles)).toHaveLength(1);
    expect(fluidBodies(joined.tiles)[0].members).toEqual(['a', 'b', 'c']);

    const split = resolveTiles(withTiles([
      { id: 'a', type: 'pond', x: 0, z: 0 },
      { id: 'c', type: 'pond', x: 2, z: 0 },
    ]));
    // not adjacent any more: two separate bodies, and the closed ponds are back to their authored banks
    expect(fluidBodies(split.tiles).map((b) => b.members)).toEqual([['a'], ['c']]);
    expect(row(at(split.tiles, 'a'), 1)).toBe('swws');
  });

  it('a pond next to meadow never opens (land is not fluid)', () => {
    const c = withTiles([
      { id: 'pond', type: 'pond', x: 0, z: 0 },
      { id: 'grass', type: 'meadow', x: 1, z: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(row(at(tiles, 'pond'), 1)).toBe('swws');
    expect(at(tiles, 'pond').fluid).toBeUndefined();
  });

  it('an occupied slot on the bank strip refuses the join and records why (objects are never drowned or moved)', () => {
    const c = withTiles([
      { id: 'west', type: 'pond', x: 0, z: 0, slots: { e: { object: 'lily' } } },
      { id: 'east', type: 'pond', x: 1, z: 0 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    const w = at(tiles, 'west');
    expect(row(w, 1)).toBe('swws');
    expect(w.fluid?.e?.state).toBe('refused');
    expect(w.fluid?.e?.reason).toMatch(/occupied slot "e"/);
    // the closed banks still match each other, so the edge validator keeps passing as before
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
    expect(fluidBodies(tiles)).toHaveLength(2);
  });

  it('uses the actual offset ground anchor when deciding whether a rotated bank can open', () => {
    const pond = (slot: string, offset: [number, number]) => withTiles([
      { id: 'west', type: 'pond', x: 0, z: 0, rot: 1, slots: { [slot]: { object: 'lily', offset } } },
      { id: 'east', type: 'pond', x: 1, z: 0, rot: 3 },
    ]);
    // With one clockwise turn, local north is the east bank.
    const inland = resolveTiles(pond('n', [0, 0.6])).tiles;
    const bank = resolveTiles(pond('c', [0, -0.6])).tiles;
    expect(at(inland, 'west').fluid?.e?.state).toBe('joined');
    expect(at(bank, 'west').fluid?.e?.state).toBe('refused');
    expect(fluidBodies(inland)[0].members).toEqual(['east', 'west']);
    expect(fluidBodies(bank).map((body) => body.members)).toEqual([['east'], ['west']]);
  });

  it('a stream open at both ends beside a pond whose water spans differ is left alone (no false join)', () => {
    const c = withTiles([
      { id: 'stream', type: 'stream_straight', x: 0, z: 0 },
      { id: 'pond', type: 'pond', x: 1, z: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'stream').cells).toEqual(['swws', 'swws', 'swws', 'swws']);
    expect(at(tiles, 'stream').fluid).toBeUndefined();
    expect(row(at(tiles, 'pond'), 1)).toBe('swws');
  });

  it('a spring can feed a pond below it: the spring opens its south end and the pond opens its north bank', () => {
    const c = withTiles([
      { id: 'spring', type: 'spring_source', x: 0, z: 0 },
      { id: 'pond', type: 'pond', x: 0, z: 1 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    expect(at(tiles, 'spring').fluid?.s?.state).toBe('joined');
    expect(at(tiles, 'pond').fluid?.n?.state).toBe('joined');
    expect(at(tiles, 'pond').cells[0]).toBe('gwwg');
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
  });

  it('a 2x2 block of ponds forms one lake: every tile opens two borders and gets its corner water', () => {
    const c = withTiles([
      { id: 'nw', type: 'pond', x: 0, z: 0 },
      { id: 'ne', type: 'pond', x: 1, z: 0 },
      { id: 'sw', type: 'pond', x: 0, z: 1 },
      { id: 'se', type: 'pond', x: 1, z: 1 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    const bodies = fluidBodies(tiles);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].members).toEqual(['ne', 'nw', 'se', 'sw']);
    // the north-west tile opens east and south: one rectangle reaching both borders, corner included
    expect(at(tiles, 'nw').cells).toEqual(['gssg', 'swww', 'swww', 'gwww']);
    expect(at(tiles, 'se').cells).toEqual(['wwwg', 'wwws', 'wwws', 'gssg']);
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
  });

  it('a third open border is never allowed on one tile (isOpenableShape)', () => {
    expect(isOpenableShape(new Set(['n', 'e']))).toBe(true);
    expect(isOpenableShape(new Set(['n', 'e', 's']))).toBe(false);
  });

  it('two stream tiles already open to each other stay joined and keep their authored cells', () => {
    const c = withTiles([
      { id: 'top', type: 'stream_straight', x: 0, z: 0 },
      { id: 'bottom', type: 'stream_straight', x: 0, z: 1 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'top').cells).toEqual(['swws', 'swws', 'swws', 'swws']);
    expect(at(tiles, 'top').fluid?.s?.state).toBe('joined');
    expect(fluidBodies(tiles)).toHaveLength(1);
  });

  it('frozen lakes are solid ice and never merge with liquid water', () => {
    const c = withTiles([
      { id: 'ice', type: 'frost_lake', x: 0, z: 0 },
      { id: 'pond', type: 'pond', x: 1, z: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'ice').fluid).toBeUndefined();
    expect(at(tiles, 'pond').fluid).toBeUndefined();
    expect(row(at(tiles, 'pond'), 1)).toBe('swws');
  });
});

describe('connected fluid bodies: elevation', () => {
  it('a one-level step between two ponds is a waterfall: one body, a fall edge, and validation accepts it', () => {
    const c = withTiles([
      { id: 'upper', type: 'pond', x: 0, z: 0, level: 1 },
      { id: 'lower', type: 'pond', x: 1, z: 0, level: 0 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    const up = at(tiles, 'upper');
    expect(up.fluid?.e?.state).toBe('fall');
    expect(up.fluid?.e?.levelDiff).toBe(-1);
    expect(at(tiles, 'lower').fluid?.w?.levelDiff).toBe(1);
    const bodies = fluidBodies(tiles);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].levels).toEqual([0, 1]);
    expect(bodies[0].waterfalls).toBe(1);
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
  });

  it('a two-level step between water tiles is still refused (maxStepLevels is 1)', () => {
    const c = withTiles([
      { id: 'high', type: 'pond', x: 0, z: 0, level: 2 },
      { id: 'low', type: 'pond', x: 1, z: 0, level: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'high').fluid?.e?.state).toBe('refused');
    expect(row(at(tiles, 'high'), 1)).toBe('swws');
  });
});

describe('connected fluid bodies: geometry helpers', () => {
  it('a tile may open at most two borders', () => {
    expect(isOpenableShape(new Set())).toBe(true);
    expect(isOpenableShape(new Set(['e', 'w']))).toBe(true);
    expect(isOpenableShape(new Set(['n', 'e']))).toBe(true);
    expect(isOpenableShape(new Set(['n', 'e', 's']))).toBe(false);
  });

  it('fluidRect reads the bounding box of one fluid code', () => {
    expect(fluidRect(['gssg', 'swws', 'swws', 'gssg'], 'w')).toEqual({ c0: 1, r0: 1, c1: 2, r1: 2 });
    expect(fluidRect(['gggg', 'gggg', 'gggg', 'gggg'], 'w')).toBeNull();
  });
});

describe('connected fluid bodies: determinism', () => {
  it('resolving the same placement twice gives the same effective cells and bodies', () => {
    const c = withTiles([
      { id: 'a', type: 'pond', x: 0, z: 0 },
      { id: 'b', type: 'pond', x: 1, z: 0 },
      { id: 'c', type: 'pond', x: 1, z: 1 },
    ]);
    const first = resolveTiles(c).tiles.map((t) => t.cells.join('|'));
    const second = resolveTiles(c).tiles.map((t) => t.cells.join('|'));
    expect(second).toEqual(first);
    expect(fluidBodies(resolveTiles(c).tiles)).toHaveLength(1);
  });
});

describe('fish across connected water (ADR 0078)', () => {
  // two joined 2 m tiles side by side: one body, same surface height
  const left = { cx: -1, cz: 0, hx: 0.94, hz: 0.94, y: -0.1, radius: 0.26 } as const;
  const right = { cx: 1, cz: 0, hx: 0.94, hz: 0.94, y: -0.1, radius: 0.26 } as const;
  it('a joined pair yields orbits that cross the seam', async () => {
    const { buildFishLanesForBodies } = await import('../src/render/marine.ts');
    const lanes = buildFishLanesForBodies([[left, right]], 12, 3);
    expect(lanes).toHaveLength(12);
    const crossing = lanes.filter((l) => l.cx - l.ax < 0 && l.cx + l.ax > 0);
    expect(crossing.length).toBeGreaterThan(0);
    // determinism: the same body and seed give the same school
    expect(buildFishLanesForBodies([[left, right]], 12, 3)).toEqual(lanes);
  });
  it('a single rect keeps the original rect-confined school', async () => {
    const { buildFishLanes, buildFishLanesForBodies } = await import('../src/render/marine.ts');
    expect(buildFishLanesForBodies([[left]], 6, 9)).toEqual(buildFishLanes([left], 6, 9));
  });
});

describe('connected waterfall sheet (ADR 0078)', () => {
  it('one vertical sheet spans the seam from the upper pool down 0.25 m into the lower pool', async () => {
    const THREE = await import('three');
    const { buildFallSheets } = await import('../src/render/waterfall.ts');
    const c = withTiles([
      { id: 'upper', type: 'pond', x: 0, z: 0, level: 1 },
      { id: 'lower', type: 'pond', x: 1, z: 0, level: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    // the shared waterfall material is looked up by name; a plain material stands in for the library here
    const lib = { get: () => new THREE.MeshBasicMaterial() } as never;
    const sheets = buildFallSheets(tiles, c, lib);
    expect(sheets.count).toBe(1);
    const box = new THREE.Box3().setFromObject(sheets.group);
    const seamX = (tiles[0].origin[0] + tiles[1].origin[0]) / 2;
    expect(Math.abs((box.min.x + box.max.x) / 2 - seamX)).toBeLessThan(0.01);
    // the upper surface is 0.25 m above the lower one; the sheet covers that drop and dips slightly below
    const drop = box.max.y - box.min.y;
    expect(drop).toBeGreaterThan(0.2);
    expect(drop).toBeLessThan(0.35);
    // no sheet for a flat pair or for a pair that is not connected
    expect(buildFallSheets(resolveTiles(withTiles([
      { id: 'a', type: 'pond', x: 0, z: 0, level: 0 },
      { id: 'b', type: 'pond', x: 1, z: 0, level: 0 },
    ])).tiles, c, lib).count).toBe(0);
    sheets.dispose();
  });
});

describe('lava pools (ADR 0078, provisional)', () => {
  it('a closed lava pool resolves to its rectangle, fits the tile border rule, and never joins water', async () => {
    const { lavaRect } = await import('../src/render/lava.ts');
    const c = withTiles([
      { id: 'lv', type: 'lava_pool', x: 0, z: 0, level: 0 },
      { id: 'pd', type: 'pond', x: 1, z: 0, level: 0 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    const lv = at(tiles, 'lv');
    expect(lv.cells[1]).toBe('slls');
    expect(lv.fluid).toBeUndefined();
    expect(fluidBodies(tiles)).toHaveLength(1);
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
    const r = lavaRect(lv.cells, c.standards.tile.cellsPerSide, c.standards.tile.size / c.standards.tile.cellsPerSide);
    expect(r).not.toBeNull();
    expect(r!.x1 - r!.x0).toBeCloseTo(1, 6);
    expect(r!.z1 - r!.z0).toBeCloseTo(1, 6);
  });
});

describe('lava joins (ADR 0078)', () => {
  it('two lava pools on one level merge into one lava body with an open shared bank', () => {
    const c = withTiles([
      { id: 'a', type: 'lava_pool', x: 0, z: 0, level: 0 },
      { id: 'b', type: 'lava_pool', x: 1, z: 0, level: 0 },
    ]);
    const { tiles, byCoord } = resolveTiles(c);
    expect(at(tiles, 'a').fluid?.e?.state).toBe('joined');
    expect(at(tiles, 'b').fluid?.w?.state).toBe('joined');
    expect(at(tiles, 'a').cells.map((r) => r[3])).toEqual(['g', 'l', 'l', 'g']);
    expect(fluidBodies(tiles, 'l')).toHaveLength(1);
    expect(fluidBodies(tiles, 'l')[0].members).toEqual(['a', 'b']);
    expect(checkConnections(c, tiles, byCoord).every((r) => r.ok)).toBe(true);
  });

  it('lava pools on different levels stay closed (no lava waterfall yet)', () => {
    const c = withTiles([
      { id: 'a', type: 'lava_pool', x: 0, z: 0, level: 1 },
      { id: 'b', type: 'lava_pool', x: 1, z: 0, level: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'a').fluid?.e?.state).toBe('refused');
    expect(at(tiles, 'a').fluid?.e?.reason).toBe('lava pools join only on one level');
    expect(fluidBodies(tiles, 'l')).toHaveLength(2);
  });

  it('lava never joins a pond beside it', () => {
    const c = withTiles([
      { id: 'lv', type: 'lava_pool', x: 0, z: 0, level: 0 },
      { id: 'pd', type: 'pond', x: 1, z: 0, level: 0 },
    ]);
    const { tiles } = resolveTiles(c);
    expect(at(tiles, 'lv').fluid?.e).toBeUndefined();
    expect(at(tiles, 'pd').fluid?.w).toBeUndefined();
    expect(fluidBodies(tiles, 'l')).toHaveLength(1);
    expect(fluidBodies(tiles, 'w')).toHaveLength(1);
  });
});
