// Run by ego-browser nodejs against the isolated Studio from the M05 sandbox runner.
// It drives the real Composition select and Save, reloads the Studio and the 460x430 desktop host,
// walks the production PocketWorld on every layout, and writes only under options.artifacts.
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs/promises');

const ART = options.artifacts;
const REQUIRED = ['original', 'golden', 'symmetric', 'asymmetric'];
const task = await taskSpace('Dioramates M05 forest composition');
const page = task.page('p1');
const report = { base: options.base, layouts: {}, errors: [] };

async function writeText(name, text) {
  const path = `${ART}/${name}`;
  await fs.writeFile(path, text);
  return path;
}

/** PNG IHDR dimensions only: proves the captured canvas is a real image of the expected size. */
function pngSize(buffer) {
  assert.equal(buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'not a PNG');
  assert.equal(buffer.toString('ascii', 12, 16), 'IHDR', 'missing PNG IHDR');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

async function saveDataUrl(name, url) {
  assert.ok(typeof url === 'string' && url.startsWith('data:image/png;base64,'), `${name}: not a PNG data URL`);
  const buffer = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  assert.ok(buffer.length > 5000, `${name}: canvas PNG is suspiciously small (${buffer.length} bytes)`);
  const path = `${ART}/${name}.png`;
  await fs.writeFile(path, buffer);
  return { path, bytes: buffer.length, size: pngSize(buffer) };
}

async function studioReady() {
  await page.waitForSelector('#m05-layout', { state: 'visible', timeout: 30_000 });
  await page.waitForFunction(
    () => window.pb?.world?.stats.calls > 0 && window.pb.world.agents.length > 0,
    undefined,
    { timeout: 45_000 },
  );
}

async function frameState() {
  return page.evaluate(() => {
    const { world: w } = window.pb;
    const scene = w.content.scene;
    const bank = scene.compositions;
    const options = [...document.querySelectorAll('#m05-layout option')].map((option) => ({ value: option.value, label: option.textContent?.trim() }));
    const guides = document.querySelector('#m05-guides');
    return {
      active: bank?.active ?? null,
      useWorkingBuffer: bank ? bank.layouts[bank.active]?.tiles === undefined : false,
      sceneTiles: scene.tiles,
      layouts: bank ? Object.fromEntries(Object.entries(bank.layouts).map(([id, layout]) => [id, {
        label: layout.label, guide: layout.guide, story: layout.story, focus: layout.focus, tiles: layout.tiles ?? null,
      }])) : {},
      select: {
        exists: !!document.querySelector('#m05-layout'),
        value: document.querySelector('#m05-layout')?.value,
        options,
      },
      guides: { exists: !!guides, type: guides?.getAttribute('type') ?? null, checked: guides?.checked ?? null },
      stats: { calls: w.stats.calls, triangles: w.stats.triangles },
    };
  });
}

async function heroShot(view) {
  return page.evaluate((view) => {
    const { world: w, vp } = window.pb;
    vp.paused = true;
    w.cameraMode = 'rig';
    w.rig.framing = 'diorama';
    const clock = w.clock;
    const hour = w.content.environment.timeKeys.find((key) => key.label === ({ 'golden-hour': 'Golden hour', night: 'Midnight' }[view] ?? 'Noon'))?.hour;
    const setHour = (hour) => {
      if (hour === undefined) throw Error('Missing authored review time');
      clock.mode = 'fixed';
      clock.paused = true;
      clock.fixedHour = clock.hour = hour;
      w.applyLighting();
    };
    setHour(hour);
    w.applyCameraPreset('hero', true);
    if (view === 'reverse') w.rig.yaw = (w.rig.yaw + 180) % 360;
    if (view === 'creature') vp.setFraming('creature');
    w.snapCamera();
    return { png: vp.captureSized(460, 430), yaw: w.rig.yaw, time: hour, calls: w.stats.calls, triangles: w.stats.triangles };
  }, view);
}

async function walkActiveRoute() {
  return page.evaluate(() => {
    const { world: w, vp } = window.pb;
    const agent = w.agents[0];
    vp.paused = true;
    agent.paused = true;
    const resolved = w.resolvedTiles;
    const tile = (id) => resolved.find((item) => item.id === id);
    const nearest = (target) => {
      let best;
      let distance = Infinity;
      for (const cell of w.nav.cells.values()) {
        if (!cell.walkable || cell.tileId !== target.id) continue;
        const d = Math.hypot(cell.x - target.origin[0], cell.z - target.origin[2]);
        if (d < distance) { distance = d; best = cell; }
      }
      return best;
    };
    const spawnId = w.content.scene.creatures[0]?.spawnTile;
    const startTile = tile('log_rest') ?? tile(spawnId) ?? resolved[0];
    if (!startTile) throw Error('No start tile');
    const start = nearest(startTile) ?? w.nav.nearestWalkable(startTile.origin[0], startTile.origin[2], 4);
    if (!start) throw Error('No walkable start cell on ' + startTile.id);
    const reachable = w.nav.reachable(start);
    let goal;
    const pond = tile('pond');
    if (pond) {
      const bank = nearest(pond);
      if (bank && bank !== start && reachable.has(bank) && w.nav.findPath(start, bank)) goal = { cell: bank, kind: 'pond', tileId: pond.id };
    }
    if (!goal) {
      const poi = w.pois
        .filter((item) => item.cell && item.cell !== start && item.cell.tileId !== start.tileId && reachable.has(item.cell) && w.nav.findPath(start, item.cell))
        .sort((a, b) => Math.hypot(b.cell.x - start.x, b.cell.z - start.z) - Math.hypot(a.cell.x - start.x, a.cell.z - start.z))[0];
      if (poi) goal = { cell: poi.cell, kind: poi.kind, tileId: poi.cell.tileId };
    }
    if (!goal) {
      const cell = [...reachable]
        .filter((item) => item.tileId !== start.tileId && w.nav.findPath(start, item))
        .sort((a, b) => Math.hypot(b.x - start.x, b.z - start.z) - Math.hypot(a.x - start.x, a.z - start.z))[0];
      if (cell) goal = { cell, kind: 'walkable', tileId: cell.tileId };
    }
    if (!goal) throw Error('No meaningful goal reachable from ' + start.tileId);
    agent.teleport(start);
    w.playerTarget = agent.pos.clone().set(goal.cell.x, goal.cell.y, goal.cell.z);
    if (!agent.goto({ do: 'goto', target: 'player' })) throw Error('PocketWorld refused the route');
    const cells = new Set();
    const contacts = new Set();
    const trace = [{ tick: 0, feet: agent.pos.toArray().map((n) => +n.toFixed(4)), grounded: agent.physical.grounded }];
    let ticks = 0, water = 0, penetrating = 0, minY = Infinity, maxY = -Infinity;
    for (; ticks < 1200 && agent.moving(); ticks++) {
      w.update(1 / 60);
      const { x, y, z } = agent.pos;
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      const surface = w.physical.layout.sample(x, z);
      if (!surface) throw Error('Actor left the physical layout');
      if (surface.water) water++;
      if (agent.physical.intersectsStatic()) penetrating++;
      cells.add(w.nav.cellAt(x, z)?.tileId);
      if (w.lastContact?.kind === 'step') contacts.add(w.lastContact.colliderId);
      if (ticks % 20 === 19) trace.push({ tick: ticks + 1, feet: [x, y, z].map((n) => +n.toFixed(4)), grounded: agent.physical.grounded });
    }
    return {
      start: { tile: start.tileId, cell: [start.x, start.y, start.z] },
      goal: { tile: goal.tileId, kind: goal.kind, cell: [goal.cell.x, goal.cell.y, goal.cell.z] },
      complete: !agent.moving(), ticks,
      remaining: +agent.pos.distanceTo(w.playerTarget).toFixed(4),
      water, penetrating,
      grounded: agent.physical.grounded,
      contacts: [...contacts], stepContacts: contacts.size,
      tiles: [...cells], minY: +minY.toFixed(4), maxY: +maxY.toFixed(4),
      walkable: w.nav.walkableCount(), components: w.nav.components().length,
      trace,
    };
  });
}

try {
  await page.cdp('Log.enable');
  await page.cdp('Runtime.enable');
  await page.goto(`${options.base}/#scene`);
  await studioReady();
  const initial = await frameState();
  assert.ok(initial.select.exists, '#m05-layout select is missing from the real Studio DOM');
  assert.ok(initial.guides.exists, '#m05-guides checkbox is missing from the real Studio DOM');
  assert.equal(initial.guides.type, 'checkbox', '#m05-guides must be a checkbox');
  const ids = Object.keys(initial.layouts);
  assert.ok(REQUIRED.every((id) => ids.includes(id)), `expected the reviewed layouts ${JSON.stringify(REQUIRED)}, saw ${JSON.stringify(ids)}`);
  const offered = initial.select.options.map((option) => option.value).filter((value) => ids.includes(value));
  assert.ok(REQUIRED.every((id) => offered.includes(id)), `#m05-layout options do not expose the reviewed ids: ${JSON.stringify(initial.select.options)}`);
  assert.ok(initial.useWorkingBuffer, 'the active layout must keep its tiles on scene.tiles');
  report.compositionBank = { ids, options: initial.select.options, guides: initial.guides, stats: initial.stats };

  const expected = new Map();
  for (const id of ids) expected.set(id, JSON.stringify(id === initial.active ? initial.sceneTiles : initial.layouts[id].tiles));
  const order = [...ids.filter((id) => id !== initial.active), initial.active];
  assert.equal(order.length, ids.length);

  for (const id of order) {
    const layout = initial.layouts[id];
    if (id !== (await page.evaluate(() => window.pb.world.content.scene.compositions?.active))) {
      await page.selectOption('#m05-layout', id);
    }
    await page.waitForFunction((target) => window.pb?.world?.content?.scene?.compositions?.active === target, id, { timeout: 45_000 });
    const applied = await page.evaluate(() => {
      const { world: w } = window.pb;
      return { active: w.content.scene.compositions?.active, tiles: w.content.scene.tiles, stats: { calls: w.stats.calls, triangles: w.stats.triangles } };
    });
    assert.equal(applied.active, id, 'world did not apply the selected composition');
    assert.equal(JSON.stringify(applied.tiles), expected.get(id), `${id}: the working buffer differs from the authored layout`);
    assert.equal(await page.evaluate(() => document.querySelector('.compare')?.hidden), false, `${id}: no before image in the compare pane`);
    await page.waitForFunction(() => document.querySelector('.dirty')?.textContent !== 'all saved', undefined, { timeout: 20_000 });
    await page.click('loc=role:button[name="Save"]');
    await page.waitForFunction(() => document.querySelector('.dirty')?.textContent === 'all saved', undefined, { timeout: 30_000 });
    const onDisk = await page.evaluate(async () => {
      const { sections } = await window.pb.api.content('working');
      return { active: sections.scene.compositions?.active, tiles: sections.scene.tiles };
    });
    assert.equal(onDisk.active, id, `${id}: Save did not persist the active composition`);
    assert.equal(JSON.stringify(onDisk.tiles), expected.get(id), `${id}: Save changed the tile buffer`);

    await page.reload();
    await studioReady();
    const reloaded = await page.evaluate(() => ({
      active: window.pb.world.content.scene.compositions?.active,
      tiles: window.pb.world.content.scene.tiles,
      select: document.querySelector('#m05-layout')?.value,
    }));
    assert.equal(reloaded.active, id, `${id}: reload lost the saved active composition`);
    assert.equal(reloaded.select, id, `${id}: #m05-layout does not show the saved composition`);
    assert.equal(JSON.stringify(reloaded.tiles), expected.get(id), `${id}: reload changed the tile buffer`);
    await page.click('#m05-guides');
    const guides = await page.evaluate(() => {
      const svg = document.querySelector('.vp-labels svg[aria-hidden="true"]');
      return { lines: svg?.querySelectorAll('line').length, spiral: !!svg?.querySelector('path'), markers: svg?.querySelectorAll('circle').length };
    });
    assert.deepEqual(guides, { lines: layout.guide === 'golden' ? 8 : layout.guide === 'symmetric' ? 5 : 4, spiral: layout.guide === 'golden', markers: 4 }, `${id}: wrong guides`);
    await page.click('#m05-guides');

    const hero = {};
    for (const view of ['golden-hour', 'night', 'reverse', 'creature', 'nominal']) {
      const { png, ...camera } = await heroShot(view);
      const image = await saveDataUrl(`hero-${id}-${view}`, png);
      assert.deepEqual(image.size, { width: 460, height: 430 }, `${id} ${view}: hero is not a 460x430 canvas capture`);
      hero[view] = { ...camera, ...image };
    }

    const route = await walkActiveRoute();
    assert.ok(route.complete, `${id}: PocketWorld did not finish the route: ${JSON.stringify(route)}`);
    assert.ok(route.remaining < 0.15, `${id}: finished ${route.remaining} m from the goal`);
    assert.equal(route.water, 0, `${id}: the creature crossed water`);
    assert.equal(route.penetrating, 0, `${id}: the creature penetrated static geometry`);
    assert.ok(route.grounded, `${id}: the creature is not standing at the goal`);
    assert.ok(route.stepContacts > 0, `${id}: no foot-contact witnesses were tracked`);
    assert.ok(route.tiles.length >= 2, `${id}: the route never left one tile`);
    assert.notEqual(route.start.tile, route.goal.tile, `${id}: start and goal share a tile`);
    assert.ok(route.tiles.includes(route.start.tile), `${id}: start tile not visited`);
    assert.ok(route.components === 1, `${id}: nav reports ${route.components} components`);

    await page.cdp('Emulation.setDeviceMetricsOverride', { width: 460, height: 430, deviceScaleFactor: 1, mobile: false });
    await page.goto(`${options.base}/desktop.html`);
    await page.waitForFunction((target) => window.pb?.world?.mode === 'desktop' && window.pb.world.stats.calls > 0 &&
      window.pb.world.content.scene.compositions?.active === target, id, { timeout: 45_000 });
    const desktop = await page.evaluate(() => {
      const canvas = document.querySelector('#world');
      const { world: w } = window.pb;
      return {
        viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
        canvas: { cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight, width: canvas.width, height: canvas.height },
        active: w.content.scene.compositions?.active,
        tiles: w.content.scene.tiles,
        stats: { calls: w.stats.calls, triangles: w.stats.triangles },
        presentation: { contextAlpha: w.renderer.getContextAttributes?.().alpha ?? null, clearAlpha: w.renderer.getClearAlpha() },
        png: w.capture(),
      };
    });
    assert.deepEqual(desktop.viewport, { width: 460, height: 430, dpr: 1 }, `${id}: desktop host is not emulated at 460x430@1`);
    assert.deepEqual({ cssWidth: desktop.canvas.cssWidth, cssHeight: desktop.canvas.cssHeight }, { cssWidth: 460, cssHeight: 430 }, `${id}: desktop canvas CSS size`);
    assert.equal(desktop.active, id, `${id}: desktop runtime loaded another composition`);
    assert.equal(JSON.stringify(desktop.tiles), expected.get(id), `${id}: desktop runtime has different tiles`);
    assert.equal(desktop.presentation.contextAlpha, true, `${id}: desktop WebGL context is not transparent`);
    assert.equal(desktop.presentation.clearAlpha, 0, `${id}: desktop canvas clears to a solid colour`);
    const desktopCanvas = await saveDataUrl(`desktop-${id}-canvas`, desktop.png);
    assert.deepEqual(desktopCanvas.size, { width: desktop.canvas.width, height: desktop.canvas.height }, `${id}: canvas PNG does not match the drawing buffer`);
    await page.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
    const framePath = `${ART}/desktop-${id}-frame.png`;
    await page.screenshot({ path: framePath });
    await page.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 255, g: 255, b: 255, a: 255 } });

    report.layouts[id] = {
      label: layout.label, guide: layout.guide, story: layout.story, focus: layout.focus,
      applied, saved: onDisk, reloaded, hero,
      route, desktop: {
        viewport: desktop.viewport, canvas: desktop.canvas, stats: desktop.stats,
        canvasPng: desktopCanvas, screenshot: { path: framePath },
      },
    };

    await page.cdp('Emulation.clearDeviceMetricsOverride');
    await page.cdp('Emulation.setDefaultBackgroundColorOverride', { color: { r: 255, g: 255, b: 255, a: 255 } });
    await page.goto(`${options.base}/#scene`);
    await studioReady();
  }

  const events = await page.events();
  report.errors = (Array.isArray(events) ? events : events.events ?? []).filter((event) =>
    event.method === 'Runtime.exceptionThrown' ||
    (event.method === 'Log.entryAdded' && event.params?.entry?.level === 'error'));
  assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
  await writeText('forest-composition.json', `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ layouts: Object.keys(report.layouts), report: `${ART}/forest-composition.json` }, null, 2));
} catch (error) {
  const events = await page.events();
  console.error({
    error: String(error),
    snapshot: await page.snapshot(),
    events: (Array.isArray(events) ? events : events.events ?? []).filter((event) =>
      ['Runtime.exceptionThrown', 'Log.entryAdded', 'Network.loadingFailed'].includes(event.method) ||
      (event.method === 'Network.responseReceived' && event.params?.response?.status >= 400) ||
      (event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params?.type))),
  });
  throw error;
} finally {
  await task.finish({ keep: [] });
}
