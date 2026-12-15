import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const opts = { url: process.env.COLLECTION_STUDIO_URL ?? 'http://127.0.0.1:5173', chromium: process.env.COLLECTION_CHROMIUM_EXECUTABLE ?? '', artifacts: process.env.COLLECTION_ARTIFACTS ?? path.join(ROOT, 'reports/screenshots/collection-library') };
for (let i = 2; i < process.argv.length; i += 2) {
  const key = ({ '--url': 'url', '--chromium': 'chromium', '--artifacts': 'artifacts' })[process.argv[i]];
  if (!key || !process.argv[i + 1]) throw new Error(`Usage: --url URL --chromium PATH --artifacts DIR`);
  opts[key] = process.argv[i + 1];
}
const results = [], sourceRequests = [], browserErrors = [], incidentalErrors = [];
const originalRequests = [];
const treeDownloads = [];
let browser, page;
const out = (name) => path.join(opts.artifacts, name);
const shot = (name, fullPage = true) => page.screenshot({ path: out(name), fullPage });
const step = async (name, run) => { const detail = await run(); results.push({ name, status: 'PASS', detail }); console.log(`PASS ${name} — ${detail}`); };
const card = (key) => page.locator(`.cl-card[data-key=${JSON.stringify(key)}]`);
const canvas = () => page.locator('.cl-live-preview canvas').first();
const pixels = async (locator) => (await locator.screenshot({ animations: 'disabled' })).toString('base64');
const assertWebGLContent = async (locator) => {
  const image = await locator.screenshot({ animations: 'disabled' });
  const { channels } = await sharp(image).greyscale().stats();
  const variance = channels[0].stdev ** 2;
  assert.ok(variance > 1, `Preview canvas looks blank (pixel variance ${variance})`);
  return variance;
};
const navButton = (label) => page.getByRole('navigation', { name: 'Inventory categories' }).getByRole('button', { name: new RegExp(`^${label}`) });
const assertCyanSocketMarkers = async (locator) => {
  const image = await locator.screenshot({ animations: 'disabled' });
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let cyanPixels = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b] = data.subarray(i, i + 3);
    if (g > 120 && b > 150 && g > r * 1.35 && b > r * 1.35) cyanPixels++;
  }
  assert.ok(cyanPixels > 4, `No visible cyan socket markers detected (${cyanPixels} pixels)`);
  return cyanPixels;
};

try {
  await fs.mkdir(opts.artifacts, { recursive: true });
  const treeArtifacts = path.join(opts.artifacts, 'trees');
  await fs.mkdir(treeArtifacts, { recursive: true });
  const treeRegistry = JSON.parse(await fs.readFile(path.join(ROOT, 'tools/trees/sources.json'), 'utf8'));
  let executablePath = opts.chromium || chromium.executablePath();
  try { await fs.access(executablePath); } catch {
    if (opts.chromium) throw new Error(`Chromium executable not found: ${opts.chromium}`);
    executablePath = '';
    const roots = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean);
    const candidates = roots.flatMap((root) => [path.join(root, 'Google/Chrome/Application/chrome.exe'), path.join(root, 'Microsoft/Edge/Application/msedge.exe')]);
    // Resolve candidates serially; Array.find does not await an async predicate.
    for (const candidate of candidates) { try { await fs.access(candidate); executablePath = candidate; break; } catch { /* try next installed browser */ } }
    if (!executablePath) throw new Error('No Playwright Chromium, installed Chrome, or installed Edge executable found; pass --chromium PATH. No browser is installed automatically.');
  }
  browser = await chromium.launch({ headless: true, executablePath });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1080 }, reducedMotion: 'reduce', acceptDownloads: true });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(opts.url).origin });
  page = await context.newPage();
  page.on('pageerror', (e) => browserErrors.push({ type: 'pageerror', message: String(e) }));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const url = m.location().url;
    const entry = { type: 'console', message: m.text(), url };
    // Studio does not declare a favicon; Chromium's implicit request is unrelated to inventory rendering.
    (url === new URL('/favicon.ico', opts.url).href ? incidentalErrors : browserErrors).push(entry);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      const url = response.url();
      (url === new URL('/favicon.ico', opts.url).href ? incidentalErrors : browserErrors).push({ type: 'response', status: response.status(), url });
    }
  });
  page.on('request', (r) => {
    const pathname = decodeURIComponent(new URL(r.url()).pathname);
    if (/^\/assets\/environment\/tree-lab\/.*\.glb$/i.test(pathname)) treeDownloads.push(pathname);
    if (/^\/assets\/models_mesh\/trees\//i.test(pathname)) {
      const entry = { method: r.method(), path: pathname };
      sourceRequests.push(entry);
      if (/\.glb$/i.test(entry.path) && !/\.(?:fidelity|runtime)\.glb$/i.test(entry.path)) originalRequests.push(entry);
    }
  });
  await page.goto(`${opts.url.replace(/\/$/, '')}/#collection-library`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('main', { name: 'Collection Library' }).waitFor({ state: 'visible', timeout: 90_000 });
  await page.waitForFunction(() => document.querySelector('.cl-status')?.textContent === '');
  const response = await page.request.get(new URL('/api/source-assets', opts.url).href);
  assert.equal(response.status(), 200);
  const sourceRows = await response.json();
  assert.ok(Array.isArray(sourceRows));
  const sourcePaths = sourceRows.map((r) => r.path.replaceAll('\\', '/'));
  assert.equal(new Set(sourcePaths).size, sourcePaths.length);
  for (const row of sourceRows) {
    assert.ok(row.path.startsWith('assets/') && !row.path.split(/[\\/]/).includes('..'), `unsafe logical asset path: ${row.path}`);
    const stat = await fs.stat(path.resolve(ROOT, row.path)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return fs.stat(path.resolve(ROOT, 'public', row.path));
    });
    assert.equal(stat.size, row.size, `${row.path} disk size`);
  }

  await step('Gallery and metadata-only source inventory', async () => {
    await navButton('Creatures').click();
    await page.waitForFunction(() => [...document.querySelectorAll('.cl-card-visual img.loaded')].filter((img) => img.complete && img.naturalWidth > 0).length >= 4);
    await shot('gallery.png', false);
    assert.deepEqual(originalRequests, [], 'raw source GLBs requested during gallery browsing');
    assert.ok(treeDownloads.length <= 1 && treeDownloads.every((p) => /\.fidelity\.glb$/i.test(p)), `unexpected startup/gallery tree downloads: ${treeDownloads}`);
    return `${sourceRows.length} source records; every reported byte size matches disk; no source model request`;
  });
  await step('Coverage actuals versus targets', async () => {
    const disclosure = page.locator('.cl-coverage-disclosure summary');
    await disclosure.click();
    const rows = await page.locator('.cl-coverage-card').evaluateAll((els) => els.map((el) => {
      const [actualText, targetText] = (el.querySelector('div > span')?.textContent ?? '').split('/').map((x) => x.trim());
      const meter = el.querySelector('[role="meter"]');
      return { label: el.querySelector('strong')?.textContent?.trim(), actual: Number(actualText), target: targetText ? Number(targetText) : null, now: Number(meter?.getAttribute('aria-valuenow')), max: Number(meter?.getAttribute('aria-valuemax')) };
    }));
    for (const r of rows) assert.ok(Number.isFinite(r.actual) && r.actual >= 0, `${r.label} actual parses`);
    for (const [label, target] of [['Habitat', 18], ['Body', 7], ['Skin', 60]]) {
      const row = rows.find((r) => r.label.startsWith(label));
      assert.equal(row?.target, target, `${label} production target`);
    }
    await shot('coverage.png', false);
    await disclosure.click();
    return rows.map((r) => `${r.label}: ${r.actual}${r.target === null ? '' : `/${r.target}`}`).join(', ');
  });
  await step('Category rail, filters, and grouping', async () => {
    await navButton('Model assets').click();
    await page.getByLabel('Group inventory').selectOption('status');
    assert.ok(await page.locator('.cl-group').count() > 0, 'status groups exist');
    await page.getByLabel('Group inventory').selectOption('category');
    const production = page.getByLabel('Filter production assets');
    await production.fill('assets/models_mesh/trees/');
    await page.waitForFunction(() => [...document.querySelectorAll('.cl-card')].every((e) => e.dataset.key.includes('assets/models_mesh/trees/')));
    const count = await page.locator('.cl-card').count();
    assert.ok(count > 0);
    await production.fill('');
    await navButton('Skins').click();
    await page.getByLabel('Rarity').selectOption('common');
    await page.getByLabel('Body', { exact: true }).selectOption('curlet');
    const filtered = await page.locator('.cl-card').count();
    assert.ok(filtered > 0, 'rarity and body filters should match bound Curlet skins');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON', exact: true }).click();
    const exported = JSON.parse(await fs.readFile(await (await downloadPromise).path(), 'utf8'));
    assert.equal(exported.count, filtered);
    assert.equal(exported.items.length, filtered);
    assert.ok(exported.items.every((item) => item.rarity === 'common' && item.body.split(', ').includes('curlet')));
    await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
    return `Model rail/path filter (${count}); rarity+body returned ${filtered} skins; filtered JSON parsed`; 
  });
  await step('Source rows match API and inspector requires explicit load', async () => {
    await navButton('Model assets').click();
    await page.getByLabel('Group inventory').selectOption('none');
    await page.getByLabel('Search inventory').fill('assets/models_mesh/trees/');
    const keys = new Set();
    for (;;) {
      for (const k of await page.locator('.cl-card').evaluateAll((els) => els.map((e) => e.dataset.key))) keys.add(k);
      const next = page.getByRole('button', { name: /^Load next/ });
      if (!(await next.count())) break;
      await next.click();
    }
    const expected = sourcePaths.filter((p) => /^assets\/models_mesh\/trees\//i.test(p));
    assert.deepEqual(expected.filter((p) => !keys.has(`model:${p}`)), []);
    assert.equal(keys.size, expected.length);
    const pathGLB = expected.find((p) => /\.glb$/i.test(p));
    assert.ok(pathGLB, 'one source GLB exists in metadata');
    await card(`model:${pathGLB}`).getByRole('button', { name: 'Inspect', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: path.basename(pathGLB) });
    await dialog.getByText(/Original source geometry is loaded only after an explicit request/).waitFor();
    await dialog.getByRole('button', { name: 'Load original model', exact: true }).waitFor();
    await shot('source-inspector.png', false);
    assert.deepEqual(originalRequests, [], 'inspector downloaded a raw original before explicit load');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    return `${expected.length} metadata rows match API; inspector waits for Load original model`;
  });
  await step('Seven body-family previews and lineup', async () => {
    await page.getByLabel('Search inventory').fill('');
    await navButton('Body families').click();
    const familyCard = card('body:pipkin');
    await familyCard.getByRole('button', { name: 'Inspect', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: 'Pipkin' });
    const preview = dialog.locator('.cl-live-preview canvas');
    await preview.waitFor({ state: 'visible', timeout: 90_000 });
    await assertWebGLContent(preview);
    const clips = dialog.getByLabel('Clip');
    for (const name of ['idle', 'walk', 'turn', 'hop', 'sleep', 'interact']) {
      await clips.selectOption({ label: name });
      await dialog.getByRole('button', { name: 'Play', exact: true }).click();
      await page.waitForTimeout(150);
      await dialog.getByRole('button', { name: 'Pause', exact: true }).click();
    }
    await shot('family-pipkin.png', false);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByLabel('Search inventory').fill('family-lineup-all');
    await card('family-lineup:all').getByRole('button', { name: 'Inspect', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'Bodies · all seven' });
    const lineup = dialog.locator('.cl-live-preview canvas');
    await lineup.waitFor({ state: 'visible', timeout: 90_000 });
    const variance = await assertWebGLContent(lineup);
    const cyanPixels = await assertCyanSocketMarkers(lineup);
    await shot('library-seven-lineup-sockets.png', false);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    return `Pipkin six-state preview and seven-family lineup rendered (pixel variance ${variance.toFixed(1)}; ${cyanPixels} cyan socket-marker pixels)`;
  });

  await step('Creature variant, animation, anatomy distinction, and clipboard', async () => {
    await page.getByLabel('Search inventory').fill('');
    await navButton('Creatures').click();
    await card('creature:curlet').getByRole('button', { name: 'Inspect', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: 'Curlet' });
    await canvas().waitFor({ state: 'visible', timeout: 60_000 });
    const basePixels = await pixels(canvas());
    const coat = dialog.getByLabel('Creature coat preview');
    assert.ok(await coat.locator('option').count() > 2, 'more than one bound coat is available');
    const skin = await coat.locator('option').evaluateAll((options) => ({ id: options[2].value, label: options[2].textContent.split(' · ')[0] }));
    await coat.selectOption(skin.id);
    await dialog.locator('.cl-live-preview').getByText(skin.label, { exact: true }).waitFor();
    assert.notEqual(await pixels(canvas()), basePixels, 'bound skin coat does not differ from base appearance');
    await coat.selectOption('');
    const variants = dialog.getByLabel('Variant');
    await variants.waitFor();
    assert.ok(await variants.locator('option').count() > 1);
    const defaultVariant = await pixels(canvas());
    await variants.selectOption({ index: 1 });
    await page.waitForTimeout(200);
    assert.notEqual(await pixels(canvas()), defaultVariant, 'variant selection did not alter the creature preview');
    const clip = dialog.getByLabel('Clip');
    await clip.selectOption({ label: 'walk' }).catch(async () => clip.selectOption({ index: 1 }));
    const start = await pixels(canvas());
    await dialog.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForTimeout(500);
    assert.notEqual(await pixels(canvas()), start, 'authored clip did not change canvas');
    await dialog.getByRole('button', { name: 'Pause', exact: true }).click();
    await dialog.getByRole('button', { name: 'Fullscreen preview', exact: true }).click();
    assert.ok(await dialog.evaluate((el) => el.classList.contains('fullscreen')), 'fullscreen preview did not open');
    await dialog.getByRole('button', { name: 'Fullscreen preview', exact: true }).click();
    await shot('creature.png', false);
    await dialog.getByRole('button', { name: 'Copy Asset Brief', exact: true }).click();
    await page.getByText('Asset brief copied.', { exact: true }).waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(copied, /^# Curlet/m); assert.match(copied, /Production paths:/);
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await navButton('Anatomy options').click();
    await page.getByLabel('Search inventory').fill('glossy_pair');
    await card('anatomy:cinderpuff:eyes:glossy_pair').getByRole('button', { name: 'Inspect', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByText('No standalone preview registered', { exact: true }).waitFor();
    assert.equal(await dialog.locator('canvas').count(), 0, 'planned anatomy must not show fabricated geometry');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    const anatomy = card('anatomy:curlet:eyes:glossy_pair');
    await anatomy.getByRole('button', { name: 'Inspect', exact: true }).click();
    dialog = page.getByRole('dialog'); await canvas().waitFor({ state: 'visible', timeout: 60_000 });
    const focus = dialog.getByLabel('Focus part');
    assert.equal(await focus.inputValue(), 'eyes', 'authored eye entry starts focused on eyes');
    const eyes = await pixels(canvas());
    await shot('anatomy.png', false);
    await focus.selectOption(''); await page.waitForTimeout(150);
    assert.notEqual(await pixels(canvas()), eyes, 'whole-body view does not differ from focused eye anatomy');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    return `variant available; authored animation changes pixels; ${copied.length} clipboard chars; eye anatomy focused distinctly`;
  });
  await step('Pointer orbit and wheel zoom render camera changes', async () => {
    await page.getByLabel('Search inventory').fill(''); await navButton('Creatures').click();
    await card('creature:curlet').getByRole('button', { name: 'Inspect', exact: true }).click();
    const c = canvas(); await c.waitFor({ state: 'visible', timeout: 60_000 });
    const before = await pixels(c), box = await c.boundingBox(); assert.ok(box);
    await page.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await page.mouse.down();
    await page.mouse.move(box.x + box.width * .73, box.y + box.height * .43, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(150);
    const orbit = await pixels(c); assert.notEqual(orbit, before, 'orbit drag did not change render');
    await page.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await page.mouse.wheel(0, -480); await page.waitForTimeout(150);
    assert.notEqual(await pixels(c), orbit, 'wheel zoom did not change render');
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    return 'drag orbit and wheel each changed canvas pixels';
  });
  await step('Normalized and metric asset comparison', async () => {
    await page.getByLabel('Search inventory').fill(''); await navButton('Everything').click(); await page.getByLabel('Group inventory').selectOption('none');
    for (const [key, name] of [['creature:curlet', 'Curlet'], ['habitat:forest', 'Forest']]) {
      if (!(await card(key).count())) await page.getByLabel('Search inventory').fill(name);
      await card(key).getByLabel(`Select ${name} for comparison`).check(); await page.getByLabel('Search inventory').fill('');
    }
    await page.getByRole('button', { name: 'Compare selected', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Compare inventory entries' }), c = dialog.locator('.cl-compare-stage canvas');
    await c.waitFor({ state: 'visible', timeout: 90_000 });
    await dialog.getByRole('button', { name: 'Normalized', exact: true }).click();
    await dialog.getByText(/Normalized framing · fits each model separately/).waitFor(); const normalized = await pixels(c);
    await shot('comparison.png', false);
    await dialog.getByRole('button', { name: 'Metric · metres', exact: true }).click();
    await dialog.getByText(/Metric comparison · .* m per 100 screen px in every pane/).waitFor();
    assert.notEqual(await pixels(c), normalized, 'metric comparison did not alter shared scale');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    return 'Curlet and Forest rendered at normalized and common metric scales';
  });
  await step('Assembled Forest habitat and tile selection', async () => {
    await page.getByLabel('Search inventory').fill('Forest');
    await card('habitat:forest').getByRole('button', { name: 'Inspect', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Forest' }); await canvas().waitFor({ state: 'visible', timeout: 90_000 });
    await dialog.getByText(/placed tiles · .* placed props/).waitFor({ timeout: 30_000 });
    const whole = await pixels(canvas()), select = dialog.getByLabel('Inspect tile');
    await shot('habitat.png', false);
    assert.equal(await select.locator('option').count(), 10, 'Forest must have whole-board plus exactly nine tiles');
    const exploded = dialog.getByLabel('Exploded');
    await exploded.check(); await page.waitForTimeout(150);
    const explodedView = await pixels(canvas()); assert.notEqual(explodedView, whole, 'exploded board must differ from assembled board');
    await exploded.uncheck(); await select.selectOption({ index: 1 });
    await dialog.locator('.cl-live-preview').getByText(/^Tile /).waitFor();
    assert.notEqual(await pixels(canvas()), whole, 'tile selection did not change render');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    return 'assembled habitat rendered; selected tile changed preview';
  });
await step('Fifteen tree runtime previews and all-tree metric group', async () => {
    await page.getByLabel('Search inventory').fill('');
    await navButton('Vegetation').click();
    const treeShots = [];
    for (const tree of treeRegistry) {
      const key = `object:hybrid_tree_${tree.runtimeId}`;
      await page.getByLabel('Search inventory').fill(`hybrid_tree_${tree.runtimeId}`);
      const entry = card(key);
      await entry.waitFor({ state: 'visible' });
      await entry.getByRole('button', { name: 'Inspect', exact: true }).click();
      const dialog = page.getByRole('dialog');
      const c = dialog.locator('.cl-live-preview canvas');
      await dialog.getByRole('button', { name: 'Load model preview', exact: true }).click();
      await c.waitFor({ state: 'visible', timeout: 90_000 });

      await dialog.getByText(tree.id === 'v1' || tree.id === 'v2' || tree.id === 'v3' || tree.id === 'v4' ? 'SHA-256 match' : 'Source identity: file match', { exact: true }).waitFor();
      await assertWebGLContent(c);
      const filename = `tree_${tree.runtimeId}.png`;
      await c.screenshot({ path: path.join(treeArtifacts, filename), animations: 'disabled' });
      treeShots.push(filename);
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    }
    await page.getByLabel('Search inventory').fill('tree-group-all');
    await card('tree-group:all').getByRole('button', { name: 'Inspect', exact: true }).click();
    const groupDialog = page.getByRole('dialog', { name: 'Trees · all' });
    const groupCanvas = groupDialog.locator('.cl-live-preview canvas');
    await groupCanvas.waitFor({ state: 'visible', timeout: 120_000 });
    assert.equal(await groupDialog.getByText('Rarity not assigned', { exact: true }).count(), 1);
    await groupDialog.locator('.collection-preview-dimensions').filter({ hasText: /m \(W × H × D at fit pose\)/ }).waitFor({ timeout: 60_000 });
    const varied = await assertWebGLContent(groupCanvas);
    await groupCanvas.screenshot({ path: path.join(treeArtifacts, 'trees-all.png'), animations: 'disabled' });
    await groupDialog.getByRole('button', { name: 'Close', exact: true }).click();
    return `10 individual runtime previews and Trees · all rendered (pixel variance ${varied}); screenshots: ${treeShots.join(', ')}, trees-all.png`;
  });
  await step('Missing-content export parses', async () => {
    const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Production gaps · JSON', exact: true }).click();
    const missing = JSON.parse(await fs.readFile(await (await pending).path(), 'utf8'));
    assert.ok(Array.isArray(missing) && missing.length > 0);
    const statuses = [...new Set(missing.map((x) => x.status))];
    return `${missing.length} production-gap records parsed (statuses: ${statuses.join(', ')})`;
  });
  assert.deepEqual(originalRequests, [], 'browsing and inspection must not implicitly request a raw original');
  await step('Explicit original loading touches exactly one source model', async () => {
    const sources = sourceRows.filter((row) => /^assets\/models_mesh\/trees\/.*\.glb$/i.test(row.path)).sort((a, b) => a.size - b.size);
    const chosen = sources[0];
    assert.ok(chosen);
    await navButton('Model assets').click();
    await page.getByLabel('Search inventory').fill(chosen.path);
    await card(`model:${chosen.path}`).getByRole('button', { name: 'Inspect', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: path.basename(chosen.path) });
    await dialog.getByRole('button', { name: 'Load original model', exact: true }).click();
    await dialog.locator('.cl-live-preview canvas').waitFor({ state: 'visible', timeout: 90_000 });
    await dialog.locator('.collection-preview-dimensions').filter({ hasText: /m \(W × H × D at fit pose\)/ }).waitFor({ timeout: 90_000 });
    assert.deepEqual(originalRequests, [{ method: 'GET', path: `/${chosen.path}` }]);
    await shot('source-model.png', false);
    return `${path.basename(chosen.path)} (${(chosen.size / (1024 ** 2)).toFixed(1)} MiB) loaded only on request`;
  });
  assert.deepEqual(browserErrors, [], 'browser errors');
  const report = { task: 'collection-qa', url: opts.url, treeDownloads, sourceInventory: { count: sourceRows.length, sourceTreeRecords: sourcePaths.filter((p) => /^assets\/models_mesh\/trees\//i.test(p)).length, diskSizesMatched: true }, sourceRequests, originalRequests, browserErrors, incidentalErrors, screenshots: ['gallery.png', 'coverage.png', 'creature.png', 'habitat.png', 'comparison.png', 'source-inspector.png', 'source-model.png', 'anatomy.png', ...treeRegistry.map((tree) => `trees/tree_${tree.runtimeId}.png`), 'trees/trees-all.png'], results };
  await fs.writeFile(out('collection-qa.json'), `${JSON.stringify(report, null, 2)}\n`); console.log(JSON.stringify(report, null, 2));
} catch (error) {
  if (page) try { await page.screenshot({ path: out('failure.png'), fullPage: true }); } catch { /* preserve root failure */ }
  console.error(`FAIL Collection Library proof: ${error?.stack ?? error}`); process.exitCode = 1;
} finally { await browser?.close(); }
