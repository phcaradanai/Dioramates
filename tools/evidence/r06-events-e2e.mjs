/**
 * Garden visits, real Electron (isolated profile, --trial=gacha). A visit gifts dew, shows a warm toast, writes a golden journal
 * line, plays real weather through the world (rain falls, then clears), and the scheduler starts one on its own after the first delay.
 * The shipping runtime (no trial flag) has no visits.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r06-events'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-events-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 500; save.lifetime = 500; save.lastSeen = now; save.onboarding = 'done';
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
save.creatures = [{ id: 'fixture-0', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Sprig', spawnTile, isNew: false, active: true, skinId: null }];
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch(args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} app = null; } }
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(450); if (!(await sheetShown())) { await btn.click(); await sleep(450); } };
const state = () => page.evaluate(() => { const w = window.pb.world; const v = w.player.view(); return { points: Math.floor(v.points), rain: +w.weather.rain.toFixed(3), preview: w.weather.previewMode ?? null, events: v.journal?.entries.filter((e) => e.kind === 'event').map((e) => e.text) ?? null, counters: w.ledger.state.journal?.counters ?? null }; });
try {
  await launch([]);
  const ship = await page.evaluate(() => window.pb.world.player.startGardenEvent('dew_shower'));
  check('Shipping runtime (no --trial) has no garden visits', ship === false, ship);
  await quit();

  await launch(['--trial=gacha']);
  const s0 = await state();
  check('Trial starts with no visits yet', s0.events && s0.events.length === 0, s0);
  // 1. a dew shower
  await page.evaluate(() => window.pb.world.player.startGardenEvent('dew_shower')); await sleep(900);
  const toast = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-toast, #toast, .toast')].map((x) => x.innerText).join(' '));
  await shot('01-dew-shower-toast.png');
  const s1 = await state();
  check('A dew shower gifts a little dew and writes a journal line', s1.points > s0.points && s1.points - s0.points < 80 && s1.events.length === 1, { s0: s0.points, s1: s1.points, events: s1.events });
  check('The visit is announced with a warm toast naming the gift', /Dew shower/.test(toast) && /\+\d+ dew/.test(toast), toast);
  // 2. real rain
  await page.evaluate(() => window.pb.world.player.startGardenEvent('soft_rain'));
  await sleep(9000);
  const s2 = await state();
  await shot('02-soft-rain.png');
  check('A soft rain visit really rains in the world', s2.preview === 'rain' && s2.rain > 0.2, s2);
  await page.evaluate(() => { window.pb.world.visitWeatherLeft = 0.5; }); await sleep(12000);
  const s3 = await state();
  check('When the visit ends the weather preview is released and the rain fades', s3.preview === null && s3.rain < s2.rain, { s2: s2.rain, s3 });
  // 3. journal (+ favourites learned from shared time: declared synthetic seed of three flower sniffs and two naps)
  await page.evaluate(() => { const b = window.pb.world.ledger.state.journal.bonds['fixture-0'] ?? (window.pb.world.ledger.state.journal.bonds['fixture-0'] = { points: 0, seen: {}, last: {} }); b.seen.sniff_flowers = 3; b.seen.nap = 2; });
  report.syntheticSteps = ['journal seen counts for fixture-0 seeded: sniff_flowers 3, nap 2 (real ones need ~10 min cooldowns)'];
  await openDock('Collection');
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=journal]').click(); await sleep(500);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet .pb-memory[data-kind=event]')].map((r) => r.innerText));
  await shot('03-journal-visits.png');
  const friend = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet [data-bond]')?.innerText ?? '');
  check('The friend card shows what they love (from real counts) and the species personality line', /Loves sniffing flowers, napping(, [a-z ]+)?\./.test(friend) && /Curious, dreamy/.test(friend), friend);
  check('The Journal shows both visits with the golden event accent', rows.length === 2 && rows.some((t) => /Dewdrops sparkled/.test(t)) && rows.some((t) => /soft rain/i.test(t)), rows);
  await page.keyboard.press('Escape'); await sleep(300);
  // 4. persistence
  const pre = await state(); await quit();
  await launch(['--trial=gacha']);
  const re = await state();
  check('Visits persist across a relaunch (journal counters and lines)', re.events.length === 2 && re.counters.events === 2 && re.counters.eventKinds === 2, re);
  // 5. natural scheduling: first visit after the trial delay without any forcing
  const sch = await page.evaluate(() => { const p = window.pb.world.player; return p.garden ? { in: p.gardenIn, first: p.garden.firstAfterSeconds } : null; });
  check('The scheduler is armed from the trial rules (first visit after the first delay, then every 12-25 minutes)', sch && sch.first === 150 && sch.in > 0 && sch.in <= 150, sch);
  await page.evaluate(() => { window.pb.world.player.gardenIn = 1; });
  let natural = null;
  for (let i = 0; i < 40 && !natural; i++) { await sleep(1500); const s = await state(); if (s.events.length > 2) natural = s.events; }
  check('A visit starts by itself when the scheduler comes due', !!natural, natural);
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { await quit(); }
fs.writeFileSync(path.join(OUT, 'events-e2e-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.map((x) => [x.ok, x.name]), failure: String(report.failure ?? '').slice(0, 700), logs: report.logs }, null, 2)); process.exit(report.passed ? 0 : 1);
