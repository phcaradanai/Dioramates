// Same-session GPU A/B of the scattering pass: this build vs an older dist (argv[2] = a built worktree, argv[3] = output JSON). Sakura, Max window, isolated profiles, ABBA off/final per tier and hour. Requires --no-sandbox staging (ADR 0050).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import { newSave } from '../../src/core/economy.ts';
const builds = { current: process.cwd(), previous: process.argv[2] };
const out = {};
async function run(name) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-celestial-qa-'));
  const save = newSave(Date.now()); save.onboarding = 'done';
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ windowPreset: 'max', performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 } }));
  execFileSync('icacls', [profile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
  const app = await _electron.launch({ executablePath: path.join(process.cwd(), 'node_modules/electron/dist/electron.exe'), args: ['.', '--no-sandbox', '--scene=sakura-retreat'], cwd: builds[name], env: { ...process.env, PB_USER_DATA: profile }, timeout: 60000 });
  try {
    const page = await app.firstWindow();
    await page.waitForFunction(() => window.pb?.world?.setAtmosphereDebug, null, { timeout: 45000 });
    await page.waitForTimeout(2500);
    return await page.evaluate(async () => {
      const w = window.pb.world;
      const frames = (n) => new Promise((resolve) => { const gpu = []; let k = 0; const f = () => { if (w.stats.gpuMs > 0) gpu.push(w.stats.gpuMs); if (++k < n) requestAnimationFrame(f); else { gpu.sort((a, b) => a - b); resolve(gpu[Math.floor(gpu.length / 2)]); } }; requestAnimationFrame(f); });
      const res = { canvas: [w.canvas.width, w.canvas.height] };
      for (const q of ['medium', 'high']) {
        window.pb.performance.update({ graphicsQuality: q, adaptiveGraphics: false });
        for (const hour of [12, 17.6, 0]) {
          w.clock.paused = true; w.ambient.group.visible = false; w.setWeatherPreview('clear'); w.weather.rain = 0; w.weather.snow = 0; w.setBackdrop('transparent');
          w.clock.hour = hour; w.time = 12; w.applyLighting();
          await frames(40);
          const r = { off: [], final: [] };
          for (const mode of ['off', 'final', 'final', 'off', 'off', 'final']) { w.setAtmosphereDebug({ mode }); await frames(20); r[mode].push(await frames(60)); }
          const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
          res[q + '@' + hour] = { off: +m(r.off).toFixed(2), final: +m(r.final).toFixed(2), cost: +(m(r.final) - m(r.off)).toFixed(2) };
        }
      }
      return res;
    });
  } finally { await app.close(); fs.rmSync(profile, { recursive: true, force: true }); }
}
for (const name of ['current', 'previous', 'previous', 'current']) { const r = await run(name); (out[name] ??= []).push(r); console.log(name, JSON.stringify(r)); }
fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 2));
