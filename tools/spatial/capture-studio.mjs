/**
 * Spatial-integrity Studio evidence captures: one consistent clean (Present) frame per habitat from the default
 * camera and the top-down camera. Uses the real Studio shell, scene URL, camera select and Present button.
 *
 *   node tools/spatial/capture-studio.mjs --tag=before [--base=http://localhost:5173]
 *        [--scenes=forest-glade,moonbell-springs,...] [--out=reports/spatial-integrity]
 *
 * Existing files for the tag are overwritten. Screenshots are 1280x800 PNGs under <out>/<scene>/<tag>-<view>.png.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../content-io.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const base = arg('base', 'http://localhost:5173');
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
const report = { tag, base, viewport: { width: 1280, height: 800 }, scenes: {}, errors: [] };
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
    await sleep(4500);
    const info = await page.evaluate(() => ({
      sceneId: window.pb.store.content.scene.meta.id,
      status: window.pb.store.content.scene.meta.status,
      tiles: window.pb.store.content.scene.tiles.length,
      props: window.pb.world.props?.length ?? null,
    }));
    const dir = path.join(outRoot, id);
    await fs.mkdir(dir, { recursive: true });
    // `.vp-toolbar select` 0 is simulation speed; 1 is the scene camera preset select.
    const camSelect = page.locator('.vp-toolbar select').nth(1);
    const options = await camSelect.locator('option').evaluateAll((els) => els.map((e) => e.value));
    const defaultPreset = await page.evaluate(() => window.pb.store.content.environment.camera.default);
    const shots = {};
    for (const [view, preset] of [['default', defaultPreset], ['top', 'top']]) {
      if (preset && options.includes(preset)) {
        await camSelect.selectOption(preset);
        await sleep(2000);
      }
      await page.evaluate(() => new Promise((resolve) => { let n = 0; const tick = () => (++n >= 4 ? resolve() : requestAnimationFrame(tick)); requestAnimationFrame(tick); }));
      const present = page.getByRole('button', { name: 'Present', exact: true });
      if (await present.count()) await present.click();
      await sleep(2200);
      const file = path.join(dir, `${tag}-${view}.png`);
      await page.screenshot({ path: file });
      shots[view] = path.relative(ROOT, file).replaceAll('\\', '/');
      const exit = page.locator('.presentation-exit');
      if (await exit.count()) { await page.keyboard.press('Escape'); await sleep(800); }
    }
    report.scenes[id] = { ...info, options, shots, errors };
    if (errors.length) report.errors.push({ id, errors });
    console.log(`${id}: ${info.tiles} tiles, ${info.props} props, ${Object.values(shots).join(', ')}${errors.length ? ` (${errors.length} errors)` : ''}`);
    await page.close();
  }
} finally {
  await browser.close();
}
const reportPath = path.join(outRoot, `capture-${tag}.json`);
await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
console.log(`wrote ${path.relative(ROOT, reportPath)}`);
if (report.errors.length) process.exitCode = 1;
