/**
 * Localization performance A/B: same machine, alternating bounded real-Electron medium/active runs
 * of the pre-localization baseline build and the localized build, plus engine microbench and
 * bundle-size comparison. This is a short regression check, not a replacement for the full
 * `npm run perf:desktop` tier/phase soak matrix.
 *
 *   node tools/evidence/localization-perf.mjs [--baseline=<path-to-baseline-worktree>] [--seconds=5]
 *
 * Prerequisite: baseline worktree already built (`npm run build`); current `dist/` built.
 * Writes reports/production/localization/performance.json + updates microbench.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'reports', 'production', 'localization');
fs.mkdirSync(OUT, { recursive: true });
const arg = (name, fallback) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const SECONDS = Math.max(3, Number(arg('seconds', '5')) || 5);
const DEFAULT_BASELINE = path.resolve(ROOT, '..', 'Dioramates-l10n-baseline');
const BASELINE = path.resolve(arg('baseline', DEFAULT_BASELINE));
const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 2) => (Number.isFinite(n) ? +n.toFixed(d) : null);
const median = (arr) => {
  const a = arr.filter((x) => Number.isFinite(x)).slice().sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
};
const mean = (arr) => {
  const a = arr.filter((x) => Number.isFinite(x));
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
};

function dirSize(dir) {
  let bytes = 0;
  let files = 0;
  if (!fs.existsSync(dir)) return { bytes: 0, files: 0 };
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const st = fs.statSync(p);
        bytes += st.size;
        files++;
      }
    }
  };
  walk(dir);
  return { bytes, files };
}

function distSummary(root) {
  const dist = path.join(root, 'dist');
  const total = dirSize(dist);
  const assets = dirSize(path.join(dist, 'assets'));
  const fonts = dirSize(path.join(dist, 'fonts'));
  const js = fs.existsSync(path.join(dist, 'assets')) ? fs.readdirSync(path.join(dist, 'assets')).filter((f) => f.endsWith('.js')).map((f) => ({ file: f, bytes: fs.statSync(path.join(dist, 'assets', f)).size })) : [];
  return { total, assets, fonts, js };
}

const report = {
  kind: 'localization-performance',
  at: new Date().toISOString(),
  method: 'Bounded real-Electron selftest: --selftest=' + SECONDS + ' --tiers=medium --phases=active, isolated Low-integrity profile, --no-sandbox harness workaround; alternating baseline/localized rounds on the same machine. Not a soak or a release certification.',
  machine: { platform: process.platform, arch: process.arch, cpus: os.cpus().length, cpu: os.cpus()[0]?.model?.trim() ?? 'unknown', memGB: round(os.totalmem() / 2 ** 30, 1), node: process.version },
  baseline: { path: BASELINE, commit: null, dist: distSummary(BASELINE) },
  localized: { path: ROOT, dist: distSummary(ROOT) },
  runs: [],
  summary: {},
  uiNote: 'Localization runs only when UI copy renders or the language changes; it never runs in the rAF/render/simulation loop. The Electron selftest measures the whole shared game runtime with the overlay loaded.',
};
try {
  report.baseline.commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: BASELINE, encoding: 'utf8', windowsHide: true }).stdout.trim() || null;
} catch {
  /* optional metadata */
}
try {
  report.localized.commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).stdout.trim() || null;
} catch {
  /* optional metadata */
}

async function runOne(label, root, roundIndex) {
  const stage = path.join(os.tmpdir(), `pb-l10n-perf-${Date.now()}-${roundIndex}-${label}`);
  const profile = path.join(stage, 'profile');
  fs.mkdirSync(profile, { recursive: true });
  try {
    spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
    const outFile = path.join(OUT, `perf-${label}-r${roundIndex}.json`);
    const shots = path.join(stage, 'shots');
    const args = ['.', '--no-sandbox', `--selftest=${SECONDS}`, '--tiers=medium', '--phases=active', `--out=${outFile}`, `--shots=${shots}`];
    // The harness shell exports ELECTRON_RUN_AS_NODE=1 for Node-based tools; a directly spawned Electron binary
    // must not inherit it (otherwise it executes the main process as plain Node and cannot access app/electron APIs).
    const env = { ...process.env, PB_USER_DATA: profile };
    delete env.ELECTRON_RUN_AS_NODE;
    delete env.PB_IPC_DEBUG;
    const started = Date.now();
    const proc = spawnSync(ELECTRON, args, { cwd: root, env, encoding: 'utf8', timeout: Math.max(120000, (SECONDS + 90) * 1000), windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
    const elapsed = Date.now() - started;
    let data = null;
    try {
      data = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    } catch {
      data = null;
    }
    if (!data) {
      return { label, round: roundIndex, ok: false, exit: proc.status, elapsedMs: elapsed, error: (proc.stderr || proc.stdout || '').slice(-600) };
    }
    const rows = Array.isArray(data.results) ? data.results : [];
    const row = rows.find((r) => r.phase === 'active') ?? rows[0] ?? {};
    return {
      label, round: roundIndex, ok: proc.status === 0 && !!row, exit: proc.status, elapsedMs: elapsed,
      dataAt: data.at ?? null, type: data.kind ?? null,
      metrics: {
        fps: row.fps, frameMs: row.frameMs, frameP95Ms: row.frameP95Ms, frameP99Ms: row.frameP99Ms, frameMaxMs: row.frameMaxMs, frameP50Ms: row.frameP50Ms,
        gpuMs: row.gpuMs, calls: row.calls, triangles: row.triangles, heapMB: row.heapMB, cpuPercent: row.cpuPercent, memMB: row.memMB,
      },
      rawFile: path.relative(ROOT, outFile).replace(/\\/g, '/'),
    };
  } finally {
    await sleep(250);
    try {
      fs.rmSync(stage, { recursive: true, force: true });
    } catch {
      /* temp cleanup best effort */
    }
  }
}

const haveBaseline = fs.existsSync(path.join(BASELINE, 'dist')) && fs.existsSync(path.join(BASELINE, 'package.json'));
if (!haveBaseline) report.skipped = `baseline dist not found at ${BASELINE}; build the baseline worktree first`;
else {
  // Alternating A B / B A to reduce drift: baseline, localized, localized, baseline.
  const order = [['baseline', BASELINE], ['localized', ROOT], ['localized', ROOT], ['baseline', BASELINE]];
  for (const [label, root] of order) {
    // Keep pair numbers: runs are [A1,B1,B2,A2].
    const run = await runOne(label, root, label === 'baseline' ? (report.runs.filter((r) => r.label === 'baseline').length + 1) : report.runs.filter((r) => r.label === 'localized').length + 1);
    report.runs.push(run);
    console.log(`  ${label} round ${run.round}: ${run.ok ? `${round(run.metrics.fps)} fps, P95 ${round(run.metrics.frameP95Ms)} ms, GPU ${round(run.metrics.gpuMs)} ms, heap ${round(run.metrics.heapMB, 1)} MB` : `FAILED exit ${run.exit}`}`);
  }
  const metricKeys = ['fps', 'frameMs', 'frameP95Ms', 'frameP99Ms', 'frameMaxMs', 'frameP50Ms', 'gpuMs', 'calls', 'triangles', 'heapMB', 'cpuPercent', 'memMB'];
  const summarize = (label) => {
    const rows = report.runs.filter((r) => r.label === label && r.ok);
    const out = { n: rows.length };
    for (const k of metricKeys) out[k] = { median: round(median(rows.map((r) => r.metrics[k])), 2), mean: round(mean(rows.map((r) => r.metrics[k])), 2) };
    return out;
  };
  const base = summarize('baseline');
  const loc = summarize('localized');
  const delta = {};
  for (const k of metricKeys) {
    const a = base[k]?.median;
    const b = loc[k]?.median;
    delta[k] = Number.isFinite(a) && Number.isFinite(b) && a !== 0 ? round(((b - a) / Math.abs(a)) * 100, 2) : null;
  }
  report.summary = {
    baseline: base, localized: loc, localizedVsBaselinePercent: delta,
    bundle: {
      baselineTotalBytes: report.baseline.dist.total.bytes, localizedTotalBytes: report.localized.dist.total.bytes,
      deltaBytes: report.localized.dist.total.bytes - report.baseline.dist.total.bytes,
      baselineJsBytes: report.baseline.dist.js.reduce((s, f) => s + f.bytes, 0), localizedJsBytes: report.localized.dist.js.reduce((s, f) => s + f.bytes, 0),
      thaiFontBytes: report.localized.dist.fonts.bytes, baselineFontFiles: report.baseline.dist.fonts.files,
    },
  };
}
const file = path.join(OUT, 'performance.json');
fs.writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`localization performance → ${path.relative(ROOT, file)}`);
if (report.skipped) console.log(`  skipped: ${report.skipped}`);
else {
  console.log(`  baseline median: ${report.summary.baseline.fps?.median} fps, P95 ${report.summary.baseline.frameP95Ms?.median} ms, GPU ${report.summary.baseline.gpuMs?.median} ms, heap ${report.summary.baseline.heapMB?.median} MB`);
  console.log(`  localized median: ${report.summary.localized.fps?.median} fps, P95 ${report.summary.localized.frameP95Ms?.median} ms, GPU ${report.summary.localized.gpuMs?.median} ms, heap ${report.summary.localized.heapMB?.median} MB`);
  console.log(`  bundle delta: ${report.summary.bundle.deltaBytes} B (Thai font ${report.summary.bundle.thaiFontBytes} B)`);
}
