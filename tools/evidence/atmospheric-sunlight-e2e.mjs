/** Native Electron atmosphere QA. Build first, then run this from the repository root. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { newSave } from '../../src/core/economy.ts';

const output = path.resolve(process.env.PB_ATMOSPHERE_REPORT ?? 'reports/production/atmospheric-sunlight');
const captureCycle = process.argv.includes('--cycle');
const captureHabitats = process.argv.includes('--habitats');
const noSandbox = process.argv.includes('--no-sandbox');
const result = { launcher: 'Native Electron development build', sandboxDisabledForQa: noSandbox, scenes: {}, checks: [] };
fs.mkdirSync(output, { recursive: true });

function check(label, pass, metrics) {
  result.checks.push({ label, pass, metrics });
  console.log(label, pass ? 'PASS' : 'FAIL');
}

function png(dir, name, url) {
  const destination = path.join(output, dir);
  fs.mkdirSync(destination, { recursive: true });
  const file = path.join(destination, name + '.png');
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  return file;
}

async function compare(before, after) {
  const a = await sharp(before).ensureAlpha().raw().toBuffer();
  const b = await sharp(after).ensureAlpha().raw().toBuffer();
  assert.equal(a.length, b.length);
  const metrics = { alphaChanged: 0, alphaMax: 0, clear: 0, clearRgbChanged: 0, colored: 0, touched: 0, addedHighlights: 0, totalLift: 0 };
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] !== b[i + 3]) metrics.alphaChanged++;
    metrics.alphaMax = Math.max(metrics.alphaMax, Math.abs(a[i + 3] - b[i + 3]));
    const delta = Math.max(...[0, 1, 2].map((j) => Math.abs(a[i + j] - b[i + j])));
    if (a[i + 3] === 0) {
      metrics.clear++;
      if (b[i + 3] !== 0 || delta !== 0) metrics.clearRgbChanged++;
    }
    if (delta > 2 && a[i + 3] !== 0) metrics.touched++;
    if (Math.max(b[i], b[i + 1], b[i + 2]) > 2 && b[i + 3] !== 0) metrics.colored++;
    if (Math.max(b[i], b[i + 1], b[i + 2]) >= 252 && Math.max(a[i], a[i + 1], a[i + 2]) < 252) metrics.addedHighlights++;
    metrics.totalLift += (b[i] - a[i]) + (b[i + 1] - a[i + 1]) + (b[i + 2] - a[i + 2]);
  }
  return metrics;
}

async function samplePerformance(page, view) {
  return page.evaluate(async (view) => {
    const world = window.pb.world;
    const controller = world.worldCamera;
    if (view === 'overview') controller.focusWorld(true);
    else if (view === 'habitat') {
      controller.focusHabitat(world.habitats[0].id, true);
      controller.zoomTo(controller.habitatHeight * 0.52, true);
    }
    world.stepCamera(0.1);
    world.setBackdrop('transparent');
    world.clock.paused = true;
    world.clock.hour = 17.6;
    world.weather.setPreview('clear', 0);
    const frames = (n) => new Promise((resolve) => {
      const fps = [], gpu = [];
      let start;
      let last;
      const observe = (t) => {
        start ??= t;
        if (last !== undefined) {
          fps.push(t - last);
          if (world.stats.gpuMs > 0) gpu.push(world.stats.gpuMs);
        }
        last = t;
        if (fps.length < n) requestAnimationFrame(observe);
        else {
          const quantile = (a, p) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)] ?? null;
          resolve({
            fps: +(n * 1000 / (t - start)).toFixed(2), frames: n,
            frameP95ms: quantile(fps, 0.95), gpuP50ms: quantile(gpu, 0.5), gpuP95ms: quantile(gpu, 0.95), gpuSamples: gpu.length,
            calls: world.stats.calls, triangles: world.stats.triangles,
            dimensions: [world.canvas.width, world.canvas.height], overview: world.adaptive.report.overviewActive,
            casters: world.adaptive.report.shadowCasters,
          });
        }
      };
      requestAnimationFrame(observe);
    });
    const samples = {};
    for (const quality of ['low', 'medium', 'high']) {
      window.pb.performance.update({ graphicsQuality: quality });
      await frames(60);
      samples[quality] = [];
      for (const mode of ['off', 'final', 'final', 'off']) {
        world.setAtmosphereDebug({ mode });
        await frames(26);
        samples[quality].push({ mode, ...(await frames(60)) });
      }
    }
    world.setAtmosphereDebug(null);
    return samples;
  }, view);
}

async function visualSamples(page) {
  return page.evaluate(() => {
    const world = window.pb.world;
    world.clock.paused = true;
    world.ambient.group.visible = false;
    world.weather.setPreview('clear', 0);
    world.weather.rain = 0;
    world.weather.snow = 0;
    world.applyGraphicsBudget(world.content.desktop.graphics.presets.high, 'high');
    const images = {};
    function capture(name, backdrop, hour, debug = {}) {
      world.clock.hour = hour;
      world.time = 12;
      world.setBackdrop(backdrop);
      world.setAtmosphereDebug(debug);
      images[name] = world.capture();
    }
    for (const [name, hour] of [['morning', 9], ['midday', 13], ['golden', 17.6], ['sunset', 18.6], ['night', 22]]) {
      for (const backdrop of ['transparent', 'sky']) {
        capture(backdrop + '-' + name + '-off', backdrop, hour, { mode: 'off' });
        capture(backdrop + '-' + name, backdrop, hour);
      }
    }
    for (const hour of [6, 9, 12, 15, 18, 21, 0]) {
      capture('orbit-' + String(hour).padStart(2, '0'), 'sky', hour);
    }
    for (const hour of [9, 12, 15, 17.6]) {
      capture('pollen-' + hour, 'sky', hour, { mode: 'particles' });
    }
    for (const mode of ['rays', 'particles', 'occlusion', 'shadow', 'ground']) {
      capture('debug-' + mode, 'sky', 17.6, { mode });
    }
    capture('debug-clear', 'sky', 17.6, { mode: 'rays', cloudCoverage: 0 });
    capture('debug-covered', 'sky', 17.6, { mode: 'rays', cloudCoverage: 0.8 });
    const tree = world.props.find(({ objectId }) => objectId === 'hybrid_tree_v3');
    if (tree) {
      const blockers = [];
      tree.group.updateWorldMatrix(true, true);
      tree.group.traverse((source) => {
        if (!source.isMesh || !source.castShadow) return;
        const proxy = source.clone(false);
        proxy.layers.set(3); // SHADOW_ONLY_LAYER: leave camera color and depth unchanged.
        proxy.matrixAutoUpdate = false;
        proxy.matrix.copy(source.matrixWorld);
        proxy.matrix.elements[12] += 1.1;
        proxy.matrix.elements[14] += 0.7;
        blockers.push(proxy);
      });
      world.scene.add(...blockers);
      world.lights.sun.shadow.needsUpdate = true;
      try {
        capture('debug-shadow-blocker', 'sky', 17.6, { mode: 'rays' });
      } finally {
        for (const blocker of blockers) blocker.removeFromParent();
        world.lights.sun.shadow.needsUpdate = true;
      }
    }
    world.weather.rain = 1;
    world.weather.setPreview('rain', 1);
    capture('rain-off', 'transparent', 17.6, { mode: 'off' });
    capture('rain', 'transparent', 17.6);
    world.weather.rain = 0;
    world.weather.setPreview('clear', 0);
    for (let i = 0; i < 12; i++) {
      // Advance the actual shared cloud positions at a controlled rate, with the camera and clock held.
      world.setBackdrop('sky');
      world.time = 12 + i * 4;
      world.setAtmosphereDebug({});
      images['cloud-' + String(i).padStart(2, '0')] = world.capture();
    }
    for (let i = 0; i < 12; i++) {
      const camera = world.worldCamera;
      camera.panByPixels(5, -2);
      camera.zoomBy(0.96, 0.53, 0.53);
      for (let tick = 0; tick < 4; tick++) world.stepCamera(1 / 60);
      capture('camera-' + String(i).padStart(2, '0'), 'sky', 17.6);
    }
    world.worldCamera.reset(true);
    world.stepCamera(0.1);
    world.ambient.group.visible = true;
    world.setAtmosphereDebug(null);
    return images;
  });
}

async function cycleFrames(page) {
  const destination = path.resolve('reports/tmp/solar-cycle');
  fs.mkdirSync(destination, { recursive: true });
  const samples = [];
  for (let start = 0; start < 144; start += 12) {
    const frames = await page.evaluate((start) => {
      const w = window.pb.world;
      w.setBackdrop('sky');
      w.setAtmosphereDebug(null);
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 480;
      const context = canvas.getContext("2d");
      const images = [];
      w.clock.mode = "accelerated";
      w.clock.speed = w.clock.cycleMinutes * 60 / (144 / 30);
      try {
        for (let i = start; i < start + 12; i++) {
          w.clock.hour = (i - 1) / 6;
          w.clock.paused = false;
          w.update(1 / 30);
          w.clock.paused = true;
          w.render();
          context.drawImage(w.canvas, 0, 0, 640, 480);
          images.push({ i, hour: w.solar.hour, azimuth: w.solar.azimuth, elevation: w.solar.elevation, irradiance: w.solar.intensity, image: canvas.toDataURL("image/jpeg", 0.89) });
        }
      } finally { w.clock.speed = 1; w.clock.paused = true; }
      return images;
    }, start);
    for (const { image, i, ...sample } of frames) {
      fs.writeFileSync(path.join(destination, String(i).padStart(3, "0") + ".jpg"), Buffer.from(image.split(",")[1], "base64"));
      samples.push({ i, ...sample });
    }
  }
  return samples;
}

async function run(kind, sceneId) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-atmosphere-qa-'));
  const errors = [];
  let application;
  try {
    const save = newSave(Date.now());
    save.onboarding = 'done';
    fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
    fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
      windowPreset: 'max',
      performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
    }));
    if (process.platform === 'win32' && noSandbox) {
      execFileSync('icacls', [profile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
    }
    application = await _electron.launch({
      args: ['.', ...(noSandbox ? ['--no-sandbox'] : []), ...(kind === 'connected' ? ['--world=lab'] : []), ...(sceneId ? ['--scene=' + sceneId] : [])],
      cwd: process.cwd(),
      env: { ...process.env, PB_USER_DATA: profile },
      timeout: 60_000,
    });
    const page = await application.firstWindow();
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForFunction(() => window.pb?.world?.setAtmosphereDebug, null, { timeout: 45_000 });
    await page.waitForTimeout(2100);
    const size = await page.evaluate(() => {
      const world = window.pb.world;
      const gl = world.renderer.getContext();
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        tiles: world.chunks.length,
        habitats: world.habitats.map(({ id, sceneId }) => ({ id, sceneId })),
        adapter: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      };
    });
    const electron = await application.evaluate(() => process.versions.electron);
    const data = result.scenes[kind] = { electron, ...size, errors };
    if (sceneId) {
      const frames = await page.evaluate(() => {
        const w = window.pb.world;
        w.clock.paused = true;
        w.setBackdrop('sky');
        w.setWeatherPreview('clear');
        w.weather.rain = 0; w.weather.snow = 0;
        const frames = {};
        for (const [name, hour] of [['morning', 9], ['afternoon', 15], ['night', 21]]) {
          w.clock.hour = hour;
          w.setAtmosphereDebug({ mode: 'final' });
          frames[name] = w.capture();
        }
        if (window.pb.world.content.scene.meta.id === 'crystal-cavern') {
          w.clock.hour = 15;
          w.applyLighting();
          const shelter = w.uniforms.uSolarShelterCount;
          const current = shelter.value;
          try {
            shelter.value = 0;
            frames['direct-sun-control'] = w.capture();
          } finally { shelter.value = current; }
        }
        return frames;
      });
      const files = Object.fromEntries(Object.entries(frames).map(([name, url]) => [name, png(sceneId, name, url)]));
      if (sceneId === 'crystal-cavern') {
        data.shelter = await compare(files.afternoon, files['direct-sun-control']);
        check('Crystal Cavern blocks direct sunlight while retaining local illumination', data.shelter.totalLift > 0 && data.shelter.touched > 1000, data.shelter);
      }
    } else if (kind === 'solo') {
      const local = await page.evaluate(() => {
        const now = new Date();
        const hour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
        return { mode: window.pb.world.clock.mode, currentHour: hour, sampled: window.pb.world.solar.hour };
      });
      check('Desktop boots with the current local hour', local.mode === 'local' && Math.abs(local.sampled - local.currentHour) < 0.002, local);
      const frames = await visualSamples(page);
      const files = Object.fromEntries(Object.entries(frames).map(([name, url]) => [name, png('solo', name, url)]));
      data.comparisons = {};
      for (const name of ['transparent-morning', 'transparent-midday', 'transparent-golden', 'transparent-sunset', 'transparent-night', 'sky-golden', 'rain']) {
        data.comparisons[name] = await compare(files[name + '-off'], files[name]);
      }
      const transparent = data.comparisons['transparent-golden'];
      check('Transparent coverage and clear pixels', transparent.alphaChanged === 0 && transparent.clearRgbChanged === 0, transparent);
      check('Golden-hour scattering affects covered pixels', transparent.touched > 1000, transparent);
      check('rain gates daytime shafts', data.comparisons.rain.touched === 0, data.comparisons.rain);
      // ADR 0075: at night the same pass carries faint moon shafts instead of none: transparency intact, far below day
      const night = data.comparisons['transparent-night'];
      check('transparent-night carries at most faint moon shafts (≤ 12 % of golden-hour lift, transparency intact)',
        night.alphaChanged === 0 && night.clearRgbChanged === 0 && night.totalLift >= 0 && night.totalLift <= 0.12 * transparent.totalLift,
        { night, goldenLift: transparent.totalLift, ratio: +(night.totalLift / transparent.totalLift).toFixed(4) });
      const chroma = {};
      for (const name of ['transparent-golden-off', 'transparent-golden']) {
        const out = path.join(output, 'solo', name + '-chroma.png');
        await sharp(files[name]).flatten({ background: '#00ff00' }).toFile(out);
        chroma[name] = out;
      }
      const clear = await sharp(files['transparent-golden-off']).raw().toBuffer();
      const after = await sharp(chroma['transparent-golden']).removeAlpha().raw().toBuffer();
      let greenLeak = 0;
      for (let i = 0; i < after.length / 3; i++) {
        if (clear[i * 4 + 3] === 0 && (after[i * 3] !== 0 || after[i * 3 + 1] !== 255 || after[i * 3 + 2] !== 0)) greenLeak++;
      }
      check('Pure chroma-green outside transparent coverage', greenLeak === 0, { greenLeak });
      const blocker = files['debug-shadow-blocker'] && await compare(files['debug-clear'], files['debug-shadow-blocker']);
      check('Shadow-only tree changes the ray field without changing camera depth', !!blocker && blocker.touched > 1000, blocker);
      const particleMax = await Promise.all([9, 12, 15, 17.6].map(async (h) => {
        const stats = await sharp(files['pollen-' + h]).stats();
        return Math.max(...stats.channels.slice(0, 3).map((ch) => ch.max));
      }));
      check('Illuminated pollen is visible in the particle-only pass', particleMax.some((max) => max > 4), particleMax);
      const cloud = await compare(files['debug-clear'], files['debug-covered']);
      check('Cloud coverage dims scattered light', cloud.totalLift < 0, cloud);
      check('Camera motion changes the rendered frame', (await compare(files['camera-00'], files['camera-11'])).touched > 1000);
      check('Shared cloud drift changes the rendered frame', (await compare(files['cloud-00'], files['cloud-11'])).touched > 1000);
      data.performance = { solo: await samplePerformance(page, 'solo') };
      data.frameCaps = await page.evaluate(async () => {
        const { world, performance } = window.pb;
        const original = world.render;
        const caps = {};
        performance.update({ graphicsQuality: "medium", adaptiveGraphics: false });
        try {
          for (const cap of [15, 22, 30, 60]) {
            performance.update({ focusedFps: cap, unfocusedFps: cap });
            await new Promise((resolve) => setTimeout(resolve, 200));
            let count = 0;
            world.render = function () { count++; return original.call(this); };
            const start = window.performance.now();
            await new Promise((resolve) => setTimeout(resolve, 1050));
            caps[cap] = Math.round(1000 * count / (window.performance.now() - start));
          }
        } finally { world.render = original; performance.update({ focusedFps: 60, unfocusedFps: 60 }); }
        return caps;
      });
      check('Existing 15, 22, 30 and 60 FPS policies bound frame cadence', Object.entries(data.frameCaps).every(([cap, measured]) => measured >= Number(cap) - 3 && measured <= Number(cap) + 2), data.frameCaps);
      if (captureCycle) data.orbit = await cycleFrames(page);
    } else {
      data.performance = { overview: await samplePerformance(page, 'overview'), habitat: await samplePerformance(page, 'habitat') };
      check('Connected overview skips shafts and focused High view has casters', data.performance.overview.high.every((run) => run.overview) && data.performance.habitat.high.every((run) => !run.overview && run.casters > 0));
      const previews = await page.evaluate(() => {
        const world = window.pb.world;
        world.setBackdrop('sky');
        world.setAtmosphereDebug(null);
        const habitat = world.capture();
        world.worldCamera.focusWorld(true);
        world.stepCamera(0.1);
        return { habitat, overview: world.capture() };
      });
      for (const [name, url] of Object.entries(previews)) png('connected', name, url);
    }
    check(kind + ' renderer reports no errors', errors.length === 0, errors);
  } finally {
    await application?.close();
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('pb-atmosphere-qa-')) {
      fs.rmSync(profile, { recursive: true, force: true });
    }
  }
}

try {
  await run('solo');
  await run('connected');
  if (captureHabitats) {
    for (const id of ['mossy-sanctuary', 'forgotten-hollow', 'countryside-waterfall-village', 'coral-lagoon', 'crystal-cavern']) {
      await run(id, id);
    }
  }
} catch (error) {
  result.failure = String(error?.stack ?? error);
  console.error(result.failure);
} finally {
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2) + '\n');
}
if (result.failure || result.checks.some((item) => !item.pass)) process.exitCode = 1;
