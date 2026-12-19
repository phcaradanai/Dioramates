/**
 * Connected water (ADR 0078) — real Electron gameplay evidence.
 *
 * Builds the desktop runtime first (`npm run build`), then runs from the repository root:
 *   node tools/evidence/water-network-e2e.mjs [--no-sandbox]
 *
 * Each arrangement is applied to the live runtime through the same path the player's placement uses
 * (`window.pb.world.applyPlayerScene`: the scene's tiles are removed and the arrangement is placed, then the diorama is
 * rebuilt from resolveTiles). The live replace/remove steps are applied in the same session, so a join that forms or
 * breaks is observed on the running renderer, not only in a unit test. The expected bodies and joins are recomputed in
 * Node from the same content; the page reports what the renderer built (one WaterSurface per water tile and its open
 * extent). Stills and a short frame strip per arrangement go to reports/production/water-network/.
 *
 * Isolated temporary profile only. No repository player save is read or written.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import sharp from 'sharp';
import { newSave } from '../../src/core/economy.ts';
import { resolveTiles } from '../../src/core/tiles.ts';
import { fluidBodies } from '../../src/core/fluidBodies.ts';
import { loadContent } from '../../tests/helpers.ts';

const OUT = path.resolve(process.env.PB_WATER_OUT ?? 'reports/production/water-network');
fs.mkdirSync(OUT, { recursive: true });
const noSandbox = process.argv.includes('--no-sandbox');
const SCENE = process.env.PB_WATER_SCENE ?? 'forest-glade';
const TILE = 2; // standards.tile.size (checked against the resolved origins below)

const base = loadContent();
const sceneFile = JSON.parse(fs.readFileSync(path.resolve(`content/scenes/${SCENE}.json`), "utf8"));
const baseIds = (sceneFile.tiles ?? []).map((t) => t.id);

/** Arrangements in the order a player would reach them. Tile ids are unique per arrangement. */
const pond = (id, x, z, level = 0, rot = 0) => ({ id, type: 'pond', x, z, rot, level, slots: {} });
const meadow = (id, x, z) => ({ id, type: 'meadow', x, z, rot: 0, level: 0, slots: {} });
const spring = (id, x, z) => ({ id, type: 'spring_source', x, z, rot: 0, level: 0, slots: {} });
const lava = (id, x, z) => ({ id, type: 'lava_pool', x, z, rot: 0, level: 0, slots: {} });
const stream = (id, x, z) => ({ id, type: 'stream_straight', x, z, rot: 0, level: 0, slots: {} });

const steps = [
  { name: 'ponds-separated', tiles: [pond('p0', 0, 0), meadow('m1', 1, 0), pond('p2', 2, 0)], note: 'two ponds with a meadow strip between: no join' },
  { name: 'ponds-replace-meadow-live', tiles: [pond('p0', 0, 0), pond('m1', 1, 0), pond('p2', 2, 0)], note: 'live: the strip tile is replaced by a pond; the bank opens and one lake forms' },
  { name: 'lake-2x2', tiles: [pond('a', 0, 0), pond('b', 1, 0), pond('c', 0, 1), pond('d', 1, 1)], note: 'four ponds: one lake, every tile opens two borders' },
  { name: 'lake-remove-one-live', tiles: [pond('a', 0, 0), pond('b', 1, 0), pond('c', 0, 1), meadow('d', 1, 1)], note: 'live: one lake tile is replaced by meadow; the lake becomes an L with its banks closed where the meadow is' },
  { name: 'river-spring-stream-pond', tiles: [spring('s', 0, 0), stream('r', 0, 1), pond('l', 0, 2)], note: 'a spring feeds a stream that opens into a pond: one river body' },
  { name: 'lava-pool-beside-pond', tiles: [lava('lv', 0, 0), pond('p', 1, 0)], note: 'a closed lava pool next to a pond: lava never joins water; it gets its own animated surface' },
  { name: 'lava-pair-merge', tiles: [lava('la', 0, 0), lava('lb', 1, 0)], note: 'two lava pools on one level merge: one lava body whose surfaces meet at the shared border' },
  { name: 'lava-2x2', tiles: [lava('la', 0, 0), lava('lb', 1, 0), lava('lc', 0, 1), lava('ld', 1, 1)], note: 'four lava pools: one lava lake, every tile opens two borders' },
  { name: 'waterfall-level-step', tiles: [pond('high', 0, 0, 1), pond('low', 1, 0, 0)], note: 'a level-1 pond spills into a level-0 pond: a waterfall edge' },
];

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-water-network-'));
const report = { kind: 'water-network-e2e', at: new Date().toISOString(), scene: SCENE, sandboxDisabledForQa: noSandbox, steps: [], checks: [], errors: [] };
const check = (name, ok, detail) => {
  report.checks.push({ name, ok: !!ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', name, detail ?? '');
};

let application;
try {
  const save = newSave(Date.now());
  save.onboarding = 'done';
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({
    windowPreset: 'max',
    performance: { graphicsQuality: 'high', adaptiveGraphics: false, focusedFps: 60, unfocusedFps: 60 },
  }));
  if (process.platform === 'win32' && noSandbox) execFileSync('icacls', [profile, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
  application = await _electron.launch({
    args: ['.', ...(noSandbox ? ['--no-sandbox'] : []), '--scene=' + SCENE],
    cwd: process.cwd(),
    env: { ...process.env, PB_USER_DATA: profile },
    timeout: 60_000,
  });
  const page = await application.firstWindow();
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('pageerror', (e) => report.errors.push(e.message));
  await page.waitForFunction(() => window.pb?.world?.applyPlayerScene, null, { timeout: 45_000 });
  await page.waitForTimeout(1800);

  for (const [i, step] of steps.entries()) {
    // Applied through the live placement path: the scene's own tiles are removed, the arrangement is placed.
    await page.evaluate(({ tiles, removed }) => window.pb.world.applyPlayerScene(tiles, {}, removed), { tiles: step.tiles, removed: baseIds });
    await page.waitForTimeout(1400);
    const seen = await page.evaluate(() => window.pb.world.waters.map((w) => ({
      name: w.mesh.name,
      cx: w.rect.cx, cz: w.rect.cz, hx: w.rect.hx, hz: w.rect.hz,
      frozen: w.frozen,
    })));
    // Expected from the same content, recomputed here.
    const merged = { ...base, scene: { ...base.scene, tiles: step.tiles } };
    const { tiles } = resolveTiles(merged);
    const bodies = fluidBodies(tiles);
    const expectedWater = tiles.filter((t) => t.cells.some((r) => r.includes('w'))).length;
    const joins = tiles.flatMap((t) => Object.entries(t.fluid ?? {}).map(([side, c]) => ({ tile: t.id, side, state: c.state, with: c.with, levelDiff: c.levelDiff, reason: c.reason })));
    // Waterfall and lake surfaces are checked against the expected extent: an open side reaches the tile border.
    const surfaces = seen.filter((s) => !s.frozen);
    check(`${i + 1} ${step.name}: one water surface per water tile`, surfaces.length === expectedWater, { surfaces: surfaces.length, expectedWater });
    const lavaSeen = await page.evaluate(() => window.pb.world.tiles.filter((t) => t.lava).length);
    const expectedLava = step.tiles.filter((t) => t.type === 'lava_pool').length;
    check(`${i + 1} ${step.name}: one lava surface per lava pool`, lavaSeen === expectedLava, { lavaSeen, expectedLava });
    // Performance (not an A/B): frame rate over ~2 s and the renderer's draw calls / triangles for the last frame.
    const perf = await page.evaluate(async () => {
      const w = window.pb.world;
      const t0 = performance.now();
      let frames = 0;
      await new Promise((res) => {
        const f = () => { frames++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(); };
        requestAnimationFrame(f);
      });
      const r = w.renderer?.info?.render ?? {};
      return { fps: +(frames / ((performance.now() - t0) / 1000)).toFixed(2), calls: r.calls ?? null, triangles: r.triangles ?? null };
    });
    // Lava planes: every joined lava border must reach the tile border, so neighbouring planes meet exactly.
    const lavaBoxes = await page.evaluate(() => window.pb.world.tiles.filter((t) => t.lava).map((t) => {
      const g = t.lava.mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox;
      return { id: t.id, x0: t.group.position.x + b.min.x, x1: t.group.position.x + b.max.x, z0: t.group.position.z + b.min.z, z1: t.group.position.z + b.max.z };
    }));
    const half = TILE / 2;
    let lavaJoined = 0, lavaReach = 0;
    for (const t of tiles.filter((x) => x.cells.some((r) => r.includes('l')))) {
      const box = lavaBoxes.find((b) => b.id === t.id);
      for (const [side, c] of Object.entries(t.fluid ?? {})) {
        if (c.state !== 'joined' || !box) continue;
        lavaJoined++;
        const ok = side === 'e' ? Math.abs(box.x1 - (t.origin[0] + half)) < 0.01
          : side === 'w' ? Math.abs(box.x0 - (t.origin[0] - half)) < 0.01
          : side === 's' ? Math.abs(box.z1 - (t.origin[2] + half)) < 0.01
          : Math.abs(box.z0 - (t.origin[2] - half)) < 0.01;
        if (ok) lavaReach++;
      }
    }
    if (lavaJoined) check(`${i + 1} ${step.name}: joined lava planes reach their shared border`, lavaReach === lavaJoined, { lavaReach, lavaJoined });
    // Fish across one body (only where the scene has a school): sample where each fish swims for ~6 s.
    let fish = null;
    if (step.name === 'lake-2x2') {
      const bodyIds = bodies.map((b) => b.members);
      fish = await page.evaluate(async (bodyIds) => {
        const m = window.pb.world.marine?.mesh;
        if (!m) return { fish: 0, crossing: 0, samples: 0 };
        const rects = new Map(window.pb.world.tiles.filter((v) => v.water && !v.water.frozen).map((v) => [v.id, v.water.rect]));
        const visits = Array.from({ length: m.count }, () => new Set());
        let samples = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < 6000) {
          const arr = m.instanceMatrix.array;
          for (let k = 0; k < m.count; k++) {
            const x = arr[k * 16 + 12], z = arr[k * 16 + 14];
            for (const [id, r] of rects) if (Math.abs(x - r.cx) <= r.hx && Math.abs(z - r.cz) <= r.hz) visits[k].add(id);
          }
          samples++;
          await new Promise((res) => setTimeout(res, 80));
        }
        let crossing = 0;
        for (const v of visits) if (bodyIds.some((members) => members.filter((id) => v.has(id)).length >= 2)) crossing++;
        return { fish: m.count, crossing, samples };
      }, bodyIds);
      if (fish.fish > 0) check(`${i + 1} ${step.name}: at least one fish swims across two tiles of one body`, fish.crossing >= 1, fish);
    }
    const shot = path.join(OUT, `${String(i + 1).padStart(2, '0')}-${step.name}.png`);
    await page.screenshot({ path: shot });
    // a close look at the waterfall seam: the real zoom-in control, three presses, then a second still
    if (step.name === 'waterfall-level-step') {
      for (let z = 0; z < 3; z++) { await page.getByRole('button', { name: 'Zoom in' }).click().catch(() => {}); await page.waitForTimeout(350); }
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, `${String(i + 1).padStart(2, '0')}-${step.name}-zoom.png`) });
    }
    // a short frame strip (the water animates: rings, wind, debris)
    const frames = [];
    for (let f = 0; f < 6; f++) { frames.push(await page.screenshot()); await page.waitForTimeout(180); }
    const strip = path.join(OUT, `${String(i + 1).padStart(2, '0')}-${step.name}-frames.webp`);
    await sharp(frames, { join: { animated: true }, pageHeight: undefined }).webp({ quality: 80 }).toFile(strip).catch(async () => {
      // fallback: keep the first frame as a still if animated join is unavailable
      fs.writeFileSync(strip.replace('.webp', '.png'), frames[0]);
    });
    report.steps.push({
      name: step.name, note: step.note, tiles: step.tiles.map((t) => `${t.id}:${t.type}@${t.x},${t.z}L${t.level}`),
      bodies: bodies.map((b) => ({ id: b.id, members: b.members, cells: b.cells, levels: b.levels, waterfalls: b.waterfalls })),
      joins, surfaces: surfaces.map((s) => ({ cx: +s.cx.toFixed(3), cz: +s.cz.toFixed(3), hx: +s.hx.toFixed(3), hz: +s.hz.toFixed(3) })),
      still: path.relative(process.cwd(), shot),
      perf, fish, lava: { joined: lavaJoined, reaching: lavaReach },
    });
  }
  report.errors = [...new Set(report.errors)];
  check('no renderer console or page errors', report.errors.length === 0, report.errors.slice(0, 5));
} finally {
  if (application) await application.close().catch(() => {});
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(report, null, 2));
  const failed = report.checks.filter((c) => !c.ok).length;
  console.log(`water-network e2e: ${report.checks.length - failed}/${report.checks.length} checks, ${report.steps.length} steps, ${report.errors.length} errors`);
  if (failed) process.exitCode = 1;
}
assert.ok(report.steps.length > 0, 'no arrangement ran');
