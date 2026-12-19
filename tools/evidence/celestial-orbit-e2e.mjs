/**
 * Native Electron verification of the dual celestial orbit (ADR 0075) on Sakura Retreat. Build first
 * (`npm run build`), then from the repository root: `node tools/evidence/celestial-orbit-e2e.mjs [--no-sandbox]`.
 *
 * Captures, in the desktop's real transparent backdrop: the gameplay camera (final, rays only) and a developer side
 * view (full shared orbit, sun and moon markers) at 00 03 06 09 12 15 18 21 h, with the live readback of every
 * light consumer; fine 2-minute sweeps through sunset and sunrise (frame-to-frame change, light hand-over); two
 * accelerated 24-hour recordings (gameplay and side view); a replay of the previous unrelated lunar orbit; and
 * night readability measures. Isolated temporary profile only.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';

const SCENE = 'sakura-retreat';
const HOURS = [0, 3, 6, 9, 12, 15, 18, 21];
const DESK = '#5d6472'; // a mid-grey desktop behind the transparent window, for the boards
const output = path.resolve(process.env.PB_CELESTIAL_REPORT ?? 'reports/production/celestial-orbit');
const noSandbox = process.argv.includes('--no-sandbox');
const result = { launcher: 'Native Electron development build on dist/', scene: SCENE, sandboxDisabledForQa: noSandbox, hours: {}, sweeps: {}, cycle: [], checks: [] };
fs.mkdirSync(output, { recursive: true });

function check(label, pass, metrics) {
  result.checks.push({ label, pass: !!pass, metrics });
  console.log(label, pass ? 'PASS' : 'FAIL');
}
const label = (h) => String(Math.floor(h)).padStart(2, '0') + String(Math.round((h % 1) * 60)).padStart(2, '0');
function png(dir, name, url) {
  const destination = path.join(output, dir);
  fs.mkdirSync(destination, { recursive: true });
  const file = path.join(destination, name + '.png');
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  return file;
}
const rel = (f) => path.relative(process.cwd(), f).replaceAll('\\', '/');

async function board(files, columns, out, width = 480) {
  const tiles = await Promise.all(files.map(async ({ file, caption }) => {
    const img = await sharp(file).resize({ width }).flatten({ background: DESK }).png().toBuffer();
    const { height } = await sharp(img).metadata();
    const text = Buffer.from(`<svg width="${width}" height="34"><rect width="100%" height="100%" fill="#1c1f26"/><text x="10" y="23" font-family="Segoe UI, sans-serif" font-size="17" fill="#f3ead8">${caption}</text></svg>`);
    return { img: await sharp({ create: { width, height: height + 34, channels: 3, background: '#1c1f26' } }).composite([{ input: text, top: 0, left: 0 }, { input: img, top: 34, left: 0 }]).png().toBuffer(), height: height + 34 };
  }));
  const rows = Math.ceil(tiles.length / columns);
  const h = Math.max(...tiles.map((t) => t.height));
  await sharp({ create: { width: width * columns, height: h * rows, channels: 3, background: '#1c1f26' } })
    .composite(tiles.map((t, i) => ({ input: t.img, left: (i % columns) * width, top: Math.floor(i / columns) * h })))
    .jpeg({ quality: 88 }).toFile(out);
  return out;
}

/** Mean luma (0–255) of the frame flattened on the desktop grey, overall and in a crop. */
async function luma(file, crop) {
  let img = sharp(file).flatten({ background: DESK });
  if (crop) img = img.extract(crop);
  const { data, info } = await img.greyscale().raw().toBuffer({ resolveWithObject: true });
  let sum = 0, sq = 0;
  for (const v of data) { sum += v; sq += v * v; }
  const n = info.width * info.height;
  const mean = sum / n;
  return { mean: +mean.toFixed(2), std: +Math.sqrt(sq / n - mean * mean).toFixed(2) };
}

/** Mean absolute per-channel change between two frames (0–255), on the desktop grey, at quarter size. */
async function delta(a, b) {
  const read = (f) => sharp(f).flatten({ background: DESK }).resize({ width: 240 }).raw().toBuffer();
  const [x, y] = await Promise.all([read(a), read(b)]);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs(x[i] - y[i]);
  return +(sum / x.length).toFixed(3);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-celestial-qa-'));
const errors = [];
let application;
try {
  const save = newSave(Date.now());
  save.onboarding = 'done';
  // one Curlet, so night readability is judged on a creature and not only on the garden
  const content = loadContent();
  const sakura = JSON.parse(fs.readFileSync(path.resolve('content/scenes/' + SCENE + '.json'), 'utf8'));
  const spawnTile = sakura.creatures?.[0]?.spawnTile ?? sakura.tiles?.[0]?.id ?? '';
  save.creatures = [{ id: 'qa-0', species: 'curlet', variant: 'CUR-001', rarity: content.families.families.curlet.variants['CUR-001'].rarity, name: 'Sprig', spawnTile, isNew: false, active: true, skinId: null }];
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
    windowPreset: 'max',
    performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
  }));
  if (process.platform === 'win32' && noSandbox) execFileSync('icacls', [profile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
  application = await _electron.launch({
    args: ['.', ...(noSandbox ? ['--no-sandbox'] : []), '--scene=' + SCENE],
    cwd: process.cwd(),
    env: { ...process.env, PB_USER_DATA: profile },
    timeout: 60_000,
  });
  const page = await application.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.waitForFunction(() => window.pb?.world?.setSolarDebug, null, { timeout: 45_000 });
  await page.waitForTimeout(2100);
  result.environment = await page.evaluate(() => {
    const w = window.pb.world;
    const gl = w.renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      sceneId: w.content.scene.meta.id, adapter: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      canvas: [w.canvas.width, w.canvas.height], backdrop: w.backdropKey, solar: w.content.environment.solar,
      minStrength: w.content.environment.atmosphericSunlight.minStrength,
    };
  });
  result.electron = await application.evaluate(() => process.versions.electron);
  assert.equal(result.environment.sceneId, SCENE);

  // A shared page helper: a still, clear, High-tier frame at an hour, in the desktop's transparent backdrop.
  await page.evaluate(() => {
    const w = window.pb.world;
    window.__qaPrepare = (hour) => {
      w.clock.paused = true;
      w.ambient.group.visible = false;
      w.setWeatherPreview('clear');
      w.weather.rain = 0; w.weather.snow = 0;
      w.setBackdrop('transparent');
      w.clock.hour = hour;
      w.time = 12;
      w.applyLighting();
    };
    window.__qaCreature = () => {
      const a = w.agents[0];
      if (!a) return null;
      const p = a.pos.clone().project(w.camera);
      return [(p.x + 1) / 2, (1 - p.y) / 2];
    };
    window.__qaHasCelestialMesh = () => {
      let found = [];
      w.scene.traverseVisible((o) => {
        if (o.name === 'solar-debug (developer only)') found.push(o.name);
        if (o.isPoints && o.parent?.constructor?.name !== 'Group' && /star/i.test(o.name ?? '')) found.push(o.name);
      });
      return found;
    };
  });
  await page.evaluate(() => window.pb.world.applyGraphicsBudget(window.pb.world.content.desktop.graphics.presets.high, 'high'));

  for (const hour of HOURS) {
    const shot = await page.evaluate((hour) => {
      const w = window.pb.world;
      window.__qaPrepare(hour);
      w.setSolarDebug(null);
      w.setAtmosphereDebug({ mode: 'final' });
      const gameplay = w.capture();
      const report = w.solarDebugReport(); // after a full final pass: the atmosphere matrix is the one it sampled
      const celestialInGameplay = window.__qaHasCelestialMesh();
      const starsVisible = w.sky?.stars?.visible ?? null;
      w.setAtmosphereDebug({ mode: 'rays' });
      const rays = w.capture();
      w.setAtmosphereDebug({ mode: 'shadow' });
      const shadow = w.capture();
      w.setAtmosphereDebug({ mode: 'final' });
      w.setSolarDebug({ sideView: true, marker: true });
      const side = w.capture();
      w.setSolarDebug(null);
      const clean = w.capture();
      return { gameplay, rays, shadow, side, clean, report, celestialInGameplay, starsVisible, creature: window.__qaCreature(), canvas: [w.canvas.width, w.canvas.height] };
    }, hour);
    const name = label(hour);
    const files = { gameplay: png('gameplay', name, shot.gameplay), rays: png('rays', name, shot.rays), shadow: png('shadow', name, shot.shadow), side: png('side', name, shot.side) };
    const clean = png('tmp', name, shot.clean);
    const same = (await sharp(clean).raw().toBuffer()).equals(await sharp(files.gameplay).raw().toBuffer());
    fs.rmSync(clean);
    const meta = await sharp(files.gameplay).metadata();
    const { data, info } = await sharp(files.gameplay).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alphaAt = (x, y) => data[(y * info.width + x) * 4 + 3];
    const corners = [alphaAt(2, 2), alphaAt(info.width - 3, 2), alphaAt(2, info.height - 3), alphaAt(info.width - 3, info.height - 3)];
    let crop = null;
    if (shot.creature) {
      const cx = Math.round(shot.creature[0] * meta.width), cy = Math.round(shot.creature[1] * meta.height);
      const s = Math.round(meta.width * 0.09);
      crop = { left: Math.max(0, cx - s), top: Math.max(0, cy - s * 1.4 | 0), width: Math.min(meta.width - Math.max(0, cx - s), s * 2), height: Math.min(meta.height - Math.max(0, cy - (s * 1.4 | 0)), s * 2) };
    }
    result.hours[name] = {
      ...shot.report,
      files: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, rel(f)])),
      celestialMeshesInGameplay: shot.celestialInGameplay, starsVisible: shot.starsVisible,
      gameplayUnchangedAfterDebug: same, transparentCorners: corners,
      luma: await luma(files.gameplay), creatureLuma: crop ? await luma(files.gameplay, crop) : null, creatureCrop: crop,
    };
  }

  const at = (h) => result.hours[label(h)];
  const night = [0, 3, 21];
  check('Sun and moon stay exactly opposite (≤ 0.01°) at every captured hour', HOURS.every((h) => at(h).oppositionError <= 0.01), Object.fromEntries(HOURS.map((h) => [label(h), at(h).oppositionError])));
  check('Midnight: moon overhead (Y ≥ 0.99) and its light travels downward', at(0).moonDirection[1] >= 0.99 && at(0).activeSource === 'moon' && at(0).incomingDirection[1] <= -0.99, { moon: at(0).moonDirection, incoming: at(0).incomingDirection, el: at(0).moonElevation });
  check('Noon: sun overhead (Y ≥ 0.99) and its light travels downward', at(12).sunDirection[1] >= 0.99 && at(12).activeSource === 'sun' && at(12).incomingDirection[1] <= -0.99, { sun: at(12).sunDirection });
  check('Moon rises in the east at 21:00, peaks at 00:00, descends west at 03:00 (both azimuth and elevation change)', at(21).moonDirection[0] > 0 && at(3).moonDirection[0] < 0 && at(0).moonElevation > at(21).moonElevation && at(0).moonElevation > at(3).moonElevation && at(21).moonElevation > 30, Object.fromEntries(night.map((h) => [label(h), { az: at(h).moonAzimuth, el: at(h).moonElevation }])));
  // the atmosphere pass reports a direction only when it drew (it is skipped below its visibility floor)
  const worst = Math.max(...HOURS.flatMap((h) => [at(h).disagreement.light, at(h).disagreement.shadowCamera, at(h).scatteringDrawn ? at(h).disagreement.atmosphere ?? Infinity : 0]));
  check('Light, shadow camera and atmosphere follow the active body (≤ 0.5°) day and night', worst <= 0.5, Object.fromEntries(HOURS.map((h) => [label(h), { active: at(h).activeSource, ...at(h).disagreement }])));
  check('Shadows shorten as the moon climbs, like the sun', at(21).shadowLengthPerMetre > at(0).shadowLengthPerMetre && at(3).shadowLengthPerMetre > at(0).shadowLengthPerMetre && at(0).shadowLengthPerMetre < 0.1, Object.fromEntries(HOURS.map((h) => [label(h), at(h).shadowLengthPerMetre])));
  const yawErr = (h, dir) => { const want = Math.atan2(dir[0], dir[2]) * 180 / Math.PI; const d = ((at(h).studioYaw - want) % 360 + 540) % 360 - 180; return Math.abs(d); };
  check('Image-based reflections turn to the active body (water/gloss highlight side)', [0, 3, 21].every((h) => yawErr(h, at(h).moonDirection) < 1) && [9, 12, 15].every((h) => yawErr(h, at(h).sunDirection) < 1), Object.fromEntries(HOURS.map((h) => [label(h), at(h).studioYaw])));
  check('Night direct light is far below day (midnight ≤ 20 % of noon)', at(0).lightIntensity > 0 && at(0).lightIntensity / at(12).lightIntensity <= 0.2, { midnight: at(0).lightIntensity, noon: at(12).lightIntensity });
  check('Night shafts follow the moon, far softer than day (≤ 20 %), drawn above the visibility floor and aligned with the moon', night.every((h) => at(h).scatteringIntensity > 0 && at(h).scatteringIntensity <= 0.2 * at(9).scatteringIntensity && at(h).scatteringDrawn === at(h).scatteringIntensity >= result.environment.minStrength) && night.every((h) => at(h).scatteringDrawn) && [9, 12, 15].every((h) => at(h).scatteringDrawn), Object.fromEntries(HOURS.map((h) => [label(h), { strength: at(h).scatteringIntensity, drawn: at(h).scatteringDrawn }])));
  check('Night stays readable: the creature region keeps contrast', night.every((h) => at(h).creatureLuma && at(h).creatureLuma.std >= 8), Object.fromEntries(HOURS.map((h) => [label(h), { frame: at(h).luma, creature: at(h).creatureLuma }])));
  check('No celestial mesh, track or stars in gameplay; debug never alters the frame', HOURS.every((h) => at(h).celestialMeshesInGameplay.length === 0 && at(h).starsVisible === false && at(h).gameplayUnchangedAfterDebug), Object.fromEntries(HOURS.map((h) => [label(h), { meshes: at(h).celestialMeshesInGameplay, stars: at(h).starsVisible, same: at(h).gameplayUnchangedAfterDebug }])));
  check('Desktop transparency preserved day and night (corner alpha 0)', HOURS.every((h) => at(h).transparentCorners.every((a) => a === 0)), Object.fromEntries(HOURS.map((h) => [label(h), at(h).transparentCorners])));

  // Fine sweeps through sunset and sunrise: one frame every 2 minutes, the light hand-over and frame-to-frame change.
  for (const [name, from, to] of [['sunset', 17.5, 18.75], ['sunrise', 5.25, 6.5]]) {
    const frames = await page.evaluate(({ from, to }) => {
      const w = window.pb.world;
      const out = [];
      for (let h = from; h <= to + 1e-6; h += 1 / 30) {
        window.__qaPrepare(h);
        w.setAtmosphereDebug({ mode: 'final' });
        const image = w.capture();
        const r = w.solarDebugReport();
        out.push({ hour: h, image, active: r.activeSource, light: r.lightIntensity, color: r.lightColor, sunEl: r.elevation, moonEl: r.moonElevation, yaw: r.studioYaw, shadow: w.lights.sun.shadow.intensity });
      }
      return out;
    }, { from, to });
    const dir = path.join(output, 'sweep', name);
    fs.mkdirSync(dir, { recursive: true });
    const files = frames.map((f, i) => { const file = path.join(dir, String(i).padStart(2, '0') + '.png'); fs.writeFileSync(file, Buffer.from(f.image.split(',')[1], 'base64')); return file; });
    const deltas = [];
    for (let i = 1; i < files.length; i++) deltas.push(await delta(files[i - 1], files[i]));
    const sorted = [...deltas].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const handover = frames.findIndex((f, i) => i && f.active !== frames[i - 1].active && f.active !== 'none' && frames[i - 1].active !== 'none');
    const steps = frames.map((f, i) => ({ hour: +f.hour.toFixed(3), active: f.active, light: f.light, shadow: +f.shadow.toFixed(4), sunEl: f.sunEl, moonEl: f.moonEl, yaw: f.yaw, delta: i ? deltas[i - 1] : 0 }));
    const lightSteps = frames.slice(1).map((f, i) => Math.abs(f.light - frames[i].light));
    result.sweeps[name] = { median, max: Math.max(...deltas), maxAt: steps[deltas.indexOf(Math.max(...deltas)) + 1]?.hour, maxLightStep: +Math.max(...lightSteps).toFixed(4), steps };
    // keep a few frames as evidence, drop the rest
    const keep = new Set([0, Math.floor(files.length / 3), Math.floor(files.length / 2), Math.floor((2 * files.length) / 3), files.length - 1]);
    for (const [i, f] of files.entries()) if (!keep.has(i)) fs.rmSync(f);
    result.sweeps[name].kept = [...keep].map((i) => ({ hour: steps[i].hour, file: rel(files[i]) }));
    const ownersSwitch = steps.filter((s, i) => i && s.active !== steps[i - 1].active);
    // the hand-over itself: the light on both sides of the change of owner is near zero
    const at = steps.findIndex((s, i) => i && s.active !== steps[i - 1].active);
    const handoverLight = at > 0 ? [steps[at - 1].light, steps[at].light] : [];
    result.sweeps[name].handoverLight = handoverLight;
    check(`${name}: no abrupt change (max frame delta ≤ 3 × median + 1.5; light ≤ 0.02 either side of the hand-over)`, result.sweeps[name].max <= 3 * median + 1.5 && handoverLight.length === 2 && handoverLight.every((l) => l <= 0.02), { handoverLight, median, max: result.sweeps[name].max, maxAt: result.sweeps[name].maxAt, maxLightStep: result.sweeps[name].maxLightStep, switches: ownersSwitch.map((s) => [s.hour, s.active, s.light]), handoverIndex: handover });
  }

  // The previous system: an unrelated lunar orbit (latitude −25°, transit 0.9 h) at 0.43 in one fixed key colour, no
  // night shafts in Sakura, and the luminance-only night grade at 0.42. Replayed through the developer direction
  // override (it sets the sun; the moon is its opposite). Not replayable: the old image-based studio stayed on the
  // sun's side at night (it now turns to the moon), so the BEFORE frames keep the new studio yaw.
  const previous = await page.evaluate((hours) => {
    const w = window.pb.world;
    const env = w.content.environment;
    const saved = JSON.stringify({ grade: env.nightGrade, moon: env.solar.moon, rays: env.atmosphericSunlight.moonlight });
    Object.assign(env.nightGrade, { strength: 0.42, chroma: 0 });
    Object.assign(env.solar.moon, { intensity: 0.43, color: 'moon', horizonColor: 'moon' });
    env.atmosphericSunlight.moonlight = 0;
    const lat = -25 * Math.PI / 180;
    const out = {};
    for (const hour of hours) {
      const H = (hour - 0.9) * Math.PI * 2 / 24;
      const c = Math.cos(H);
      const moon = [-Math.sin(H), Math.cos(lat) * c, Math.sin(lat) * c];
      const n = Math.hypot(...moon);
      window.__qaPrepare(hour);
      w.setAtmosphereDebug({ mode: 'final', sunDirection: moon.map((x) => -x / n) });
      const before = w.capture();
      const r = w.solarDebugReport();
      out[hour] = { before, moonEl: r.moonElevation, moonAz: r.moonAzimuth, sunEl: r.elevation, opposition: r.oppositionError };
    }
    const restore = JSON.parse(saved);
    Object.assign(env.nightGrade, restore.grade);
    if (restore.grade.chroma === undefined) delete env.nightGrade.chroma;
    Object.assign(env.solar.moon, restore.moon);
    env.atmosphericSunlight.moonlight = restore.rays;
    w.setAtmosphereDebug({ mode: 'final' });
    return out;
  }, [21, 0, 3]);
  const pairs = [];
  result.previous = {};
  for (const [hour, shot] of Object.entries(previous)) {
    const name = label(+hour);
    result.previous[name] = { moonElevation: shot.moonEl, moonAzimuth: shot.moonAz, newMoonElevation: at(+hour).moonElevation, newMoonAzimuth: at(+hour).moonAzimuth };
    pairs.push({ file: png('previous', name, shot.before), caption: `${name} BEFORE (separate moon orbit) · moon el ${shot.moonEl.toFixed(0)}°` });
    pairs.push({ file: path.join(output, 'gameplay', name + '.png'), caption: `${name} AFTER (opposite the sun) · moon el ${at(+hour).moonElevation.toFixed(0)}°` });
  }
  await board(pairs, 2, path.join(output, 'before-after.jpg'));

  // Lanterns at twilight: the emissive panes against their surroundings as the light falls (same frozen state).
  const lanternShots = await page.evaluate(() => {
    const w = window.pb.world;
    const lantern = w.props.find((p) => p.group.userData.objectId === 'stone_lantern');
    if (!lantern) return null;
    const out = {};
    for (const hour of [12, 17.5, 18.5, 19.5, 21]) {
      window.__qaPrepare(hour);
      w.setAtmosphereDebug({ mode: 'final' });
      // project bounding-box corners (THREE is not exposed: reuse the camera's Vector3 class); the pane is the
      // emissive part (content material lantern_globe), the rest of the lantern and its ground are the surroundings
      const V = w.camera.position.constructor;
      const rect = (filter) => {
        const xs = [], ys = [];
        lantern.group.traverse((m) => {
          if (!m.isMesh || !m.visible || !filter(m)) return;
          m.geometry.computeBoundingBox();
          const b = m.geometry.boundingBox;
          for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
            const p = new V(x, y, z).applyMatrix4(m.matrixWorld).project(w.camera);
            xs.push((p.x + 1) / 2); ys.push((1 - p.y) / 2);
          }
        });
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      };
      lantern.group.updateMatrixWorld(true);
      const pane = rect((m) => (m.material.emissiveIntensity ?? 0) > 0);
      const whole = rect(() => true);
      out[hour] = { url: w.capture(), pane, whole, emissive: Math.max(...lantern.group.children.flatMap((c) => { const e = []; c.traverse((m) => m.isMesh && e.push(m.material.emissiveIntensity ?? 0)); return e; })) };
    }
    return out;
  });
  result.lanterns = {};
  if (lanternShots) {
    for (const [hour, shot] of Object.entries(lanternShots)) {
      const file = png('lantern', label(+hour), shot.url);
      const meta = await sharp(file).metadata();
      const px = ([x0, y0, x1, y1], grow = 0) => {
        const w0 = (x1 - x0) * meta.width, h0 = (y1 - y0) * meta.height;
        const left = Math.max(0, Math.round(x0 * meta.width - grow * w0)), top = Math.max(0, Math.round(y0 * meta.height - grow * h0));
        return { left, top, width: Math.max(2, Math.min(meta.width - left, Math.round(w0 * (1 + 2 * grow)))), height: Math.max(2, Math.min(meta.height - top, Math.round(h0 * (1 + 2 * grow)))) };
      };
      // shrink the pane box to its centre so the stone frame is not counted
      const [a, b, c, d] = shot.pane;
      const core = [a + (c - a) * 0.25, b + (d - b) * 0.25, c - (c - a) * 0.25, d - (d - b) * 0.25];
      const glow = (await luma(file, px(core))).mean;
      const around = (await luma(file, px(shot.whole, 0.6))).mean;
      result.lanterns[label(+hour)] = { emissiveIntensity: +shot.emissive.toFixed(3), pane: glow, surroundings: around, contrast: +(glow / Math.max(1, around)).toFixed(3), file: rel(file) };
    }
  }
  const ln = result.lanterns;
  // the shared nightEmissive ramp (1 − twilight) lifts the pane while the scene darkens: measured, the gain is modest
  check('Lanterns stand out more through twilight (emissive ramps up; pane ÷ surroundings higher at 18:30 and 19:30 than at 12:00 and 17:30)', !!lanternShots && ln['1930'].emissiveIntensity > 4 * ln['1200'].emissiveIntensity && Math.min(ln['1830'].contrast, ln['1930'].contrast) > Math.max(ln['1200'].contrast, ln['1730'].contrast), ln);

  // GPU cost of the one shared scattering pass, by day (sun) and by night (moon): final − off, same session.
  result.performance = await page.evaluate(async () => {
    const w = window.pb.world;
    const frames = (n) => new Promise((resolve) => {
      const dt = [], gpu = [];
      let last, start;
      const observe = (t) => {
        start ??= t;
        if (last !== undefined) { dt.push(t - last); if (w.stats.gpuMs > 0) gpu.push(w.stats.gpuMs); }
        last = t;
        if (dt.length < n) requestAnimationFrame(observe);
        else {
          const q = (a, p) => a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)] ?? null;
          resolve({ fps: +(n * 1000 / (t - start)).toFixed(2), gpuP50: q(gpu, 0.5), gpuP95: q(gpu, 0.95), calls: w.stats.calls, samples: gpu.length });
        }
      };
      requestAnimationFrame(observe);
    });
    const out = {};
    for (const quality of ['medium', 'high']) {
      window.pb.performance.update({ graphicsQuality: quality, adaptiveGraphics: false });
      for (const hour of [12, 0]) {
        window.__qaPrepare(hour);
        await frames(40);
        const runs = [];
        for (const mode of ['off', 'final', 'final', 'off']) {
          w.setAtmosphereDebug({ mode });
          await frames(20);
          runs.push({ mode, ...(await frames(60)) });
        }
        const p = (m) => runs.filter((r) => r.mode === m).map((r) => r.gpuP50);
        const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
        out[quality + '-' + String(hour).padStart(2, '0')] = { runs, scatteringMs: +(mean(p('final')) - mean(p('off'))).toFixed(3), active: w.solar.active };
      }
    }
    w.setAtmosphereDebug({ mode: 'final' });
    window.pb.performance.update({ graphicsQuality: 'high', adaptiveGraphics: false });
    return out;
  });
  const perf = result.performance;
  const extraCalls = (k) => perf[k].runs.find((r) => r.mode === 'final').calls - perf[k].runs.find((r) => r.mode === 'off').calls;
  check('Night uses the same single scattering pass as day (same extra draw calls within ±3 / 5 %; 60 fps kept)', ['medium', 'high'].every((q) => Math.abs(extraCalls(q + '-00') - extraCalls(q + '-12')) <= Math.max(3, 0.05 * extraCalls(q + '-12'))) && Object.values(perf).every((p) => p.runs.every((r) => r.fps >= 55)), Object.fromEntries(Object.entries(perf).map(([k, v]) => [k, { scatteringMs: v.scatteringMs, extraCalls: extraCalls(k), active: v.active, fps: v.runs.map((r) => r.fps) }])));

  // Two accelerated 24-hour recordings: gameplay camera and developer side view, the same 97 instants.
  for (const view of ['gameplay', 'side']) {
    const cycle = await page.evaluate(async (view) => {
      const w = window.pb.world;
      window.__qaPrepare(0);
      w.setAtmosphereDebug({ mode: 'final' });
      w.setSolarDebug(view === 'side' ? { sideView: true, marker: true } : null);
      const canvas = document.createElement('canvas');
      canvas.width = 640; canvas.height = 480;
      const ctx = canvas.getContext('2d');
      const frames = [];
      w.clock.mode = 'accelerated';
      w.clock.speed = w.clock.cycleMinutes * 60 / (96 / 30);
      try {
        for (let i = 0; i <= 96; i++) {
          w.clock.hour = (i - 1) / 4;
          w.clock.paused = false;
          w.update(1 / 30);
          w.clock.paused = true;
          w.render();
          ctx.fillStyle = '#5d6472';
          ctx.fillRect(0, 0, 640, 480);
          ctx.drawImage(w.canvas, 0, 0, 640, 480);
          ctx.fillStyle = 'rgba(20,22,28,0.74)';
          ctx.fillRect(0, 0, 640, 30);
          ctx.fillStyle = '#f3ead8';
          ctx.font = '15px Segoe UI, sans-serif';
          const r = w.solarDebugReport();
          const hh = Math.floor(w.solar.hour), mm = Math.round((w.solar.hour % 1) * 60);
          ctx.fillText(`${String(hh).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}  sun el ${r.elevation.toFixed(0)}°  moon el ${r.moonElevation.toFixed(0)}°  light: ${r.activeSource} ${r.lightIntensity.toFixed(2)}`, 10, 21);
          frames.push({ hour: w.solar.hour, sunEl: r.elevation, moonEl: r.moonElevation, active: r.activeSource, light: r.lightIntensity, image: canvas.toDataURL('image/png') });
        }
      } finally { w.clock.speed = 1; w.clock.paused = true; w.setSolarDebug(null); }
      return frames;
    }, view);
    const dir = path.join(output, 'cycle', view);
    fs.mkdirSync(dir, { recursive: true });
    const buffers = cycle.map((f) => Buffer.from(f.image.split(',')[1], 'base64'));
    for (const [i, buf] of buffers.entries()) if (i % 12 === 0) fs.writeFileSync(path.join(dir, String(i / 4).padStart(2, '0') + 'h.png'), buf);
    await sharp(buffers, { join: { animated: true } }).webp({ delay: 90, loop: 0, quality: 78 }).toFile(path.join(output, `celestial-cycle-${view}.webp`));
    if (view === 'side') result.cycle = cycle.map((f) => ({ hour: +f.hour.toFixed(3), sunEl: +f.sunEl.toFixed(2), moonEl: +f.moonEl.toFixed(2), active: f.active, light: f.light }));
  }
  const up = (key) => result.cycle.filter((s) => s[key] > 0);
  const peak = (key) => up(key).reduce((a, b) => (b[key] > a[key] ? b : a));
  const sunPeak = peak('sunEl'), moonPeak = peak('moonEl');
  check('Accelerated 24 h: the sun peaks above 80° near noon, the moon above 80° near midnight, never both up', sunPeak.sunEl > 80 && Math.abs(sunPeak.hour - 12) < 0.3 && moonPeak.moonEl > 80 && (moonPeak.hour < 0.3 || moonPeak.hour > 23.7) && result.cycle.every((s) => !(s.sunEl > 0.01 && s.moonEl > 0.01)), { sunPeak, moonPeak });

  await board(HOURS.map((h) => ({ file: path.join(output, 'gameplay', label(h) + '.png'), caption: `${label(h)} gameplay · ${at(h).activeSource} ${at(h).activeSource === 'moon' ? at(h).moonElevation.toFixed(0) : at(h).elevation.toFixed(0)}°` })), 4, path.join(output, 'gameplay-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'side', label(h) + '.png'), caption: `${label(h)} side (S→N) · sun ${at(h).elevation.toFixed(0)}° moon ${at(h).moonElevation.toFixed(0)}°` })), 4, path.join(output, 'side-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'rays', label(h) + '.png'), caption: `${label(h)} scattering only · ${at(h).scatteringIntensity.toFixed(3)}` })), 4, path.join(output, 'rays-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'shadow', label(h) + '.png'), caption: `${label(h)} shadow on ground · ${Number.isFinite(at(h).shadowLengthPerMetre) ? at(h).shadowLengthPerMetre.toFixed(2) + ' m/m' : 'none'}` })), 4, path.join(output, 'shadow-board.jpg'));
  const sweepBoard = [];
  for (const name of ['sunset', 'sunrise']) for (const k of result.sweeps[name].kept) sweepBoard.push({ file: path.resolve(k.file), caption: `${name} ${label(k.hour)}` });
  await board(sweepBoard, 5, path.join(output, 'transition-board.jpg'), 384);
} finally {
  await application?.close();
  application = null;
}

// Forgotten Hollow carries an explicit moonlight scattering profile (0.4) and an indigo moon: its night shafts sit
// above the visibility floor, so the pass draws by moonlight. Same orbit, same light, same pass.
const hollowProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-celestial-qa-'));
try {
  const save = newSave(Date.now());
  save.onboarding = 'done';
  fs.writeFileSync(path.join(hollowProfile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(hollowProfile, 'settings.json'), JSON.stringify({ windowPreset: 'max', performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 } }));
  if (process.platform === 'win32' && noSandbox) execFileSync('icacls', [hollowProfile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
  application = await _electron.launch({ args: ['.', ...(noSandbox ? ['--no-sandbox'] : []), '--scene=forgotten-hollow'], cwd: process.cwd(), env: { ...process.env, PB_USER_DATA: hollowProfile }, timeout: 60_000 });
  const page = await application.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[hollow] ' + m.text()); });
  page.on('pageerror', (e) => errors.push('[hollow] ' + e.message));
  await page.waitForFunction(() => window.pb?.world?.setSolarDebug, null, { timeout: 45_000 });
  await page.waitForTimeout(2100);
  const shots = await page.evaluate(() => {
    const w = window.pb.world;
    w.applyGraphicsBudget(w.content.desktop.graphics.presets.high, 'high');
    const out = {};
    for (const hour of [21, 0, 3]) {
      w.clock.paused = true; w.ambient.group.visible = false; w.setWeatherPreview('clear'); w.weather.rain = 0; w.weather.snow = 0;
      w.setBackdrop('transparent'); w.clock.hour = hour; w.time = 12; w.applyLighting();
      w.setAtmosphereDebug({ mode: 'off' });
      const off = w.capture();
      w.setAtmosphereDebug({ mode: 'final' });
      const final = w.capture();
      const report = w.solarDebugReport();
      w.setAtmosphereDebug({ mode: 'rays' });
      const rays = w.capture();
      w.setAtmosphereDebug({ mode: 'final' });
      out[hour] = { off, final, rays, report };
    }
    return { scene: w.content.scene.meta.id, shots: out };
  });
  result.hollow = { scene: shots.scene, hours: {} };
  const tiles = [];
  for (const [hour, shot] of Object.entries(shots.shots)) {
    const name = label(+hour);
    const files = { off: png('hollow', name + '-off', shot.off), final: png('hollow', name, shot.final), rays: png('hollow', name + '-rays', shot.rays) };
    result.hollow.hours[name] = { activeSource: shot.report.activeSource, moonElevation: shot.report.moonElevation, strength: shot.report.scatteringIntensity, drawn: shot.report.scatteringDrawn, disagreement: shot.report.disagreement, lift: +((await luma(files.final)).mean - (await luma(files.off)).mean).toFixed(3), files: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, rel(f)])) };
    tiles.push({ file: files.off, caption: `Hollow ${name} shafts off` }, { file: files.final, caption: `Hollow ${name} moon shafts · ${shot.report.scatteringIntensity.toFixed(3)}` }, { file: files.rays, caption: `Hollow ${name} scattering only` });
  }
  await board(tiles, 3, path.join(output, 'hollow-moon-shafts.jpg'), 400);
  const hh = result.hollow.hours;
  check('Forgotten Hollow: moon shafts draw by moonlight, aligned with the moon (≤ 0.5°)', Object.values(hh).every((x) => x.activeSource === 'moon' && x.drawn && x.disagreement.atmosphere !== null && x.disagreement.atmosphere <= 0.5), hh);
} finally {
  await application?.close();
  application = null;
  if (path.basename(hollowProfile).startsWith('pb-celestial-qa-')) fs.rmSync(hollowProfile, { recursive: true, force: true });
  result.errors = errors;
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  await application?.close();
  if (path.basename(profile).startsWith('pb-celestial-qa-')) fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(path.join(output, 'tmp'), { recursive: true, force: true });
}
check('Renderer reports no errors (both scenes)', errors.length === 0, errors);
fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
const failed = result.checks.filter((c) => !c.pass);
console.log(failed.length ? `${failed.length} check(s) failed` : 'all checks passed');
process.exitCode = failed.length ? 1 : 0;
