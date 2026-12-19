/** Art & Feeling First: a timed screenshot sequence at one fixed hour (cloud shadows, petals, wind, water in motion). */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
const ROOT = process.cwd(); const hour = Number(process.argv[2] ?? 13); const n = Number(process.argv[3] ?? 6); const gap = Number(process.argv[4] ?? 2000);
const OUT = path.join(ROOT, 'reports', 'tmp', 'art-seq'); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-arts-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const s = newSave(Date.now()); s.onboarding = 'done'; fs.writeFileSync(path.join(stage, 'save.json'), JSON.stringify(s));
fs.writeFileSync(path.join(stage, 'settings.json'), JSON.stringify({ windowPreset: 'standard', performance: { graphicsQuality: 'high', adaptiveGraphics: false } }));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: stage }, timeout: 90000 });
const page = await app.firstWindow(); await page.waitForFunction(() => !!window.pb?.world, null, { timeout: 90000 }); await page.waitForTimeout(2500);
await page.evaluate((h) => { const w = window.pb.world; w.clock.paused = true; w.clock.hour = h; document.querySelectorAll('#pb-ui .pb-toast').forEach((t) => t.classList.remove('show')); }, hour);
const stats = [];
for (let i = 0; i < n; i++) { await page.waitForTimeout(gap); await page.screenshot({ path: path.join(OUT, `s${String(i).padStart(2, '0')}.png`) }); stats.push(await page.evaluate(() => { const w = window.pb.world; return { clouds: w.uniforms.uClouds.value.map((c) => [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2), +c.w.toFixed(3)]), petals: w.leaves?.active ?? w.petals?.active ?? null }; })); }
console.log(JSON.stringify(stats.slice(0, 3)));
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await new Promise((r) => setTimeout(r, 700)); try { await app.close(); } catch {}
