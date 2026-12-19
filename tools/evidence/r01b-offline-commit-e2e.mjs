import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r01-transactions');
const stage = path.join(os.tmpdir(), `pb-offline-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const report = { at: new Date().toISOString(), runtime: 'Electron 45.7.0 dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const anHourAgo = now - 3600_000; const primary = path.join(profile, 'save.json');
const save = newSave(anHourAgo); save.points = 100; save.lifetime = 100; save.onboarding = 'done'; save.lastSeen = anHourAgo;
const variant = Object.keys(c.creature.variants)[0];
save.creatures = [{ id: 'curlet-1', species: c.creature.species, variant, rarity: 'common', name: 'Sprig', spawnTile: c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '', isNew: false, active: true, skinId: null }];
fs.writeFileSync(primary, JSON.stringify(save, null, 2));
let app = null, page = null;
try {
  app = await _electron.launch({ args: ['.', '--no-sandbox'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(1300);
  const disk = JSON.parse(fs.readFileSync(primary, 'utf8'));
  const live = await page.evaluate(() => { const v = window.pb.world.player.view(); const t = document.querySelector('#pb-ui .pb-toast'); return { points: v.points, rate: v.ratePerMinute, offline: v.offline, toast: t?.textContent ?? '', toastShown: t?.classList.contains('show') ?? false }; });
  report.disk = { version: disk.version, points: disk.points, lastSeen: disk.lastSeen, receipts: disk.transactions.receipts.length }; report.live = live; report.elapsedMs = Date.now() - now;
  check('offline grant is durably written to the primary save within the launch window (before the 20 s periodic autosave)', disk.version === 4 && disk.points > 100 && disk.lastSeen >= now && report.elapsedMs < 15000, report.disk);
  check('offline watermark advances to now and receipt ledger stays valid/empty', disk.lastSeen >= now && disk.transactions.nextSeq === 0 && disk.transactions.receipts.length === 0, disk.transactions);
  check('renderer shows the same credited balance and a non-duplicated offline report', live.points === disk.points && live.offline && live.offline.points > 0 && live.toast.includes('Welcome back') && live.toastShown, live);
  const shotPath = path.join(OUT, 'visual', '04-offline-grant-durably-committed.png'); await page.screenshot({ path: shotPath }); report.shots.push(path.relative(ROOT, shotPath));
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(500); try { await app.close(); } catch {} } }
fs.writeFileSync(path.join(OUT, 'offline-credit-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); process.exit(report.passed ? 0 : 1);
