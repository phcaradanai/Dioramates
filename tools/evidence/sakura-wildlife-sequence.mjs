/**
 * Sakura Retreat wildlife gameplay sequence (ADR 0085 validation). Launches the built desktop app in an isolated,
 * synthetic profile (onboarding done only to hide the first-run card), sets one hour, then records timed screenshots
 * of the real 460x430 window while the world clock keeps running. Each frame also records the wildlife probe
 * (positions/state of the dragonflies, frogs and bees) and the koi school probe so motion can be checked numerically.
 *
 * Usage: node tools/evidence/sakura-wildlife-sequence.mjs [--hour=13] [--frames=24] [--gap=500] [--out=reports/sakura-wildlife/sequence]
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
const FRAMES = Number(flag('frames', '24'));
const GAP = Number(flag('gap', '500'));
const OUT = path.resolve(ROOT, flag('out', 'reports/sakura-wildlife/sequence'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-sakura-seq-${Date.now()}`);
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

const frames = [];
for (let i = 0; i < FRAMES; i++) {
  await page.waitForTimeout(GAP);
  const name = `f${String(i).padStart(2, '0')}.png`;
  await page.screenshot({ path: path.join(OUT, name) });
  const probe = await page.evaluate(() => {
    const w = window.pb.world;
    const probeData = w.runtimeProbe();
    return {
      time: +w.time.toFixed(3),
      hour: +w.clock.hour.toFixed(3),
      wildlife: probeData.wildlife ?? null,
      fishActive: w.marine?.active ?? null,
    };
  });
  frames.push({ frame: name, ...probe });
}
fs.writeFileSync(path.join(OUT, 'frames.json'), JSON.stringify({ hour: HOUR, gapMs: GAP, frames }, null, 1));
console.log(`captured ${frames.length} frames into ${OUT}`);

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
