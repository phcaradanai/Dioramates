// Run by ego-browser nodejs with the isolated Studio URL from physical-world.mjs.
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs/promises');
const task = await taskSpace('Dioramates M04 physical world');
const page = task.page('p1');
const shot = (key) => page.screenshot({ path: `${options.artifacts}/${key}.png` });
const report = {};
try {
  await page.cdp('Log.enable');
  await page.cdp('Runtime.enable');
  await page.goto(`${options.base}/#scene`);
  await page.waitForFunction(() => !!window.pb?.world.agents[0] && window.pb.world.stats.calls > 0, undefined, { timeout: 45000 });
  // The Secret Garden ships active; this proof targets the pre-garden milestone geometry
  // (log_rest.w, mound.c, the central pond) parked in the bank's original layout.
  await page.selectOption('#m05-layout', 'original');
  await page.waitForFunction(() => window.pb?.world?.content?.scene?.compositions?.active === 'original' &&
    window.pb.world.physical.layout.colliders.some((item) => item.id === 'log_rest.w'), undefined, { timeout: 45000 });
  await page.click('.tm-tile[data-x="1"][data-z="2"]');
  await page.click('.slot-row[data-slot="w"] button');
  const originalCollider = await page.evaluate(() => window.pb.world.content.objects.objects.log_mossy.collider ?? null);
  await page.waitForSelector('#phys-collider-shape');
  const originalShape = await page.evaluate(() => document.querySelector('#phys-collider-shape').value);
  const newShape = originalShape === 'cylinder' ? 'box' : 'cylinder';
  await page.selectOption('#phys-collider-shape', newShape);
  await page.click('loc=role:button[name="Save"]');
  await page.waitForFunction(() => document.querySelector('.dirty').textContent === 'all saved');
  const onDisk = await page.evaluate(async () => (await window.pb.api.content('working')).sections.objects.objects.log_mossy.collider.shape);
  assert.equal(onDisk, newShape);
  await page.reload();
  await page.waitForFunction((expected) => window.pb?.world.physical.layout.colliders.some((item) => item.id === 'log_rest.w' && item.shape === expected), newShape);
  report.persistence = { originalShape, newShape, savedViaStudio: true, loadedByRuntimeAfterReload: true };
  await page.goto(`${options.base}/desktop.html`);
  await page.waitForFunction((expected) => window.pb?.world.mode === 'desktop' &&
    window.pb.world.stats.calls > 0 && window.pb.world.agents[0].physical.grounded &&
    window.pb.world.physical.layout.colliders.some((item) => item.id === 'log_rest.w' && item.shape === expected), newShape);
  report.persistence.loadedByDesktop = true;
  await page.goto(`${options.base}/#scene`);
  await page.waitForFunction(() => !!window.pb?.vp && window.pb.world.stats.calls > 0);
  // Arm the real UI and send a viewport pointer event to a visible, reachable ground cell.
  await page.click('#phys-trial');
  const target = await page.evaluate(() => {
    const { vp, world: w } = window.pb;
    vp.paused = true;
    const a = w.agents[0], p = a.pos.clone();
    const r = vp.canvas.getBoundingClientRect();
    const home = w.nav.nearestWalkable(a.pos.x, a.pos.z);
    for (const cell of w.nav.reachable(home)) {
      const d = Math.hypot(cell.x - a.pos.x, cell.z - a.pos.z);
      if (d < 0.7 || d > 1.6) continue;
      p.set(cell.x, cell.y, cell.z).project(w.camera);
      if (Math.abs(p.x) > 0.82 || Math.abs(p.y) > 0.82) continue;
      const hit = w.pick(p.x, p.y);
      if (hit.kind === 'tile' && w.nav.cellAt(hit.point.x, hit.point.z) === cell)
        return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
    }
    throw Error('No visible reachable ground for the trial');
  });
  await page.mouse.click(target.x, target.y, { label: 'Walk to visible forest floor' });
  report.trial = await page.evaluate(() => {
    const w = window.pb.world, a = w.agents[0];
    if (!a.moving() || !a.brain.paused) throw Error('Studio motion trial did not queue a physical route');
    const from = a.pos.clone();
    for (let i = 0; i < 360 && a.moving(); i++) w.update(1 / 60);
    return { travelled: from.distanceTo(a.pos), miss: a.pos.distanceTo(w.playerTarget), grounded: a.physical.grounded };
  });
  assert.ok(report.trial.travelled > 0.6 && report.trial.miss < 0.12 && report.trial.grounded, JSON.stringify(report.trial));
  // Use the exact original production collider for the movement and imagery (the save above was in a sandbox).
  report.motion = await page.evaluate((original) => {
    const { world: w, vp } = window.pb;
    const a = w.agents[0];
    vp.paused = true;
    a.paused = true;
    const c0 = structuredClone(w.content);
    if (original) c0.objects.objects.log_mossy.collider = original;
    else delete c0.objects.objects.log_mossy.collider;
    w.setContent(c0, ['objects']);
    const dt = 1 / 60;
    const brief = (p) => Array.from(p.toArray(), (n) => +n.toFixed(4));
    const go = (x, z) => {
      const p = w.nav.nearestWalkable(x, z);
      if (!p) throw Error('No destination');
      w.playerTarget = a.pos.clone().set(p.x, p.y, p.z);
      if (!a.goto({ do: 'goto', target: 'player' })) throw Error('No route');
      const cells = new Set(), contacts = new Set(), trace = [{ tick: 0, feet: brief(a.pos), grounded: a.physical.grounded }];
      let n = 0, water = 0, penetrating = 0, minY = Infinity, maxY = -Infinity;
      for (; n < 1200 && a.moving(); n++) {
        w.update(dt);
        const { x, y, z } = a.pos;
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        if (n % 20 === 19) trace.push({ tick: n + 1, feet: brief(a.pos), grounded: a.physical.grounded });
        cells.add(w.nav.cellAt(x, z)?.tileId);
        water += w.physical.layout.sample(x, z)?.water ? 1 : 0;
        penetrating += a.physical.intersectsStatic() ? 1 : 0;
        if (w.lastContact?.kind === 'step') contacts.add(w.lastContact.colliderId);
      }
      return { destination: [p.x, p.y, p.z], last: brief(a.pos), remaining: a.pos.distanceTo(w.playerTarget), minY, maxY,
        complete: !a.moving(), ticks: n, water, penetrating, tiles: [...cells], stepTiles: [...contacts], trace };
    };
    a.teleport(w.nav.nearestWalkable(0.55, 0.6));
    const route = go(3.65, 2.9);
    const def = (id) => w.physical.layout.colliders.find((item) => item.id === id);
    const startLog = def('log_rest.w');
    const revised = structuredClone(c0);
    const log = revised.scene.tiles.find((t) => t.id === 'log_rest');
    log.slots.w.offset = [0.25, 0.1];
    w.setContent(revised, ['scene']);
    const shiftedLog = def('log_rest.w');
    const rotated = structuredClone(revised);
    rotated.scene.tiles.find((t) => t.id === 'log_rest').rot = (log.rot + 1) % 4;
    w.setContent(rotated, ['scene']);
    const turnedLog = def('log_rest.w');
    const rearranged = structuredClone(rotated);
    const moved = rearranged.scene.tiles.find((t) => t.id === 'log_rest');
    const neighbor = rearranged.scene.tiles.find((t) => t.id === 'meadow_west');
    [moved.x, neighbor.x] = [neighbor.x, moved.x];
    w.setContent(rearranged, ['scene']);
    const swappedLog = def('log_rest.w');
    const replaced = structuredClone(rearranged);
    replaced.scene.tiles.find((t) => t.id === 'mound').slots.c.variant = 'sakura';
    const trunk = def('mound.c');
    const from = brief(a.pos);
    const current = replaced.scene.creatures[0];
    current.variant = Object.keys(replaced.creature.variants).find((id) => id !== current.variant);
    w.setContent(replaced, ['scene']);
    const variant = { sameCollider: JSON.stringify(trunk) === JSON.stringify(def('mound.c')), sameActor: w.agents[0] === a, samePosition: JSON.stringify(from) === JSON.stringify(brief(a.pos)), applied: a.variant === current.variant };
    const movedRoute = go(0.1, 4.35);
    w.setContent(c0, ['scene']);
    vp.applyPreset(w.content.environment.camera.default);
    const returnRoute = go(2.9, 4.4);
    w.render();
    return { route, movedRoute, returnRoute, variant, log: [startLog, shiftedLog, turnedLog, swappedLog].map(({ center, yaw }) => ({ center, yaw })),
      metrics: { calls: w.stats.calls, triangles: w.stats.triangles } };
  }, originalCollider);
  for (const route of [report.motion.route, report.motion.movedRoute, report.motion.returnRoute]) {
    assert.ok(route.complete, `Did not finish route to ${route.destination}`);
    assert.ok(route.remaining < 0.12, JSON.stringify(route));
    assert.equal(route.water, 0);
    assert.equal(route.penetrating, 0);
    assert.ok(route.stepTiles.length > 0);
  }
  assert.ok(report.motion.route.maxY - report.motion.route.minY > 0.19);
  assert.ok(report.motion.route.tiles.length >= 3);
  assert.ok(Object.values(report.motion.variant).every(Boolean), JSON.stringify(report.motion.variant));
  const [initial, relocated, rotated, swapped] = report.motion.log;
  assert.notDeepEqual(initial.center, relocated.center);
  assert.notEqual(relocated.yaw, rotated.yaw);
  assert.ok(Math.abs(rotated.center[0] - swapped.center[0] - 2) < 1e-5);
  await page.click('#diag-nav');
  await page.click('#diag-colliders');
  await page.click('#diag-contacts');
  await shot('forest-physics');
  await page.click('loc=role:button[name="Present"]');
  await shot('forest-present');
  report.bankFrame = await page.evaluate(() => {
    const { world: w, vp } = window.pb, a = w.agents[0];
    a.teleport(w.nav.nearestWalkable(0.55, 0.6));
    const goal = w.nav.nearestWalkable(3.65, 2.9);
    w.playerTarget = a.pos.clone().set(goal.x, goal.y, goal.z);
    if (!a.goto({ do: 'goto', target: 'player' })) throw Error('No route to the bank');
    vp.setFraming('creature');
    for (let n = 1; n <= 1200 && a.moving(); n++) {
      const last = w.lastContact;
      w.update(1 / 60);
      const { x, y, z } = a.pos;
      const hit = w.lastContact;
      if (a.physical.grounded && hit !== last && hit?.kind === 'step' && hit.colliderId.startsWith('pond:')) {
        w.render();
        return { tick: n, position: [x, y, z], support: hit.colliderId };
      }
    }
    throw Error('No walking frame on the pond shelf');
  });
  await shot('forest-bank');
  const events = await page.events();
  report.errors = (Array.isArray(events) ? events : events.events ?? []).filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params?.entry?.level === 'error'));
  assert.equal(report.errors.length, 0, JSON.stringify(report.errors));
  await fs.writeFile(`${options.artifacts}/forest.json`, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  const events = await page.events();
  console.error({
    error: String(error), snapshot: await page.snapshot(),
    events: (Array.isArray(events) ? events : events.events ?? []).filter((e) =>
      ['Runtime.exceptionThrown', 'Log.entryAdded', 'Network.loadingFailed'].includes(e.method) ||
      (e.method === 'Network.responseReceived' && e.params?.response?.status >= 400) ||
      (e.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(e.params?.type))),
  });
  throw error;
} finally {
  await task.finish({ keep: [] });
}
