/**
 * Studio capture + browser-error proof for Habitat 02 — Sakura Retreat.
 * Launches an isolated Vite server, drives the real Studio through ego-browser, and writes
 * day / nav-collider / scale / snow / rain screenshots + studio-report.json under reports/sakura-retreat/studio-shots/.
 * Usage: node tools/evidence/sakura-studio.mjs [--port 5181] [--out reports/sakura-retreat/studio-shots]
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const port = Number(arg('port', '5181'));
const base = `http://127.0.0.1:${port}`;
const outDir = resolve(arg('out', 'reports/sakura-retreat/studio-shots')).replaceAll('\\', '/');
mkdirSync(outDir, { recursive: true });

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
let viteLog = '';
vite.stdout.on('data', (d) => { viteLog += String(d); });
vite.stderr.on('data', (d) => { viteLog += String(d); });

async function waitForServer(url, timeoutMs = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Vite server did not start on ${url}`);
}

try {
  await waitForServer(`${base}/`);
  const script = `
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs/promises');
const dir = ${JSON.stringify(outDir)};
const task = await taskSpace('Sakura Retreat Studio Preview');
const page = task.page('p1');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await page.cdp('Log.enable');
  await page.cdp('Runtime.enable');
  try { await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false }); } catch {}
  await page.goto(${JSON.stringify(`${base}/?scene=sakura-retreat#scene`)});
  await page.waitForSelector('#diag-nav', { timeout: 30000 });
  await sleep(3000);
  await page.screenshot({ path: dir + '/studio-sakura-day.png' });
  // Multi-angle Studio captures for geometry/occlusion review (same live world, same lighting).
  for (const view of ['front', 'side', 'top']) {
    await page.evaluate((view) => {
      const sel = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === view));
      if (sel) { sel.value = view; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }, view);
    await sleep(900);
    await page.screenshot({ path: dir + '/studio-sakura-' + view + '.png' });
  }
  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /\\bFit\\b/i.test(x.textContent || '')); if (b) b.click(); });
  await sleep(700);

  // Nav + collider overlays for visual physics/navigation evidence.
  await page.evaluate(() => {
    for (const id of ['diag-nav', 'diag-colliders']) { const el = document.querySelector('#' + id); if (el && !el.checked) el.click(); }
  });
  await sleep(900);
  await page.screenshot({ path: dir + '/studio-sakura-nav-colliders.png' });

  // Scale reference mode (175 cm human + 1 m grid).
  await page.evaluate(() => {
    for (const id of ['diag-nav', 'diag-colliders']) { const el = document.querySelector('#' + id); if (el && el.checked) el.click(); }
    const btn = [...document.querySelectorAll('button')].find((b) => /\\bScale\\b/i.test(b.textContent || ''));
    if (btn) btn.click();
  });
  await sleep(1100);
  await page.screenshot({ path: dir + '/studio-sakura-scale.png' });

  // Weather & season previews on the same scene/objects/lighting.
  const setPreview = async (mode, season) => page.evaluate(([m, s]) => {
    const selects = [...document.querySelectorAll('select')];
    for (const sel of selects) {
      const opts = [...sel.options].map((o) => o.value);
      if (opts.includes('snow') && opts.includes('rain')) { sel.value = m; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      if (opts.includes('winter') && opts.includes('spring')) { sel.value = s; sel.dispatchEvent(new Event('change', { bubbles: true })); }
    }
  }, [mode, season]);
  const clickRail = async (label) => page.evaluate((label) => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim().includes(label));
    if (b) b.click();
  }, label);

  await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /\\bScale\\b/i.test(x.textContent || '')); if (b) b.click(); });
  await clickRail('Weather & Surfaces');
  await sleep(1000);
  const weatherControls = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => ({ value: s.value, options: [...s.options].map((o) => o.value) })));
  await setPreview('snow', 'winter');
  await sleep(6500);
  await page.screenshot({ path: dir + '/studio-sakura-snow.png' });
  const weatherState = await page.evaluate(() => document.body.innerText.split('\\n').filter((l) => /rain |snow |season|Winter|winter/i.test(l)).slice(0, 8));

  await setPreview('rain', 'spring');
  await sleep(4500);
  await page.screenshot({ path: dir + '/studio-sakura-rain.png' });
  await setPreview('clear', 'spring');
  await sleep(2000);

  const events = await page.events();
  const errs = (Array.isArray(events) ? events : events.events ?? []).filter(
    (e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error')
  );
  const info = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    sceneHeaders: [...document.querySelectorAll('select')].map((s) => s.value).slice(0, 12),
    canvas: [...document.querySelectorAll('canvas')].map((c) => ({ width: c.width, height: c.height, css: [c.clientWidth, c.clientHeight] })),
    statusText: document.body.innerText.split('\\n').filter((l) => /fps|tri|draw|calls|MB|Sakura/i.test(l)).slice(0, 14),
  }));
  await fs.writeFile(dir + '/studio-report.json', JSON.stringify({ generatedAt: new Date().toISOString(), url: ${JSON.stringify(`${base}/?scene=sakura-retreat#scene`)}, browserErrors: errs, info, weatherControls, weatherState }, null, 2) + '\\n');
  console.log(JSON.stringify({ ok: errs.length === 0, browserErrors: errs.length, dir, info, weatherControls, weatherState }));
  assert.equal(errs.length, 0, 'Studio reported console/runtime errors');
} finally {
  await task.finish({ keep: [] });
}
`;
  const res = spawnSync('ego-browser', ['nodejs'], { input: script, stdio: ['pipe', 'inherit', 'inherit'], timeout: 120000, windowsHide: true });
  if (res.error) throw res.error;
  process.exitCode = res.status ?? 1;
} catch (e) {
  console.error(String(e));
  console.error(viteLog.slice(-1500));
  process.exitCode = 1;
} finally {
  vite.kill();
}
