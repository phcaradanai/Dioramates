/**
 * Spatial-integrity performance comparison: same habitats in baseline Studio (main) and current Studio, same
 * viewport, default scene camera preset, Present mode and sampling window, interleaved before/after per scene.
 *
 *   node tools/spatial/perf-compare.mjs --before=http://127.0.0.1:5201 --after=http://127.0.0.1:5199
 *        [--out=reports/spatial-integrity] [--sample-ms=5000] [--scenes=forest-glade,...]
 *
 * Writes performance-comparison.json and performance-comparison.md under <out>.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../content-io.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const beforeBase = arg('before', 'http://127.0.0.1:5201');
const afterBase = arg('after', 'http://127.0.0.1:5199');
const outRoot = path.resolve(ROOT, arg('out', 'reports/spatial-integrity'));
const sampleMs = Number(arg('sample-ms', '5000'));
const all = ['forest-glade', 'moonbell-springs', 'sakura-retreat', 'autumn-hollow', 'coral-lagoon', 'frostveil-village', 'sunbloom-desert'];
const scenes = arg('scenes', all.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function executable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    chromium.executablePath(),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1194', 'chrome-win', 'chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try { await fs.access(c); return c; } catch { /* next */ }
  }
  throw new Error('No Chromium/Chrome/Edge found; set CHROMIUM_PATH');
}

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const pct = (a, p) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))];
};
const r = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(d)));

async function measure(browser, base, id, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  const t0 = Date.now();
  try {
    await page.goto(`${base}/?scene=${encodeURIComponent(id)}#scene`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction((sid) => {
      const pb = window.pb;
      return !!(pb && pb.store?.content?.scene?.meta?.id === sid && pb.world && pb.vp?.canvas);
    }, id, { timeout: 90000 });
    const readyMs = Date.now() - t0;
    await sleep(3000);
    const cam = page.locator('.vp-toolbar select').nth(1);
    const defaultPreset = await page.evaluate(() => window.pb.store.content.environment.camera.default);
    const options = await cam.locator('option').evaluateAll((els) => els.map((e) => e.value));
    if (defaultPreset && options.includes(defaultPreset)) await cam.selectOption(defaultPreset);
    await sleep(800);
    const present = page.getByRole('button', { name: 'Present', exact: true });
    if (await present.count()) await present.click();
    await sleep(1000);
    const data = await page.evaluate(async (ms) => {
      const w = window.pb.world;
      const intervals = [];
      const samples = [];
      let last = performance.now();
      let nextSample = last + 250;
      const start = last;
      await new Promise((resolve) => {
        function tick(t) {
          intervals.push(t - last);
          last = t;
          if (t >= nextSample) {
            const s = w.stats;
            samples.push({ fps: s.fps, frameMs: s.frameMs, simMs: s.simMs, renderMs: s.renderMs, calls: s.calls, triangles: s.triangles, gpuMs: Number.isFinite(s.gpuMs) ? s.gpuMs : null });
            nextSample += 250;
          }
          if (t - start >= ms) { resolve(); return; }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
      const s = w.stats;
      return {
        intervals, samples,
        final: { fps: s.fps, frameMs: s.frameMs, simMs: s.simMs, renderMs: s.renderMs, calls: s.calls, triangles: s.triangles, gpuMs: Number.isFinite(s.gpuMs) ? s.gpuMs : null },
        info: {
          sceneId: window.pb.store.content.scene.meta.id,
          status: window.pb.store.content.scene.meta.status,
          tiles: window.pb.store.content.scene.tiles.length,
          props: w.props?.length ?? null,
        },
      };
    }, sampleMs);
    await page.keyboard.press('Escape').catch(() => {});
    const intervals = data.intervals.slice(1);
    const duration = intervals.reduce((a, b) => a + b, 0);
    const fps = mean(data.samples.map((s) => s.fps));
    const gpu = data.samples.map((s) => s.gpuMs).filter((v) => v !== null && Number.isFinite(v));
    return {
      readyMs,
      frames: intervals.length,
      durationMs: r(duration, 1),
      avgFps: r(intervals.length ? (intervals.length * 1000) / duration : null, 2),
      statsFps: r(fps, 2),
      frameMsMean: r(mean(intervals), 3),
      frameMsP50: r(pct(intervals, 0.5), 3),
      frameMsP95: r(pct(intervals, 0.95), 3),
      frameMsP99: r(pct(intervals, 0.99), 3),
      frameMsMax: r(Math.max(...intervals), 3),
      calls: r(mean(data.samples.map((s) => s.calls)), 1),
      triangles: r(mean(data.samples.map((s) => s.triangles)), 0),
      gpuMs: r(mean(gpu), 3),
      simMs: r(mean(data.samples.map((s) => s.simMs)), 3),
      renderMs: r(mean(data.samples.map((s) => s.renderMs)), 3),
      info: data.info,
    };
  } finally {
    await page.close().catch(() => {});
  }
}

const exe = await executable();
const browser = await chromium.launch({
  headless: true,
  executablePath: exe,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const report = {
  generatedAt: new Date().toISOString(),
  viewport: { width: 1280, height: 800 },
  sampleMs,
  browserVersion: browser.version(),
  beforeBase, afterBase,
  scenes: {},
  errors: [],
};
try {
  for (const id of scenes) {
    const errors = [];
    // Fresh pages, interleaved before/after so time drift affects both sides.
    const before = await measure(browser, beforeBase, id, errors);
    const after = await measure(browser, afterBase, id, errors);
    report.scenes[id] = { before, after, errors };
    if (errors.length) report.errors.push({ id, errors });
    console.log(`${id}: fps ${before.avgFps} -> ${after.avgFps}, calls ${before.calls} -> ${after.calls}, tris ${before.triangles} -> ${after.triangles}, props ${before.info.props} -> ${after.info.props}${errors.length ? ` (${errors.length} errors)` : ''}`);
  }
} finally {
  await browser.close();
}

await fs.mkdir(outRoot, { recursive: true });
await fs.writeFile(path.join(outRoot, 'performance-comparison.json'), JSON.stringify(report, null, 2) + '\n');

const delta = (a, b) => (a && b && a !== 0 ? Number((((b - a) / a) * 100).toFixed(1)) : null);
const rows = [];
for (const [id, v] of Object.entries(report.scenes)) {
  const b = v.before;
  const a = v.after;
  rows.push(`| ${id} | ${b.info.props} → ${a.info.props} | ${b.calls} → ${a.calls} (${delta(b.calls, a.calls) ?? 'n/a'}%) | ${b.triangles} → ${a.triangles} (${delta(b.triangles, a.triangles) ?? 'n/a'}%) | ${b.frameMsP50} → ${a.frameMsP50} | ${b.frameMsP95} → ${a.frameMsP95} | ${b.avgFps} → ${a.avgFps} | ${b.gpuMs ?? 'n/a'} → ${a.gpuMs ?? 'n/a'} | ${b.readyMs} → ${a.readyMs} |`);
}
const md = [
  '# Spatial integrity - performance comparison (baseline working scenes vs feat/spatial-integrity)',
  '',
  `Generated by \`node tools/spatial/perf-compare.mjs\` on ${report.generatedAt}.`,
  `Baseline: \`${beforeBase}\` (base main 0b8d0614, baseline worktree content). Current: \`${afterBase}\` (feat/spatial-integrity working tree).`,

  `Browser: Chromium ${report.browserVersion} (${exe}), headless, D3D11 ANGLE, 1280×800 DPR1.`,
  '',
  `Method: per scene, fresh pages are interleaved before/after. Same default scene camera preset (selected explicitly), Present mode, ${sampleMs} ms steady-state rAF sampling after ~4.8 s load/settle. Overlays, inspector and panels are not active in Present mode. \`rAF\` = real inter-frame interval; \`calls\` / \`triangles\` / \`GPU ms\` are means of \`PocketWorld.stats\` samples from the same run.`,
  '',
  '| habitat | props | draw calls | triangles | rAF p50 ms | rAF p95 ms | rAF avg fps | GPU ms | load ready ms |',
  '|---|---|---|---|---|---|---|---|---|',
  ...rows,
  '',
  '## Notes',
  '',
  '- Both servers run the same Studio viewport, renderer and scene pipeline; the current build adds placement validation only on scene load / edit / validation actions, not in the per-frame update loop.',
  '- The corrected scenes intentionally contain fewer crowded props and resized creature-use buildings/shelters; triangle/call differences therefore include the layout corrections, not only code changes.',
  '- Headless navigation/validation timings are reported separately in `summary-final.md` (current) and `NAVIGATION.md`; `performance-comparison.json` holds the raw per-scene numbers.',
  '',
].join('\n');
await fs.writeFile(path.join(outRoot, 'performance-comparison.md'), md);
console.log(`wrote performance-comparison.json / .md (${report.errors.length} scene error groups)`);
if (report.errors.length) process.exitCode = 1;
