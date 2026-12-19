import { describe, expect, it } from 'vitest';
import { findPlots } from '../src/core/plots.ts';

const block = (c0: number, r0: number, w: number, h: number) => Array.from({ length: w * h }, (_, i) => ({ col: c0 + (i % w), row: r0 + Math.floor(i / w) }));

describe('findPlots', () => {
  it('finds one plot in a 3x3 block, regardless of position (negative coordinates included)', () => {
    expect(findPlots(block(0, 0, 3, 3), 3).plots).toEqual([{ col: 0, row: 0, side: 3 }]);
    expect(findPlots(block(-2, 5, 3, 3), 3).plots).toEqual([{ col: -2, row: 5, side: 3 }]);
  });
  it('counts disjoint plots and never shares a tile between two', () => {
    const r = findPlots(block(0, 0, 6, 6), 3);
    expect(r.plots).toHaveLength(4);
    expect(r.tilesInPlots).toBe(36);
    expect(findPlots(block(0, 0, 4, 3), 3).plots).toHaveLength(1); // 4x3 holds one plot, not two overlapping
  });
  it('an incomplete block is not a plot, and reports how close the best window is', () => {
    const cells = block(0, 0, 3, 3).filter((c) => !(c.col === 1 && c.row === 1));
    const r = findPlots(cells, 3);
    expect(r.plots).toHaveLength(0);
    expect(r.nextBest).toMatchObject({ have: 8, need: 9 });
  });
  it('reports the best unfinished window beside a finished plot', () => {
    const r = findPlots([...block(0, 0, 3, 3), ...block(3, 0, 2, 3)], 3);
    expect(r.plots).toHaveLength(1);
    expect(r.nextBest).toMatchObject({ have: 6, need: 9 });
  });
  it('is deterministic for any input order and tolerates empty or invalid input', () => {
    const cells = block(0, 0, 6, 3);
    expect(findPlots([...cells].reverse(), 3)).toEqual(findPlots(cells, 3));
    expect(findPlots([], 3).plots).toEqual([]);
    expect(findPlots(cells, 0).plots).toEqual([]);
  });
});
