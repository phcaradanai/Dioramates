#!/usr/bin/env node
/**
 * Small, real-Studio A/B evidence capture for H03 Autumn Hollow.
 *
 * The lead uses it twice while temporarily toggling ONLY `atmosphere.water.reflectionStrength` in the scene JSON
 * (0 -> 0.3; original bytes restored and hash-verified afterwards), and/or once with the opening season unchanged.
 * It launches an isolated Vite server on its own port, opens the real Studio, waits for the world to settle,
 * pauses the simulation through the real toolbar button, reads back the live water uniforms/material values
 * (READ ONLY) and writes one PNG + state JSON. It never writes content or source.
 *
 * Usage: node tools/evidence/autumn-ab.mjs --tag reflection-on [--port 5184] [--out reports/autumn-hollow/ab] [--settle 5]
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const port = Number(arg('port', '5184'));
const tag = String(arg('tag', 'capture')).replace(/[^a-z0-9_-]/gi, '-');
const settle = Number(arg('settle', '5'));
const base = `http://127.0.0.1:${port}`;
const outDir = resolve(arg('out', 'reports/autumn-hollow/ab')).replaceAll('\\', '/');
mkdirSync(outDir, { recursive: true });

const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
let viteLog = '';
vite.stdout.on('data', (d) => { viteLog += String(d); });
vite.stderr.on('data', (d) => { viteLog += String(d); });
async function waitForServer(url, timeoutMs = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Vite did not start on ${url}`);
}

try {
  await waitForServer(`${base}/`);
  const script = `
const fs = await import('node:fs/promises');
const dir = ${JSON.stringify(outDir)};
const tag = ${JSON.stringify(tag)};
const settleMs = ${Math.round(settle * 1000)};
const task = await taskSpace('Autumn Hollow A/B (' + tag + ')');
const page = task.page('p1');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  await page.cdp('Log.enable');
  await page.cdp('Runtime.enable');
  try { await page.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false }); } catch {}
  await page.goto(${JSON.stringify(`${base}/?scene=autumn-hollow#scene`)});
  await page.waitForSelector('#diag-nav', { timeout: 40000 });
  await sleep(settleMs);
  // Pause through the real Studio toolbar control so the A/B frame is not a moving target.
  const paused = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Pause \\/ resume|pause the simulation/i.test(x.title || ''));
    if (b) { if (!window.pb.vp.paused) b.click(); return { clicked: true, paused: !!window.pb.vp.paused, title: b.title }; }
    return { clicked: false, paused: !!window.pb?.vp?.paused, title: null };
  });
  await sleep(700);
  const state = await page.evaluate(() => {
    const w = window.pb.world;
    const first = w.waters[0];
    const mat = first?.material;
    return {
      scene: w.content.scene.meta.id,
      hour: w.clock.hour,
      clockMode: w.clock.mode,
      weather: { season: w.weather.season, rain: w.weather.rain, snow: w.weather.snow, phase: w.weather.phase, previewSeason: w.weather.previewSeasonName },
      paused: !!window.pb.vp.paused,
      leavesLive: w.particles.usage('leaf')?.n ?? null,
      leavesCap: w.particles.usage('leaf')?.cap ?? null,
      water: first ? {
        ponds: w.waters.length,
        items: w.waters.map((wa) => {
          const wp = wa.mesh.position.clone();
          wa.mesh.getWorldPosition(wp);
          return { rect: wa.rect, world: wp.toArray(), visible: wa.mesh.visible, parentVisible: !!wa.mesh.parent?.visible, materialVisible: wa.material.visible, transparent: wa.material.transparent, opacity: wa.material.opacity, depthTest: wa.material.depthTest, depthWrite: wa.material.depthWrite, renderOrder: wa.mesh.renderOrder, hasProgram: !!w.renderer.properties.get(wa.material).currentProgram, programDiagnostics: w.renderer.properties.get(wa.material).currentProgram?.diagnostics ?? null };
        }),
        roughness: mat?.roughness ?? null,
        envMapIntensity: mat?.envMapIntensity ?? null,
        opacity: mat?.opacity ?? null,
        reflectStrength: first.uniforms?.uReflectStrength?.value ?? null,
        reflectColor: first.uniforms?.uReflect?.value ? [first.uniforms.uReflect.value.r, first.uniforms.uReflect.value.g, first.uniforms.uReflect.value.b] : null,
        shallow: first.uniforms?.uShallow?.value ? [first.uniforms.uShallow.value.r, first.uniforms.uShallow.value.g, first.uniforms.uShallow.value.b] : null,
        deep: first.uniforms?.uDeep?.value ? [first.uniforms.uDeep.value.r, first.uniforms.uDeep.value.g, first.uniforms.uDeep.value.b] : null,
        foam: first.uniforms?.uFoam?.value ? [first.uniforms.uFoam.value.r, first.uniforms.uFoam.value.g, first.uniforms.uFoam.value.b] : null,
        debrisCount: first.debris?.count ?? null,
        debrisSlots: first.debris?.slots ?? null,
      } : null,
      status: document.body.innerText.split('\\n').filter((l) => /fps|tri|calls|MB/.test(l)).slice(0, 6),
      render: { calls: w.stats.calls, triangles: w.stats.triangles, programs: w.renderer.info.programs?.length ?? null },
    };
  });
  await page.screenshot({ path: dir + '/' + tag + '.png' });
  const events = await page.events();
  const list = Array.isArray(events) ? events : events.events ?? [];
  const errs = list.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error'));
  const consoleEvents = list.filter((e) => /consoleAPICalled|Log\\.entryAdded/.test(e.method || '')).map((e) => ({ method: e.method, type: e.params?.type ?? e.params?.entry?.level, text: (e.params?.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 1200) || e.params?.entry?.text?.slice(0, 1200) })).filter((e) => /error|warn|shader|program|GL_|WebGL/i.test(String(e.type) + ' ' + e.text)).slice(0, 20);
  await fs.writeFile(dir + '/' + tag + '.json', JSON.stringify({ tag, generatedAt: new Date().toISOString(), paused, state, browserErrors: errs, consoleEvents }, null, 2) + '\\n');
  console.log(JSON.stringify({ tag, paused, water: state.water, render: state.render, browserErrors: errs.length, consoleEvents }));
} finally {
  await task.finish({ keep: [] });
}
`;
  const res = spawnSync('ego-browser', ['nodejs'], { input: script, stdio: ['pipe', 'inherit', 'inherit'], timeout: 150000, windowsHide: true });
  if (res.error) throw res.error;
  process.exitCode = res.status ?? 1;
} catch (e) {
  console.error(String(e));
  console.error(viteLog.slice(-1200));
  process.exitCode = 1;
} finally {
  vite.kill();
}
