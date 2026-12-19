/** Bounded soak of the living world (trial profile): 12 awake friends, friendships forming, celebrations hosted back to back. Heap, fps and frame time sampled; not a multi-hour certification. */
import { _electron } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process';
import { newSave } from '../../src/core/economy.ts'; import { loadContent } from '../../tests/helpers.ts';
const ROOT = process.cwd(); const OUT = path.join(ROOT, 'reports', 'production', 'r11-soak'); fs.mkdirSync(OUT, { recursive: true });
const MINUTES = Number(process.argv[2] ?? 4);
const stage = path.join(os.tmpdir(), `pb-soak-${Date.now()}`); const profile = path.join(stage, 'profile'); fs.mkdirSync(profile, { recursive: true });
spawnSync('icacls', [stage, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { windowsHide: true });
const c = loadContent(); const now = Date.now(); const save = newSave(now); save.points = 90000; save.lifetime = 90000; save.lastSeen = now; save.onboarding = 'done'; save.collection.tier = 3;
const spawnTile = c.scene.creatures[0]?.spawnTile ?? c.scene.tiles[0]?.id ?? ''; const fam = c.families.families; const species = Object.keys(fam);
save.creatures = Array.from({ length: 12 }, (_, i) => { const sp = species[i % species.length]; const v = Object.entries(fam[sp].variants).find(([, x]) => x.rarity === 'common')[0]; return { id: `s${i}`, species: sp, variant: v, rarity: 'common', name: `Pal${i}`, spawnTile, isNew: false, active: true, skinId: null }; });
fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(save));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const app = await _electron.launch({ args: ['.', '--no-sandbox', '--trial=gacha'], cwd: ROOT, env: { ...process.env, PB_USER_DATA: profile }, timeout: 90000 });
const page = await app.firstWindow(); const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); }); page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
await page.locator('#pb-ui .pb-pill').waitFor({ state: 'visible', timeout: 90000 }); await sleep(4000);
const samples = []; const ids = ['picnic', 'garden_party', 'birthday', 'blossom', 'grand_festival'];
const end = Date.now() + MINUTES * 60000; let n = 0;
while (Date.now() < end) {
  if (n % 3 === 0) await page.evaluate((id) => { const p = window.pb.world.player; p.celebrate(id); }, ids[(n / 3) % ids.length | 0]);
  await sleep(10000); n++;
  samples.push(await page.evaluate(async () => { const rafFps = await new Promise((res) => { let f = 0; const t0 = performance.now(); const tick = () => { f++; if (performance.now() - t0 < 2000) requestAnimationFrame(tick); else res(f / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(tick); }); const w = window.pb.world; const i = w.renderer.info.render; const j = w.ledger.state.journal?.counters ?? {}; return { t: Math.round(performance.now() / 1000), fps: +rafFps.toFixed(1), calls: i.calls, tris: i.triangles, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, meetings: j.meetings ?? 0, friendships: j.friendships ?? 0, celebrations: j.celebrations ?? 0, entries: w.ledger.state.journal?.entries?.length ?? 0 }; }));
}
try { await app.evaluate(({ app: ea }) => ea.quit()); } catch {} await sleep(800); try { await app.close(); } catch {}
const heap = samples.map((s) => s.heapMB).filter((x) => x != null); const fps = samples.map((s) => s.fps);
const report = { at: new Date().toISOString(), minutes: MINUTES, creatures: 12, samples, summary: { fpsMin: Math.min(...fps), fpsMean: +(fps.reduce((a, b) => a + b, 0) / fps.length).toFixed(2), heapFirst: heap[0], heapLast: heap.at(-1), heapMax: Math.max(...heap), consoleErrors: errors.length, finalMeetings: samples.at(-1).meetings, finalFriendships: samples.at(-1).friendships, finalCelebrations: samples.at(-1).celebrations }, errors: errors.slice(0, 5) };
fs.writeFileSync(path.join(OUT, 'living-soak.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report.summary));
process.exit(errors.length ? 1 : 0);
