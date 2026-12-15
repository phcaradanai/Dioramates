/**
 * Studio evidence capture for Habitat 03 - Autumn Hollow.
 *
 * Launches an isolated Vite server, waits until the 14 Autumn Hollow GLBs (plus the reused owner-maple runtime) are on
 * disk and stable, drives the real Studio through ego-browser (`window.pb` is only READ for observation; every state
 * change goes through the real Studio controls or real mouse clicks on the canvas), and writes screenshots plus
 * `studio-report.json` under `reports/autumn-hollow/studio-shots/`.
 *
 * Captures (mandatory): day, front, side, top, nav-colliders, scale, evening, rain.
 * Captures (optional, recorded honestly as captured / not-captured): leaves-falling, leaf-pile, creature-leaves, leaf-pond.
 * Extras: studio-autumn-dusk.png (supplementary 19.2 h frame showing lantern glow), leaves-falling-b.png, creature-leaves-2.png,
 *         after-walk.png, leaf-pond-floating.png.
 *
 * Health gates (a run fails if any of these fail): zero Runtime/Log/console errors, zero WebGL warnings such as
 * "useProgram: program not valid" / THREE.WebGLProgram shader errors, and a waterProbe at opening + rain + final showing the
 * water programs are runnable with no logs and every water mesh is in the scene.
 *
 * Modes:
 *   (default)      full capture; removes previous studio-autumn-*.png first so a failed step can never look like a stale success.
 *   --pond-only    re-capture only the Behavior pond-leaf drop against the existing captures (merges into studio-report.json;
 *                  raw pond run kept in studio-pond-report.json). Used after the 17:32 behavior.ts pond-target fix.
 *   --poke-maple   optional Play-mode click on a maple canopy to add a leaf burst to the falling-leaves frame.
 *
 * Usage: node tools/evidence/autumn-studio.mjs [--port 5182] [--out reports/autumn-hollow/studio-shots]
 *          [--evening-hour 18.6] [--dusk-hour 19.2] [--asset-wait 1500] [--asset-stability 15] [--poke-maple] [--pond-only]
 *
 * No content, scene or source file is written by this script; it is read-only evidence.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const next = process.argv[i + 1];
  return next === undefined || next.startsWith('--') ? true : next;
};
const port = Number(arg('port', '5182'));
const base = `http://127.0.0.1:${port}`;
const pageUrl = `${base}/?scene=autumn-hollow#scene`;
const outDir = resolve(ROOT, String(arg('out', 'reports/autumn-hollow/studio-shots'))).replaceAll('\\', '/');
const eveningHour = Number(arg('evening-hour', '18.6'));
const duskHour = Number(arg('dusk-hour', '19.2'));
const assetWaitSec = Number(arg('asset-wait', '1500'));
const assetStabilitySec = Number(arg('asset-stability', '15'));
const pokeMaple = arg('poke-maple', false) === true;
const pondOnly = arg('pond-only', false) === true;
const VIEWPORT = { width: 1920, height: 1440, deviceScaleFactor: 1, mobile: false };
mkdirSync(outDir, { recursive: true });

const AUTUMN_GLBS = [
  'woodland_waterfall', 'woodland_bridge', 'hollow_log_retreat', 'lantern_post', 'pumpkin_patch', 'rustic_fence',
  'tree_stump', 'fallen_branch', 'woodland_mushrooms', 'acorn_forage', 'autumn_rocks', 'autumn_bush',
  'autumn_leaf_pile', 'cattail_reeds',
];
const SUPPORT_FILES = [
  'public/assets/environment/tree-lab/tree_v2.runtime.glb',
  'public/assets/environment/visuals/tree_v2/color.png',
  'public/assets/environment/visuals/tree_v2/nd.png',
  'public/assets/environment/visuals/tree_v2/impostor.json',
];
const CONTENT_FILES = ['content/scenes/autumn-hollow.json', 'content/objects.json', 'content/environment.json', 'content/materials.json', 'content/palette.json'];
const MANDATORY = ['studio-autumn-day', 'studio-autumn-front', 'studio-autumn-side', 'studio-autumn-top', 'studio-autumn-nav-colliders', 'studio-autumn-scale', 'studio-autumn-evening', 'studio-autumn-rain'];
const OPTIONAL = ['studio-autumn-leaves-falling', 'studio-autumn-leaf-pile', 'studio-autumn-creature-leaves', 'studio-autumn-leaf-pond'];

const log = (...a) => console.error('[autumn-studio]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16);
const stamp = (file) => {
  try { const s = statSync(file); return { bytes: s.size, mtime: new Date(s.mtimeMs).toISOString() }; } catch { return null; }
};

function assetSnapshot() {
  const out = { glbs: {}, support: {}, content: {} };
  for (const name of AUTUMN_GLBS) {
    const p = join(ROOT, 'public/assets/environment/autumn', `${name}.glb`);
    const s = stamp(p);
    out.glbs[name] = s ? { ...s, sha256: sha256(p) } : null;
  }
  for (const rel of SUPPORT_FILES) out.support[rel.split('/').pop()] = stamp(join(ROOT, rel));
  for (const rel of CONTENT_FILES) {
    const p = join(ROOT, rel);
    const s = stamp(p);
    out.content[rel] = s ? { ...s, sha256: sha256(p) } : null;
  }
  return out;
}

/** Wait until every Autumn GLB exists, is non-empty, has a GLB magic header, and the whole set has been stable for `assetStabilitySec`. */
async function waitForAssets() {
  if (assetWaitSec <= 0) { log('asset wait disabled'); return; }
  const t0 = Date.now();
  let lastSig = '';
  let stableSince = 0;
  let nextNotice = 0;
  for (;;) {
    const missing = [];
    const sig = [];
    for (const name of AUTUMN_GLBS) {
      const p = join(ROOT, 'public/assets/environment/autumn', `${name}.glb`);
      try {
        const s = statSync(p);
        if (s.size < 256) { missing.push(`${name}(tiny:${s.size})`); continue; }
        const fd = readFileSync(p).subarray(0, 4).toString('latin1');
        if (fd !== 'glTF') { missing.push(`${name}(bad-magic:${JSON.stringify(fd)})`); continue; }
        sig.push(`${name}:${s.size}:${s.mtimeMs}`);
      } catch { missing.push(name); }
    }
    for (const rel of SUPPORT_FILES) {
      const p = join(ROOT, rel);
      try { const s = statSync(p); if (s.size > 0) sig.push(`${rel}:${s.size}:${s.mtimeMs}`); else missing.push(rel); } catch { missing.push(rel); }
    }
    const now = Date.now();
    const all = missing.length === 0;
    const signature = sig.join('|');
    if (all && signature === lastSig) {
      if (!stableSince) stableSince = now;
      if (now - stableSince >= assetStabilitySec * 1000) {
        log(`assets ready and stable for ${assetStabilitySec}s after ${((now - t0) / 1000).toFixed(1)}s`);
        return;
      }
    } else {
      stableSince = 0;
      lastSig = signature;
    }
    if (now - t0 > assetWaitSec * 1000) {
      throw new Error(`Timed out after ${assetWaitSec}s waiting for Autumn Hollow assets. Still missing: ${missing.join(', ') || 'stability'}`);
    }
    if (now >= nextNotice) {
      log(`waiting for assets: ${AUTUMN_GLBS.length - missing.filter((m) => !m.includes('/')).length}/${AUTUMN_GLBS.length} GLBs present` +
        (missing.length ? ` (missing: ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ', ...' : ''})` : ' - waiting for stability'));
      nextNotice = now + 20000;
    }
    await sleep(2000);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Browser-side session. This function is serialized (toString) and executed by `ego-browser nodejs`, so it must not
// close over any launcher variable: everything it needs arrives in `env`.
// ---------------------------------------------------------------------------------------------------------------
async function browserSession(env) {
  const assert = (await import('node:assert/strict')).default;
  const fs = await import('node:fs/promises');
  const dir = env.dir;
  const url = env.url;
  const host = env.host;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const report = {
    ok: false,
    generatedAt: new Date().toISOString(),
    startedAt: new Date().toISOString(),
    url,
    viewport: env.viewport,
    browserErrors: [],
    webglErrors: [],
    consoleMessages: [],
    failedRequests: [],
    assetsLoaded: [],
    notes: [],
    controls: {},
    states: {},
    geometry: {},
    captures: [],
    steps: {},
    interactions: {},
    observations: {},
  };
  let task = null;
  let page = null;
  let fatal = null;

  // WebGL / shader trouble shows up as browser *warnings* ("useProgram: program not valid", THREE.WebGLProgram shader
  // errors, GL_INVALID_* etc.), not as uncaught exceptions or Log errors. Treat any of these as a failed capture.
  const isWebglProblem = (text) => /useProgram:\s*program not valid|program not valid|WebGLProgram|Shader Error|VALIDATE_STATUS|ERROR:\s*\d+:\d+|GL_INVALID_(OPERATION|VALUE|FRAMEBUFFER_OPERATION)|invalid (program|shader)|failed to compile|shader compile|linkProgram|fragment shader.*error|vertex shader.*error/i.test(String(text || ''));

  // ---------------------------------------------------------------- small helpers
  const round = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);

  async function shot(name) {
    const file = dir + '/' + name + '.png';
    let returned;
    try { returned = await page.screenshot({ path: file }); } catch (e) {
      await sleep(350);
      returned = await page.screenshot({ path: file });
    }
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

  async function waitCameraSettled(timeout = 6000) {
    const t0 = Date.now();
    let prev = null;
    while (Date.now() - t0 < timeout) {
      await sleep(170);
      const p = await page.evaluate(() => window.pb.world.camera.position.toArray());
      if (prev && Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) < 0.003) return true;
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
      const cards = [...document.querySelectorAll('.panel section.card')];
      const card = (re) => cards.find((c) => re.test(c.querySelector('h3')?.textContent || ''));
      const weatherCard = card(/Weather preview/);
      const contactCard = card(/Contact test/);
      const nowCard = card(/^Now$/);
      const timeCard = card(/Time of day/);
      const hourVal = timeCard ? [...timeCard.querySelectorAll('.row')].find((row) => /^\s*Hour\s*$/i.test(row.querySelector(':scope > label')?.textContent || ''))?.querySelector('.val')?.textContent ?? null : null;
      const readings = weatherCard ? weatherCard.querySelector('p.small:not(.muted)')?.textContent ?? null : null;
      const contactStatus = contactCard ? contactCard.querySelector('p[role="status"]')?.textContent ?? null : null;
      const summary = w.surface ? w.surface.summary() : null;
      const usage = {};
      for (const kind of ['leaf', 'petal', 'dust', 'splash', 'sparkle', 'flake', 'clump']) {
        try { usage[kind] = w.particles.usage(kind); } catch { /* not available */ }
      }
      return {
        hour: r(w.clock.hour, 4),
        hourVal,
        night: r(w.night, 4),
        clock: { paused: w.clock.paused, mode: w.clock.mode, speed: w.clock.speed, fixedHour: w.clock.fixedHour },
        weather: {
          season: w.weather.season, rain: r(w.weather.rain), snow: r(w.weather.snow), phase: w.weather.phase, precipType: w.weather.precipType,
          previewMode: w.weather.previewMode ?? null, previewIntensity: r(w.weather.previewIntensity), previewSeason: w.weather.previewSeasonName ?? null,
          temperature: r(w.weather.temperature, 2), seasons: { ...w.weather.seasons },
        },
        agents: w.agents.map((a) => ({ id: a.id, name: a.name, pos: [r(a.pos.x), r(a.pos.y), r(a.pos.z)], moving: typeof a.moving === 'function' ? a.moving() : null, doing: a.brain?.current?.id ?? (a.brain?.sleeping ? 'asleep' : 'idle'), brainPaused: !!a.brain?.paused })),
        camera: { mode: w.cameraMode, framing: w.rig?.framing ?? null, yaw: r(w.rig?.yaw), pitch: r(w.rig?.pitch), fov: r(w.rig?.fov), zoom: r(w.rig?.zoom), pos: w.camera.position.toArray().map((v) => r(v)) },
        interact: pb.vp.interact,
        overlays: { ...pb.vp.overlays },
        scaleOn: !!pb.vp.scale?.on,
        simPaused: pb.vp.paused,
        surface: summary ? { wetness: r(summary.wetness, 4), water: r(summary.water, 4), snow: r(summary.snow, 4), leaves: r(summary.leaves, 4), deformation: r(summary.deformation, 4) } : null,
        surfaceEvents: { ...w.surfaceEvents, rainHits: { ...w.surfaceEvents.rainHits } },
        causal: { ...w.causal },
        waters: (w.waters || []).map((wa, i) => ({ i, debris: wa.debris?.count ?? null, debrisCap: wa.debris?.cap ?? null })),
        leafParticles: usage.leaf ?? null,
        particlePools: usage,
        particleCount: w.particles.count(),
        stats: { fps: r(w.stats.fps, 2), frameMs: r(w.stats.frameMs, 2), simMs: r(w.stats.simMs, 2), renderMs: r(w.stats.renderMs, 2), calls: w.stats.calls, triangles: w.stats.triangles, gpuMs: Number.isFinite(w.stats.gpuMs) ? r(w.stats.gpuMs, 2) : null },
        worldInfo: typeof w.info === 'function' ? w.info() : null,
        readings,
        contactStatus,
        hud: [...document.querySelectorAll('.vp-hud span')].map((s) => s.textContent),
        panelTitle: document.querySelector('.ws-title b')?.textContent ?? null,
        nowText: nowCard ? nowCard.innerText.slice(0, 400) : null,
        causalText: (() => { const c = card(/Cause and effect/); return c ? c.innerText.slice(0, 500) : null; })(),
      };
    });
  }

  async function readPanelCards() {
    return await page.evaluate(() => [...document.querySelectorAll('.panel section.card')].map((c) => ({ title: c.querySelector('h3')?.textContent ?? '', text: c.innerText.slice(0, 900) })));
  }

  /**
   * Read-only water health evidence: which compiled WebGL programs belong to the water material (custom cache key
   * `pb-water-v4`), whether three.js reports them runnable (diagnostics absent = no shader/program logs at all), and the
   * live water material/uniform values driven by the habitat atmosphere profile.
   */
  async function waterProbe(tag) {
    const probe = await page.evaluate((tag) => {
      const w = window.pb && window.pb.world;
      if (!w) return null;
      const hex = (c) => (c && typeof c.getHexString === 'function' ? '#' + c.getHexString() : null);
      const programs = ((w.renderer && w.renderer.info && w.renderer.info.programs) || []).map((p) => {
        const d = p.diagnostics || null;
        const key = typeof p.cacheKey === 'string' ? p.cacheKey : '';
        return {
          id: p.id ?? null, name: p.name ?? null, type: p.type ?? null, water: key.includes('pb-water-v4'), cacheKeyTail: key.slice(-48),
          hasDiagnostics: !!d, runnable: d ? !!d.runnable : null,
          programLog: d?.programLog ? String(d.programLog).slice(0, 800) : '',
          vertexLog: d?.vertexShader?.log ? String(d.vertexShader.log).slice(0, 800) : '',
          fragmentLog: d?.fragmentShader?.log ? String(d.fragmentShader.log).slice(0, 1600) : '',
        };
      });
      const waterPrograms = programs.filter((p) => p.water);
      const waterProgramsOk = waterPrograms.length > 0 && waterPrograms.every((p) => (p.hasDiagnostics ? p.runnable === true : true)) && waterPrograms.every((p) => !p.programLog && !p.vertexLog && !p.fragmentLog);
      const waters = (w.waters || []).map((wa, i) => {
        const u = wa.uniforms || {};
        const rr = wa.rect || {};
        const mesh = wa.mesh;
        const parent = mesh && mesh.parent;
        let parentChainVisible = true;
        try { let n = mesh; while (n) { if (n.visible === false) { parentChainVisible = false; break; } n = n.parent; } } catch { parentChainVisible = false; }
        return {
          i, name: mesh?.name ?? null, materialName: wa.material?.name ?? null,
          meshVisible: !!mesh?.visible, parentChainVisible, inScene: !!parent,
          roughness: wa.material?.roughness ?? null, envMapIntensity: wa.material?.envMapIntensity ?? null, metalness: wa.material?.metalness ?? null,
          opacity: wa.material?.opacity ?? null, transparent: !!wa.material?.transparent,
          uReflect: hex(u.uReflect?.value), uReflectStrength: u.uReflectStrength?.value ?? null,
          uShallow: hex(u.uShallow?.value), uDeep: hex(u.uDeep?.value), uFoam: hex(u.uFoam?.value),
          debrisCount: wa.debris?.count ?? null,
          rect: { cx: rr.cx ?? null, cz: rr.cz ?? null, y: rr.y ?? null, hx: rr.hx ?? null, hz: rr.hz ?? null, radius: rr.radius ?? null },
        };
      });
      return {
        tag, takenAt: new Date().toISOString(), hour: w.clock?.hour ?? null,
        weather: { season: w.weather?.season ?? null, rain: w.weather?.rain ?? null, previewMode: w.weather?.previewMode ?? null, previewSeason: w.weather?.previewSeasonName ?? null },
        renderer: { programs: programs.length, calls: w.stats?.calls ?? null, triangles: w.stats?.triangles ?? null },
        waterPrograms, waterProgramsOk,
        waters,
        allWaterMeshesVisible: waters.length > 0 && waters.every((x) => x.inScene && x.meshVisible && x.parentChainVisible),
      };
    }, tag);
    if (probe) {
      report.waterProbe = report.waterProbe || {};
      report.waterProbe[tag] = probe;
    }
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
    await sleep(650);
    await waitFor(`${label} panel`, async () => (await page.evaluate(() => document.querySelector('.ws-title b')?.textContent ?? '')) === label, 8000, 120);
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
        const props = (w.props || []).filter((p) => p.tileId === t.id).map((p) => ({ id: p.def.id, slot: p.slotId, pos: p.group.position.toArray().map((v) => r(v, 2)), height: p.def.height, category: p.def.category }));
        return {
          id: t.id,
          origin: [r(ox, 2), r(oy, 2), r(oz, 2)],
          center: proj(ox, oy, oz),
          corners: { nw: proj(ox - 1, oy, oz - 1), ne: proj(ox + 1, oy, oz - 1), se: proj(ox + 1, oy, oz + 1), sw: proj(ox - 1, oy, oz + 1) },
          midTop: proj(ox, oy + 1.6, oz),
          props,
        };
      });
      return {
        canvasRect: [rect.left, rect.top, rect.width, rect.height],
        canvasBackingStore: [window.pb.vp.canvas.width, window.pb.vp.canvas.height],
        camera: { mode: w.cameraMode, yaw: r(w.rig?.yaw, 2), pitch: r(w.rig?.pitch, 2), fov: r(w.rig?.fov, 2), zoom: r(w.rig?.zoom, 3), pos: w.camera.position.toArray().map((v) => r(v, 3)) },
        tiles,
      };
    });
  }

  async function readWeatherControls() {
    return await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.panel section.card')];
      const cardBy = (re) => cards.find((c) => re.test(c.querySelector('h3')?.textContent || ''));
      const rowsOf = (card) => [...(card ? card.querySelectorAll('.row') : [])].map((row) => ({
        label: row.querySelector(':scope > label')?.textContent ?? '',
        selects: [...row.querySelectorAll('select')].map((s) => ({ value: s.value, options: [...s.options].map((o) => o.value) })),
        ranges: [...row.querySelectorAll('input[type=range]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step })),
        numbers: [...row.querySelectorAll('input[type=number]')].map((x) => ({ value: x.value, min: x.min, max: x.max, step: x.step })),
        checks: [...row.querySelectorAll('input[type=checkbox]')].map((x) => ({ checked: x.checked })),
        buttons: [...row.querySelectorAll('button')].map((b) => b.textContent.trim()),
      }));
      const prev = cardBy(/Weather preview/);
      const contact = cardBy(/Contact test/);
      return {
        previewRows: rowsOf(prev),
        contactRows: rowsOf(contact),
        readings: prev?.querySelector('p.small:not(.muted)')?.textContent ?? null,
        contactStatus: contact?.querySelector('p[role="status"]')?.textContent ?? null,
        previewText: prev ? prev.innerText.slice(0, 800) : null,
        contactText: contact ? contact.innerText.slice(0, 800) : null,
      };
    });
  }

  /** Set one row of the Weather preview card: select (`Weather`, `Season`) or range slider (`Intensity`). */
  async function setWeatherPreviewRow(label, value, kind) {
    return await page.evaluate(({ label, value, kind }) => {
      const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Weather preview/.test(c.querySelector('h3')?.textContent || ''));
      if (!card) return { ok: false, reason: 'Weather preview card missing' };
      const row = [...card.querySelectorAll('.row')].find((r) => new RegExp('^\\s*' + label + '\\s*$', 'i').test(r.querySelector(':scope > label')?.textContent || ''));
      if (!row) return { ok: false, reason: 'row missing: ' + label };
      if (kind === 'select') {
        const s = row.querySelector('select');
        if (!s) return { ok: false, reason: 'select missing' };
        s.value = String(value);
        s.dispatchEvent(new Event('change', { bubbles: true }));
        return { ok: true, label, value: s.value };
      }
      const range = row.querySelector('input[type=range]');
      if (!range) return { ok: false, reason: 'range missing' };
      range.value = String(value);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, label, value: range.value };
    }, { label, value, kind });
  }

  async function setWeatherPreview({ mode, season, intensity }) {
    const out = {};
    if (mode !== undefined) out.mode = await setWeatherPreviewRow('Weather', mode, 'select');
    if (season !== undefined) out.season = await setWeatherPreviewRow('Season', season, 'select');
    if (intensity !== undefined) out.intensity = await setWeatherPreviewRow('Intensity', intensity, 'range');
    return out;
  }

  async function locateCellClick(cellIndex) {
    return await page.evaluate((cellIndex) => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world;
      const cam = w.camera;
      const rect = window.pb.vp.canvas.getBoundingClientRect();
      const cell = w.surface.cells.find((c) => c.index === cellIndex);
      if (!cell) return null;
      const pv = cam.position.clone().set(cell.x, cell.y + 0.02, cell.z).project(cam);
      const bx = rect.left + ((pv.x + 1) / 2) * rect.width;
      const by = rect.top + ((1 - (pv.y + 1) / 2)) * rect.height;
      // Pixels inside the SAME 0.5 m surface cell, scanned outwards from its projected centre. A hit only counts when the
      // 0.25 m nav cell under the hit point is walkable: surface-cell centres sit on nav-cell boundaries, so the centre
      // pixel can land in a blocked nav cell even though the cell has walkable ground next to it ("Pick walkable ground.").
      const offsets = [[0, 0], [0, 7], [7, 0], [-7, 0], [0, -7], [11, 9], [-11, 9], [11, -9], [-11, -9], [17, 0], [-17, 0], [0, 17], [0, -17], [24, 0], [-24, 0], [0, 24], [0, -24], [26, 18], [-26, 18], [26, -18], [-26, -18], [34, 0], [-34, 0], [0, 34], [0, -34], [34, 24], [-34, 24], [34, -24], [-34, -24], [40, 14], [-40, 14], [40, -14], [-40, -14], [14, 40], [-14, 40], [14, -40], [-14, -40], [44, 0], [-44, 0], [0, 44], [0, -44], [46, 30], [-46, 30], [46, -30], [-46, -30]];
      for (const [ox, oy] of offsets) {
        const px = [Math.round(bx + ox), Math.round(by + oy)];
        if (px[0] < rect.left + 4 || px[0] > rect.right - 4 || px[1] < rect.top + 4 || px[1] > rect.bottom - 4) continue;
        const nx = ((px[0] - rect.left) / rect.width) * 2 - 1;
        const ny = -((px[1] - rect.top) / rect.height) * 2 + 1;
        const hit = w.pick(nx, ny);
        if (hit.kind === 'tile') {
          const sc = w.surface.at(hit.point.x, hit.point.z);
          if (sc && sc.index === cellIndex) {
            const navHit = w.nav.cellAt(hit.point.x, hit.point.z);
            if (navHit && navHit.walkable) return { px, offset: [ox, oy], hit: [r(hit.point.x), r(hit.point.y), r(hit.point.z)], navCell: navHit.key, navCode: navHit.code, cellCenter: [r(cell.x), r(cell.y), r(cell.z)] };
          }
        }
      }
      return null;
    }, cellIndex);
  }

  async function cellValues(indices) {
    return await page.evaluate((indices) => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world;
      return indices.map((index) => {
        const c = w.surface.cells.find((x) => x.index === index);
        return c ? { index, canonical: c.canonicalIndex, center: [r(c.x), r(c.y), r(c.z)], leaf: r(w.surface.data[index + 3]), petal: r(w.surface.data[index + 4]), wet: r(w.surface.data[index + 0]) } : null;
      });
    }, indices);
  }

  // Walk state sample used while Curlet walks through the seeded leaf pile.
  async function walkSample(targetIndex, t0) {
    return await page.evaluate(({ targetIndex, t0 }) => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world;
      const a = w.agents[0];
      const cell = w.surface.cells.find((c) => c.index === targetIndex);
      const d = cell ? Math.hypot(a.pos.x - cell.x, a.pos.z - cell.z) : null;
      const cards = [...document.querySelectorAll('.panel section.card')];
      const contact = cards.find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
      const weather = cards.find((c) => /Weather preview/.test(c.querySelector('h3')?.textContent || ''));
      return {
        t: Date.now() - t0,
        agentPos: [r(a.pos.x), r(a.pos.y), r(a.pos.z)],
        agentMoving: a.moving(),
        brainPaused: !!a.brain?.paused,
        distToCell: d === null ? null : r(d),
        cellLeaf: cell ? r(w.surface.data[cell.index + 3]) : null,
        displaced: w.surfaceEvents.displaced,
        steps: w.surfaceEvents.step,
        grass: w.surfaceEvents.grass,
        leafLive: w.particles.usage('leaf').n,
        contactStatus: contact?.querySelector('p[role="status"]')?.textContent ?? null,
        readings: weather?.querySelector('p.small:not(.muted)')?.textContent ?? null,
        hud: [...document.querySelectorAll('.vp-hud span')].map((s) => s.textContent),
      };
    }, { targetIndex, t0 });
  }

  // ---------------------------------------------------------------- steps
  async function captureOpening() {
    const day = await readState();
    if (!day) throw new Error('window.pb not available: Studio did not boot');
    const water = await waterProbe('opening');
    if (!water || !water.waterProgramsOk || !water.allWaterMeshesVisible) {
      throw new Error('Water health probe failed at opening: ' + JSON.stringify({ waterProgramsOk: water?.waterProgramsOk, waterPrograms: water?.waterPrograms, allWaterMeshesVisible: water?.allWaterMeshesVisible }).slice(0, 1500));
    }
    report.geometry.day = await projectTiles();
    await shot('studio-autumn-day');
    report.states.opening = day;
    report.steps.day = { status: 'captured', hour: day.hour, weather: day.weather, water: { waterPrograms: water.waterPrograms.length, waterProgramsOk: water.waterProgramsOk, allWaterMeshesVisible: water.allWaterMeshesVisible } };
  }

  async function captureAngles() {
    const info = await page.evaluate(() => {
      const s = [...document.querySelectorAll('.vp-toolbar select')].find((x) => [...x.options].some((o) => o.value === 'front') && [...x.options].some((o) => o.value === 'top'));
      if (!s) return null;
      return { options: [...s.options].map((o) => ({ value: o.value, label: o.textContent })), value: s.value };
    });
    report.controls.cameraSelect = info;
    if (!info) throw new Error('camera preset select not found in toolbar');
    for (const view of ['front', 'side', 'top']) {
      const changed = await page.evaluate((view) => {
        const s = [...document.querySelectorAll('.vp-toolbar select')].find((x) => [...x.options].some((o) => o.value === view));
        if (!s) return false;
        s.value = view;
        s.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      }, view);
      if (!changed) throw new Error('camera option missing: ' + view);
      await sleep(350);
      await waitCameraSettled();
      await sleep(450);
      await shot('studio-autumn-' + view);
      report.states[view] = await readState();
      if (view === 'top') report.geometry.top = await projectTiles();
      report.steps[view] = { status: 'captured', camera: report.states[view].camera };
    }
    const fit = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.vp-toolbar button')].find((x) => /^\s*Fit\s*$/.test((x.textContent || '').trim()));
      if (!b) return false;
      b.click();
      return true;
    });
    if (!fit) throw new Error('Fit button not found');
    await sleep(350);
    await waitCameraSettled();
    await sleep(500);
    report.states.fit = await readState();
    report.steps.fit = { status: 'captured', camera: report.states.fit.camera };
  }

  async function toggleDiag(id, want) {
    return await page.evaluate(({ id, want }) => {
      const el = document.getElementById(id);
      if (!el) return { ok: false, reason: 'missing' };
      if (el.checked !== want) el.click();
      return { ok: true, checked: el.checked };
    }, { id, want });
  }

  async function captureNavColliders() {
    const before = (await readState()).overlays;
    const nav = await toggleDiag('diag-nav', true);
    const col = await toggleDiag('diag-colliders', true);
    await sleep(1100);
    const state = await readState();
    if (!state.overlays.nav || !state.overlays.colliders) throw new Error(`diagnostic overlays did not toggle (nav=${JSON.stringify(nav)}, colliders=${JSON.stringify(col)}, state=${JSON.stringify(state.overlays)})`);
    await shot('studio-autumn-nav-colliders');
    report.states.navColliders = { ...state, overlaysBefore: before, diagToggles: { nav, colliders: col } };
    report.steps['nav-colliders'] = { status: 'captured', overlays: state.overlays };
    // restore: overlays off again
    await toggleDiag('diag-nav', false);
    await toggleDiag('diag-colliders', false);
    await sleep(350);
    report.states.afterDiagOff = { overlays: (await readState()).overlays };
  }

  async function captureScale() {
    const clicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.vp-toolbar button')].find((x) => /^\s*Scale\s*$/.test((x.textContent || '').trim()));
      if (!b) return false;
      b.click();
      return true;
    });
    if (!clicked) throw new Error('Scale toolbar button not found');
    await sleep(300);
    await waitFor('Scale Reference Mode on', async () => (await page.evaluate(() => !!window.pb.vp.scale?.on)), 4000, 100);
    await sleep(1250);
    await shot('studio-autumn-scale');
    const state = await readState();
    report.states.scale = state;
    report.steps.scale = { status: 'captured', scaleOn: state.scaleOn };
    // restore
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('.vp-toolbar button')].find((x) => /^\s*Scale\s*$/.test((x.textContent || '').trim()));
      if (b) b.click();
    });
    await sleep(500);
    await waitFor('Scale Reference Mode off', async () => !(await page.evaluate(() => !!window.pb.vp.scale?.on)), 3000, 100);
    report.states.scaleOff = { scaleOn: (await readState()).scaleOn };
  }

  async function captureEvening() {
    const targetHour = env.eveningHour;
    await goRail('lighting', 'Light & Environment');
    await waitFor('Time of day card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Time of day/.test(h.textContent || ''))), 6000);
    const timeCardInfo = await page.evaluate(() => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      if (!tc) return null;
      const rect = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
      return {
        ranges: [...tc.querySelectorAll('input[type=range]')].map((r) => ({ value: r.value, min: r.min, max: r.max, step: r.step, rect: rect(r) })),
        checks: [...tc.querySelectorAll('input[type=checkbox]')].map((c) => ({ checked: c.checked, label: c.closest('label')?.textContent ?? '' })),
        quickButtons: [...tc.querySelectorAll('button')].map((b) => b.textContent.trim()),
        text: tc.innerText.slice(0, 500),
      };
    });
    report.controls.lighting = { rail: 'Light & Environment', timeCard: timeCardInfo };
    if (!timeCardInfo || !timeCardInfo.ranges.length) throw new Error('Hour slider not found in Light & Environment');
    const hold = await page.evaluate(() => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      const cb = [...(tc ? tc.querySelectorAll('label.check') : [])].find((l) => /hold time/i.test(l.textContent || ''))?.querySelector('input[type=checkbox]');
      if (!cb) return { ok: false };
      const was = cb.checked;
      if (!cb.checked) cb.click();
      return { ok: true, was, checked: cb.checked, label: 'hold time' };
    });
    await sleep(250);
    const set = await page.evaluate((hour) => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      const range = tc?.querySelector('input[type=range]');
      if (!range) return { ok: false };
      range.value = String(hour);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, sliderValue: range.value };
    }, targetHour);
    if (!hold.ok || !set.ok) throw new Error(`could not drive hour control (hold=${JSON.stringify(hold)}, set=${JSON.stringify(set)})`);
    await sleep(350);
    const readout = await page.evaluate(() => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      const row = tc ? [...tc.querySelectorAll('.row')].find((r) => /^\s*Hour\s*$/i.test(r.querySelector(':scope > label')?.textContent || '')) : null;
      return { hourRowText: row?.innerText ?? null, hourVal: row?.querySelector('.val')?.textContent ?? null };
    });
    await sleep(2600);
    const evening = await readState();
    evening.readout = readout;
    evening.requestedHour = targetHour;
    evening.hourControls = { holdTime: hold, slider: set, rail: 'Light & Environment > Time of day > Hour' };
    report.states.evening = evening;
    await shot('studio-autumn-evening');
    report.steps.evening = {
      status: 'captured', requestedHour: targetHour, hourAtCapture: evening.hour, nightAtCapture: evening.night, hourValAtCapture: evening.hourVal,
      holdTimeHold: hold, sliderValueSet: set.sliderValue, readout,
    };
    // Optional supplementary dusk frame (same real Hour slider, time still held) to show the lanterns once the night
    // factor is high enough; the main `studio-autumn-evening.png` above stays at the requested golden/dusk hour.
    if (env.duskHour && env.duskHour !== targetHour) {
      try {
        await page.evaluate((hour) => {
          const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
          const range = tc?.querySelector('input[type=range]');
          if (!range) return;
          range.value = String(hour);
          range.dispatchEvent(new Event('input', { bubbles: true }));
          range.dispatchEvent(new Event('change', { bubbles: true }));
        }, env.duskHour);
        await sleep(2600);
        const dusk = await readState();
        dusk.requestedHour = env.duskHour;
        report.states.dusk = dusk;
        await shot('studio-autumn-dusk');
        report.steps.dusk = { status: 'captured', requestedHour: env.duskHour, hourAtCapture: dusk.hour, nightAtCapture: dusk.night, hourValAtCapture: dusk.hourVal };
      } catch (e) {
        report.steps.dusk = { status: 'not-captured', error: String(e?.stack ?? e) };
        report.notes.push('dusk supplementary capture failed: ' + String(e?.message ?? e));
      }
    }
    // restore the opening afternoon hour and release 'hold time'
    const restored = await page.evaluate((hour) => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      const range = tc?.querySelector('input[type=range]');
      if (!range) return { ok: false };
      range.value = String(hour);
      range.dispatchEvent(new Event('input', { bubbles: true }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, sliderValue: range.value };
    }, env.restoreHour);
    await sleep(350);
    const holdOff = await page.evaluate(() => {
      const tc = [...document.querySelectorAll('.panel section.card')].find((c) => /Time of day/.test(c.querySelector('h3')?.textContent || ''));
      const cb = [...(tc ? tc.querySelectorAll('label.check') : [])].find((l) => /hold time/i.test(l.textContent || ''))?.querySelector('input[type=checkbox]');
      if (!cb) return { ok: false };
      if (cb.checked) cb.click();
      return { ok: true, checked: cb.checked };
    });
    await sleep(1300);
    report.states.afterEveningRestore = await readState();
    report.steps.evening.holdTimeReleased = holdOff.ok ? !holdOff.checked : false;
    report.steps.evening.restoredHourSlider = restored.sliderValue;
    report.steps.evening.hourAfterRestore = report.states.afterEveningRestore.hour;
  }

  async function captureRain() {
    await goRail('weather', 'Weather & Surfaces');
    await waitFor('Weather preview card', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Weather preview/.test(h.textContent || ''))), 6000);
    report.controls.weather = { rail: 'Weather & Surfaces', initial: await readWeatherControls() };
    const before = await readState();
    const changes = await setWeatherPreview({ mode: 'rain', season: 'autumn', intensity: 0.8 });
    for (const k of ['mode', 'season', 'intensity']) if (changes[k] && changes[k].ok === false) throw new Error(`weather control failed: ${k} ${JSON.stringify(changes[k])}`);
    await sleep(900);
    await waitFor('rain >= 0.78', async () => (await page.evaluate(() => window.pb.world.weather.rain)) >= 0.78, 10000, 250);
    await sleep(3600);
    const rain = await readState();
    rain.controls = await readWeatherControls();
    rain.changes = changes;
    rain.before = { hour: before.hour, weather: before.weather, surface: before.surface, surfaceEvents: before.surfaceEvents };
    const rainWater = await waterProbe('rain');
    report.states.rain = rain;
    await shot('studio-autumn-rain');
    report.steps.rain = {
      status: 'captured', previewMode: rain.weather.previewMode, previewIntensity: rain.weather.previewIntensity, previewSeason: rain.weather.previewSeason,
      season: rain.weather.season, rain: rain.weather.rain, snow: rain.weather.snow, phase: rain.weather.phase, hour: rain.hour,
      readings: rain.readings, rainHits: rain.surfaceEvents.rainHits, surface: rain.surface, wetnessBefore: before.surface?.wetness,
      controlChanges: changes, waterOk: rainWater ? rainWater.waterProgramsOk && rainWater.allWaterMeshesVisible : null,
    };
    report.interactions.rain = {
      action: 'Weather & Surfaces: Weather=rain, Season=autumn, Intensity slider=0.8; waited for rain >= 0.78 then ~3.6 s more',
      weatherBefore: before.weather, weatherAfter: rain.weather, readingsBefore: before.readings, readingsAfter: rain.readings,
      rainHitsDuring: Object.fromEntries(Object.entries(rain.surfaceEvents.rainHits).map(([k, v]) => [k, v - (before.surfaceEvents.rainHits[k] || 0)])),
      wetnessBefore: before.surface?.wetness, wetnessAfter: rain.surface?.wetness,
    };
  }

  async function captureLeavesFalling() {
    // return to autumn + clear through the same real controls
    const changes = await setWeatherPreview({ mode: 'clear', season: 'autumn' });
    for (const k of ['mode', 'season']) if (changes[k] && changes[k].ok === false) throw new Error(`weather clear control failed: ${k} ${JSON.stringify(changes[k])}`);
    await sleep(500);
    await waitFor('rain to stop (rain < 0.03)', async () => (await page.evaluate(() => window.pb.world.weather.rain)) < 0.03, 12000, 250);
    const clearedAt = await readState();
    report.states.afterRainCleared = clearedAt;
    // let the falling-leaf field build up again after the rain; wait for a well-populated airborne field (and at least 8 s)
    const t0 = Date.now();
    let live = 0;
    let livePeak = 0;
    while (Date.now() - t0 < 22000) {
      await sleep(380);
      live = await page.evaluate(() => window.pb.world.particles.usage('leaf').n);
      livePeak = Math.max(livePeak, live);
      if (Date.now() - t0 >= 8000 && live >= 85) break;
    }
    const natural = await readState();
    report.states.leavesFallingNatural = natural;
    let poke = null;
    if (env.pokeMaple) {
      try { poke = await tryPokeMaple(); } catch (e) { poke = { status: 'not-captured', error: String(e?.stack ?? e) }; }
      report.interactions.maplePoke = poke;
      if (poke && poke.status === 'touched') {
        // the Play-mode click on a prop asks the Studio to switch to the Scene workspace; bring Weather & Surfaces back
        const reopened = (await page.evaluate(() => document.querySelector('.ws-title b')?.textContent ?? '')) !== 'Weather & Surfaces';
        if (reopened) await goRail('weather', 'Weather & Surfaces');
        await sleep(900);
      }
    } else {
      report.interactions.maplePoke = { status: 'skipped', reason: 'no --poke-maple flag; natural shedding only' };
    }
    const state = await readState();
    state.poke = poke;
    report.states.leavesFalling = state;
    await shot('studio-autumn-leaves-falling');
    // second timing ~1.2 s later for review of airborne leaves
    await sleep(1200);
    const later = await readState();
    await shot('studio-autumn-leaves-falling-b');
    report.states.leavesFallingLater = later;
    report.steps['leaves-falling'] = {
      status: 'captured', weatherClear: changes.mode?.value, season: state.weather.season, previewMode: state.weather.previewMode,
      rainAtCapture: state.weather.rain, hour: state.hour, leafParticlesLive: state.leafParticles, leafParticlesCap: state.leafParticles?.cap ?? null,
      leafParticlesLater: later.leafParticles, particleCount: state.particleCount, readings: state.readings,
      naturalBeforePoke: { leafParticlesLive: natural.leafParticles, hour: natural.hour, readings: natural.readings },
      leafParticlesPeak: livePeak,
      poke: poke ? { status: poke.status, touched: poke.touched ?? null, liveAfter: poke.liveAfter ?? null } : null,
      waitedSeconds: round((Date.now() - t0) / 1000, 1),
    };
    report.interactions.leavesFalling = {
      action: 'Weather & Surfaces: Weather=clear, Season=autumn (rain retired below 0.03), then waited for the shared falling-leaf field to populate' + (env.pokeMaple ? ' + Play-mode maple pet' : ''),
      leafUsageBeforeWait: clearedAt.leafParticles?.n ?? clearedAt.leafParticles, leafUsageAtCapture: state.leafParticles?.n ?? null,
      leafUsageLater: later.leafParticles?.n ?? null, readingsAtCapture: state.readings,
    };
  }

  async function tryPokeMaple() {
    const result = { status: 'not-captured', touched: [], targets: [] };
    // Enter Play mode through the real toolbar chip (clicking a prop then pets/shakes it).
    const playClicked = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.vp-toolbar button')].find((x) => /^\s*Play\s*$/.test((x.textContent || '').trim()));
      if (!b) return false;
      if (!b.classList.contains('active')) b.click();
      return true;
    });
    if (!playClicked) { result.reason = 'Play button not found'; return result; }
    await sleep(400);
    const before = await page.evaluate(() => ({ live: window.pb.world.particles.usage('leaf').n, active: window.pb.vp.interact }));
    await page.evaluate(() => {
      window.__autumnTouch = [];
      if (!window.__autumnTouchBound) {
        window.__autumnTouchBound = true;
        window.pb.world.on('touch', (key) => window.__autumnTouch.push({ key, t: Date.now() }));
      }
    });
    const targets = await page.evaluate(() => {
      const w = window.pb.world;
      const cam = w.camera;
      const rect = window.pb.vp.canvas.getBoundingClientRect();
      const out = [];
      for (const p of w.props.filter((pp) => ['autumn_maple_tree', 'autumn_golden_tree'].includes(pp.def.id))) {
        const base = p.group.position;
        let found = null;
        for (const h of [1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3.0, 0.9, 0.6]) {
          for (const [dx, dz] of [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2], [0.35, 0.1], [-0.35, -0.1]]) {
            const v = cam.position.clone().set(base.x + dx, base.y + h, base.z + dz).project(cam);
            if (v.z >= 1 || v.z <= -1) continue;
            const px = Math.round(rect.left + ((v.x + 1) / 2) * rect.width);
            const py = Math.round(rect.top + ((1 - (v.y + 1) / 2)) * rect.height);
            if (px < rect.left + 4 || px > rect.right - 4 || py < rect.top + 4 || py > rect.bottom - 4) continue;
            const hit = w.pick(v.x, v.y);
            if (hit.kind === 'prop' && hit.prop.def.id === p.def.id) { found = { propId: p.def.id, tile: p.tileId, slot: p.slotId, px: [px, py], worldY: Math.round((base.y + h) * 100) / 100 }; break; }
          }
          if (found) break;
        }
        if (found) out.push(found);
      }
      return out;
    });
    result.targets = targets;
    if (!targets.length) { result.reason = 'no clickable maple canopy pixel found via world.pick'; return result; }
    for (const target of targets.slice(0, 2)) {
      await mouseClick(target.px[0], target.px[1], 'pet the maple');
      await sleep(550);
    }
    const after = await page.evaluate(() => ({ live: window.pb.world.particles.usage('leaf').n, touch: window.__autumnTouch || [], panel: document.querySelector('.ws-title b')?.textContent ?? null, interact: window.pb.vp.interact }));
    result.touched = after.touch;
    result.liveBefore = before.live;
    result.liveAfter = after.live;
    result.panelAfter = after.panel;
    result.interact = after.interact;
    if (after.touch.length > 0) result.status = 'touched';
    else { result.reason = 'click did not emit world touch events (probably hit the tile behind the canopy)'; result.status = 'not-captured'; }
    return result;
  }

  async function captureLeafPileAndScatter() {
    // plan placement on walkable grass cells of leaf_meadow (where Curlet spawns), choosing pixels whose ray pick hits the tile
    const plan = await page.evaluate(() => {
      const r = (v, d = 3) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);
      const w = window.pb.world;
      const cam = w.camera;
      const rect = window.pb.vp.canvas.getBoundingClientRect();
      const agent = w.agents[0];
      const proj = (x, y, z) => { const v = cam.position.clone().set(x, y, z).project(cam); return { px: [Math.round(rect.left + ((v.x + 1) / 2) * rect.width), Math.round(rect.top + ((1 - (v.y + 1) / 2)) * rect.height)], inFront: v.z > -1 && v.z < 1 }; };
      const scan = (cell) => {
        const p = proj(cell.x, cell.y + 0.02, cell.z);
        if (!p.inFront) return null;
        if (p.px[0] < rect.left + 10 || p.px[0] > rect.right - 10 || p.px[1] < rect.top + 10 || p.px[1] > rect.bottom - 10) return null;
        const offsets = [[0, 0], [0, 7], [7, 0], [-7, 0], [0, -7], [11, 9], [-11, 9], [11, -9], [-11, -9], [17, 0], [-17, 0], [0, 17], [0, -17], [24, 0], [-24, 0], [0, 24], [0, -24], [26, 18], [-26, 18], [26, -18], [-26, -18], [34, 0], [-34, 0], [0, 34], [0, -34], [34, 24], [-34, 24], [34, -24], [-34, -24], [40, 14], [-40, 14], [40, -14], [-40, -14], [14, 40], [-14, 40], [14, -40], [-14, -40], [44, 0], [-44, 0], [0, 44], [0, -44], [46, 30], [-46, 30], [46, -30], [-46, -30]];
        for (const [ox, oy] of offsets) {
          const px = [p.px[0] + ox, p.px[1] + oy];
          if (px[0] < rect.left + 4 || px[0] > rect.right - 4 || px[1] < rect.top + 4 || px[1] > rect.bottom - 4) continue;
          const nx = ((px[0] - rect.left) / rect.width) * 2 - 1;
          const ny = -((px[1] - rect.top) / rect.height) * 2 + 1;
          const hit = w.pick(nx, ny);
          if (hit.kind === 'tile') {
            const sc = w.surface.at(hit.point.x, hit.point.z);
          if (sc && sc.index === cell.index) {
            const navHit = w.nav.cellAt(hit.point.x, hit.point.z);
            // only a pixel whose hit point lies on walkable nav ground can seed a pile Curlet can then be walked onto
            if (navHit && navHit.walkable) return { px, offset: [ox, oy], hit: [r(hit.point.x), r(hit.point.y), r(hit.point.z)], navCell: navHit.key, navCode: navHit.code };
          }
          }
        }
        return null;
      };
      const cells = w.surface.cells.filter((c) => c.terrain.tile.id === 'leaf_meadow' && w.surface.profile(c).kind === 'grass');
      const out = [];
      for (const c of cells) {
        const nav = w.nav.cellAt(c.x, c.z);
        const p = proj(c.x, c.y + 0.02, c.z);
        out.push({
          index: c.index, canonical: c.canonicalIndex, center: [r(c.x), r(c.y), r(c.z)], dist: r(Math.hypot(c.x - agent.pos.x, c.z - agent.pos.z)),
          navWalkable: !!nav?.walkable, navCode: nav?.code ?? null, leafNow: r(w.surface.data[c.index + 3]), projected: p.px, inFront: p.inFront, click: scan(c),
        });
      }
      out.sort((a, b) => a.dist - b.dist);
      return { agent: { name: agent.name, pos: [r(agent.pos.x), r(agent.pos.y), r(agent.pos.z)], tile: w.nav.cellAt(agent.pos.x, agent.pos.z)?.tileId ?? null }, canvasRect: [rect.left, rect.top, rect.width, rect.height], cells: out };
    });
    const clickable = plan.cells.filter((c) => c.click && c.navWalkable);
    // Prefer a cell 0.8-1.9 m from Curlet: close enough to read as "near the creature", far enough that the walk takes
    // long enough to catch the footfalls displacing the pile (the walk is polled every ~100 ms).
    const preferred = clickable.filter((c) => c.dist >= 0.8 && c.dist <= 1.9);
    const pool = (preferred.length ? preferred : clickable).slice().sort((a, b) => Math.abs(a.dist - 1.1) - Math.abs(b.dist - 1.1));
    report.interactions.leafPlacementPlan = { agent: plan.agent, cells: plan.cells, clickable: clickable.length };
    if (!pool.length) throw new Error('no clickable walkable grass cell found in leaf_meadow (cells=' + JSON.stringify(plan.cells.map((c) => ({ c: c.canonical, dist: c.dist, nav: c.navWalkable, click: !!c.click }))) + ')');
    const primary = pool[0];
    const adjacent = clickable.filter((c) => c.index !== primary.index).map((c) => ({ c, d: Math.hypot(c.center[0] - primary.center[0], c.center[2] - primary.center[2]) })).filter((x) => x.d <= 0.78).sort((a, b) => a.d - b.d).map((x) => x.c).slice(0, 2);
    const chosen = [primary, ...adjacent];
    const chosenIndices = chosen.map((c) => c.index);

    // choose the Contact test click action: Place leaf pile
    const actionSet = await page.evaluate(() => {
      const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
      const row = card ? [...card.querySelectorAll('.row')].find((r) => /^\s*Click action\s*$/i.test(r.querySelector(':scope > label')?.textContent || '')) : null;
      const s = row?.querySelector('select');
      if (!s) return { ok: false };
      s.value = 'leaves';
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: s.value, options: [...s.options].map((o) => ({ value: o.value, label: o.textContent })) };
    });
    report.controls.weather.contact = await readWeatherControls();
    if (!actionSet.ok || actionSet.value !== 'leaves') throw new Error('could not select Place leaf pile: ' + JSON.stringify(actionSet));
    report.controls.contactTest = { actionSelect: actionSet };
    await sleep(350);

    const before = await readState();
    const cellsBefore = await cellValues(chosenIndices);
    const clicks = [];
    for (const cell of chosen) {
      let placed = false;
      let lastInfo = null;
      for (let attempt = 1; attempt <= 6 && !placed; attempt++) {
        const loc = await locateCellClick(cell.index);
        if (!loc) { await sleep(300); lastInfo = { attempt, located: false }; continue; }
        await mouseClick(loc.px[0], loc.px[1], 'place a leaf pile');
        await sleep(450);
        const after = await cellValues([cell.index]);
        const contact = await page.evaluate(() => {
          const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
          return { status: card?.querySelector('p[role="status"]')?.textContent ?? null, action: card ? [...card.querySelectorAll('.row')].find((r) => /^\s*Click action\s*$/i.test(r.querySelector(':scope > label')?.textContent || ''))?.querySelector('select')?.value ?? null : null };
        });
        lastInfo = { attempt, located: true, px: loc.px, offset: loc.offset, hit: loc.hit, cellCenter: loc.cellCenter, leafAfter: after[0]?.leaf ?? null, status: contact.status, action: contact.action };
        if ((after[0]?.leaf ?? 0) >= 0.6) { placed = true; clicks.push({ cell: cell.canonical, index: cell.index, center: cell.center, ...lastInfo }); }
        else await sleep(250);
      }
      if (!placed) clicks.push({ cell: cell.canonical, index: cell.index, center: cell.center, placed: false, lastInfo });
    }
    await sleep(800);
    const cellsAfter = await cellValues(chosenIndices);
    const placedCount = clicks.filter((c) => c.leafAfter >= 0.6).length;
    const pile = await readState();
    const pileControls = await readWeatherControls();
    pile.controls = pileControls;
    pile.targetCells = cellsAfter;
    pile.beforeCells = cellsBefore;
    pile.clicks = clicks;
    report.states.leafPile = pile;
    await shot('studio-autumn-leaf-pile');
    report.steps['leaf-pile'] = {
      status: placedCount > 0 ? 'captured' : 'not-captured', placedCells: placedCount, targetCells: cellsAfter, clicks,
      contactStatus: pileControls.contactStatus, readingsBefore: before.readings, readingsAfter: pile.readings,
      litterPctBefore: before.readings, litterPctAfter: pile.readings, surfaceLeavesBefore: before.surface?.leaves, surfaceLeavesAfter: pile.surface?.leaves,
      action: 'Weather & Surfaces > Contact test: Click action = Place leaf pile; real canvas clicks on walkable grass cells of leaf_meadow',
    };
    if (placedCount === 0) { report.steps['creature-leaves'] = { status: 'not-captured', error: 'no leaf pile could be placed; walk interaction skipped' }; report.steps['leaf-pond'] = { status: 'not-captured', error: 'skipped after leaf placement failure' }; return; }

    // --- Walk Curlet here: click on the same cell so the creature walks through the seeded pile
    const actionWalk = await page.evaluate(() => {
      const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
      const row = card ? [...card.querySelectorAll('.row')].find((r) => /^\s*Click action\s*$/i.test(r.querySelector(':scope > label')?.textContent || '')) : null;
      const s = row?.querySelector('select');
      if (!s) return { ok: false };
      s.value = 'walk';
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, value: s.value };
    });
    if (!actionWalk.ok || actionWalk.value !== 'walk') throw new Error('could not select Walk Curlet here: ' + JSON.stringify(actionWalk));
    report.controls.contactTest.walkSelect = actionWalk;
    await sleep(350);
    const walkBefore = await readState();
    const walkCellsBefore = await cellValues(chosenIndices);
    let accepted = null;
    let acceptedCell = primary;
    const walkOrder = [...chosen]; // primary first, then the adjacent seeded cells as fallbacks
    let walkAttempts = [];
    for (let attempt = 1; attempt <= 12 && !accepted; attempt++) {
      const cell = walkOrder[(attempt - 1) % walkOrder.length];
      const loc = await locateCellClick(cell.index);
      if (!loc) { await sleep(250); walkAttempts.push({ attempt, located: false }); continue; }
      await mouseClick(loc.px[0], loc.px[1], 'walk Curlet through the leaf pile');
      await sleep(150);
      const st = await page.evaluate(() => {
        const a = window.pb.world.agents[0];
        const card = [...document.querySelectorAll('.panel section.card')].find((c) => /Contact test/.test(c.querySelector('h3')?.textContent || ''));
        return { status: card?.querySelector('p[role="status"]')?.textContent ?? null, moving: a.moving(), pos: [a.pos.x, a.pos.y, a.pos.z], brainPaused: !!a.brain?.paused, action: card ? [...card.querySelectorAll('.row')].find((r) => /^\s*Click action\s*$/i.test(r.querySelector(':scope > label')?.textContent || ''))?.querySelector('select')?.value ?? null : null };
      });
      walkAttempts.push({ attempt, cell: cell.canonical, index: cell.index, located: true, px: loc.px, hit: loc.hit, navCell: loc.navCell, navCode: loc.navCode, status: st.status, moving: st.moving, agentPos: st.pos.map((v) => Math.round(v * 1000) / 1000), action: st.action });
      if (st.moving || /Walking along/i.test(st.status || '')) { accepted = { ...loc, status: st.status, cell: cell.canonical, index: cell.index, center: cell.center }; acceptedCell = cell; }
      else await sleep(250);
    }
    if (!accepted) {
      recordWalkFailure(walkAttempts, walkBefore, walkCellsBefore);
      return;
    }
    const t0 = Date.now();
    const displaced0 = walkBefore.surfaceEvents.displaced;
    const steps0 = walkBefore.surfaceEvents.step;
    const timeline = [];
    let firstShot = null;
    let secondShot = null;
    let firstAt = 0;
    let capturedDisplaced = displaced0;
    for (let i = 0; i < 140 && Date.now() - t0 < 12000; i++) {
      await sleep(90);
      const s = await walkSample(acceptedCell.index, t0);
      timeline.push(s);
      if (!firstShot && s.displaced > displaced0 && s.distToCell !== null && s.distToCell < 0.68) {
        firstAt = Date.now();
        const st = await readState();
        st.timelineSample = s;
        st.targetCells = await cellValues(chosenIndices);
        report.states.creatureLeaves = st;
        await shot('studio-autumn-creature-leaves');
        firstShot = { t: s.t, agentPos: s.agentPos, distToCell: s.distToCell, displaced: s.displaced, cellLeaf: s.cellLeaf, leafLive: s.leafLive, contactStatus: s.contactStatus, readings: s.readings };
        capturedDisplaced = s.displaced;
      } else if (firstShot && !secondShot && s.displaced > capturedDisplaced && s.distToCell !== null && s.distToCell < 0.72 && Date.now() - firstAt > 350) {
        const st = await readState();
        st.timelineSample = s;
        st.targetCells = await cellValues(chosenIndices);
        report.states.creatureLeaves2 = st;
        await shot('studio-autumn-creature-leaves-2');
        secondShot = { t: s.t, agentPos: s.agentPos, distToCell: s.distToCell, displaced: s.displaced, cellLeaf: s.cellLeaf, leafLive: s.leafLive, contactStatus: s.contactStatus, readings: s.readings };
      }
      const moving = timeline.length ? s.agentMoving : true;
      if (firstShot && !moving && s.steps > steps0) {
        // let a second footfall land if it is imminent, then finish
        await sleep(420);
        const extra = await walkSample(acceptedCell.index, t0);
        timeline.push(extra);
        if (!secondShot && extra.displaced > capturedDisplaced && extra.distToCell !== null && extra.distToCell < 0.72) {
          const st = await readState();
          st.timelineSample = extra;
          report.states.creatureLeaves2 = st;
          await shot('studio-autumn-creature-leaves-2');
          secondShot = { t: extra.t, agentPos: extra.agentPos, distToCell: extra.distToCell, displaced: extra.displaced, cellLeaf: extra.cellLeaf, leafLive: extra.leafLive, contactStatus: extra.contactStatus, readings: extra.readings };
        }
        break;
      }
      if (Date.now() - t0 >= 11500) break;
    }
    await sleep(1400);
    const walkAfter = await readState();
    const cellsAfterWalk = await cellValues(chosenIndices);
    walkAfter.targetCells = cellsAfterWalk;
    report.states.afterWalk = walkAfter;
    await shot('studio-autumn-after-walk');
    const readingsAfter = walkAfter.readings;
    const displacedTotal = walkAfter.surfaceEvents.displaced - displaced0;
    report.steps['creature-leaves'] = {
      status: firstShot ? 'captured' : 'not-captured',
      acceptedWalkClick: accepted, walkAttempts, displacedBefore: displaced0, displacedAfter: walkAfter.surfaceEvents.displaced, displacedDelta: displacedTotal,
      stepsDelta: walkAfter.surfaceEvents.step - steps0, grassContactsDelta: walkAfter.surfaceEvents.grass - walkBefore.surfaceEvents.grass,
      targetCellsBefore: walkCellsBefore, targetCellsAfter: cellsAfterWalk,
      firstShot, secondShot, readingsBeforeWalk: walkBefore.readings, readingsAfterWalk: readingsAfter,
      agentAtWalkStart: walkBefore.agents[0]?.pos, agentAtEnd: walkAfter.agents[0]?.pos, timelineSamples: timeline.length,
      walkedTargetCell: { index: acceptedCell.index, canonical: acceptedCell.canonical, center: acceptedCell.center },
      causeEffectText: walkAfter.causalText,
    };
    report.interactions.creatureLeaves = {
      action: 'Contact test: Click action = Walk Curlet here; clicked a seeded walkable leaf_meadow grass cell (hit point verified on walkable nav); polled the live world while the creature walked in',
      targetCell: { index: acceptedCell.index, canonical: acceptedCell.canonical, center: acceptedCell.center, note: 'canonical surface cell index; center is the world x/z of the 0.5 m cell' },
      acceptedClick: accepted, displacedBefore: displaced0, displacedAfter: walkAfter.surfaceEvents.displaced,
      targetLeafBefore: walkCellsBefore.map((c) => c.leaf), targetLeafAfter: cellsAfterWalk.map((c) => c.leaf),
      firstShot, secondShot, readingsBeforeWalk: walkBefore.readings, readingsAfterWalk: readingsAfter, causeEffectText: walkAfter.causalText,
    };
    const ci = chosenIndices.indexOf(acceptedCell.index);
    report.observations.creatureLeaves = firstShot
      ? `Curlet walked to the seeded pile on leaf_meadow (cell ${acceptedCell.canonical}, world ${acceptedCell.center[0]}, ${acceptedCell.center[2]}); by the screenshot the footfalls had displaced ${firstShot.displaced - displaced0} leaf contact(s) (surfaceEvents.displaced ${displaced0} -> ${walkAfter.surfaceEvents.displaced}) and the target cell leaf value moved ${walkCellsBefore[ci]?.leaf} -> ${cellsAfterWalk[ci]?.leaf}.`
      : `The walk click was accepted (${accepted.status}) but no leaf-displacing contact was observed within the poll window; screenshot not captured.`;
  }

  function recordWalkFailure(walkAttempts, walkBefore, walkCellsBefore) {
    report.steps['creature-leaves'] = {
      status: 'not-captured', error: 'Walk Curlet here did not start a walk on the seeded cell', walkAttempts,
      targetCellsBefore: walkCellsBefore, contactStatus: walkBefore.contactStatus, readings: walkBefore.readings,
    };
    report.observations.creatureLeaves = 'Walk Curlet here could not be driven reliably; see steps["creature-leaves"].walkAttempts. No scatter is claimed.';
  }

  async function capturePondLeaf() {
    await goRail('behavior', 'Behavior');
    await waitFor('drop a leaf on the pond button', async () => await page.evaluate(() => [...document.querySelectorAll('.panel button')].some((b) => /^\s*drop a leaf on the pond\s*$/i.test((b.textContent || '').trim()))), 8000, 150);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.panel button')].filter((b) => /drop a leaf/i.test(b.textContent || '')).map((b) => ({ text: b.textContent.trim(), title: b.title })));
    report.controls.behavior = { rail: 'Behavior', causeEffectButtons: buttons };
    const before = await readState();
    const beforePond = await page.evaluate(() => {
      const w = window.pb.world;
      const allWater = [...w.nav.cells.values()].filter((c) => c.code === 'w');
      // Mirror the Studio handler's documented intent (src/studio/panels/behavior.ts): prefer a pond_inlet/pond tile and
      // average only its 'w' nav cells; fall back to all water cells. `pond` below is what the button should target.
      // ResolvedTile.cells is an array of ROW STRINGS (e.g. ["swws","swws","swws","gssg"]), so test each row.
      const waterTiles = (w.resolvedTiles || []).filter((t) => Array.isArray(t.cells) && t.cells.some((row) => typeof row === 'string' && row.includes('w')));
      const basin = waterTiles.find((t) => t.typeId === 'pond_inlet' || t.typeId === 'pond') ?? waterTiles[0] ?? null;
      let pond = basin ? allWater.filter((c) => c.tileId === basin.id) : [];
      if (!pond.length) pond = allWater;
      const mx = pond.reduce((s, c) => s + c.x, 0) / Math.max(1, pond.length);
      const mz = pond.reduce((s, c) => s + c.z, 0) / Math.max(1, pond.length);
      const dropTile = w.nav.cellAt(mx, mz)?.tileId ?? null;
      const dropCode = w.nav.cellAt(mx, mz)?.code ?? null;
      const insideWater = (w.waters || []).map((wa) => { try { return !!wa.contains(mx, mz); } catch { return null; } });
      const waterTileIds = [...new Set(allWater.map((c) => c.tileId))];
      const pondOrigin = basin ? basin.origin : [0, 0, 0];
      let pondWaterIndex = -1;
      let bestD = 1e9;
      (w.waters || []).forEach((wa, i) => { const d = Math.hypot((wa.rect?.cx ?? 1e9) - pondOrigin[0], (wa.rect?.cz ?? 1e9) - pondOrigin[2]); if (d < bestD) { bestD = d; pondWaterIndex = i; } });
      return {
        allWaterCells: allWater.length, pondCells: pond.length, basinTile: basin ? { id: basin.id, typeId: basin.typeId } : null, waterTiles: waterTileIds,
        dropCenter: [Math.round(mx * 1000) / 1000, Math.round(mz * 1000) / 1000], dropTile, dropCode, insideWater,
        pondTileCenters: Object.fromEntries((w.resolvedTiles || []).filter((t) => waterTileIds.includes(t.id)).map((t) => [t.id, t.origin.slice(0, 3).map((v) => Math.round(v * 100) / 100)])),
        pondWaterIndex, waters: (w.waters || []).map((wa, i) => ({ i, cx: wa.rect?.cx ?? null, cz: wa.rect?.cz ?? null, debris: wa.debris?.count ?? null })),
        debris: (w.waters || []).map((wa) => wa.debris?.count ?? null), causal: { ...w.causal },
      };
    });
    const clickLeaf = async () => await page.evaluate(() => {
      const b = [...document.querySelectorAll('.panel button')].find((x) => /^\s*drop a leaf on the pond\s*$/i.test((x.textContent || '').trim()));
      if (!b) return false;
      b.click();
      return true;
    });
    const clickTimes = [];
    for (let i = 0; i < 3; i++) {
      const ok = await clickLeaf();
      if (!ok) throw new Error('drop a leaf on the pond button vanished');
      clickTimes.push(Date.now());
      await sleep(420);
    }
    // wait until the three dropped leaves have landed AND rung the pond (causal.landed +3, causal.rippled +3), max 4.5 s
    let landedWait = null;
    let landedRippled = false;
    try {
      await waitFor('3 dropped leaf landings + ripples', async () => {
        const c = await page.evaluate(() => ({ ...window.pb.world.causal }));
        return c.landed >= before.causal.landed + 3 && c.rippled >= before.causal.rippled + 3;
      }, 4500, 80);
      landedWait = 'all three dropped leaves landed and rang the pond (causal.landed +3, causal.rippled +3)';
      landedRippled = true;
    } catch (e) {
      landedWait = 'timed out waiting for causal.landed +3 and causal.rippled +3: ' + String(e.message || e);
    }
    await sleep(300);
    await sleep(220);
    const atCapture = await readState();
    atCapture.pond = await page.evaluate(() => ({ debris: (window.pb.world.waters || []).map((wa) => wa.debris?.count ?? null), causal: { ...window.pb.world.causal } }));
    report.states.pondLeaf = atCapture;
    await shot('studio-autumn-leaf-pond');
    // a later timing to show the floating leaves once the ripple ring has spread / settled
    await sleep(2400);
    const later = await readState();
    report.states.pondLeafLater = later;
    await shot('studio-autumn-leaf-pond-floating');
    const cards = await readPanelCards();
    const causalCard = cards.find((c) => /Cause and effect/i.test(c.title)) ?? null;
    const afterPond = await page.evaluate(() => ({ debris: (window.pb.world.waters || []).map((wa) => wa.debris?.count ?? null), causal: { ...window.pb.world.causal } }));
    const pi = beforePond.pondWaterIndex;
    const pondDebrisBefore = pi >= 0 ? beforePond.debris[pi] : null;
    const pondDebrisAtCapture = pi >= 0 && atCapture.pond?.debris ? atCapture.pond.debris[pi] : null;
    const pondDebrisLater = pi >= 0 ? afterPond.debris[pi] : null;
    report.steps['leaf-pond'] = {
      status: 'captured', clicks: clickTimes.length, landedWait, landedRippled, causalBefore: before.causal, causalAtCapture: atCapture.causal, causalLater: later.causal,
      debrisBefore: beforePond.debris, debrisAtCapture: atCapture.pond?.debris ?? null, debrisLater: afterPond.debris, dropCenter: beforePond.dropCenter,
      dropTarget: { center: beforePond.dropCenter, tile: beforePond.dropTile, navCode: beforePond.dropCode, insideWater: beforePond.insideWater, waterTiles: beforePond.waterTiles, pondTileCenters: beforePond.pondTileCenters, basinTile: beforePond.basinTile, pondCells: beforePond.pondCells, allWaterCells: beforePond.allWaterCells },
      pondWater: { index: pi, cx: beforePond.waters[pi]?.cx ?? null, cz: beforePond.waters[pi]?.cz ?? null, debrisBefore: pondDebrisBefore, debrisAtCapture: pondDebrisAtCapture, debrisLater: pondDebrisLater, debrisDelta: pondDebrisLater !== null && pondDebrisBefore !== null ? pondDebrisLater - pondDebrisBefore : null, rippledDeltaAtCapture: atCapture.pond?.causal ? atCapture.pond.causal.rippled - before.causal.rippled : null, rippledDeltaLater: afterPond.causal.rippled - before.causal.rippled },
      dropTargetOk: beforePond.dropTile === 'amber_pond' && beforePond.dropCode === 'w' && Array.isArray(beforePond.insideWater) && beforePond.insideWater[pi] === true,
      causeEffectTextAtCapture: atCapture.causalText, causeEffectTextLater: later.causalText, causeEffectCard: causalCard,
      readingsAtCapture: atCapture.readings, hourAtCapture: atCapture.hour, weatherAtCapture: atCapture.weather,
    };
    report.interactions.pondLeaf = {
      action: 'Behavior > Cause -> effect: clicked "drop a leaf on the pond" 3 times (420 ms apart); the Studio handler drops each leaf 0.2 m above the mean of its basin tile nav "w" cells (see dropTarget for where that is)',
      causalBefore: before.causal, causalAtCapture: atCapture.causal, causalLater: later.causal,
      landedDelta: afterPond.causal.landed - before.causal.landed, rippledDelta: afterPond.causal.rippled - before.causal.rippled,
      floatingDebrisBefore: beforePond.debris, floatingDebrisLater: afterPond.debris,
      pondWater: { index: pi, debrisBefore: pondDebrisBefore, debrisAtCapture: pondDebrisAtCapture, debrisLater: pondDebrisLater, debrisDelta: pondDebrisLater !== null && pondDebrisBefore !== null ? pondDebrisLater - pondDebrisBefore : null, rippledDeltaAtCapture: atCapture.pond?.causal ? atCapture.pond.causal.rippled - before.causal.rippled : null },
      dropTargetOk: beforePond.dropTile === 'amber_pond' && beforePond.dropCode === 'w',
      dropTarget: { center: beforePond.dropCenter, tile: beforePond.dropTile, navCode: beforePond.dropCode, insideWater: beforePond.insideWater, waterTiles: beforePond.waterTiles, pondTileCenters: beforePond.pondTileCenters },
      causeEffectTextVisible: atCapture.causalText, causeEffectCardVisibleLater: causalCard?.text ?? later.causalText,
      landedWait,
    };
  }

  // ---------------------------------------------------------------- run
  try {
    task = await taskSpace(env.taskName);
    page = task.page('p1');
    await page.cdp('Log.enable');
    await page.cdp('Runtime.enable');
    await page.cdp('Network.enable');
    try { await page.cdp('Emulation.setDeviceMetricsOverride', env.viewport); } catch (e) { report.notes.push('Emulation.setDeviceMetricsOverride failed: ' + String(e?.message ?? e)); }

    let loaded = false;
    let lastLoadError = '';
    const attempts = [];
    for (let attempt = 1; attempt <= 3 && !loaded; attempt++) {
      try {
        await page.goto(url);
        await sleep(600);
        // Poll for either a ready UI (world.pb + #diag-nav) or the Studio's fatal error card (missing model, bad content).
        const deadline = Date.now() + 60000;
        let probe = null;
        while (Date.now() < deadline) {
          try {
            probe = await page.evaluate(() => ({ pb: !!window.pb, fatal: document.querySelector('#app pre.fatal')?.textContent ?? null, diag: !!document.querySelector('#diag-nav'), ready: !!window.pb && !!document.querySelector('#diag-nav') }));
          } catch (e) { probe = null; }
          if (probe && probe.fatal) break;
          if (probe && probe.ready) break;
          await sleep(350);
        }
        if (probe && probe.ready && !probe.fatal) {
          attempts.push({ attempt, ok: true });
          loaded = true;
        } else if (probe && probe.fatal) {
          lastLoadError = 'fatal page: ' + probe.fatal.slice(0, 600);
          attempts.push({ attempt, ok: false, error: lastLoadError });
          await sleep(3500);
        } else {
          lastLoadError = 'timed out waiting for world.pb and #diag-nav';
          attempts.push({ attempt, ok: false, error: lastLoadError });
          await sleep(2500);
        }
      } catch (e) {
        lastLoadError = String(e?.message ?? e);
        attempts.push({ attempt, ok: false, error: lastLoadError });
        await sleep(2500);
      }
    }
    report.load = { attempts, ok: loaded };
    if (!loaded) throw new Error('Studio did not reach a ready UI: ' + lastLoadError);

    // settle: world built, all models preloaded, opening golden-afternoon lighting
    await sleep(4500);
    const boot = await page.evaluate(() => {
      const pb = window.pb;
      const w = pb && pb.world;
      return {
        pb: !!pb, agents: w?.agents?.length ?? 0, props: w?.props?.length ?? 0, tiles: w?.resolvedTiles?.length ?? 0,
        sceneId: pb?.store?.content?.scene?.id ?? null, sceneLabel: pb?.store?.content?.scene?.label ?? null,
        tiles: (w?.resolvedTiles || []).map((t) => t.id), canvas: (() => { const c = pb?.vp?.canvas; return c ? [c.width, c.height, c.clientWidth, c.clientHeight] : null; })(),
        title: document.title, url: location.href,
      };
    });
    report.info = { boot };
    if (!boot.pb || !boot.agents || boot.tiles < 9) throw new Error('Studio world incomplete: ' + JSON.stringify(boot));
    if (env.pondOnly) {
      // Pond-only re-capture after a src fix: reuse the full run's other captures; only the pond drop + its report are refreshed.
      const w = await waterProbe('pond');
      if (!w || !w.waterProgramsOk || !w.allWaterMeshesVisible) throw new Error('Water health probe failed (pond-only run)');
      await capturePondLeaf();
      report.ok = true;
    } else {

    // 1. default opening state (autumn, ~16.2 h, clear) - full 3x3
    await captureOpening();

    // 2. camera presets: front / side / top then Reset Fit
    await captureAngles();

    // 3. nav + collider overlays
    await captureNavColliders();

    // 4. Scale Reference Mode
    await captureScale();

    // 5. evening via the real Light & Environment hour control
    try { await captureEvening(); } catch (e) { report.steps.evening = { status: 'not-captured', error: String(e?.stack ?? e) }; throw e; }

    // 6. rain via Weather & Surfaces
    try { await captureRain(); } catch (e) { report.steps.rain = { status: 'not-captured', error: String(e?.stack ?? e) }; throw e; }

    // 7. optional interactions: falling leaves, leaf pile + Curlet scatter, pond leaf
    try { await captureLeavesFalling(); } catch (e) { report.steps['leaves-falling'] = { status: 'not-captured', error: String(e?.stack ?? e) }; report.notes.push('leaves-falling optional step failed: ' + String(e?.message ?? e)); }
    try {
      await goRail('weather', 'Weather & Surfaces');
      await waitFor('Weather preview card (for contact test)', async () => await page.evaluate(() => [...document.querySelectorAll('.panel section.card h3')].some((h) => /Contact test/.test(h.textContent || ''))), 5000);
      await captureLeafPileAndScatter();
    } catch (e) {
      if (!report.steps['leaf-pile'] || report.steps['leaf-pile'].status !== 'captured') report.steps['leaf-pile'] = { status: 'not-captured', error: String(e?.stack ?? e) };
      if (!report.steps['creature-leaves'] || report.steps['creature-leaves'].status !== 'captured') report.steps['creature-leaves'] = { status: 'not-captured', error: String(e?.stack ?? e) };
      report.notes.push('leaf-pile / creature-leaves optional step failed: ' + String(e?.message ?? e));
    }
    // The pond leaf drop is independent of the contact test: always attempt it.
    try { await capturePondLeaf(); } catch (e) { report.steps['leaf-pond'] = { status: 'not-captured', error: String(e?.stack ?? e) }; report.notes.push('pond leaf optional step failed: ' + String(e?.message ?? e)); }

    // 8. final state, status text and info
    await sleep(700);
    const finalState = await readState();
    report.states.final = finalState;
    const finalWater = await waterProbe('final');
    report.info = { ...(report.info || {}), waterOk: finalWater ? finalWater.waterProgramsOk && finalWater.allWaterMeshesVisible : null };
    report.info = {
      ...report.info,
      title: await page.title(),
      url: await page.evaluate(() => location.href),
      scene: { id: boot.sceneId, label: boot.sceneLabel, tiles: boot.tiles },
      canvas: await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, width: c.width, height: c.height, css: [c.clientWidth, c.clientHeight], rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] }; })),
      statusText: await page.evaluate(() => {
        const spans = [...document.querySelectorAll('.vp-hud span')].map((s) => s.textContent);
        const lines = document.body.innerText.split('\n').map((l) => l.trim()).filter(Boolean);
        const picked = [...new Set([...spans, ...lines.filter((l) => /fps|frame|ms\b|calls|tris|autumn|litter|leaves landed|noticed by|steps|resting|walking|golden afternoon/i.test(l))])];
        return picked.slice(0, 40);
      }),
      hud: finalState.hud,
      stats: finalState.stats,
      worldInfo: finalState.worldInfo,
      weather: finalState.weather,
      clock: { hour: finalState.hour, ...finalState.clock },
      readings: finalState.readings,
      contactStatus: finalState.contactStatus,
      panelTitle: finalState.panelTitle,
      sceneLabel: await page.evaluate(() => document.querySelector('.panel select option:checked')?.textContent ?? null),
    };

    report.ok = true;
    }
  } catch (e) {
    fatal = e;
    report.error = String(e?.stack ?? e);
  } finally {
    // collect browser errors / console / network evidence before closing the page
    if (page) {
      try {
        const events = await page.events();
        const evs = Array.isArray(events) ? events : events.events ?? [];
        const host2 = host;
        const appRelevant = (s) => s.includes(host2) || s.includes('127.0.0.1:' + new URL(url).port) || !/https?:\/\/|chrome:\/\//.test(s);
        for (const e of evs) {
          if (!e || !e.method) continue;
          const p = e.params || {};
          if (e.method === 'Runtime.exceptionThrown') {
            const d = p.exceptionDetails || {};
            const text = d.exception?.description || d.text || 'exception';
            const where = [d.url, ...((d.stackTrace?.callFrames || []).map((f) => f.url))].filter(Boolean).join(' ');
            if (appRelevant(where + ' ' + text)) report.browserErrors.push({ kind: 'exception', method: e.method, text, url: d.url || null });
          } else if (e.method === 'Log.entryAdded') {
            const en = p.entry || {};
            const text = en.text || '';
            const s = JSON.stringify(en);
            const ours = appRelevant((en.url || '') + ' ' + text) || appRelevant(s);
            if (en.level === 'error') {
              if (ours) {
                const rec = { kind: 'log', method: e.method, level: en.level, text, url: en.url || null, source: en.source || null };
                report.browserErrors.push(rec);
                if (isWebglProblem(text)) report.webglErrors.push(rec);
              }
            } else if (en.level === 'warning' || en.level === 'warn') {
              // WebGL / three.js shader failures arrive as browser *warnings*; record every warning, fail on WebGL trouble.
              const webgl = isWebglProblem(text) || en.source === 'rendering' || /\[\.WebGL-|useProgram|glDraw|WebGLRenderingContext|GL_INVALID/.test(text);
              if (ours || webgl) {
                if (report.consoleMessages.length < 60) report.consoleMessages.push({ type: 'log-warning', source: en.source || null, text: text.slice(0, 800), url: en.url || null });
                if (webgl) report.webglErrors.push({ kind: 'log-warning', method: e.method, level: en.level, source: en.source || null, text: text.slice(0, 1600), url: en.url || null });
              }
            } else if (en.level === 'info' && isWebglProblem(text)) {
              report.webglErrors.push({ kind: 'log-info', method: e.method, level: en.level, source: en.source || null, text: text.slice(0, 1600), url: en.url || null });
            }
          } else if (e.method === 'Runtime.consoleAPICalled') {
            const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
            const where = [...((p.stackTrace?.callFrames || []).map((f) => f.url))].filter(Boolean).join(' ');
            if (p.type === 'error') {
              if (appRelevant(where + ' ' + text)) {
                const rec = { kind: 'console', method: e.method, type: 'error', text: text.slice(0, 1600), url: where || null };
                report.browserErrors.push(rec);
                if (isWebglProblem(text)) report.webglErrors.push(rec);
              }
            } else if (p.type === 'warning' || p.type === 'warn') {
              if (appRelevant(where + ' ' + text) || isWebglProblem(text)) {
                if (report.consoleMessages.length < 60) report.consoleMessages.push({ type: p.type, text: text.slice(0, 800), url: where || null });
                if (isWebglProblem(text)) report.webglErrors.push({ kind: 'console-warning', method: e.method, type: p.type, text: text.slice(0, 1600), url: where || null });
              }
            }
          } else if (e.method === 'Network.responseReceived') {
            const resp = p.response || {};
            const ru = resp.url || '';
            if (ru.startsWith(host2) || ru.startsWith('http://127.0.0.1:' + new URL(url).port)) {
              if (/\/assets\/environment\/(autumn|tree-lab|visuals\/tree_v2)\//.test(ru) && report.assetsLoaded.length < 120) report.assetsLoaded.push({ file: ru.split('/').pop().split('?')[0], status: resp.status, mime: resp.mimeType, url: ru.replace('http://127.0.0.1:' + new URL(url).port, '') });
              if (resp.status >= 400) report.failedRequests.push({ kind: 'http', status: resp.status, url: ru });
            }
          } else if (e.method === 'Network.loadingFailed') {
            const ru = p.request?.url || '';
            // URL is not always on loadingFailed; record failures only when the error text suggests our origin
            if (ru.includes(host2) || (p.errorText && p.blockedReason === undefined && false)) report.failedRequests.push({ kind: 'loadingFailed', error: p.errorText || null, url: ru || null, type: p.type || null });
          }
        }
        report.eventSummary = { total: evs.length, runtimeMethods: [...new Set(evs.map((e) => e.method).filter((m) => /Runtime|Log\.|Network\.(responseReceived|loadingFailed)/.test(m || '')))].slice(0, 30) };
      } catch (e) {
        report.notes.push('event collection failed: ' + String(e?.message ?? e));
      }
    }
    report.generatedAt = new Date().toISOString();
    try { await fs.writeFile(dir + '/' + (env.reportName || 'studio-report.json'), JSON.stringify(report, null, 2) + '\n'); } catch (e) { console.error('AUTUMN_REPORT_WRITE_FAILED', String(e)); }
    try { if (task) await task.finish({ keep: [] }); } catch { /* ignore */ }
  }
  const summary = {
    ok: report.ok, browserErrors: report.browserErrors.length, webglErrors: report.webglErrors.length, failedRequests: report.failedRequests.length,
    waterOk: Object.fromEntries(Object.entries(report.waterProbe || {}).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms.length }])),
    captures: report.captures.map((c) => ({ name: c.name, bytes: c.bytes })),
    steps: Object.fromEntries(Object.entries(report.steps).map(([k, v]) => [k, v.status])),
    error: report.error ?? null,
  };
  console.log('AUTUMN_CAPTURE_SUMMARY ' + JSON.stringify(summary));
  if (fatal) { console.error('AUTUMN_SESSION_FAILED', String(fatal?.stack ?? fatal)); process.exitCode = 1; }
}

// ---------------------------------------------------------------------------------------------------------------
// Launcher
// ---------------------------------------------------------------------------------------------------------------
let vite = null;
let viteLog = '';
const startedAt = new Date().toISOString();
const initialAssets = assetSnapshot();
let beforeAssets = null;
try {
  await waitForAssets();
  // Snapshot AFTER the stability wait: this is the asset set the browser will actually load.
  beforeAssets = assetSnapshot();
  log('capturing from asset set: ' + AUTUMN_GLBS.map((n) => `${n}=${beforeAssets.glbs[n]?.bytes ?? 'MISSING'}`).join(' '));
  // Remove captures from any earlier run so a step that fails this time can never appear as a stale success on disk.
  if (!pondOnly) {
    const stale = readdirSync(outDir).filter((f) => /^studio-autumn-.*\.png$/.test(f));
    for (const f of stale) { try { unlinkSync(join(outDir, f)); } catch { /* ignore */ } }
    if (stale.length) log(`removed ${stale.length} capture(s) from the previous run before starting`);
  } else {
    log('pond-only re-capture: existing captures are kept; only studio-autumn-leaf-pond*.png + pond report entries are refreshed');
  }

  vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  vite.stdout.on('data', (d) => { viteLog += String(d); });
  vite.stderr.on('data', (d) => { viteLog += String(d); });
  const t0 = Date.now();
  let up = false;
  while (Date.now() - t0 < 30000) {
    try { const r = await fetch(`${base}/`); if (r.ok) { up = true; break; } } catch { /* not up yet */ }
    await sleep(250);
  }
  if (!up) throw new Error(`Vite did not start on ${base}\n${viteLog.slice(-1500)}`);
  log(`Vite up on ${base} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);

  const browserScript = '(' + browserSession.toString() + ')(' + JSON.stringify({
    dir: outDir, url: pageUrl, host: base, viewport: VIEWPORT, eveningHour, duskHour, restoreHour: 16.2, pokeMaple, pondOnly, reportName: pondOnly ? 'studio-pond-report.json' : 'studio-report.json', taskName: 'Autumn Hollow Studio Capture',
  }) + ').catch((e) => { console.error("AUTUMN_BROWSER_FATAL", e && e.stack || String(e)); process.exitCode = 1; });\n';

  const res = spawnSync('ego-browser', ['nodejs'], { input: browserScript, encoding: 'utf8', timeout: 330000, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  if (res.error) throw res.error;
  const egoOut = `${res.stdout || ''}`.trim();
  const egoErr = `${res.stderr || ''}`.trim();
  if (res.status !== 0) log(`ego-browser exit ${res.status}\n--- stderr tail ---\n${egoErr.slice(-3500)}\n--- stdout tail ---\n${egoOut.slice(-1500)}`);

  const reportPath = join(outDir, 'studio-report.json');
  const pondReportPath = join(outDir, 'studio-pond-report.json');
  const afterAssets = assetSnapshot();
  const assetsStable = JSON.stringify(beforeAssets.glbs) === JSON.stringify(afterAssets.glbs);
  const contentStable = JSON.stringify(beforeAssets.content) === JSON.stringify(afterAssets.content);
  let report;
  if (pondOnly) {
    if (!existsSync(pondReportPath)) throw new Error(`studio-pond-report.json was not written (ego exit ${res.status}).\n${egoErr.slice(-3000)}`);
    const pondReport = JSON.parse(readFileSync(pondReportPath, 'utf8'));
    const baseReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    // merge: keep every capture/state of the full run, refresh only the pond drop evidence (+ any new browser errors)
    baseReport.ok = baseReport.ok === true && pondReport.ok === true;
    if (pondReport.error) baseReport.error = pondReport.error;
    baseReport.states.pondLeaf = pondReport.states.pondLeaf || null;
    baseReport.states.pondLeafLater = pondReport.states.pondLeafLater || null;
    baseReport.states.pondRunFinal = pondReport.states.final || null;
    if (pondReport.steps && pondReport.steps['leaf-pond']) baseReport.steps['leaf-pond'] = pondReport.steps['leaf-pond'];
    if (pondReport.interactions && pondReport.interactions.pondLeaf) baseReport.interactions.pondLeaf = pondReport.interactions.pondLeaf;
    if (pondReport.controls && pondReport.controls.behavior) baseReport.controls.behavior = pondReport.controls.behavior;
    baseReport.waterProbe = baseReport.waterProbe || {};
    const pw = Object.values(pondReport.waterProbe || {})[0];
    if (pw) baseReport.waterProbe.pondRerun = pw;
    baseReport.browserErrors = [...(baseReport.browserErrors || []), ...(pondReport.browserErrors || [])];
    baseReport.webglErrors = [...(baseReport.webglErrors || []), ...(pondReport.webglErrors || [])];
    baseReport.consoleMessages = [...(baseReport.consoleMessages || []), ...(pondReport.consoleMessages || [])];
    baseReport.failedRequests = [...(baseReport.failedRequests || []), ...(pondReport.failedRequests || [])];
    baseReport.notes = [...(baseReport.notes || []), ...(pondReport.notes || [])];
    baseReport.states.pondBehavior = {
      nowText: pondReport.states.pondRunFinal?.nowText ?? null,
      causalText: pondReport.states.pondRunFinal?.causalText ?? null,
      hud: pondReport.states.pondRunFinal?.hud ?? null,
      hour: pondReport.states.pondRunFinal?.hour ?? null,
      readings: pondReport.states.pondRunFinal?.readings ?? null,
    };
    baseReport.pondRerun = {
      at: new Date().toISOString(),
      reason: 'Behavior "drop a leaf on the pond" targeting fix (src/studio/panels/behavior.ts: pond tile rows test)',
      behaviorMtime: new Date(statSync(join(ROOT, 'src/studio/panels/behavior.ts')).mtimeMs).toISOString(),
      pondReport: 'studio-pond-report.json',
      ok: pondReport.ok === true,
      browserErrors: pondReport.browserErrors || [], webglErrors: pondReport.webglErrors || [],
      steps: pondReport.steps, waterProbe: Object.fromEntries(Object.entries(pondReport.waterProbe || {}).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms.length }])),
      assetsStableDuringPondRun: assetsStable, contentStableDuringPondRun: contentStable,
      assetsBefore: beforeAssets, assetsAfter: afterAssets,
      captures: pondReport.captures,
    };
    baseReport.generatedAt = pondReport.generatedAt || new Date().toISOString();
    baseReport.provenance = {
      ...(baseReport.provenance || {}),
      pondRerunFinishedAt: new Date().toISOString(),
      assetsAfterPondRerun: afterAssets.glbs,
    };
    for (const name of readdirSync(outDir).filter((f) => f.endsWith('.png')).sort()) (baseReport.capturesOnDisk ||= {})[name] = statSync(join(outDir, name)).size;
    writeFileSync(reportPath, JSON.stringify(baseReport, null, 2) + '\n');
    report = baseReport;
  } else {
    if (!existsSync(reportPath)) throw new Error(`studio-report.json was not written (ego exit ${res.status}).\n${egoErr.slice(-3000)}`);
    report = JSON.parse(readFileSync(reportPath, 'utf8'));
  report.provenance = {
    script: 'tools/evidence/autumn-studio.mjs',
    node: process.version,
    port,
    viewport: VIEWPORT,
    startedAt,
    finishedAt: new Date().toISOString(),
    arguments: { eveningHour, duskHour, pokeMaple },
    assetsAtLauncherStart: initialAssets,
    assetsBefore: beforeAssets,
    assetsAfter: afterAssets,
    assetsStableDuringRun: assetsStable,
    contentStableDuringRun: contentStable,
    egoExitStatus: res.status,
  };
  report.capturesOnDisk = {};
  for (const name of readdirSync(outDir).filter((f) => f.endsWith('.png')).sort()) report.capturesOnDisk[name] = statSync(join(outDir, name)).size;
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
  }

  const missingMandatory = MANDATORY.filter((n) => !existsSync(join(outDir, `${n}.png`)) || statSync(join(outDir, `${n}.png`)).size < 20000);
  const missingOptional = OPTIONAL.filter((n) => !existsSync(join(outDir, `${n}.png`)));
  const errs = report.browserErrors || [];
  const webgl = report.webglErrors || [];
  const wp = report.waterProbe || {};
  const waterOk = !!(wp.opening && wp.opening.waterProgramsOk && wp.opening.allWaterMeshesVisible && wp.final && wp.final.waterProgramsOk && wp.final.allWaterMeshesVisible);
  const summary = {
    ok: report.ok === true && errs.length === 0 && webgl.length === 0 && waterOk && missingMandatory.length === 0,
    generatedAt: report.generatedAt,
    outDir,
    browserErrors: errs.length,
    browserErrorDetails: errs.slice(0, 8),
    webglErrors: webgl.length,
    webglErrorDetails: webgl.slice(0, 8),
    waterProbe: Object.fromEntries(Object.entries(wp).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms, waters: v.waters }])),
    failedRequests: report.failedRequests || [],
    missingMandatory,
    missingOptional,
    captures: report.captures,
    capturesOnDisk: report.capturesOnDisk,
    steps: Object.fromEntries(Object.entries(report.steps || {}).map(([k, v]) => [k, v.status])),
    info: report.info ? { title: report.info.title, url: report.info.url, canvas: report.info.canvas, stats: report.info.stats, worldInfo: report.info.worldInfo, weather: report.info.weather, clock: report.info.clock, hud: report.info.hud, readings: report.info.readings } : null,
    interactions: Object.fromEntries(Object.entries(report.interactions || {}).map(([k, v]) => [k, { action: v.action, status: v.status }])),
    error: report.error ?? null,
    assetsStableDuringRun: report.provenance.assetsStableDuringRun,
    contentStableDuringRun: report.provenance.contentStableDuringRun,
    pondRerun: report.pondRerun ? { ok: report.pondRerun.ok, browserErrors: report.pondRerun.browserErrors.length, webglErrors: report.pondRerun.webglErrors.length, assetsStable: report.pondRerun.assetsStableDuringPondRun } : null,
    pondLeaf: report.steps && report.steps['leaf-pond'] ? { status: report.steps['leaf-pond'].status, dropTargetOk: report.steps['leaf-pond'].dropTargetOk, dropTarget: report.steps['leaf-pond'].dropTarget, pondWater: report.steps['leaf-pond'].pondWater, rippledDeltaAtCapture: report.steps['leaf-pond'].pondWater?.rippledDeltaAtCapture } : null,
  };
  console.log(JSON.stringify(summary, null, 2));

  // Assertions: zero browser console/runtime errors, every mandatory capture present and non-trivial, session completed.
  if (report.error) throw new Error(`Browser session failed: ${report.error}`);
  if (missingMandatory.length) throw new Error(`Mandatory captures missing/too small: ${missingMandatory.join(', ')}`);
  if (!report.ok) throw new Error('Browser session did not complete (report.ok is false)');
  if (errs.length) throw new Error(`Studio reported ${errs.length} browser console/runtime error(s): ${JSON.stringify(errs.slice(0, 3))}`);
  if (webgl.length) throw new Error(`Studio reported ${webgl.length} WebGL/shader warning(s): ${JSON.stringify(webgl.slice(0, 3))}`);
  if (!waterOk) throw new Error('Water health probe failed: ' + JSON.stringify(Object.fromEntries(Object.entries(wp).map(([k, v]) => [k, { waterProgramsOk: v.waterProgramsOk, allWaterMeshesVisible: v.allWaterMeshesVisible, waterPrograms: v.waterPrograms }]))).slice(0, 1800));
  if (pondOnly || (report.steps && report.steps['leaf-pond'] && report.steps['leaf-pond'].status === 'captured')) {
    const pd = report.steps['leaf-pond'] || {};
    if (pd.status === 'captured' && pd.dropTargetOk !== true) throw new Error('Pond drop did not target amber_pond water: ' + JSON.stringify({ dropTarget: pd.dropTarget, pondWater: pd.pondWater }).slice(0, 1200));
  }
  process.exitCode = 0;
} catch (e) {
  console.error('[autumn-studio] FAILED:', String(e?.stack ?? e));
  if (viteLog) console.error('[autumn-studio] vite log tail:\n' + viteLog.slice(-2500));
  process.exitCode = 1;
} finally {
  try { if (vite && !vite.killed) vite.kill(); } catch { /* ignore */ }
}
