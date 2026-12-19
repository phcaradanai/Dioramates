/**
 * Native Electron verification of the three-dimensional solar arc (Sakura Retreat). Build first (`npm run build`),
 * then run from the repository root: `node tools/evidence/solar-elevation-e2e.mjs [--no-sandbox]`.
 *
 * For 07:30 … 16:30 it captures the normal gameplay camera (final and rays-only), a developer side view from the
 * south with the virtual sun marker and trajectory, and the live direction readback of every solar consumer. It also
 * records an accelerated full day from the side view as an animated WebP. Isolated temporary profile only.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { newSave } from '../../src/core/economy.ts';

const SCENE = 'sakura-retreat';
const HOURS = [7.5, 9, 10.5, 12, 13.5, 15, 16.5];
const output = path.resolve(process.env.PB_SOLAR_REPORT ?? 'reports/production/solar-elevation');
const noSandbox = process.argv.includes('--no-sandbox');
const result = { launcher: 'Native Electron development build on dist/', scene: SCENE, sandboxDisabledForQa: noSandbox, hours: {}, cycle: [], checks: [] };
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

async function board(files, columns, out, width = 480) {
  const tiles = await Promise.all(files.map(async ({ file, caption }) => {
    const img = await sharp(file).resize({ width }).flatten({ background: '#1c1f26' }).png().toBuffer();
    const { height } = await sharp(img).metadata();
    const text = Buffer.from(`<svg width="${width}" height="34"><rect width="100%" height="100%" fill="#1c1f26"/><text x="10" y="23" font-family="Segoe UI, sans-serif" font-size="18" fill="#f3ead8">${caption}</text></svg>`);
    return { img: await sharp({ create: { width, height: height + 34, channels: 3, background: '#1c1f26' } }).composite([{ input: text, top: 0, left: 0 }, { input: img, top: 34, left: 0 }]).png().toBuffer(), height: height + 34 };
  }));
  const rows = Math.ceil(tiles.length / columns);
  const h = Math.max(...tiles.map((t) => t.height));
  await sharp({ create: { width: width * columns, height: h * rows, channels: 3, background: '#1c1f26' } })
    .composite(tiles.map((t, i) => ({ input: t.img, left: (i % columns) * width, top: Math.floor(i / columns) * h })))
    .jpeg({ quality: 88 }).toFile(out);
  return out;
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-solar-qa-'));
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
    return { sceneId: w.content.scene.meta.id, adapter: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), canvas: [w.canvas.width, w.canvas.height], solar: w.content.environment.solar.artisticArc };
  });
  result.electron = await application.evaluate(() => process.versions.electron);
  assert.equal(result.environment.sceneId, SCENE);

  for (const hour of HOURS) {
    const shot = await page.evaluate((hour) => {
      const w = window.pb.world;
      w.clock.paused = true;
      w.ambient.group.visible = false;
      w.setWeatherPreview('clear');
      w.weather.rain = 0; w.weather.snow = 0;
      w.applyGraphicsBudget(w.content.desktop.graphics.presets.high, 'high');
      w.setBackdrop('sky');
      w.clock.hour = hour;
      w.time = 12;
      w.setSolarDebug(null);
      w.setAtmosphereDebug({ mode: 'final' });
      const gameplay = w.capture();
      w.setAtmosphereDebug({ mode: 'rays' });
      const rays = w.capture();
      w.setAtmosphereDebug({ mode: 'shadow' });
      const shadow = w.capture();
      w.setAtmosphereDebug({ mode: 'final' });
      const report = w.solarDebugReport(); // after a full final pass: the atmosphere matrix is the one it just sampled
      w.setSolarDebug({ sideView: true, marker: true });
      const side = w.capture();
      w.setSolarDebug({ sideView: false, marker: true });
      const marked = w.capture();
      w.setSolarDebug(null);
      const clean = w.capture();
      const markerInScene = w.scene.getObjectByName('solar-debug (developer only)') !== undefined;
      return { gameplay, rays, shadow, side, marked, clean, report, markerInScene };
    }, hour);
    const name = label(hour);
    const files = {
      gameplay: png('gameplay', name, shot.gameplay),
      rays: png('rays', name, shot.rays),
      shadow: png('shadow', name, shot.shadow),
      side: png('side', name, shot.side),
      marked: png('marker', name, shot.marked),
    };
    const clean = png('tmp', name, shot.clean);
    const same = (await sharp(clean).raw().toBuffer()).equals(await sharp(files.gameplay).raw().toBuffer());
    fs.rmSync(clean);
    result.hours[name] = { ...shot.report, files: Object.fromEntries(Object.entries(files).map(([k, f]) => [k, path.relative(process.cwd(), f).replaceAll('\\', '/')])), markerRemovedFromGameplay: !shot.markerInScene, gameplayUnchangedAfterDebug: same };
  }

  const r = result.hours;
  const at = (h) => r[label(h)];
  const reference = Object.fromEntries(result.environment.solar.reference.map(([h, e]) => [label(h), e]));
  const elevationError = HOURS.map((h) => Math.abs(at(h).elevation - reference[label(h)]));
  check('Rendered elevations follow the artistic profile (±1.5°)', elevationError.every((e) => e <= 1.5), Object.fromEntries(HOURS.map((h) => [label(h), { elevation: at(h).elevation, target: reference[label(h)] }])));
  check('Noon: sun direction Y ≥ 0.99 and incoming light travels downward', at(12).sunDirection[1] >= 0.99 && at(12).incomingDirection[1] <= -0.99, { sun: at(12).sunDirection, incoming: at(12).incomingDirection });
  check('Sun climbs then descends (not a horizontal orbit)', at(7.5).sunDirection[1] < at(9).sunDirection[1] && at(9).sunDirection[1] < at(10.5).sunDirection[1] && at(10.5).sunDirection[1] < at(12).sunDirection[1] && at(12).sunDirection[1] > at(13.5).sunDirection[1] && at(13.5).sunDirection[1] > at(15).sunDirection[1] && at(15).sunDirection[1] > at(16.5).sunDirection[1], HOURS.map((h) => at(h).sunDirection[1]));
  check('Shadows shorten toward noon', at(7.5).shadowLengthPerMetre > at(9).shadowLengthPerMetre && at(9).shadowLengthPerMetre > at(10.5).shadowLengthPerMetre && at(10.5).shadowLengthPerMetre > at(12).shadowLengthPerMetre && at(12).shadowLengthPerMetre < 0.1, HOURS.map((h) => at(h).shadowLengthPerMetre));
  const worst = Math.max(...HOURS.flatMap((h) => [at(h).disagreement.light, at(h).disagreement.shadowCamera, at(h).disagreement.atmosphere ?? Infinity]));
  check('Directional light, shadow camera and atmosphere shadow matrix agree within 0.5°', worst <= 0.5, Object.fromEntries(HOURS.map((h) => [label(h), at(h).disagreement])));
  const volume = at(12).volumes[0];
  check('Atmosphere volume extends above the canopy', !!volume && volume.max[1] >= 3.1, at(12).volumes);
  check('Debug marker is never left in the gameplay scene and does not change the gameplay frame', HOURS.every((h) => at(h).markerRemovedFromGameplay && at(h).gameplayUnchangedAfterDebug));

  // Before/after with the same build and assets. The previous system is replayed: its artistic orbit (latitude 31°,
  // noon 12.35 h, a 59° peak) through the developer direction override, its fixed-elevation IBL key
  // (studioKeyFollow 0) and its trunk-height volume (authored profile height, fades ≈ old 7–43 % / 63–100 %).
  const previous = await page.evaluate((hours) => {
    const w = window.pb.world;
    const env = w.content.environment;
    const saved = { follow: env.solar.studioKeyFollow, clear: env.atmosphericSunlight.canopyClearance, ground: env.atmosphericSunlight.groundFade, top: env.atmosphericSunlight.topFade };
    env.solar.studioKeyFollow = 0;
    Object.assign(env.atmosphericSunlight, { canopyClearance: -100, groundFade: 0.97, topFade: 0.83 });
    w.applyEnvironment();
    const lat = 31 * Math.PI / 180;
    const out = {};
    for (const hour of hours) {
      const H = (hour - 12.35) * Math.PI / 12;
      const v = [-Math.sin(H), Math.cos(lat) * Math.cos(H), Math.sin(lat) * Math.cos(H)];
      const n = Math.hypot(...v);
      w.clock.hour = hour;
      w.setAtmosphereDebug({ mode: 'final', sunDirection: v.map((x) => x / n) });
      const before = w.capture();
      const elevation = w.solar.elevation;
      w.setSolarDebug({ sideView: true, marker: true });
      const side = w.capture();
      w.setSolarDebug(null);
      out[hour] = { before, side, elevation, volumeTop: w.solarDebugReport().volumes[0]?.max[1] };
    }
    env.solar.studioKeyFollow = saved.follow;
    Object.assign(env.atmosphericSunlight, { canopyClearance: saved.clear, groundFade: saved.ground, topFade: saved.top });
    w.applyEnvironment();
    w.setAtmosphereDebug({ mode: 'final' });
    return out;
  }, [9, 12, 15]);
  const pairs = [];
  for (const [hour, shot] of Object.entries(previous)) {
    const name = label(+hour);
    pairs.push({ file: png('previous', name, shot.before), caption: `${name} BEFORE (previous orbit) · el ${shot.elevation.toFixed(1)}°` });
    pairs.push({ file: path.join(output, 'gameplay', name + '.png'), caption: `${name} AFTER (3D arc) · el ${at(+hour).elevation.toFixed(1)}°` });
    png('previous', name + '-side', shot.side);
    result.previous ??= {};
    result.previous[name] = { elevation: +shot.elevation.toFixed(2), volumeTop: shot.volumeTop };
  }
  await board(pairs, 2, path.join(output, 'before-after.jpg'));

  // Review aids, not changes: the unforced midday multiplier (middayStrength 1), the image-based key held at its
  // authored height (studioKeyFollow 0), the zenith crossing (shadow-map axes must not flip), and the default
  // Balanced preset's Medium tier (14 steps over the longer march).
  const extra = await page.evaluate(() => {
    const w = window.pb.world;
    const env = w.content.environment;
    const out = {};
    const shot = (name, hour, mode) => { w.clock.hour = hour; w.setAtmosphereDebug({ mode }); out[name] = w.capture(); };
    const midday = env.atmosphericSunlight.middayStrength;
    env.atmosphericSunlight.middayStrength = 1;
    shot('midday1-1030', 10.5, 'final'); shot('midday1-1200', 12, 'final'); shot('midday1-1200-rays', 12, 'rays');
    env.atmosphericSunlight.middayStrength = midday;
    const follow = env.solar.studioKeyFollow;
    env.solar.studioKeyFollow = 0;
    shot('keyfixed-1200', 12, 'final');
    env.solar.studioKeyFollow = follow;
    shot('keyfollow-1200', 12, 'final');
    const bake = w.envBakeMs;
    const ups = [];
    for (const hour of [11.9, 12, 12.1]) { shot('zenith-' + hour, hour, 'rays'); ups.push(w.lights.sun.shadow.camera.up.toArray()); }
    w.applyGraphicsBudget(w.content.desktop.graphics.presets.medium, 'medium');
    shot('medium-1200', 12, 'final'); shot('medium-1200-rays', 12, 'rays');
    shot('medium-1630', 16.5, 'final'); shot('medium-1630-rays', 16.5, 'rays');
    w.applyGraphicsBudget(w.content.desktop.graphics.presets.high, 'high');
    w.setAtmosphereDebug({ mode: 'final' });
    return { images: out, ups, bake };
  });
  for (const [name, url] of Object.entries(extra.images)) png('review', name, url);
  result.review = { shadowCameraUpAroundNoon: extra.ups, lastKeyBakeMs: +extra.bake.toFixed(2) };
  check('Shadow-map axes do not flip around noon', extra.ups.every((u) => u[1] === 1), extra.ups);
  await board([
    { file: path.join(output, 'review', 'keyfixed-1200.png'), caption: '12:00 IBL key at authored 38° (follow 0)' },
    { file: path.join(output, 'review', 'keyfollow-1200.png'), caption: '12:00 IBL key re-baked with the sun (follow 1)' },
    { file: path.join(output, 'gameplay', '1030.png'), caption: '10:30 middayStrength 0.36 (content)' },
    { file: path.join(output, 'review', 'midday1-1030.png'), caption: '10:30 middayStrength 1 (unforced, review only)' },
    { file: path.join(output, 'gameplay', '1200.png'), caption: '12:00 middayStrength 0.36 (content)' },
    { file: path.join(output, 'review', 'midday1-1200.png'), caption: '12:00 middayStrength 1 (unforced, review only)' },
    { file: path.join(output, 'review', 'medium-1200-rays.png'), caption: '12:00 Medium (Balanced) scattering only' },
    { file: path.join(output, 'review', 'medium-1630-rays.png'), caption: '16:30 Medium (Balanced) scattering only' },
  ], 2, path.join(output, 'review-board.jpg'));

  // Accelerated full day, side view: the sun climbs and descends rather than circling at one height.
  const cycle = await page.evaluate(async () => {
    const w = window.pb.world;
    w.setAtmosphereDebug({ mode: 'final' });
    w.setSolarDebug({ sideView: true, marker: true });
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 400;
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
        ctx.drawImage(w.canvas, 0, 0, 640, 400);
        ctx.fillStyle = 'rgba(20,22,28,0.72)';
        ctx.fillRect(0, 0, 640, 30);
        ctx.fillStyle = '#f3ead8';
        ctx.font = '16px Segoe UI, sans-serif';
        const r = w.solarDebugReport();
        ctx.fillText(`${w.solar.hour.toFixed(2)} h  az ${r.azimuth.toFixed(1)}°  el ${r.elevation.toFixed(1)}°  sun ${r.sunDirection.map((v) => v.toFixed(2)).join(', ')}`, 10, 21);
        frames.push({ hour: w.solar.hour, elevation: r.elevation, azimuth: r.azimuth, y: r.sunDirection[1], image: canvas.toDataURL('image/png') });
      }
    } finally { w.clock.speed = 1; w.clock.paused = true; w.setSolarDebug(null); }
    return frames;
  });
  const cycleDir = path.join(output, 'cycle');
  fs.mkdirSync(cycleDir, { recursive: true });
  const buffers = [];
  for (const [i, f] of cycle.entries()) {
    const buf = Buffer.from(f.image.split(',')[1], 'base64');
    buffers.push(buf);
    if (i % 4 === 0) fs.writeFileSync(path.join(cycleDir, String(i / 4).padStart(2, '0') + 'h.png'), buf);
    result.cycle.push({ hour: +f.hour.toFixed(3), elevation: +f.elevation.toFixed(2), azimuth: +f.azimuth.toFixed(2), y: +f.y.toFixed(4) });
  }
  await sharp(buffers, { join: { animated: true } }).webp({ delay: 90, loop: 0, quality: 80 }).toFile(path.join(output, 'solar-day-cycle.webp'));
  const day = result.cycle.filter((s) => s.elevation > 0);
  const peak = day.reduce((a, b) => (b.elevation > a.elevation ? b : a));
  check('Accelerated day: rises, peaks near noon above 80°, then sets', peak.elevation > 80 && Math.abs(peak.hour - 12) < 0.3 && day[0].elevation < 15 && day[day.length - 1].elevation < 15, { peak, first: day[0], last: day[day.length - 1] });

  await board(HOURS.map((h) => ({ file: path.join(output, 'gameplay', label(h) + '.png'), caption: `${label(h)} gameplay · el ${at(h).elevation.toFixed(1)}°` })), 4, path.join(output, 'gameplay-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'side', label(h) + '.png'), caption: `${label(h)} side view (south → north) · el ${at(h).elevation.toFixed(1)}°` })), 4, path.join(output, 'side-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'rays', label(h) + '.png'), caption: `${label(h)} scattering only · el ${at(h).elevation.toFixed(1)}°` })), 4, path.join(output, 'rays-board.jpg'));
  await board(HOURS.map((h) => ({ file: path.join(output, 'shadow', label(h) + '.png'), caption: `${label(h)} shadow map on ground · ${at(h).shadowLengthPerMetre.toFixed(2)} m/m` })), 4, path.join(output, 'shadow-board.jpg'));
  check('Renderer reports no errors', errors.length === 0, errors);
} finally {
  result.errors = errors;
  fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(result, null, 2));
  await application?.close();
  if (path.basename(profile).startsWith('pb-solar-qa-')) fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(path.join(output, 'tmp'), { recursive: true, force: true });
}
const failed = result.checks.filter((c) => !c.pass);
console.log(failed.length ? `${failed.length} check(s) failed` : 'all checks passed');
process.exitCode = failed.length ? 1 : 0;
