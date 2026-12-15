import { describe, expect, it } from 'vitest';
import { tile, units } from '../content/standards.json';
import { compositionSite, placeComposition, routeClearance, type Candidate } from '../src/production/compositionPlacement.ts';

const candidates: Candidate[] = ['random', 'symmetric', 'golden', 'asymmetric'];
// A fixed orthographic-ish projection keeps these tests independent of Three.js.
const project = (x: number, y: number, z: number): [number, number] => [0.5 + (x - z) * 0.09, 0.62 - y * 0.12 + (x + z) * 0.03];
const run = (candidate: Candidate, multi: boolean, seed = 7) =>
  placeComposition(compositionSite(tile.size, multi, units.creatureBodyWidth), { seed, candidate, multi, project, aspect: 460 / 430 });

describe('composition placement', () => {
  for (const candidate of candidates) for (const multi of [false, true]) {
    it(`${candidate}/${multi ? 'multi' : 'single'} is deterministic and obeys hard rules`, () => {
      const rules = compositionSite(tile.size, multi, units.creatureBodyWidth);
      const a = run(candidate, multi);
      expect(run(candidate, multi)).toEqual(a);
      expect(a.props.length).toBeGreaterThan(0);
      for (const [i, p] of a.props.entries()) {
        expect(p.x - p.radius).toBeGreaterThanOrEqual(rules.board.x0);
        expect(p.x + p.radius).toBeLessThanOrEqual(rules.board.x1);
        expect(p.z - p.radius).toBeGreaterThanOrEqual(rules.board.z0);
        expect(p.z + p.radius).toBeLessThanOrEqual(rules.board.z1);
        for (const q of a.props.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(p.radius + q.radius);
        for (const e of rules.exclusions) expect(Math.hypot(p.x - e.x, p.z - e.z)).toBeGreaterThanOrEqual(p.radius + e.radius);
      }
      // The visitor lane is at least one actual creature body wide.
      expect(routeClearance(rules, a.props)).toBeGreaterThanOrEqual(0);
    });
  }

  it('symmetric pairs mirror across the diagonal and place the lantern on it', () => {
    const { props } = run('symmetric', true);
    expect(props[0].kind).toBe('lantern');
    expect(props[0].x).toBeCloseTo(props[0].z);
    const rest = props.slice(1).filter((p) => p.kind !== 'lantern');
    for (const p of rest) {
      expect(rest.some((q) => q.kind === p.kind && Math.abs(q.x - p.z) < 1e-9 && Math.abs(q.z - p.x) < 1e-9)).toBe(true);
    }
  });

  it('seed changes the arrangement', () => {
    expect(run('asymmetric', true, 7).props).not.toEqual(run('asymmetric', true, 8).props);
  });
});
