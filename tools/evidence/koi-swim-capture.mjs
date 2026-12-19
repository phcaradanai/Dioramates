/**
 * Koi swimming capture (ADR 0085). Launches the built desktop app in an isolated synthetic profile, holds the Sakura
 * Retreat clock at one hour, and records a timed run of real window screenshots at the normal 640x600 standard
 * window. Every frame stores its wall-clock time; the pond is cropped and upscaled into a close-up in the encoder.
 * Positions are recorded only to place the crop box; motion is measured from the pixels, not from simulation state.
 *
 * --close moves the World Camera to --closeX/--closeZ (default 2, 2.8: between the bridge pond and the koi pond) and
 * zooms in to --closeHeight metres, so the koi read larger. Usage:
 *   node tools/evidence/koi-swim-capture.mjs [--hour=13] [--seconds=40] [--close] [--out=reports/production/koi-swim]
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';

const ROOT = process.cwd();
const argv = process.argv.slice(2);
const flag = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const HOUR = Number(flag('hour', '13'));
const SECONDS = Number(flag('seconds', '40'));
const CLOSE = argv.includes('--close');
const OUT = path.resolve(ROOT, flag('out', 'reports/production/koi-swim'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-koi-swim-${Date.now()}`);
fs.mkdirSync(stage, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const save = newSave(Date.now());
save.onboarding = 'done';
fs.writeFileSync(path.join(stage, 'save.json'), JSON.stringify(save));
fs.writeFileSync(
  path.join(stage, 'settings.json'),
  JSON.stringify({ windowPreset: 'standard', scene: 'sakura-retreat', performance: { graphicsQuality: 'high', adaptiveGraphics: false } }),
);

const app = await _electron.launch({
  args: ['.', '--no-sandbox', '--scene=sakura-retreat', '--framing=diorama'],
  cwd: ROOT,
  env: { ...process.env, PB_USER_DATA: stage },
  timeout: 90000,
});
const page = await app.firstWindow();
await page.waitForFunction(() => !!window.pb?.world, null, { timeout: 90000 });
await page.waitForTimeout(2500);
await page.evaluate((h) => {
  const w = window.pb.world;
  w.clock.paused = true;
  w.clock.hour = h;
  document.querySelectorAll('#pb-ui .pb-toast').forEach((t) => t.classList.remove('show'));
}, HOUR);
if (CLOSE) {
  // Close-up on the pond itself: the World Camera's own target and zoom (pan and zoom are player controls).
  await page.evaluate(([h, tx, tz]) => {
    const w = window.pb.world;
    const wc = w.worldCamera;
    wc.setDesiredTarget(tx, tz);
    wc.zoomTo(h, true);
    wc.snap();
  }, [Number(flag('closeHeight', '2.6')), Number(flag('closeX', '2')), Number(flag('closeZ', '2.8'))]);
}
await page.waitForTimeout(800);

// Pond box on screen (for the close-up crop only): project every water rect's corners through the live camera.
const pondBox = await page.evaluate(() => {
  const w = window.pb.world;
  const cam = w.camera;
  const V = cam.position.constructor;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const water of w.waters) {
    const r = water.rect;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const v = new V(r.cx + dx * r.hx, r.y, r.cz + dz * r.hz).project(cam);
      const sx = (v.x + 1) / 2 * window.innerWidth;
      const sy = (1 - v.y) / 2 * window.innerHeight;
      x0 = Math.min(x0, sx); y0 = Math.min(y0, sy); x1 = Math.max(x1, sx); y1 = Math.max(y1, sy);
    }
  }
  return { x0, y0, x1, y1, width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio };
});

const frames = [];
const started = Date.now();
let index = 0;
while (Date.now() - started < SECONDS * 1000) {
  const name = `f${String(index).padStart(4, '0')}.png`;
  await page.screenshot({ path: path.join(OUT, 'frames', name) });
  const t = Date.now() - started;
  const sim = await page.evaluate(() => {
    const w = window.pb.world;
    // Screen position of each koi (diagnostic only: shows whether a koi is in the window and where it is).
    const cam = w.camera;
    const V = cam.position.constructor;
    const toScreen = (x, y, z) => {
      const v = new V(x, y, z).project(cam);
      return [+((v.x + 1) / 2 * window.innerWidth).toFixed(1), +((1 - v.y) / 2 * window.innerHeight).toFixed(1)];
    };
    return {
      time: +w.time.toFixed(3),
      koi: (w.marine?.koi ?? []).map((k) => ({ x: +k.x.toFixed(4), z: +k.z.toFixed(4), heading: +k.heading.toFixed(4), mode: k.mode, amp: +k.amp.toFixed(3), tailPhase: +k.tailPhase.toFixed(3), screen: toScreen(k.x, w.marine.koi.length ? 0 : 0, k.z) })),
    };
  });
  frames.push({ file: name, tMs: t, ...sim });
  index++;
}
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ hour: HOUR, seconds: SECONDS, pondBox, frames }, null, 1));
console.log(`captured ${frames.length} frames in ${((Date.now() - started) / 1000).toFixed(1)} s into ${OUT}`);

try {
  await app.evaluate(({ app: ea }) => ea.quit());
} catch {
  /* already closing */
}
await new Promise((r) => setTimeout(r, 700));
try {
  await app.close();
} catch {
  /* closed */
}
