/**
 * Real-player end-to-end playtest of the PACKAGED desktop app (release/win-unpacked/Pocket Biomes.exe).
 *
 * Drives only the real DOM overlay (dock, panels, onboarding cards, hatch reveal, placement markers)
 * — no debug menus, no dev server — against a temp userData dir (PB_USER_DATA env override in
 * electron/main.cjs) so every run starts from a truly fresh save. Time-gated progression that would
 * take hours is exercised the honest way the game itself supports: closing the app and reopening with
 * an older `lastSeen` in save.json (offline accrual), never by mutating live state.
 *
 * Run: npm run e2e:playtest   (exit 0 = every step PASS)
 * Artifacts: reports/mvp/collection-playtest/NN-*.png screenshots + summary.json
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXE = path.join(ROOT, 'release', 'win-unpacked', 'Pocket Biomes.exe');
const OUT = path.join(ROOT, 'reports', 'mvp', 'collection-playtest');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── harness
const results = [];
let shotN = 0;
const logs = { consoleErrors: [], consoleWarnings: 0, pageErrors: [], shellLines: [] };

async function shot(page, name) {
  shotN += 1;
  const file = path.join(OUT, `${String(shotN).padStart(2, '0')}-${name}.png`);
  await page.screenshot({ path: file });
  return path.relative(ROOT, file);
}

async function step(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ step: name, ok: true, detail: detail ?? '', ms: Date.now() - t0 });
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    const msg = String(e?.message ?? e).split('\n')[0];
    results.push({ step: name, ok: false, detail: msg, ms: Date.now() - t0 });
    console.log(`FAIL ${name} — ${msg}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// ── app lifecycle
const USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-playtest-'));
const saveFile = () => path.join(USER_DATA, 'save.json');
const readSave = () => JSON.parse(fs.readFileSync(saveFile(), 'utf8'));
function writeSave(s) {
  fs.writeFileSync(saveFile(), JSON.stringify(s, null, 2));
}
async function waitForSave(pred, timeoutMs, what) {
  const t0 = Date.now();
  for (;;) {
    try {
      const s = readSave();
      if (pred(s)) return s;
    } catch { /* not written yet */ }
    assert(Date.now() - t0 < timeoutMs, `timeout (${timeoutMs} ms) waiting for save.json: ${what}`);
    await sleep(400);
  }
}

/** Launch the packaged exe against the shared temp userData dir; wires console/error capture. */
async function launchApp() {
  const a = await _electron.launch({
    executablePath: EXE,
    args: [],
    env: { ...process.env, PB_USER_DATA: USER_DATA },
    timeout: 90_000,
  });
  try {
    a.process().stdout?.on('data', (d) => logs.shellLines.push(String(d)));
    a.process().stderr?.on('data', (d) => logs.shellLines.push(String(d)));
  } catch { /* stdio not piped; not fatal */ }
  const p = await a.firstWindow();
  p.on('console', (msg) => {
    if (msg.type() === 'error') logs.consoleErrors.push(msg.text().slice(0, 300));
    else if (msg.type() === 'warning') logs.consoleWarnings += 1;
  });
  p.on('pageerror', (err) => logs.pageErrors.push(String(err).slice(0, 300)));
  await p.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90_000 });
  return { a, p };
}

/** Graceful quit: app.quit() (fires beforeunload persist), wait for process exit, hard fallback. */
async function quitApp(a) {
  const closed = new Promise((res) => a.once('close', res));
  try {
    await a.evaluate(({ app: ea }) => ea.quit());
  } catch { /* already gone */ }
  const done = await Promise.race([closed.then(() => true), sleep(10_000).then(() => false)]);
  if (!done) {
    try { await a.close(); } catch { /* force */ }
  }
  await sleep(1200); // single-instance lock release
}

// ── overlay helpers (DOM only, no app hooks beyond the existing window.pb handle)
const dockBtn = (page, label) => page.locator('#pb-ui .pb-dock').getByRole('button', { name: label, exact: true });
async function openPanel(page, label) {
  await dockBtn(page, label).click();
  await page.locator('#pb-ui .pb-sheet h3').first().waitFor({ state: 'visible', timeout: 10_000 });
}
async function closePanel(page, label) {
  await dockBtn(page, label).click();
  // the sheet keeps its content after closing; the honest signal is display:none + dock button unpressed
  await page.waitForFunction(
    (lbl) => {
      const b = document.querySelector('#pb-ui .pb-dock button[aria-label="' + lbl + '"]');
      const sheet = document.querySelector('#pb-ui .pb-sheet');
      return b?.getAttribute('aria-pressed') === 'false' && !!sheet && getComputedStyle(sheet).display === 'none';
    },
    label,
    { timeout: 10_000 },
  );
}
const pillPoints = async (page) => Number((await page.locator('#pb-ui .pb-pill b').innerText()).replace(/[^\d]/g, ''));
const liveView = (page) => page.evaluate(() => {
  const w = window.pb.world;
  const v = w.player.view();
  return {
    creatures: v.creatures.length,
    roster: v.creatures,
    inventory: v.inventory,
    capacity: v.capacity,
    liveAgents: w.agents.length,
    creatureNames: v.creatures.map((c) => c.name),
    placedTiles: w.resolvedTiles.length,
    unplacedTiles: v.unplacedTiles.length,
    points: v.points,
    onboarding: v.onboarding,
    sound: v.settings.sound,
    rate: v.ratePerMinute,
  };
});

fs.mkdirSync(OUT, { recursive: true });
const perf = { samples: [] };

// ═════════════════════════════════════════════ run
let app = null;
let page = null;
let pointsBeforeOffline = 0;

await step('01 launch packaged app on a fresh temp userData', async () => {
  assert(fs.existsSync(EXE), `exe missing: ${EXE}`);
  ({ a: app, p: page } = await launchApp());
  const info = await app.evaluate(({ app: ea, BrowserWindow }) => ({
    packaged: ea.isPackaged,
    version: ea.getVersion(),
    resourcesPath: process.resourcesPath,
    bounds: BrowserWindow.getAllWindows()[0].getBounds(),
    url: BrowserWindow.getAllWindows()[0].webContents.getURL(),
  }));
  assert(info.packaged === true, 'app.isPackaged is false — not the packaged build');
  assert(
    fs.existsSync(path.join(info.resourcesPath, 'content', 'collection.json')),
    `resources/content missing at ${info.resourcesPath}`,
  );
  assert(info.url.startsWith('pb://app/'), `page url is ${info.url}, expected the pb:// app protocol`);
  assert(info.bounds.width === 460 && info.bounds.height === 430, `window is ${info.bounds.width}x${info.bounds.height}, expected 460x430`);
  const shotPath = await shot(page, 'launch');
  return `v${info.version}, packaged, content from resources/content, window ${info.bounds.width}x${info.bounds.height}; ${shotPath}`;
});

await step('02 onboarding: welcome card → free egg → incubator', async () => {
  const card = page.locator('#pb-ui .pb-card');
  await card.getByRole('heading').waitFor({ timeout: 15_000 });
  const t1 = await card.locator('h3').innerText();
  assert(t1.includes('A tiny world in your corner'), `first card is "${t1}"`);
  await shot(page, 'onboarding-welcome');
  await card.getByRole('button', { name: 'Start with a free egg' }).click();
  const t2 = await card.locator('h3').innerText();
  assert(t2.includes('Your first egg'), `second card is "${t2}"`);
  await shot(page, 'onboarding-first-egg');
  await card.getByRole('button', { name: 'Take the egg' }).click();
  const t3 = await card.locator('h3').innerText();
  assert(t3.includes('incubating'), `third card is "${t3}"`);
  await card.getByRole('button', { name: 'Open the incubator' }).click();
  const h = await page.locator('#pb-ui .pb-sheet h3').innerText();
  assert(h.includes('Incubator'), `sheet header is "${h}"`);
  await shot(page, 'incubator-hatching');
  return `cards: "${t1}" → "${t2}" → "${t3}"; incubator open (${h})`;
});

await step('03 hatch the free egg (~20 s) → reveal → name the creature', async () => {
  const hatch = page.getByRole('button', { name: 'Tap to hatch', exact: true });
  await hatch.waitFor({ state: 'visible', timeout: 90_000 });
  await shot(page, 'egg-ready');
  await hatch.click();
  const hello = page.getByRole('button', { name: 'Say hello', exact: true });
  await hello.waitFor({ state: 'visible', timeout: 20_000 });
  await shot(page, 'hatch-reveal');
  await hello.click();
  const input = page.getByLabel('Name your critter');
  await input.waitFor({ state: 'visible', timeout: 10_000 });
  await input.fill('Mossy');
  await page.getByRole('button', { name: 'That is their name!' }).click();
  await page.locator('#pb-ui .pb-toast').filter({ hasText: 'Mossy' }).waitFor({ timeout: 10_000 });
  const t = await page.locator('#pb-ui .pb-card h3').innerText();
  assert(t.includes('Dew well spent'), `after naming, card is "${t}" (onboarding should move to spend)`);
  await shot(page, 'creature-named');
  const v = await liveView(page);
  assert(v.creatures === 1, `live creatures=${v.creatures}`);
  return `creature #1 named "Mossy", onboarding step "${v.onboarding}"`;
});

await step('04 Collection shows the discovery; panel closes cleanly', async () => {
  await openPanel(page, 'Collection');
  const h = await page.locator('#pb-ui .pb-sheet h3').innerText();
  await page.locator('[data-creature-id]', { hasText: 'Mossy' }).waitFor();
  assert(h.includes('1/3 active'), `collection header is "${h}"`);
  const v = await liveView(page);
  assert(v.placedTiles === 9 && v.capacity.tiles === 9, 'starter is not nine active tiles');
  await shot(page, 'collection');
  await closePanel(page, 'Collection');
  return '9 starter tiles, Mossy awake in 1 of 3 slots';
});

await step('05 dew accrues in real time (bounded), then offline progression via lastSeen', async () => {
  const p0 = await pillPoints(page);
  const t0 = Date.now();
  let p1 = p0;
  while (p1 <= p0 && Date.now() - t0 < 120_000) {
    await sleep(3000);
    p1 = await pillPoints(page);
  }
  assert(p1 > p0, `points did not move in ${(Date.now() - t0) / 1000}s (${p0} → ${p1})`);
  const rate = await page.locator('#pb-ui .pb-pill small').innerText();
  await shot(page, 'dew-accruing');
  // a bought egg (40) needs minutes at ~10/min: exercise the real offline path instead of waiting hours
  const s = await waitForSave((x) => x.creatures?.length === 1, 30_000, 'creature #1 persisted');
  pointsBeforeOffline = Math.floor(s.points);
  await quitApp(app);
  const HOURS = 4; // under the 8 h cap, so the full window is paid
  s.lastSeen = Date.now() - HOURS * 3600_000;
  writeSave(s);
  ({ a: app, p: page } = await launchApp());
  // catchUp() shows both a HUD toast and an overlay toast; their text stays in the DOM after fading
  await page.waitForFunction(
    () =>
      /Welcome back/.test(document.querySelector('#toast')?.textContent ?? '') ||
      /Welcome back/.test(document.querySelector('.pb-toast')?.textContent ?? ''),
    undefined,
    { timeout: 20_000 },
  );
  await shot(page, 'offline-return');
  const p2 = await pillPoints(page);
  const grant = p2 - pointsBeforeOffline;
  const rateNum = Number(rate.replace(/[^\d.]/g, '')) || 0;
  const staticExpected = Math.floor(HOURS * 60 * rateNum * 0.5);
  assert(grant >= 100, `offline grant was only +${grant} dew`);
  assert(
    rateNum === 0 || (grant >= staticExpected * 0.5 && grant <= staticExpected * 1.35),
    `grant +${grant} dew is outside the honest range for 4 h at ${rate} (mood/sleep only scales 0.6–1.25)`,
  );
  const hudText = (await page.locator('#toast').innerText()) + (await page.locator('.pb-toast').innerText().catch(() => ''));
  const toastGrant = Number((/\+(\d+) dew/.exec(hudText) ?? [])[1]) || 0;
  if (toastGrant) assert(Math.abs(grant - toastGrant) <= 30, `pill +${grant} vs toast +${toastGrant} dew`);
  const v = await liveView(page);
  assert(v.creatures === 1 && v.points === p2, `relaunch restored ${v.creatures} creature(s), ${v.points} dew`);
  return `+${p0}→${p1} live accrual (${rate}); offline 4 h → +${grant} dew (toast says +${toastGrant || 'n/a'}; joyless math ${staticExpected}; cap 8 h not hit)`;
});

await step('06 Shop: buy the second egg (40 dew), no double-spend, incubator-full guard', async () => {
  await openPanel(page, 'Shop');
  const row = page.locator('#pb-ui .pb-sheet .pb-row', { hasText: 'Meadow Egg' });
  const buy = row.getByRole('button', { name: / dew$/ });
  const cost = Number((await buy.innerText()).replace(/[^\d]/g, ''));
  const before = await pillPoints(page);
  await shot(page, 'shop');
  await buy.click();
  await page.locator('#pb-ui .pb-toast').filter({ hasText: 'Meadow Egg' }).waitFor({ timeout: 10_000 });
  const after = await pillPoints(page);
  assert(after === before - cost, `spent ${before - after} dew, expected exactly ${cost} (double-spend check)`);
  assert(after >= 0, `points went negative: ${after}`);
  await shot(page, 'egg-bought');
  // the incubator has 1 slot, so the egg must now be locked, not sellable again
  const locked = await row.locator('small').filter({ hasText: 'incubator is full' }).count();
  assert(locked === 1, 'Meadow Egg still buyable after filling the single incubator slot');
  return `cost ${cost}, ${before} → ${after} dew, egg locked while incubator full`;
});

await step('07 paid egg matures offline, reveals and joins the roster', async () => {
  await quitApp(app);
  const s = readSave();
  assert(s.incubator.eggs.length === 1, 'paid egg was not saved');
  s.incubator.eggs[0].boughtAt -= s.incubator.eggs[0].hatchMs;
  writeSave(s);
  ({ a: app, p: page } = await launchApp());
  await openPanel(page, 'Eggs');
  const hatch = page.getByRole('button', { name: 'Tap to hatch', exact: true });
  await hatch.waitFor({ state: 'visible', timeout: 240_000 });
  await shot(page, 'egg2-ready');
  await hatch.click();
  const hello = page.getByRole('button', { name: 'Say hello', exact: true });
  await hello.waitFor({ state: 'visible', timeout: 20_000 });
  await shot(page, 'egg2-reveal');
  await hello.click();
  const v = await liveView(page);
  assert(v.creatures === 2, `live creatures=${v.creatures} after second hatch`);
  assert(v.onboarding === 'done', `onboarding is "${v.onboarding}" (no repeat cards)`);
  const cardVisible = await page.locator('#pb-ui .pb-card').isVisible();
  assert(!cardVisible, 'an onboarding card reappeared after the second hatch');
  return `2 creatures (${v.creatureNames.join(', ')}), onboarding done`;
});

const shopRow = (key) => page.locator(`[data-shop-key="${key}"]`);
const ownerRow = (id) => page.locator(`[data-owned-id="${id}"]`);
const actorRow = (id) => page.locator(`[data-creature-id="${id}"]`);
const buy = (key) => shopRow(key).getByRole('button', { name: / dew$/ }).click();

await step('08 Earned dew buys capacity and both capsule types; a duplicate stays owned', async () => {
  // More real offline income; only the disposable save's clock is changed.
  await quitApp(app);
  const s = readSave();
  s.lastSeen = Date.now() - 8 * 3600_000;
  writeSave(s);
  ({ a: app, p: page } = await launchApp());
  await openPanel(page, 'Shop');
  for (const key of ['egg:meadow_egg', 'capsule:habitat', 'capsule:style']) {
    const row = await shopRow(key).innerText();
    assert([55, 28, 12, 4, 1].every((chance) => new RegExp(`\\b${chance}%`).test(row)), `${key} odds missing: ${row}`);
  }
  let v;
  for (const [tier, tiles, creatures] of [[1, 18, 6], [2, 27, 9], [3, 36, 12]]) {
    await buy(`capacity:${tier}`);
    v = await liveView(page);
    assert(v.capacity.tiles === tiles && v.capacity.creatures === creatures && v.placedTiles === 9, `capacity ${tier} wrong or silently added tiles`);
  }
  await buy('capsule:habitat');
  let habitat = (await liveView(page)).inventory.filter((item) => !item.placed && item.kind !== 'skin');
  assert(habitat.length === 1, 'habitat reward did not become owned');
  await page.locator('[data-reward-id]').waitFor();
  await shot(page, 'habitat-reward');
  let style;
  for (let i = 0; i < 9; i++) {
    await buy('capsule:style');
    v = await liveView(page);
    style = v.inventory.find((item) => item.kind === 'skin' && item.exchangeable);
    if (style) break;
  }
  assert(style, 'nine draws from eight styles failed to retain a duplicate instance');
  await shot(page, 'style-duplicate-reward');
  await closePanel(page, 'Shop');
  return `${v.capacity.tiles}/${v.capacity.creatures}; ${habitat[0].label}; duplicate ${style.label}`;
});

await step('09 Independently use, move, exchange, and wear owned instances', async () => {
  let v = await liveView(page);
  const skin = v.inventory.find((item) => item.kind === 'skin' && item.exchangeable);
  const other = v.inventory.find((item) => item.kind === 'skin' && item.definition === skin.definition && item.id !== skin.id);
  const [first, second] = v.roster;
  await openPanel(page, 'Collection');
  await actorRow(first.id).locator('select').selectOption(skin.id);
  await actorRow(second.id).locator('select').selectOption(other.id);
  v = await liveView(page);
  assert(v.roster[0].skinId === skin.id && v.roster[1].skinId === other.id, 'two copies cannot be equipped independently');
  await actorRow(second.id).locator('select').selectOption('');
  const points = await pillPoints(page);
  await ownerRow(other.id).getByRole('button', { name: 'Exchange duplicate' }).click();
  assert(await pillPoints(page) > points, 'exchange did not pay dew');
  await actorRow(second.id).getByRole('button', { name: 'Set inactive' }).click();
  v = await liveView(page);
  assert(v.liveAgents === 1 && v.roster[1].ratePerMinute === 0 && !v.inventory.some((item) => item.id === other.id), 'inactive roster or exchange did not apply');
  await shot(page, 'owned-style-and-active-roster');
  await closePanel(page, 'Collection');
  await openPanel(page, 'Shop');
  await buy('tile:expand_meadow');
  await closePanel(page, 'Shop');
  await openPanel(page, 'Habitat');
  const tile = ownerRow('expand_meadow');
  async function placeAt(col, row) {
    await tile.getByRole('button', { name: 'Place', exact: true }).click();
    await page.getByRole('button', { name: 'List spots' }).click();
    await page.locator('.pb-sheet').getByRole('button', { name: `Place at column ${col + 1}, row ${row + 1}`, exact: true }).click();
    await tile.getByRole('button', { name: 'Pick up' }).waitFor();
  }
  await placeAt(3, 0);
  await tile.getByRole('button', { name: 'Pick up' }).click();
  await placeAt(3, 1);
  assert((await liveView(page)).placedTiles === 10, 'moving an owned tile changed the board count');
  await shot(page, 'moved-tile');
  await closePanel(page, 'Habitat');
  return 'two duplicate skins worn; one exchanged; second creature made inactive; same tile moved';
});

await step('10 Settings: toggle persists to save.json', async () => {
  await openPanel(page, 'Settings');
  const sound = page.locator('#pb-ui .pb-sheet .pb-row', { hasText: 'Sound' }).locator('button[role="switch"]');
  assert((await sound.getAttribute('aria-pressed')) === 'true', 'Sound switch is not on by default');
  await shot(page, 'settings');
  await sound.click();
  await page.waitForFunction(
    () => document.querySelector('#pb-ui .pb-sheet .pb-row [role="switch"]')?.getAttribute('aria-pressed') === 'false',
    { timeout: 10_000 },
  );
  await shot(page, 'sound-toggled');
  await closePanel(page, 'Settings');
  const s = await waitForSave((x) => x.settings?.sound === false, 15_000, 'settings.sound === false');
  return `Sound off in UI and save.json (points ${Math.floor(s.points)} dew)`;
});

await step('11 Reopen v3 and continue from the same named roster, equipment, board and currency', async () => {
  await quitApp(app);
  const s = readSave();
  assert(s.version === 3 && s.collection.tier === 3, 'v3 tier was not saved');
  const savedTile = s.collection.tiles.find((tile) => tile.id === 'expand_meadow');
  assert(savedTile?.placed?.col === 3 && savedTile?.placed?.row === 1, 'moved tile not saved');
  ({ a: app, p: page } = await launchApp());
  const v = await liveView(page);
  assert(v.liveAgents === 1 && v.roster.length === 2 && v.roster[0].name === 'Mossy' && v.roster[0].skinId === s.creatures[0].skinId && !!v.roster[0].skinId, 'roster/equipment did not reload');
  assert(v.placedTiles === 10 && v.points >= Math.floor(s.points) && !v.sound && v.onboarding === 'done', 'placement, currency, sound or onboarding did not reload');
  await shot(page, 'restored-collection');
  return `${v.placedTiles} tiles; ${v.points} dew; ${v.roster[0].skinId} equipped`;
});

await step('12 corrupt save.json: app boots fresh, keeps a backup, no crash', async () => {
  await quitApp(app);
  const garbage = '{ this is deliberately not valid json';
  fs.writeFileSync(saveFile(), garbage);
  ({ a: app, p: page } = await launchApp());
  const card = page.locator('#pb-ui .pb-card');
  await card.getByRole('heading').waitFor({ timeout: 15_000 });
  const t = await card.locator('h3').innerText();
  assert(t.includes('A tiny world in your corner'), `fresh onboarding expected, got "${t}"`);
  const backups = fs.readdirSync(USER_DATA).filter((f) => /^save\.corrupt-.*\.json$/.test(f));
  assert(backups.length >= 1, 'no save.corrupt-*.json backup created');
  assert(fs.readFileSync(path.join(USER_DATA, backups[0]), 'utf8') === garbage, 'backup does not hold the original corrupt bytes');
  await shot(page, 'corrupt-fresh-boot');
  return `backup ${backups[0]} created; fresh welcome card shown`;
});

await step('13 Max fixture: 36 resolved tiles and 12 active creatures; duplicate props placed in two slots', async () => {
  await quitApp(app);
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'collection.json')));
  const forest = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'scenes', 'forest-glade.json')));
  const { newSave } = await import('../src/core/economy.ts');
  const fixture = newSave(Date.now());
  fixture.onboarding = 'done';
  fixture.settings.quality = 'eco';
  fixture.collection.tier = 3;
  const def = catalog.tileRewards.park_lawn;
  for (let row = 0; row < 6; row++) for (let col = 0; col < 6; col++) {
    if (col < 3 && row < 3) continue;
    fixture.collection.tiles.push({ id: `park_${col}_${row}`, defId: 'park_lawn', type: def.tile, rarity: def.rarity, starter: false, placed: { col, row, level: 0 } });
  }
  fixture.collection.tiles.push({ id: 'spare_tile', defId: 'park_lawn', type: def.tile, rarity: def.rarity, starter: false, placed: null });
  for (let i = 1; i <= 13; i++)
    fixture.creatures.push({ id: `curlet-${i}`, species: 'curlet', variant: 'peach', rarity: 'common', name: `Critter ${i}`, spawnTile: i === 1 ? 'corner' : forest.tiles[(i - 2) % 9].id, active: i <= 12, skinId: null });
  const flower = catalog.objectRewards.flower_white;
  fixture.collection.objects = ['flower-a', 'flower-b'].map((id) => ({ id, defId: 'flower_white', object: flower.object, variant: flower.variant, rarity: flower.rarity, placedAt: null }));
  writeSave(fixture);
  ({ a: app, p: page } = await launchApp());
  const v = await liveView(page);
  assert(v.placedTiles === 36 && v.liveAgents === 12 && v.capacity.tiles === 36 && v.capacity.creatures === 12, `wrong fixture capacity: ${JSON.stringify(v.capacity)}, drew ${v.placedTiles}/${v.liveAgents}`);
  await openPanel(page, 'Collection');
  assert(await actorRow('curlet-13').getByRole('button', { name: 'Set active' }).isDisabled(), '13th creature was not blocked');
  await actorRow('curlet-12').getByRole('button', { name: 'Set inactive' }).click();
  await actorRow('curlet-13').getByRole('button', { name: 'Set active' }).click();
  await closePanel(page, 'Collection');
  await openPanel(page, 'Habitat');
  assert(await ownerRow('spare_tile').getByRole('button', { name: 'Place' }).isDisabled(), '37th tile was not blocked');
  await ownerRow('flower-a').locator('select').selectOption('trailhead:ne');
  await ownerRow('flower-b').locator('select').selectOption('path_east:s');
  const placed = (await liveView(page)).inventory.filter((item) => item.placedAt).map((item) => item.placedAt);
  assert(placed.length === 2 && new Set(placed).size === 2, 'duplicate decorations did not occupy distinct slots');
  await shot(page, 'duplicate-decorations');
  await closePanel(page, 'Habitat');
  return '36 tiles, 12 active, both hard caps enforced, two copies placed';
});

await step('14 Native click calls a Curlet across the Forest/Park seam', async () => {
  const goal = await page.evaluate(() => {
    const w = window.pb.world;
    const a = w.agents[0];
    const origin = w.nav.nearestWalkable(a.pos.x, a.pos.z);
    const candidates = [...w.nav.cells.values()].filter((cell) => cell.walkable && cell.tileId.startsWith('park_'))
      .sort((a, b) => Math.hypot(a.x - origin.x, a.z - origin.z) - Math.hypot(b.x - origin.x, b.z - origin.z));
    for (const cell of candidates) {
      if (Math.hypot(cell.x - origin.x, cell.z - origin.z) < 0.75) continue;
      const ndc = a.pos.clone().set(cell.x, cell.y, cell.z).project(w.camera);
      const x = (ndc.x + 1) * innerWidth / 2;
      const y = (1 - ndc.y) * innerHeight / 2;
      if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') continue;
      const hit = w.pick(ndc.x, ndc.y);
      if (hit.kind !== 'tile' || !w.nav.cellAt(hit.point.x, hit.point.z)?.tileId.startsWith('park_')) continue;
      const route = w.nav.findPath(origin, cell);
      if (route?.length) return { x, y, start: origin.tileId, goal: cell.tileId, cells: route.length };
    }
    return null;
  });
  assert(goal && !goal.start.startsWith('park_'), 'no visible reachable Park target from Forest');
  await page.mouse.click(goal.x, goal.y);
  await page.waitForFunction(() => {
    const w = window.pb.world;
    const a = w.agents[0];
    return w.nav.cellAt(a.pos.x, a.pos.z)?.tileId.startsWith('park_');
  }, undefined, { timeout: 18_000 });
  await shot(page, 'forest-to-park');
  return `${goal.start} → ${goal.goal}; ${goal.cells} planned cells; actual agent entered Park`;
});

await step('15 Max fixture native Eco performance and relaunch', async () => {
  for (let i = 0; i < 6; i++) {
    await page.mouse.move(30 + i * 4, 80);
    await sleep(1150);
    const stats = await page.evaluate(() => window.pbStats);
    assert(stats?.tier === 'eco' && stats.phase === 'active', `invalid sample: ${JSON.stringify(stats)}`);
    perf.samples.push(stats);
  }
  const fps = perf.samples.map((s) => s.fps).sort((a, b) => a - b);
  const median = (fps[2] + fps[3]) / 2;
  assert(median >= 22.5, `Eco median ${median} FPS below 75% of 30 FPS`);
  await shot(page, 'max-world');
  await quitApp(app);
  ({ a: app, p: page } = await launchApp());
  const v = await liveView(page);
  assert(v.placedTiles === 36 && v.liveAgents === 12 && v.roster.at(-1).active && !v.roster.at(-2).active, '36/12 or selected roster did not survive relaunch');
  assert(v.inventory.filter((item) => item.placedAt).length === 2, 'decoration instances lost their slots on relaunch');
  return `${median} median FPS; 36/12 and both object placements restored`;
});

// ── teardown & report
await quitApp(app);
const crashed = logs.shellLines.filter((l) => l.includes('renderer gone')).length;
if (crashed) {
  results.push({ step: 'renderer crash check', ok: false, detail: `${crashed} '[pb] renderer gone' line(s)` });
  console.log(`FAIL renderer crash check — ${crashed} renderer gone`);
} else {
  results.push({ step: 'renderer crash check', ok: true, detail: 'none' });
  console.log('PASS renderer crash check — none');
}
if (logs.pageErrors.length) {
  results.push({ step: 'renderer exceptions', ok: false, detail: logs.pageErrors.join(' | ') });
  console.log(`FAIL renderer exceptions — ${logs.pageErrors.join(' | ')}`);
} else {
  results.push({ step: 'renderer exceptions', ok: true, detail: 'none' });
  console.log('PASS renderer exceptions — none');
}

fs.writeFileSync(
  path.join(OUT, 'summary.json'),
  JSON.stringify(
    {
      exe: path.relative(ROOT, EXE),
      saveFixture: 'disposable temporary userData',
      at: new Date().toISOString(),
      results,
      consoleErrors: logs.consoleErrors,
      consoleWarnings: logs.consoleWarnings,
      pageErrors: logs.pageErrors,
      perf: perf.samples,
    },
    null,
    2,
  ),
);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} steps passed`);
if (logs.consoleErrors.length) {
  console.log(`console errors (${logs.consoleErrors.length}):\n  ${logs.consoleErrors.join('\n  ')}`);
  process.exitCode = 1;
}
if (failed.length) {
  console.log(`failing steps:\n  ${failed.map((f) => `${f.step}: ${f.detail}`).join('\n  ')}`);
  process.exitCode = 1;
}
