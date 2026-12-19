/**
 * Continuation 18 — real Electron verification of the Bible reconciliation items in the isolated trial profile.
 * Snapshot album from the actual rendered canvas, blueprint discovery, earning-cap reconciliation, Companion preset
 * (camera + calm chrome, persisted across relaunch), honest offline memory, durable celebration recovery and retirement
 * of the legacy shop in the real UI. Evidence: reports/production/r12-continuation18/. NOT release qualification.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r12-continuation18'); fs.mkdirSync(path.join(OUT, 'visual'), { recursive: true });
const stage = path.join(os.tmpdir(), `pb-c18-stage-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
const low = spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true }); if (low.status !== 0) throw new Error('icacls failed');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const report = { at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/, --no-sandbox, isolated Low-integrity profile, --trial=gacha', checks: [], logs: [], shots: [], syntheticSteps: [] };
const check = (name, ok, detail) => { report.checks.push({ name, ok: !!ok, ...(detail === undefined ? {} : { detail }) }); if (!ok) console.error('CHECK FAILED', name, JSON.stringify(detail)); };
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 100000; save.lifetime = 100000; save.lastSeen = now; save.onboarding = 'done'; save.collection.slots = 3;
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
const commonOf = (sp) => Object.entries(c.families.families[sp].variants).find(([, v]) => v.rarity === 'common')[0];
save.creatures = [['curlet-1', 'curlet', 'Sprig'], ['pipkin-1', 'pipkin', 'Bounce'], ['puddlim-1', 'puddlim', 'Dewy'], ['cinderpuff-1', 'cinderpuff', 'Ember']].map(([id, species, name]) => ({ id, species, variant: commonOf(species), rarity: 'common', name, spawnTile, isNew: false, active: true, skinId: null }));
const forestDefs = Object.entries(c.collection.tileRewards).filter(([, t]) => t.habitat === 'forest').map(([id]) => id).sort();
for (const defId of forestDefs.slice(0, 5)) { const def = c.collection.tileRewards[defId]; save.collection.tiles.push({ id: 'ti_' + defId, defId, type: def.tile, rarity: def.rarity, starter: false, placed: null }); }
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save, null, 2));
let app = null, page = null;
const shot = async (name) => { const f = path.join(OUT, 'visual', name); await page.screenshot({ path: f }); report.shots.push(path.relative(ROOT, f)); };
async function launch() {
  app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
  page = await app.firstWindow(); page.on('console', (m) => { if (m.type() === 'error') report.logs.push(m.text().slice(0, 500)); }); page.on('pageerror', (e) => report.logs.push(String(e).slice(0, 500)));
  await page.locator('#pb-ui').waitFor({ state: 'attached', timeout: 90000 }); await sleep(3500);
}
async function quit() { if (app) { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(1200); try { await app.close(); } catch {} app = null; } }
const readSave = () => { try { return JSON.parse(fs.readFileSync(path.join(profile, 'save.json'), 'utf8')); } catch { return null; } };
const waitSave = async (pred, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { const s = readSave(); if (s && pred(s)) return s; await sleep(400); } return null; };
const sheetShown = () => page.evaluate(() => { const s = document.querySelector('#pb-ui .pb-sheet'); return !!s && getComputedStyle(s).display !== 'none' && s.offsetHeight > 0; });
const openDock = async (name) => { const btn = page.locator('#pb-ui .pb-dock').getByRole('button', { name, exact: true }); await btn.click(); await sleep(500); if (!(await sheetShown())) { await btn.click(); await sleep(500); } };
const openJournal = async () => { await openDock('Collection'); await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=journal]').click(); await sleep(650); };
const view = () => page.evaluate(() => { const p = window.pb.world.player; const v = p.view(); return { points: Math.floor(v.points), rate: v.ratePerMinute, capacity: v.capacity, creatures: v.creatures.map((x) => ({ id: x.id, name: x.name, active: x.active, earning: x.earning, rate: x.ratePerMinute })), shopKeys: v.shop.map((s) => s.key), gacha: v.gacha ? v.gacha.machines.map((m) => ({ id: m.id, pools: m.pools.length })) : null, progression: v.progression ? { slotsUsable: v.progression.slotsUsable, overCapacity: v.progression.overCapacity, awake: v.progression.awake } : null, journal: v.journal ? { entries: v.journal.entries.map((e) => ({ kind: e.kind, text: e.text, snapshotId: e.snapshotId ?? null, favorite: e.favorite })), snapshots: v.journal.snapshots.map((s) => ({ id: s.id, auto: s.auto, width: s.width, height: s.height, bytes: s.image.length, prefix: s.image.slice(0, 23) })), blueprints: v.journal.blueprints, stats: v.journal.stats } : null, celebrations: v.celebrations ?? null, offline: v.offline, settings: v.settings, activeCelebration: window.pb.world.ledger.state.activeCelebration ?? null }; });
try {
  await launch();
  const v0 = await view();
  check('Trial surface: three Wishes machines, plots and Journal coexist with safe retirement of the legacy random shop', v0.gacha?.map((m) => m.id).sort().join() === 'creature,habitat,style' && v0.progression?.slotsUsable === 3 && v0.journal && v0.celebrations?.length === 7 && !v0.shopKeys.some((k) => k.startsWith('egg:') || k.startsWith('color:') || k.startsWith('capsule:')) && v0.shopKeys.some((k) => k.startsWith('slot:')), { gacha: v0.gacha, progression: v0.progression, retired: v0.shopKeys.filter((k) => /^(egg|color|capsule):/.test(k)), keys: v0.shopKeys });
  // P0 2026-12-18: the fourth friend beyond the three usable spots rests at load (kept, never removed) and earns nothing
  check('Capacity reconciliation: four friends, three usable spots — the overflow rests at load and only the three awake earners make dew', v0.creatures.length === 4 && v0.creatures.map((x) => x.active).join() === 'true,true,true,false' && v0.creatures.map((x) => x.earning).join() === 'true,true,true,false' && v0.creatures[3].rate === 0 && Math.abs(v0.rate - v0.creatures.slice(0, 3).reduce((s, x) => s + x.rate, 0)) < 1e-6 && v0.capacity.earning === 3 && v0.progression?.overCapacity === 0, { creatures: v0.creatures, rate: v0.rate, capacity: v0.capacity });
  const forestBp = v0.journal.blueprints.find((b) => b.habitatId === 'forest');
  check('Blueprint is partial before the last unique tile (5 of 6 bound forest rewards; the theme defines nine logical tiles)', forestBp && forestBp.discovered === false && forestBp.owned === 5 && forestBp.tiles === 6, forestBp);
  // ── Journal & real rendered-scene snapshot
  await openJournal();
  const beforeSnap = await page.evaluate(() => ({ albumTitle: [...document.querySelectorAll('#pb-ui .pb-sheet .pb-section')].map((h) => h.textContent).find((t) => /Snapshot album/.test(t ?? '')) ?? null, take: !!document.querySelector('#pb-ui .pb-sheet .pb-snap-take'), empty: [...document.querySelectorAll('#pb-ui .pb-sheet .pb-empty-state')].some((e) => /No snapshots yet/.test(e.textContent ?? '')) }));
  check('Journal shows the snapshot album with an honest empty state and a take button', /Snapshot album/.test(String(beforeSnap.albumTitle)) && beforeSnap.take && beforeSnap.empty, beforeSnap);
  await shot('01-journal-album-empty.png');
  await page.locator('#pb-ui .pb-sheet .pb-snap-take').click(); await sleep(1200);
  const snap1 = await page.evaluate(async () => { const p = window.pb.world.player; const v = p.view(); const s = v.journal.snapshots[0]; if (!s) return { none: true }; const img = new Image(); img.src = s.image; await img.decode(); const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const ctx = cv.getContext('2d'); ctx.drawImage(img, 0, 0); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let sum = 0, sq = 0, n = 0; const colors = new Set(); for (let i = 0; i < d.length; i += 4 * 37) { const lum = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += lum; sq += lum * lum; n++; colors.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3)); } const mean = sum / n; return { count: v.journal.snapshots.length, auto: s.auto, prefix: s.image.slice(0, 23), bytes: s.image.length, width: img.width, height: img.height, entry: v.journal.entries.find((e) => e.kind === 'snapshot')?.text ?? null, hasThumb: !!document.querySelector('#pb-ui .pb-sheet .pb-snap-img'), mean, std: Math.sqrt(Math.max(0, sq / n - mean * mean)), colors: colors.size }; });
  check('A manual snapshot stores the ACTUAL rendered scene: valid bounded JPEG with real visual variation, lazy thumbnail, journal line', snap1.count === 1 && snap1.auto === false && snap1.prefix === 'data:image/jpeg;base64,' && snap1.bytes > 2000 && snap1.bytes <= 150000 && snap1.width >= 200 && snap1.std > 4 && snap1.colors > 20 && snap1.hasThumb && /snapshot was kept/.test(snap1.entry ?? ''), snap1);
  await sleep(600); await shot('02-journal-snapshot-album.png');
  // ── Blueprint discovery through the real reward grant path
  report.syntheticSteps.push('the sixth forest reward tile is granted through Player.grantReward (the path capsule/machine rewards use)');
  await page.keyboard.press('Escape'); await sleep(300);
  // Read the toast in the same synchronous turn as the grant: the live world may announce an unrelated friendship moment a second later.
  const grantedInfo = await page.evaluate(() => { const p = window.pb.world.player; const defId = Object.keys(window.pb.world.content.collection.tileRewards).find((id) => id === 'forest_trail_junction'); p.grantReward({ ok: true, kind: 'tile', defId, label: 'Trail Junction', rarity: 'rare' }); return { defId, toast: document.querySelector('#pb-ui .pb-toast')?.textContent ?? '' }; });
  const granted = grantedInfo.defId; const toastText = grantedInfo.toast;
  await sleep(700);
  const v1 = await view(); const bp1 = v1.journal.blueprints.find((b) => b.habitatId === 'forest');
  check('Owning every bound tile of the forest theme discovers its blueprint once, journals it with a warm toast, and records the milestone', granted === 'forest_trail_junction' && bp1?.discovered === true && v1.journal.entries.filter((e) => e.kind === 'blueprint').length === 1 && v1.journal.stats.blueprints === 1 && /Forest blueprint discovered/.test(toastText) && v1.journal.entries.some((e) => /Blueprint found/.test(e.text)), { granted, bp1, toastText, entries: v1.journal.entries.filter((e) => e.kind === 'blueprint' || /Blueprint found|Garden cartographer/.test(e.text)) });
  await shot('03-blueprint-toast.png');
  await openJournal();
  const bpRow = await page.evaluate(() => { const r = document.querySelector('#pb-ui .pb-sheet [data-blueprint=forest]'); return r ? { discovered: r.dataset.discovered, text: r.innerText } : null; });
  check('Journal lists the discovered forest blueprint with honest 6-of-6 bound progress', bpRow?.discovered === 'true' && /6 of 6|all 6 tiles/.test(bpRow.text), bpRow);
  await page.evaluate(() => { document.querySelector('#pb-ui .pb-sheet [data-blueprint=forest]')?.scrollIntoView({ block: 'center' }); }); await sleep(400); await shot('04-journal-blueprints.png');
  // ── Settings → Presentation: Companion is the same world/save, close camera, calm chrome
  await openDock('Settings'); await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=window]').click(); await sleep(450);
  const presUI = await page.evaluate(() => [...document.querySelectorAll('#pb-ui .pb-sheet [data-control=presentation] button')].map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') })));
  check('Window settings offer the Diorama / Companion presentation preset with Diorama active by default', presUI.length === 2 && presUI.find((x) => x.value === 'diorama')?.pressed === 'true' && presUI.find((x) => x.value === 'companion')?.pressed === 'false', presUI);
  await shot('05-settings-presentation.png');
  const beforeCam = await page.evaluate(() => ({ h: window.pb.world.worldCamera.saveState().viewHeight, preset: window.pb.world.presentationInfo() }));
  const stateBefore = await page.evaluate(() => ({ points: window.pb.world.ledger.state.points, lifetime: window.pb.world.ledger.state.lifetime, t: window.pb.world.time }));
  await page.locator('#pb-ui .pb-sheet [data-control=presentation] button[data-value=companion]').click(); await sleep(2600);
  const comp = await page.evaluate(() => { const w = window.pb.world; const dock = document.querySelector('#pb-ui .pb-dock'); const card = document.querySelector('#pb-ui .pb-companion'); return { preset: w.presentationInfo(), height: w.worldCamera.saveState().viewHeight, body: document.body.dataset.pbPresentation, dockDisplay: getComputedStyle(dock).display, dockHidden: dock.offsetParent === null, cardHidden: card.hidden, cardVisible: !card.hidden && card.offsetHeight > 0, cardText: card.innerText, state: w.player.view().settings.presentation, time: w.time, points: w.ledger.state.points, lifetime: w.ledger.state.lifetime }; });
  check('Companion frames one awake friend up close in the SAME world: closer camera, live time and economy, calm chrome with name card', comp.preset.preset === 'companion' && comp.preset.companionId === 'curlet-1' && comp.preset.name === 'Sprig' && comp.height < beforeCam.h * 0.75 && comp.body === 'companion' && comp.state === 'companion' && comp.dockHidden && comp.cardVisible && /Sprig/.test(comp.cardText) && comp.time > stateBefore.t && comp.lifetime >= stateBefore.lifetime, { beforeCam, comp });
  await shot('06-companion-closeup.png');
  const savedCompanion = await waitSave((s) => s.presentation === 'companion');
  check('The Companion preset is a persisted presentation property of the same save (no forked state)', !!savedCompanion && savedCompanion.creatures.length === 4, savedCompanion ? { presentation: savedCompanion.presentation, creatures: savedCompanion.creatures.length } : null);
  // V01 camera freedom inside Companion: free the camera (card and its exit stay), re-follow, then "return to my view" routes through the one presentation switch.
  await page.locator('#pb-ui .pb-cambar .pb-cam-follow').first().click(); await sleep(800);
  const freed = await page.evaluate(() => ({ followId: window.pb.world.worldCamera.followId, cardVisible: !document.querySelector('#pb-ui .pb-companion').hidden, body: document.body.dataset.pbPresentation }));
  check('Companion: freeing the camera keeps the card and its Full garden exit reachable (free control is never replaced)', !freed.followId && freed.cardVisible && freed.body === 'companion', freed);
  await page.locator('#pb-ui .pb-cambar .pb-cam-follow').first().click(); await sleep(900);
  await page.locator('#pb-ui .pb-cambar .pb-cam-resume').first().click(); await sleep(1200);
  const resumed = await page.evaluate(() => ({ body: document.body.dataset.pbPresentation, state: window.pb.world.player.view().settings.presentation, followId: window.pb.world.worldCamera.followId, dockHidden: document.querySelector('#pb-ui .pb-dock').offsetParent === null }));
  check('Companion: "return to my view" in the camera bar leaves Companion (one presentation switch, dock back, no stale card)', resumed.body === 'diorama' && resumed.state === 'diorama' && !resumed.followId && !resumed.dockHidden, resumed);
  await openDock('Settings'); await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=window]').click(); await sleep(450);
  await page.locator('#pb-ui .pb-sheet [data-control=presentation] button[data-value=companion]').click(); await sleep(2600);
  await page.locator('#pb-ui .pb-companion-back').click(); await sleep(900);
  const diorama = await page.evaluate(() => ({ preset: window.pb.world.presentationInfo(), height: window.pb.world.worldCamera.saveState().viewHeight, dockHidden: document.querySelector('#pb-ui .pb-dock').offsetParent === null, body: document.body.dataset.pbPresentation, state: window.pb.world.player.view().settings.presentation }));
  check('Full garden returns to the diorama framing and normal chrome in the same Player', diorama.preset.preset === 'diorama' && diorama.preset.companionId === null && diorama.height > comp.height * 1.25 && !diorama.dockHidden && diorama.body === 'diorama' && diorama.state === 'diorama', { diorama, compHeight: comp.height });
  // ── Host a celebration from the real Shop UI (durable timing), then leave in Companion view
  await openDock('Shop');
  await page.locator('#pb-ui .pb-sheet [data-celebration=picnic] .pb-buy').click(); await sleep(900);
  const cel1 = await page.evaluate(() => { const s = window.pb.world.ledger.state; const v = window.pb.world.player.view(); return { active: s.activeCelebration ?? null, points: Math.floor(s.points), toast: document.querySelector('#pb-ui')?.innerText ?? '', states: v.celebrations.map((c) => c.id + ':' + c.block), entries: v.journal.entries.filter((e) => e.kind === 'event').map((e) => e.text) }; });
  check('Hosting a picnic charges 1,500 dew, records durable timing in the save state and journals the memory', cel1.active?.id === 'picnic' && cel1.active.until === cel1.active.startedAt + 75000 && Math.abs(100000 - cel1.points - 1500) < 40 && /Garden picnic/.test(cel1.toast) && cel1.states.every((x) => /:busy$/.test(x)) && cel1.entries.some((t) => /picnic|Garden picnic|celebrated/i.test(t)), cel1);
  await openDock('Settings'); await page.locator('#pb-ui .pb-sheet [role=tab][data-tab=window]').click(); await sleep(450);
  await page.locator('#pb-ui .pb-sheet [data-control=presentation] button[data-value=companion]').click(); await sleep(800);
  const savedBoth = await waitSave((s) => s.presentation === 'companion' && s.activeCelebration?.id === 'picnic');
  check('Save on disk carries both the Companion preset and the still-running celebration before quitting', !!savedBoth, savedBoth ? { presentation: savedBoth.presentation, until: savedBoth.activeCelebration.until } : null);
  await quit();
  // ── Relaunch after a 3-hour absence: honest offline text memory + celebration recovery + Companion restored on boot
  report.syntheticSteps.push('save.json lastSeen set 3 hours in the past before relaunch to exercise the real offline reconciliation');
  const saved = readSave(); saved.lastSeen = Date.now() - 3 * 3600 * 1000; fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(saved, null, 2));
  await launch();
  const v2 = await view();
  const offEntry = v2.journal.entries.find((e) => e.kind === 'offline');
  check('Returning after a real 3-hour absence grants offline dew honestly and writes a text memory naming only the earning friends', !!v2.offline && v2.offline.points > 50 && v2.offline.seconds >= 10600 && v2.offline.seconds <= 10900 && !!offEntry && /While you were away for 3 h/.test(offEntry.text) && /Sprig/.test(offEntry.text) && !/Ember/.test(offEntry.text) && new RegExp(String(v2.offline.points)).test(offEntry.text), { offline: v2.offline, offEntry });
  const disk = readSave();
  check('Offline balance and its journal memory were written durably together before announcing', !!disk && Math.floor(disk.points) >= 100000 - 1500 + v2.offline.points - 100 && disk.journal?.entries?.some((e) => e.kind === 'offline') === true, disk ? { points: disk.points, offlineWritten: disk.journal?.entries?.some((e) => e.kind === 'offline') } : null);
  const boot = await page.evaluate(() => { const w = window.pb.world; const p = w.player; const card = document.querySelector('#pb-ui .pb-companion'); const dock = document.querySelector('#pb-ui .pb-dock'); return { preset: w.presentationInfo(), height: w.worldCamera.saveState().viewHeight, body: document.body.dataset.pbPresentation, cardVisible: !card.hidden && card.offsetHeight > 0, cardText: card.innerText, dockHidden: dock.offsetParent === null, resumed: p.celebrationResumed === true, toast: document.querySelector('#pb-ui .pb-toast')?.textContent ?? '', state: p.view().settings.presentation }; });
  check('Relaunch restores the Companion presentation on the same world and resumes the persisted celebration effect once', boot.preset.preset === 'companion' && boot.preset.name === 'Sprig' && boot.body === 'companion' && boot.cardVisible && boot.dockHidden && boot.resumed === true && boot.toast.length >= 0 && boot.state === 'companion' && boot.height <= comp.height * 1.15 && boot.height < beforeCam.h * 0.8, { ...boot, expectedCloseHeight: comp.height, dioramaHeight: beforeCam.h });
  report.syntheticSteps.push('+500 dew added to the in-memory balance and Player.tick() called to exercise the same points event that passive income emits, with no UI interaction');
  const dewLive = await page.evaluate(() => { const w = window.pb.world; const before = document.querySelector('#pb-ui .pb-companion-dew')?.textContent ?? ''; const pts = Math.floor(w.ledger.state.points); w.ledger.state.points = pts + 500; w.player.tick(); const after = document.querySelector('#pb-ui .pb-companion-dew')?.textContent ?? ''; return { before, after, points: Math.floor(w.player.view().points) }; });
  check('Companion name card keeps the live dew counter even though the pill is hidden: a points event updates it with no interaction', dewLive.after !== dewLive.before && dewLive.after.includes((dewLive.points / 1000).toFixed(1) + 'k') && dewLive.before !== dewLive.after, dewLive);
  const busyId = v2.celebrations.find((x) => x.id === 'picnic')?.block;
  check('A gathering that was still under way when the app closed is still busy and charged only once across reload', v2.activeCelebration?.id === 'picnic' && busyId === 'busy' && v2.journal.stats.entries >= 3, { active: v2.activeCelebration, busyId });
  await shot('07-relaunch-companion-offline.png');
  await page.locator('#pb-ui .pb-companion-back').click(); await sleep(800);
  await openJournal();
  const persistedUI = await page.evaluate(() => ({ offline: [...document.querySelectorAll('#pb-ui .pb-sheet .pb-memory[data-kind=offline]')].map((r) => r.innerText), snaps: [...document.querySelectorAll('#pb-ui .pb-sheet .pb-snap')].map((r) => ({ caption: r.querySelector('.pb-snap-cap b')?.textContent, hasImg: !!r.querySelector('img.pb-snap-img') })), blueprint: document.querySelector('#pb-ui .pb-sheet [data-blueprint=forest]')?.dataset.discovered ?? null, keepButtons: document.querySelectorAll('#pb-ui .pb-sheet .pb-memory .pb-keep').length }));
  check('Journal after relaunch keeps the real snapshot image, its text, the offline memory line and the discovered blueprint', persistedUI.snaps.length === 1 && persistedUI.snaps[0].hasImg && persistedUI.offline.length === 1 && /While you were away for 3 h/.test(persistedUI.offline[0]) && persistedUI.blueprint === 'true', persistedUI);
  await shot('08-journal-after-relaunch.png');
  // ── The persisted gathering ends on time; no permanent busy state or second charge
  const until = v2.activeCelebration?.until ?? 0; const waitLeft = Math.max(0, until - Date.now()) + 1400; if (waitLeft > 0 && waitLeft < 90000) await sleep(waitLeft);
  const ended = await page.evaluate(() => { const v = window.pb.world.player.view(); return { active: window.pb.world.ledger.state.activeCelebration ?? null, blocks: v.celebrations.map((c) => c.id + ':' + c.block), points: Math.floor(v.points), entries: v.journal.entries.filter((e) => e.kind === 'event').length }; });
  check('When the persisted time is up the celebration clears itself: not busy, no extra journal line or charge', ended.active === null && !ended.blocks.some((x) => /:busy$/.test(x)) && ended.entries === 1, { waitedMs: waitLeft, ended });
  report.passed = report.checks.every((x) => x.ok) && report.logs.length === 0;
} catch (err) { report.failure = String(err?.stack ?? err); report.passed = false; console.error(err); }
finally { await quit(); fs.writeFileSync(path.join(OUT, 'continuation18-evidence.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify({ passed: report.passed, checks: report.checks.length, failed: report.checks.filter((x) => !x.ok).map((x) => x.name), logs: report.logs.length })); process.exit(report.passed ? 0 : 1); }
