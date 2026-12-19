/**
 * BL-0017 progression vertical slice, real Electron (isolated Low-integrity profile, --trial=gacha enables the plot/slot rules).
 * P0 2026-12-18 rule (approved E01/E04): awake capacity = min(purchased spots, floor(placed tiles / 9) × 3). Player journey:
 * an over-capacity save loads with the overflow resting (nobody removed), buy awake spots, wake friends, place the 18th tile
 * (every spot that reaches 18 is starred), watch the room grow, see tiles locked while lifting one would strand an awake friend,
 * relaunch, then a legacy tier-3 save migrates without losing owned value and the shipping runtime applies the same rule.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r06-progression'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-prog-stage-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now();
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
function fixture(dir, { tier = 0, awake = 4, tiles = 0 } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const s = newSave(now); s.points = 20000; s.lifetime = 20000; s.lastSeen = now; s.onboarding = 'done'; s.collection.tier = tier;
  s.creatures = Array.from({ length: awake }, (_, i) => ({ id: `fixture-${i}`, species: 'curlet', variant: 'CUR-001', rarity: 'common', name: `Critter ${i + 1}`, spawnTile, isNew: false, active: true, skinId: null }));
  const unlock = c.economy.tileUnlocks[0];
  for (let i = 0; i < tiles; i++) s.collection.tiles.push({ id: `owned-${i}`, defId: `shop:${unlock.id}`, type: unlock.type, rarity: 'common', starter: false, placed: null });
  fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(s, null, 2));
}
const profA = path.join(stage, 'a'); fixture(profA, { awake: 4, tiles: 9 });
const profB = path.join(stage, 'b'); fixture(profB, { tier: 3, awake: 8 });
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch(profile, args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} app = null; } }
const view = () => page.evaluate(() => { const v = window.pb.world.player.view(); return { points: Math.floor(v.points), progression: v.progression ?? null, capacity: v.capacity, shop: v.shop.map((s) => s.key), placed: v.placedTiles.length, awake: v.creatures.filter((x) => x.active).length, creatures: v.creatures.length, tier: undefined }; });
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(450); if (!(await sheetShown())) { await btn.click(); await sleep(450); } };
const closeSheet = async () => { await page.keyboard.press('Escape'); await sleep(250); };
const card = () => page.evaluate(() => { const k = document.querySelector('#pb-ui .pb-sheet .pb-plots'); return k ? { head: k.querySelector('.pb-plots-head')?.textContent, detail: k.querySelector('.pb-plots-detail')?.textContent, text: k.innerText, warn: k.dataset.warn === 'true', buy: k.querySelector('[data-action=buy-slot]')?.textContent, buyDisabled: k.querySelector('[data-action=buy-slot]')?.disabled } : null; });
try {
  // ── shipping runtime: legacy joint tiers, no progression
  await launch(profA, []);
  const ship = await view();
  check('Shipping runtime (no --trial) keeps legacy joint capacity: no progression model, tier-0 capacity, legacy capacity offer', ship.progression === null && ship.capacity.creatures === 3 && ship.capacity.tiles === 9 && ship.shop.includes('capacity:1') && !ship.shop.some((k) => k.startsWith('slot:')), ship);
  await quit();

  // ── trial: plots + awake spots
  await launch(profA, ['--trial=gacha']);
  const t0 = await view();
  const owned = await page.evaluate(() => window.pb.world.player.view().creatures.length);
  check('Trial: ONE starting awake spot (Game Bible) on one 9-tile habitat; the 4-critter fixture loads with 1 awake and 3 resting, nobody removed', t0.progression && t0.progression.plots === 1 && t0.progression.slotsOwned === 1 && t0.progression.slotsUsable === 1 && t0.progression.slotsFromPlots === 3 && t0.progression.awake === 1 && t0.progression.overCapacity === 0 && owned === 4, { p: t0.progression, owned });
  await openDock('Habitat');
  const c0 = await card();
  check('Habitat card shows "Creatures: 1/1" and points at buying an awake spot (purchased capacity is the limit)', c0 && !c0.warn && /^Creatures: 1\/1/.test(c0.head) && /Buy another awake spot in the Shop/.test(c0.detail), c0);
  await shot('01-habitat-plot-card-start.png');

  // buy an awake spot from the card
  const dew0 = (await view()).points;
  await page.locator('#pb-ui .pb-sheet [data-action=buy-slot]').click(); await sleep(500);
  const t1 = await view();
  check('Buying the second awake spot costs 60 dew and moves the schedule to the next price', t1.progression.slotsOwned === 2 && dew0 - t1.points >= 59 && dew0 - t1.points <= 70 && t1.progression.nextSlot?.cost === 90, { dewDelta: dew0 - t1.points, p: t1.progression });
  check('Buying a spot never wakes anyone on their own (awake stays 1)', t1.progression.awake === 1 && t1.progression.slotsUsable === 2, t1.progression);
  const bought = await page.evaluate(() => { const p = window.pb.world.player; return [3, 4, 5, 6].map((n) => p.buy('slot:' + n).ok); });
  check('Awake spots 3 to 6 are bought one at a time in order', bought.every(Boolean), bought);
  const c1 = await card();
  check('With 6 spots owned on 9 tiles, the card says "Expand your world to 18 tiles" (habitat is the limit)', c1 && /^Creatures: 1\/3/.test(c1.head) && /Expand your world to 18 tiles to welcome more creatures/.test(c1.detail), c1);
  const wake3 = await page.evaluate(() => { const p = window.pb.world.player; const ids = p.view().creatures.filter((x) => !x.active).map((x) => x.id); return { r: ids.map((id) => p.setActive(id, true)), awake: p.view().creatures.filter((x) => x.active).length }; });
  check('Waking all three resting friends: two fit (3/3), the third is refused as full', wake3.awake === 3 && wake3.r.filter((x) => x.ok).length === 2 && wake3.r.some((x) => !x.ok && x.reason === 'full'), wake3);
  await closeSheet();

  // build the second plot: 8 tiles by API, the 9th through the real UI (★ marks the finishing spot)
  const geo = await page.evaluate(() => { const v = window.pb.world.player.view(); return { maxCol: Math.max(...v.placedTiles.map((t) => t.col)), minRow: Math.min(...v.placedTiles.map((t) => t.row)), tiles: v.unplacedTiles.map((t) => t.id) }; });
  const want = []; for (let r = 0; r < 3; r++) for (let k = 1; k <= 3; k++) want.push([geo.maxCol + k, geo.minRow + r]);
  const placed = await page.evaluate(({ want, ids }) => { const p = window.pb.world.player; const out = []; for (let i = 0; i < 8; i++) { const cells = p.placementCells(ids[i]); const cell = cells.find((x) => want.some(([c, r]) => c === x.col && r === x.row && !out.some((o) => o.col === c && o.row === r))); if (!cell) { out.push({ fail: i }); break; } out.push({ col: cell.col, row: cell.row, ok: p.placeTile(ids[i], cell.col, cell.row).ok }); } return out; }, { want, ids: geo.tiles });
  check('Eight tiles of the second block placed (legal grid growth)', placed.length === 8 && placed.every((x) => x.ok), placed);
  await openDock('Habitat');
  const c2 = await card();
  check('Card shows partial plot progress "8 of 9"', c2 && /Next plot: 8 of 9 tiles/.test(c2.text), c2);
  await shot('02-habitat-next-plot-8-of-9.png');
  const lastId = geo.tiles[8];
  await page.locator(`#pb-ui .pb-sheet [data-owned-id="${lastId}"]`).scrollIntoViewIfNeeded().catch(() => {});
  // the owned tile list lives in a collapsed group: open every group
  await page.evaluate(() => document.querySelectorAll('#pb-ui .pb-sheet details.pb-fold').forEach((d) => { d.open = true; }));
  await sleep(250);
  await page.locator(`#pb-ui .pb-sheet [data-owned-id="${lastId}"] button`, { hasText: 'Place' }).first().click(); await sleep(450);
  const spots = await page.evaluate(() => [...document.querySelectorAll('#pb-ui button.pb-marker[data-cell]')].map((b) => [b.textContent.trim(), b.dataset.completesPlot === 'true']));
  check('Placing the 18th tile: every offered spot is starred (any of them reaches 18 placed tiles)', spots.length >= 1 && spots.every(([, s]) => s), spots);
  await shot('03-placement-star-spot.png');
  const slotsBefore = (await view()).progression.slotsUsable;
  // the far spot can sit outside the small desktop window: a player uses "List spots" — the same ★ is there
  await page.locator('#pb-ui .pb-hint button', { hasText: 'List spots' }).click(); await sleep(400);
  const listStar = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet button[data-cell]')].filter((b) => b.dataset.completesPlot === 'true').map((b) => (b.querySelector('.pb-ico-wrap') ? '★' : '') + b.textContent.trim())); // V02: the star is an illustrated icon, not a glyph
  check('"List spots" stars the same spots', listStar.length >= 1 && listStar.every((t) => /^★/.test(t)), listStar);
  await page.evaluate(() => { window.__ev = []; window.pb.world.player.on((e) => { if (e.type === 'journal' || e.type === 'plot-completed') window.__ev.push(e); }); });
  await page.locator('#pb-ui .pb-sheet button[data-completes-plot=true]').first().click();
  let toast = ''; for (let k = 0; k < 40 && !/settled in/.test(toast); k++) { await sleep(40); toast = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet')?.innerText ?? ''); }
  await sleep(300); const evs = await page.evaluate(() => window.__ev);
  // (toast text captured above, first frame after the click)
  const t2 = await view();
  check('Finishing the plot raises plots, unlocks an awake spot (4 owned now usable) and congratulates', t2.progression.plots === (t0.progression.plots + 1) && t2.progression.slotsUsable > slotsBefore && (/Plot complete/.test(toast) || /Milestone: /.test(toast)) && evs.some((e) => e.type === 'journal' && /The garden grows/.test(e.text)) && t2.progression.overCapacity === 0, { toast: toast.slice(0, 200), evs, p: t2.progression });
  await shot('04-plot-complete.png');
  const woke = await page.evaluate(() => { const p = window.pb.world.player; const rested = p.view().creatures.find((x) => !x.active); return rested ? { id: rested.id, r: p.setActive(rested.id, true), awake: p.view().creatures.filter((x) => x.active).length } : null; });
  check('The friend who rested wakes again now that 18 tiles give room (resting is reversible)', woke && woke.r.ok === true && woke.awake === 4, woke);

  // finished-plot tiles are locked while critters need them
  await openDock('Habitat');
  await page.evaluate(() => document.querySelectorAll('#pb-ui .pb-sheet details.pb-fold').forEach((d) => { d.open = true; }));
  await sleep(250);
  const lock = await page.evaluate(() => { const rows = [...document.querySelectorAll('#pb-ui .pb-sheet [data-tile-state=placed]')]; const locked = rows.filter((r) => [...r.querySelectorAll('button')].some((b) => b.textContent === 'Pick up' && b.disabled)); return { placed: rows.length, locked: locked.length, note: locked[0]?.querySelector('.pb-muted-note')?.textContent }; });
  check('With 4 awake on 18 tiles, lifting any tile (→17, room 3) would strand a friend: Pick up is disabled with a gentle reason', lock.locked >= 1 && /rest a critter first/.test(lock.note ?? ''), lock);
  await shot('05-locked-pickup.png');
  const rejected = await page.evaluate(() => { const p = window.pb.world.player; const v = p.view(); const id = v.progression.lockedTiles[0]; const before = v.placedTiles.length; const r = p.pickUpTile(id); return { r, placedBefore: before, placedAfter: p.view().placedTiles.length }; });
  check('Picking up a locked tile through the API is refused and removes nothing', rejected.r.ok === false && rejected.placedBefore === rejected.placedAfter, rejected);
  const preP = (await view()).progression; await closeSheet();

  // collection hint + persistence
  await openDock('Collection');
  const hint = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet .pb-muted-note')?.textContent ?? '');
  check('Collection shows the plain-language capacity note', hint.length > 10, hint);
  await shot('06-collection-note.png'); await closeSheet();
  await quit();
  await launch(profA, ['--trial=gacha']);
  const re = (await view()).progression;
  check('After closing and reopening: plots, purchased spots and awake critters persist', re.plots === preP.plots && re.slotsOwned === preP.slotsOwned && re.slotsUsable === preP.slotsUsable && re.awake === preP.awake, { before: preP, after: re });
  await quit();
  // the same save opened by the shipping runtime: nothing lost (tiles stay placed even above the legacy tile cap)
  await launch(profA, []);
  const ship2 = await view();
  const shipOwned = await page.evaluate(() => window.pb.world.player.view().creatures.length);
  check('The same save in the shipping runtime: every critter and placed tile is still there; the same min rule rests one (tier-0 purchase 3 < habitat 6)', shipOwned === 4 && ship2.awake === 3 && ship2.capacity.creatures === 3 && ship2.placed === re.placed && ship2.progression === null, { ship2, shipOwned });
  await quit();

  // ── legacy migration: tier-3 save (12 awake capacity) with 8 awake critters
  await launch(profB, ['--trial=gacha']);
  const m = await view();
  const mOwned = await page.evaluate(() => window.pb.world.player.view().creatures.length);
  check('Legacy tier-3 save migrates: 12 awake-spot entitlements carried over, 9 tiles hold 3 awake, the other 5 rest and are kept', m.progression.slotsOwned === 12 && m.progression.slotsUsable === 3 && m.awake === 3 && mOwned === 8 && m.progression.overCapacity === 0, { p: m.progression, mOwned });
  await openDock('Habitat'); const mc = await card(); await shot('07-legacy-migrated-card.png');
  check('Migrated player sees a calm explanation, not a loss', mc && /Expand your world to 18 tiles/.test(mc.detail) && !/lost|removed/i.test(mc.text), mc);
  await quit();
  await launch(profB, []);
  const ms = await view();
  check('Migration is reversible: the legacy save still reads tier-3 purchased capacity 12 without the trial flag, and 9 tiles still hold 3', ms.capacity.purchased === 12 && ms.capacity.creatures === 3 && ms.awake === 3, ms.capacity);
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { await quit(); }
fs.writeFileSync(path.join(OUT, 'progression-e2e-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.map((x) => [x.ok, x.name]), shots: report.shots, failure: String(report.failure ?? '').slice(0, 700), logs: report.logs }, null, 2)); process.exit(report.passed ? 0 : 1);
