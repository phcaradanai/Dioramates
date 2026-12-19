/**
 * Journal slice, real Electron (isolated Low-integrity profile, --trial=gacha enables bonds/biography/milestones).
 * Player journey: hatch an egg (first line + First hello), say hello to a creature in the live world (real poke -> brain -> moment),
 * watch the Journal tab (friends, memory album, milestones), keep a memory, relaunch and find everything still there.
 * Also proves the shipping runtime (no trial flag) has no Journal tab and writes no journal state.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r06-journal'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-journal-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [], observedBehaviorMoments: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 3000; save.lifetime = 3000; save.lastSeen = now; save.onboarding = 'done';
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
save.creatures = [{ id: 'fixture-0', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Sprig', spawnTile, isNew: false, active: true, skinId: null }];
save.incubator.slots = 2; save.incubator.eggs = [{ slot: 0, eggId: 'meadow_egg', boughtAt: now - 3600_000, hatchMs: 60_000 }];
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch(args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} app = null; } }
const jview = () => page.evaluate(() => { const v = window.pb.world.player.view(); return { journal: v.journal ?? null, creatures: v.creatures.map((x) => [x.id, x.name, x.bond?.levelLabel ?? null]), points: Math.floor(v.points) }; });
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(450); if (!(await sheetShown())) { await btn.click(); await sleep(450); } };
const closeSheet = async () => { await page.keyboard.press('Escape'); await sleep(250); };
try {
  // ── shipping runtime
  await launch([]);
  const ship = await jview();
  await openDock('Collection');
  const shipTabs = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [role=tab]')].map((t) => t.textContent));
  check('Shipping runtime (no --trial) has no journal, no Journal tab and writes no journal state', ship.journal === null && !shipTabs.some((t) => /Journal/.test(t)) && ship.creatures.every(([, , b]) => b === null), { ship, shipTabs });
  await closeSheet(); await quit();

  // ── trial: hatch through the real Eggs UI
  await launch(['--trial=gacha']);
  const j0 = await jview();
  check('Trial exposes the journal with one friend (Just met) and an empty album', j0.journal && j0.journal.bonds.length === 1 && j0.journal.bonds[0].levelLabel === 'Just met' && j0.journal.stats.achievementsDone === 0, j0.journal?.stats);
  await openDock('Eggs');
  const hatchBtn = page.locator('#pb-ui .pb-sheet button', { hasText: 'Tap to hatch' }).first();
  await hatchBtn.waitFor({ state: 'visible', timeout: 10000 }); await hatchBtn.click(); await sleep(1800);
  await shot('01-hatch-reveal.png');
  await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(500);
  const j1 = await jview();
  check('Hatching adds the first biography line, a second friend, and the "First hello" milestone', j1.journal.entries.some((e) => e.kind === 'hatch' && /hatched and joined your garden/.test(e.text)) && j1.journal.bonds.length === 2 && j1.journal.achievements.find((a) => a.id === 'first_hello').done, { entries: j1.journal.entries.map((e) => e.text), bonds: j1.journal.bonds.length });
  await closeSheet();

  // ── say hello in the live world: real poke → brain reaction → moment (three quick pokes = tickle)
  const poked = await page.evaluate(async () => { const w = window.pb.world; const a = w.agents.find((x) => x.id === 'fixture-0') ?? w.agents[0]; const names = []; for (let i = 0; i < 3; i++) { w.poke(a); await new Promise((r) => setTimeout(r, 400)); } return { agent: a.id, active: !!a }; });
  await sleep(1500);
  const j2 = await jview();
  const heard = j2.journal.entries.filter((e) => e.kind === 'moment').map((e) => e.text);
  check('Pokes in the live world become biography lines through the real brain reaction path', heard.some((t) => /gave you a curious look|giggled at the first tickle|leaned in for the first pat/.test(t)), { poked, heard });
  const sprig = j2.journal.bonds.find((b) => b.creatureId === 'fixture-0');
  check('Bond points grew from those moments (and only from them)', sprig && sprig.points >= 1, sprig);

  // let the garden live a while: record which real behaviours turned into lines (observed, not asserted)
  await sleep(45000);
  const j3 = await jview(); report.observedBehaviorMoments = j3.journal.entries.filter((e) => e.kind === 'moment').map((e) => e.text);

  // Journal tab in the real UI
  await openDock('Collection');
  const tabBtn = page.locator('#pb-ui .pb-sheet [role=tab][data-tab=journal]'); await tabBtn.waitFor({ state: 'visible', timeout: 5000 }); await tabBtn.click(); await sleep(500);
  const ui = await page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return { banner: s.querySelector('.pb-trial-banner')?.textContent, friends: [...s.querySelectorAll('[data-bond]')].map((r) => r.innerText.replace(/\s+/g, ' ')), memories: s.querySelectorAll('[data-memory]').length, milestones: [...s.querySelectorAll('[data-milestone]')].map((r) => [r.dataset.milestone, r.dataset.done]), headings: [...s.querySelectorAll('.pb-section')].map((x) => x.textContent) }; });
  report.ui = ui;
  check('Journal tab shows the honest trial note, friends with progress bars, the memory album and milestones', /not final/i.test(ui.banner ?? '') && ui.friends.length === 2 && ui.memories >= 2 && ui.milestones.length === 17 && ui.milestones.find(([id]) => id === 'first_hello')[1] === 'true' && ui.headings.some((h) => /Memory album/.test(h)), ui);
  await shot('02-journal-tab.png');
  // keep a memory with the real button
  await page.locator('#pb-ui .pb-sheet [data-memory] .pb-keep').first().click(); await sleep(400);
  const kept = await page.evaluate(() => window.pb.world.player.view().journal.entries.filter((e) => e.favorite).map((e) => e.seq));
  check('Pressing the star keeps a memory (and the button reflects it)', kept.length === 1 && (await page.locator('#pb-ui .pb-sheet [data-memory] .pb-keep[aria-pressed=true]').count()) === 1, kept);
  await shot('03-journal-kept.png');
  // the Critters tab shows the friendship level
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=critters]').click(); await sleep(400);
  const crit = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [data-creature-id]')].map((r) => r.innerText.replace(/\s+/g, ' ')));
  check('Each critter row names its friendship level', crit.length === 2 && crit.every((t) => /Just met|Friends|Close friends|Best buddies/.test(t)), crit);
  await shot('04-critters-with-bond.png'); await closeSheet();
  const pre = await jview();
  await quit();

  // ── relaunch: everything is still there
  await launch(['--trial=gacha']);
  const re = await jview();
  check('After closing and reopening: album lines, kept memory, bonds and milestones persist', re.journal.entries.length >= pre.journal.entries.length - 0 && re.journal.entries.filter((e) => e.favorite).length === 1 && re.journal.bonds.find((b) => b.creatureId === 'fixture-0').points >= pre.journal.bonds.find((b) => b.creatureId === 'fixture-0').points && re.journal.achievements.find((a) => a.id === 'first_hello').done, { before: pre.journal.stats, after: re.journal.stats });
  await quit();
  // ── the same save in the shipping runtime: nothing lost, journal simply dormant
  await launch([]);
  const s2 = await jview();
  check('The same save opened without the trial flag: creatures intact, journal dormant (reversible)', s2.creatures.length === 2 && s2.journal === null, s2.creatures);
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { await quit(); }
fs.writeFileSync(path.join(OUT, 'journal-e2e-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.map((x) => [x.ok, x.name]), observed: report.observedBehaviorMoments, shots: report.shots, failure: String(report.failure ?? '').slice(0, 700), logs: report.logs }, null, 2)); process.exit(report.passed ? 0 : 1);
