/** Continuation 18: packaged unpacked exe with --trial=gacha on an isolated empty profile — trial systems, blueprints, retired legacy shop and Companion API present; no console errors. */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'release'); fs.mkdirSync(OUT, { recursive: true });
const exe = fs.readdirSync(path.join(ROOT, 'release', 'win-unpacked')).filter((f) => f.endsWith('.exe') && !/unins|elevate/i.test(f)).map((f) => path.join(ROOT, 'release', 'win-unpacked', f))[0];
const stage = path.join(os.tmpdir(), `pb-pkg-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const logs = []; const r = { exe: path.basename(exe), checks: [] };
const app = await _electron.launch({ executablePath: exe, args: ['--no-sandbox', '--trial=gacha'], env: { ...process.env, PB_USER_DATA: profile }, timeout: 120000 });
const page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => logs.push(String(e).slice(0, 300)));
await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 120000 }); await new Promise((x) => setTimeout(x, 3000));
const s = await page.evaluate(() => { const p = window.pb.world.player; const v = p.view(); return { wishes: !!p.gacha, progression: !!v.progression, journal: !!v.journal, blueprints: v.journal?.blueprints?.length ?? 0, retired: v.shop.filter((x) => /^(egg|color|capsule):/.test(x.key)).length, companion: typeof p.setSetting === 'function', visits: p.startGardenEvent('dew_shower'), tickets: v.gacha?.machines[0]?.tickets, tri: window.pb.world.renderer.info.render.triangles }; });
r.state = s; r.checks.push(['packaged exe starts with all trial systems', s.wishes && s.progression && s.journal && s.blueprints === 2 && s.retired === 0 && s.companion && s.visits === true && s.tickets === 1]);
await page.screenshot({ path: path.join(OUT, 'continuation18-packaged-trial.png') });
r.consoleErrors = logs; r.passed = r.checks.every((c) => c[1]) && logs.length === 0;
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await new Promise((x) => setTimeout(x, 800)); try { await app.close(); } catch {}
fs.writeFileSync(path.join(OUT, 'continuation18-packaged-trial.json'), JSON.stringify(r, null, 2)); console.log(JSON.stringify(r)); process.exit(r.passed ? 0 : 1);
