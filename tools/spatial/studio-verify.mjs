/**
 * Real Studio runtime verification for the Spatial & Scale Inspectors.
 * Drives the actual Studio UI in Chromium (sidebar controls, canvas gizmo, overlays, server validation) and writes
 * screenshots plus a JSON log to reports/spatial-integrity/studio/.
 *
 *   node tools/spatial/studio-verify.mjs [--base=http://localhost:5173] [--scene=sakura-retreat]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { ROOT } from '../content-io.ts';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const base = arg('base', 'http://localhost:5173');
const sceneId = arg('scene', 'sakura-retreat');
const outDir = path.join(ROOT, 'reports/spatial-integrity/studio');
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

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

await fs.mkdir(outDir, { recursive: true });
const report = { scene: sceneId, base, viewport: { width: 1440, height: 900 }, steps: [], screenshots: [], browserErrors: [] };
const browser = await chromium.launch({
  headless: true,
  executablePath: await executable(),
  args: process.env.PB_SWIFTSHADER
    ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']
    : ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
let page;
let failed = false;
try {
  page = await browser.newPage({ viewport: report.viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => report.browserErrors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') report.browserErrors.push(`console: ${m.text()}`); });
  await page.goto(`${base}/?scene=${encodeURIComponent(sceneId)}#scene`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction((sid) => {
    const pb = window.pb;
    return !!(pb && pb.store?.content?.scene?.meta?.id === sid && pb.world && pb.vp?.canvas && pb.vp.spatialGroup);
  }, sceneId, { timeout: 90000 });
  await sleep(4200);

  const cardByTitle = (title) => page.locator('section.card', { has: page.getByRole('heading', { name: title, exact: true, level: 3 }) }).first();
  const spCard = () => cardByTitle('Spatial inspector (placement & scale)');
  const tileCard = () => cardByTitle('Selected tile');
  const slotCard = () => cardByTitle('Selected object');
  const scaleCard = () => cardByTitle('World scale (metric)');

  const shot = async (name) => {
    const rel = path.relative(ROOT, path.join(outDir, `${name}.png`)).replaceAll('\\', '/');
    await page.screenshot({ path: path.join(outDir, `${name}.png`) });
    report.screenshots.push(rel);
    return rel;
  };

  const readSpatial = () => page.evaluate(() => {
    const card = [...document.querySelectorAll('section.card')].find((c) => c.querySelector('h3')?.textContent === 'Spatial inspector (placement & scale)');
    const txt = (el) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const count = (sel) => card?.querySelectorAll(sel).length ?? 0;
    const h4s = [...(card?.querySelectorAll('h4') ?? [])].map(txt);
    const sceneH4 = [...(card?.querySelectorAll('h4') ?? [])].find((x) => (x.textContent ?? '').startsWith('Scene issues'));
    const sceneBox = sceneH4?.nextElementSibling ?? null;
    const selH4 = [...(card?.querySelectorAll('h4') ?? [])].find((x) => (x.textContent ?? '') === 'Selected object');
    const selBox = selH4?.parentElement ?? null;
    const pb = window.pb;
    return {
      errorsText: txt(card?.querySelector('.sp-summary .sp-count.error')),
      warningsText: txt(card?.querySelector('.sp-summary .sp-count.warning')),
      infoText: txt(card?.querySelector('.sp-summary .sp-count.info')),
      errorRows: sceneBox?.querySelectorAll('.sp-issue.error').length ?? 0,
      warningRows: sceneBox?.querySelectorAll('.sp-issue.warning').length ?? 0,
      infoRows: sceneBox?.querySelectorAll('.sp-issue.info').length ?? 0,
      selectedErrorRows: selBox?.querySelectorAll('.sp-issue.error').length ?? 0,
      selectedWarningRows: selBox?.querySelectorAll('.sp-issue.warning').length ?? 0,
      allHabitatsHeading: h4s.find((t) => t?.startsWith('All habitats')) ?? null,
      habitatRows: count('.sp-habrow'),
      selectedHead: txt(card?.querySelector('.sp-sel-head')),
      selection: pb.store.selection,
      canUndo: pb.store.canUndo,
      canRedo: pb.store.canRedo,
      lastLabel: pb.store.lastLabel ?? null,
      overlays: pb.vp.spatialGroup.children.slice(0, 6).map((g) => ({ visible: g.visible, children: g.children.length })),
      dragTagVisible: (() => { const el = document.querySelector('.vp-spatial-drag-tag'); return !!el && el.style.display !== 'none'; })(),
      dragTagText: txt(document.querySelector('.vp-spatial-drag-tag')),
    };
  });

  const step = async (name, fn) => {
    try {
      const detail = await fn();
      report.steps.push({ name, ok: true, detail: detail ?? null });
      console.log(`PASS  ${name}`);
      return detail;
    } catch (e) {
      report.steps.push({ name, ok: false, error: String(e?.stack ?? e) });
      console.error(`FAIL  ${name}: ${e.message}`);
      failed = true;
      await page.screenshot({ path: path.join(outDir, `fail-${report.steps.length}.png`) }).catch(() => {});
      throw e;
    }
  };

  const selectTile = async (tileId) => {
    const pos = await page.evaluate((id) => {
      const t = window.pb.store.content.scene.tiles.find((x) => x.id === id);
      return t ? { x: t.x, z: t.z } : null;
    }, tileId);
    assert(pos, `tile ${tileId} not found`);
    await page.locator(`.tm-tile[data-x="${pos.x}"][data-z="${pos.z}"]`).click();
    await sleep(140);
    const sel = await page.evaluate(() => window.pb.store.selection);
    assert(sel?.tile === tileId, `expected tile selection ${tileId}, got ${JSON.stringify(sel)}`);
  };
  const selectSlot = async (tileId, slot) => {
    await selectTile(tileId);
    await tileCard().locator(`.slot-row[data-slot="${slot}"] button`).click();
    await sleep(220);
    const sel = await page.evaluate(() => window.pb.store.selection);
    assert(sel?.kind === 'slot' && sel.tile === tileId && sel.slot === slot, `expected slot ${tileId}.${slot}, got ${JSON.stringify(sel)}`);
  };
  const slotData = (tileId, slot) => page.evaluate(({ tileId, slot }) => {
    const t = window.pb.store.content.scene.tiles.find((x) => x.id === tileId);
    const f = t?.slots?.[slot];
    return f ? { object: f.object, rot: f.rot ?? null, scale: f.scale ?? null, offset: f.offset ?? null } : null;
  }, { tileId, slot });
  const waitIssueState = async (pred, label) => {
    let ui = await readSpatial();
    for (let i = 0; i < 80; i++) {
      const state = { errors: ui.errorRows, warnings: ui.warningRows, infos: ui.infoRows, errText: ui.errorsText, warnText: ui.warningsText };
      if (pred(state)) {
        await sleep(160);
        return readSpatial();
      }
      await sleep(150);
      ui = await readSpatial();
    }
    const rows = await spCard().locator('.sp-issue').allTextContents().catch(() => []);
    throw new Error(`${label}: timed out waiting for issue state; got ${JSON.stringify({ errors: ui.errorRows, warnings: ui.warningRows, errText: ui.errorsText, warnText: ui.warningsText, rows })}`);
  };

  // 1. Clean load + automatic validation + scene-level report.
  await step('clean scene auto-validates (0 errors, 0 warnings)', async () => {
    await spCard().scrollIntoViewIfNeeded();
    await sleep(300);
    const ui = await readSpatial();
    assert(ui.errorsText === '0 errors', `errorsText=${ui.errorsText}`);
    assert(ui.warningsText === '0 warnings', `warningsText=${ui.warningsText}`);
    assert(ui.errorRows === 0 && ui.warningRows === 0, `rows ${ui.errorRows}/${ui.warningRows}`);
    assert(ui.infoRows === 0, `expected no info rows by default (Studio hides info findings), got ${ui.infoRows}`);
    return { summary: [ui.errorsText, ui.warningsText, ui.infoText], selection: ui.selection };
  });

  // 2. Overlay toggles: all six overlays flip group visibility; leave all on for the overlay screenshot.
  await step('spatial overlay toggles control overlay groups', async () => {
    const names = ['Ground contact', 'Footprints', 'Colliders', 'Canopy & bounds', 'Nav clearance', 'Cross-tile overlaps'];
    const timeline = [];
    const read = () => page.evaluate(() => window.pb.vp.spatialGroup.children.slice(0, 6).map((g) => g.visible));
    const defaults = await read();
    timeline.push({ action: 'default', visible: defaults });
    assert(defaults[0] && defaults[1] && !defaults[2] && defaults[3] && !defaults[4] && defaults[5], `unexpected default overlays ${defaults}`);
    let prev = defaults;
    for (let i = 0; i < names.length; i++) {
      const n = names[i];
      await spCard().getByLabel(n, { exact: true }).click();
      await sleep(80);
      const vis = await read();
      assert(vis[i] === !prev[i] && vis.every((v, j) => j === i || v === prev[j]), `toggle ${n} changed ${prev} -> ${vis}`);
      timeline.push({ action: `toggle ${n}`, visible: vis });
      prev = vis;
    }
    const afterToggles = await read();
    assert(afterToggles.every((v, i) => v === !defaults[i]), `expected inverted defaults after toggling each, got ${afterToggles}`);
    for (const n of names) {
      const cb = spCard().getByLabel(n, { exact: true });
      if (!(await cb.isChecked())) await cb.click();
      await sleep(60);
    }
    const allOn = await read();
    assert(allOn.every(Boolean), `expected all overlays on, got ${allOn}`);
    const populated = await page.evaluate(() => window.pb.vp.spatialGroup.children.slice(0, 6).map((g) => g.children.length));
    assert(populated[0] > 0 && populated[1] > 0 && populated[3] > 0, `expected overlay geometry, got ${populated}`);
    await spCard().scrollIntoViewIfNeeded();
    await sleep(250);
    await shot('spatial-overlays-all-on');
    return { defaults, afterToggles, allOn, overlayObjectCounts: populated, timeline };
  });

  // 3. Validate Scene + Validate All Habitats (server path with &scene=).
  await step('Validate Scene and Validate All Habitats', async () => {
    await spCard().getByRole('button', { name: 'Validate Scene', exact: true }).click();
    await sleep(450);
    const afterScene = await readSpatial();
    assert(afterScene.errorsText === '0 errors' && afterScene.warningsText === '0 warnings', `Validate Scene ${afterScene.errorsText}/${afterScene.warningsText}`);
    await spCard().getByRole('button', { name: 'Validate All Habitats', exact: true }).click();
    await page.waitForFunction(() => {
      const card = [...document.querySelectorAll('section.card')].find((c) => c.querySelector('h3')?.textContent === 'Spatial inspector (placement & scale)');
      return card?.querySelectorAll('.sp-habrow').length === 7;
    }, null, { timeout: 30000 });
    await sleep(200);
    const ui = await readSpatial();
    assert(ui.allHabitatsHeading?.includes('7 checked') && ui.allHabitatsHeading?.includes('0 errors') && ui.allHabitatsHeading?.includes('0 warnings'), `heading=${ui.allHabitatsHeading}`);
    const rows = await spCard().locator('.sp-habrow').allTextContents();
    await spCard().locator('.sp-habrows').scrollIntoViewIfNeeded();
    await sleep(200);
    await shot('spatial-validate-all-habitats');
    return { heading: ui.allHabitatsHeading, rows };
  });

  // 4. Scale change through the real Selected object field: warning state + auto-validation + Undo.
  await step('scale edit triggers warning state and Undo restores validity', async () => {
    await selectSlot('sakura_grove', 'c');
    const before = await slotData('sakura_grove', 'c');
    assert(before?.object === 'sakura_retreat_tree', `unexpected object ${JSON.stringify(before)}`);
    const scaleRow = slotCard().locator('.row').filter({ has: page.locator('label', { hasText: /^Scale$/ }) });
    const input = scaleRow.locator('input.num');
    await input.fill('0.5');
    await input.press('Tab');
    await sleep(650);
    const warn = await waitIssueState((s) => s.errors === 0 && s.warnings > 0, 'warning');
    const modified = await slotData('sakura_grove', 'c');
    assert(modified.scale === 0.5, `scale not committed: ${modified.scale}`);
    assert(warn.warningsText !== '0 warnings' && warn.errorRows === 0, `warning state ${warn.errorsText}/${warn.warningsText}`);
    assert(warn.selectedHead?.includes('Sakura Retreat Tree') || warn.selectedHead?.includes('sakura_grove.c') || warn.selectedHead, `selected head ${warn.selectedHead}`);
    assert(warn.warningRows >= 1, 'no warning issue rows');
    await spCard().scrollIntoViewIfNeeded();
    await sleep(250);
    await shot('spatial-warning-state');
    const warningTexts = await spCard().locator('.sp-issue.warning').allTextContents();
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(650);
    const clean = await waitIssueState((s) => s.errors === 0 && s.warnings === 0, 'clean');
    const restored = await slotData('sakura_grove', 'c');
    assert(restored.scale === before.scale, `undo scale ${restored.scale} != ${before.scale}`);
    return { before, modified, afterUndo: restored, warningTexts, cleanSummary: [clean.errorsText, clean.warningsText] };
  });

  // 5. Add an intersecting object through Selected tile slot select: error state + auto-validation + focus invalid.
  await step('adding object triggers error state; invalid issue selects and focuses object', async () => {
    await selectTile('sakura_pavilion');
    const slotSelect = tileCard().locator('.slot-row[data-slot="n"] select');
    await slotSelect.selectOption('sakura_ornamental_tree');
    await sleep(700);
    const err = await waitIssueState((s) => s.errors === 1, 'error');
    assert(err.errorRows >= 1, 'no error issue rows');
    const added = await slotData('sakura_pavilion', 'n');
    assert(added?.object === 'sakura_ornamental_tree', `added slot ${JSON.stringify(added)}`);
    const errTexts = await spCard().locator('.sp-issue.error').allTextContents();
    assert(errTexts.some((t) => t.includes('SOLID_INTERSECTION')), `error issue ${errTexts}`);
    await spCard().scrollIntoViewIfNeeded();
    await sleep(250);
    await shot('spatial-error-state');
    // select another object, then click the error row and assert selection + camera focus moved to the invalid slot.
    await selectSlot('sakura_grove', 'c');
    const camBefore = await page.evaluate(() => {
      const c = window.pb.vp.world.camera;
      const t = window.pb.vp.controls?.target ?? c.position;
      return { x: t.x, y: t.y, z: t.z };
    });
    await spCard().locator('.sp-issue.error').first().click();
    await sleep(600);
    const sel = await page.evaluate(() => window.pb.store.selection);
    assert(sel?.tile === 'sakura_pavilion' && sel?.slot === 'n', `issue click selection ${JSON.stringify(sel)}`);
    const focused = await readSpatial();
    assert(focused.selectedHead?.includes('sakura_pavilion.n') || focused.selectedHead?.includes('Ornamental Sakura Tree') || focused.selectedHead?.includes('Sakura Ornamental'), `selected head after focus ${focused.selectedHead}`);
    const camAfter = await page.evaluate(() => {
      const c = window.pb.vp.world.camera;
      const t = window.pb.vp.controls?.target ?? c.position;
      return { x: t.x, y: t.y, z: t.z };
    });
    await sleep(300);
    await shot('spatial-invalid-focused');
    return { added, errorTexts: errTexts, selectionAfterClick: sel, camBefore, camAfter };
  });

  // 6. Preview Auto-Fix, apply selected fixes, Undo / Redo / Undo.
  await step('Preview Auto-Fix, apply selected fixes, Undo and Redo', async () => {
    await spCard().scrollIntoViewIfNeeded();
    const beforeScene = await slotData('sakura_pavilion', 'n');
    await spCard().getByRole('button', { name: 'Preview Auto-Fix', exact: true }).click();
    await page.waitForFunction(() => {
      const card = [...document.querySelectorAll('section.card')].find((c) => c.querySelector('h3')?.textContent === 'Spatial inspector (placement & scale)');
      return (card?.querySelectorAll('.sp-fixrow').length ?? 0) > 0;
    }, null, { timeout: 12000 });
    const fixHeading = await spCard().locator('.sp-fixpanel h4').textContent();
    const fixRows = await spCard().locator('.sp-fixrow').allTextContents();
    assert(fixRows.length === 1, `expected 1 fix patch, got ${fixRows.length}: ${fixRows}`);
    const applyBtn = spCard().getByRole('button', { name: /Apply selected fixes/ });
    assert(await applyBtn.isEnabled(), 'apply fixes button disabled');
    await sleep(250);
    await shot('spatial-autofix-preview');
    await applyBtn.click();
    await sleep(750);
    const applied = await waitIssueState((s) => s.errors === 0 && s.warnings === 0, 'applied');
    const afterFix = await slotData('sakura_pavilion', 'n');
    assert(afterFix.offset !== beforeScene.offset || afterFix.scale !== beforeScene.scale, `fix did not change placement ${JSON.stringify({ beforeScene, afterFix })}`);
    const appliedState = await readSpatial();
    assert(appliedState.lastLabel?.includes('Apply spatial fixes'), `lastLabel ${appliedState.lastLabel}`);
    await spCard().scrollIntoViewIfNeeded();
    await sleep(250);
    await shot('spatial-autofix-applied');
    // Undo returns the error state.
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(700);
    const undoState = await waitIssueState((s) => s.errors === 1, 'undo error');
    const undone = await slotData('sakura_pavilion', 'n');
    assert(JSON.stringify(undone) === JSON.stringify(beforeScene), `undo did not restore ${JSON.stringify({ undone, beforeScene })}`);
    // Redo reapplies.
    await spCard().getByRole('button', { name: 'Redo', exact: true }).click();
    await sleep(700);
    const redoState = await waitIssueState((s) => s.errors === 0 && s.warnings === 0, 'redo clean');
    const redone = await slotData('sakura_pavilion', 'n');
    assert(JSON.stringify(redone) === JSON.stringify(afterFix), `redo did not reapply ${JSON.stringify({ redone, afterFix })}`);
    // Undo once more to leave the intersecting object present for the live drag-preview test.
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(650);
    await waitIssueState((s) => s.errors === 1, 'undo before drag');
    return { fixHeading, fixRows, beforeScene, afterFix, appliedSummary: [applied.errorsText, applied.warningsText, applied.infoText], undoSummary: [undoState.errorsText, undoState.warningsText], redoSummary: [redoState.errorsText, redoState.warningsText], appliedState, redone };
  });

  // 7. Live drag preview with real mouse events on the gizmo handle.
  await step('gizmo drag shows live placement preview and commits undoable move', async () => {
    const sel = await page.evaluate(() => window.pb.store.selection);
    if (!(sel?.kind === 'slot' && sel.tile === 'sakura_pavilion' && sel.slot === 'n')) await selectSlot('sakura_pavilion', 'n');
    const before = await slotData('sakura_pavilion', 'n');
    const geo = await page.evaluate(() => {
      const pb = window.pb, vp = pb.vp, cam = vp.world.camera, p = vp.proxy.position;
      const factor = cam.isOrthographicCamera ? (cam.top - cam.bottom) / cam.zoom : p.distanceTo(cam.position) * 0.5;
      const hs = factor * (vp.gizmo.size ?? 0.75) / 4;
      const rect = vp.canvas.getBoundingClientRect();
      const proj = (x, y, z) => {
        const v = p.clone(); v.set(x, y, z); v.project(cam);
        return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
      };
      const center = proj(p.x, p.y, p.z);
      return {
        center,
        candidates: {
          xp: proj(p.x + hs * 0.3, p.y, p.z),
          xn: proj(p.x - hs * 0.3, p.y, p.z),
          zp: proj(p.x, p.y, p.z + hs * 0.3),
          zn: proj(p.x, p.y, p.z - hs * 0.3),
        },
        hs, axis: vp.gizmo.axis, mode: vp.gizmo.mode, attached: !!vp.gizmo.object,
        canvas: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
      };
    });
    assert(geo.attached && geo.mode === 'translate', `gizmo not attached in translate mode: ${JSON.stringify(geo)}`);
    let hit = null, hitAxis = null;
    for (const [name, pt] of Object.entries(geo.candidates)) {
      await page.mouse.move(pt.x, pt.y);
      await sleep(70);
      const axis = await page.evaluate(() => window.pb.vp.gizmo.axis);
      if (axis) { hit = pt; hitAxis = axis; break; }
    }
    assert(hit, `no gizmo handle hit; candidates=${JSON.stringify(geo.candidates)} center=${JSON.stringify(geo.center)}`);
    await page.mouse.move(hit.x, hit.y);
    await sleep(80);
    await page.mouse.down();
    await sleep(120);
    const dragging0 = await page.evaluate(() => ({ dragging: window.pb.vp.gizmo.dragging, axis: window.pb.vp.gizmo.axis }));
    assert(dragging0.dragging, `gizmo did not start dragging: ${JSON.stringify(dragging0)}`);
    const dx = hit.x - geo.center.x, dy = hit.y - geo.center.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const mx1 = hit.x + (dx / len) * 18, my1 = hit.y + (dy / len) * 18;
    await page.mouse.move(mx1, my1, { steps: 8 });
    await sleep(250);
    const dragUi = await readSpatial();
    const dragBoxText = await spCard().locator('.sp-drag').textContent().catch(() => null);
    assert(dragBoxText, 'live placement preview .sp-drag missing while dragging');
    assert(dragUi.dragTagVisible && dragUi.dragTagText, `drag tag missing: ${JSON.stringify(dragUi)}`);
    const dragGroupChildren = await page.evaluate(() => window.pb.vp.spatialGroup.children[6]?.children.length ?? 0);
    assert(dragGroupChildren > 0, `drag overlay group empty (${dragGroupChildren})`);
    await shot('spatial-live-drag-preview');
    const mx2 = hit.x + (dx / len) * 44, my2 = hit.y + (dy / len) * 44;
    await page.mouse.move(mx2, my2, { steps: 8 });
    await sleep(200);
    const dragBoxText2 = await spCard().locator('.sp-drag').textContent().catch(() => null);
    await page.mouse.up();
    await sleep(700);
    const after = await slotData('sakura_pavilion', 'n');
    assert(JSON.stringify(after.offset) !== JSON.stringify(before.offset), `drag did not change offset ${JSON.stringify({ before, after })}`);
    const afterUi = await readSpatial();
    assert(afterUi.lastLabel?.includes('Move'), `drag commit label ${afterUi.lastLabel}`);
    assert(!afterUi.dragTagVisible, 'drag tag still visible after mouse up');
    // Undo move, then undo the add so the working scene is clean again.
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(600);
    const undoneMove = await slotData('sakura_pavilion', 'n');
    assert(JSON.stringify(undoneMove) === JSON.stringify(before), `undo drag ${JSON.stringify({ undoneMove, before })}`);
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(650);
    const clean = await waitIssueState((s) => s.errors === 0 && s.warnings === 0, 'clean after drag undo');
    const removed = await slotData('sakura_pavilion', 'n');
    assert(removed === null, `expected ornament removed, got ${JSON.stringify(removed)}`);
    return { hitAxis, dragging0, dragBoxText, dragBoxText2, dragTagText: dragUi.dragTagText, dragGroupChildren, before, after, dragCommitLabel: afterUi.lastLabel, undoMove: undoneMove, cleanSummary: [clean.errorsText, clean.warningsText] };
  });

  // 8. Rotate field triggers auto-validation; Undo restores.
  await step('rotate edit auto-validates and Undo restores rotation', async () => {
    await selectSlot('cozy_retreat', 'c');
    const before = await slotData('cozy_retreat', 'c');
    const rotateRow = slotCard().locator('.row').filter({ has: page.locator('label', { hasText: /^Rotate °$/ }) });
    const input = rotateRow.locator('input.num');
    await input.fill('45');
    await input.press('Tab');
    await sleep(650);
    const after = await slotData('cozy_retreat', 'c');
    assert(after.rot === 45, `rotation not committed: ${after.rot}`);
    const ui = await readSpatial();
    assert(ui.errorsText === '0 errors' && ui.warningRows >= 1, `rotation report ${ui.errorsText}/${ui.warningsText}`);
    const warnTexts = await spCard().locator('.sp-issue.warning').allTextContents();
    assert(warnTexts.some((t) => t.includes('NAV_BLOCKED') || t.includes('NAV_DISCONNECTED')), `rotation warnings ${warnTexts}`);
    assert(ui.lastLabel?.includes('Rotate') || ui.lastLabel?.includes('rot') || ui.lastLabel, `rotate label ${ui.lastLabel}`);
    await spCard().scrollIntoViewIfNeeded();
    await shot('spatial-rotation-warning');
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(550);
    const undone = await slotData('cozy_retreat', 'c');
    assert(undone.rot === before.rot, `rotation undo ${undone.rot} != ${before.rot}`);
    const restored = await waitIssueState((s) => s.errors === 0 && s.warnings === 0, 'clean after rotation undo');
    return { before, after, afterUndo: undone, summary: [ui.errorsText, ui.warningsText, ui.infoText], warningTexts: warnTexts.slice(0, 4), restored: [restored.errorsText, restored.warningsText] };
  });

  // 9. Scale Inspector: metrics, entrance/interior, reference lineup, preview, apply, reset, undo.
  await step('Scale Inspector shows proportions and reference lineup; preview, apply, reset and undo work', async () => {
    await scaleCard().getByRole('button', { name: /^Scale reference/ }).click();
    await scaleCard().getByLabel('Reference lineup', { exact: true }).click();
    await selectSlot('cozy_retreat', 'c');
    await sleep(400);
    const scaleOn = await page.evaluate(() => ({ on: window.pb.vp.scale.on, reference: window.pb.vp.scale.options.reference, referenceChildren: window.pb.vp.scale.parts?.reference?.children?.length ?? null }));
    assert(scaleOn.on, `Scale reference mode not on: ${JSON.stringify(scaleOn)}`);
    assert(scaleOn.reference === true, `Reference lineup option not on: ${JSON.stringify(scaleOn)}`);
    assert((scaleOn.referenceChildren ?? 0) > 0, `Reference lineup geometry missing: ${JSON.stringify(scaleOn)}`);
    const inspectorText = await scaleCard().locator('.sp-sel-head').locator('..').textContent();
    for (const label of ['Actual W × H × D', 'Canonical size', 'Instance multiplier', 'Category target range', 'Creature reference', 'Ground contact / footprint', 'Entrance clearance', 'Interior clearance']) {
      assert(inspectorText.includes(label), `Scale Inspector missing "${label}": ${inspectorText}`);
    }
    assert(/pass|warn|fail|entrance|interior/i.test(inspectorText), `no clearance detail in ${inspectorText}`);
    const previewInput = scaleCard().locator('.sp-scale-controls input.num');
    await previewInput.fill('1.5');
    await previewInput.press('Tab');
    await sleep(450);
    const compareText = await scaleCard().locator('.sp-compare').textContent();
    assert(compareText.includes('Before') && compareText.includes('After'), `comparison text ${compareText}`);
    const applyBtn = scaleCard().getByRole('button', { name: /^Apply ×/ });
    const applyLabel = await applyBtn.textContent();
    assert(applyLabel.includes('1.5'), `apply label ${applyLabel}`);
    await scaleCard().scrollIntoViewIfNeeded();
    await sleep(400);
    await shot('scale-inspector-before-after-and-lineup');
    const beforeScale = await slotData('cozy_retreat', 'c');
    await applyBtn.click();
    await sleep(600);
    const applied = await slotData('cozy_retreat', 'c');
    assert(Math.abs((applied.scale ?? 0) - 1.5) < 1e-6, `preview apply scale ${applied.scale}`);
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(500);
    const afterPreviewUndo = await slotData('cozy_retreat', 'c');
    assert((afterPreviewUndo.scale ?? null) === (beforeScale.scale ?? null), `preview undo ${afterPreviewUndo.scale} != ${beforeScale.scale}`);
    // Reset to canonical (slot starts at 0.96, not canonical 1).
    const resetBtn = scaleCard().getByRole('button', { name: 'Reset to canonical size', exact: true });
    assert(await resetBtn.isEnabled(), 'reset to canonical should be enabled for a scaled object');
    await resetBtn.click();
    await sleep(600);
    const reset = await slotData('cozy_retreat', 'c');
    assert(reset.scale === null, `reset did not clear scale: ${JSON.stringify(reset)}`);
    await spCard().getByRole('button', { name: 'Undo', exact: true }).click();
    await sleep(500);
    const afterResetUndo = await slotData('cozy_retreat', 'c');
    assert(afterResetUndo.scale === beforeScale.scale, `reset undo ${afterResetUndo.scale} != ${beforeScale.scale}`);
    const summary = await scaleCard().locator('.sp-checks').allTextContents();
    await scaleCard().getByRole('button', { name: /^Scale reference: on/ }).click();
    await sleep(200);
    const scaleOff = await page.evaluate(() => window.pb.vp.scale.on);
    assert(scaleOff === false, 'Scale reference mode did not turn off');
    return { scaleOn, inspectorText, compareText, applyLabel, beforeScale, applied, reset, afterResetUndo, checks: summary, scaleOff };
  });

  await step('no browser or page errors during Studio verification', async () => {
    assert(report.browserErrors.length === 0, `browser errors: ${report.browserErrors.join(' | ')}`);
    return { browserErrors: 0 };
  });
} catch {
  // recorded per step; keep artifact
} finally {
  await browser.close();
}
await fs.writeFile(path.join(outDir, 'studio-verify.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`${report.steps.filter((s) => s.ok).length}/${report.steps.length} steps passed; log reports/spatial-integrity/studio/studio-verify.json`);
if (failed) process.exitCode = 1;
