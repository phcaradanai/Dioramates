import { describe, expect, it } from 'vitest';
import {
  checkConnections,
  compatSet,
  edgeMismatches,
  edgesOf,
  resolveSlots,
  resolveTiles,
  rotateCells,
  rotateLocal,
  validateTileType,
  waterRect,
} from '../src/core/tiles.ts';
import type { Content } from '../src/core/schema.ts';
import { fresh, loadContent, withTiles } from './helpers.ts';

const GRID = ['abc', 'def', 'ghi'];

function connections(c: Content) {
  const { tiles, byCoord } = resolveTiles(c);
  return checkConnections(c, tiles, byCoord);
}

describe('rotation', () => {
  it('turns a grid a quarter turn clockwise', () => {
    expect(rotateCells(['ab', 'cd'], 1)).toEqual(['ca', 'db']);
    expect(rotateCells(GRID, 1)).toEqual(['gda', 'heb', 'ifc']);
  });

  it('four turns are the identity and turn counts wrap, for every tile type', () => {
    for (const [id, t] of Object.entries(loadContent().tiles.types)) {
      expect(rotateCells(t.cells, 4), id).toEqual(t.cells);
      expect(rotateCells(t.cells, -1), id).toEqual(rotateCells(t.cells, 3));
      expect(rotateCells(t.cells, 5), id).toEqual(rotateCells(t.cells, 1));
      expect(rotateCells(rotateCells(t.cells, 1), 3), id).toEqual(t.cells);
    }
  });

  it('rotates tile-local points the same way (clockwise seen from above)', () => {
    const near = (a: [number, number], b: [number, number]) => {
      expect(a[0]).toBeCloseTo(b[0]);
      expect(a[1]).toBeCloseTo(b[1]);
    };
    near(rotateLocal(1, 0, 1), [0, 1]); // east -> south
    near(rotateLocal(1, 0, 2), [-1, 0]);
    near(rotateLocal(1, 0, 3), [0, -1]);
    near(rotateLocal(0.3, -0.7, 4), [0.3, -0.7]);
    near(rotateLocal(0.3, -0.7, -1), rotateLocal(0.3, -0.7, 3));
  });
});

describe('edges', () => {
  it('are read clockwise around the tile', () => {
    expect(edgesOf(GRID)).toEqual({ n: 'abc', e: 'cfi', s: 'ihg', w: 'gda' });
  });

  it('move one side round when the tile turns a quarter clockwise', () => {
    for (const [id, t] of Object.entries(loadContent().tiles.types)) {
      const o = edgesOf(t.cells);
      expect(edgesOf(rotateCells(t.cells, 1)), id).toEqual({ n: o.w, e: o.n, s: o.e, w: o.s });
    }
  });
});

describe('edge compatibility', () => {
  const compat = compatSet(loadContent().tiles);

  it('is symmetric', () => {
    expect(compat.has('gs') && compat.has('sg')).toBe(true);
  });

  it('compares facing edges with one of them reversed', () => {
    expect(edgeMismatches('ggpg', 'gpgg', compat)).toEqual([]);
    expect(edgeMismatches('ggpg', 'ggpg', compat)).toEqual([1, 2]);
    expect(edgeMismatches('gggg', 'wwww', compat)).toEqual([0, 1, 2, 3]);
  });
});

describe('the tile library', () => {
  it('is valid in all four rotations', () => {
    const c = loadContent();
    for (const [id, t] of Object.entries(c.tiles.types))
      for (let rot = 0; rot < 4; rot++) expect(validateTileType(`${id}@${rot}`, rotateCells(t.cells, rot), c), `${id} rot ${rot}`).toEqual([]);
  });

  it('rejects tiles that break the standard', () => {
    const c = loadContent();
    const problems = (cells: string[]) => validateTileType('t', cells, c).join('\n');
    expect(problems(['ggg', 'ggg', 'ggg'])).toMatch(/expected 4 rows/);
    expect(problems(['gggg', 'gxgg', 'gggg', 'gggg'])).toMatch(/unknown surface code "x"/);
    expect(problems(['wggg', 'gggg', 'gggg', 'gggg'])).toMatch(/touches the tile border/);
    expect(problems(['gggg', 'gwwg', 'gwgg', 'gggg'])).toMatch(/not a rectangle/);
    expect(problems(['gggg', 'gwwg', 'gwwg', 'gggg'])).toBe('');
  });

  it('finds the water rectangle', () => {
    expect(waterRect(['gggg', 'gwwg', 'gwwg', 'gggg'])).toEqual({ c0: 1, r0: 1, c1: 2, r1: 2 });
    expect(waterRect(['gggg', 'gggg', 'gggg', 'gggg'])).toBeNull();
  });
});

describe('connections', () => {
  it('have no broken seam in the shipped scene', () => {
    const c = loadContent();
    const { tiles, byCoord, issues } = resolveTiles(c);
    expect(issues).toEqual([]);
    expect(tiles).toHaveLength(c.scene.tiles.length);
    const reports = checkConnections(c, tiles, byCoord);
    expect(reports.length).toBeGreaterThan(0);
    expect(reports.filter((r) => !r.ok)).toEqual([]);
  });

  it('are judged by the edges that really face each other, for every type in every rotation', () => {
    const compat = compatSet(loadContent().tiles);
    let mismatched = 0;
    for (const [type, def] of Object.entries(loadContent().tiles.types)) {
      for (let rot = 0; rot < 4; rot++) {
        const west = edgesOf(rotateCells(def.cells, rot)).w;
        const expectOk = [...west].every((ch) => compat.has('g' + ch));
        const [report] = connections(withTiles([{ type: 'meadow' }, { type, rot }]));
        expect(report.ok, `${type} rot ${rot} next to a meadow`).toBe(expectOk);
        if (!expectOk) {
          mismatched++;
          expect(report.reason).toMatch(/surface mismatch/);
          expect(report.mismatches.length).toBeGreaterThan(0);
        }
      }
    }
    expect(mismatched, 'the library should contain seams that do not match, or this test proves nothing').toBeGreaterThan(0);
  });

  it('allow a small step between ground tiles and reject a big one', () => {
    const max = loadContent().standards.tile.maxStepLevels;
    expect(connections(withTiles([{}, { level: max }]))[0]).toMatchObject({ ok: true, levelDiff: max });
    const bad = connections(withTiles([{}, { level: max + 1 }]))[0];
    expect(bad.ok).toBe(false);
    expect(bad.reason).toMatch(/exceeds maxStepLevels/);
  });

  it('are only checked between tiles that touch along an edge', () => {
    expect(connections(withTiles([{ x: 0, z: 0 }, { x: 1, z: 1 }]))).toEqual([]);
    expect(connections(withTiles([{ x: 0 }, { x: 5 }]))).toEqual([]);
  });
});

describe('resolving a scene', () => {
  it('reports overlaps, unknown types and levels outside the standard', () => {
    const c = withTiles([{ id: 'a', x: 0 }, { id: 'b', x: 0 }, { id: 'c', type: 'nope', x: 3 }, { id: 'd', x: 4, level: 99 }]);
    const issues = resolveTiles(c).issues.join('\n');
    expect(issues).toMatch(/tile b: overlaps a/);
    expect(issues).toMatch(/tile c: unknown type "nope"/);
    expect(issues).toMatch(/tile d: level 99 outside/);
  });

  it('places an object by adding its fine offset to the slot BEFORE rotating with the tile, and turns it with the tile', () => {
    const c0 = loadContent();
    const [slotId, anchor] = Object.entries(c0.standards.tile.slots)[0];
    // Use a procedural object with no placement anchor so this test isolates the slot offset/rotation contract.
    const objectId = Object.keys(c0.objects.objects).find((k) => !c0.objects.objects[k].onWater && !c0.objects.objects[k].placement)!;
    const { size, levelHeight } = c0.standards.tile;
    for (let rot = 0; rot < 4; rot++) {
      const c = withTiles([{ x: 2, z: -1, level: 1, rot, slots: { [slotId]: { object: objectId, offset: [0.1, 0.2], rot: 30 } } }]);
      const { slots, issues } = resolveSlots(c, resolveTiles(c).tiles);
      expect(issues).toEqual([]);
      const [rx, rz] = rotateLocal(anchor[0] + 0.1, anchor[1] + 0.2, rot);
      expect(slots[0].pos[0]).toBeCloseTo(2 * size + rx);
      expect(slots[0].pos[1]).toBeCloseTo(levelHeight);
      expect(slots[0].pos[2]).toBeCloseTo(-1 * size + rz);
      expect(slots[0].yaw).toBeCloseTo((-rot * Math.PI) / 2 + (30 * Math.PI) / 180);
    }
  });

  it('reports unknown slots, objects and variants instead of guessing', () => {
    const objectId = Object.keys(loadContent().objects.objects)[0];
    const c = withTiles([{ slots: { zz: { object: objectId }, c: { object: 'nope' }, n: { object: objectId, variant: 'nope' } } }]);
    const issues = resolveSlots(c, resolveTiles(c).tiles).issues.join('\n');
    expect(issues).toMatch(/unknown slot "zz"/);
    expect(issues).toMatch(/unknown object "nope"/);
    expect(issues).toMatch(/has no variant "nope"/);
  });

  it('leaves its input alone', () => {
    const c = fresh();
    const before = JSON.stringify(c);
    resolveSlots(c, resolveTiles(c).tiles);
    expect(JSON.stringify(c)).toBe(before);
  });
});
