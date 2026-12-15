#!/usr/bin/env node
/**
 * Real-Studio evidence for the World Scalability Lab (Studio → World Lab).
 * Drives the actual UI buttons on an isolated Vite server, sends real pointer drag/wheel input through CDP to the
 * shared viewport canvas, reads live PocketWorld probes (camera, chunks, LOD, simulation, GPU estimate), saves PNGs
 * plus a machine-readable report, clicks the Lab's Export benchmark JSON and captures the export payload.
 *
 * Usage: node tools/evidence/world-lab-studio.mjs [--port 5188] [--out reports/world-scalability/studio] [--settle 4]
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const port = Number(arg('port', '5188'));
const settle = Number(arg('settle', '4'));
const base = `http://127.0.0.1:${port}`;
const outDir = resolve(arg('out', 'reports/world-scalability/studio')).replaceAll('\\', '/');
mkdirSync(outDir, { recursive: true });
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let viteLog = '';
vite.stdout.on('data', (d) => { viteLog += String(d); });
vite.stderr.on('data', (d) => { viteLog += String(d); });
async function waitForServer(url, timeoutMs = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) { try { const r = await fetch(url); if (r.ok) return; } catch {} await new Promise((r) => setTimeout(r, 250)); }
  throw new Error(`Vite did not start on ${url}`);
}

const inner = `
const fs = await import('node:fs/promises');
const dir = ${JSON.stringify(outDir)};
const base = ${JSON.stringify(base)};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const task = await taskSpace('World Scalability Lab studio evidence');
const page = task.page('p1');
const report = { kind: 'world-scalability-lab-studio', at: new Date().toISOString(), base, steps: [], shots: [], notes: [] };
const shot = async (name) => { const file = dir + '/' + name + '.png'; await page.screenshot({ path: file }); report.shots.push(name + '.png'); return file; };
const probe = () => page.evaluate(() => {
  const w = window.pb?.world; if (!w) return null;
  const p = w.runtimeProbe();
  return { ...p, overlayCanvas: !!document.querySelector('.world-lab-overlay'), labVisible: !!document.querySelector('.world-lab'), worldContentId: w.content?.scene?.meta?.id ?? null, tier: w.tierId, agents: w.agents.map(a => ({ id: a.id, name: a.name, level: a.simLevel, pos: [+a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2)] })) };
});
const clickText = async (text, scope = '.world-lab button') => {
  const r = await page.evaluate(({ text, scope }) => {
    const all = [...document.querySelectorAll(scope)];
    const b = all.find((x) => (x.textContent || '').trim() === text) || all.find((x) => (x.textContent || '').trim().includes(text));
    if (!b) return { ok: false, texts: all.map((x) => (x.textContent || '').trim()).slice(0, 60) };
    b.click(); return { ok: true, clicked: (b.textContent || '').trim() };
  }, { text, scope });
  if (!r.ok) report.notes.push('clickText miss: ' + text + ' ' + JSON.stringify(r.texts));
  return r;
};
const step = async (name, extra = {}) => {
  const s = await probe();
  const row = { name, at: new Date().toISOString(), probe: s, ...extra };
  report.steps.push(row);
  const cam = s?.camera, ad = s?.adaptive;
  console.log('STEP ' + name + ' :: ' + JSON.stringify({ profile: cam?.profile, visTiles: cam?.visibleTiles, target: cam?.target?.map(v => +v.toFixed(2)), viewH: cam?.viewHeight ? +cam.viewHeight.toFixed(2) : null, yaw: cam?.yawDeg, pitch: cam?.pitchDeg, follow: cam?.followId, visible: ad?.visibleChunks, total: ad?.totalChunks, lod0: ad?.lod0, lod1: ad?.lod1, lod2: ad?.lod2, sim: ad?.simulation, agents: s?.workload?.aiIntervals?.map(a => a.level + ':' + a.aiInterval), calls: s?.renderer?.calls, tris: s?.renderer?.triangles, fps: s?.renderer?.fps, frameMs: s?.renderer?.frameMs, tier: s?.tier, world: s?.world }));
  return s;
};
try {
  await page.cdp('Log.enable'); await page.cdp('Runtime.enable'); await page.cdp('Network.enable');
  try { await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false }); } catch (e) { report.notes.push('metrics override failed ' + String(e)); }
  // Allow the Lab's real PNG/JSON download anchors without an interactive download permission prompt in the automation browser.
  try { await page.cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }); } catch (e) { report.notes.push('Browser.setDownloadBehavior unavailable: ' + String(e?.message ?? e).slice(0, 160)); }
  try { await page.cdp('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }); } catch {}
  await page.goto(base + '/?scene=autumn-hollow#scene');
  await page.waitForSelector('#diag-nav', { timeout: 60000 });
  await sleep(${Math.round(settle * 1000)});
  report.before = await page.evaluate(() => ({ title: document.title, hasWorld: !!window.pb?.world, hasLab: !!document.querySelector('.world-lab') }));
  // Open the World Lab via the Studio rail button (real click).
  const rail = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')];
    const b = btns.find((x) => /World Lab/i.test(x.textContent || '')) || btns.find((x) => /World Lab/i.test(x.getAttribute('title') || ''));
    if (!b) return { ok: false, sample: btns.slice(0, 30).map((x) => (x.textContent || x.title || '').trim().slice(0, 30)) };
    b.click(); return { ok: true, text: (b.textContent || b.title || '').trim() };
  });
  report.rail = rail;
  await page.waitForSelector('.world-lab', { timeout: 8000 }).catch(() => null);
  await sleep(900);
  report.panelText = await page.evaluate(() => (document.querySelector('.world-lab')?.innerText || '').slice(0, 1500));
  await shot('lab-01-solo-autumn');
  await step('solo-autumn-default');

  // Load the four connected production habitats via the real Lab button.
  report.click4 = await clickText('4 connected habitats');
  for (let i = 0; i < 100; i++) { const n = await page.evaluate(() => window.pb?.world?.chunks?.length ?? 0); if (n === 36) break; await sleep(200); }
  await sleep(2400);
  await shot('lab-02-four-habitats-world-overview');
  await step('four-habitats-after-load-world-overview');

  await clickText('Close-up'); await sleep(1700); await shot('lab-03-close-up'); await step('view-close');
  await clickText('Habitat view'); await sleep(1700); await shot('lab-04-habitat-view'); await step('view-habitat');
  await clickText('Focus Autumn Hollow'); await sleep(1900); await shot('lab-05-focus-autumn-hollow'); await step('focus-habitat-autumn-hollow');
  await clickText('World overview'); await sleep(1900); await shot('lab-05b-world-overview'); await step('view-world');
  // Zoom back into the autumn habitat (still fixed yaw/pitch) so the free-pan drag below has room to move the target;
  // a fully zoomed-out world overview is intentionally clamped to centre and cannot pan away from the whole world.
  await clickText('Focus Autumn Hollow'); await sleep(1900); await step('focus-autumn-before-drag');

  // Real pointer drag on the viewport canvas: pan by (+150, +55) CSS px. Yaw/pitch must stay fixed; target moves.
  const rect = await page.evaluate(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  report.canvasRect = rect;
  const px = Math.round(rect.x + rect.w * 0.43), py = Math.round(rect.y + rect.h * 0.48);
  const beforeDrag = await probe();
  await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px, y: py });
  await page.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: px, y: py, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i++) { await page.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px + Math.round(150 * i / 8), y: py + Math.round(55 * i / 8), button: 'left', buttons: 1 }); await sleep(25); }
  await page.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: px + 150, y: py + 55, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(700);
  const afterDrag = await probe();
  report.interactions = { drag: { before: { target: beforeDrag.camera.target, viewHeight: beforeDrag.camera.viewHeight, yaw: beforeDrag.camera.yawDeg, pitch: beforeDrag.camera.pitchDeg, follow: beforeDrag.camera.followId }, after: { target: afterDrag.camera.target, viewHeight: afterDrag.camera.viewHeight, yaw: afterDrag.camera.yawDeg, pitch: afterDrag.camera.pitchDeg, follow: afterDrag.camera.followId }, requestedPx: [150, 55], orbitControlsEnabled: await page.evaluate(() => !!window.pb?.vp?.controls?.enabled), modeAfterDrag: await page.evaluate(() => window.pb?.world?.cameraMode) } };
  await step('after-real-pointer-drag-pan');
  await shot('lab-06-after-drag-pan');

  // Real wheel input at the canvas (cursor-centred zoom in): 3 negative wheel ticks.
  const beforeWheel = await probe();
  for (let i = 0; i < 3; i++) { await page.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: px + 40, y: py - 30, deltaX: 0, deltaY: -180 }); await sleep(120); }
  await sleep(700);
  const afterWheel = await probe();
  report.interactions.wheel = { before: { target: beforeWheel.camera.target, viewHeight: beforeWheel.camera.viewHeight, yaw: beforeWheel.camera.yawDeg, pitch: beforeWheel.camera.pitchDeg }, after: { target: afterWheel.camera.target, viewHeight: afterWheel.camera.viewHeight, yaw: afterWheel.camera.yawDeg, pitch: afterWheel.camera.pitchDeg }, ticks: 3, deltaY: -180, cursor: [px + 40, py - 30], cameraMode: await page.evaluate(() => window.pb?.world?.cameraMode) };
  await step('after-real-wheel-zoom'); await shot('lab-07-after-wheel-zoom');

  // Reset through the Lab, then focus a named creature (follow) and a different habitat.
  await clickText('Reset'); await sleep(1200); await step('reset');
  await clickText('Focus Cider'); await sleep(2000); await shot('lab-08-focus-creature-follow'); await step('focus-creature-follow');
  const followA = await probe();
  await sleep(2200);
  const followB = await probe();
  report.interactions.follow = { id: followA.camera.followId, targetA: followA.camera.target, targetB: followB.camera.target, movedWithCreature: Math.hypot(followA.camera.target[0] - followB.camera.target[0], followA.camera.target[2] - followB.camera.target[2]) };
  await step('focus-creature-follow-later');
  await clickText('Focus Sakura Retreat'); await sleep(2100); await shot('lab-09-focus-sakura'); await step('focus-habitat-sakura-retreat');

  // Weather stress through the Lab buttons.
  await clickText('Rain 80%'); await sleep(3200); await shot('lab-10-rain-stress'); await step('weather-rain');
  await clickText('Snow 80%'); await sleep(3200); await shot('lab-11-snow-stress'); await step('weather-snow');
  await clickText('Autumn clear'); await sleep(2000); await step('weather-autumn-clear');

  // Quality compare: Lab's tier benchmark (1 s per tier), then restore.
  report.tierBenchmarkClick = await clickText('Benchmark tiers (1 s each)');
  await sleep(11500);
  report.tierTableText = await page.evaluate(() => [...document.querySelectorAll('.world-lab table tr')].map((r) => [...r.querySelectorAll('th,td')].map((c) => c.textContent.trim())).filter((r) => r.length).map((r) => r.join(' | ')).join('\\n'));
  await sleep(1200);
  await step('after-tier-benchmark-restored');
  await shot('lab-12-after-tier-benchmark');

  // Export the benchmark JSON while the four-habitat world is loaded at world overview, so the payload carries the
  // connected-world camera/adaptive/tier samples (schema dioramates-world-scalability-lab/v1).
  await clickText('World overview'); await sleep(1700); await step('before-export-world-overview');
  report.capture = await page.evaluate(() => { try { const d = window.pb.world.capture(); return { isDataUrl: typeof d === 'string' && d.startsWith('data:image/png;base64,'), chars: d.length }; } catch (e) { return { error: String(e) }; } });
  report.exportClick = await clickText('Export benchmark JSON');
  await sleep(1000);
  report.exported = await page.evaluate(() => window.__worldLabBenchmark ? { schema: window.__worldLabBenchmark.schema, at: window.__worldLabBenchmark.at, world: window.__worldLabBenchmark.world, weather: window.__worldLabBenchmark.weather, quality: window.__worldLabBenchmark.quality, keys: Object.keys(window.__worldLabBenchmark), window: window.__worldLabBenchmark.window, tierSamples: window.__worldLabBenchmark.tierSamples, camera: window.__worldLabBenchmark.camera && { profile: window.__worldLabBenchmark.camera.profile, yawDeg: window.__worldLabBenchmark.camera.yawDeg, pitchDeg: window.__worldLabBenchmark.camera.pitchDeg, visibleTiles: window.__worldLabBenchmark.camera.visibleTiles }, adaptive: window.__worldLabBenchmark.adaptive && { visibleChunks: window.__worldLabBenchmark.adaptive.visibleChunks, totalChunks: window.__worldLabBenchmark.adaptive.totalChunks, lod0: window.__worldLabBenchmark.adaptive.lod0, lod1: window.__worldLabBenchmark.adaptive.lod1, lod2: window.__worldLabBenchmark.adaptive.lod2, overviewActive: window.__worldLabBenchmark.adaptive.overviewActive } } : null);
  const exportedFull = await page.evaluate(() => window.__worldLabBenchmark || null);
  if (exportedFull) await fs.writeFile(dir + '/lab-export-benchmark.json', JSON.stringify(exportedFull, null, 2) + '\\n');

  // Back to one habitat through Lab; confirm the fixture restores the selected solo scene.
  report.clickSolo = await clickText('One habitat (solo)');
  for (let i = 0; i < 100; i++) { const n = await page.evaluate(() => window.pb?.world?.chunks?.length ?? 0); if (n === 9) break; await sleep(200); }
  await sleep(2400);
  await shot('lab-13-solo-restored'); await step('solo-restored');

  // Console/browser errors gathered from the real page.
  const events = await page.events();
  const list = Array.isArray(events) ? events : events.events ?? [];
  report.browserErrors = list.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error')).map((e) => ({ method: e.method, text: (e.params?.exceptionDetails?.text || e.params?.entry?.text || '').slice(0, 400) }));
  report.consoleEvents = list.filter((e) => /consoleAPICalled|Log\\.entryAdded/.test(e.method || '')).map((e) => ({ method: e.method, type: e.params?.type ?? e.params?.entry?.level, text: (e.params?.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 220) || (e.params?.entry?.text || '').slice(0, 220) })).slice(0, 60);
  report.ok = !!report.exported && report.interactions.drag.after.yaw === report.interactions.drag.before.yaw && report.interactions.drag.after.pitch === report.interactions.drag.before.pitch && report.browserErrors.length === 0;
  await fs.writeFile(dir + '/studio-lab-report.json', JSON.stringify(report, null, 2) + '\\n');
  console.log('DONE ok=' + report.ok + ' errors=' + report.browserErrors.length + ' shots=' + report.shots.length + ' exported=' + !!report.exported);
} catch (e) {
  report.error = String(e?.stack || e);
  try { const events = await page.events(); report.partialEvents = events; } catch {}
  await fs.writeFile(dir + '/studio-lab-report.json', JSON.stringify(report, null, 2) + '\\n');
  console.log('FAILED ' + report.error);
  process.exitCode = 1;
} finally {
  await task.finish({ keep: [] });
}
`;
try {
  await waitForServer(`${base}/`);
  const res = spawnSync('ego-browser', ['nodejs'], { input: inner, stdio: ['pipe', 'inherit', 'inherit'], timeout: 240000, windowsHide: true });
  if (res.error) throw res.error;
  process.exitCode = res.status ?? 1;
} catch (e) {
  console.error(String(e));
  console.error(viteLog.slice(-1500));
  process.exitCode = 1;
} finally {
  vite.kill();
}
