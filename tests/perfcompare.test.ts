/**
 * perf-compare (tools/perf-compare.ts): the pure comparison of desktop self-test reports.
 * The point of the tool is that a comparison is made from the MEDIAN of alternating runs, never from one run.
 */
import { describe, expect, it } from 'vitest';
import { compare, median, medianOf, type PerfReport } from '../tools/perf-compare.ts';

const run = (frameMs: number, extra: Record<string, number> = {}): PerfReport => ({
  results: [
    { tier: 'medium', phase: 'active', fps: 60, frameMs, triangles: 1_000_000, ...extra },
    { tier: 'eco', phase: 'active', fps: 30, frameMs: frameMs / 2, triangles: 500_000, ...extra },
  ],
});

describe('median', () => {
  it('takes the middle of an odd list and the mean of the middle two of an even list', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([7])).toBe(7);
  });
  it('is NaN for nothing at all, so a missing metric is shown as a dash and never as zero', () => {
    expect(Number.isNaN(median([]))).toBe(true);
  });
});

describe('medianOf', () => {
  it('reads one tier and phase out of several runs and skips runs that lack the metric', () => {
    const runs = [run(4), run(6), { results: [{ tier: 'medium', phase: 'active' }] } as PerfReport];
    expect(medianOf(runs, 'medium', 'active', 'frameMs')).toBe(5); // 4 and 6; the run without frameMs is ignored
    expect(Number.isNaN(medianOf(runs, 'medium', 'idle', 'frameMs'))).toBe(true);
    expect(Number.isNaN(medianOf(runs, 'high', 'active', 'frameMs'))).toBe(true);
  });
});

describe('compare', () => {
  it('prints "before → after (change)" per tier, scaled and rounded per metric', () => {
    const md = compare([run(4)], [run(5, { triangles: 1_100_000 })], 'M01', 'M02');
    expect(md).toContain('4.00 → 5.00 (+25%)');
    expect(md).toContain('1000 → 1100 (+10%)'); // triangles are shown in thousands
    expect(md).toContain('| medium |');
    expect(md).toContain('| eco |');
    expect(md).toContain('#### active');
  });

  it('decides from the median of the runs, so one noisy run on a side cannot flip it', () => {
    const noisy = [run(4), run(4.2), run(40)];
    const md = compare(noisy, [run(4.4)], 'A', 'B');
    expect(md).toContain('4.20 → 4.40 (+5%)');
    expect(md).toContain('(3 runs)');
    expect(md).toContain('(1 run)');
  });

  it('names a reduction with a minus sign and leaves out metrics neither side measured', () => {
    const md = compare([run(5)], [run(4)], 'A', 'B');
    expect(md).toContain('5.00 → 4.00 (−20%)');
    expect(md).not.toContain('CPU % (1 core)'); // no cpuPercent in either report
    expect(md).not.toContain('worst ms');
  });
});
