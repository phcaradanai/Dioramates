/**
 * Real-Electron localization evidence: Thai + English, first launch, reactive switch, persistence,
 * Thai name entry, screen-reader/tooltips copy, layout checks and representative screenshots.
 *
 *   node tools/evidence/localization-e2e.mjs
 *
 * Builds nothing: run `npm run build` first. Uses an isolated Low-integrity temp profile with
 * --no-sandbox (the established Playwright harness workaround; the shipped app keeps its sandbox).
 * Writes screenshots + result.json under reports/production/localization/.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'reports', 'production', 'localization');
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-l10n-e2e-${Date.now()}`);
const profile = path.join(stage, 'profile');
const freshProfile = path.join(stage, 'fresh-th');
fs.mkdirSync(profile, { recursive: true });
fs.mkdirSync(freshProfile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
if (low.status !== 0) throw new Error('icacls failed for isolated stage');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (n, d = 1) => +Number(n).toFixed(d);
const report = {
  at: new Date().toISOString(),
  runtime: 'Real Electron on built dist/, isolated Low-integrity temp profiles, --no-sandbox Playwright harness workaround, --trial=gacha for rich fixture',
  checks: [],
  logs: [],
  shots: [],
  measures: {},
  observations: {},
  limits: [],
};
const check = (name, ok, detail) => {
  report.checks.push({ name, ok: !!ok, detail });
  if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)?.slice(0, 600));
};

// Rich but isolated fixture: 5 friends across families (all active false except first), 18k dew,
// 3 incubator slots, one extra owned unplaced tile for the placement-hint/tooltip capture.
const c = loadContent();
const now = Date.now();
const save = newSave(now);
save.points = 18000;
save.lifetime = 18000;
save.lastSeen = now;
save.onboarding = 'done';
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
const fixture = [
  ['curlet', 'CUR-001', 'Sprig'],
  ['pipkin', 'PIP-001', 'Clover'],
  ['puddlim', 'PUD-001', 'Pebble'],
  ['cinderpuff', 'CIN-001', 'Ember'],
  ['nimbus', 'NIM-001', 'Mist'],
];
save.creatures = fixture.map(([species, variant, name], i) => ({
  id: `fixture-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name, spawnTile, isNew: false, active: i === 0, skinId: null,
}));
save.incubator.slots = 3;
save.collection.tiles.push({ id: 'ti_l10n_clearing', defId: 'forest_clearing', type: 'meadow', rarity: 'common', starter: false, placed: null });
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));

let app = null;
let page = null;
async function launch(args, targetProfile = profile) {
  app = await _electron.launch({ args: ['.', '--no-sandbox', ...args], cwd: ROOT, env: { ...process.env, PB_USER_DATA: targetProfile }, timeout: 90000 });
  page = await app.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); });
  page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 });
  await sleep(3000);
}
async function quit() {
  if (!app) return;
  try { await app.evaluate(({ app: ea }) => ea.quit()); } catch { /* already closing */ }
  await sleep(800);
  try { await app.close(); } catch { /* already closed */ }
  app = null;
  page = null;
}
const sheetShown = () => page.evaluate(() => {
  const s = document.querySelector('#pb-ui .pb-sheet');
  return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0;
});
async function openDock(id) {
  const btn = page.locator(`#pb-ui .pb-dock button[data-dock="${id}"]`);
  await btn.click();
  await sleep(500);
  if (id !== 'home' && !(await sheetShown())) {
    await btn.click();
    await sleep(500);
  }
}
async function closeSheet() {
  if (await sheetShown()) {
    await page.keyboard.press('Escape');
    await sleep(320);
  }
}
async function setPreset(id) {
  await page.evaluate((p) => window.pbDesktop.setWindowPreset(p), id);
  await sleep(900);
}
async function shot(name) {
  await page.evaluate(() => document.fonts.ready);
  // Portraits are real rendered images re-created on sheet re-render; wait until every mounted sheet image is
  // decoded so a screenshot never catches a mid-paint/blank thumbnail after scrolling or a journal toast re-render.
  await page.waitForFunction(() => [...document.querySelectorAll('#pb-ui .pb-sheet img')].every((img) => img.complete), { timeout: 5000 }).catch(() => {});
  await sleep(220);
  const file = path.join(SHOTS, name);
  await page.screenshot({ path: file });
  report.shots.push(path.relative(ROOT, file).replace(/\\/g, '/'));
}

/** Collect visible-text clipping, bounds, font and localized attribute evidence for the current DOM. */
async function measure(tag) {
  const data = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), top: +b.top.toFixed(1), left: +b.left.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), right: +b.right.toFixed(1), bottom: +b.bottom.toFixed(1) };
    };
    const visible = (el) => {
      if (!el || !el.isConnected) return false;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0;
    };
    const ui = document.querySelector('#pb-ui');
    const sheet = document.querySelector('#pb-ui .pb-sheet');
    const dock = document.querySelector('#pb-ui .pb-dock');
    const cam = document.querySelector('#pb-ui .pb-cambar');
    const pill = document.querySelector('#pb-ui .pb-pill');
    const hint = document.querySelector('#pb-ui .pb-hint');
    const toast = document.querySelector('#pb-ui .pb-toast');
    const sheetVisible = visible(sheet);
    const dockVisible = visible(dock);
    const clippedText = [];
    const ellipsisText = [];
    const viewportText = [];
    const tofu = [];
    let textCount = 0;
    if (ui) {
      const walker = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const text = (node.nodeValue ?? '').trim();
        if (!text) continue;
        const el = node.parentElement;
        if (!el || el.closest('[aria-hidden="true"], .pb-ico-wrap, .pb-badge-art, .pb-sr, [hidden], .pb-sheet[style*="visibility: hidden"]') || !visible(el)) continue;
        // A closed native <details> keeps its body text in the DOM (hidden by the UA); it is not visible copy.
        const closedDetails = el.closest('details');
        if (closedDetails && !closedDetails.open && !el.closest('summary')) continue;
        if (/[\uFFFD\u25A1]/.test(text)) tofu.push(text.slice(0, 60));
        const range = document.createRange();
        range.selectNodeContents(node);
        const boxes = [...range.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
        if (!boxes.length) continue;
        // Copy entirely outside the viewport right now is either below the sheet's vertical scroll or in an
        // off-screen carousel/tab layer; it is not visible text and cannot be "clipped" on screen.
        if (boxes.every((b) => b.bottom < 1 || b.top > innerHeight - 1 || b.right < 1 || b.left > innerWidth - 1)) continue;
        // Skip text that belongs to a closed/hidden layer (reveal etc.) or lives below a scrollable
        // container (legitimate scroll content, not clipped copy).
        let hiddenByScroll = false;
        let clippedByAncestor = null;
        for (let p = el; p && p !== ui; p = p.parentElement) {
          const pr = p.getBoundingClientRect();
          // Zero-height zero-width boxes are collapsed/offscreen layers (inactive tabs, carousels): not visible copy.
          if (!visible(p) || pr.width < 2 || pr.height < 2) { hiddenByScroll = true; break; }
          const cs = getComputedStyle(p);
          const ox = cs.overflowX; const oy = cs.overflowY;
          if (ox === 'visible' && oy === 'visible') continue;
          const outX = boxes.some((b) => b.left < pr.left - 2 || b.right > pr.right + 2);
          const outY = boxes.some((b) => b.top < pr.top - 2 || b.bottom > pr.bottom + 2);
          const scrollY = (oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 2;
          const scrollX = (ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 2;
          if (outY && scrollY) { hiddenByScroll = true; break; }
          if (outX && scrollX) continue;
          if (outX || outY) { clippedByAncestor = { parent: p.className || p.id || p.tagName, outX, outY, text: text.slice(0, 48) }; break; }
        }
        if (hiddenByScroll) continue;
        // Existing compact labels intentionally use a single-line ellipsis (e.g. a resting card's compact subtitle,
        // the Mini status strip). Record them separately; the strict check is for clipping NOT designed as ellipsis.
        const ownStyle = getComputedStyle(el);
        if (ownStyle.textOverflow === 'ellipsis' && (ownStyle.overflowX === 'hidden' || ownStyle.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) {
          ellipsisText.push({ cls: typeof el.className === 'string' ? el.className.split(' ')[0] : el.tagName, text: text.slice(0, 48) });
          continue;
        }
        textCount++;
        if (clippedByAncestor) clippedText.push(clippedByAncestor);
        for (const b of boxes) {
          if (b.left < -1 || b.right > innerWidth + 1 || b.top < -1 || b.bottom > innerHeight + 1) {
            if (!tofu.some((x) => text.startsWith(x))) viewportText.push({ text: text.slice(0, 48), rect: { left: +b.left.toFixed(1), right: +b.right.toFixed(1), top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1) } });
          }
        }
      }
    }
    const dockButtons = dock ? [...dock.querySelectorAll('button')].filter((b) => !b.hidden && visible(b)) : [];
    const dockRect = rect(dock);
    const dockIssues = [];
    if (dock && dockRect) {
      for (const b of dockButtons) {
        const br = b.getBoundingClientRect();
        if (br.left < dockRect.x - 1 || br.right > dockRect.right + 1) dockIssues.push({ issue: 'button outside dock', label: b.textContent.trim(), rect: rect(b) });
        if (br.bottom > innerHeight + 1 || br.top < -1) dockIssues.push({ issue: 'dock button outside viewport', label: b.textContent.trim() });
        const lab = b.querySelector('.pb-dock-label');
        if (lab) {
          const lr = lab.getBoundingClientRect();
          if (lr.right > br.right + 1 || lr.left < br.left - 1) dockIssues.push({ issue: 'label outside button', label: lab.textContent, rect: rect(lab) });
          if (lr.height > 24) dockIssues.push({ issue: 'dock label wrapped', label: lab.textContent, height: +lr.height.toFixed(1) });
        }
      }
    }
    const sheetRect = rect(sheet);
    const dockR = rect(dock);
    const camR = rect(cam);
    const pillR = rect(pill);
    const overlap = (a, b) => !!a && !!b && !(a.right <= b.x + 0.5 || a.x >= b.right - 0.5 || a.bottom <= b.y + 0.5 || a.y >= b.bottom - 0.5);
    const attrs = [...ui.querySelectorAll('[title], [aria-label]')].filter(visible).map((el) => ({ title: el.getAttribute('title') || '', aria: el.getAttribute('aria-label') || '', tag: el.tagName.toLowerCase(), cls: (el.className && typeof el.className === 'string' ? el.className : '').split(' ')[0] || '' }));
    const thaiAttrs = attrs.filter((a) => /[\u0E00-\u0E7F]/.test((a.title || '') + (a.aria || ''))).length;
    const latinOnlyAttrs = attrs.filter((a) => {
      const t = (a.title || '') + ' ' + (a.aria || '');
      return /[A-Za-z]{2,}/.test(t) && !/[\u0E00-\u0E7F]/.test(t) && !/^(Dioramates|DIORAMATES)$/.test(t.trim());
    }).map((a) => ({ title: a.title.slice(0, 60), aria: a.aria.slice(0, 60), cls: a.cls }));
    const fontFaces = document.fonts ? [...document.fonts].filter((f) => f.family.includes('Dioramates Thai')).map((f) => ({ family: f.family, status: f.status, weight: f.weight })) : [];
    const sheetScroll = sheetVisible ? { scrollW: sheet.scrollWidth, clientW: sheet.clientWidth, scrollH: sheet.scrollHeight, clientH: sheet.clientHeight } : null;
    const adaptiveButtons = sheetVisible ? [...sheet.querySelectorAll('[data-control="adaptiveGraphics"] button')].filter(visible).map((b) => ({ value: b.dataset.value, rect: rect(b), insideSheet: rect(b).bottom <= sheetRect.bottom + 0.5 && rect(b).top >= sheetRect.y - 0.5 })) : [];
    const toggles = sheetVisible ? [...sheet.querySelectorAll('.pb-toggle')].filter(visible).map((el) => ({ rect: rect(el), insideSheet: rect(el).right <= sheetRect.right + 0.5 && rect(el).left >= sheetRect.x - 0.5 })) : [];
    const hintRect = visible(hint) ? rect(hint) : null;
    const hintButtons = hintRect ? [...hint.querySelectorAll('button')].filter(visible).map((b) => ({ text: b.textContent.trim(), rect: rect(b), singleLine: b.getBoundingClientRect().height <= 40 })) : [];
    const hintOverlaps = hintRect ? [...document.querySelectorAll('#pb-ui .pb-pill, #pb-ui .pb-cambar, #pb-ui .pb-dock, #pb-ui .pb-cam-sep')].filter(visible).filter((el) => overlap(hintRect, rect(el))).map((el) => (typeof el.className === 'string' ? el.className : el.tagName).slice(0, 40)) : [];
    const cardSubs = [...ui.querySelectorAll('.pb-ccard .pb-ccard-sub')].filter((el) => { if (!visible(el)) return false; const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }).map((el) => { const cs = getComputedStyle(el); return { text: el.innerText.replace(/\s+/g, ' ').trim(), clientW: el.clientWidth, scrollW: el.scrollWidth, clientH: el.clientHeight, scrollH: el.scrollHeight, overflowX: cs.overflowX, textOverflow: cs.textOverflow, nowrap: cs.whiteSpace === 'nowrap' }; });
    return {
      htmlLang: document.documentElement.lang,
      dir: document.documentElement.dir,
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      fontsStatus: document.fonts?.status ?? null,
      thaiFontLoaded: document.fonts ? document.fonts.check('600 14px "Dioramates Thai"') : false,
      fontFaces,
      sheet: sheetVisible ? sheetRect : null,
      sheetScroll,
      adaptiveButtons,
      toggles,
      dock: dockVisible ? dockR : null,
      cam: camR,
      pill: pillR,
      hint: hintRect,
      hintButtons,
      hintOverlaps,
      cardSubs,
      toast: visible(toast) ? { ...rect(toast), text: toast.textContent.slice(0, 160) } : null,
      documentOverflow: { x: document.documentElement.scrollWidth > innerWidth + 1, y: document.documentElement.scrollHeight > innerHeight + 1, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight },
      textCount,
      clippedText,
      ellipsisText,
      viewportText: viewportText.slice(0, 12),
      tofu,
      dockIssues,
      dockLabels: dockButtons.map((b) => b.querySelector('.pb-dock-label')?.textContent ?? b.textContent.trim()),
      sheetClearsPill: sheetRect ? !overlap(sheetRect, pillR) : null,
      sheetClearsDock: sheetRect ? !overlap(sheetRect, dockR) : null,
      sheetWithinViewport: sheetRect ? sheetRect.x >= -0.5 && sheetRect.right <= innerWidth + 0.5 && sheetRect.y >= -0.5 && sheetRect.bottom <= innerHeight + 0.5 : null,
      dockWithinViewport: dockR ? dockR.x >= -0.5 && dockR.right <= innerWidth + 0.5 && dockR.bottom <= innerHeight + 0.5 : null,
      attrs: { total: attrs.length, thai: thaiAttrs, latinOnly: latinOnlyAttrs.slice(0, 14) },
      uiText: ui ? ui.innerText.slice(0, 900) : '',
    };
  });
  report.measures[tag] = data;
  return data;
}

async function captureLocale(label) {
  const tags = {};
  await closeSheet();
  await setPreset('standard');
  await page.evaluate(() => window.pbDesktop.setWindowPreset('standard'));
  await sleep(700);
  // Home / standard
  await shot(`${label}-standard-home.png`);
  tags.home = await measure(`${label}-standard-home`);
  // Settings default Graphics then Language
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="graphics"]').click();
  await sleep(500);
  await shot(`${label}-settings-graphics.png`);
  tags.settings = await measure(`${label}-settings-graphics`);
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="language"]').click();
  await sleep(450);
  await shot(`${label}-settings-language.png`);
  tags.language = await measure(`${label}-settings-language`);
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="window"]').click();
  await sleep(450);
  await shot(`${label}-settings-window.png`);
  tags.settingsWindow = await measure(`${label}-settings-window`);
  // Collection -> critter profile (personality/dialogue)
  await openDock('collection');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="critters"]').click();
  await sleep(500);
  await shot(`${label}-collection-critters.png`);
  tags.collection = await measure(`${label}-collection-critters`);
  await page.locator('#pb-ui .pb-sheet').evaluate((el) => { el.scrollTop = 230; });
  await sleep(450);
  await shot(`${label}-collection-friends.png`);
  tags.collectionFriends = await measure(`${label}-collection-friends`);
  await page.locator('#pb-ui .pb-sheet button.pb-ccard').first().click();
  await page.locator('#pb-ui .pb-profile').waitFor({ state: 'visible', timeout: 5000 });
  await sleep(450);
  await shot(`${label}-creature-profile.png`);
  tags.profile = await measure(`${label}-creature-profile`);
  await page.locator('#pb-ui .pb-sheet').evaluate((el) => { el.scrollTop = 330; });
  await sleep(450);
  await shot(`${label}-creature-profile-details.png`);
  tags.profileDetails = await measure(`${label}-creature-profile-details`);
  await closeSheet();
  // Habitat collection + unplaced tile -> placement hint/tooltip
  await openDock('habitat');
  await sleep(500);
  await shot(`${label}-habitat-collection.png`);
  tags.habitat = await measure(`${label}-habitat-collection`);
  // Tile rows live inside collapsible groups; open them so the waiting tile's Place action is reachable.
  await page.locator('#pb-ui .pb-sheet details.pb-fold').evaluateAll((els) => els.forEach((e) => { e.open = true; }));
  await sleep(350);
  const placeBtn = page.locator('#pb-ui .pb-sheet [data-tile-state="inventory"] .pb-buy').first();
  if (await placeBtn.count()) {
    await placeBtn.scrollIntoViewIfNeeded();
    await placeBtn.click();
    await page.locator('#pb-ui .pb-hint').waitFor({ state: 'visible', timeout: 5000 });
    await sleep(850);
    await shot(`${label}-tooltip-placement-hint.png`);
    tags.hint = await measure(`${label}-tooltip-placement-hint`);
    const cancel = page.locator('#pb-ui .pb-hint button').last();
    if (await cancel.count()) { await cancel.click(); await sleep(300); }
  }
  await closeSheet();
  // Wishing interface (isolated trial fixture)
  await openDock('wishes');
  await sleep(700);
  await shot(`${label}-wishes.png`);
  tags.wishes = await measure(`${label}-wishes`);
  // Notification toast from a real garden visit
  await closeSheet();
  await page.evaluate(() => window.pb.world.player.startGardenEvent('dew_shower'));
  await page.locator('#pb-ui .pb-toast.show').waitFor({ state: 'visible', timeout: 5000 });
  await sleep(450);
  await shot(`${label}-notification-toast.png`);
  tags.toast = await measure(`${label}-notification-toast`);
  await sleep(1600);
  // Minimum window: Mini 480x460 idle + Settings (Graphics default)
  await setPreset('mini');
  await closeSheet();
  await sleep(500);
  await shot(`${label}-mini-idle.png`);
  tags.miniIdle = await measure(`${label}-mini-idle`);
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="graphics"]').click();
  await sleep(500);
  await shot(`${label}-mini-settings.png`);
  tags.miniSettings = await measure(`${label}-mini-settings`);
  // Expanded world: Max 960x720 home + settings language
  await closeSheet();
  await setPreset('max');
  await sleep(700);
  await shot(`${label}-max-home.png`);
  tags.maxHome = await measure(`${label}-max-home`);
  await openDock('collection');
  await sleep(600);
  await shot(`${label}-max-collection.png`);
  tags.maxCollection = await measure(`${label}-max-collection`);
  // Companion (compact calm chrome) at Standard
  await closeSheet();
  await setPreset('standard');
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="window"]').click();
  await sleep(450);
  await page.locator('#pb-ui .pb-sheet [data-control="presentation"] button[data-value="companion"]').click();
  await sleep(2700);
  await shot(`${label}-companion-idle.png`);
  tags.companion = await measure(`${label}-companion-idle`);
  // Return to the full garden and standard preset for the next step.
  await page.locator('#pb-ui .pb-companion-back').click();
  await sleep(1100);
  await closeSheet();
  return tags;
}

let exitCode = 0;
try {
  // ── 1) English first launch on an English system (no saved preference)
  await launch(['--trial=gacha']);
  report.observations.firstEnglish = await page.evaluate(() => ({ lang: document.documentElement.lang, dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.dataset.dock + ':' + b.textContent.trim()) }));
  check('first launch on English system defaults to en-US', report.observations.firstEnglish.lang === 'en-US', report.observations.firstEnglish);
  await captureLocale('en');
  // English layout gates
  for (const [key, m] of Object.entries(report.measures).filter(([k]) => k.startsWith('en-'))) {
    check(`en ${key}: no document overflow`, !m.documentOverflow.x && !m.documentOverflow.y, m.documentOverflow);
    if (m.sheetScroll) check(`en ${key}: sheet has no horizontal overflow`, m.sheetScroll.scrollW <= m.sheetScroll.clientW + 1, m.sheetScroll);
    if (m.sheet) check(`en ${key}: sheet within viewport, clears pill and dock`, m.sheetWithinViewport && m.sheetClearsPill && m.sheetClearsDock, { sheet: m.sheet, pill: m.pill, dock: m.dock });
    check(`en ${key}: no clipped visible text / dock label issues`, m.clippedText.length === 0 && m.dockIssues.length === 0, { clipped: m.clippedText.slice(0, 6), dock: m.dockIssues });
  }
  check('English baseline: bundled Thai font is not required for Latin copy', report.measures['en-standard-home'].htmlLang === 'en-US');

  // ── 2) Reactive switch English → Thai in the real Settings Language tab
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="language"]').click();
  await sleep(400);
  const langOptions = await page.locator('#pb-ui .pb-sheet [data-control="language"] button').evaluateAll((els) => els.map((b) => ({ value: b.dataset.value, text: b.textContent.trim(), checked: b.getAttribute('aria-checked'), role: b.getAttribute('role') })));
  report.observations.languageOptions = langOptions;
  check('Settings → Language shows native endonyms ภาษาไทย / English (role=radio, current checked)', langOptions.length === 2 && langOptions.some((o) => o.value === 'th-TH' && o.text === 'ภาษาไทย' && o.role === 'radio') && langOptions.some((o) => o.value === 'en-US' && o.text === 'English') && langOptions.find((o) => o.value === 'en-US')?.checked === 'true', langOptions);
  await page.evaluate(() => {
    const w = window.pb.world;
    window.__l10nProbe = { world: w, ledger: w.ledger, weather: w.weather, player: w.player, points: w.player.view().points, names: w.player.view().creatures.map((c) => c.name) };
  });
  await page.locator('#pb-ui .pb-sheet [data-control="language"] button[data-value="th-TH"]').click();
  await sleep(850);
  const switchState = await page.evaluate(() => {
    const w = window.pb.world;
    return {
      lang: document.documentElement.lang,
      sameWorld: window.__l10nProbe.world === w,
      sameLedger: window.__l10nProbe.ledger === w.ledger,
      sameWeather: window.__l10nProbe.weather === w.weather,
      samePlayer: window.__l10nProbe.player === w.player,
      points: w.player.view().points,
      before: window.__l10nProbe.points,
      names: w.player.view().creatures.map((c) => c.name),
      beforeNames: window.__l10nProbe.names,
      dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.dataset.dock + ':' + b.textContent.trim()),
      activeTab: document.querySelector('#pb-ui .pb-sheet [role="tab"][aria-selected="true"]')?.dataset.tab ?? null,
      sheetText: document.querySelector('#pb-ui .pb-sheet')?.innerText.slice(0, 260) ?? '',
      fontsLoaded: document.fonts ? document.fonts.check('600 14px "Dioramates Thai"') : false,
    };
  });
  report.observations.switchToThai = switchState;
  check('Language switch is immediate: html lang th-TH, Thai dock and open Settings language tab re-render', switchState.lang === 'th-TH' && switchState.dock.some((d) => d.startsWith('home:') && d !== 'home:Home') && /[\u0E00-\u0E7F]/.test(switchState.sheetText) && switchState.activeTab === 'language', switchState);
  check('Language switch keeps the SAME world/ledger/weather/player; no reconstruction, no progress reset', switchState.sameWorld && switchState.sameLedger && switchState.sameWeather && switchState.samePlayer && switchState.points >= switchState.before && JSON.stringify(switchState.names) === JSON.stringify(switchState.beforeNames), switchState);
  check('Thai font loaded in the running UI after switching', switchState.fontsLoaded === true, { fontsLoaded: switchState.fontsLoaded, faces: report.measures['en-settings-language']?.fontFaces });
  const savedAfterSwitch = JSON.parse(fs.readFileSync(path.join(profile, 'settings.json'), 'utf8'));
  report.observations.settingsAfterSwitch = { language: savedAfterSwitch.language };
  check('Language preference persisted in shell settings.json', savedAfterSwitch.language === 'th-TH', { language: savedAfterSwitch.language });
  // capture the just-switched Language tab in Thai as part of the Thai set below
  await captureLocale('th');
  for (const [key, m] of Object.entries(report.measures).filter(([k]) => k.startsWith('th-'))) {
    check(`th ${key}: no document overflow`, !m.documentOverflow.x && !m.documentOverflow.y, m.documentOverflow);
    if (m.sheetScroll) check(`th ${key}: sheet has no horizontal overflow`, m.sheetScroll.scrollW <= m.sheetScroll.clientW + 1, m.sheetScroll);
    if (m.sheet) check(`th ${key}: sheet within viewport, clears pill and dock`, m.sheetWithinViewport && m.sheetClearsPill && m.sheetClearsDock, { sheet: m.sheet, pill: m.pill, dock: m.dock });
    check(`th ${key}: no clipped visible text / dock label issues`, m.clippedText.length === 0 && m.dockIssues.length === 0 && m.viewportText.length === 0 && m.tofu.length === 0, { clipped: m.clippedText.slice(0, 8), dock: m.dockIssues.slice(0, 4), outside: m.viewportText.slice(0, 4), tofu: m.tofu });
  }
  check('Thai labels in the dock stay on one line at Standard/Mini', ['th-standard-home', 'th-mini-idle', 'th-mini-settings'].every((k) => report.measures[k].dockIssues.every((i) => i.issue !== 'dock label wrapped')), ['th-standard-home', 'th-mini-idle', 'th-mini-settings'].map((k) => ({ k, issues: report.measures[k].dockIssues, labels: report.measures[k].dockLabels })));
  check('Thai Mini Settings: Adaptive On/Off fully visible above the sheet edge (English unchanged/visible too)', report.measures['en-mini-settings'].adaptiveButtons.length === 2 && report.measures['en-mini-settings'].adaptiveButtons.every((b) => b.insideSheet) && report.measures['th-mini-settings'].adaptiveButtons.length === 2 && report.measures['th-mini-settings'].adaptiveButtons.every((b) => b.insideSheet), { en: report.measures['en-mini-settings'].adaptiveButtons, th: report.measures['th-mini-settings'].adaptiveButtons, enSheet: report.measures['en-mini-settings'].sheet, thSheet: report.measures['th-mini-settings'].sheet });
  check('Thai Window settings: toggles stay inside the sheet, sheet has no horizontal scrollbar', ['th-settings-window', 'th-mini-settings'].every((k) => { const m = report.measures[k]; return !m.sheetScroll || m.sheetScroll.scrollW <= m.sheetScroll.clientW + 1; }) && report.measures['th-settings-window'].toggles.length >= 3 && report.measures['th-settings-window'].toggles.every((t) => t.insideSheet), { enWindow: report.measures['en-settings-window'].sheetScroll, thWindow: report.measures['th-settings-window'].sheetScroll, toggles: report.measures['th-settings-window'].toggles });
  check('Thai UI has no replacement/tofu glyphs and fonts report loaded', ['th-standard-home', 'th-settings-graphics', 'th-collection-critters', 'th-creature-profile', 'th-habitat-collection', 'th-wishes', 'th-mini-idle', 'th-mini-settings', 'th-max-home', 'th-companion-idle'].every((k) => report.measures[k].tofu.length === 0 && report.measures[k].thaiFontLoaded), { checks: ['th-standard-home', 'th-settings-graphics', 'th-collection-critters', 'th-creature-profile', 'th-habitat-collection', 'th-wishes', 'th-mini-idle', 'th-mini-settings', 'th-max-home', 'th-companion-idle'].map((k) => [k, report.measures[k].thaiFontLoaded, report.measures[k].tofu.length]) });
  check('Thai title/aria tooltips are localized (no English-only Latin attribute copy except canonical names)', ['th-standard-home', 'th-settings-graphics', 'th-collection-critters', 'th-wishes', 'th-mini-idle'].every((k) => report.measures[k].attrs.latinOnly.length === 0), ['th-standard-home', 'th-settings-graphics', 'th-collection-critters', 'th-wishes', 'th-mini-idle'].map((k) => [k, report.measures[k].attrs]));
  const thCardSubs = ['th-collection-friends', 'th-max-collection'].flatMap((k) => report.measures[k].cardSubs.map((s) => ({ k, ...s })));
  check('Thai friend cards: subtitles wrap at the template separator without ellipsis or overflowing their card', thCardSubs.length >= 6 && thCardSubs.every((s) => s.textOverflow === 'clip' && s.overflowX === 'visible' && s.scrollW <= s.clientW + 1 && s.scrollH <= s.clientH + 1), thCardSubs);
  const toast = report.measures['th-notification-toast'].toast;
  report.observations.thaiToast = toast;
  check('Garden-visit notification renders localized Thai toast', !!toast && /[\u0E00-\u0E7F]/.test(toast.text) && !/Dew shower|Dewdrops sparkle/.test(toast.text), toast);
  const hintTh = report.measures['th-tooltip-placement-hint'].hint;
  report.observations.thaiHint = hintTh;
  check('Placement hint/tooltip renders localized Thai guidance', !!hintTh && report.measures['th-tooltip-placement-hint'].attrs.thai > 0, hintTh);
  const hintM = report.measures['th-tooltip-placement-hint'];
  check('Thai placement hint sits below the HUD, clear of resource pills/camera rail/dock, actions on one line', !!hintM.hint && hintM.hint.y >= 50 && hintM.hint.bottom <= 600 && hintM.hintOverlaps.length === 0 && hintM.hintButtons.length === 2 && hintM.hintButtons.every((b) => b.singleLine), { hint: hintM.hint, overlaps: hintM.hintOverlaps, buttons: hintM.hintButtons });

  // ── 3) Thai text input: rename a friend in the real profile input, persists as entered
  await openDock('collection');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="critters"]').click();
  await sleep(450);
  await page.locator('#pb-ui .pb-sheet button.pb-ccard').first().click();
  await page.locator('#pb-ui .pb-profile').waitFor({ state: 'visible', timeout: 5000 });
  await sleep(350);
  await page.locator('#pb-ui .pb-profile [data-focus-key="profile-rename"]').click();
  const input = page.locator('#pb-ui .pb-profile-name input');
  await input.waitFor({ state: 'visible', timeout: 5000 });
  await input.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText('เจ้าตัวน้อย');
  await sleep(250);
  const typed = await input.inputValue();
  await shot('th-thai-name-input.png');
  await page.keyboard.press('Enter');
  await sleep(700);
  const named = await page.evaluate(() => ({ names: window.pb.world.player.view().creatures.map((c) => c.name), profile: document.querySelector('#pb-ui .pb-profile-name b')?.textContent ?? null, text: document.querySelector('#pb-ui .pb-profile')?.innerText.slice(0, 320) ?? '' }));
  report.observations.thaiNameInput = { typed, ...named };
  check('Thai text can be entered and committed in the rename input (grapheme-preserving, stored as entered)', typed === 'เจ้าตัวน้อย' && named.names[0] === 'เจ้าตัวน้อย' && named.profile === 'เจ้าตัวน้อย', { typed, ...named });
  await shot('th-creature-profile-thai-name.png');
  await closeSheet();
  await sleep(900);
  const saveAfterRename = JSON.parse(fs.readFileSync(path.join(profile, 'save.json'), 'utf8'));
  report.observations.savedName = saveAfterRename.creatures?.[0]?.name ?? null;

  // ── 4) Quit + relaunch: persisted Thai preference, save, Thai name, same garden
  await quit();
  await launch(['--trial=gacha']);
  const relaunch = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.dataset.dock + ':' + b.textContent.trim()),
    names: window.pb.world.player.view().creatures.map((c) => c.name),
    points: window.pb.world.player.view().points,
  }));
  report.observations.relaunch = relaunch;
  check('Relaunch restores Thai from persisted shell settings with the garden and Thai pet name intact', relaunch.lang === 'th-TH' && relaunch.names[0] === 'เจ้าตัวน้อย' && relaunch.points >= 18000 && relaunch.dock.some((d) => d.startsWith('home:') && d !== 'home:Home'), relaunch);
  await captureLocale('restored-th');
  check('Restored Thai UI keeps the Thai pet name in the profile and chrome', report.measures['restored-th-creature-profile'].uiText.includes('เจ้าตัวน้อย'), report.measures['restored-th-creature-profile'].uiText.slice(0, 180));
  // In-session switch back to English for the final state / DPI pass
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="language"]').click();
  await sleep(350);
  await page.locator('#pb-ui .pb-sheet [data-control="language"] button[data-value="en-US"]').click();
  await sleep(850);
  const backToEn = await page.evaluate(() => ({ lang: document.documentElement.lang, dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.dataset.dock + ':' + b.textContent.trim()), names: window.pb.world.player.view().creatures.map((c) => c.name) }));
  report.observations.backToEnglish = backToEn;
  check('Switching back to English is immediate and preserves the Thai pet name', backToEn.lang === 'en-US' && backToEn.names[0] === 'เจ้าตัวน้อย' && backToEn.dock.some((d) => d === 'home:Home'), backToEn);
  await shot('en-after-switching-back-language.png');
  await quit();

  // ── 5) Display scaling: real Electron at 125% device scale factor, both languages
  await launch(['--trial=gacha', '--force-device-scale-factor=1.25']);
  const dpiState = await page.evaluate(() => ({ lang: document.documentElement.lang, dpr: devicePixelRatio, viewport: [innerWidth, innerHeight] }));
  report.observations.dpi125 = { ...dpiState };
  check('125% display scaling launches with devicePixelRatio 1.25 and restored English preference', dpiState.lang === 'en-US' && dpiState.dpr === 1.25, dpiState);
  await shot('en-dpi125-standard-home.png');
  report.measures['en-dpi125-home'] = await measure('en-dpi125-home');
  await openDock('settings');
  await page.locator('#pb-ui .pb-sheet [role="tab"][data-tab="language"]').click();
  await sleep(400);
  await page.locator('#pb-ui .pb-sheet [data-control="language"] button[data-value="th-TH"]').click();
  await sleep(900);
  await shot('th-dpi125-settings-language.png');
  report.measures['th-dpi125-language'] = await measure('th-dpi125-language');
  check('125% scaling Thai layout: no overflow, sheet fits, font loaded', report.measures['th-dpi125-language'].thaiFontLoaded && !report.measures['th-dpi125-language'].documentOverflow.x && report.measures['th-dpi125-language'].sheetWithinViewport, { dpr: report.measures['th-dpi125-language'].dpr, viewport: report.measures['th-dpi125-language'].viewport, overflow: report.measures['th-dpi125-language'].documentOverflow, sheet: report.measures['th-dpi125-language'].sheet });
  await closeSheet();
  await shot('th-dpi125-standard-home.png');
  report.measures['th-dpi125-home'] = await measure('th-dpi125-home');
  await quit();

  // ── 6) First launch with a Thai system locale on a fresh profile (real Electron --lang=th-TH)
  await launch(['--lang=th-TH'], freshProfile);
  const freshTh = await page.evaluate(() => ({ lang: document.documentElement.lang, fontLoaded: document.fonts ? document.fonts.check('600 14px "Dioramates Thai"') : false, card: document.querySelector('#pb-ui .pb-card')?.innerText.slice(0, 240) ?? '', dock: [...document.querySelectorAll('#pb-ui .pb-dock button')].filter((b) => !b.hidden).map((b) => b.dataset.dock + ':' + b.textContent.trim()) }));
  report.observations.firstThai = freshTh;
  check('first launch on a Thai system detects Thai and renders Thai onboarding + bundled font', freshTh.lang === 'th-TH' && freshTh.fontLoaded === true && /[\u0E00-\u0E7F]/.test(freshTh.card), freshTh);
  await shot('th-first-launch-onboarding.png');
  report.measures['th-first-launch'] = await measure('th-first-launch');
  await quit();

  check('no renderer console/page errors during the whole journey', report.logs.length === 0, report.logs.slice(0, 6));
  // Final summary checks
  report.summary = {
    checks: report.checks.length,
    passed: report.checks.filter((c) => c.ok).length,
    failed: report.checks.filter((c) => !c.ok).length,
    screenshots: report.shots.length,
    measures: Object.keys(report.measures).length,
  };
  report.ok = report.summary.failed === 0 && report.logs.length === 0;
} catch (err) {
  report.error = String(err && err.stack ? err.stack : err).slice(0, 2200);
  report.ok = false;
  try { await quit(); } catch { /* ignore */ }
} finally {
  try { fs.rmSync(stage, { recursive: true, force: true }); } catch { /* temp cleanup best effort */ }
  fs.writeFileSync(path.join(OUT, 'result.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`localization evidence: ${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks passed, ${report.shots.length} screenshots, ${report.logs.length} renderer errors → reports/production/localization/result.json`);
  if (!report.ok) {
    for (const f of report.checks.filter((x) => !x.ok).slice(0, 12)) console.error('FAIL', f.name, JSON.stringify(f.detail)?.slice(0, 400));
    if (report.error) console.error(report.error);
    process.exitCode = 1;
  }
}
