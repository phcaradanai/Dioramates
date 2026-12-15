/**
 * perf-compare: put two sets of desktop self-test reports side by side.
 *
 *   node tools/perf-compare.ts --a base-1.json,base-2.json --b now-1.json,now-2.json \
 *        [--label-a "Milestone 01"] [--label-b "Milestone 02"] [--out reports/m02/perf-comparison.md]
 *
 * Each file is a reports/perf-desktop.json (`npm run perf:desktop`). With several files per side the MEDIAN of each
 * metric is used, so one noisy run cannot decide a comparison. Run the two sides alternately, on an idle machine, with
 * the Studio closed: the numbers move by tens of percent with whatever else is using the GPU (Technique:
 * `alternating-ab-desktop-perf`). Pure functions are exported for the tests; the CLI only reads, prints and writes.
 */
import fs from 'node:fs';

export interface PerfRow {
  tier: string;
  phase: string;
  [metric: string]: unknown;
}
export interface PerfReport {
  at?: string;
  results: PerfRow[];
}

export const METRICS: { key: string; label: string; digits: number; scale?: number; lowerIsBetter: boolean }[] = [
  { key: 'fps', label: 'fps', digits: 1, lowerIsBetter: false },
  { key: 'frameMs', label: 'frame ms', digits: 2, lowerIsBetter: true },
  { key: 'frameP95Ms', label: 'p95 ms', digits: 2, lowerIsBetter: true },
  { key: 'frameMaxMs', label: 'worst ms', digits: 1, lowerIsBetter: true },
  { key: 'gpuMs', label: 'GPU ms', digits: 2, lowerIsBetter: true },
  { key: 'gpuMaxMs', label: 'GPU worst ms', digits: 1, lowerIsBetter: true },
  { key: 'renderMs', label: 'render ms', digits: 2, lowerIsBetter: true },
  { key: 'simMs', label: 'sim ms', digits: 2, lowerIsBetter: true },
  { key: 'calls', label: 'draw calls', digits: 0, lowerIsBetter: true },
  { key: 'triangles', label: 'triangles (k)', digits: 0, scale: 1 / 1000, lowerIsBetter: true },
  { key: 'cpuPercent', label: 'CPU % (1 core)', digits: 2, lowerIsBetter: true },
  { key: 'memMB', label: 'memory MB', digits: 0, lowerIsBetter: true },
  { key: 'heapMB', label: 'JS heap MB', digits: 1, lowerIsBetter: true },
];

export function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** The median of one metric over several runs of the same tier/phase; NaN if no run has it. */
export function medianOf(runs: PerfReport[], tier: string, phase: string, key: string): number {
  const xs: number[] = [];
  for (const r of runs) {
    const row = r.results.find((x) => x.tier === tier && x.phase === phase);
    const v = row?.[key];
    if (typeof v === 'number' && Number.isFinite(v)) xs.push(v);
  }
  return median(xs);
}

const fmt = (v: number, digits: number, scale = 1) => (Number.isFinite(v) ? (v * scale).toFixed(digits) : '–');
const delta = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && a !== 0 ? `${b >= a ? '+' : '−'}${Math.abs(((b - a) / a) * 100).toFixed(0)}%` : '');

/** A markdown comparison: one table per phase, a row per tier, a column per metric, "a → b (Δ%)" in each cell. */
export function compare(a: PerfReport[], b: PerfReport[], labelA: string, labelB: string, metrics = METRICS): string {
  const tiers = [...new Set(a.flatMap((r) => r.results.map((x) => x.tier)))];
  const phases = [...new Set(a.flatMap((r) => r.results.map((x) => x.phase)))];
  const have = metrics.filter((m) => [...a, ...b].some((r) => r.results.some((x) => typeof x[m.key] === 'number')));
  const out: string[] = [];
  out.push(`**${labelA}** (${a.length} run${a.length === 1 ? '' : 's'}) → **${labelB}** (${b.length} run${b.length === 1 ? '' : 's'}); the median of the runs on each side; Δ = change from ${labelA} to ${labelB}.`, '');
  for (const phase of phases) {
    out.push(`#### ${phase}`, '', `| tier | ${have.map((m) => m.label).join(' | ')} |`, `|---|${have.map(() => '---').join('|')}|`);
    for (const tier of tiers) {
      const cells = have.map((m) => {
        const va = medianOf(a, tier, phase, m.key), vb = medianOf(b, tier, phase, m.key);
        if (!Number.isFinite(va) && !Number.isFinite(vb)) return '–';
        const d = delta(va, vb);
        return `${fmt(va, m.digits, m.scale)} → ${fmt(vb, m.digits, m.scale)}${d ? ` (${d})` : ''}`;
      });
      out.push(`| ${tier} | ${cells.join(' | ')} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/perf-compare.ts')) {
  const load = (list: string | undefined) => (list ?? '').split(',').filter(Boolean).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')) as PerfReport);
  const a = load(arg('a')), b = load(arg('b'));
  if (!a.length || !b.length) {
    console.error('usage: node tools/perf-compare.ts --a a1.json,a2.json --b b1.json,b2.json [--label-a "..."] [--label-b "..."] [--out file.md]');
    process.exit(2);
  }
  const md = compare(a, b, arg('label-a') ?? 'A', arg('label-b') ?? 'B');
  const out = arg('out');
  if (out) {
    fs.mkdirSync(out.replace(/[\\/][^\\/]*$/, '') || '.', { recursive: true });
    fs.writeFileSync(out, md + '\n');
    console.log(`wrote ${out}`);
  } else console.log(md);
}
