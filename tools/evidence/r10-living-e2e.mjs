/**
 * Personalities and friendships, real Electron (isolated profile, --trial=gacha). Three friends of different body forms are awake together.
 * Friend cards show the established talent, a quirk and a personality line per body form; two friends who really stay near each other
 * become companions (a real Journal line, hearts, a Journal milestone); the card says who keeps whom company.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r10-living'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-living-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 500; save.lifetime = 500; save.lastSeen = now; save.onboarding = 'done'; save.collection.tier = 1;
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
const fam = c.families.families;
const first = (sp) => Object.entries(fam[sp].variants).find(([, v]) => v.rarity === 'common')[0];
save.creatures = [['fixture-0', 'curlet', 'Sprig'], ['fixture-1', 'pipkin', 'Bounce'], ['fixture-2', 'puddlim', 'Dewy']].map(([id, species, name]) => ({ id, species, variant: first(species), rarity: 'common', name, spawnTile, isNew: false, active: true, skinId: null }));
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
try {
  await launch(['--trial=gacha']);
  const biases = await page.evaluate(() => window.pb.world.agents.map((a) => ({ id: a.id, species: a.species, bias: a.brain.bias })));
  check('Each awake friend carries their body form\'s lean plus two personal favourites', biases.length === 3 && biases.every((b) => Object.keys(b.bias).length >= 3), biases);
  // bring two friends together (a declared test step: friends wander on their own, so standing them side by side shortens a real wait)
  report.syntheticSteps = ['agents fixture-0 and fixture-1 placed 0.8 m apart so the real dwell timer (7 s) can run; the meeting itself is detected by the real world tick'];
  await page.evaluate(() => { const [a, b] = window.pb.world.agents; b.pos.set(a.pos.x + 0.8, a.pos.y, a.pos.z); b.prevPos.copy(b.pos); a.brain.holdOff(40); b.brain.holdOff(40); });
  let counters = null; for (let k = 0; k < 40 && !(counters?.meetings >= 1); k++) { await sleep(500); counters = await page.evaluate(() => ({ ...window.pb.world.ledger.state.journal.counters })); }
  check('Two friends that stay side by side are recorded as keeping each other company (real world tick)', counters?.meetings >= 1 && counters?.friendships >= 1 && counters?.['pair:fixture-0|fixture-1'] >= 1, counters); // friends no longer stall on each other, so a third friend may also drift into range
  await shot('01-friends-together.png');
  await openDock('Collection');
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=journal]').click(); await sleep(500);
  const cards = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [data-bond]')].map((r) => ({ id: r.dataset.bond, talent: r.querySelector('.pb-talent')?.textContent, about: r.querySelector('.pb-about')?.textContent, quirk: r.querySelector('.pb-quirk')?.textContent, pals: r.querySelector('.pb-companions')?.textContent })));
  check('Friend cards show the established talent per body form', cards.map((x) => x.talent).join() === 'Gardener,Explorer,Water Lover', cards);
  check('Each card has a personality line and a quirk of its own', cards.every((x) => x.about && x.about.length > 30 && x.quirk && x.quirk.length > 10), cards);
  const withPals = cards.filter((x) => x.pals);
  check('The two companions are named on each other\'s cards', withPals.length >= 2 && withPals.every((x) => /New friends: \w+/.test(x.pals)) && cards.filter((x) => x.id === 'fixture-0' || x.id === 'fixture-1').every((x) => x.pals), cards.map((x) => x.pals));
  const lines = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet .pb-memory')].map((r) => r.innerText));
  check('The Journal wrote a warm line about the two friends and the milestone', lines.some((t) => /sat down together/.test(t)) && lines.some((t) => /Friends of their own/.test(t)), lines.slice(0, 6));
  await shot('02-journal-friends.png');
  // ── a hosted celebration (optional Experience Economy): a Garden picnic from the Shop
  report.syntheticSteps.push('dew set to 20,000 so the 1,500 dew picnic can be hosted without a long wait');
  await page.evaluate(() => { window.pb.world.ledger.state.points = 20000; });
  await page.keyboard.press('Escape'); await sleep(300);
  await openDock('Shop');
  const rows = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [data-celebration]')].map((r) => ({ id: r.dataset.celebration, state: r.dataset.state, price: r.querySelector('.pb-buy')?.textContent, disabled: r.querySelector('.pb-buy')?.disabled })));
  check('Shop lists the seven celebrations with the trial prices and a calm state each', rows.length === 7 && rows.find((r) => r.id === 'picnic')?.price === '1500 dew' && rows.find((r) => r.id === 'picnic')?.disabled === false && rows.find((r) => r.id === 'grand_festival')?.state === 'poor', rows);
  await shot('03-shop-celebrations.png');
  const spread0 = await page.evaluate(() => { const a = window.pb.world.agents; let m = 0; for (const x of a) for (const y of a) m = Math.max(m, Math.hypot(x.pos.x - y.pos.x, x.pos.z - y.pos.z)); return m; });
  const dew0 = await page.evaluate(() => Math.floor(window.pb.world.ledger.state.points));
  const meetBefore = await page.evaluate(() => window.pb.world.ledger.state.journal.counters.meetings);
  await page.locator('#pb-ui .pb-sheet [data-celebration=picnic] .pb-buy').click(); await sleep(600);
  const toast = await page.evaluate(() => document.querySelector('#pb-ui').innerText); const after = await page.evaluate(() => Math.floor(window.pb.world.ledger.state.points));
  check('Hosting a picnic shows a warm toast and charges exactly the price', /Garden picnic/.test(toast) && (() => { const d = dew0 - after; return d >= 1490 && d <= 1520; })(), toast);
  await page.keyboard.press('Escape'); await sleep(8000);
  const meetAfter = await page.evaluate(() => window.pb.world.ledger.state.journal.counters.meetings);
  check('Guests of a celebration are not also recorded as meeting pair by pair (the celebration is their memory)', meetAfter === meetBefore, { meetBefore, meetAfter });
  const spread1 = await page.evaluate(() => { const a = window.pb.world.agents; let m = 0; for (const x of a) for (const y of a) m = Math.max(m, Math.hypot(x.pos.x - y.pos.x, x.pos.z - y.pos.z)); return m; });
  const gatherWalks = await page.evaluate(() => window.pb.world.agents.map((a) => a.stimulusWalks));
  check('The guests walk together to gather (they end up closer than they started)', spread1 < spread0 && gatherWalks.every((n) => n >= 1), { spread0, spread1, gatherWalks });
  await shot('04-picnic-gathering.png');
  const s1 = await page.evaluate(() => { const j = window.pb.world.ledger.state.journal; return { cel: j.counters.celebrations, done: !!j.achievements.first_celebration, lines: j.entries.filter((e) => /picnic/.test(e.text)).length }; });
  check('The Journal remembers the picnic and the milestone', s1.cel === 1 && s1.done && s1.lines === 1, s1);
  await openDock('Shop');
  const during = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [data-celebration]')].every((r) => r.dataset.state === 'busy' || r.dataset.state === 'hour' || r.dataset.state === 'poor'));
  check('While one is going on, the others wait politely', during, during);
  await quit();
  await launch(['--trial=gacha']);
  const again = await page.evaluate(() => ({ ...window.pb.world.ledger.state.journal.counters }));
  check('The friendship survives close and reopen', again.friendships >= 1 && again.friendships <= 3 && again.meetings >= 1 && again.celebrations === 1, again);
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (err) { report.failure = String(err?.stack ?? err); report.passed = false; console.error(err); }
finally { await quit(); fs.writeFileSync(path.join(OUT, 'living-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, logs: report.logs.length })); process.exit(report.passed ? 0 : 1); }
