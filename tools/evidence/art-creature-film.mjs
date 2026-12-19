/**
 * Art & Feeling First, slice 2 — creature close-up film. Real Electron (dev runtime on built dist/, isolated profile,
 * --trial=gacha), three friends, camera following one at the closest zoom, the clock pinned to morning.
 *   node --experimental-strip-types tools/evidence/art-creature-film.mjs <tag> [seconds=20] [--frames] [--video] [--perf]
 * Writes reports/production/art-creature/<tag>/ (frames fNNN.png every 0.25 s, *.webm, result.json with an event log).
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd();
const tag = process.argv[2] ?? 'scratch'; const seconds = Number(process.argv[3] ?? 20);
const FRAMES = process.argv.includes('--frames'); const VIDEO = process.argv.includes('--video'); const PERF = process.argv.includes('--perf'); const GAP = process.argv.includes('--fast') ? 125 : 250; const ORIGINAL = process.argv.includes('--original'); const WALK = (process.argv.find((a) => a.startsWith('--walk=')) ?? '').slice(7); const LAYOUT = process.argv.includes('--layout'); const HOUR = Number((process.argv.find((a) => a.startsWith('--hour=')) ?? '--hour=9.5').slice(7)); const WIDE = process.argv.includes('--wide'); const NOSIG = process.argv.includes('--nosig'); const NOMIST = process.argv.includes('--nomist'); const FOCUS = (process.argv.find((a) => a.startsWith('--focus=')) ?? '').slice(8); const RAIN = Number((process.argv.find((a) => a.startsWith('--rain=')) ?? '--rain=0').slice(7)); const CLEAR_AT = Number((process.argv.find((a) => a.startsWith('--clear-at=')) ?? '--clear-at=0').slice(11)); const NOWEATHER = process.argv.includes('--noweather'); const NOWATER = process.argv.includes('--nowater'); const SWEEP = (process.argv.find((a) => a.startsWith('--sweep=')) ?? '').slice(8);
const OUT = path.join(ROOT, 'reports', 'production', 'art-creature', tag); fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const stage = path.join(os.tmpdir(), `pb-artc-${Date.now()}`); fs.mkdirSync(stage, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const c = loadContent();
const save = newSave(Date.now()); save.onboarding = 'done'; save.points = 5000; save.collection.slots = 3;
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? '';
save.creatures = [['curlet', 'CUR-001'], ['pipkin', 'PIP-001'], ['puddlim', 'PUD-001']].map(([species, variant], i) => ({ id: `art-${i}`, species, variant, rarity: c.families.families[species].variants[variant].rarity, name: ['Sprig', 'Bounce', 'Dewy'][i], spawnTile, isNew: false, active: true, skinId: null }));
fs.writeFileSync(path.join(stage, 'save.json'), JSON.stringify(save));
fs.writeFileSync(path.join(stage, 'settings.json'), JSON.stringify({ windowPreset: 'standard', performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 } }));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: stage }, timeout: 90000, ...(VIDEO ? { recordVideo: { dir: OUT, size: { width: 640, height: 600 } } } : {}) });
const errors = []; const result = { tag, at: new Date().toISOString(), seconds, errors };
try {
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await page.waitForFunction(() => window.pb?.world?.agents?.length === 3, null, { timeout: 90000 });
  // the 'before' takes the greeting out at once, before the first sense tick (0.75 s) can start one
  if (ORIGINAL) await page.evaluate(() => { const w = window.pb.world; for (const r of [w.content.behavior.reactions, ...w.agents.map((a) => a.content.behavior.reactions), ...w.agents.map((a) => a.brain.def.reactions)]) delete r.greet_friend; });
  // slice 5 'before' (--nosig): every body form back on the shared gestures at authored speed, nothing else changed
  if (NOSIG) await page.evaluate(() => { for (const a of window.pb.world.agents) { a.brain.signature = null; a.tempo = 1; } });
  await sleep(2500);
  await page.evaluate(([original, hour, wide]) => {
    const w = window.pb.world;
    // same build, slice-2 changes taken out at runtime: no friend greeting, emotes at their old 20% size
    // slice 3: the trodden path off (grass springs back at the shared rate, nothing drawn)
    if (original) { w.uniforms.uTrail.value.x = 0; w.surface.config = { ...w.surface.config, grassRecovery: 1.4 }; w.content.environment.vfx.emotes = { scale: 0.2, rise: 0.3, life: 1.7 }; }
    w.clock.paused = true; w.clock.hour = hour;
    const spots = [[0.2, 0.6], [1.2, 0.1], [-0.6, -0.4]];
    w.agents.forEach((a, i) => { a.teleport(w.nav.nearestWalkable(spots[i][0], spots[i][1], Infinity)); a.brain.reactionCooldowns?.delete('greet_friend'); const f = w.contextFlags?.get(a); if (f) f.friend = -60; });
    document.querySelectorAll('#pb-ui .pb-toast').forEach((t) => t.classList.remove('show'));
    const cam = w.worldCamera; cam.focusCreature(w.agents[0].id ?? w.agents[0].state?.id ?? 'art-0', true, true);
    if (wide) { cam.stopFollow(); cam.reset(true); } else { cam.desiredViewHeight = cam.minHeight; cam.snap?.(); }
    // a light log of what the lead friend does, to read motion against behaviour
    window.__log = []; let last = '';
    window.__acts = []; const lastAct = {};
    window.__tick2 = setInterval(() => { for (const a of w.agents) { const s = a.anim?.action?.clip ?? '-'; if (s !== lastAct[a.id]) { if (s !== '-') window.__acts.push([+(performance.now() / 1000).toFixed(2), a.species, s, a.tempo]); lastAct[a.id] = s; } } }, 100);
    window.__tick = setInterval(() => { const a = w.agents[0]; const s = `e${w.emotes.live.length}|${a.anim?.base?.clip ?? '?'}|${a.anim?.action?.clip ?? '-'}`; if (s !== last) { window.__log.push([+(performance.now() / 1000).toFixed(2), s]); last = s; } }, 100);
  }, [ORIGINAL, HOUR, WIDE]);
  // --focus=x,z,viewHeight: hold the camera on a spot (the pond, a tree) instead of following the lead friend
  if (FOCUS) { await page.evaluate(([x, z, vh]) => { const cam = window.pb.world.worldCamera; const w = window.pb.world; if (Number.isNaN(x)) { const wa = w.waters[0]; const p = new w.camera.position.constructor(); wa.mesh.getWorldPosition(p); x = p.x; z = p.z; } cam.stopFollow(); cam.setDesiredTarget(x, z); cam.zoomTo(vh, true); cam.snap(); }, FOCUS.split(',').map(Number)); await sleep(300); }
  // --gust=S: a gust every S seconds (first one 1 s in); --nobreeze: the habitat's breeze off (trees still, bushes as authored)
  const GUST = Number((process.argv.find((x) => x.startsWith('--gust=')) ?? '--gust=0').slice(7));
  if (process.argv.includes('--nobreeze')) await page.evaluate(() => { const w = window.pb.world; const c = w.content; const { breeze, ...atm } = c.scene.atmosphere ?? {}; if (breeze) w.setContent({ ...c, scene: { ...c.scene, atmosphere: atm } }, ['scene']); });
  if (GUST > 0) await page.evaluate((s) => { const w = window.pb.world; setTimeout(() => w.wind.triggerGust(), 1000); setInterval(() => w.wind.triggerGust(), s * 1000); }, GUST);
  // technique pass 'before' switches: --noweather (no storm, rainbow or rain mist), --nowater (no drifting cells, caustics, sheen)
  if (NOWEATHER) await page.evaluate(() => { const atm = window.pb.world.content.scene.atmosphere; if (atm) { delete atm.weather; if (atm.mist) delete atm.mist.rain; } });
  if (NOWATER) await page.evaluate(() => { for (const wa of window.pb.world.waters) { wa.uniforms.uDrift.value.x = 0; wa.causticBase = 0; wa.uniforms.uReflectStrength.value = 0; } });
  // --rain=I: a shower of intensity I from the start; --clear-at=S: it stops S seconds in (a rainbow may follow)
  if (RAIN > 0) await page.evaluate(([i, clearAt]) => { const w = window.pb.world; w.weather.setPreview('rain', i); if (clearAt > 0) setTimeout(() => w.weather.setPreview('clear'), clearAt * 1000); }, [RAIN, CLEAR_AT]);
  // slice 6 'before' (--nomist): the habitat's dawn mist taken out, nothing else changed
  if (NOMIST) await page.evaluate(() => { const atm = window.pb.world.content.scene.atmosphere; if (atm) delete atm.mist; });
  // --sweep=from,to: the clock runs from one hour to the other over the recording (a dawn timelapse)
  if (SWEEP) await page.evaluate(([from, to, secs]) => { const w = window.pb.world; const t0 = performance.now(); w.clock.hour = from; window.__sweep = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); w.clock.hour = from + (to - from) * k; }, 50); }, [...SWEEP.split(',').map(Number), seconds]);
  // slice 4 'before': no firefly pools, and fireflies at the size the old perspective-only formula drew from the ortho
  // camera (uSize·uScale/depth), measured once the camera has settled on its final view
  if (ORIGINAL) { await sleep(400); await page.evaluate(() => { const w = window.pb.world; const a = w.ambient; if (!a.ffMat) return; const cam = w.camera; a.poolCfg.strength = 0; a.ffMat.uniforms.uSize.value /= cam.position.distanceTo(w.worldCamera.target) * cam.projectionMatrix.elements[5] * 0.5556; }); }
  result.fireflies = await page.evaluate(() => { const w = window.pb.world; const a = w.ambient; const cam = w.camera; return a.ffMat ? { ortho: !!cam.isOrthographicCamera, size: a.ffMat.uniforms.uSize.value, scale: a.ffMat.uniforms.uScale.value, night: +a.ffMat.uniforms.uNight.value.toFixed(2), visible: a.fireflies.visible, count: a.ffSeed.length, p11: +cam.projectionMatrix.elements[5].toFixed(4), camDist: +cam.position.length().toFixed(2) } : null; });
  if (LAYOUT) result.layout = await page.evaluate(() => { const w = window.pb.world; return { props: w.props.map((p) => [p.def.id ?? p.key, ...p.slot.pos.map((v) => +v.toFixed(2))]), waters: w.waters.map((wa) => wa.rect), agents: w.agents.map((a) => [a.id, +a.pos.x.toFixed(2), +a.pos.z.toFixed(2)]) }; });
  if (WALK) {
    // a directed walk: the lead friend starts at A and is called to B (the same call a click on the ground makes); the rest stay out of the way
    const [ax, az, bx, bz] = WALK.split(',').map(Number);
    result.before = await page.evaluate(([ax, az, bx, bz]) => {
      const w = window.pb.world; const a = w.agents[0];
      w.agents.slice(1).forEach((o, i) => o.teleport(w.nav.nearestWalkable(-1.6 + i * 0.5, -1.6, Infinity)));
      a.teleport(w.nav.nearestWalkable(ax, az, Infinity));
      w.worldCamera.focusCreature(a.id, true, true);
      const target = w.agents[0].pos.clone().set(bx, 0, bz); a.brain.reactionCooldowns?.delete('call'); w.call(target);
      return { surface: { ...w.surfaceEvents }, causal: { ...w.causal } };
    }, [ax, az, bx, bz]);
  }
  // ── Living World samples (ADR 0066) ──
  // --nolive: the same build with the samples taken out at runtime (no living block, no new reactions, no double-take/melt beats)
  if (process.argv.includes('--nolive')) await page.evaluate(() => {
    const w = window.pb.world;
    const defs = [w.content.behavior, ...w.agents.map((a) => a.content.behavior), ...w.agents.map((a) => a.brain.def)];
    const strip = (steps) => steps.filter((s) => !(s.do === 'anim' && (s.clip === 'double_take' || s.clip === 'melt'))).map((s) => s.then ? { ...s, then: strip(s.then) } : s);
    for (const d of new Set(defs)) {
      delete d.living;
      for (const id of ['follow_gaze', 'greet_cursor', 'wonder_rainbow', 'watch_sunset']) delete d.reactions[id];
      for (const r of Object.values(d.reactions)) r.steps = strip(r.steps);
      for (const bh of Object.values(d.behaviors)) bh.steps = strip(bh.steps);
      if (d.reactions.pet) d.reactions.pet.steps = [{ do: 'face', target: 'camera' }, { do: 'signature', else: [{ do: 'anim', clip: 'curl_wiggle' }] }, { do: 'needs', joy: 0.1 }];
    }
  });
  const LIVE = (process.argv.find((x) => x.startsWith('--live=')) ?? '').slice(7);
  // the screen point (window px) of a world point, for real mouse moves
  const screenOf = (x, y, z) => page.evaluate(([x, y, z]) => { const w = window.pb.world; const v = w.camera.position.clone().set(x, y, z).project(w.camera); const r = w.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y, z]);
  const lead = () => page.evaluate(() => { const a = window.pb.world.agents[0]; return [a.pos.x, a.pos.y, a.pos.z, a.rig.worldHeight]; });
  let liveRun = null;
  let mouseAt = null; const mv = async (x, y, o) => { mouseAt = [x, y]; await page.mouse.move(x, y, o); };
  // --live=take: a leaf drops beside the lead friend every 5 s (double-take; the friends near it follow its look)
  if (LIVE === 'take') await page.evaluate(() => { const w = window.pb.world; const drop = () => { const a = w.agents[0]; const c = w.camera.position; const dx = c.x - a.pos.x, dz = c.z - a.pos.z, l = Math.hypot(dx, dz) || 1; w.dropLeaf(a.pos.x + (dx / l) * 0.5 - (dz / l) * 0.35, a.pos.z + (dz / l) * 0.5 + (dx / l) * 0.35, { height: 0.9 }); }; setTimeout(drop, 800); window.__drops = setInterval(drop, 5000); });
  // --live=rainbow: a rainbow comes out 1 s in (the shower-ending rainbow, at once)
  if (LIVE === 'rainbow') await page.evaluate(() => { const w = window.pb.world; setTimeout(() => w.weatherMoments.showRainbow(), 3000); });
  // --live=sunset: the clock reaches the golden hour 1.5 s in
  if (LIVE === 'sunset') await page.evaluate(() => { const w = window.pb.world; w.clock.hour = 17.2; setTimeout(() => { w.clock.hour = 17.6; }, 3000); });
  // --follow-reactor=ID: the camera moves to the first friend that starts reaction ID (a moment caught close up)
  const REACTOR = (process.argv.find((x) => x.startsWith('--follow-reactor=')) ?? '').slice(17);
  if (REACTOR) await page.evaluate((id) => { const w = window.pb.world; const t = setInterval(() => { const a = w.agents.find((x) => x.brain.current?.kind === 'reaction' && x.brain.current.id === id); if (a) { clearInterval(t); w.worldCamera.focusCreature(a.id, true, true); w.worldCamera.desiredViewHeight = w.worldCamera.minHeight; } }, 50); }, REACTOR);
  // --live=cursor: a real mouse arrives beside the lead friend (after being away), circles it slowly, rests on it (petting), and leaves
  if (LIVE === 'cursor') liveRun = (async () => {
    // the film stands in 0.8 s for the 20 s a player is away (behavior.living.cursor.greetAfter), so the return fits the recording
    await page.evaluate(() => { for (const a of window.pb.world.agents) if (a.content.behavior.living?.cursor) a.content.behavior.living.cursor.greetAfter = 0.8; const c = window.pb.world.content.behavior.living?.cursor; if (c) c.greetAfter = 0.8; });
    mouseAt = null; await page.mouse.move(5, 5); await page.evaluate(() => window.pb.world.renderer.domElement.dispatchEvent(new PointerEvent('pointerleave'))); await sleep(900); // the pointer has left the little window
    const path = [];
    for (let i = 0; i <= 60; i++) { const ang = -0.6 + (i / 60) * Math.PI * 1.3; path.push([-Math.cos(ang) * 0.9, Math.sin(ang) * 0.9]); }
    // the cursor comes back on the ground between the lead friend and the camera (nobody else can be under it there)
    const toCam = await page.evaluate(() => { const w = window.pb.world; const a = w.agents[0]; const c = w.camera.position; const l = Math.hypot(c.x - a.pos.x, c.z - a.pos.z) || 1; return [(c.x - a.pos.x) / l, (c.z - a.pos.z) / l]; });
    let [x, y, z] = await lead(); let [sx, sy] = await screenOf(x + toCam[0] * 0.8, y, z + toCam[1] * 0.8); await mv(sx, sy, { steps: 8 });
    result.arrivalPick = await page.evaluate(() => { const w = window.pb.world; return w.cursor ? w.cursor.toArray().map((v) => +v.toFixed(2)) : null; });
    await sleep(2200);
    for (const [dx, dz] of path) { [x, y, z] = await lead(); [sx, sy] = await screenOf(x + dx, y, z + dz); await mv(sx, sy, { steps: 2 }); await sleep(70); }
    await sleep(600);
    let h; [x, y, z, h] = await lead(); [sx, sy] = await screenOf(x, y + h * 0.5, z); await mv(sx, sy, { steps: 6 });
    for (let k = 0; k < 40; k++) { await sleep(100); [x, y, z, h] = await lead(); [sx, sy] = await screenOf(x, y + h * 0.5, z); await mv(sx, sy); }
    mouseAt = null; await page.mouse.move(5, 5, { steps: 6 }); await page.evaluate(() => window.pb.world.renderer.domElement.dispatchEvent(new PointerEvent('pointerleave')));
  })();
  if (FRAMES) {
    const n = Math.round(seconds * 1000 / GAP);
    result.frames = [];
    for (let i = 0; i < n; i++) { const t0 = Date.now(); result.frames.push([await page.evaluate(() => +(performance.now() / 1000).toFixed(3)), mouseAt]); await page.screenshot({ path: path.join(OUT, `f${String(i).padStart(3, '0')}.png`), clip: { x: 120, y: 90, width: 400, height: 380 } }); const left = GAP - (Date.now() - t0); if (left > 0) await sleep(left); }
  } else await sleep(seconds * 1000);
  if (liveRun) await liveRun.catch((e) => errors.push(String(e).slice(0, 300)));
  result.living = await page.evaluate(() => { const w = window.pb.world; clearInterval(window.__drops); return { ...w.living, perceived: w.agents.map((a) => [a.species, Object.fromEntries(Object.entries(a.perceived ?? {}).filter(([k]) => ['notice_leaf', 'follow_gaze', 'greet_cursor', 'wonder_rainbow', 'watch_sunset'].includes(k)).map(([k, v]) => [k, v.noticed]))]) }; });
  result.log = await page.evaluate(() => { clearInterval(window.__tick); return window.__log; });
  // --strike-shot: the same frame just before and at the peak of a lightning strike (the storm's own config)
  if (process.argv.includes('--strike-shot')) {
    await page.screenshot({ path: path.join(OUT, 'strike-calm.png') });
    await page.evaluate(() => { const w = window.pb.world; const s = w.content.scene.atmosphere?.weather?.storm; if (s) w.weatherMoments.strike(s); });
    await sleep(25);
    await page.screenshot({ path: path.join(OUT, 'strike-flash.png') });
  }
  // --rainbow-shot: the rainbow at full strength (as it is ~10 s after a shower ends)
  if (process.argv.includes('--rainbow-shot')) { await page.evaluate(() => window.pb.world.weatherMoments.showRainbow()); await sleep(6000); await page.screenshot({ path: path.join(OUT, 'rainbow.png') }); }
  // --eval=FILE: run a page expression from a file at the end and keep its value (diagnostics)
  const EVAL = (process.argv.find((x) => x.startsWith('--eval=')) ?? '').slice(7);
  if (EVAL) result.eval = await page.evaluate(fs.readFileSync(EVAL, 'utf8'));
  result.moments = await page.evaluate(() => { const m = window.pb.world.weatherMoments; return { strikes: m.strikes, claps: m.claps, rainbow: +m.rainbow.toFixed(3) }; });
  result.actions = await page.evaluate(() => { clearInterval(window.__tick2); return window.__acts; });
  if (WALK) {
    // the default habitat view a player sees, a moment after the walk: does the meadow remember?
    await page.evaluate(() => { const w = window.pb.world; w.worldCamera.stopFollow(); w.worldCamera.reset(true); });
    await sleep(600);
    await page.screenshot({ path: path.join(OUT, 'overview.png') });
  }
  if (WALK) result.after = await page.evaluate(() => { const w = window.pb.world; const d = w.surface.data; let max = 0, n = 0; for (let i = 6; i < d.length; i += 7) { max = Math.max(max, d[i]); if (d[i] > 0.05) n++; } return { surface: { ...w.surfaceEvents }, causal: { ...w.causal }, trail: { max: +max.toFixed(3), cells: n, recovery: w.surface.config.grassRecovery, strength: w.uniforms.uTrail.value.x, live: w.uniforms.uSurfaceLook.value.x } }; });
  if (PERF) {
    result.perf = await page.evaluate(async () => {
      const w = window.pb.world; const times = []; const gpus = []; let last = performance.now();
      await new Promise((done) => { const step = (t) => { times.push(t - last); last = t; const g = w.gpu?.lastMs; if (Number.isFinite(g)) gpus.push(g); if (times.length < 600) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
      times.sort((a, b) => a - b); gpus.sort((a, b) => a - b); const info = w.renderer.info.render;
      return { fps: +(1000 / (times.reduce((s, x) => s + x, 0) / times.length)).toFixed(2), p50: +times[300].toFixed(2), p95: +times[570].toFixed(2), calls: info.calls, triangles: info.triangles, gpuP50: gpus.length ? +gpus[gpus.length >> 1].toFixed(3) : null };
    });
  }
} catch (err) { result.error = String(err?.stack ?? err).slice(0, 1200); }
finally { try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {} try { fs.rmSync(stage, { recursive: true, force: true }); } catch {} }
fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ log: (result.log ?? []).slice(0, 30), perf: result.perf ?? null, errors: errors.length, error: result.error ?? null }));
