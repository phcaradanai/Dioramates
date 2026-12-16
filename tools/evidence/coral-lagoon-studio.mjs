#!/usr/bin/env node
/**
 * Real Studio evidence capture for Habitat 04 - Coral Lagoon.
 *
 * Launches an isolated Vite dev server from this worktree, waits for the H04 scene file and every authored
 * coral_lagoon GLB referenced by content/objects.json to exist and be stable, then drives the real Studio with
 * ego-browser at 1920x1440 DPR1. Screenshots and studio-report.json are written under
 * reports/coral-lagoon/studio-shots/. window.pb is read for probes; state changes go through real Studio controls
 * or real mouse drag/wheel/clicks on the viewport canvas. No app/content/source file is written by this script.
 *
 * Usage: node tools/evidence/coral-lagoon-studio.mjs [--port 5195] [--out reports/coral-lagoon/studio-shots]
 *          [--evening-hour 18.4] [--dusk-hour 19.4] [--asset-wait 600] [--asset-stability 6]
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf('--' + name);
  if (i < 0) return fallback;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const port = Number(arg('port', '5195'));
const base = 'http://127.0.0.1:' + port;
const outDir = resolve(ROOT, String(arg('out', 'reports/coral-lagoon/studio-shots'))).replaceAll('\\', '/');
const reportPath = join(outDir, 'studio-report.json');
const scenePath = resolve(ROOT, 'content/scenes/coral-lagoon.json');
const eveningHour = Number(arg('evening-hour', '18.4'));
const duskHour = Number(arg('dusk-hour', '19.4'));
const assetWaitSec = Number(arg('asset-wait', '600'));
const assetStabilitySec = Number(arg('asset-stability', '6'));
const pageUrl = base + '/?scene=coral-lagoon#scene';
const VIEWPORT = { width: 1920, height: 1440, deviceScaleFactor: 1, mobile: false };
const TILE_IDS = ['palm_cape', 'tidal_cove', 'sea_arch_shoal', 'shell_beach', 'coral_lagoon', 'coastal_pier', 'sunlit_sandbar', 'coral_garden', 'seashell_retreat'];
const DETAIL_TILES = ['coral_lagoon', 'coastal_pier', 'tidal_cove', 'coral_garden'];
const MANDATORY = ['studio-coral-day', 'studio-coral-front', 'studio-coral-side', 'studio-coral-top', 'studio-coral-scale', 'studio-coral-evening', 'studio-coral-dusk', 'studio-coral-rain'];
const OPTIONAL = ['studio-coral-nav-colliders', 'studio-coral-pan', 'studio-coral-detail-coral_lagoon', 'studio-coral-detail-coastal_pier', 'studio-coral-detail-tidal_cove', 'studio-coral-detail-coral_garden', 'studio-coral-caustics-a', 'studio-coral-caustics-b', 'studio-coral-footprints', 'studio-coral-snow'];
const CONTENT_FILES = ['content/scenes/coral-lagoon.json', 'content/objects.json', 'content/tiles.json', 'content/materials.json', 'content/palette.json', 'content/environment.json'];
mkdirSync(outDir, { recursive: true });
const log = (...a) => console.error('[coral-studio]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
function fileStamp(file) {
  try {
    const st = statSync(file);
    return { bytes: st.size, mtime: new Date(st.mtimeMs).toISOString(), sha256: sha256(readFileSync(file)).slice(0, 16) };
  } catch { return null; }
}
function lagoonModels() {
  const objs = JSON.parse(readFileSync(resolve(ROOT, 'content/objects.json'), 'utf8')).objects;
  return Object.entries(objs).filter(([, o]) => typeof o.model?.path === 'string' && o.model.path.startsWith('assets/environment/coral_lagoon/')).map(([id, o]) => ({ id, path: o.model.path, file: resolve(ROOT, 'public', o.model.path) })).sort((a, b) => a.id.localeCompare(b.id));
}
function assetSnapshot(models) {
  const out = { glbs: {}, support: {}, content: {} };
  for (const m of models) out.glbs[m.id] = fileStamp(m.file);
  for (const rel of ['public/assets/environment/tree-lab/tree_coconut.runtime.glb', 'public/assets/environment/tree-lab/tree_grape.runtime.glb']) out.support[rel.split('/').pop()] = fileStamp(resolve(ROOT, rel));
  for (const rel of CONTENT_FILES) out.content[rel] = fileStamp(resolve(ROOT, rel));
  return out;
}
async function waitForReady() {
  const t0 = Date.now();
  let lastSig = '';
  let stableSince = 0;
  let lastLog = 0;
  for (;;) {
    const sceneOk = existsSync(scenePath);
    const models = lagoonModels();
    const missing = models.filter((m) => {
      try {
        const st = statSync(m.file);
        if (st.size < 12) return true;
        const fd = readFileSync(m.file).subarray(0, 4).toString('ascii');
        return fd !== 'glTF';
      } catch { return true; }
    });
    const ready = sceneOk && models.length > 0 && missing.length === 0;
    const sig = JSON.stringify(models.map((m) => [m.id, fileStamp(m.file)?.mtime ?? null, fileStamp(m.file)?.bytes ?? null]));
    if (ready) {
      if (sig !== lastSig) { lastSig = sig; stableSince = Date.now(); }
      if (Date.now() - stableSince >= assetStabilitySec * 1000) return { models, waitedMs: Date.now() - t0 };
    } else {
      lastSig = '';
      stableSince = 0;
    }
    const elapsed = Date.now() - t0;
    if (elapsed > assetWaitSec * 1000) {
      throw new Error('H04 not ready after ' + assetWaitSec + 's: scene=' + sceneOk + '; models=' + models.length + '; missing=' + missing.map((m) => m.id).join(','));
    }
    if (Date.now() - lastLog > 12000) {
      lastLog = Date.now();
      log('waiting: scene=' + sceneOk + ' models=' + models.length + ' ready=' + (models.length - missing.length) + ' missing=' + (missing.map((m) => m.id).join(',') || 'none'));
    }
    await sleep(1500);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Browser-side session, serialized and executed inside ego-browser's nodejs runtime. It must not close over launcher vars.
// ---------------------------------------------------------------------------------------------------------------
async function browserSession(env) {
  const fs = await import('node:fs/promises');
  const dir = env.dir;
  const url = env.url;
  const host = env.host;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const report = {
    ok: false, generatedAt: new Date().toISOString(), startedAt: new Date().toISOString(), url, viewport: env.viewport,
    browserErrors: [], webglErrors: [], consoleMessages: [], failedRequests: [], assetsLoaded: [], notes: [],
    controls: {}, states: {}, geometry: {}, captures: [], steps: {}, interactions: {}, observations: {}, primaryFailures: [],
  };
  let task = null;
  let page = null;
  let fatal = null;
  const isWebglProblem = (text) => /useProgram:\s*program not valid|program not valid|WebGLProgram|Shader Error|VALIDATE_STATUS|ERROR:\s*\d+:\d+|GL_INVALID_(OPERATION|VALUE|FRAMEBUFFER_OPERATION)|invalid (program|shader)|failed to compile|shader compile|linkProgram|fragment shader.*error|vertex shader.*error/i.test(String(text || ''));
  const round = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);

  async function shot(name) {
    const file = dir + '/' + name + '.png';
    let returned;
    try { returned = await page.screenshot({ path: file }); } catch (e) { await sleep(400); returned = await page.screenshot({ path: file }); }
    const st = await fs.stat(file);
    report.captures.push({ name, file: name + '.png', status: 'captured', bytes: st.size, returnedPath: typeof returned === 'string' ? returned : undefined });
    return file;
  }
  async function mouseClick(px, py, label) {
    try { await page.mouse.click(px, py, { label }); } catch (e) { await page.mouse.click(px, py); }
  }
  async function waitFor(desc, fn, timeout = 10000, every = 150) {
    const t0 = Date.now();
    let lastError = null;
    while (Date.now() - t0 < timeout) {
      try { if (await fn()) return true; } catch (e) { lastError = e; }
      await sleep(every);
    }
    throw new Error('Timed out waiting for ' + desc + (lastError ? ' (' + lastError.message + ')' : ''));
  }
  async function waitCameraSettled(timeout = 8000) {
    const t0 = Date.now();
    let prev = null;
    while (Date.now() - t0 < timeout) {
      await sleep(160);
      const p = await page.evaluate(() => window.pb.world.camera.position.toArray());
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.002) return true;
      prev = p;
    }
    return false;
  }
  async function readState() {
    return await page.evaluate(() => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const pb = window.pb;
      const w = pb && pb.world;
      if (!w) return null;
      const safe = (fn, fallback = null) => { try { const v = fn(); return v === undefined ? fallback : v; } catch { return fallback; } };
      const cards = [...document.querySelectorAll('.panel section.card')];
      const card = (re) => cards.find((c) => re.test(c.querySelector('h3')?.textContent || ''));
      const weatherCard = card(/Weather preview/);
      const contactCard = card(/Contact test/);
      const timeCard = card(/Time of day/);
      const hourVal = timeCard ? [...timeCard.querySelectorAll('.row')].find((row) => /^\s*Hour\s*$/i.test(row.querySelector(':scope > label')?.textContent || ''))?.querySelector('.val')?.textContent ?? null : null;
      const summary = safe(() => w.surface.summary());
      const usage = {};
      for (const kind of ['leaf', 'petal', 'dust', 'splash', 'sparkle', 'flake', 'clump', 'shell', 'spray', 'bubble']) { const u = safe(() => w.particles.usage(kind)); if (u) usage[kind] = u; }
      const wc = safe(() => w.worldCamera);
      return {
        hour: r(w.clock?.hour, 4), hourVal, night: r(w.night, 4),
        clock: safe(() => ({ paused: w.clock.paused, mode: w.clock.mode, speed: w.clock.speed, fixedHour: w.clock.fixedHour })),
        weather: safe(() => ({ season: w.weather.season, rain: r(w.weather.rain), snow: r(w.weather.snow), phase: w.weather.phase, precipType: w.weather.precipType, previewMode: w.weather.previewMode ?? null, previewIntensity: r(w.weather.previewIntensity), previewSeason: w.weather.previewSeasonName ?? null, temperature: r(w.weather.temperature, 2), seasons: { ...w.weather.seasons } })),
        agents: safe(() => w.agents.map((a) => ({ id: a.id, name: a.name, pos: [r(a.pos.x), r(a.pos.y), r(a.pos.z)], moving: typeof a.moving === 'function' ? a.moving() : null, doing: a.brain?.current?.id ?? (a.brain?.sleeping ? 'asleep' : 'idle'), brainPaused: !!a.brain?.paused })), []),
        camera: safe(() => ({ mode: w.cameraMode, framing: w.rig?.framing ?? null, yaw: r(w.rig?.yaw), pitch: r(w.rig?.pitch), fov: r(w.rig?.fov), zoom: r(w.rig?.zoom), pos: w.camera.position.toArray().map((v) => r(v)), target: w.cameraTarget ? w.cameraTarget.toArray().map((v) => r(v)) : null, viewHeight: r(wc?.viewHeight ?? wc?.desiredViewHeight, 4) })),
        interact: pb.vp.interact,
        overlays: { ...pb.vp.overlays },
        scaleOn: !!pb.vp.scale?.on,
        simPaused: pb.vp.paused,
        surface: summary ? { wetness: r(summary.wetness, 5), water: r(summary.water, 5), snow: r(summary.snow, 5), leaves: r(summary.leaves, 5), deformation: r(summary.deformation, 6) } : null,
        surfaceEvents: safe(() => { const o = { ...w.surfaceEvents }; for (const k of Object.keys(o)) if (o[k] && typeof o[k] === 'object') o[k] = { ...o[k] }; return o; }),
        causal: safe(() => ({ ...w.causal })),
        waters: safe(() => (w.waters || []).map((wa, i) => ({ i, debris: wa.debris?.count ?? null, debrisCap: wa.debris?.cap ?? null, causticBase: r(wa.causticBase, 4), causticQuality: r(wa.causticQuality, 4) })), []),
        marine: safe(() => { const m = w.runtimeProbe?.().marine; return { fish: m?.fish ?? null, authored: m?.authored ?? null }; }),
        particles: usage,
        stats: safe(() => ({ fps: r(w.stats.fps, 2), frameMs: r(w.stats.frameMs, 2), simMs: r(w.stats.simMs, 2), renderMs: r(w.stats.renderMs, 2), calls: w.stats.calls, triangles: w.stats.triangles, gpuMs: Number.isFinite(w.stats.gpuMs) ? r(w.stats.gpuMs, 2) : null }), null),
        worldInfo: safe(() => typeof w.info === 'function' ? w.info() : null),
        readings: weatherCard ? weatherCard.querySelector('p.small:not(.muted)')?.textContent ?? null : null,
        contactStatus: contactCard ? contactCard.querySelector('p[role="status"]')?.textContent ?? null : null,
        hud: [...document.querySelectorAll('.vp-hud span')].map((s) => s.textContent),
        panelTitle: document.querySelector('.ws-title b')?.textContent ?? null,
      };
    });
  }

  async function waterProbe(tag) {
    const probe = await page.evaluate((tag) => {
      const w = window.pb && window.pb.world;
      if (!w) return null;
      const r = (v, d = 4) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const hex = (c) => (c && typeof c.getHexString === 'function' ? '#' + c.getHexString() : null);
      const programs = ((w.renderer && w.renderer.info && w.renderer.info.programs) || []).map((p) => {
        const d = p.diagnostics || null;
        const key = typeof p.cacheKey === 'string' ? p.cacheKey : '';
        return { id: p.id ?? null, name: p.name ?? null, type: p.type ?? null, water: /pb-water/.test(key), cacheKeyTail: key.slice(-48), hasDiagnostics: !!d, runnable: d ? !!d.runnable : null, programLog: d?.programLog ? String(d.programLog).slice(0, 800) : '', vertexLog: d?.vertexShader?.log ? String(d.vertexShader.log).slice(0, 800) : '', fragmentLog: d?.fragmentShader?.log ? String(d.fragmentShader.log).slice(0, 1600) : '' };
      });
      const waterPrograms = programs.filter((p) => p.water);
      const waterProgramsOk = waterPrograms.length > 0 && waterPrograms.every((p) => (p.hasDiagnostics ? p.runnable === true : true)) && waterPrograms.every((p) => !p.programLog && !p.vertexLog && !p.fragmentLog);
      const waters = (w.waters || []).map((wa, i) => {
        const u = wa.uniforms || {};
        const rr = wa.rect || {};
        const mesh = wa.mesh;
        let parentChainVisible = true;
        try { let n = mesh; while (n) { if (n.visible === false) { parentChainVisible = false; break; } n = n.parent; } } catch { parentChainVisible = false; }
        const scalars = {};
        for (const [k, v] of Object.entries(u)) if (v && typeof v.value === 'number') scalars[k] = r(v.value, 4);
        return {
          i, name: mesh?.name ?? null, materialName: wa.material?.name ?? null, meshVisible: !!mesh?.visible, parentChainVisible, inScene: !!mesh?.parent,
          roughness: wa.material?.roughness ?? null, envMapIntensity: wa.material?.envMapIntensity ?? null, metalness: wa.material?.metalness ?? null, opacity: wa.material?.opacity ?? null, transparent: !!wa.material?.transparent,
          uReflect: hex(u.uReflect?.value), uReflectStrength: u.uReflectStrength?.value ?? null, uShallow: hex(u.uShallow?.value), uDeep: hex(u.uDeep?.value), uFoam: hex(u.uFoam?.value),
          uCausticStrength: u.uCausticStrength?.value ?? null, uCausticScale: u.uCausticScale?.value ?? null, uCausticSpeed: u.uCausticSpeed?.value ?? null, uCausticColor: hex(u.uCausticColor?.value),
          causticBase: wa.causticBase ?? null, causticQuality: wa.causticQuality ?? null, scalars,
          debrisCount: wa.debris?.count ?? null, rect: { cx: rr.cx ?? null, cz: rr.cz ?? null, y: rr.y ?? null, hx: rr.hx ?? null, hz: rr.hz ?? null, radius: rr.radius ?? null },
        };
      });
      return {
        tag, takenAt: new Date().toISOString(), perfNow: r(performance.now(), 1), hour: w.clock?.hour ?? null, uTime: w.uTime?.value ?? w.uTime ?? null,
        weather: { season: w.weather?.season ?? null, rain: w.weather?.rain ?? null, snow: w.weather?.snow ?? null, previewMode: w.weather?.previewMode ?? null, previewSeason: w.weather?.previewSeasonName ?? null },
        renderer: { programs: programs.length, calls: w.stats?.calls ?? null, triangles: w.stats?.triangles ?? null },
        waterPrograms, waterProgramsOk, waters, allWaterMeshesVisible: waters.length > 0 && waters.every((x) => x.inScene && x.meshVisible && x.parentChainVisible),
      };
    }, tag);
    if (probe) { report.waterProbe = report.waterProbe || {}; report.waterProbe[tag] = probe; }
    return probe;
  }

  async function goRail(ws, label) {
    const ok = await page.evaluate(([ws, label]) => {
      const b = document.querySelector('nav.rail button[data-ws="' + ws + '"]') || [...document.querySelectorAll('nav.rail button')].find((x) => (x.textContent || '').includes(label));
      if (!b) return false;
      b.click();
      return true;
    }, [ws, label]);
    if (!ok) throw new Error('rail button not found: ' + label);
    await sleep(600);
    await waitFor(label + ' panel', async () => (await page.evaluate(() => document.querySelector('.ws-title b')?.textContent ?? '')) === label, 8000, 120);
  }

  async function projectTiles() {
    return await page.evaluate(() => {
      const r = (v, d = 1) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world;
      const cam = w.camera;
      const rect = window.pb.vp.canvas.getBoundingClientRect();
      const proj = (x, y, z) => {
        const v = cam.position.clone().set(x, y, z).project(cam);
        return { px: [r(rect.left + ((v.x + 1) / 2) * rect.width), r(rect.top + ((1 - (v.y + 1) / 2)) * rect.height)], ndc: [r(v.x, 4), r(v.y, 4)], inFront: v.z > -1 && v.z < 1 };
      };
      const tiles = (w.resolvedTiles || w.tiles || []).map((t) => {
        const [ox, oy, oz] = t.origin;
        const props = (w.props || []).filter((p) => p.tileId === t.id).map((p) => ({ id: p.def?.id ?? p.objectId ?? null, slot: p.slotId, pos: p.group.position.toArray().map((v) => r(v, 2)), height: p.def?.height, category: p.def?.category, representation: p.representation ?? null }));
        return {
          id: t.id, type: t.typeId ?? t.type ?? null, rot: t.placement?.rot ?? 0, origin: [r(ox, 2), r(oy, 2), r(oz, 2)],
          center: proj(ox, oy, oz), corners: { nw: proj(ox - 1, oy, oz - 1), ne: proj(ox + 1, oy, oz - 1), se: proj(ox + 1, oy, oz + 1), sw: proj(ox - 1, oy, oz + 1) }, midTop: proj(ox, oy + 1.6, oz),
          props,
        };
      });
      return { canvasRect: [rect.left, rect.top, rect.width, rect.height], canvasBackingStore: [window.pb.vp.canvas.width, window.pb.vp.canvas.height], camera: { mode: w.cameraMode, yaw: r(w.rig?.yaw, 2), pitch: r(w.rig?.pitch, 2), fov: r(w.rig?.fov, 2), zoom: r(w.rig?.zoom, 3), pos: w.camera.position.toArray().map((v) => r(v, 3)) }, tiles };
    });
  }

  async function readWeatherControls() {
    return await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.panel section.card')];
      const cardBy = (re) => cards.find((c) => re.test(c.querySelector('h3')?.textContent || ''));
      const rowsOf = (card) => [...(card ? card.querySelectorAll('.row') : [])].map((row) => ({
        label: row.querySelector(':scope > label')?.textContent ?? '',
        selects: [...row.querySelectorAll('select')].map((s) => ({ value: s.value, options: [...s.options].map((o) => ({ value: o.value, label: o.textContent })) })),
        ranges: [...row.querySelectorAll('input[type=range]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step })),
        numbers: [...row.querySelectorAll('input[type=number]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step })),
        checks: [...row.querySelectorAll('input[type=checkbox]')].map((x) => ({ checked: x.checked })), buttons: [...row.querySelectorAll('button')].map((b) => b.textContent.trim()),
      }));
      const prev = cardBy(/Weather preview/); const contact = cardBy(/Contact test/);
      return { previewRows: rowsOf(prev), contactRows: rowsOf(contact), readings: prev?.querySelector('p.small:not(.muted)')?.textContent ?? null, contactStatus: contact?.querySelector('p[role="status"]')?.textContent ?? null, previewText: prev ? prev.innerText.slice(0, 800) : null, contactText: contact ? contact.innerText.slice(0, 800) : null };
    });
  }

  async function setPreviewRow(label, value, kind) {
    return await page.evaluate(({ label, value, kind }) => {
      const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Weather preview/.test(c.querySelector('h3')?.textContent || ''));
      if (!card) return { ok: false, reason: 'Weather preview card missing' };
      const row = [...card.querySelectorAll('.row')].find((r) => new RegExp('^\\s*' + label + '\\s*$', 'i').test(r.querySelector(':scope > label')?.textContent || ''));
      if (!row) return { ok: false, reason: 'row missing: ' + label };
      if (kind === 'select') {
        const s = row.querySelector('select'); if (!s) return { ok: false, reason: 'select missing' };
        const allowed = [...s.options].map((o) => o.value);
        if (!allowed.includes(String(value))) return { ok: false, reason: 'option not available: ' + value, options: allowed };
        s.value = String(value); s.dispatchEvent(new Event('change', { bubbles: true })); return { ok: true, label, value: s.value, options: allowed };
      }
      const input = row.querySelector('input[type=range]') || row.querySelector('input[type=number]'); if (!input) return { ok: false, reason: 'range/number missing' };
      input.value = String(value); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, label, value: input.value, tag: input.tagName, type: input.type };
    }, { label, value, kind });
  }
  async function setWeatherPreview({ mode, season, intensity }) {
    const out = {};
    if (mode !== undefined) out.mode = await setPreviewRow('Weather', mode, 'select');
    if (season !== undefined) out.season = await setPreviewRow('Season', season, 'select');
    if (intensity !== undefined) out.intensity = await setPreviewRow('Intensity', intensity, 'number-or-range');
    return out;
  }

  async function setContactRow(label, value) {
    return await page.evaluate(({ label, value }) => {
      const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
      if (!card) return { ok: false, reason: 'Contact test card missing' };
      const row = [...card.querySelectorAll('.row')].find((r) => new RegExp('^\\s*' + label + '\\s*$', 'i').test(r.querySelector(':scope > label')?.textContent || ''));
      if (!row) return { ok: false, reason: 'row missing: ' + label };
      const s = row.querySelector('select'); if (!s) return { ok: false, reason: 'select missing' };
      const allowed = [...s.options].map((o) => o.value);
      if (!allowed.includes(String(value))) return { ok: false, reason: 'option not available: ' + value, options: allowed };
      s.value = String(value); s.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: s.value, options: allowed };
    }, { label, value });
  }
  async function setPreviewSurfaceMap(value) { return await setPreviewRow('Surface map', value, 'select'); }

  async function toggleDiag(id, want) {
    return await page.evaluate(({ id, want }) => { const el = document.getElementById(id); if (!el) return { ok: false, reason: 'missing' }; if (el.checked !== want) el.click(); return { ok: true, checked: el.checked }; }, { id, want });
  }
  async function clickToolbarButton(text) {
    const ok = await page.evaluate((text) => { const b = [...document.querySelectorAll('.vp-toolbar button')].find((x) => new RegExp('^\\s*' + text + '\\s*$').test((x.textContent || '').trim())); if (!b) return false; b.click(); return true; }, text);
    if (!ok) throw new Error('toolbar button not found: ' + text);
  }
  async function fitCamera() {
    await clickToolbarButton('Fit');
    await sleep(300); await waitCameraSettled(); await sleep(550);
  }

  async function captureOpening() {
    await waitFor('first rendered Studio frame', async () => (await page.evaluate(() => (window.pb?.world?.stats?.calls ?? 0) > 0)), 30000, 250);
    await sleep(1500);
    const day = await readState();
    if (!day) throw new Error('window.pb not available: Studio did not boot');
    const water = await waterProbe('opening');
    report.geometry.day = await projectTiles();
    await shot('studio-coral-day');
    report.states.opening = day;
    report.steps.day = { status: 'captured', hour: day.hour, weather: day.weather, water: water ? { waterPrograms: water.waterPrograms.length, waterProgramsOk: water.waterProgramsOk, allWaterMeshesVisible: water.allWaterMeshesVisible, programs: water.waterPrograms.map((p) => ({ name: p.name, type: p.type, cacheKeyTail: p.cacheKeyTail })) } : null };
  }

  async function captureAngles() {
    const info = await page.evaluate(() => {
      const s = [...document.querySelectorAll('.vp-toolbar select')].find((x) => [...x.options].some((o) => o.value === 'front') && [...x.options].some((o) => o.value === 'top'));
      return s ? { options: [...s.options].map((o) => ({ value: o.value, label: o.textContent })), value: s.value } : null;
    });
    report.controls.cameraSelect = info;
    if (!info) throw new Error('camera preset select not found in toolbar');
    const values = info.options.map((o) => o.value);
    const sideValue = values.includes('side') ? 'side' : values.includes('right') ? 'right' : values.includes('left') ? 'left' : null;
    const wanted = [['front', 'front'], ['side', sideValue], ['top', 'top']];
    for (const [name, actual] of wanted) {
      if (!actual) throw new Error('camera option missing for ' + name);
      const changed = await page.evaluate((actual) => { const s = [...document.querySelectorAll('.vp-toolbar select')].find((x) => [...x.options].some((o) => o.value === 'front') && [...x.options].some((o) => o.value === 'top')); if (!s) return false; s.value = actual; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value === actual; }, actual);
      if (!changed) throw new Error('camera option could not be selected: ' + actual);
      await sleep(350); await waitCameraSettled(); await sleep(550);
      const st = await readState();
      await shot('studio-coral-' + name);
      report.states[name] = st;
      if (name === 'top') report.geometry.top = await projectTiles();
      report.steps[name] = { status: 'captured', cameraOption: actual, camera: st.camera };
    }
    await fitCamera();
    report.states.fit = await readState();
    report.steps.fit = { status: 'captured', camera: report.states.fit.camera };
  }

  async function captureNavColliders() {
    const before = (await readState()).overlays;
    const nav = await toggleDiag('diag-nav', true); const col = await toggleDiag('diag-colliders', true);
    await sleep(1100);
    const state = await readState();
    if (!state.overlays.nav || !state.overlays.colliders) throw new Error('diagnostic overlays did not toggle: ' + JSON.stringify({ nav, colliders: col, overlays: state.overlays }));
    await shot('studio-coral-nav-colliders');
    report.states.navColliders = { ...state, overlaysBefore: before, diagToggles: { nav, colliders: col } };
    report.steps['nav-colliders'] = { status: 'captured', overlays: state.overlays };
    await toggleDiag('diag-nav', false); await toggleDiag('diag-colliders', false); await sleep(350);
    report.states.afterDiagOff = { overlays: (await readState()).overlays };
  }

  async function captureScale() {
    await clickToolbarButton('Scale');
    await sleep(300);
    await waitFor('Scale Reference Mode on', async () => (await page.evaluate(() => !!window.pb.vp.scale?.on)), 5000, 100);
    await sleep(1400);
    await shot('studio-coral-scale');
    const state = await readState();
    report.states.scale = state;
    report.steps.scale = { status: 'captured', scaleOn: state.scaleOn, camera: state.camera };
    await clickToolbarButton('Scale');
    await sleep(450);
    await waitFor('Scale Reference Mode off', async () => !(await page.evaluate(() => !!window.pb.vp.scale?.on)), 3000, 100);
    report.states.scaleOff = { scaleOn: (await readState()).scaleOn };
  }

  async function capturePanZoom() {
    const rect = await page.evaluate(() => { const r = window.pb.vp.canvas.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    report.observations.canvasRect = rect;
    const before = await readState();
    const sx = Math.round(rect.x + rect.w * 0.48); const sy = Math.round(rect.y + rect.h * 0.56);
    const dx = 120; const dy = 28;
    let panError = null;
    try {
      await page.mouse.move(sx, sy);
      await page.mouse.down();
      for (let i = 1; i <= 10; i++) { await page.mouse.move(Math.round(sx + dx * i / 10), Math.round(sy + dy * i / 10)); await sleep(25); }
      await page.mouse.up();
    } catch (e) { panError = String(e?.message ?? e); try { await page.mouse.up(); } catch { /* ignore */ } }
    await sleep(350); await waitCameraSettled(); await sleep(650);
    const after = await readState();
    const moved = Math.hypot(after.camera.pos[0] - before.camera.pos[0], after.camera.pos[1] - before.camera.pos[1], after.camera.pos[2] - before.camera.pos[2]);
    const targetMoved = before.camera.target && after.camera.target ? Math.hypot(after.camera.target[0] - before.camera.target[0], after.camera.target[1] - before.camera.target[1], after.camera.target[2] - before.camera.target[2]) : null;
    if (moved > 0.005 || (targetMoved !== null && targetMoved > 0.005)) {
      await shot('studio-coral-pan');
      report.steps.pan = { status: 'captured', action: 'real mouse drag left-button ' + dx + 'px,' + dy + 'px across canvas center', cameraBefore: before.camera, cameraAfter: after.camera, cameraMoveM: round(moved, 4), targetMoveM: round(targetMoved, 4), panError };
      report.states.pan = after;
    } else {
      report.steps.pan = { status: 'not-captured', reason: 'camera did not move after real drag', cameraBefore: before.camera, cameraAfter: after.camera, panError };
    }
    await fitCamera();
    report.states.afterPanFit = await readState();
  }

  async function captureDetailsAndCaustics() {
    for (const tileId of env.detailTiles) {
      await fitCamera();
      const p = await page.evaluate((tileId) => {
        const w = window.pb.world; const t = (w.resolvedTiles || []).find((x) => x.id === tileId);
        if (!t) return null;
        const r = window.pb.vp.canvas.getBoundingClientRect();
        const v = w.camera.position.clone().set(t.origin[0], t.origin[1] + 0.08, t.origin[2]).project(w.camera);
        return { px: Math.round(r.left + ((v.x + 1) / 2) * r.width), py: Math.round(r.top + ((1 - (v.y + 1) / 2)) * r.height), inFront: v.z > -1 && v.z < 1, rect: [r.left, r.top, r.width, r.height] };
      }, tileId);
      if (!p || !p.inFront) { report.steps['detail-' + tileId] = { status: 'not-captured', reason: 'tile not projected' }; continue; }
      const before = await readState();
      let wheelError = null;
      try {
        await page.mouse.move(p.px, p.py);
        for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -240, { label: 'zoom into ' + tileId }); await sleep(160); }
      } catch (e) { wheelError = String(e?.message ?? e); }
      await sleep(350); await waitCameraSettled(); await sleep(900);
      const after = await readState();
      const changed = before.camera.pos.some((v, i) => Math.abs(v - after.camera.pos[i]) > 0.01) || (before.camera.viewHeight !== null && after.camera.viewHeight !== null && Math.abs(before.camera.viewHeight - after.camera.viewHeight) > 0.05);
      if (!changed) { report.steps['detail-' + tileId] = { status: 'not-captured', reason: 'wheel zoom did not change camera', wheelError, before: before.camera, after: after.camera, click: p }; continue; }
      await shot('studio-coral-detail-' + tileId);
      report.states['detail-' + tileId] = after;
      report.steps['detail-' + tileId] = { status: 'captured', action: 'real mouse wheel -240 x4 at projected tile centre', projectedCursor: [p.px, p.py], cameraBefore: before.camera, cameraAfter: after.camera, wheelError };
      if (tileId === 'coral_lagoon') {
        try {
          const wa = await waterProbe('causticsA');
          await shot('studio-coral-caustics-a');
          await sleep(1400);
          const wb = await waterProbe('causticsB');
          await shot('studio-coral-caustics-b');
          const st = await readState();
          report.states.caustics = st;
          report.caustics = { frames: ['studio-coral-caustics-a.png', 'studio-coral-caustics-b.png'], intervalMs: 1400, uTimeA: wa?.uTime ?? null, uTimeB: wb?.uTime ?? null, perfNowA: wa?.perfNow ?? null, perfNowB: wb?.perfNow ?? null, causticUniformsA: wa?.waters?.map((w) => ({ uCausticStrength: w.uCausticStrength, uCausticScale: w.uCausticScale, uCausticSpeed: w.uCausticSpeed, uCausticColor: w.uCausticColor, causticBase: w.causticBase, causticQuality: w.causticQuality })) ?? [], causticUniformsB: wb?.waters?.map((w) => ({ uCausticStrength: w.uCausticStrength, uCausticScale: w.uCausticScale, uCausticSpeed: w.uCausticSpeed, uCausticColor: w.uCausticColor, causticBase: w.causticBase, causticQuality: w.causticQuality })) ?? [] };
          report.steps.caustics = { status: 'captured', note: 'two real captures at the same zoomed coral_lagoon camera ~1.4 s apart; whole-frame difference includes animated water/caustics, creatures and marine life', uTimeA: report.caustics.uTimeA, uTimeB: report.caustics.uTimeB };
        } catch (e) { report.steps.caustics = { status: 'not-captured', error: String(e?.stack ?? e) }; }
      }
    }
    await fitCamera();
    report.states.afterDetailsFit = await readState();
  }

  async function captureFootprints() {
    await goRail('weather', 'Weather & Surfaces');
    await waitFor('Contact test card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Contact test/.test(h.textContent || ''))), 6000);
    const mapSet = await setPreviewSurfaceMap('deformation');
    report.controls.weather = report.controls.weather || {};
    report.controls.weather.initialForContact = await readWeatherControls();
    const action = await setContactRow('Click action', 'walk');
    if (!action.ok || action.value !== 'walk') throw new Error('could not select Walk Curlet here: ' + JSON.stringify(action));
    await sleep(450);
    const plan = await page.evaluate(() => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world; const cam = w.camera; const rect = window.pb.vp.canvas.getBoundingClientRect(); const agent = w.agents[0];
      if (!agent) return null;
      const proj = (x, y, z) => { const v = cam.position.clone().set(x, y, z).project(cam); return { px: [Math.round(rect.left + ((v.x + 1) / 2) * rect.width), Math.round(rect.top + ((1 - (v.y + 1) / 2)) * rect.height)], inFront: v.z > -1 && v.z < 1 }; };
      const scan = (cell) => {
        const p = proj(cell.x, cell.y + 0.02, cell.z); if (!p.inFront) return null;
        if (p.px[0] < rect.left + 10 || p.px[0] > rect.right - 10 || p.px[1] < rect.top + 10 || p.px[1] > rect.bottom - 10) return null;
        const offsets = [[0, 0], [0, 7], [7, 0], [-7, 0], [0, -7], [11, 9], [-11, 9], [11, -9], [-11, -9], [17, 0], [-17, 0], [0, 17], [0, -17], [24, 0], [-24, 0], [0, 24], [0, -24], [26, 18], [-26, 18], [26, -18], [-26, -18], [34, 0], [-34, 0], [0, 34], [0, -34], [34, 24], [-34, 24], [34, -24], [-34, -24], [40, 14], [-40, 14], [40, -14], [-40, -14], [14, 40], [-14, 40], [14, -40], [-14, -40], [44, 0], [-44, 0], [0, 44], [0, -44], [46, 30], [-46, 30], [46, -30], [-46, -30]];
        for (const [ox, oy] of offsets) {
          const px = [p.px[0] + ox, p.px[1] + oy];
          if (px[0] < rect.left + 4 || px[0] > rect.right - 4 || px[1] < rect.top + 4 || px[1] > rect.bottom - 4) continue;
          const nx = ((px[0] - rect.left) / rect.width) * 2 - 1; const ny = -((px[1] - rect.top) / rect.height) * 2 + 1; const hit = w.pick(nx, ny);
          if (hit.kind === 'tile') {
            const sc = w.surface.at(hit.point.x, hit.point.z);
            if (sc && sc.index === cell.index) { const navHit = w.nav.cellAt(hit.point.x, hit.point.z); if (navHit && navHit.walkable) return { px, offset: [ox, oy], hit: [r(hit.point.x), r(hit.point.y), r(hit.point.z)], navCell: navHit.key, navCode: navHit.code }; }
          }
        }
        return null;
      };
      const all = w.surface.cells.map((c) => {
        const kind = w.surface.profile(c).kind; const nav = w.nav.cellAt(c.x, c.z); const dist = Math.hypot(c.x - agent.pos.x, c.z - agent.pos.z);
        return { c, kind, walkable: !!nav?.walkable, navCode: nav?.code ?? null, dist };
      }).filter((x) => x.kind !== 'water' && x.walkable && x.dist >= 0.55 && x.dist <= 3.6).sort((a, b) => Math.abs(a.dist - 1.15) - Math.abs(b.dist - 1.15)).slice(0, 28);
      const cells = all.map(({ c, kind, navCode, dist }) => { const click = scan(c); return { index: c.index, canonical: c.canonicalIndex, tile: c.terrain.tile.id, kind, navCode, dist: r(dist), center: [r(c.x), r(c.y), r(c.z)], deformBefore: r(w.surface.data[c.index + 5], 4), click }; });
      return { agent: { name: agent.name, pos: [r(agent.pos.x), r(agent.pos.y), r(agent.pos.z)], tile: w.nav.cellAt(agent.pos.x, agent.pos.z)?.tileId ?? null }, candidatesExamined: all.length, cells };
    });
    if (!plan) throw new Error('no agent in world');
    const clickable = plan.cells.filter((c) => c.click);
    report.steps.footprintsPlan = { action, mapSet, agent: plan.agent, candidatesExamined: plan.candidatesExamined, clickable: clickable.length, cells: plan.cells.map((c) => ({ index: c.index, tile: c.tile, kind: c.kind, dist: c.dist, clickable: !!c.click, deformBefore: c.deformBefore })) };
    if (!clickable.length) throw new Error('no clickable walkable dry surface cell found near Curlet');
    const primary = clickable[0];
    const readCell = async (index) => await page.evaluate((index) => { const w = window.pb.world; const a = w.agents[0]; const c = w.surface.cells.find((x) => x.index === index); const card = [...document.querySelectorAll('.panel section.card')].find((x) => /Contact test/.test(x.querySelector('h3')?.textContent || '')); const weather = [...document.querySelectorAll('.panel section.card')].find((x) => /Weather preview/.test(x.querySelector('h3')?.textContent || '')); return c ? { deform: w.surface.data[index + 5], wet: w.surface.data[index + 0], leaf: w.surface.data[index + 3], snow: w.surface.data[index + 2], agentPos: [a.pos.x, a.pos.y, a.pos.z], moving: a.moving(), dist: Math.hypot(a.pos.x - c.x, a.pos.z - c.z), steps: w.surfaceEvents.step ?? 0, displaced: w.surfaceEvents.displaced ?? 0, marks: Array.isArray(w.surface.marks) ? w.surface.marks.filter((m) => m && m.alpha > 0.01).length : null, status: card?.querySelector('p[role="status"]')?.textContent ?? null, readings: weather?.querySelector('p.small:not(.muted)')?.textContent ?? null, surface: w.surface.summary() } : null; }, index);
    await sleep(400);
    const before = await readState(); const beforeCell = await readCell(primary.index);
    const click = primary.click;
    await mouseClick(click.px[0], click.px[1], 'walk Curlet here for footprints');
    await sleep(250);
    const status = await page.evaluate(() => { const a = window.pb.world.agents[0]; const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || '')); return { moving: a.moving(), status: card?.querySelector('p[role="status"]')?.textContent ?? null }; });
    const t0 = Date.now(); let captured = null; let firstDelta = null; const timeline = [];
    for (let i = 0; i < 140 && Date.now() - t0 < 14000; i++) {
      await sleep(95);
      const s = await readCell(primary.index); if (!s) break;
      const sample = { t: Date.now() - t0, deform: round(s.deform, 4), moving: s.moving, dist: round(s.dist, 3), steps: s.steps, marks: s.marks, snow: round(s.snow, 4), wet: round(s.wet, 4), surfaceDeform: round(s.surface?.deformation, 6) };
      timeline.push(sample);
      const delta = s.deform - beforeCell.deform;
      if (!firstDelta && delta > 0.004) firstDelta = sample;
      if (delta > 0.004 && s.dist < 1.0) {
        const st = await readState();
        report.states.footprints = st;
        await shot('studio-coral-footprints');
        captured = { sample, status: s.status, readings: s.readings, marks: s.marks };
        break;
      }
      if (!s.moving && i > 10 && s.steps > beforeCell.steps) break;
    }
    const after = await readState(); const afterCell = await readCell(primary.index);
    report.steps.footprints = { status: captured ? 'captured' : 'not-captured', action: 'Weather & Surfaces > Contact test: Click action = Walk Curlet here; Surface map = deformation; real canvas click on nearest clickable dry walkable surface cell; polled surface deformation/marks', acceptedClick: click, statusAfterClick: status, chosenCell: { index: primary.index, canonical: primary.canonical, tile: primary.tile, kind: primary.kind, center: primary.center }, deformBefore: round(beforeCell?.deform, 5), deformAfterWalk: round(afterCell?.deform, 5), marksBefore: beforeCell?.marks ?? null, marksAfterWalk: afterCell?.marks ?? null, stepsBefore: beforeCell?.steps ?? null, stepsAfterWalk: afterCell?.steps ?? null, surfaceDeformationMeanBefore: before.surface?.deformation ?? null, surfaceDeformationMeanAfter: after.surface?.deformation ?? null, readingsBefore: before.readings, readingsAfter: after.readings, firstDelta, capturedAt: captured, timelineSamples: timeline.length, lastSamples: timeline.slice(-5) };
    report.interactions.footprints = { action: 'real canvas click to walk Curlet onto dry sand/ground with the shared deformation surface map enabled', result: report.steps.footprints.status, deformBefore: report.steps.footprints.deformBefore, deformAfter: report.steps.footprints.deformAfter, marksBefore: report.steps.footprints.marksBefore, marksAfter: report.steps.footprints.marksAfter, readingsBefore: before.readings, readingsAfter: after.readings };
    report.observations.footprints = captured ? 'Curlet walked to the clicked dry surface cell; deformation at the target cell moved from ' + report.steps.footprints.deformBefore + ' to ' + captured.sample.deform + ' and surface marks observed ' + JSON.stringify({ before: beforeCell?.marks, during: captured.marks }) + '. Screenshot captured with the real deformation surface debug map on.' : 'Walk click was ' + JSON.stringify(status) + '; no target-cell deformation delta > 0.004 was observed within the poll window.';
    try { await setContactRow('Click action', 'none'); await setPreviewSurfaceMap('off'); } catch { /* restore best effort */ }
    await sleep(350);
    report.states.afterFootprints = await readState();
  }

  async function captureEvening() {
    await goRail('lighting', 'Light & Environment');
    await waitFor('Time of day card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Time of day/.test(h.textContent || ''))), 6000);
    const timeCardInfo = await page.evaluate(() => { const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || '')); if (!tc) return null; const rect = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }; return { ranges: [...tc.querySelectorAll('input[type=range]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step, rect: rect(x) })), numbers: [...tc.querySelectorAll('input[type=number]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step })), checks: [...tc.querySelectorAll('input[type=checkbox]')].map((c) => ({ checked: c.checked, label: c.closest('label')?.textContent ?? '' })), quickButtons: [...tc.querySelectorAll('button')].map((b) => b.textContent.trim()), text: tc.innerText.slice(0, 500) }; });
    report.controls.lighting = { rail: 'Light & Environment', timeCard: timeCardInfo };
    if (!timeCardInfo || (!timeCardInfo.ranges.length && !timeCardInfo.numbers.length)) throw new Error('Hour control not found in Light & Environment');
    const hold = await page.evaluate(() => { const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || '')); const cb = [...(tc ? tc.querySelectorAll('label.check') : [])].find((l) => /hold time/i.test(l.textContent || ''))?.querySelector('input[type=checkbox]'); if (!cb) return { ok: false }; const was = cb.checked; if (!cb.checked) cb.click(); return { ok: true, was, checked: cb.checked, label: 'hold time' }; });
    await sleep(250);
    async function setHour(hour) {
      return await page.evaluate((hour) => { const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || '')); const input = tc?.querySelector('input[type=range]') || [...(tc ? tc.querySelectorAll('.row') : [])].find((r) => /^\s*Hour\s*$/i.test(r.querySelector(':scope > label')?.textContent || ''))?.querySelector('input[type=number]'); if (!input) return { ok: false }; input.value = String(hour); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); return { ok: true, sliderValue: input.value, type: input.type }; }, hour);
    }
    const set = await setHour(env.eveningHour);
    if (!hold.ok || !set.ok) throw new Error('could not drive hour control (hold=' + JSON.stringify(hold) + ', set=' + JSON.stringify(set) + ')');
    await sleep(350);
    const readout = await page.evaluate(() => { const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || '')); const row = tc ? [...tc.querySelectorAll('.row')].find((r) => /^\s*Hour\s*$/i.test(r.querySelector(':scope > label')?.textContent || '')) : null; return { hourRowText: row?.innerText ?? null, hourVal: row?.querySelector('.val')?.textContent ?? null }; });
    await sleep(2800);
    const evening = await readState(); evening.readout = readout; evening.requestedHour = env.eveningHour; evening.hourControls = { holdTime: hold, slider: set, rail: 'Light & Environment > Time of day > Hour' };
    report.states.evening = evening; await shot('studio-coral-evening');
    report.steps.evening = { status: 'captured', requestedHour: env.eveningHour, hourAtCapture: evening.hour, nightAtCapture: evening.night, hourValAtCapture: evening.hourVal, holdTimeHold: hold, sliderValueSet: set.sliderValue, readout };
    if (env.duskHour) {
      const setDusk = await setHour(env.duskHour); await sleep(2900);
      const dusk = await readState(); dusk.requestedHour = env.duskHour;
      report.states.dusk = dusk; await shot('studio-coral-dusk');
      report.steps.dusk = { status: 'captured', requestedHour: env.duskHour, hourAtCapture: dusk.hour, nightAtCapture: dusk.night, hourValAtCapture: dusk.hourVal, sliderValueSet: setDusk.sliderValue };
    }
    const restored = await setHour(env.restoreHour); await sleep(350);
    const holdOff = await page.evaluate(() => { const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || '')); const cb = [...(tc ? tc.querySelectorAll('label.check') : [])].find((l) => /hold time/i.test(l.textContent || ''))?.querySelector('input[type=checkbox]'); if (!cb) return { ok: false }; if (cb.checked) cb.click(); return { ok: true, checked: cb.checked }; });
    await sleep(1300);
    report.states.afterEveningRestore = await readState();
    report.steps.evening.holdTimeReleased = holdOff.ok ? !holdOff.checked : false; report.steps.evening.restoredHourSlider = restored.sliderValue; report.steps.evening.hourAfterRestore = report.states.afterEveningRestore.hour;
  }

  async function captureRain() {
    await goRail('weather', 'Weather & Surfaces');
    await waitFor('Weather preview card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Weather preview/.test(h.textContent || ''))), 6000);
    report.controls.weather = report.controls.weather || {};
    report.controls.weather.beforeRain = await readWeatherControls();
    const before = await readState();
    const changes = await setWeatherPreview({ mode: 'rain', season: env.rainSeason || before.weather?.season || 'summer', intensity: 0.8 });
    for (const k of ['mode', 'season', 'intensity']) { if (changes[k] && changes[k].ok === false) report.notes.push('rain control ' + k + ': ' + JSON.stringify(changes[k])); }
    if (!changes.mode || !changes.mode.ok) throw new Error('weather mode control failed: ' + JSON.stringify(changes.mode));
    await sleep(900);
    await waitFor('rain >= 0.5', async () => (await page.evaluate(() => window.pb.world.weather.rain)) >= 0.5, 12000, 250);
    await sleep(3600);
    const rain = await readState(); rain.controls = await readWeatherControls(); rain.changes = changes; rain.before = { hour: before.hour, weather: before.weather, surface: before.surface, surfaceEvents: before.surfaceEvents };
    const rainWater = await waterProbe('rain');
    report.states.rain = rain; await shot('studio-coral-rain');
    report.steps.rain = { status: 'captured', previewMode: rain.weather.previewMode, previewIntensity: rain.weather.previewIntensity, previewSeason: rain.weather.previewSeason, season: rain.weather.season, rain: rain.weather.rain, snow: rain.weather.snow, phase: rain.weather.phase, hour: rain.hour, readings: rain.readings, surface: rain.surface, wetnessBefore: before.surface?.wetness, controlChanges: changes, waterProgramsOk: rainWater?.waterProgramsOk ?? null };
    report.interactions.rain = { action: 'Weather & Surfaces: Weather preview mode=rain, Season=' + (env.rainSeason || before.weather?.season || 'summer') + ', Intensity=0.8; waited for effective rain >= 0.5 then ~3.6 s more', weatherBefore: before.weather, weatherAfter: rain.weather, readingsBefore: before.readings, readingsAfter: rain.readings, wetnessBefore: before.surface?.wetness, wetnessAfter: rain.surface?.wetness };
  }

  async function captureSnow() {
    await goRail('weather', 'Weather & Surfaces');
    await waitFor('Weather preview card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Weather preview/.test(h.textContent || ''))), 6000);
    const before = await readState();
    const changes = await setWeatherPreview({ mode: 'snow', season: 'winter', intensity: 0.85 });
    for (const k of ['mode', 'season', 'intensity']) { if (changes[k] && changes[k].ok === false) report.notes.push('snow control ' + k + ': ' + JSON.stringify(changes[k])); }
    if (!changes.mode || !changes.mode.ok) throw new Error('weather mode snow control failed: ' + JSON.stringify(changes.mode));
    await sleep(900);
    let reached = true;
    try { await waitFor('snow >= 0.5', async () => (await page.evaluate(() => window.pb.world.weather.snow)) >= 0.5, 10000, 250); } catch (e) { reached = false; report.notes.push('snow threshold not reached: ' + String(e?.message ?? e)); }
    await sleep(4000);
    const snow = await readState(); snow.changes = changes; snow.before = { hour: before.hour, weather: before.weather, surface: before.surface };
    const snowWater = await waterProbe('snow');
    report.states.snow = snow; await shot('studio-coral-snow');
    const effective = reached && (snow.weather?.snow ?? 0) > 0.05;
    report.steps.snow = { status: effective ? 'captured' : 'not-captured', previewMode: snow.weather?.previewMode, previewIntensity: snow.weather?.previewIntensity, previewSeason: snow.weather?.previewSeason, season: snow.weather?.season, rain: snow.weather?.rain, snow: snow.weather?.snow, hour: snow.hour, readings: snow.readings, surfaceSnowBefore: before.surface?.snow ?? null, surfaceSnowAfter: snow.surface?.snow ?? null, controlChanges: changes, thresholdReached: reached, waterProgramsOk: snowWater?.waterProgramsOk ?? null };
    report.interactions.snow = { action: 'Weather & Surfaces: Weather preview mode=snow, Season=winter, Intensity=0.85; waited for effective snow >= 0.5 then ~4 s more', weatherBefore: before.weather, weatherAfter: snow.weather, readingsBefore: before.readings, readingsAfter: snow.readings, snowCoverBefore: before.surface?.snow ?? null, snowCoverAfter: snow.surface?.snow ?? null };
  }

  async function restoreWeather() {
    await goRail('weather', 'Weather & Surfaces');
    const r = await setWeatherPreview({ mode: 'cycle', season: 'cycle', intensity: 0.8 });
    report.controls.weather.restore = r;
    await sleep(2200);
    report.states.afterWeatherRestore = await readState();
  }

  // ---------------------------------------------------------------- run
  try {
    task = await taskSpace(env.taskName);
    page = task.page('p1');
    await page.cdp('Log.enable'); await page.cdp('Runtime.enable'); await page.cdp('Network.enable');
    try { await page.cdp('Emulation.setDeviceMetricsOverride', env.viewport); } catch (e) { report.notes.push('Emulation.setDeviceMetricsOverride failed: ' + String(e?.message ?? e)); }
    let loaded = false; let lastLoadError = ''; const attempts = [];
    for (let attempt = 1; attempt <= 3 && !loaded; attempt++) {
      try {
        await page.goto(url); await sleep(600);
        const deadline = Date.now() + 60000; let probe = null;
        while (Date.now() < deadline) {
          try { probe = await page.evaluate(() => ({ pb: !!window.pb, fatal: (document.querySelector('#app pre.fatal')?.textContent ?? [...document.querySelectorAll('pre.fatal, .fatal')].map((e) => e.textContent).join(' ').slice(0, 600)) || null, diag: !!document.querySelector('#diag-nav'), ready: !!window.pb && !!document.querySelector('#diag-nav') })); } catch { probe = null; }
          if (probe && probe.fatal) break; if (probe && probe.ready) break; await sleep(350);
        }
        if (probe && probe.ready && !probe.fatal) { attempts.push({ attempt, ok: true }); loaded = true; }
        else if (probe && probe.fatal) { lastLoadError = 'fatal page: ' + String(probe.fatal).slice(0, 600); attempts.push({ attempt, ok: false, error: lastLoadError }); await sleep(3500); }
        else { lastLoadError = 'timed out waiting for world.pb and #diag-nav'; attempts.push({ attempt, ok: false, error: lastLoadError }); await sleep(2500); }
      } catch (e) { lastLoadError = String(e?.message ?? e); attempts.push({ attempt, ok: false, error: lastLoadError }); await sleep(2500); }
    }
    report.load = { attempts, ok: loaded };
    if (!loaded) throw new Error('Studio did not reach a ready UI: ' + lastLoadError);
    await sleep(4500);
    const boot = await page.evaluate(() => { const pb = window.pb; const w = pb && pb.world; return { pb: !!pb, agents: w?.agents?.length ?? 0, props: w?.props?.length ?? 0, tiles: w?.resolvedTiles?.length ?? 0, tileIds: (w?.resolvedTiles || []).map((t) => t.id), sceneId: pb?.store?.content?.scene?.meta?.id ?? pb?.store?.content?.scene?.id ?? null, sceneLabel: pb?.store?.content?.scene?.label ?? null, canvas: (() => { const c = pb?.vp?.canvas; return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })(), devicePixelRatio: window.devicePixelRatio, title: document.title, url: location.href, worldInfo: typeof w?.info === 'function' ? w.info() : null }; });
    report.info = { boot };
    const missingTiles = env.tileIds.filter((id) => !boot.tileIds.includes(id));
    if (!boot.pb || !boot.agents || boot.tiles !== 9 || missingTiles.length) throw new Error('Studio H04 world incomplete: ' + JSON.stringify({ boot, missingTiles }));
    report.sceneProbe = { tileIds: boot.tileIds, props: await page.evaluate(() => (window.pb.world.props || []).map((p) => ({ tile: p.tileId, slot: p.slotId, objectId: p.objectId ?? p.def?.id ?? null, representation: p.representation ?? null, materialKeys: p.pickables?.map((m) => m.name ?? null)?.slice(0, 16) ?? [] })) ) };

    const steps = [
      ['day', () => captureOpening()],
      ['angles', () => captureAngles()],
      ['nav-colliders', () => captureNavColliders()],
      ['scale', () => captureScale()],
      ['pan', () => capturePanZoom()],
      ['details', () => captureDetailsAndCaustics()],
      ['footprints', () => captureFootprints()],
      ['evening', () => captureEvening()],
      ['rain', () => captureRain()],
      ['snow', () => captureSnow()],
      ['weather-restore', () => restoreWeather()],
    ];
    for (const [name, fn] of steps) {
      try { await fn(); if (name === 'day') report.primaryDone = true; }
      catch (e) { report.steps[name] = { status: 'failed', error: String(e?.stack ?? e) }; report.primaryFailures.push({ name, error: String(e?.message ?? e) }); report.notes.push('step failed: ' + name + ': ' + String(e?.message ?? e)); }
    }
    try { await sleep(700); const finalState = await readState(); report.states.final = finalState; const finalWater = await waterProbe('final'); report.info = { ...(report.info || {}), title: await page.title(), url: await page.evaluate(() => location.href), scene: { id: boot.sceneId, label: boot.sceneLabel, tiles: boot.tileIds }, canvas: await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, width: c.width, height: c.height, css: [c.clientWidth, c.clientHeight], rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }; })), hud: finalState?.hud ?? [], stats: finalState?.stats ?? null, worldInfo: finalState?.worldInfo ?? null, weather: finalState?.weather ?? null, clock: finalState ? { hour: finalState.hour, ...finalState.clock } : null, readings: finalState?.readings ?? null, panelTitle: finalState?.panelTitle ?? null, finalWater: finalWater ? { waterProgramsOk: finalWater.waterProgramsOk, allWaterMeshesVisible: finalWater.allWaterMeshesVisible, waters: finalWater.waters.length } : null };
      report.ok = report.primaryFailures.length === 0;
    } catch (e) { report.notes.push('final state probe failed: ' + String(e?.message ?? e)); report.ok = report.primaryFailures.length === 0; }
  } catch (e) {
    fatal = e; report.error = String(e?.stack ?? e); report.ok = false;
  } finally {
    if (page) {
      try {
        const events = await page.events(); const evs = Array.isArray(events) ? events : events.events ?? []; const host2 = host;
        const appRelevant = (s) => s.includes(host2) || s.includes('127.0.0.1:' + new URL(url).port) || !/https?:\/\/|chrome:\/\//.test(s);
        for (const e of evs) {
          if (!e || !e.method) continue; const p = e.params || {};
          if (e.method === 'Runtime.exceptionThrown') { const d = p.exceptionDetails || {}; const text = d.exception?.description || d.text || 'exception'; const where = [d.url, ...((d.stackTrace?.callFrames || []).map((f) => f.url))].filter(Boolean).join(' '); if (appRelevant(where + ' ' + text)) report.browserErrors.push({ kind: 'exception', method: e.method, text: String(text).slice(0, 1800), url: d.url || null }); }
          else if (e.method === 'Log.entryAdded') { const en = p.entry || {}; const text = en.text || ''; const s = JSON.stringify(en); const ours = appRelevant((en.url || '') + ' ' + text) || appRelevant(s); if (en.level === 'error') { if (ours) { const rec = { kind: 'log', method: e.method, level: en.level, text: String(text).slice(0, 1600), url: en.url || null, source: en.source || null }; report.browserErrors.push(rec); if (isWebglProblem(text)) report.webglErrors.push(rec); } } else if (en.level === 'warning' || en.level === 'warn') { const webgl = isWebglProblem(text) || en.source === 'rendering' || /\[\.WebGL-|useProgram|glDraw|GL_INVALID/.test(text); if (ours || webgl) { if (report.consoleMessages.length < 80) report.consoleMessages.push({ type: 'log-warning', source: en.source || null, text: String(text).slice(0, 800), url: en.url || null }); if (webgl) report.webglErrors.push({ kind: 'log-warning', method: e.method, level: en.level, source: en.source || null, text: String(text).slice(0, 1600), url: en.url || null }); } } }
          else if (e.method === 'Runtime.consoleAPICalled') { const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '); const where = [...((p.stackTrace?.callFrames || []).map((f) => f.url))].filter(Boolean).join(' '); if (p.type === 'error') { if (appRelevant(where + ' ' + text)) { const rec = { kind: 'console', method: e.method, type: 'error', text: String(text).slice(0, 1600), url: where || null }; report.browserErrors.push(rec); if (isWebglProblem(text)) report.webglErrors.push(rec); } } else if (p.type === 'warning' || p.type === 'warn') { if (appRelevant(where + ' ' + text) || isWebglProblem(text)) { if (report.consoleMessages.length < 80) report.consoleMessages.push({ type: p.type, text: String(text).slice(0, 800), url: where || null }); if (isWebglProblem(text)) report.webglErrors.push({ kind: 'console-warning', method: e.method, type: p.type, text: String(text).slice(0, 1600), url: where || null }); } } }
          else if (e.method === 'Network.responseReceived') { const resp = p.response || {}; const ru = resp.url || ''; if (ru.startsWith(host2) || ru.startsWith('http://127.0.0.1:' + new URL(url).port)) { if (/\/assets\/environment\//.test(ru) && report.assetsLoaded.length < 400) report.assetsLoaded.push({ file: ru.split('/').pop().split('?')[0], path: new URL(ru).pathname, status: resp.status, mime: resp.mimeType }); if (resp.status >= 400) report.failedRequests.push({ kind: 'http', status: resp.status, url: ru }); } }
          else if (e.method === 'Network.loadingFailed') { const ru = p.request?.url || ''; if (ru.includes(host2)) report.failedRequests.push({ kind: 'loadingFailed', error: p.errorText || null, url: ru || null, type: p.type || null }); }
        }
        report.eventSummary = { total: evs.length, runtimeMethods: [...new Set(evs.map((e) => e.method).filter((m) => /Runtime|Log\.|Network\.(responseReceived|loadingFailed)/.test(m || '')))].slice(0, 30) };
      } catch (e) { report.notes.push('event collection failed: ' + String(e?.message ?? e)); }
    }
    report.generatedAt = new Date().toISOString();
    try { await fs.writeFile(dir + '/' + (env.reportName || 'studio-report.json'), JSON.stringify(report, null, 2) + '\n'); } catch (e) { console.error('CORAL_REPORT_WRITE_FAILED', String(e)); }
    try { if (task) await task.finish({ keep: [] }); } catch { /* ignore */ }
  }
  const summary = { ok: report.ok, browserErrors: report.browserErrors.length, webglErrors: report.webglErrors.length, failedRequests: report.failedRequests.length, waterOk: Object.fromEntries(Object.entries(report.waterProbe || {}).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms.length }])), captures: report.captures.map((c) => ({ name: c.name, bytes: c.bytes })), steps: Object.fromEntries(Object.entries(report.steps).map(([k, v]) => [k, v.status])), primaryFailures: report.primaryFailures, error: report.error ?? null };
  console.log('CORAL_CAPTURE_SUMMARY ' + JSON.stringify(summary));
}

// ---------------------------------------------------------------------------------------------------------------
// Launcher
// ---------------------------------------------------------------------------------------------------------------
let vite = null;
let viteLog = '';
const startedAt = new Date().toISOString();
let models = [];
let readyWaitedMs = 0;
let beforeAssets = null;
let afterAssets = null;
let beforeContent = null;
let afterContent = null;
try {
  const ready = await waitForReady();
  models = ready.models; readyWaitedMs = ready.waitedMs;
  beforeAssets = assetSnapshot(models);
  beforeContent = {};
  for (const rel of CONTENT_FILES) beforeContent[rel] = fileStamp(resolve(ROOT, rel));
  log('ready after ' + Math.round(readyWaitedMs / 1000) + 's; H04 GLBs: ' + models.map((m) => m.id + '=' + (beforeAssets.glbs[m.id]?.bytes ?? 'MISSING')).join(' '));
  for (const name of readdirSync(outDir)) {
    if (/^studio-coral-.*\.png$/.test(name) || name === 'studio-report.json' || name === 'studio-coral-frame-diff.json') { try { unlinkSync(join(outDir, name)); } catch { /* ignore */ } }
  }
  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  vite.stdout.on('data', (d) => { viteLog += String(d); });
  vite.stderr.on('data', (d) => { viteLog += String(d); });
  const t0 = Date.now(); let up = false;
  while (Date.now() - t0 < 40000) {
    if (vite.exitCode !== null) break;
    try { const r = await fetch(base + '/'); if (r.ok) { up = true; break; } } catch { /* not up yet */ }
    await sleep(250);
  }
  if (!up) throw new Error('Vite did not start on ' + base + ' (exit=' + vite.exitCode + ')\\n' + viteLog.slice(-1800));
  log('Vite up on ' + base + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  const env = { dir: outDir, url: pageUrl, host: base, viewport: VIEWPORT, eveningHour, duskHour, restoreHour: 13.4, rainSeason: 'summer', detailTiles: DETAIL_TILES, tileIds: TILE_IDS, reportName: 'studio-report.json', taskName: 'Coral Lagoon Studio Evidence' };
  const browserScript = '(' + browserSession.toString() + ')(' + JSON.stringify(env) + ').catch((e) => { console.error("CORAL_BROWSER_FATAL", e && e.stack || String(e)); process.exitCode = 1; });\n';
  const res = spawnSync('ego-browser', ['nodejs'], { input: browserScript, encoding: 'utf8', timeout: 420000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  if (res.error) throw res.error;
  const egoOut = String(res.stdout || '').trim(); const egoErr = String(res.stderr || '').trim();
  if (res.status !== 0) log('ego-browser exit ' + res.status + '\\n--- stderr tail ---\\n' + egoErr.slice(-3500) + '\\n--- stdout tail ---\\n' + egoOut.slice(-2000));
  if (!existsSync(reportPath)) throw new Error('studio-report.json was not written (ego exit ' + res.status + ').\\n' + egoErr.slice(-3000));
  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  afterAssets = assetSnapshot(models);
  afterContent = {};
  for (const rel of CONTENT_FILES) afterContent[rel] = fileStamp(resolve(ROOT, rel));
  const assetsStable = JSON.stringify(beforeAssets.glbs) === JSON.stringify(afterAssets.glbs);
  const contentStable = JSON.stringify(beforeContent) === JSON.stringify(afterContent);
  let frameDiff = null;
  const ca = join(outDir, 'studio-coral-caustics-a.png'); const cb = join(outDir, 'studio-coral-caustics-b.png');
  if (existsSync(ca) && existsSync(cb)) {
    try {
      const sharp = (await import('sharp')).default;
      const [A, B] = await Promise.all([sharp(ca).raw().toBuffer({ resolveWithObject: true }), sharp(cb).raw().toBuffer({ resolveWithObject: true })]);
      if (A.info.width === B.info.width && A.info.height === B.info.height && A.info.channels === B.info.channels) {
        let changed = 0; let sum = 0; let max = 0; const n = A.data.length;
        for (let i = 0; i < n; i++) { const d = Math.abs(A.data[i] - B.data[i]); if (d > 0) { sum += d; max = Math.max(max, d); if ((i % A.info.channels) === 0) { let pix = 0; for (let c = 0; c < A.info.channels; c++) pix = Math.max(pix, Math.abs(A.data[i + c] - B.data[i + c])); if (pix > 4) changed++; } } }
        const totalPixels = A.info.width * A.info.height;
        frameDiff = { files: ['studio-coral-caustics-a.png', 'studio-coral-caustics-b.png'], width: A.info.width, height: A.info.height, channels: A.info.channels, intervalMs: report.caustics?.intervalMs ?? null, changedPixelsOver4: changed, changedFractionOver4: Math.round((changed / totalPixels) * 10000) / 10000, meanAbsDiffAllChannels: Math.round((sum / n) * 10000) / 10000, maxAbsDiff: max, sha256A: sha256(readFileSync(ca)), sha256B: sha256(readFileSync(cb)), framesDiffer: sha256(readFileSync(ca)) !== sha256(readFileSync(cb)), note: 'whole-frame pixel comparison at the same stationary zoomed camera; includes animated water/caustics plus creatures, marine life, particles and lighting, so it is not an isolated caustic measurement' };
      } else frameDiff = { error: 'image shapes differ' };
    } catch (e) { frameDiff = { error: String(e?.message ?? e) }; }
  }
  if (frameDiff) { report.frameDiff = frameDiff; writeFileSync(join(outDir, 'studio-coral-frame-diff.json'), JSON.stringify(frameDiff, null, 2) + '\n'); }
  report.provenance = { script: 'tools/evidence/coral-lagoon-studio.mjs', node: process.version, port, viewport: VIEWPORT, startedAt, finishedAt: new Date().toISOString(), arguments: { eveningHour, duskHour, assetWaitSec, assetStabilitySec }, expectedModels: models.map((m) => ({ id: m.id, path: m.path })), readyWaitedMs, assetsBefore: beforeAssets, assetsAfter: afterAssets, assetsStableDuringRun: assetsStable, contentBefore: beforeContent, contentAfter: afterContent, contentStableDuringRun: contentStable, egoExitStatus: res.status, egoStdoutTail: egoOut.slice(-1000), egoStderrTail: egoErr.slice(-1000) };
  report.capturesOnDisk = {};
  for (const name of readdirSync(outDir).filter((f) => f.endsWith('.png')).sort()) report.capturesOnDisk[name] = statSync(join(outDir, name)).size;
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');

  const missingMandatory = MANDATORY.filter((n) => !existsSync(join(outDir, n + '.png')) || statSync(join(outDir, n + '.png')).size < 20000);
  const missingOptional = OPTIONAL.filter((n) => !existsSync(join(outDir, n + '.png')) || statSync(join(outDir, n + '.png')).size < 12000);
  const loadedPaths = new Set((report.assetsLoaded || []).filter((a) => a.status === 200).map((a) => a.path));
  const missingExpectedAssets = models.map((m) => '/' + m.path).filter((p) => !loadedPaths.has(p));
  const expectedSupportAssets = ['/assets/environment/tree-lab/tree_coconut.runtime.glb', '/assets/environment/tree-lab/tree_grape.runtime.glb'].filter((p) => !loadedPaths.has(p));
  const errs = report.browserErrors || []; const webgl = report.webglErrors || [];
  const wp = report.waterProbe || {};
  const waterOk = !!(wp.opening && wp.opening.waterProgramsOk && wp.opening.allWaterMeshesVisible && wp.final && wp.final.waterProgramsOk && wp.final.allWaterMeshesVisible);
  const summary = {
    ok: report.ok === true && report.primaryFailures?.length === 0 && errs.length === 0 && webgl.length === 0 && waterOk && missingMandatory.length === 0 && missingExpectedAssets.length === 0 && assetsStable && contentStable && res.status === 0,
    generatedAt: report.generatedAt, outDir, browserErrors: errs.length, browserErrorDetails: errs.slice(0, 8), webglErrors: webgl.length, webglErrorDetails: webgl.slice(0, 8),
    waterProbe: Object.fromEntries(Object.entries(wp).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms, waters: v.waters }])),
    failedRequests: report.failedRequests || [], missingMandatory, missingOptional, missingExpectedAssets, missingExpectedSupportAssets: expectedSupportAssets,
    captures: report.captures, capturesOnDisk: report.capturesOnDisk, steps: Object.fromEntries(Object.entries(report.steps || {}).map(([k, v]) => [k, v.status])), primaryFailures: report.primaryFailures || [],
    info: report.info ? { title: report.info.title, url: report.info.url, canvas: report.info.canvas, stats: report.info.stats, worldInfo: report.info.worldInfo, weather: report.info.weather, clock: report.info.clock, hud: report.info.hud, readings: report.info.readings } : null,
    interactions: Object.fromEntries(Object.entries(report.interactions || {}).map(([k, v]) => [k, { action: v.action, result: v.result ?? v.status ?? 'recorded' }])),
    frameDiff, error: report.error ?? null, assetsStableDuringRun: assetsStable, contentStableDuringRun: contentStable, contentChangedFiles: Object.keys(beforeContent).filter((k) => JSON.stringify(beforeContent[k]) !== JSON.stringify(afterContent?.[k])), expectedModels: models.map((m) => m.id), assetsLoadedCount: (report.assetsLoaded || []).length,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (report.error) throw new Error('Browser session failed: ' + report.error);
  if (report.primaryFailures?.length) throw new Error('Primary Studio step(s) failed: ' + JSON.stringify(report.primaryFailures));
  if (missingMandatory.length) throw new Error('Mandatory captures missing/too small: ' + missingMandatory.join(', '));
  if (!report.ok) throw new Error('Browser session did not complete (report.ok is false)');
  if (errs.length) throw new Error('Studio reported ' + errs.length + ' browser console/runtime error(s): ' + JSON.stringify(errs.slice(0, 3)));
  if (webgl.length) throw new Error('Studio reported ' + webgl.length + ' WebGL/shader warning(s): ' + JSON.stringify(webgl.slice(0, 3)));
  if (!waterOk) throw new Error('Water health probe failed: ' + JSON.stringify(Object.fromEntries(Object.entries(wp).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms }]))).slice(0, 1800));
  if (missingExpectedAssets.length) throw new Error('Expected authored H04 GLBs were not loaded by the Studio: ' + missingExpectedAssets.join(', '));
  if (!assetsStable) throw new Error('Authored H04 GLBs changed on disk during the browser capture; rerun after authors settle.');
  if (!contentStable) throw new Error('Content files changed during the browser capture: ' + Object.keys(beforeContent).filter((k) => JSON.stringify(beforeContent[k]) !== JSON.stringify(afterContent?.[k])).join(', '));
  if (res.status !== 0) throw new Error('ego-browser exited with status ' + res.status);
  process.exitCode = 0;
} catch (e) {
  console.error('[coral-studio] FAILED:', String(e?.stack ?? e));
  if (viteLog) console.error('[coral-studio] vite log tail:\\n' + viteLog.slice(-2500));
  try { if (!existsSync(reportPath)) writeFileSync(reportPath, JSON.stringify({ ok: false, generatedAt: new Date().toISOString(), stage: 'launcher', error: String(e?.stack ?? e), startedAt, assetsBefore: beforeAssets }, null, 2) + '\n'); } catch { /* ignore */ }
  process.exitCode = 1;
} finally {
  try { if (vite && !vite.killed) vite.kill(); } catch { /* ignore */ }
}
