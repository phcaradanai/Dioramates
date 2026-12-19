/** Real Electron Thai visual check for the new world status card and full-land dialog (isolated temporary profile). */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'reports', 'production', 'world-capacity', 'visual');
fs.mkdirSync(OUT, { recursive: true });
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-world-thai-stage-'));
execFileSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { kind: 'world-capacity-thai-visual', at: new Date().toISOString(), checks: [], shots: [], logs: [], observations: {} };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} :: ${JSON.stringify(detail).slice(0, 500)}`); };
let app = null;
try {
  const c = loadContent();
  const prof = path.join(stage, 'profile');
  fs.mkdirSync(prof, { recursive: true });
  const now = Date.now();
  const s = newSave(now); s.points = 9000; s.lifetime = 9000; s.lastSeen = now; s.onboarding = 'done';
  for (let i = 0; i < 4; i++) s.collection.tiles.push({ id: `th-extra-${i}`, defId: 'forest_pool', type: 'pond', rarity: 'uncommon', starter: false, placed: null });
  fs.writeFileSync(path.join(prof, 'save.json'), JSON.stringify(s, null, 2));
  app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: prof }, timeout: 90000 });
  const page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 });
  await sleep(2500);
  const sheetShown = () => page.evaluate(() => { const el = document.querySelector('#pb-ui .pb-sheet'); return !!el && getComputedStyle(el).display !== 'none' && el.offsetHeight > 0 && el.childElementCount > 0; });
  async function openDock(id) {
    const btn = page.locator(`#pb-ui .pb-dock [data-dock="${id}"]`); await btn.click(); await sleep(350);
    if (!(await sheetShown())) { await btn.click(); await sleep(350); }
    if (!(await sheetShown())) throw new Error('dock did not open: ' + id);
  }
  const shot = async (name) => { const f = path.join(OUT, name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f).split(path.sep).join('/')); };
  // Switch language through the real Settings → Language control.
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="language"]').click();
  await sleep(250);
  await page.locator('#pb-ui .pb-sheet [data-control="language"] button[data-value="th-TH"]').click();
  await sleep(800);
  const lang = await page.evaluate(() => ({ htmlLang: document.documentElement.lang, thaiFont: getComputedStyle(document.querySelector('#pb-ui .pb-sheet')).fontFamily, loaded: document.fonts ? document.fonts.check('16px "Noto Sans Thai"') : false, faces: document.fonts ? [...document.fonts].map((f) => ({ family: f.family, status: f.status })) : [] }));
  report.observations.afterSwitch = lang;
  check('Settings Language switch applies Thai immediately with bundled Thai font available', lang.htmlLang === 'th-TH' && /[\u0e00-\u0e7f]/.test(await page.evaluate(() => document.querySelector('#pb-ui .pb-dock [data-dock="habitat"]')?.textContent ?? '')) && lang.loaded === true, lang);
  await openDock('habitat');
  await sleep(500);
  const card = await page.evaluate(() => {
    const card = document.querySelector('#pb-ui [data-world-status]');
    const rows = {};
    for (const el of card.querySelectorAll('[data-world-metric]')) rows[el.dataset.worldMetric] = { label: el.querySelector('dt')?.textContent ?? '', value: el.querySelector('dd')?.textContent ?? '' };
    const overflow = [...card.querySelectorAll('dt,dd,small,button,b')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => ({ text: el.textContent, sw: el.scrollWidth, cw: el.clientWidth }));
    return { rows, guidance: card.querySelector('[data-world-guidance]')?.textContent ?? '', overflow, text: card.innerText };
  });
  report.observations.statusCardThai = card;
  check('Thai world status shows all six translated counters and a complete Thai guidance sentence', /[\u0e00-\u0e7f]/.test(card.rows.unlocked.label) && /[\u0e00-\u0e7f]/.test(card.rows.occupied.label) && /[\u0e00-\u0e7f]/.test(card.rows.empty.label) && /[\u0e00-\u0e7f]/.test(card.rows.available.label) && /[\u0e00-\u0e7f]/.test(card.rows.active.label) && /[\u0e00-\u0e7f]/.test(card.rows.next.label) && card.rows.active.value === '0 / 3' && /[\u0e00-\u0e7f]/.test(card.guidance) && !/\b(place|tile|monster|Expand land)\b/i.test(card.guidance), card);
  check('Thai world status card has no horizontal overflow at Standard 640×600', card.overflow.length === 0, card.overflow);
  await shot('th-01-world-status-standard-640x600.png');
  // Open first inventory tile and choose Place while the nine starter slots are full → Thai full-land choice dialog.
  const firstId = 'th-extra-0';
  const row = page.locator(`#pb-ui [data-owned-id="${firstId}"]`);
  if (!(await row.isVisible())) { await page.locator(`#pb-ui details:has([data-owned-id="${firstId}"]) > summary`).first().click(); await sleep(250); }
  await row.locator('[data-action="place-tile"]').click();
  await sleep(400);
  const dlg = await page.evaluate(() => {
    const d = document.querySelector('#pb-ui [data-land-dialog="full"]');
    if (!d) return null;
    const overflow = [...d.querySelectorAll('b,p,button')].filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => ({ text: el.textContent, sw: el.scrollWidth, cw: el.clientWidth }));
    return { text: d.innerText, overflow };
  });
  report.observations.fullDialogThai = dlg;
  check('Thai full-land dialog offers the real Expand Land / Replace Tile / Cancel actions with no overflow', dlg && /[\u0e00-\u0e7f]/.test(dlg.text) && /350/.test(dlg.text) && dlg.overflow.length === 0 && (await page.locator('#pb-ui [data-land-dialog="full"] [data-action]').count()) === 3, { text: dlg?.text, overflow: dlg?.overflow });
  await shot('th-02-full-land-choice-standard-640x600.png');
  check('no renderer console/page errors', report.logs.length === 0, report.logs.slice(0, 3));
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err).slice(0, 1800);
  console.error(report.error);
} finally {
  if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch { /* closing */ } await sleep(800); try { await app.close(); } catch { /* closed */ } }
  try { fs.rmSync(stage, { recursive: true, force: true }); } catch { /* temporary */ }
}
report.passed = !report.error && report.checks.length > 0 && report.checks.every((c) => c.ok);
let serialized = JSON.stringify(report, null, 2);
for (const [needle, token] of [[ROOT, '%REPO%'], [os.tmpdir(), '%TEMP%'], [os.userInfo().username, '%USER%']].filter(([a]) => a && a.length > 2).sort((a, b) => b[0].length - a[0].length)) serialized = serialized.split(JSON.stringify(needle).slice(1, -1)).join(token).split(needle).join(token);
fs.writeFileSync(path.join(ROOT, 'reports', 'production', 'world-capacity', 'thai-visual.json'), `${serialized}\n`, 'utf8');
console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, failed: report.checks.filter((x) => !x.ok).map((x) => x.name), error: report.error || null }));
process.exit(report.passed ? 0 : 1);
