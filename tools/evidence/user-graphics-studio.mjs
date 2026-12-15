#!/usr/bin/env node
/**
 * Real-Studio evidence for the shared Graphics & Performance runtime in Studio → World Lab (ADR 0040).
 * Starts an isolated Vite server, opens the actual Studio, loads the four connected habitats through the World Lab,
 * drives the new Graphics & Performance controls (preset, focused FPS, unfocused clamp, Constant disabled state,
 * Adaptive Graphics Off, Restore Defaults), captures screenshots, reads the shared runtime diagnostics exposed on
 * window.pb.runtime and captures the World Lab benchmark export's new performance payload.
 *
 * Usage: node tools/evidence/user-graphics-studio.mjs [--port 5189] [--out reports/user-graphics/studio] [--settle 4]
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const port = Number(arg('port', '5189'));
const settle = Number(arg('settle', '4'));
const base = `http://127.0.0.1:${port}`;
const outDir = resolve(arg('out', 'reports/user-graphics/studio')).replaceAll('\\', '/');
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
const task = await taskSpace('User graphics and performance Studio evidence');
const page = task.page('p1');
const report = { kind: 'user-graphics-studio', at: new Date().toISOString(), base, steps: [], shots: [], notes: [] };
const shot = async (name) => { await page.screenshot({ path: dir + '/' + name + '.png' }); report.shots.push(name + '.png'); };
const perf = () => page.evaluate(() => { const p = window.pb?.performance ?? window.pb?.runtime?.performance; return p ? { settings: p.settings, presetId: p.presetId, presetLabel: p.presetLabel, policy: { mode: p.policy.mode, effectiveFps: p.policy.effectiveFps, effectiveBackgroundFps: p.policy.effectiveBackgroundFps, clampedToForeground: p.policy.clampedToForeground, reason: p.policy.reason }, activity: p.activity, requestedFpsCap: p.requestedFpsCap, effectiveFpsCap: p.effectiveFpsCap, measuredFps: p.measuredFps, actualStudioFps: null, frameIntervalMs: p.frameIntervalMs, cpuFrameMs: p.cpuFrameMs, gpu: p.gpu, memory: p.memory, renderer: p.renderer, graphics: p.graphics && { requestedBudget: p.graphics.requestedBudget, effectiveQuality: p.graphics.effectiveBudget.effectiveQuality, renderScale: p.graphics.effectiveBudget.renderScale, effectivePixelRatio: p.graphics.effectiveBudget.effectivePixelRatio, renderPixels: p.graphics.effectiveBudget.renderPixels, shadows: p.graphics.effectiveBudget.shadows, shadowMapSize: p.graphics.effectiveBudget.shadowMapSize, shadowCasterBudget: p.graphics.effectiveBudget.shadowCasterBudget, vegetationDensity: p.graphics.effectiveBudget.vegetationDensity, particleDensity: p.graphics.effectiveBudget.particleDensity, effectComplexity: p.graphics.effectiveBudget.effectComplexity, waterComplexity: p.graphics.effectiveBudget.waterComplexity, overviewVegetationScale: p.graphics.effectiveBudget.overviewVegetationScale, overviewParticleScale: p.graphics.effectiveBudget.overviewParticleScale, unavailable: p.graphics.effectiveBudget.unavailable }, adaptive: p.graphics.adaptive && { enabled: p.graphics.adaptive.enabled, level: p.graphics.adaptive.level, effective: p.graphics.adaptive.effective, downgrades: p.graphics.adaptive.downgrades, upgrades: p.graphics.adaptive.upgrades, changes: p.graphics.adaptive.changes, lastPressure: p.graphics.adaptive.lastPressure, lastWindowCpuMs: p.graphics.adaptive.lastWindowCpuMs, lastWindowGpuMs: p.graphics.adaptive.lastWindowGpuMs }, adaptiveChanges: p.adaptiveChanges, simulation: p.simulation && { worldTime: p.simulation.worldTime, points: p.simulation.points, work: p.simulation.work }, rendererCalls: p.renderer?.calls, triangles: p.renderer?.triangles } : null; });
const clickText = async (text, scope = '.world-lab button') => {
  const r = await page.evaluate(({ text, scope }) => { const all = [...document.querySelectorAll(scope)]; const b = all.find((x) => (x.textContent || '').trim() === text) || all.find((x) => (x.textContent || '').trim().startsWith(text)); if (!b) return { ok: false, texts: all.map((x) => (x.textContent || '').trim()).slice(0, 80) }; b.click(); return { ok: true, clicked: (b.textContent || '').trim() }; }, { text, scope });
  if (!r.ok) report.notes.push('clickText miss: ' + text + ' ' + JSON.stringify(r.texts));
  return r;
};
/** Click a button by exact text inside the .actions row whose label span matches groupPrefix, e.g. "Focused FPS:" → "15". */
const clickGroup = async (groupPrefix, buttonText) => {
  const r = await page.evaluate(({ groupPrefix, buttonText }) => {
    const rows = [...document.querySelectorAll('.world-lab .actions')];
    const row = rows.find((x) => (x.querySelector('span')?.textContent || '').trim() === groupPrefix);
    if (!row) return { ok: false, why: 'row missing' };
    const b = [...row.querySelectorAll('button')].find((x) => (x.textContent || '').trim().replace(' ✓', '') === buttonText);
    if (!b) return { ok: false, why: 'button missing', texts: [...row.querySelectorAll('button')].map((x) => x.textContent) };
    const disabled = b.disabled; if (!disabled) b.click();
    return { ok: true, disabled, clicked: b.textContent.trim() };
  }, { groupPrefix, buttonText });
  if (!r.ok) report.notes.push('clickGroup miss: ' + groupPrefix + ' ' + buttonText + ' ' + JSON.stringify(r));
  return r;
};
const waitFor = async (fn, arg, timeout = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < timeout) { if (arg === undefined ? await page.evaluate(fn) : await page.evaluate(fn, arg)) return true; await sleep(120); } return false; };
const record = async (name, extra = {}) => { const p = await perf(); const row = { name, at: new Date().toISOString(), perf: p, ...extra }; report.steps.push(row); console.log('STEP ' + name + ' :: ' + JSON.stringify({ preset: p?.presetId, settings: p?.settings, effCap: p?.effectiveFpsCap, effBg: p?.policy?.effectiveBackgroundFps, effQ: p?.graphics?.effectiveQuality, calls: p?.rendererCalls, tris: p?.triangles, gpu: p?.gpu?.meanMs, actual: p?.measuredFps })); return p; };
try {
  await page.cdp('Log.enable'); await page.cdp('Runtime.enable'); await page.cdp('Network.enable');
  try { await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false }); } catch (e) { report.notes.push('metrics override failed ' + String(e?.message || e)); }
  try { await page.cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir }); } catch (e) { report.notes.push('download behavior unavailable ' + String(e?.message || e)); }
  await page.goto(base + '/?scene=autumn-hollow#scene');
  await page.waitForSelector('#diag-nav', { timeout: 60000 });
  await sleep(${Math.round(settle * 1000)});
  const rail = await page.evaluate(() => { const btns = [...document.querySelectorAll('button')]; const b = btns.find((x) => /World Lab/i.test(x.textContent || '')) || btns.find((x) => /World Lab/i.test(x.getAttribute('title') || '')); if (!b) return { ok: false, sample: btns.slice(0, 30).map((x) => (x.textContent || x.title || '').trim().slice(0, 30)) }; b.click(); return { ok: true, text: (b.textContent || b.title || '').trim() }; });
  report.rail = rail;
  await page.waitForSelector('.world-lab', { timeout: 12000 });
  await sleep(900);
  const panelText = await page.evaluate(() => (document.querySelector('.world-lab')?.innerText || ''));
  report.hasPerfCard = panelText.includes('Graphics & Performance — shared runtime (ADR 0040)');
  report.panelPerfTextSample = (panelText.match(/Graphics & Performance[\\s\\S]{0,420}/) || [''])[0];
  await shot('lab-perf-01-open-solo');
  // Load the four connected production habitats through the real Lab button and wait for 36 tiles.
  report.clickFour = await clickText('4 connected habitats');
  const got36 = await waitFor(() => (window.pb?.world?.chunks?.length ?? 0) === 36, undefined, 12000);
  report.got36Tiles = got36;
  await sleep(3000);
  let p = await record('four-habitats-balanced-default', { tiles: await page.evaluate(() => window.pb.world.chunks.length), habitats: await page.evaluate(() => window.pb.world.habitats.length), visibleChunks: await page.evaluate(() => window.pb.world.adaptive.probe().visibleChunks) });
  await shot('lab-perf-02-4hab-balanced');
  // Preset Beautiful (High / focused 30 / unfocused 22 / Adaptive / Adaptive Graphics On)
  report.clickBeautiful = await clickText('Beautiful');
  report.beautifulApplied = await waitFor(() => window.pb.performanceSettings?.focusedFps === 30 && window.pb.performancePreset === 'beautiful');
  await sleep(1200);
  await record('preset-beautiful');
  await shot('lab-perf-03-beautiful');
  // Manual changes: focused FPS 15; Adaptive unfocused 60 is clamped to the focused limit 15.
  report.clickFocused15 = await clickGroup('Focused FPS:', '15');
  report.focused15Applied = await waitFor(() => window.pb.performanceSettings?.focusedFps === 15);
  await sleep(500);
  report.clickUnfocused60 = await clickGroup('Unfocused FPS:', '60');
  report.unfocused60Stored = await waitFor(() => window.pb.performanceSettings?.unfocusedFps === 60);
  await sleep(900);
  p = await record('manual-focused-15-unfocused-60-clamped');
  report.clampObserved = p ? { configuredUnfocused: p.settings.unfocusedFps, configuredFocused: p.settings.focusedFps, effectiveBackground: p.policy.effectiveBackgroundFps, clampedToForeground: p.policy.clampedToForeground, reason: p.policy.reason } : null;
  await shot('lab-perf-04-custom-clamped');
  // Background Constant: the unfocused row buttons must be disabled and the policy must keep focused FPS while unfocused.
  report.clickConstant = await clickGroup('Background:', 'Constant');
  report.constantApplied = await waitFor(() => window.pb.performanceSettings?.backgroundPolicy === 'constant');
  await sleep(500);
  report.unfocusedDisabledUnderConstant = await page.evaluate(() => { const rows = [...document.querySelectorAll('.world-lab .actions')]; const row = rows.find((x) => (x.querySelector('span')?.textContent || '').trim() === 'Unfocused FPS:'); return row ? [...row.querySelectorAll('button')].every((b) => b.disabled) : null; });
  report.clickAdaptiveOff = await clickGroup('Adaptive Graphics:', 'Off');
  report.adaptiveOffApplied = await waitFor(() => window.pb.performanceSettings?.adaptiveGraphics === false);
  await sleep(1100);
  await record('custom-constant-adaptive-off', { unfocusedDisabledUnderConstant: report.unfocusedDisabledUnderConstant });
  await shot('lab-perf-05-custom-constant-adaptive-off');
  // Policy preview: unfocused → hidden → focused (Studio rendering stays live; this only inspects shared activity policy).
  report.activityButton = await clickText('Policy activity preview:');
  await sleep(1000);
  const unfocusedPreview = await perf();
  report.policyPreviewUnfocused = unfocusedPreview ? { activity: unfocusedPreview.activity, effectiveFpsCap: unfocusedPreview.effectiveFpsCap, policy: unfocusedPreview.policy } : null;
  await clickText('Policy activity preview:'); await sleep(700);
  const hiddenPreview = await perf();
  report.policyPreviewHidden = hiddenPreview ? { activity: hiddenPreview.activity, effectiveFpsCap: hiddenPreview.effectiveFpsCap, policy: hiddenPreview.policy } : null;
  await shot('lab-perf-06-policy-preview-hidden');
  await clickText('Policy activity preview:'); await sleep(700);
  // Restore Defaults → Balanced.
  report.restoreClick = await clickText('Restore Defaults (Balanced)');
  report.balancedRestored = await waitFor(() => window.pb.performancePreset === 'balanced' && window.pb.performanceSettings?.focusedFps === 60 && window.pb.performanceSettings?.adaptiveGraphics === true);
  await sleep(1500);
  p = await record('restore-defaults-balanced', { preset: await page.evaluate(() => window.pb.performancePreset) });
  await shot('lab-perf-07-restored-balanced');
  // Benchmark export contains the shared performance settings/policy/diagnostics.
  report.exportClick = await clickText('Export benchmark JSON');
  let exported = null;
  for (let i = 0; i < 40; i++) { exported = await page.evaluate(() => window.__worldLabBenchmark ?? null); if (exported) break; await sleep(150); }
  if (exported) {
    await fs.writeFile(dir + '/studio-export-perf.json', JSON.stringify(exported, null, 2) + '\\n');
    report.exported = { schema: exported.schema, world: exported.world, quality: exported.quality, performanceSettings: exported.performanceSettings, performancePolicy: exported.performancePolicy, hasPerformanceDiagnostics: !!exported.performance, rendererCalls: exported.performance?.renderer?.calls, triangles: exported.performance?.renderer?.triangles, performanceNote: exported.performanceNote, cameraProfile: exported.camera?.profile, visibleTiles: exported.camera?.visibleTiles, worldTiles: exported.worldTiles };
  }
  const events = await page.events();
  const list = Array.isArray(events) ? events : events.events ?? [];
  report.browserErrors = list.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error')).map((e) => ({ method: e.method, text: (e.params?.exceptionDetails?.text || e.params?.entry?.text || '') }));
  report.consoleEvents = list.filter((e) => /consoleAPICalled|Log\\.entryAdded/.test(e.method || '')).map((e) => ({ method: e.method, type: e.params?.type ?? e.params?.entry?.level, text: (e.params?.args || []).map((a) => a.value ?? a.description ?? '').join(' ') || e.params?.entry?.text || '' }));
  report.ok = !!report.rail?.ok && report.got36Tiles && report.hasPerfCard && report.beautifulApplied && report.focused15Applied && !!report.clampObserved?.clampedToForeground && report.unfocusedDisabledUnderConstant === true && report.adaptiveOffApplied && report.balancedRestored && !!report.exported?.hasPerformanceDiagnostics && report.browserErrors.length === 0;
  await fs.writeFile(dir + '/studio-report.json', JSON.stringify(report, null, 2) + '\\n');
  console.log('DONE ok=' + report.ok + ' errors=' + report.browserErrors.length + ' shots=' + report.shots.length + ' exported=' + !!report.exported + ' tiles=' + report.steps?.[0]?.tiles);
} catch (e) {
  report.error = String(e?.stack || e);
  try { const events = await page.events(); report.partialEvents = events; } catch {}
  await fs.writeFile(dir + '/studio-report.json', JSON.stringify(report, null, 2) + '\\n');
  console.log('FAILED ' + report.error);
  process.exitCode = 1;
} finally {
  await task.finish({ keep: [] });
}
`;
try {
  await waitForServer(`${base}/`);
  const res = spawnSync('ego-browser', ['nodejs'], { input: inner, stdio: ['pipe', 'inherit', 'inherit'], timeout: 300000, windowsHide: true });
  if (res.error) throw res.error;
  process.exitCode = res.status ?? 1;
} catch (e) {
  console.error(String(e));
  console.error(viteLog.slice(-1500));
  process.exitCode = 1;
} finally {
  vite.kill();
}
