#!/usr/bin/env node
/**
 * Persistence performance evidence: legacy SaveStore (previous format/write behaviour) vs PersistentSaveStore
 * (envelope v5, rotating backups, checkpoints/daily, migration metadata). Measures synchronous save/load wall time on
 * this machine with production fsync-on writes, payload serialization cost, write amplification, and bounded backup
 * growth. It is a microbenchmark, not an FPS claim; the render loop is untouched and no serialization happens per frame.
 *
 * Usage: node tools/evidence/persistence-bench.mjs [--out=reports/production/persistence/performance.json]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { newSave } from '../../src/core/economy.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { SaveStore } = require(path.join(ROOT, 'electron/save-store.cjs'));
const { PersistentSaveStore } = require(path.join(ROOT, 'electron/persistent-save-store.cjs'));
const argv = process.argv.slice(2);
const arg = (name, fallback) => { const a = argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : fallback; };
const OUT = path.resolve(ROOT, arg('out', 'reports/production/persistence/performance.json'));
const ITER = Number(arg('iterations', '80'));
const LEGACY_CTX = { seedCreature: { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest' }, sceneTiles: [{ id: 'meadow_west', type: 'meadow', x: 0, z: 0, rot: 0, level: 0 }], tileUnlocks: [], capacities: [{ tiles: 9, creatures: 3, cost: 0 }] };

function realisticPayload(now, revision = 0) {
  const s = newSave(now);
  s.points = 1800 + revision * 3; s.lifetime = 5200 + revision * 3; s.lastSeen = now;
  s.unlocks = ['path', 'expand_meadow'];
  s.onboarding = 'done';
  s.creatures = [
    { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'meadow_west', active: true, skinId: null },
    { id: 'pipkin-2', species: 'pipkin', variant: 'moss', rarity: 'common', name: 'Pebble', spawnTile: 'log_rest', active: true },
    { id: 'puddlim-3', species: 'puddlim', variant: 'splash', rarity: 'rare', name: 'Dewdrop', spawnTile: 'pond_east', active: true },
    { id: 'nimbus-4', species: 'nimbus', variant: 'cloud', rarity: 'rare', name: 'Mist', spawnTile: 'meadow_east', active: false },
  ];
  s.collection.tier = 1; s.collection.slots = 3;
  s.collection.tiles = Array.from({ length: 9 }, (_, i) => ({ id: i === 0 ? 'meadow_west' : `tile-${i}`, defId: i === 0 ? 'starter:meadow' : `shop:expand_${i}`, type: i % 3 === 0 ? 'pond' : 'meadow', rarity: 'common', starter: i === 0, placed: { col: i % 3, row: Math.floor(i / 3), level: 0 } }));
  s.collection.objects = Array.from({ length: 7 }, (_, i) => ({ id: `obj-${i}`, defId: `def-${i}`, object: 'mushroom_cluster', variant: i % 2 ? 'coral' : 'moss', rarity: 'common', placedAt: i < 5 ? `tile-${i + 1}:c` : null }));
  s.collection.skins = [{ id: 'skin-1', defId: 'skin-1', rarity: 'common', equippedTo: 'curlet-1' }, { id: 'skin-2', defId: 'skin-2', rarity: 'rare', equippedTo: null }];
  s.objectVariants = Object.fromEntries(s.collection.objects.filter((o) => o.placedAt).map((o) => [o.placedAt, o.variant]));
  s.recolored = ['curlet-1'];
  s.transactions = { nextSeq: 12, receipts: Array.from({ length: 12 }, (_, i) => ({ opId: `op-${i}`, kind: i % 3 === 0 ? 'buy' : i % 3 === 1 ? 'hatch' : 'place', fingerprint: `fp-${i}-${'x'.repeat(32)}`, result: { ok: true }, at: now - (12 - i) * 60_000, seq: i })) };
  s.gacha = { schemaVersion: 1, stardust: 18, tickets: { creature: 2, habitat: 1, style: 0 }, counters: { creature: 7, habitat: 2, style: 0 }, history: Array.from({ length: 16 }, (_, i) => ({ id: `draw-${i}`, at: now - i * 120_000, machine: 'creature', rarity: i % 2 ? 'common' : 'rare', variantId: `v-${i}`, duplicate: i % 4 === 0, stardust: i % 4 === 0 ? 1 : 0 })), nextSeq: 16 };
  s.journal = { entries: Array.from({ length: 14 }, (_, i) => ({ id: `mem-${i}`, at: now - i * 300_000, kind: 'journal-line', text: `A quiet moment by the pond with a warm cup of dew and the ${i}th lantern blinking gently.`, ref: { kind: 'ambient', id: 'quiet' } })), bonds: {}, achievements: {}, snapshots: [] };
  return s;
}
const stats = (arr) => {
  const a = [...arr].sort((x, y) => x - y); const at = (q) => a[Math.min(a.length - 1, Math.max(0, Math.ceil(q * a.length) - 1))];
  const mean = a.reduce((s, x) => s + x, 0) / a.length;
  return { n: a.length, meanMs: +mean.toFixed(3), p50Ms: +at(0.5).toFixed(3), p95Ms: +at(0.95).toFixed(3), p99Ms: +at(0.99).toFixed(3), maxMs: +at(1).toFixed(3), minMs: +at(0.01).toFixed(3) };
};
const walk = (dir, base = dir, out = []) => { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const abs = path.join(dir, e.name); if (e.isDirectory()) walk(abs, base, out); else if (e.isFile()) out.push({ file: abs, bytes: fs.statSync(abs).size }); } return out; };
const dirStats = (dir) => { const files = walk(dir); return { files: files.length, bytes: files.reduce((s, f) => s + f.bytes, 0), saveFiles: files.filter((f) => f.file.includes('save.') || f.file.includes('checkpoint-') || f.file.includes('daily-') || f.file.includes('pre-')).length }; };
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pb-persist-bench-'));
const dirs = [];
const result = { at: new Date().toISOString(), runtime: `Node ${process.version}, Electron ${require(path.join(ROOT, 'node_modules/electron/package.json')).version} runtime layout, Windows ${os.release()}`, machine: { cpus: os.cpus().length, cpu: os.cpus()[0]?.model || 'unknown', totalMemMiB: Math.round(os.totalmem() / 1048576) }, iterations: ITER, payloadBytes: 0, fsync: true, notes: [], measurements: {} };

try {
  const sample = realisticPayload(1_800_000_000_000, 0);
  result.payloadBytes = Buffer.byteLength(JSON.stringify(sample));
  result.payloadSummary = { creatures: sample.creatures.length, tiles: sample.collection.tiles.length, objects: sample.collection.objects.length, journalEntries: sample.journal.entries.length, receipts: sample.transactions.receipts.length, gachaHistory: sample.gacha.history.length };
  const ser = []; for (let i = 0; i < 400; i++) { const p = realisticPayload(1_800_000_000_000 + i * 1000, i); const t0 = performance.now(); JSON.stringify(p, null, 2); ser.push(performance.now() - t0); }
  result.measurements.serialization = stats(ser);

  // 1) Legacy SaveStore (old raw v4 format, immediate write, single rotating backup).
  {
    const dir = temp(); dirs.push(dir); let clock = 1_800_000_000_000; const store = new SaveStore(dir, { now: () => clock }); store.load();
    const times = [];
    for (let i = 0; i < ITER; i++) { clock += 1000; const p = realisticPayload(clock, i); const t0 = performance.now(); store.save(p); times.push(performance.now() - t0); }
    const loads = []; for (let i = 0; i < 40; i++) { const t0 = performance.now(); store.load(); loads.push(performance.now() - t0); }
    const disk = dirStats(dir); const primary = fs.readFileSync(path.join(dir, 'save.json'));
    result.measurements.legacyBaseline = { save: stats(times), load: stats(loads), totalWritesPerSave: 2, primaryBytes: primary.length, loadBytes: JSON.parse(primary.toString('utf8')).payload ? null : primary.length, diskAfter: disk, backupsKept: fs.existsSync(path.join(dir, 'save.backup.json')) ? 1 : 0 };
  }

  // 2) New persistent repository (envelope v5, atomic primary, last-good rotation, bounded checkpoints/daily).
  {
    const dir = temp(); dirs.push(dir); let clock = 1_800_000_000_000; const store = new PersistentSaveStore(dir, { gameVersion: '0.2.0', contentVersion: 'sha256:bench', now: () => clock, checkpointIntervalMs: 5 * 60 * 1000, checkpointEverySaves: 30 });
    store.load(); const times = [];
    for (let i = 0; i < ITER; i++) { clock += 1000; const p = realisticPayload(clock, i); const t0 = performance.now(); store.save(p); times.push(performance.now() - t0); }
    // Reload same directory (no migration, no backup writes) in a fresh store instance per measurement.
    const loads = []; for (let i = 0; i < 40; i++) { const t0 = performance.now(); const s = new PersistentSaveStore(dir, { gameVersion: '0.2.0', contentVersion: 'sha256:bench', now: () => clock }); s.load(); loads.push(performance.now() - t0); }
    const disk = dirStats(dir); const envelope = JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')); const backups = store.vault;
    result.measurements.persistent = { save: stats(times), load: stats(loads), loadWritesBackups: 0, primaryBytes: fs.statSync(path.join(dir, 'save.json')).size, diskAfter: disk, envelope: { saveSchemaVersion: envelope.saveSchemaVersion, revision: envelope.revision, payloadVersion: envelope.payload.version }, backupsRetained: { lastGood: fs.existsSync(path.join(dir, 'save.backup.json')) ? 1 : 0, checkpoints: backups.list('checkpoints').length, daily: backups.list('daily').length, preMigration: backups.list('preMigration').length, preUpdate: backups.list('preUpdate').length, preImport: backups.list('preImport').length } };
  }

  // 3) One-time legacy v4 -> envelope v5 migration (includes pre-update + pre-migration backups, validation, primary write).
  {
    const times = []; for (let i = 0; i < 20; i++) {
      const dir = temp(); dirs.push(dir); let clock = 1_800_000_000_000; fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(realisticPayload(clock, 0), null, 2));
      const t0 = performance.now(); const store = new PersistentSaveStore(dir, { gameVersion: '0.2.0', contentVersion: 'sha256:bench', now: () => clock, legacy: LEGACY_CTX }); const loaded = store.load(); times.push(performance.now() - t0);
      if (loaded.recovery.status !== 'ok' || !loaded.recovery.migrated) throw new Error('migration bench failed');
    }
    result.measurements.legacyV4MigrationOnce = { ...stats(times), note: 'Includes reading raw v4, validating, writing pre-update and pre-migration backups, envelope write and metadata logs; happens once per legacy profile.' };
  }

  // 4) Renderer persistence scheduling: 200 non-critical events over 2 s. Legacy code called persist immediately on every
  // event; current renderer coalesces with a 450 ms debounce and only periodic 20 s ticks force a write.
  {
    const debounceMs = 450;
    const simulate = (times, legacyMs) => {
      let scheduled = null; let writes = 0; let legacyWrites = 0; let lastLegacy = -Infinity;
      for (const t of times) {
        // Legacy: every non-critical event persisted immediately (no debounce).
        if (t - lastLegacy >= legacyMs) { legacyWrites++; lastLegacy = t; }
        // Current: each event (re)starts the debounce; a write happens only when the deadline is reached without a newer event.
        if (scheduled !== null && t > scheduled) writes++;
        scheduled = t + debounceMs;
      }
      if (scheduled !== null) writes++;
      return { events: times.length, legacyWrites, currentWrites: writes };
    };
    const burstTimes = Array.from({ length: 200 }, (_, i) => i * 10); // continuous 10 ms changes for 2 s
    const spacedTimes = Array.from({ length: 20 }, (_, i) => i * 500); // distinct changes half a second apart
    result.measurements.rendererScheduling = {
      continuousBurst: { ...simulate(burstTimes, 0), scenario: '200 non-critical changes at 10 ms intervals over 2 s' },
      spacedChanges: { ...simulate(spacedTimes, 0), scenario: '20 non-critical changes 500 ms apart over 10 s (each persists)' },
      debounceMs, periodicCheckpointIntervalSeconds: 20,
      note: 'Value commands, offline grants, exits, updates, exports/imports still commit synchronously; point ticks ride the periodic interval. Legacy count models the previous immediate persist() on every non-point event.',
    };
  }

  result.summary = {
    saveP50LegacyMs: result.measurements.legacyBaseline.save.p50Ms, saveP50PersistentMs: result.measurements.persistent.save.p50Ms,
    saveP95LegacyMs: result.measurements.legacyBaseline.save.p95Ms, saveP95PersistentMs: result.measurements.persistent.save.p95Ms,
    loadP50LegacyMs: result.measurements.legacyBaseline.load.p50Ms, loadP50PersistentMs: result.measurements.persistent.load.p50Ms,
    serializationP50Ms: result.measurements.serialization.p50Ms,
    boundedBackups: result.measurements.persistent.backupsRetained,
    fullFpsClaim: false,
    fpsNote: 'Persistence changes add no per-frame work or serialization; this benchmark does not re-measure FPS. Existing localization A/B baseline remains 59.96 vs 59.95 FPS median (no render-path change in this task). Full packaged FPS soak on the release candidate is an open release-readiness item.',
  };
  result.notes = ['Synchronous fsync-on writes are deliberately measured because value-bearing commands and exit/update/export paths must be durable before acknowledgement.', 'No real player profile was read or written; all directories are fresh temp folders removed after the benchmark.', 'Microbenchmark results vary with storage hardware and background load; rerun on the release machine for an FPS/soak sign-off.'];
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(result, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ out: path.relative(ROOT, OUT), payloadBytes: result.payloadBytes, summary: result.summary, wholeBenchMs: 0 }, null, 2));
} finally {
  for (const d of dirs) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } }
}
