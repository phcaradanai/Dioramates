/**
 * Historical ribbon renderer baseline. Run this harness from f516e61f or an earlier ribbon build.
 * Refined Forest Glade sun rays — native Electron evidence in a disposable Low-integrity profile.
 * Captures transparent desktop frames and opaque sky-backdrop frames, measures the shafts against a
 * same-frame shafts-off control, samples slow motion on the transparent desktop, and optionally
 * records a short steady-state frame-time sample. Usage:
 *   node tools/evidence/sun-shafts-e2e.mjs [--no-sandbox] [--perf]
 * Writes reports/production/art-glade/sun-rays-polish/.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import { newSave } from '../../src/core/economy.ts';

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-sun-rays-'));
const output = path.resolve('reports/production/art-glade/sun-rays-polish');
fs.mkdirSync(output, { recursive: true });
const save = newSave(Date.now());
save.onboarding = 'done';
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
  windowPreset: 'max',
  performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
}));
const errors = [];
const result = { renderer: 'Electron native, high graphics, Max 960×720', states: {}, motion: null, perf: null };
let app;
try {
  if (process.platform === 'win32') execFileSync('icacls', [profile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
  app = await _electron.launch({
    args: ['.', ...(process.argv.includes('--no-sandbox') ? ['--no-sandbox'] : [])],
    cwd: process.cwd(),
    env: { ...process.env, PB_USER_DATA: profile },
    timeout: 60_000,
  });
  const page = await app.firstWindow();
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  result.electron = await app.evaluate(({ app: electronApp }) => electronApp.getVersion());
  await page.waitForFunction(() => window.pb?.world?.scene.getObjectByName('sun-shafts') && window.pb.world.scene.getObjectByName('sun-shaft-motes'), null, { timeout: 30_000 });
  await page.waitForTimeout(1800);
  const out = await page.evaluate(async (wantPerf) => {
    const world = window.pb.world;
    const shafts = world.scene.getObjectByName('sun-shafts');
    const motes = world.scene.getObjectByName('sun-shaft-motes');
    const canvas = document.createElement('canvas');
    canvas.width = world.canvas.width;
    canvas.height = world.canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const pixels = async (dataUrl) => {
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const setAtmosphere = (hour, time, rain = 0, cover = 0) => {
      world.clock.paused = true;
      world.clock.hour = hour;
      world.time = time;
      world.weather.rain = rain;
      world.weather.snow = 0;
      world.weather.setPreview(rain ? 'rain' : 'clear', rain);
      world.applyLighting();
      world.uniforms.uClouds.value.forEach((cloud) => { cloud.w = 0; });
      if (cover) world.uniforms.uClouds.value[0].set(world.center.x, world.center.z, world.radius * 2, cover);
    };
    const states = {};
    const rawImages = {};
    const skyImages = {};
    // Hold unrelated ambient fauna still for clean, repeatable still frames; restore it before the live frame-time sample.
    world.ambient.group.visible = false;
    world.setBackdrop('transparent');
    const samples = [
      ['morning', 9, 12, 0, 0], ['noon', 13, 12, 0, 0], ['afternoon', 16, 12, 0, 0],
      ['golden', 17.6, 12, 0, 0], ['sunset', 18.6, 12, 0, 0], ['cloud', 17.6, 12, 0, 0.6],
      ['night', 22, 12, 0, 0], ['rain', 17.6, 12, 1, 0],
    ];
    for (const [name, hour, time, rain, cover] of samples) {
      setAtmosphere(hour, time, rain, cover);
      const ribbonVisible = shafts.visible;
      const moteVisible = motes.visible;
      // Per-fragment cloud shade lives in uClouds too. Apply the snapshot cloud after sky.update.
      if (cover) world.uniforms.uClouds.value[0].set(world.center.x, world.center.z, world.radius * 2, cover);
      shafts.visible = false;
      motes.visible = false;
      const before = world.capture();
      const beforeCalls = world.stats.calls;
      const beforeTriangles = world.stats.triangles;
      const beforePoints = world.renderer.info.render.points;
      shafts.visible = ribbonVisible;
      motes.visible = moteVisible;
      const after = world.capture();
      const metrics = {
        ribbonsVisible: ribbonVisible,
        motesVisible: moteVisible,
        drawCalls: world.stats.calls - beforeCalls,
        triangles: world.stats.triangles - beforeTriangles,
        points: world.renderer.info.render.points - beforePoints,
        sun: world.light.sunDir.toArray().map((n) => +n.toFixed(5)),
        alphaChanged: 0, clearPixels: 0, changed: 0, warmChanged: 0, maxChannelLift: 0,
        clippedPixels: 0, meanLiftRgb: [0, 0, 0],
      };
      const a = await pixels(before);
      const b = await pixels(after);
      const liftSum = [0, 0, 0];
      let warm = 0;
      for (let i = 0; i < a.length; i += 4) {
        const dr = b[i] - a[i], dg = b[i + 1] - a[i + 1], db = b[i + 2] - a[i + 2];
        const lift = Math.max(dr, dg, db);
        if (lift > 2) {
          metrics.changed++;
          liftSum[0] += dr; liftSum[1] += dg; liftSum[2] += db;
          if (dr - db > 2) warm++;
        }
        if (dr > 2 || dg > 2 || db > 2) metrics.maxChannelLift = Math.max(metrics.maxChannelLift, lift);
        if (a[i + 3] !== b[i + 3]) metrics.alphaChanged++;
        if (!a[i + 3]) metrics.clearPixels++;
        if ((a[i] < 250 && b[i] >= 253) || (a[i + 1] < 250 && b[i + 1] >= 253) || (a[i + 2] < 250 && b[i + 2] >= 253)) metrics.clippedPixels++;
      }
      metrics.warmChanged = warm;
      if (metrics.changed) metrics.meanLiftRgb = liftSum.map((v) => +(v / metrics.changed).toFixed(2));
      states[name] = metrics;
      if (['morning', 'afternoon', 'golden', 'sunset'].includes(name)) rawImages[name] = after;
      if (name === 'golden') rawImages['golden-off'] = before;
      if (name === 'cloud' || name === 'night' || name === 'rain') {
        if (name === 'rain') rawImages['rain'] = after;
        if (name === 'night') rawImages['night'] = after;
      }
    }

    // Motion check: fixed-time frames of the transparent desktop at golden hour. Stills are 1 s apart;
    // temporal deltas are measured at 60 Hz so a moving mote is judged by its per-frame step, not by where it is after 0.25 s.
    const captureAt = (time, hideMotes = false) => {
      world.time = time;
      world.applyLighting();
      world.uniforms.uClouds.value.forEach((cloud) => { cloud.w = 0; });
      if (hideMotes) motes.visible = false;
      return world.capture();
    };
    const frameDelta = (a, b) => {
      let changed = 0, changedGt2 = 0, max = 0, sum = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = Math.max(Math.abs(b[i] - a[i]), Math.abs(b[i + 1] - a[i + 1]), Math.abs(b[i + 2] - a[i + 2]));
        if (d > 0) { changed++; sum += d; }
        if (d > 2) changedGt2++;
        if (d > max) max = d;
      }
      return { changed, changedGt2, maxChannelDelta: max, meanAbsDelta: changed ? +(sum / changed).toFixed(3) : 0 };
    };
    setAtmosphere(17.6, 12);
    const selected = [];
    for (const time of [12, 13, 14, 15, 16]) selected.push({ time, url: captureAt(time) });
    const dense = async (hideMotes) => {
      // Collect every fixed-time canvas while no frame callback can interleave; only then decode and compare.
      const urls = [];
      for (let i = 0; i <= 30; i++) urls.push(captureAt(12 + i / 60, hideMotes));
      motes.visible = true;
      const steps = [];
      let first = null, previous = null;
      for (let i = 0; i <= 30; i++) {
        const frame = await pixels(urls[i]);
        if (first === null) first = frame;
        if (previous) steps.push({ frameSeconds: +(i / 60).toFixed(4), ...frameDelta(previous, frame) });
        previous = frame;
      }
      return { steps, endpoint: frameDelta(first, previous) };
    };
    const ribbonsOnly = await dense(true);
    const withMotes = await dense(false);
    const longRange = frameDelta(await pixels(selected[0].url), await pixels(selected[4].url));
    const motion = { durationSeconds: 0.5, sampleHz: 60, steps: withMotes.steps, endpoint: withMotes.endpoint, ribbonsOnly: { steps: ribbonsOnly.steps, endpoint: ribbonsOnly.endpoint }, stillsSpanSeconds: 4, longRange, selected };

    // Opaque Studio-style frames use the real sky backdrop, updated after switching mode.
    world.setBackdrop('sky');
    const skySamples = [['morning', 9, 12], ['afternoon', 16, 12], ['golden', 17.6, 12], ['sunset', 18.6, 12]];
    for (const [name, hour, time] of skySamples) {
      setAtmosphere(hour, time);
      skyImages[name] = world.capture();
    }

    let perf = null;
    if (wantPerf) {
      perf = {};
      world.ambient.group.visible = true;
      world.clock.paused = true;
      for (const hour of [13, 17.6]) {
        world.clock.hour = hour;
        await new Promise((resolve) => setTimeout(resolve, 650));
        perf[hour] = await new Promise((done) => {
          const times = [], gpus = [];
          let last = performance.now();
          const step = (t) => {
            times.push(t - last); last = t;
            const g = world.gpu?.lastMs;
            if (Number.isFinite(g)) gpus.push(g);
            if (times.length < 180) requestAnimationFrame(step);
            else {
              times.sort((a, b) => a - b); gpus.sort((a, b) => a - b);
              const info = world.renderer.info.render;
              done({
                frames: times.length,
                fps: +(1000 / (times.reduce((s, x) => s + x, 0) / times.length)).toFixed(2),
                p50ms: +times[90].toFixed(2), p95ms: +times[171].toFixed(2),
                gpuP50ms: gpus.length ? +gpus[gpus.length >> 1].toFixed(3) : null,
                gpuP95ms: gpus.length ? +gpus[Math.floor(gpus.length * 0.95)].toFixed(3) : null,
                calls: info.calls, triangles: info.triangles, points: info.points,
              });
            }
          };
          requestAnimationFrame(step);
        });
      }
    }
    const gl = world.renderer.getContext();
    const rendererInfo = {
      glVersion: gl.getParameter(gl.VERSION), glslVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
      width: world.canvas.width, height: world.canvas.height, pixelRatio: world.renderer.getPixelRatio(),
      geometries: world.renderer.info.memory.geometries, textures: world.renderer.info.memory.textures,
      programs: world.renderer.info.programs?.length ?? null,
    };
    return { states, rawImages, skyImages, motion, perf, rendererInfo };
  }, process.argv.includes('--perf'));

  result.states = out.states;
  result.motion = { durationSeconds: out.motion.durationSeconds, sampleHz: out.motion.sampleHz, steps: out.motion.steps, endpoint: out.motion.endpoint, ribbonsOnly: out.motion.ribbonsOnly, stillsSpanSeconds: out.motion.stillsSpanSeconds, longRange: out.motion.longRange };
  result.perf = out.perf;
  result.rendererInfo = out.rendererInfo;
  result.assets = [];
  const savePng = (dir, name, url) => {
    const rel = dir ? path.join(dir, name) : name;
    fs.mkdirSync(path.dirname(path.join(output, rel)), { recursive: true });
    fs.writeFileSync(path.join(output, rel), Buffer.from(url.split(',')[1], 'base64'));
    result.assets.push(rel.split(path.sep).join('/'));
  };
  for (const [name, url] of Object.entries(out.rawImages)) savePng('desktop', `${name}.png`, url);
  for (const [name, url] of Object.entries(out.skyImages)) savePng('studio', `${name}.png`, url);
  for (const { time, url } of out.motion.selected) savePng('motion', `golden-t${time.toFixed(2)}.png`, url);

  for (const [name, m] of Object.entries(result.states)) {
    const lit = m.ribbonsVisible;
    assert.equal(m.motesVisible, lit, `motes share visibility at ${name}`);
    assert.ok(m.clearPixels > 0, 'native renderer still has transparent desktop pixels');
    assert.equal(m.alphaChanged, 0, `rays preserve desktop coverage at ${name}`);
    assert.equal(m.drawCalls, lit ? 2 : 0, `one ribbon batch + one mote batch when lit at ${name}`);
    if (lit) {
      assert.equal(m.triangles, 10, 'five two-triangle ribbon instances');
      assert.equal(m.points, 40, 'eight motes per beam');
      assert.ok(m.changed > 2000, `visible soft footprint at ${name}`);
      assert.ok(m.warmChanged > m.changed * 0.5, `ray lift is predominantly warm at ${name}`);
    } else {
      assert.equal(m.changed, 0, `nothing drawn at ${name}`);
      assert.equal(m.maxChannelLift, 0, `no brightening at ${name}`);
    }
  }
  assert.equal(result.states.morning.ribbonsVisible, true);
  assert.notDeepEqual(result.states.morning.sun, result.states.golden.sun);
  assert.ok(result.states.cloud.maxChannelLift < result.states.golden.maxChannelLift && result.states.cloud.maxChannelLift > 0, 'cloud shade dims but does not erase the shafts');
  assert.ok(result.states.golden.drawCalls === 2 && result.states.golden.triangles === 10 && result.states.golden.points === 40);
  assert.ok(result.states.night.drawCalls === 0 && result.states.rain.drawCalls === 0, 'night and rain hide both batches');
  assert.ok(result.motion.longRange.changed > 0, 'shimmer and drifting motes animate over four seconds');
  assert.equal(result.motion.steps.length, 30, 'dense temporal sample at 60 Hz');
  assert.ok(result.motion.ribbonsOnly.steps.every((s) => s.maxChannelDelta < 32), 'ribbon shimmer is a gentle per-frame breath');
  assert.ok(result.motion.steps.every((s) => s.maxChannelDelta < 128), 'drifting glints stay within a soft per-frame step');
  assert.deepEqual(errors, []);
} catch (error) {
  const startup = path.join(profile, 'logs', 'startup.log');
  if (fs.existsSync(startup)) console.error(fs.readFileSync(startup, 'utf8'));
  result.fatal = String(error?.stack ?? error).slice(0, 2000);
  throw error;
} finally {
  result.errors = errors;
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2) + String.fromCharCode(10));
  await app?.close();
  fs.rmSync(profile, { recursive: true, force: true });
}
console.log(JSON.stringify({ states: Object.keys(result.states).length, motionFrames: result.motion?.steps.length, perf: result.perf, errors: errors.length, output: path.relative(process.cwd(), output) }));
