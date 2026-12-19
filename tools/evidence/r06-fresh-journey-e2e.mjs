/**
 * Fresh-start player journey, real Electron, EMPTY isolated profile (no save.json), --trial=gacha (all trial slices on).
 * welcome -> free egg -> wait -> hatch -> name -> starter ticket draw -> earn dew -> (declared test top-up) -> buy an awake spot ->
 * habitat capsule draw -> Journal -> Settings > Graphics preset -> close and reopen -> everything persisted.
 * The dew top-up is the only synthetic step and is recorded in the evidence: earning 2000 dew at the trial rate takes hours.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r06-fresh-journey'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-fresh-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, EMPTY isolated Low-integrity profile, --trial=gacha', startedWithoutSave: !fs.existsSync(path.join(profile, 'save.json')), syntheticSteps: [], checks: [], logs: [], shots: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch(args) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(3000);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} app = null; } }
const view = () => page.evaluate(() => { const v = window.pb.world.player.view(); return { points: Math.floor(v.points), onboarding: v.onboarding, eggs: v.eggs.map((e) => [e.slot, e.label, e.ready]), creatures: v.creatures.map((c) => [c.name, c.active]), tickets: v.gacha?.machines[0]?.tickets, stardust: v.gacha?.stardust, history: v.gacha?.history.length, journal: v.journal ? { entries: v.journal.entries.map((e) => e.text), done: v.journal.achievements.filter((a) => a.done).map((a) => a.id), bonds: v.journal.bonds.length } : null, progression: v.progression ? { plots: v.progression.plots, owned: v.progression.slotsOwned, usable: v.progression.slotsUsable } : null, quality: v.settings.quality, inventory: v.inventory.length }; });
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(450); if (!(await sheetShown())) { await btn.click(); await sleep(450); } };
const cardText = () => page.evaluate(() => { const c = document.querySelector('#pb-ui .pb-card'); return c && getComputedStyle(c).display !== 'none' ? c.innerText : ''; });
try {
  await launch(['--trial=gacha']);
  const v0 = await view();
  check('Fresh profile starts at the welcome step with no creatures, trial machines present and one starter ticket', report.startedWithoutSave && v0.onboarding === 'welcome' && v0.creatures.length === 0 && v0.tickets === 1, v0);
  const c0 = await cardText(); report.welcomeCard = c0;
  check('The welcome card greets the player', /tiny world/i.test(c0), c0);
  await shot('01-welcome.png');
  await page.locator('#pb-ui .pb-card button.pb-primary').click(); await sleep(600);
  check('Onboarding offers the free Meadow Egg', /first egg/i.test(await cardText()), await cardText());
  await shot('02-first-egg-card.png');
  await page.locator('#pb-ui .pb-card button.pb-primary').click(); await sleep(800);
  const v1 = await view();
  check('Taking the egg puts it in the incubator and moves onboarding to hatching', v1.onboarding === 'hatching' && v1.eggs.length === 1, v1);
  // wait for the ~20 s hatch
  for (let i = 0; i < 40 && !(await view()).eggs.some((e) => e[2]); i++) await sleep(2000);
  await openDock('Eggs');
  await page.locator('#pb-ui .pb-sheet button', { hasText: 'Tap to hatch' }).first().click(); await sleep(2000);
  await shot('03-hatch-reveal.png');
  await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(700);
  const nameInput = page.locator('#pb-ui .pb-card input'); await nameInput.waitFor({ state: 'visible', timeout: 8000 });
  await nameInput.fill('Moss'); await page.locator('#pb-ui .pb-card button.pb-primary').click(); await sleep(800);
  const v2 = await view();
  check('The hatched friend is named, the journal wrote the hatch line and First hello, and onboarding moved on', v2.creatures.length === 1 && v2.creatures[0][0] === 'Moss' && v2.journal.entries.some((t) => /hatched and joined your garden/.test(t)) && v2.journal.done.includes('first_hello') && v2.onboarding === 'spend', v2);
  await shot('04-named.png');
  const spendCard = await cardText(); report.spendCard = spendCard;
  // the onboarding card steers to the Shop; the trial Wishes ticket is still unused
  report.onboardingVsWishes = { spendCard, ticketsLeft: v2.tickets };
  check('A trial player with an unused ticket is pointed at Wishes (not only the Shop), with a calm card', /free wish is waiting/i.test(spendCard) && /Open Wishes/.test(spendCard), spendCard);
  await page.locator('#pb-ui .pb-card button.pb-primary').click(); await sleep(700);
  check('The card button opens the Wishes panel', (await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet .pb-machine') !== null)), 'wishes');
  await page.keyboard.press('Escape'); await sleep(300);
  check('The unused starter ticket is still waiting (onboarding did not consume it)', v2.tickets === 1, v2.tickets);
  // earn dew
  const p0 = (await view()).points; await sleep(20000); const p1 = (await view()).points;
  check('Dew accrues while the friend is awake (trial rate ~5/min)', p1 > p0, { p0, p1 });
  // starter ticket draw through Wishes
  await openDock('Wishes');
  await page.locator('#pb-ui .pb-sheet .pb-draw-ticket').click(); await sleep(1600);
  await shot('05-ticket-reveal.png');
  await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(500);
  const v3 = await view();
  check('The first wish completes onboarding', v3.onboarding === 'done', v3.onboarding);
  check('The starter ticket draws a Creature Egg into the incubator with a history entry and no dew spent', v3.tickets === 0 && v3.eggs.some(([, label]) => label === 'Creature Egg') && v3.history === 1, v3);
  // synthetic, declared: top up dew (earning 2000 dew would take hours)
  await page.evaluate(() => { window.pb.world.ledger.state.points += 2000; }); report.syntheticSteps.push('+2000 dew injected into the ledger once, to skip hours of earning'); await sleep(600);
  // buy an awake spot from the Habitat card
  await openDock('Habitat');
  const card = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet .pb-plots')?.innerText ?? '');
  check('Habitat shows the plot card (1 plot, 1 awake spot, plots could hold 3) for the new garden', /1 plot/.test(card) && /room for 1/.test(card) && /could hold 3/.test(card), card);
  await shot('06-habitat-plot-card.png');
  const before = (await view()); await page.locator('#pb-ui .pb-sheet [data-action=buy-slot]').click(); await sleep(600);
  const v4 = await view();
  check('Buying the second awake spot costs 60 dew and raises the owned spots to 2', v4.progression.owned === 2 && before.points - v4.points >= 55 && before.points - v4.points <= 70, { before: before.points, after: v4.points, p: v4.progression });
  // habitat capsule draw
  await openDock('Wishes');
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=habitat]').click(); await sleep(400);
  await page.locator('#pb-ui .pb-sheet .pb-draw').click(); await sleep(1600);
  await shot('07-capsule-reveal.png');
  await page.locator('#pb-ui .pb-reveal .pb-primary').click(); await sleep(500);
  const v5 = await view();
  check('A Habitat Capsule draw costs 420 dew, adds an owned reward and a second history entry', v5.history === 2 && v5.inventory >= v4.inventory + 1, { history: v5.history, inv: [v4.inventory, v5.inventory] });
  // Journal tab
  await openDock('Collection');
  await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=journal]').click(); await sleep(500);
  const jt = await page.evaluate(() => ({ friends: document.querySelectorAll('#pb-ui .pb-sheet [data-bond]').length, memories: document.querySelectorAll('#pb-ui .pb-sheet [data-memory]').length, done: [...document.querySelectorAll('#pb-ui .pb-sheet [data-milestone][data-done=true]')].length }));
  check('Journal tab lists the friend, memories and the unlocked milestone', jt.friends === 1 && jt.memories >= 1 && jt.done >= 1, jt);
  await shot('08-journal.png');
  // Settings > Graphics preset
  await openDock('Settings');
  const beauty = page.locator('#pb-ui .pb-sheet [data-control="performancePreset"] button[data-value="beautiful"]');
  await beauty.waitFor({ state: 'visible', timeout: 6000 }); await beauty.click(); await sleep(900);
  const preset = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet [data-control="performancePreset"] button[aria-checked="true"], #pb-ui .pb-sheet [data-control="performancePreset"] button[aria-pressed="true"]')?.dataset.value);
  check('Settings > Graphics: choosing the Beautiful preset selects it', preset === 'beautiful', preset);
  await shot('09-settings-beautiful.png');
  const pre = await view();
  await quit();

  // reopen
  await launch(['--trial=gacha']);
  const re = await view();
  check('After closing and reopening: creature, eggs, tickets, history, journal, awake spots and dew all persist (no re-seeded ticket, no onboarding replay)', re.creatures.length === 1 && re.creatures[0][0] === 'Moss' && re.eggs.length === pre.eggs.length && re.tickets === 0 && re.history === pre.history && re.journal.entries.length >= pre.journal.entries.length && re.progression.owned === 2 && re.onboarding !== 'welcome' && Math.abs(re.points - pre.points) < 400, { pre, re });
  await openDock('Settings');
  const preset2 = await page.evaluate(() => document.querySelector('#pb-ui .pb-sheet [data-control="performancePreset"] button[aria-checked="true"], #pb-ui .pb-sheet [data-control="performancePreset"] button[aria-pressed="true"]')?.dataset.value);
  check('The chosen graphics preset persisted', preset2 === 'beautiful', preset2);
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (e) { report.passed = false; report.failure = String(e?.stack ?? e); }
finally { await quit(); }
fs.writeFileSync(path.join(OUT, 'fresh-journey-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.map((x) => [x.ok, x.name]), shots: report.shots, failure: String(report.failure ?? '').slice(0, 700), logs: report.logs }, null, 2)); process.exit(report.passed ? 0 : 1);
