/**
 * Living gardens — recovery validation in the real built Electron runtime.
 *
 * Usage (after `npm run build`):
 *   node tools/living-gardens/validate-runtime.mjs --phase=solo
 *   node tools/living-gardens/validate-runtime.mjs --phase=connected
 *
 * Everything runs in disposable staged copies of the built app with isolated PB_USER_DATA profiles.
 * Nothing in the real player profile, content/ or dist/ is edited. Reports and clean previews are
 * written under reports/production/living-gardens/recovery/.
 */
import { _electron } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts';
import { loadContent } from '../../tests/helpers.ts';
import { gardenIds } from '../../tests/gardenFixtures.ts';

const ROOT = process.cwd();
// --out=<repo-relative dir> redirects every artefact (default: the 2026-12-18 recovery evidence folder).
const OUT_REL = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] ?? 'reports/production/living-gardens/recovery';
const OUT = path.join(ROOT, OUT_REL);
const phaseArg = process.argv.find((a) => a.startsWith('--phase='));
const PHASE = phaseArg ? phaseArg.split('=')[1] : 'all';
if (!['solo', 'connected', 'all'].includes(PHASE)) throw new Error('phase must be solo, connected or all');
// --only=a,b limits the solo phase to those habitats; --solo-out=<repo-relative dir> writes solo captures and
// runtime-solo.json there instead of recovery/solo (used by the 2026-12-18 habitat art correction evidence).
const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.split('=')[1] ?? '').split(',').filter(Boolean);
const SOLO_OUT = process.argv.find((a) => a.startsWith('--solo-out='))?.split('=')[1] ?? OUT_REL + '/solo';
fs.mkdirSync(path.join(ROOT, SOLO_OUT), { recursive: true });
fs.mkdirSync(path.join(OUT, 'solo'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'weather'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'connected'), { recursive: true });

const base = loadContent();
const ORIG_ENV = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/environment.json'), 'utf8'));
const origins = base.environment.world.slots.map((s) => s.origin);
const groups = [];
for (let start = 0; start < gardenIds.length; start += origins.length) {
  groups.push({
    id: 'G' + (groups.length + 1),
    start,
    habitats: origins.map((origin, i) => ({ id: gardenIds[(start + i) % gardenIds.length], origin })),
  });
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const writeJson = (name, value) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(value, null, 2) + '\n');

function createStage() {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-living-gardens-'));
  const runtime = path.join(fixture, 'app');
  fs.mkdirSync(runtime);
  for (const file of ['electron', 'content', 'package.json']) {
    fs.cpSync(path.join(ROOT, file), path.join(runtime, file), { recursive: true });
  }
  fs.symlinkSync(path.join(ROOT, 'dist'), path.join(runtime, 'dist'), 'junction');
  const acl = spawnSync('icacls', [fixture, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q', '/L'], { windowsHide: true });
  if (acl.status !== 0) throw new Error('icacls fixture staging failed');
  return { fixture, runtime };
}

function configureWorld(stage, config) {
  const env = JSON.parse(JSON.stringify(ORIG_ENV));
  if (config) {
    env.world.slots = config.habitats.map((h) => ({ scene: h.id, origin: h.origin }));
    env.world.atmosphereFrom = config.habitats[0].id;
  }
  fs.writeFileSync(path.join(stage.runtime, 'content/environment.json'), JSON.stringify(env, null, 2) + '\n');
}

function fixtureProfile(stage, name, opts = {}) {
  const profile = path.join(stage.fixture, 'profiles', name);
  fs.mkdirSync(profile, { recursive: true });
  const save = newSave(Date.now());
  save.onboarding = 'done';
  save.settings.sound = false;
  save.points = 100;
  save.lifetime = 100;
  if (opts.creatures) {
    save.collection.slots = 3;
    save.creatures = opts.creatures.map((spawnTile, i) => ({
      id: 'fixture-' + i, species: 'curlet', variant: 'CUR-00' + (i + 1),
      rarity: i === 3 ? 'uncommon' : 'common', name: 'Friend ' + i, spawnTile, isNew: false, active: true, skinId: null,
    }));
  }
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
    windowPreset: 'max',
    performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
  }));
  return profile;
}

async function launchWorld(stage, profile, args, expectedAgents = 0) {
  const app = await _electron.launch({
    args: ['.', '--no-sandbox', ...args], cwd: stage.runtime,
    env: { ...process.env, PB_USER_DATA: profile }, timeout: 120000,
  });
  const errors = [];
  const page = await app.firstWindow({ timeout: 90000 });
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 500)));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(-500)); });
  await page.waitForFunction((n) => window.pb?.world?.resolvedTiles?.length > 0 && window.pb.world.agents.length >= n, expectedAgents, { timeout: 120000 });
  return { app, page, errors };
}

async function measurePerf(page, frames = 180) {
  return page.evaluate(async (n) => {
    const w = window.pb.world;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const times = [];
    const gpu = [];
    let previous = performance.now();
    await new Promise((done) => {
      let count = 0;
      const tick = (now) => {
        const dt = now - previous;
        previous = now;
        if (count > 0) {
          times.push(dt);
          if (Number.isFinite(w.gpu?.lastMs)) gpu.push(w.gpu.lastMs);
        }
        count++;
        if (count < n) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    const sorted = (values) => values.slice().sort((a, b) => a - b);
    const at = (values, p) => values.length ? +(values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))]).toFixed(3) : null;
    const ts = sorted(times);
    const gs = sorted(gpu);
    const gl = w.renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      frames: times.length,
      frameP50Ms: at(ts, 0.5), frameP95Ms: at(ts, 0.95), frameP99Ms: at(ts, 0.99),
      fpsMedian: ts.length ? +(1000 / at(ts, 0.5)).toFixed(2) : null,
      fpsLow5: ts.length ? +(1000 / at(ts, 0.95)).toFixed(2) : null,
      gpuP50Ms: at(gs, 0.5), gpuP95Ms: at(gs, 0.95), gpuSamples: gs.length,
      calls: w.renderer.info.render.calls, triangles: w.renderer.info.render.triangles,
      points: w.renderer.info.render.points, lines: w.renderer.info.render.lines,
      geometries: w.renderer.info.memory.geometries, textures: w.renderer.info.memory.textures,
      programs: w.renderer.info.programs?.length ?? null, pixelRatio: w.renderer.getPixelRatio(),
      gpuRenderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      viewport: [innerWidth, innerHeight], quality: w.graphicsQuality, focused: document.hasFocus(), visibility: document.visibilityState,
      heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null,
    };
  }, frames);
}

const CAMERA_PROBE = () => {
  const p = window.pb.world.worldCamera.probe();
  return { viewHeight: p.viewHeight, desiredViewHeight: p.desiredViewHeight, state: p.state, followId: p.followId, minHeight: p.minHeight, maxHeight: p.maxHeight, habitatHeight: p.habitatHeight, worldHeight: p.worldHeight, target: p.target, zoom: p.zoom, yawDeg: p.yawDeg, pitchDeg: p.pitchDeg, visibleTiles: p.visibleTiles, totalChunks: p.totalChunks, projection: p.projection };
};

async function cameraScenario(page) {
  const probe = () => page.evaluate(CAMERA_PROBE);
  const initial = await probe();
  await page.mouse.move(480, 360);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -120); await sleep(60); }
  await sleep(1000);
  const zoomIn = await probe();
  for (let i = 0; i < 32; i++) { await page.mouse.wheel(0, 120); await sleep(35); }
  await sleep(1100);
  const zoomOut = await probe();
  await page.evaluate(() => window.pb.world.worldCamera.reset(true));
  await sleep(650);
  const beforeDrag = await probe();
  await page.mouse.move(480, 360);
  await page.mouse.down();
  await page.mouse.move(560, 320, { steps: 12 });
  await page.mouse.up();
  await sleep(900);
  const afterDrag = await probe();
  const panDistance = Math.hypot(afterDrag.state.x - beforeDrag.state.x, afterDrag.state.z - beforeDrag.state.z);
  const checks = {
    orthographicProjection: String(initial.projection).toLowerCase() === 'orthographic',
    zoomRangeWiderThan3x: initial.maxHeight / initial.minHeight > 3,
    wheelInReducesViewHeight: zoomIn.viewHeight < initial.viewHeight * 0.95,
    wheelOutIncreasesViewHeight: zoomOut.viewHeight > initial.viewHeight * 1.05,
    zoomClampedToMax: zoomOut.desiredViewHeight <= zoomOut.maxHeight * 1.001,
    dragPansTarget: panDistance > 0.05,
    dragKeepsZoom: Math.abs(afterDrag.desiredViewHeight - beforeDrag.desiredViewHeight) <= 0.001 * Math.max(1, beforeDrag.desiredViewHeight),
    dragStaysOrthographic: aspectEqual(afterDrag.projection, beforeDrag.projection),
  };
  function aspectEqual(a, b) { return String(a) === String(b); }
  await page.evaluate(() => window.pb.world.worldCamera.reset(true));
  await sleep(500);
  return { initial, zoomIn, zoomOut, beforeDrag, afterDrag, panDistance: +panDistance.toFixed(3), checks, ok: Object.values(checks).every(Boolean) };
}

async function rotorScenario(page, id) {
  const prepare = await page.evaluate(() => {
    const w = window.pb.world;
    const prop = w.props.find((p) => p.rotor);
    if (!prop) return null;
    const orig = w.update.bind(w);
    window.__lgStep = (dt) => orig(dt, { presentation: true });
    window.__lgLive = false;
    w.update = (...args) => { if (window.__lgLive) orig(...args); };
    const d = prop.def.rotor, axis = d.axis;
    return {
      object: prop.objectId, propKey: prop.key, axis, rate: d.rate, windGain: d.wind, response: d.response,
      parts: d.parts.length, pivot: d.pivot,
      start: { angle: prop.rotor.group.rotation[axis], speed: prop.rotor.speed, rain: w.weather.rain, hour: w.clock.hour, time: w.time },
    };
  });
  if (!prepare) return { ok: false, error: 'no rotor prop found' };
  const transition = await page.evaluate(() => {
    const w = window.pb.world;
    w.clock.hour = 18.7;
    w.setWeatherPreview('rain', 1);
    return { hourSet: w.clock.hour };
  });
  const samples = [];
  for (let i = 0; i < 160; i++) {
    await page.evaluate(() => window.__lgStep(0.04));
    if (i % 10 === 9 || i === 0) {
      samples.push(await page.evaluate(() => {
        const w = window.pb.world, prop = w.props.find((p) => p.rotor), axis = prop.def.rotor.axis;
        return { angle: +prop.rotor.group.rotation[axis].toFixed(5), speed: +prop.rotor.speed.toFixed(5), rain: +w.weather.rain.toFixed(4), hour: +w.clock.hour.toFixed(4), windBase: +w.wind.values.base.toFixed(4), gust: +(w.wind.values.gust ?? 0).toFixed(4), time: +w.time.toFixed(3) };
      }));
      if (samples.length) samples[samples.length - 1].step = i + 1;
    }
  }
  const end = await page.evaluate(() => {
    const w = window.pb.world, prop = w.props.find((p) => p.rotor), axis = prop.def.rotor.axis;
    const air = w.windAt(prop.group.position.x, prop.group.position.z);
    const targetRate = prop.def.rotor.rate + prop.def.rotor.wind * Math.hypot(air.x, air.z) * (1 + air.gust * w.content.environment.wind.gustStrength);
    const out = { angle: prop.rotor.group.rotation[axis], speed: prop.rotor.speed, targetRate, rain: w.weather.rain, hour: w.clock.hour, time: w.time };
    return out;
  });
  await sleep(500);
  await page.screenshot({ path: path.join(OUT, 'weather', id + '.png') });
  const angleTravel = end.angle - prepare.start.angle;
  const endSpeed = end.speed;
  const authoredDirection = Math.sign(prepare.rate || prepare.windGain);
  const checks = {
    rotatesInStillAirWeatherCycle: Math.abs(angleTravel) > 0.2,
    speedChangesWithAirMotion: Math.abs(endSpeed - prepare.start.speed) > 0.005,
    rainRamped: prepare.start.rain < 0.2 && end.rain > 0.9,
    hourAdvanced: end.time > prepare.start.time + 6,
    finiteState: [end.angle, endSpeed, prepare.start.angle, prepare.start.speed].every(Number.isFinite),
    rotationDirectionMatchesAuthoredDrive: Math.sign(angleTravel) === authoredDirection,
    // Angular speed is damped toward a moving wind target (response seconds), so compare with a lag tolerance.
    speedTracksWindDrivenTarget: Math.abs(endSpeed - end.targetRate) <= Math.max(0.05, Math.abs(end.targetRate) * 0.25),
  };
  return { ok: Object.values(checks).every(Boolean), checks, prepare, transition, samples, end: { ...end, angleTravel: +angleTravel.toFixed(5), endSpeed: +endSpeed.toFixed(5), targetRate: +end.targetRate.toFixed(5), errorFromTarget: +Math.abs(endSpeed - end.targetRate).toFixed(6) } };
}

function trimProbe(probe) {
  return {
    world: probe.world, camera: probe.camera, adaptive: probe.adaptive,
    workload: { agents: probe.workload?.agents, physicalColliders: probe.workload?.physicalColliders, physicsHz: probe.workload?.physicsHz },
    renderer: probe.renderer, gpuEstimate: probe.gpuEstimate, surface: probe.surface,
  };
}

async function probeWorld(page) {
  return page.evaluate(() => {
    const w = window.pb.world;
    const rotors = w.props.filter((p) => p.rotor).map((p) => ({ object: p.objectId, key: p.key, axis: p.def.rotor.axis, rate: p.def.rotor.rate, windGain: p.def.rotor.wind, response: p.def.rotor.response, parts: p.def.rotor.parts.length, angle: p.rotor.group.rotation[p.def.rotor.axis], speed: p.rotor.speed }));
    const tiles = w.tiles.map((tile) => ({ id: tile.id, owner: tile.id.split(':').length > 1 ? tile.id.split(':')[0] : w.content.scene.meta.id, water: tile.water ? { deep: '#' + tile.water.uniforms.uDeep.value.getHexString(), shallow: '#' + tile.water.uniforms.uShallow.value.getHexString(), radiance: tile.water.uniforms.uRadiance.value } : null }));
    return {
      sceneId: w.content.scene.meta.id, sceneTitle: w.content.scene.label ?? w.content.scene.meta.title ?? null,
      tiles: w.resolvedTiles.length, tileViews: w.tiles.length, viewport: [innerWidth, innerHeight], quality: w.graphicsQuality, mode: w.mode,
      agents: w.agents.map((a) => ({ id: a.id, species: a.species, variant: a.variant, pos: a.pos.toArray().map((v) => +v.toFixed(3)), resting: !!a.paused })),
      props: w.props.length, rotors, waters: w.waters.length, tilesWithWater: tiles.filter((t) => t.water), distinctWaterDeep: [...new Set(tiles.filter((t) => t.water).map((t) => t.water.deep))],
      waterByHabitat: Object.keys(w.content.scene.waterByHabitat ?? {}), atmosphereKeys: Object.keys(w.content.scene.atmosphere ?? {}),
      sceneLightSource: w.content.behavior.living ? null : undefined,
      rendererInfo: w.runtimeProbe().renderer, cameraProbe: w.worldCamera.probe(),
      contentCounts: { scenesRegistered: Object.keys(w.content.scene ? {} : {}).length === 0 ? undefined : undefined },
      probe: w.runtimeProbe(),
    };
  }).then((r) => ({ ...r, probe: trimProbe(r.probe) }));
}

async function runSolo(stage) {
  const report = { at: new Date().toISOString(), renderer: 'Built Electron desktop, PocketWorld desktop mode, Max 960x720, high, adaptive off, focused 60 FPS, empty roster fixture. Frame sample 180 RAF intervals after 2.6 s warm-up. Short samples, not a soak.', entries: [], camera: null, rotor: [], errors: [] };
  for (const id of gardenIds.filter((g) => !ONLY.length || ONLY.includes(g))) {
    configureWorld(stage, null);
    const profile = fixtureProfile(stage, 'solo-' + id, {});
    const { app, page, errors } = await launchWorld(stage, profile, ['--scene=' + id], 0);
    const entry = { id, errors };
    try {
      await sleep(2600);
      entry.perf = await measurePerf(page, 180);
      entry.world = await probeWorld(page);
      if (id === 'ember-valley') {
        report.camera = { scene: id, ...(await cameraScenario(page)) };
      }
      await page.evaluate(() => { document.querySelector('#pb-ui')?.setAttribute('hidden', ''); });
      await sleep(500);
      entry.screenshot = SOLO_OUT + '/' + id + '.png';
      await page.screenshot({ path: path.join(ROOT, entry.screenshot) });
      if (id === 'countryside-waterfall-village' || id === 'clockwork-botanical-garden') {
        report.rotor.push({ id, ...(await rotorScenario(page, id)) });
      }
      if (errors.length) report.errors.push({ id, errors });
      console.log('[solo]', id, 'fps', entry.perf.fpsMedian, 'p95', entry.perf.frameP95Ms, 'gpu', entry.perf.gpuP50Ms, 'calls', entry.perf.calls, 'tris', entry.perf.triangles, 'errors', errors.length);
    } catch (error) {
      entry.failure = String(error?.stack ?? error).slice(0, 1500);
      report.errors.push({ id, error: entry.failure });
      console.error('[solo-fail]', id, entry.failure);
    } finally {
      await app.close();
      report.entries.push(entry);
      fs.writeFileSync(path.join(ROOT, SOLO_OUT, 'runtime-solo.json'), JSON.stringify(report, null, 2) + '\n');
    }
  }
  return report;
}

const wait = (page, ms) => page.waitForTimeout(ms);

async function runConnected(stage) {
  const report = { at: new Date().toISOString(), renderer: 'Built Electron desktop, --world=lab through the real fetchWorldContent path; staged fixture overrides only environment.world.slots and world.atmosphereFrom to each 4-garden group. Four saved Curlet fixtures (one per habitat spawn), max 960x720, high. Frame sample 180 RAF intervals after warm-up. Short samples, not a soak.', groups: [], errors: [] };
  for (let gi = 0; gi < groups.length; gi++) {
    const group = groups[gi];
    configureWorld(stage, group);
    const spawnTiles = group.habitats.map((h) => {
      const scene = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/scenes/' + h.id + '.json'), 'utf8'));
      return h.id + ':' + scene.tiles[0].id;
    });
    const profile = fixtureProfile(stage, 'connected-' + group.id, { creatures: spawnTiles });
    const { app, page, errors } = await launchWorld(stage, profile, ['--world=lab'], 4);
    const entry = { id: group.id, habitats: group.habitats, errors };
    try {
      await sleep(2600);
      entry.perf = await measurePerf(page, 180);
      entry.world = await probeWorld(page);
      console.log('[connected]', group.id, 'tiles', entry.world.tiles, 'agents', entry.world.agents.length, 'fps', entry.perf.fpsMedian, 'p95', entry.perf.frameP95Ms, 'gpu', entry.perf.gpuP50Ms, 'calls', entry.perf.calls, 'tris', entry.perf.triangles);

      // Place one friend at a reachable local observation point per habitat, then fit the whole 36-tile world for the clean preview.
      const homes = await page.evaluate((ids) => {
        const w = window.pb.world;
        const homes = [];
        for (let i = 0; i < ids.length; i++) {
          const a = w.agents[i];
          const owner = ids[i];
          const poi = w.pois.find((p) => p.cell && p.kind === 'anchor' && p.tags.includes('observe') && p.tileId.split(':')[0] === owner);
          if (!poi) throw new Error('no reachable observe POI for ' + owner);
          a.paused = true;
          a.brain.interrupt(600);
          a.teleport(w.nav.get(poi.cell.gx, poi.cell.gz));
          homes.push({ owner, poiId: poi.id, x: poi.x, y: poi.y, z: poi.z, cell: poi.cell });
        }
        window.__lgHomes = homes;
        return homes.map((h) => ({ owner: h.owner, poiId: h.poiId, x: h.x, z: h.z }));
      }, group.habitats.map((h) => h.id));
      entry.homes = homes;
      await page.evaluate(() => { document.querySelector('#pb-ui')?.setAttribute('hidden', ''); const hud = document.querySelector('#hud'); if (hud) hud.style.display = 'none'; window.pb.world.worldCamera.focusWorld(true); });
      await sleep(800);
      entry.screenshot = OUT_REL + '/connected/' + group.id + '.png';
      await page.screenshot({ path: path.join(ROOT, entry.screenshot) });
      entry.fitCamera = await page.evaluate(CAMERA_PROBE);

      // Freeze the resident update loop and advance the same PocketWorld deterministically.
      await page.evaluate(() => {
        const w = window.pb.world;
        const orig = w.update.bind(w);
        window.__lgOrig = orig;
        w.update = (...args) => { if (window.__lgLive) orig(...args); };
        window.__lgLive = false;
        window.__lgStep = (dt, presentation = false) => orig(dt, { presentation });
      });

      entry.crossHabitatNavigation = await page.evaluate(() => {
        const w = window.pb.world, homes = window.__lgHomes;
        const cellsFor = (h) => w.nav.get(h.cell.gx, h.cell.gz);
        let best = null;
        for (let i = 0; i < homes.length; i++) for (let j = 0; j < homes.length; j++) {
          if (homes[i].owner === homes[j].owner) continue;
          const pathCells = w.nav.findPath(cellsFor(homes[i]), cellsFor(homes[j]));
          if (pathCells && (!best || pathCells.length < best.pathCells)) best = { i, j, pathCells: pathCells.length };
        }
        if (!best) return { ok: false, error: 'no cross-habitat route between home POIs' };
        const a = w.agents[best.i];
        a.teleport(cellsFor(homes[best.i]));
        a.paused = true;
        a.brain.interrupt(3600);
        const target = homes[best.j];
        const started = a.gatherAt(target.x, target.y, target.z, 3600);
        const visitedOwners = [homes[best.i].owner];
        const visitedTiles = [];
        let staticContacts = 0, steps = 0;
        if (started) {
          for (; steps < 4200; steps++) {
            window.__lgStep(1 / 30, false);
            const cell = w.nav.cellAt(a.pos.x, a.pos.z);
            if (cell?.tileId && visitedTiles[visitedTiles.length - 1] !== cell.tileId) visitedTiles.push(cell.tileId);
            const owner = cell?.tileId?.split(':')[0];
            if (owner && visitedOwners[visitedOwners.length - 1] !== owner) visitedOwners.push(owner);
            if (a.physical.intersectsStatic()) staticContacts++;
            if (!a.moving()) break;
          }
        }
        const distanceToTarget = +Math.hypot(a.pos.x - target.x, a.pos.z - target.z).toFixed(3);
        const result = {
          agentId: a.id, fromHabitat: homes[best.i].owner, fromPoi: homes[best.i].poiId, toHabitat: target.owner, toPoi: target.poiId,
          plannedPathCells: best.pathCells, pathStarted: started, steps, simulatedSeconds: +(steps / 30).toFixed(2),
          visitedHabitatsInOrder: visitedOwners, distinctTilesVisited: visitedTiles.length, crossedHabitatSeam: visitedOwners.includes(target.owner) && visitedOwners.length > 1,
          arrived: distanceToTarget < 0.3, distanceToTarget, stillMoving: a.moving(), blocked: a.blocked,
          staticContactSamples: staticContacts, finalOwner: w.nav.cellAt(a.pos.x, a.pos.z)?.tileId?.split(':')[0] ?? null,
        };
        // blockedStop is an engine diagnostic: on a fence-side POI this run can set it on the final skin-width approach.
        // The acceptance criterion is real arrival at the requested POI in the target habitat without an active path.
        result.ok = result.pathStarted && result.crossedHabitatSeam && result.arrived && !result.stillMoving && result.finalOwner === target.owner;
        a.paused = true;
        return result;
      });
      console.log('[connected]', group.id, 'cross-habitat', JSON.stringify({ ok: entry.crossHabitatNavigation.ok, from: entry.crossHabitatNavigation.fromHabitat, to: entry.crossHabitatNavigation.toHabitat, steps: entry.crossHabitatNavigation.steps, visited: entry.crossHabitatNavigation.visitedHabitatsInOrder, contacts: entry.crossHabitatNavigation.staticContactSamples, arrived: entry.crossHabitatNavigation.arrived }));

      entry.habitatDiscoveries = await page.evaluate(() => {
        const w = window.pb.world, homes = window.__lgHomes;
        const discoveries = w.content.behavior.living.discoveries;
        for (const key of Object.keys(discoveries)) discoveries[key].chance = 1;
        const rows = [];
        for (let i = 0; i < homes.length; i++) {
          for (const other of w.agents) other.paused = true;
          const a = w.agents[i];
          a.teleport(w.nav.get(homes[i].cell.gx, homes[i].cell.gz));
          a.poi = null; a.paused = false; a.aiInterval = 0;
          a.brain.paused = false; a.brain.sleeping = false; a.brain.needs.energy = 1;
          a.brain.interrupt(0); a.brain.force('explore_object');
          // Adaptive cadence can defer the first brain decision by a few frames; advance until the forced behavior starts.
          let framesToChoose = 0;
          for (; framesToChoose < 180; framesToChoose++) {
            window.__lgStep(1 / 30, false);
            if (a.brain.current?.id === 'explore_object' && a.poi) break;
          }
          const cur = a.brain.current, poi = a.poi;
          const chosenOwner = poi?.tileId?.split(':')[0] ?? null;
          const local = chosenOwner ? discoveries[chosenOwner] : null;
          const expected = discoveries[homes[i].owner];
          // Brain.nextStep executes the top (last) frame first; continueWith unshifts the local coda beneath it.
          const localStackIndex = cur && local ? cur.stack.findIndex((frame) => frame.steps === local.steps) : -1;
          const localQueued = localStackIndex === 0 && cur.stack.length >= 2 &&
            cur.stack[cur.stack.length - 1].steps === w.content.behavior.behaviors.explore_object.steps;
          rows.push({
            agentId: a.id, homeHabitat: homes[i].owner, behavior: cur?.id ?? null, chosenPoi: poi?.id ?? null, chosenOwner,
            framesToChoose: framesToChoose + 1,
            chosenTags: poi?.tags ?? [], localTags: local?.tags ?? [], localStepsQueuedBelowBehavior: localQueued,
            localStackIndex,
            stayedInOccupiedHabitat: chosenOwner === homes[i].owner, matchedOccupiedHabitatRecipe: local === expected,
            stackKinds: cur?.stack.map((frame) => frame.steps === local?.steps ? 'local_discovery' : frame.steps === w.content.behavior.behaviors.explore_object.steps ? 'explore_object' : 'other') ?? [],
          });
          a.paused = true;
        }
        return { rows, ok: rows.length === 4 && rows.every((row) => row.behavior === 'explore_object' && row.stayedInOccupiedHabitat && row.matchedOccupiedHabitatRecipe && row.localStepsQueuedBelowBehavior) };
      });
      console.log('[connected]', group.id, 'discoveries', JSON.stringify(entry.habitatDiscoveries.rows.map((r) => ({ home: r.homeHabitat, poi: r.chosenPoi, stayed: r.stayedInOccupiedHabitat, queued: r.localStepsQueuedBelowBehavior, tags: r.localTags }))));

      entry.crossSeamCompanions = await page.evaluate(() => {
        const w = window.pb.world, nav = w.nav;
        const owner = (id) => id.split(':')[0];
        let pair = null;
        for (const cell of nav.cells.values()) {
          if (!cell.walkable) continue;
          for (const [dx, dz] of [[1, 0], [0, 1]]) {
            const nb = nav.get(cell.gx + dx, cell.gz + dz);
            if (nb?.walkable && owner(nb.tileId) !== owner(cell.tileId)) { pair = { a: cell, b: nb }; break; }
          }
          if (pair) break;
        }
        if (!pair) return { ok: false, error: 'no adjacent walkable cells across a habitat seam' };
        const leadOwner = owner(pair.a.tileId), answerOwner = owner(pair.b.tileId);
        // Agent ids are namespaced by their home habitat. Pick the two residents that belong to the two seam cells.
        const a = w.agents.find((agent) => owner(agent.id) === leadOwner);
        const b = w.agents.find((agent) => owner(agent.id) === answerOwner && agent !== a);
        if (!a || !b) return { ok: false, error: 'no resident agents for the chosen seam pair', leadOwner, answerOwner };
        for (const other of w.agents) { other.paused = true; other.brain.interrupt(10); }
        a.teleport(pair.a); b.teleport(pair.b);
        for (const agent of [a, b]) {
          agent.paused = false; agent.aiInterval = 0; agent.brain.paused = false; agent.brain.sleeping = false;
          agent.brain.needs.energy = 1; agent.brain.bias.rest_in_shade = 1; agent.brain.bias.tail_chase = 1.3;
          agent.brain.reactionCooldowns?.clear?.();
          agent.brain.interrupt(0);
          if (w.contextFlags?.delete) w.contextFlags.delete(agent);
        }
        const reaction = w.content.behavior.reactions.greet_friend;
        reaction.trigger.chance = 1; reaction.trigger.curiosity = 0; reaction.trigger.falloff = 0;
        const company = w.content.behavior.living.company;
        company.chance = 1;
        b.brain.holdOff(30);
        w.senseFriend(a, { friend: -1e9 });
        const leadGreeted = a.brain.current?.id === 'greet_friend';
        let steps = 0;
        for (; steps < 240; steps++) { window.__lgStep(1 / 30, false); if (w.living.play + w.living.settle > 0) break; }
        // A few more frames so both friends run their queued company steps.
        for (let i = 0; i < 12; i++) window.__lgStep(1 / 30, false);
        const leadQueued = a.brain.current?.stack.some((frame) => frame.steps === company.play.lead || frame.steps === company.settle.lead) ?? false;
        const answerQueued = b.brain.current?.stack.some((frame) => frame.steps === company.play.answer || frame.steps === company.settle.answer) ?? false;
        const result = {
          leadAgent: a.id, answerAgent: b.id, leadHabitat: leadOwner, answerHabitat: answerOwner, acrossHabitatSeam: leadOwner !== answerOwner,
          leadAgentHomeHabitat: owner(a.id), answerAgentHomeHabitat: owner(b.id), residentAgentsMatchedCells: owner(a.id) === leadOwner && owner(b.id) === answerOwner,
          leadGreeted, stepsToDuet: steps, simulatedSeconds: +(steps / 30).toFixed(2),
          living: { ...w.living },
          duetKind: w.living.play === 1 ? 'play' : w.living.settle === 1 ? 'settle' : null,
          leadStillInGreetingAndQueuedCompany: leadQueued, answerStillInGreetingAndQueuedCompany: answerQueued,
          leadCurrent: a.brain.current?.id ?? null, answerCurrent: b.brain.current?.id ?? null,
        };
        result.ok = result.acrossHabitatSeam && result.residentAgentsMatchedCells && leadGreeted && (w.living.play === 1 || w.living.settle === 1) && leadQueued && answerQueued;
        for (const agent of [a, b]) agent.paused = true;
        return result;
      });
      console.log('[connected]', group.id, 'companions', JSON.stringify({ ok: entry.crossSeamCompanions.ok, lead: entry.crossSeamCompanions.leadHabitat, answer: entry.crossSeamCompanions.answerHabitat, leadGreeted: entry.crossSeamCompanions.leadGreeted, kind: entry.crossSeamCompanions.duetKind, living: entry.crossSeamCompanions.living }));

      if (errors.length) report.errors.push({ id: group.id, errors });
    } catch (error) {
      entry.failure = String(error?.stack ?? error).slice(0, 2000);
      report.errors.push({ id: group.id, error: entry.failure });
      console.error('[connected-fail]', group.id, entry.failure);
    } finally {
      await app.close();
      report.groups.push(entry);
      writeJson('runtime-connected.json', report);
    }
  }
  return report;
}

let stage;
try {
  stage = createStage();
  if (PHASE === 'solo' || PHASE === 'all') await runSolo(stage);
  if (PHASE === 'connected' || PHASE === 'all') await runConnected(stage);
  console.log('done', PHASE, stage.fixture);
} finally {
  if (stage?.fixture && fs.existsSync(stage.fixture)) {
    // The fixture lives under the OS temp directory and is disposable; trash-style removal only on the proven prefix.
    if (path.basename(stage.fixture).startsWith('pb-living-gardens-') && path.dirname(stage.fixture) === os.tmpdir()) fs.rmSync(stage.fixture, { recursive: true, force: true });
  }
}
