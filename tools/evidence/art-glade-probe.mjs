/** Art & Feeling First: light-contribution probe. Renders one fixed hour with each light term switched off and saves the frames. */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
const ROOT = process.cwd(); const hour = Number(process.argv[2] ?? 17.6);
const OUT = path.join(ROOT, 'reports', 'tmp', 'art-probe'); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-artp-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const s = newSave(Date.now()); s.onboarding = 'done'; fs.writeFileSync(path.join(stage, 'save.json'), JSON.stringify(s));
fs.writeFileSync(path.join(stage, 'settings.json'), JSON.stringify({ windowPreset: 'standard', performance: { graphicsQuality: 'high', adaptiveGraphics: false } }));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: stage }, timeout: 90000 });
const page = await app.firstWindow(); await page.waitForFunction(() => !!window.pb?.world, null, { timeout: 90000 }); await page.waitForTimeout(3000);
const variants = { base: {}, noSun: { sunIntensity: 0 }, noEnv: { envIntensity: 0 }, noHemi: { hemiIntensity: 0 }, noShadow: { shadowIntensity: 0 } };
const info = await page.evaluate(() => { const w = window.pb.world; return { shadows: w.renderer.shadowMap.enabled, castSun: w.lights?.sun?.castShadow, mapSize: w.lights?.sun?.shadow?.mapSize?.x, studio: w.content.environment.studio.enabled, tone: w.renderer.toneMapping }; });
console.log(JSON.stringify(info));
for (const [name, patch] of Object.entries(variants)) {
  await page.evaluate(({ h, patch }) => { const w = window.pb.world; w.clock.paused = true; w.clock.hour = h; const keys = w.content.scene.atmosphere.light.timeKeys; w.__orig ??= JSON.parse(JSON.stringify(keys)); keys.forEach((k, i) => Object.assign(k, w.__orig[i], patch)); }, { h: hour, patch });
  await page.waitForTimeout(900); await page.screenshot({ path: path.join(OUT, `${name}.png`) });
}
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await new Promise((r) => setTimeout(r, 700)); try { await app.close(); } catch {}
