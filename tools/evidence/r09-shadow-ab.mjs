/** A/B screenshots of the default forest habitat with and without the lighter shadow derivative (same camera, same hour, no creatures moving in the diff region). */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r09-perf'); fs.mkdirSync(OUT, { recursive: true });
const which = process.argv[2]; // 'after' | 'before'
const stage = path.join(os.tmpdir(), `pb-ab-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
import { newSave } from '../../src/core/economy.ts';
const sv = newSave(Date.now()); sv.onboarding = 'done'; sv.lastSeen = Date.now(); fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(sv));
const app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
const page = await app.firstWindow(); await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 });
await new Promise((r) => setTimeout(r, 2500));
await page.evaluate(() => { const w = window.pb.world; w.agents.forEach((a) => { a.brain.sleeping = true; }); w.clock.mode = 'fixed'; w.clock.fixedHour = 14; w.setWeatherPreview('clear'); });
await new Promise((r) => setTimeout(r, 4000));
const info = await page.evaluate(() => { const i = window.pb.world.renderer.info.render; return { calls: i.calls, triangles: i.triangles }; });
await page.screenshot({ path: path.join(OUT, `forest-${which}.png`) });
console.log(which, JSON.stringify(info));
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await new Promise((r) => setTimeout(r, 800)); try { await app.close(); } catch {}
