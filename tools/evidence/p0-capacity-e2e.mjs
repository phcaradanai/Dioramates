/**
 * P0 2026-12-18 — creature capacity regression, real Electron (dev runtime on built dist/, isolated Low-integrity profiles).
 * Approved E01/E04: active capacity = min(purchased, floor(placed tiles / 9) × 3).
 *  A. Shipping runtime, legacy tier-3 save (purchased 12) with 7 awake on one 9-tile habitat → 3 awake, 4 resting, nobody
 *     removed, a byte-identical pre-repair backup, 3 creatures in the world, UI "Creatures: 3/3" + the expand message,
 *     repeated wake attempts refused; relaunch repairs nothing and makes no second backup.
 *  B. Trial runtime (--trial=gacha), 5 awake + 9 owned-but-unplaced tiles, starter spot 1 → 1 awake, unplaced tiles add nothing.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'p0-capacity'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-p0cap-stage-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { kind: 'p0-capacity-e2e', at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox (Low-integrity stage), isolated profiles', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} :: ${JSON.stringify(detail).slice(0, 300)}`); };
const c = loadContent(); const now = Date.now();
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
function fixture(dir, { tier = 0, awake = 4, tiles = 0, slots } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const s = newSave(now); s.points = 20000; s.lifetime = 20000; s.lastSeen = now; s.onboarding = 'done'; s.collection.tier = tier;
  if (slots !== undefined) s.collection.slots = slots;
  s.creatures = Array.from({ length: awake }, (_, i) => ({ id: `fixture-${i}`, species: 'curlet', variant: 'CUR-001', rarity: 'common', name: `Critter ${i + 1}`, spawnTile, isNew: false, active: true, skinId: null }));
  const unlock = c.economy.tileUnlocks[0];
  for (let i = 0; i < tiles; i++) s.collection.tiles.push({ id: `owned-${i}`, defId: `shop:${unlock.id}`, type: unlock.type, rarity: 'common', starter: false, placed: null });
  const raw = JSON.stringify(s, null, 2);
  fs.writeFileSync(path.join(dir, 'save.json'), raw);
  return Buffer.from(raw);
}
let app = null, page = null;
async function launch(profile, args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(900); try { await app.close(); } catch {} app = null; } }
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f).split(path.sep).join('/')); };
const state = () => page.evaluate(() => { const w = window.pb.world; const v = w.player.view(); return { capacity: v.capacity, roster: v.creatures.length, awake: v.creatures.filter((x) => x.active).length, earning: v.creatures.filter((x) => x.earning).length, worldAgents: w.agents.length, placed: v.placedTiles.length, progression: v.progression ? { slotsOwned: v.progression.slotsOwned, slotsUsable: v.progression.slotsUsable, placed: v.progression.placed, overCapacity: v.progression.overCapacity } : null }; });
const backups = (dir) => fs.readdirSync(dir).filter((n) => /^save\.pre-capacity-repair-\d+(-\d+)?\.json$/.test(n));
const readSave = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8'));
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(500); if (!(await sheetShown())) { await btn.click(); await sleep(500); } };
try {
  // ── A. shipping runtime, legacy tier 3 (purchased 12), 7 awake on 9 tiles
  const profA = path.join(stage, 'a'); const originalA = fixture(profA, { tier: 3, awake: 7 });
  await launch(profA, []);
  const a0 = await state(); report.shippingBoot = a0;
  check('A1 shipping: 7 awake on one 9-tile habitat with purchased 12 → capacity 3 (min rule), limited by habitat', a0.capacity.creatures === 3 && a0.capacity.habitat === 3 && a0.capacity.purchased === 12 && a0.capacity.limitedBy === 'habitat' && a0.placed === 9, a0.capacity);
  check('A2 overflow rests, nobody removed: roster 7, awake 3, earning 3, world spawns 3', a0.roster === 7 && a0.awake === 3 && a0.earning === 3 && a0.worldAgents === 3, a0);
  const diskA = readSave(profA); const bk = backups(profA); report.backupsA = bk;
  check('A3 repaired save persisted: 3 awake on disk, 7 creatures kept, dew kept', diskA.creatures.length === 7 && diskA.creatures.filter((x) => x.active !== false).length === 3 && diskA.points >= 20000, { awakeOnDisk: diskA.creatures.filter((x) => x.active !== false).length, points: Math.floor(diskA.points) });
  check('A4 a byte-identical pre-repair backup was kept before the repaired save was written', bk.length === 1 && fs.readFileSync(path.join(profA, bk[0])).equals(originalA), { backups: bk });
  const toggles = await page.evaluate(() => { const p = window.pb.world.player; const resting = p.view().creatures.filter((x) => !x.active).map((x) => x.id); const out = []; for (let i = 0; i < 6; i++) out.push(p.setActive(resting[i % resting.length], true)); return { out, awake: p.view().creatures.filter((x) => x.active).length }; });
  check('A5 repeated wake attempts are refused (full) and change nothing', toggles.awake === 3 && toggles.out.every((r) => !r.ok && r.reason === 'full'), toggles);
  await openDock('Collection'); await sleep(400);
  const ui = await page.evaluate(() => ({ title: document.querySelector('#pb-ui .pb-sheet h3, #pb-ui .pb-sheet .pb-sheet-title')?.textContent ?? '', text: document.querySelector('#pb-ui .pb-sheet')?.innerText ?? '' }));
  check('A6 Collection shows "Creatures: 3/3" and "Expand your world to 18 tiles to welcome more creatures."', /Creatures: 3\/3/.test(ui.text) && /Expand your world to 18 tiles to welcome more creatures\./.test(ui.text), { title: ui.title, excerpt: (ui.text.match(/Creatures:[^\n]*/g) || []).slice(0, 3) });
  await shot('a-shipping-collection-3of3.png');
  await page.keyboard.press('Escape'); await sleep(300);
  await quit();
  const savedA = fs.readFileSync(path.join(profA, 'save.json'));
  await launch(profA, []);
  const a1 = await state();
  check('A7 relaunch is idempotent: same 3 awake, no second backup', a1.awake === 3 && a1.roster === 7 && a1.worldAgents === 3 && backups(profA).length === 1, { awake: a1.awake, backups: backups(profA).length, savedBytes: savedA.length });
  await quit();

  // ── B. trial runtime, starter spot 1, 5 awake + 9 owned-but-unplaced tiles
  const profB = path.join(stage, 'b'); fixture(profB, { awake: 5, tiles: 9 });
  await launch(profB, ['--trial=gacha']);
  const b0 = await state(); report.trialBoot = b0;
  check('B1 trial: starter spot 1 → 1 awake, 4 resting, roster 5, world spawns 1', b0.capacity.creatures === 1 && b0.awake === 1 && b0.roster === 5 && b0.worldAgents === 1 && b0.progression?.slotsOwned === 1, b0);
  check('B2 owned but unplaced tiles add no capacity (9 placed of 18 owned → habitat 3)', b0.placed === 9 && b0.capacity.habitat === 3 && b0.progression?.placed === 9, { placed: b0.placed, habitat: b0.capacity.habitat });
  check('B3 trial repair kept a pre-repair backup', backups(profB).length === 1, backups(profB));
  await shot('b-trial-after-repair.png');
  await quit();

  check('no renderer console/page errors', report.logs.length === 0, report.logs.slice(0, 3));
} catch (err) { report.error = String(err && err.stack ? err.stack : err).slice(0, 1600); }
finally { if (app) await quit(); try { fs.rmSync(stage, { recursive: true, force: true }); } catch {} }
report.passed = !report.error && report.checks.length > 0 && report.checks.every((x) => x.ok);
let serialized = JSON.stringify(report, null, 2);
for (const [needle, token] of [[ROOT, '%REPO%'], [os.tmpdir(), '%TEMP%'], [os.userInfo().username, '%USER%']].filter(([a]) => a && a.length > 2).sort((a, b) => b[0].length - a[0].length)) serialized = serialized.split(JSON.stringify(needle).slice(1, -1)).join(token).split(needle).join(token);
fs.writeFileSync(path.join(OUT, 'evidence.json'), serialized);
console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, failed: report.checks.filter((x) => !x.ok).map((x) => x.name), error: report.error || null }));
process.exit(report.passed ? 0 : 1);
