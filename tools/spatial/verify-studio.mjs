/**
 * Runtime verification of the Studio Spatial Inspector and Scale Inspector: real page, real clicks, overlays, issue
 * selection/focus, Validate Scene, Validate All Habitats, Preview Auto-Fix, apply + Undo/Redo, live gizmo drag
 * preview, warning/error states, Scale preview/apply/reset, reference lineup and the scale inspector fields.
 *
 * node tools/spatial/verify-studio.mjs [--base=http://localhost:5173] [--out=reports/spatial-integrity/studio-runtime]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../content-io.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const base = arg('base', 'http://localhost:5173');
const outRoot = path.resolve(ROOT, arg('out', 'reports/spatial-integrity/studio-runtime'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function executable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    chromium.executablePath(),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright', 'chromium-1194', 'chrome-win', 'chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) {
    try { await fs.access(c); return c; } catch { /* next */ }
  }
  throw new Error('No Chromium/Chrome/Edge found; set CHROMIUM_PATH');
}

const report = { base, viewport: { width: 1440, height: 900 }, startedAt: new Date().toISOString(), checks: [], errors: [], screenshots: [] };
const checks = [];
function check(name, pass, detail) {
  checks.push({ name, pass: !!pass, ...(detail !== undefined ? { detail } : {}) });
  if (!pass) console.error(`FAIL ${name}:`, detail ?? '');
  else console.log(`PASS ${name}`);
}

await fs.mkdir(outRoot, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  executablePath: await executable(),
  args: process.env.PB_SWIFTSHADER
    ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const page = await browser.newPage({ viewport: report.viewport, deviceScaleFactor: 1 });
page.on('dialog', (d) => d.accept().catch(() => {}));
page.on('pageerror', (e) => report.errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });

async function shot(name, locator) {
  const file = path.join(outRoot, `${name}.png`);
  if (locator) await locator.screenshot({ path: file });
  else await page.screenshot({ path: file });
  report.screenshots.push(path.relative(ROOT, file).replaceAll('\\', '/'));
  return file;
}

async function load(id = 'sakura-retreat') {
  await page.goto(`${base}/?scene=${encodeURIComponent(id)}#scene`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction((sid) => {
    const pb = window.pb;
    return !!(pb && pb.store?.content?.scene?.meta?.id === sid && pb.world && pb.vp?.canvas);
  }, id, { timeout: 90000 });
  // Wait for the Spatial Inspector card and its initial validation, then let the scene render.
  await page.waitForFunction(() => !!document.querySelector('.sp-summary .sp-count'), null, { timeout: 30000 });
  await page.evaluate(() => new Promise((resolve) => { let n = 0; const tick = () => (++n >= 6 ? resolve() : requestAnimationFrame(tick)); requestAnimationFrame(tick); }));
}

const spCard = () => page.locator('section.card').filter({ has: page.locator('h3', { hasText: 'Spatial inspector (placement & scale)' }) }).first();
const scaleCard = () => page.locator('section.card').filter({ has: page.locator('h3', { hasText: 'World scale (metric)' }) }).first();

async function counts() {
  return page.evaluate(() => {
    const num = (sel) => Number(document.querySelector(sel)?.textContent?.match(/\d+/)?.[0] ?? NaN);
    return {
      error: num('.sp-summary .sp-count.error'),
      warning: num('.sp-summary .sp-count.warning'),
      info: num('.sp-summary .sp-count.info'),
      objects: document.querySelector('.sp-summary')?.closest('.card')?.querySelector('.kv > div b')?.textContent ?? null,
    };
  });
}
async function waitCounts(pred, timeout = 15000) {
  const start = Date.now();
  let c;
  while (Date.now() - start < timeout) {
    c = await counts();
    if (pred(c)) return c;
    await sleep(100);
  }
  throw new Error(`counts predicate not met; last=${JSON.stringify(c)}`);
}
async function selectChip(key) {
  const card = spCard();
  const details = card.locator('details').filter({ hasText: 'All placed objects' }).first();
  const open = await details.evaluate((el) => el.open);
  if (!open) await details.locator('summary').click();
  const chip = card.locator('.sp-objchip').filter({ hasText: new RegExp(`^${key.replace('.', '\\.')}$`) }).first();
  await chip.scrollIntoViewIfNeeded();
  await chip.click();
  await sleep(350);
}

try {
  await load();
  check('loaded current Studio scene', (await page.evaluate(() => window.pb.store.content.scene.meta.id)) === 'sakura-retreat');
  check('Spatial Inspector and World scale cards rendered', (await spCard().count()) === 1 && (await scaleCard().count()) === 1);

  // 1. Initial valid report + overlays.
  let c = await counts();
  check('initial loaded scene validates clean (0 errors, 0 warnings)', c.error === 0 && c.warning === 0, c);
  await spCard().scrollIntoViewIfNeeded();
  await spCard().getByRole('button', { name: 'Validate Scene' }).click();
  await sleep(250);
  c = await counts();
  check('Validate Scene reports 0 errors / 0 warnings', c.error === 0 && c.warning === 0, c);
  await shot('spatial-inspector', spCard());

  const overlayLabels = ['Ground contact', 'Footprints', 'Colliders', 'Canopy & bounds', 'Nav clearance', 'Cross-tile overlaps'];
  for (const label of overlayLabels) {
    await spCard().locator('label.check').filter({ hasText: label }).locator('input').check();
  }
  await sleep(250);
  const overlayState = await page.evaluate(() => {
    const root = window.pb.vp.spatialGroup;
    return { visible: root.visible, groups: root.children.slice(0, 6).map((g) => ({ visible: g.visible, children: g.children.length })) };
  });
  check('spatial overlays toggle visible; populated groups draw geometry', overlayState.visible && overlayState.groups.slice(0, 5).every((g) => g.visible && g.children > 0) && overlayState.groups[5].visible, overlayState);
  await page.screenshot({ path: path.join(outRoot, 'overlays.png') });
  report.screenshots.push('reports/spatial-integrity/studio-runtime/overlays.png');

  // 2. Validate All Habitats via the Studio server API path.
  await spCard().getByRole('button', { name: 'Validate All Habitats' }).click();
  await spCard().locator('.sp-habrows').waitFor({ timeout: 30000 });
  const habText = await spCard().locator('.sp-habrows').innerText();
  const habRows = await spCard().locator('.sp-habrow').count();
  const habHeader = await spCard().locator('.sp-habrows').locator('xpath=..').innerText();
  const rowTexts = await spCard().locator('.sp-habrow').allInnerTexts();
  check('Validate All Habitats checks all 7 habitats with 0 errors / 0 warnings',
    habRows === 7 && /All habitats · 7 checked · 0 errors, 0 warnings/i.test(habHeader) && rowTexts.every((t) => /0 errors · 0 warnings/.test(t)),
    { habRows, habHeader: habHeader.slice(0, 200), habText: habText.slice(0, 600) });
  await shot('validate-all-habitats', spCard());

  // 3. Click an object chip, focus/select valid object, inspect the Scale card.
  await selectChip('sakura_pavilion.c');
  const sel1 = await page.evaluate(() => window.pb.store.selection);
  check('object chip selects the placed slot', sel1?.kind === 'slot' && sel1.tile === 'sakura_pavilion' && sel1.slot === 'c', sel1);
  const validSel = await spCard().locator('.sp-sel-head').innerText();
  check('Selected object shows valid state', (await spCard().locator('.sp-sel-head.valid').count()) === 1 && (await spCard().locator('.sp-sel-head.error, .sp-sel-head.warning').count()) === 0, validSel);
  await scaleCard().scrollIntoViewIfNeeded();
  const inspText = await scaleCard().innerText();
  check('Scale Inspector shows actual/canonical W×H×D, multiplier, target range and creature reference',
    /Actual W × H × D/.test(inspText) && /Canonical size \(×1\)/.test(inspText) && /Instance multiplier/.test(inspText) && /Category target range/.test(inspText) && /Creature reference/.test(inspText),
    inspText.slice(0, 900));
  check('Scale Inspector shows declared entrance and interior clearance checks', /Entrance clearance/.test(inspText) && /pass: entrance/.test(inspText) && /Interior clearance/.test(inspText) && /pass: interior/.test(inspText), inspText.match(/Entrance clearance[^\n]*|Interior clearance[^\n]*/g));
  await shot('scale-inspector', scaleCard());

  // 4. Scale preview / apply / undo, canonical reset, reference lineup.
  const multInput = scaleCard().locator('.sp-scale-controls input[type=number]').first();
  await multInput.fill('1.2');
  await multInput.press('Tab');
  await sleep(250);
  const compareText = await scaleCard().innerText();
  check('Scale Inspector previews before/after multiplier', /After · ×1\.2/i.test(compareText) && (await scaleCard().getByRole('button', { name: /Apply ×1\.20?/i }).count()) === 1, compareText.match(/Before · ×[^\n]*|After · ×[^\n]*/gi));
  await shot('scale-preview', scaleCard());
  await scaleCard().getByRole('button', { name: /Apply ×1\.20?/i }).click();
  await sleep(400);
  const appliedScale = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.scale);
  check('Apply preview edits working scene scale (not saved)', Math.abs(appliedScale - 1.2) < 1e-6 && (await page.evaluate(() => window.pb.store.dirtyKeys().includes('scene'))), appliedScale);
  await spCard().getByRole('button', { name: 'Undo' }).click();
  await sleep(400);
  const undoneScale = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.scale ?? 1);
  check('Undo restores the placement scale', Math.abs(undoneScale - 1) < 1e-6, undoneScale);

  // Reset a non-canonical object (tree ×0.885) to canonical, then undo.
  await selectChip('sakura_grove.c');
  await scaleCard().scrollIntoViewIfNeeded();
  const resetBtn = scaleCard().getByRole('button', { name: 'Reset to canonical size' });
  check('Reset to canonical size enabled for scaled object', !(await resetBtn.isDisabled()));
  await resetBtn.click();
  await sleep(400);
  const resetScale = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_grove').slots.c.scale ?? 1);
  check('Reset to canonical sets multiplier to 1', Math.abs(resetScale - 1) < 1e-6, resetScale);
  await spCard().getByRole('button', { name: 'Undo' }).click();
  await sleep(400);
  const restoredScale = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_grove').slots.c.scale);
  check('Undo after reset restores original scale', Math.abs(restoredScale - 0.885) < 1e-6, restoredScale);

  if (!(await page.evaluate(() => window.pb.vp.scale.on))) {
    await scaleCard().getByRole('button', { name: /Scale reference/ }).first().click();
  }
  await scaleCard().locator('label.check').filter({ hasText: 'Reference lineup' }).locator('input').check();
  await sleep(500);
  const lineup = await page.evaluate(() => ({
    on: window.pb.vp.scale.on,
    option: window.pb.vp.scale.options.reference,
    visible: window.pb.vp.scale.parts.reference.visible,
    children: window.pb.vp.scale.parts.reference.children.length,
  }));
  check('Reference lineup renders creature/shelter/building/tree/decor silhouettes', lineup.on && lineup.option && lineup.visible && lineup.children >= 6, lineup);
  await page.screenshot({ path: path.join(outRoot, 'reference-lineup.png') });
  report.screenshots.push('reports/spatial-integrity/studio-runtime/reference-lineup.png');
  // Clear working edits so the next phase starts from the disk scene.
  await load();

  // 5. Error state: push the pavilion past the tile edge; auto-validation, click issue to select/focus, Auto-Fix preview/apply/undo/redo.
  await page.evaluate(() => {
    window.pb.store.update('scene', 'Test: move pavilion past tile edge', (draft) => {
      draft.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset = [0.72, 0.03];
    });
  });
  c = await waitCounts((x) => x.error === 1);
  check('auto-validation fires after a placement edit (1 error)', c.error === 1, c);
  const errRow = spCard().locator('.sp-issue.error').first();
  await errRow.scrollIntoViewIfNeeded();
  const errCode = await errRow.locator('b').first().innerText();
  check('error row names TILE_EDGE_UNSUPPORTED', /TILE_EDGE_UNSUPPORTED/.test(errCode), errCode);
  await errRow.click();
  await sleep(400);
  const errSel = await page.evaluate(() => ({ sel: window.pb.store.selection, target: window.pb.vp.world.cameraTarget.toArray() }));
  check('clicking an error selects and focuses its object', errSel.sel?.kind === 'slot' && errSel.sel.tile === 'sakura_pavilion' && errSel.sel.slot === 'c', errSel);
  check('Selected object panel shows the error state', (await spCard().locator('.sp-sel-head.error').count()) === 1);
  await spCard().scrollIntoViewIfNeeded();
  await shot('error-state', spCard());

  await spCard().getByRole('button', { name: 'Preview Auto-Fix' }).click();
  await spCard().locator('.sp-fixpanel').waitFor({ timeout: 10000 });
  const fixText = await spCard().locator('.sp-fixpanel').innerText();
  check('Preview Auto-Fix shows a candidate patch for the error', /1 candidate patch/i.test(fixText) && /offset:/i.test(fixText), fixText.slice(0, 500));
  if (await spCard().getByRole('button', { name: /Apply selected fixes \(0\)/ }).count()) {
    await spCard().getByRole('button', { name: 'Select all' }).click();
  }
  await shot('auto-fix-preview', spCard());
  await spCard().getByRole('button', { name: /Apply selected fixes \(1\)/ }).click();
  c = await waitCounts((x) => x.error === 0);
  const fixedOffset = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset);
  check('Apply selected fixes resolves the error as one working edit', c.error === 0 && Array.isArray(fixedOffset) && Math.abs(fixedOffset[0] - 0.72) > 0.01, { c, fixedOffset });
  await spCard().getByRole('button', { name: 'Undo' }).click();
  c = await waitCounts((x) => x.error === 1);
  const undoOffset = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset);
  check('Undo restores the pre-fix placement and error', c.error === 1 && undoOffset[0] === 0.72, { c, undoOffset });
  await shot('undo-restored', spCard());
  await spCard().getByRole('button', { name: 'Redo' }).click();
  c = await waitCounts((x) => x.error === 0);
  const redoOffset = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset);
  check('Redo reapplies the auto-fix', c.error === 0 && Math.abs(redoOffset[0] - fixedOffset[0]) < 1e-6, { c, redoOffset });
  await load();

  // 6. Warning state: undersized tree; issue click/focus; preview warning state.
  await page.evaluate(() => {
    window.pb.store.update('scene', 'Test: undersize sakura tree', (draft) => {
      draft.tiles.find((t) => t.id === 'sakura_grove').slots.c.scale = 0.5;
    });
  });
  c = await waitCounts((x) => x.warning > 0);
  const warnCodes = await spCard().locator('.sp-issue.warning b').allInnerTexts();
  check('auto-validation fires warnings for undersized tree (SCALE_MISMATCH)', c.warning >= 2 && warnCodes.includes('SCALE_MISMATCH'), { c, warnCodes });
  await spCard().locator('.sp-issue.warning').first().click();
  await sleep(350);
  check('clicking a warning selects its object and shows warning state', (await page.evaluate(() => window.pb.store.selection?.tile === 'sakura_grove')) && (await spCard().locator('.sp-sel-head.warning').count()) === 1);
  await spCard().scrollIntoViewIfNeeded();
  await shot('warning-state', spCard());
  await load();

  // 7. Live gizmo drag preview: select pavilion, hover the X handle, drag, observe preview, commit, undo.
  await selectChip('sakura_pavilion.c');
  await page.evaluate(() => window.pb.vp.frameSelection());
  await sleep(400);
  const originalOffset = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset.slice());
  const hit = await (async () => {
    const geo = await page.evaluate(() => {
      const pb = window.pb;
      const p = pb.vp.proxy.position;
      const c = pb.vp.world.camera;
      const Vec = p.constructor;
      const rect = pb.vp.canvas.getBoundingClientRect();
      const project = (v) => { const q = v.clone().project(c); return [rect.left + (q.x * 0.5 + 0.5) * rect.width, rect.top + (-q.y * 0.5 + 0.5) * rect.height]; };
      return {
        pivot: project(p),
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        axes: [
          { name: 'X', tip: project(p.clone().add(new Vec(0.6, 0, 0))) },
          { name: 'Z', tip: project(p.clone().add(new Vec(0, 0, 0.6))) },
        ],
        mode: pb.vp.gizmoMode,
      };
    });
    for (const ax of geo.axes) {
      const dx = ax.tip[0] - geo.pivot[0], dy = ax.tip[1] - geo.pivot[1];
      const len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      for (let d = 16; d <= 200; d += 5) {
        for (const off of [0, -4, 4]) {
          const x = geo.pivot[0] + ux * d - uy * off, y = geo.pivot[1] + uy * d + ux * off;
          if (x < geo.rect.left + 2 || y < geo.rect.top + 2 || x > geo.rect.left + geo.rect.width - 2 || y > geo.rect.top + geo.rect.height - 2) continue;
          await page.mouse.move(x, y);
          await sleep(18);
          const axis = await page.evaluate(() => window.pb.vp.gizmo.axis);
          if (axis === ax.name) return { ...ax, x, y, ux, uy, axis, len };
        }
      }
    }
    return null;
  })();
  check('gizmo X/Z handle found by real pointer hover', !!hit, hit ? { axis: hit.axis, x: hit.x, y: hit.y } : await page.evaluate(() => ({ axis: window.pb.vp.gizmo.axis, mode: window.pb.vp.gizmoMode })));
  if (hit) {
    await page.mouse.move(hit.x, hit.y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) {
      await page.mouse.move(hit.x + hit.ux * 8 * i, hit.y + hit.uy * 8 * i);
      await sleep(35);
    }
    const dragUi = await page.evaluate(() => ({
      panel: document.querySelector('.sp-drag')?.textContent ?? null,
      tag: document.querySelector('.vp-spatial-drag-tag')?.textContent ?? null,
      tagDisplay: document.querySelector('.vp-spatial-drag-tag')?.style.display ?? null,
      tagClass: document.querySelector('.vp-spatial-drag-tag')?.className ?? null,
      dragChildren: window.pb.vp.spatialGroup.children[6]?.children.length ?? 0,
      dragging: !!window.pb.vp.gizmo.dragging,
    }));
    check('live placement preview and viewport tag update during drag', /Live placement preview/.test(dragUi.panel ?? '') && /sakura_pavilion/.test(dragUi.tag ?? '') && dragUi.tagDisplay !== 'none' && dragUi.dragChildren > 0, dragUi);
    await page.screenshot({ path: path.join(outRoot, 'drag-preview.png') });
    report.screenshots.push('reports/spatial-integrity/studio-runtime/drag-preview.png');
    await page.mouse.up();
    await sleep(600);
    const dragAfter = await page.evaluate(() => ({
      offset: window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset,
      dirty: window.pb.store.dirtyKeys().includes('scene'),
      canUndo: window.pb.store.canUndo,
      panel: document.querySelector('.sp-drag')?.textContent ?? null,
      tagDisplay: document.querySelector('.vp-spatial-drag-tag')?.style.display ?? null,
    }));
    check('drag commit writes an undoable placement edit and clears the preview', dragAfter.dirty && dragAfter.canUndo && dragAfter.panel === null && dragAfter.tagDisplay === 'none' && JSON.stringify(dragAfter.offset) !== JSON.stringify(originalOffset), { originalOffset, dragAfter });
    await spCard().getByRole('button', { name: 'Undo' }).click();
    await sleep(500);
    const dragUndo = await page.evaluate(() => window.pb.store.content.scene.tiles.find((t) => t.id === 'sakura_pavilion').slots.c.offset);
    check('Undo restores the pre-drag offset', JSON.stringify(dragUndo) === JSON.stringify(originalOffset), { originalOffset, dragUndo });
  }

  check('no browser console/page errors during the run', report.errors.length === 0, report.errors);
} catch (e) {
  report.errors.push(`fatal: ${e?.stack ?? e}`);
  check('runtime script completed without fatal error', false, String(e));
} finally {
  report.checks = checks;
  report.finishedAt = new Date().toISOString();
  report.passed = checks.filter((x) => x.pass).length;
  report.failed = checks.filter((x) => !x.pass).length;
  await fs.writeFile(path.join(outRoot, 'runtime-report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
console.log(`\n${report.passed} passed, ${report.failed} failed; report: ${path.relative(ROOT, path.join(outRoot, 'runtime-report.json'))}`);
if (report.failed) process.exitCode = 1;
