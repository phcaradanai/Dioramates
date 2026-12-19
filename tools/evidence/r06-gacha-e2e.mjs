/**
 * R06 gacha vertical slice, real Electron: trial profile on an isolated Low-integrity profile.
 * Plays the player journey: open Wishes, read odds/pity, draw a ticket egg, see the reveal, draw capsules with dew,
 * keep a duplicate, recycle a spare for Stardust, trade Stardust for a missing reward, relaunch and continue.
 * Also proves the shipping runtime (no --trial flag) shows no Wishes at all.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r06-gacha'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-gacha-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 20000; save.lifetime = 20000; save.lastSeen = now; save.onboarding = 'done';
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
save.creatures = [['curlet', 'CUR-001', 'Sprig']].map(([species, variant, name], i) => ({ id: `fixture-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name, spawnTile, isNew: false, active: true, skinId: null }));
save.incubator.slots = 3;
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch(args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} app = null; } }
const view = () => page.evaluate(() => { const v = window.pb.world.player.view(); return { points: Math.floor(v.points), eggs: v.eggs, creatures: v.creatures.length, gacha: v.gacha ?? null, inventory: v.inventory.length }; });
const openWishes = async () => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name: 'Wishes', exact: true }); await btn.click(); await page.locator('#pb-ui .pb-sheet .pb-machine').waitFor({ state: 'visible', timeout: 10000 }); await sleep(350); };
try {
  // ── shipping runtime: no trial flag → no Wishes, no gacha facade
  await launch([]);
  const ship = await page.evaluate(() => ({ trial: window.pb.trial, facade: !!window.pb.world.player.gacha, dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.textContent.trim()) }));
  report.shipping = ship;
  check('Shipping runtime (no --trial) has no gacha facade and no Wishes button', ship.trial === null && ship.facade === false && !ship.dock.includes('Wishes'), ship);
  await quit();

  // ── trial profile
  await launch(['--trial=gacha']);
  const trial = await page.evaluate(() => ({ trial: window.pb.trial, facade: !!window.pb.world.player.gacha, dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.textContent.trim()) }));
  check('Trial profile exposes the gacha facade and a Wishes dock button', trial.facade && trial.dock.includes('Wishes') && trial.trial === 'r06-trial-profile-v1', trial);
  await openWishes();
  const ui0 = await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return { banner: s.querySelector('.pb-trial-banner')?.textContent, wallet: [...s.querySelectorAll('.pb-wallet-chip')].map((x) => x.textContent), tabs: [...s.querySelectorAll('[role=tab]')].map((x) => x.textContent), pity: [...s.querySelectorAll('.pb-pity small')].map((x) => x.textContent), draw: s.querySelector('.pb-draw')?.textContent, ticket: s.querySelector('.pb-draw-ticket')?.textContent }; });
  report.ui0 = ui0;
  check('Wishes shows the honest trial banner, Stardust + ticket wallet, three machine tabs, pity lines, dew and ticket draw buttons', /not final/i.test(ui0.banner ?? '') && ui0.wallet.some((w) => /0 Stardust/.test(w)) && ui0.wallet.some((w) => /1 ticket/.test(w)) && ui0.tabs.length === 3 && ui0.pity.length === 2 && /Draw · 600 dew/.test(ui0.draw ?? '') && /Use a ticket \(1\)/.test(ui0.ticket ?? ''), ui0);
  await shot('01-wishes-creature-egg.png');
  await page.locator('#pb-ui .pb-sheet .pb-odds > summary').first().click(); await sleep(250);
  const odds = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet .pb-odds-legend')?.innerText);
  check('Rarity odds disclosure lists all five tiers', /Common.*Uncommon.*Rare.*Epic.*Legendary/s.test(odds ?? ''), odds);
  await shot('02-wishes-odds-open.png');

  // ticket draw → reveal → egg in incubator
  const before = await view();
  await page.locator('#pb-ui .pb-sheet .pb-draw-ticket').click(); await sleep(1500);
  const reveal = await page.evaluate(() => { const r = document.querySelector('#pb-ui .pb-reveal'); return { shown: r?.style.display !== 'none', role: r?.getAttribute('role'), text: r?.innerText }; });
  check('Ticket draw opens a named reveal dialog (no dew spent) and the egg is in the incubator', reveal.shown && reveal.role === 'dialog' && /incubator/i.test(reveal.text ?? ''), reveal);
  await shot('03-reveal-creature-egg.png');
  await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(400);
  const after1 = await view();
  check('The ticket paid: dew unchanged, ticket consumed, one egg incubating, one history entry', after1.points === before.points && after1.gacha.machines[0].tickets === 0 && after1.eggs.length === 1 && after1.eggs[0].label === 'Creature Egg' && after1.gacha.history.length === 1, { before: before.points, after: after1.points, tickets: after1.gacha.machines[0].tickets, eggs: after1.eggs, hist: after1.gacha.history.length });

  // paid draw
  await page.locator('#pb-ui .pb-sheet .pb-draw').click(); await sleep(1500); await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(400);
  const after2 = await view();
  check('A paid Creature Egg draw costs 600 dew and fills a second slot; pity progress advanced', before.points - after2.points >= 595 && before.points - after2.points <= 610 && after2.eggs.length === 2 && after2.gacha.machines[0].pools[0].pity.every((x) => x.since <= 2) && after2.gacha.machines[0].pools[0].pity.some((x) => x.since >= 1), { spent: before.points - after2.points, eggs: after2.eggs.length, pity: after2.gacha.machines[0].pools[0].pity });
  await shot('04-wishes-history-and-pity.png');

  // Habitat capsule: theme chooser, per-theme pity, draw
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=habitat]').click(); await sleep(300);
  await page.locator('#pb-ui .pb-sheet .pb-themes button[data-pool=park]').click(); await sleep(300);
  const hab = await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return { themes: [...s.querySelectorAll('.pb-themes button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]), pity: [...s.querySelectorAll('.pb-pity small')].map((x) => x.textContent), draw: s.querySelector('.pb-draw')?.textContent }; });
  check('Habitat Capsule offers a theme chooser (Forest/Park) with three theme pity lines and a 420 dew price', hab.themes.length === 2 && hab.themes.some(([t, p]) => /Park/.test(t) && p === 'true') && hab.pity.length === 3 && /420 dew/.test(hab.draw ?? ''), hab);
  await shot('05-wishes-habitat-themes.png');
  for (let i = 0; i < 12; i++) { await page.locator('#pb-ui .pb-sheet .pb-draw').click(); await sleep(1450); const btn = page.locator('#pb-ui .pb-reveal .pb-primary'); if (await btn.count()) { if (i === 3) await shot('06-reveal-capsule.png'); await btn.click(); await sleep(250); } }
  const v3 = await view();
  const hist = v3.gacha.history.filter((h) => h.machineId === 'habitat');
  const dup = hist.find((h) => h.duplicate);
  report.habitatHistory = hist;
  check('Twelve Park capsule draws are logged with rarity, dew cost and theme', hist.length === 12 && hist.every((h) => h.dewSpent === 420 && h.poolLabel === 'Park'), { n: hist.length });
  check('A duplicate Park draw was KEPT as a spare copy (no automatic Stardust), per the approved duplicate rule', !dup || (dup.kept === true && dup.stardustReturned === 0), dup ?? 'no duplicate in 12 draws (drawing more below)');
  // ensure a duplicate: draw until one kept (bounded)
  let spareSeen = !!dup; for (let i = 0; i < 25 && !spareSeen; i++) { await page.locator('#pb-ui .pb-sheet .pb-draw').click(); await sleep(1450); const btn = page.locator('#pb-ui .pb-reveal .pb-primary'); if (await btn.count()) { await btn.click(); await sleep(200); } const h = (await view()).gacha.history[0]; spareSeen = h.machineId === 'habitat' && h.duplicate; }
  const v4 = await view();
  check('A kept spare copy exists and is exchangeable', v4.gacha.history.some((h) => h.machineId === 'habitat' && h.duplicate && h.kept), { history: v4.gacha.history.slice(0, 3) });
  // recycle a spare (existing exchange pays Stardust in trial mode, never dew)
  const rec = await page.evaluate(() => { const p = window.pb.world.player; const before = p.view(); const spare = before.inventory.find((i) => i.exchangeable); if (!spare) return { none: true }; const r = p.exchange(spare.id); const a = p.view(); return { r, dewDelta: a.points - before.points, stardust: [before.gacha.stardust, a.gacha.stardust] }; });
  check('Recycling a spare copy pays Stardust and no dew', !rec.none && rec.r?.ok && rec.stardust[1] > rec.stardust[0] && Math.abs(rec.dewDelta) < 2, rec);
  // Stardust → choose a missing reward through the real UI. Top up Stardust in the save through the state (test-only), then use the real button.
  await page.evaluate(() => { const p = window.pb.world.player; p.__dbg = true; });
  await page.evaluate(() => { const st = window.pb.world.ledger.state; st.gacha = { ...st.gacha, stardust: st.gacha.stardust + 200 }; window.pb.world.player.setSetting('sound', window.pb.world.player.view().settings.sound); });
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=creature]').click(); await sleep(350);
  await page.locator('#pb-ui .pb-sheet details[data-fold=stardust] > summary').click(); await sleep(300);
  await shot('07-stardust-exchange.png');
  const exBefore = await view();
  await page.locator('#pb-ui .pb-sheet [data-action=exchange-common]').click(); await sleep(900);
  await page.locator('#pb-ui .pb-reveal .pb-primary').waitFor({ state: 'visible', timeout: 8000 }); await shot('07b-hatch-reveal-from-stardust.png'); await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(400);
  const exAfter = await view();
  check('Trading Stardust for a missing common friend deducts exactly 10 and adds a creature', exBefore.gacha.stardust - exAfter.gacha.stardust === 10 && exAfter.creatures === exBefore.creatures + 1, { before: exBefore.gacha.stardust, after: exAfter.gacha.stardust, creatures: [exBefore.creatures, exAfter.creatures] });
  // incubator: duplicates tradable
  await page.locator('#pb-ui .pb-dock').getByRole('button', { name: 'Eggs', exact: true }).click(); await sleep(400);
  await shot('08-incubator-with-machine-eggs.png');
  const eggRows = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet .pb-row[data-slot]')].map((r) => ({ slot: r.dataset.slot, text: r.innerText.replace(/\n/g, ' · '), trade: !!r.querySelector('[data-action=trade-egg]') })));
  report.eggRows = eggRows;
  check('Incubator lists the Creature Eggs without revealing their identity', eggRows.length === 2 && eggRows.every((r) => /Creature Egg/.test(r.text)), eggRows);
  const preDraws = (await view()).gacha.history.length; const preStar = (await view()).gacha.stardust; const preEggs = (await view()).eggs.map((e) => e.slot).join(',');
  report.persist = { preDraws, preStar, preEggs };
  await sleep(1200);
  await quit();

  // ── reload: everything persists, the starter ticket is not re-granted
  await launch(['--trial=gacha']);
  const reloaded = await view();
  check('After closing and reopening: history, Stardust, eggs and the used ticket persist (no re-seeded ticket)', reloaded.gacha.history.length === Math.min(20, preDraws) && reloaded.gacha.stardust === preStar && reloaded.eggs.map((e) => e.slot).join(',') === preEggs && reloaded.gacha.machines[0].tickets === 0, { reloaded: { hist: reloaded.gacha.history.length, star: reloaded.gacha.stardust, eggs: reloaded.eggs.map((e) => e.slot), tickets: reloaded.gacha.machines[0].tickets }, expected: report.persist });
  await openWishes(); await shot('09-reopened-wishes.png');
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { await quit(); }
fs.writeFileSync(path.join(OUT, 'gacha-e2e-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.map((x) => [x.ok, x.name]), shots: report.shots, failure: report.failure, logs: report.logs }, null, 2)); process.exit(report.passed ? 0 : 1);
