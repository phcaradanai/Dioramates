/**
 * Spatial-integrity render performance: records the real Studio PocketWorld render cost (rAF fps/frame time and
 * renderer.info calls/triangles) for every registered habitat at one fixed viewport, camera and quality setting.
 * Run the same script against the baseline server and the current server with identical flags to compare.
 *
 *   node tools/spatial/render-perf.mjs --base=http://127.0.0.1:5201 --tag=before
 *   node tools/spatial/render-perf.mjs --base=http://127.0.0.1:5199 --tag=after
 *
 * Writes reports/spatial-integrity/render-<tag>.json and prints a compact summary.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../content-io.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const base = arg('base', 'http://127.0.0.1:5199');
const tag = arg('tag', 'after');
const outRoot = path.resolve(ROOT, arg('out', 'reports/spatial-integrity'));
const all = ['forest-glade', 'moonbell-springs', 'sakura-retreat', 'autumn-hollow', 'coral-lagoon', 'frostveil-village', 'sunbloom-desert'];
const scenes = arg('scenes', all.join(',')).split(',').map((s) => s.trim()).filter(Boolean);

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({
  headless: true,
  executablePath: await executable(),
  args: process.env.PB_SWIFTSHADER
    ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const report = { tag, base, viewport: { width: 1280, height: 800 }, settings: 'Studio defaults, 1280x800 DPR1, default scene camera, 3s settle + two 3s rAF windows', scenes: {}, errors: [] };
try {
  for (const id of scenes) {
    const page = await browser.newPage({ viewport: report.viewport, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    await page.goto(`${base}/?scene=${encodeURIComponent(id)}#scene`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction((sid) => {
      const pb = window.pb;
      return !!(pb && pb.store?.content?.scene?.meta?.id === sid && pb.world && pb.vp?.canvas);
    }, id, { timeout: 90000 });
    await sleep(3000);
    // Keep the authored default scene camera (the Studio loads it by default); do not touch any overlay/preset.
    const windows = [];
    for (let w = 0; w < 2; w++) {
      windows.push(await page.evaluate(async () => {
        const pb = window.pb;
        const world = pb.world;
        const start = performance.now();
        let frames = 0;
        let last = performance.now();
        const spans = [];
        await new Promise((resolve) => {
          const tick = (t) => {
            frames++;
            spans.push(t - last);
            last = t;
            if (t - start < 3000) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        const durationSec = (performance.now() - start) / 1000;
        spans.sort((a, b) => a - b);
        const q = (f) => spans[Math.min(spans.length - 1, Math.floor(spans.length * f))] ?? 0;
        const info = world.info();
        const probe = world.runtimeProbe();
        return {
          fps: frames / durationSec,
          frames,
          durationSec,
          frameMsP50: q(0.5),
          frameMsP95: q(0.95),
          frameMsP99: q(0.99),
          calls: info.calls,
          triangles: info.triangles,
          props: info.props,
          tiles: info.tiles,
          walkable: info.walkable,
          pois: info.pois,
          geometries: info.geometries,
          textures: info.textures,
          programs: probe.renderer?.programs ?? info.programs,
          gpuMs: probe.renderer?.gpuMs ?? null,
          pixelRatio: probe.renderer?.pixelRatio ?? null,
          sceneStatus: pb.store.content.scene.meta.status,
          sceneId: pb.store.content.scene.meta.id,
          canvas: { width: world.canvas.width, height: world.canvas.height },
          renderBreakdownTotal: probe.renderBreakdown?.total ?? null,
          adaptive: probe.adaptive ?? null,
        };
      }));
    }
    const avg = (f) => windows.reduce((s, w) => s + f(w), 0) / windows.length;
    const min = (f) => Math.min(...windows.map(f));
    const summary = {
      fps: +avg((w) => w.fps).toFixed(2),
      frameMsP50: +avg((w) => w.frameMsP50).toFixed(3),
      frameMsP95: +avg((w) => w.frameMsP95).toFixed(3),
      frameMsP99: +avg((w) => w.frameMsP99).toFixed(3),
      calls: Math.round(avg((w) => w.calls)),
      callsMin: min((w) => w.calls),
      triangles: Math.round(avg((w) => w.triangles)),
      trianglesMin: min((w) => w.triangles),
      props: Math.round(avg((w) => w.props)),
      tiles: windows[0].tiles,
      walkable: windows[0].walkable,
      pois: windows[0].pois,
      geometries: windows[0].geometries,
      textures: windows[0].textures,
      programs: windows[0].programs,
      gpuMs: windows[0].gpuMs,
      pixelRatio: windows[0].pixelRatio,
      sceneStatus: windows[0].sceneStatus,
      canvas: windows[0].canvas,
      renderBreakdownTotal: windows[0].renderBreakdownTotal,
      windows,
    };
    report.scenes[id] = { summary, errors };
    if (errors.length) report.errors.push({ id, errors });
    console.log(`${id}: ${summary.fps} fps, p50 ${summary.frameMsP50} ms, p95 ${summary.frameMsP95} ms, ${summary.calls} calls, ${summary.triangles} tris, ${summary.props} props${errors.length ? ` (${errors.length} errors)` : ''}`);
    await page.close();
  }
} finally {
  await browser.close();
}
const reportPath = path.join(outRoot, `render-${tag}.json`);
await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(`wrote ${path.relative(ROOT, reportPath)}`);
if (report.errors.length) process.exitCode = 1;
