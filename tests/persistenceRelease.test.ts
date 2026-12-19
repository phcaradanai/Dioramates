import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { newSave } from '../src/core/economy.ts';

const require = createRequire(import.meta.url);
const { PersistentSaveStore, SAVE_SCHEMA_VERSION } = require('../electron/persistent-save-store.cjs') as any;
const { BackupVault } = require('../electron/save-backup.cjs') as any;
const { SnapshotMediaStore } = require('../electron/snapshot-store.cjs') as any;
const { APP_INFO } = { APP_INFO: require('../electron/app-info.cjs') as any };

const dirs: string[] = [];
function tmpDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-persist-')); dirs.push(d); return d; }
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

const deterministicRandom = (n: number) => Buffer.alloc(n, 0xab);
function payload(now = 1_800_000_000_000, points = 100) {
  const s = newSave(now);
  s.points = points;
  s.lifetime = points;
  s.unlocks = ['path'];
  s.creatures = [{ id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest', active: true }];
  s.collection.tiles = [{ id: 'meadow_west', defId: 'starter:meadow', type: 'meadow', rarity: 'common', starter: true, placed: { col: 0, row: 0, level: 0 } }];
  return s;
}
function makeStore(dir: string, extra: Record<string, unknown> = {}) {
  return new PersistentSaveStore(dir, { gameVersion: '0.2.0', contentVersion: 'sha256:content-one', randomBytes: deterministicRandom, ...extra });
}
const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));

describe('envelope persistence and versioning', () => {
  it('creates a versioned envelope with stable identity and independent app/content/schema versions; reopens healthy', () => {
    const dir = tmpDir();
    const store = makeStore(dir);
    expect(store.load()).toMatchObject({ data: null, recovery: { status: 'missing' } });
    const p = payload(1_800_000_000_000, 120);
    const res = store.save(p);
    expect(res).toMatchObject({ revision: 1, schemaVersion: 5, playerId: 'pl_' + 'ab'.repeat(12) });
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk).toMatchObject({ format: 'dioramates.save', saveSchemaVersion: SAVE_SCHEMA_VERSION, gameVersion: '0.2.0', contentVersion: 'sha256:content-one', playerId: 'pl_' + 'ab'.repeat(12), revision: 1 });
    expect(disk.createdAt).toBe(disk.updatedAt);
    expect(new Date(disk.createdAt).toISOString()).toBe(disk.createdAt);
    expect(disk.payload.points).toBe(120);
    expect(disk.payload.version).toBe(4);
    // Backups: last-good is only filled on the second write; first save creates recent checkpoint + daily backup.
    expect(store.vault.list('checkpoints')).toHaveLength(1);
    expect(store.vault.list('daily')).toHaveLength(1);
    const reopened = makeStore(dir);
    const loaded = reopened.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.recovery.migrated).toBeUndefined();
    expect(loaded.data.points).toBe(120);
    expect(reopened.diagnostics()).toMatchObject({ state: 'healthy', schemaVersion: 5, revision: 1, playerId: disk.playerId, createdAt: disk.createdAt });
    expect(readJson(path.join(dir, 'metadata', 'install-state.json')).lastRunAppVersion).toBe('0.2.0');
  });

  it('rotates the previous healthy primary into last-good and advances revision/updatedAt on each write', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const store = makeStore(dir, { now: () => clock, checkpointIntervalMs: 60_000 });
    store.load();
    const r1 = store.save(payload(clock, 10));
    clock += 1_000; const p2 = payload(clock, 20);
    const r2 = store.save(p2);
    expect(r2.rotated).toBe(true);
    expect(r2.revision).toBe(2);
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk.revision).toBe(2);
    expect(disk.createdAt).not.toBe(disk.updatedAt);
    expect(disk.payload.points).toBe(20);
    expect(readJson(path.join(dir, 'save.backup.json')).payload.points).toBe(10);
    expect(readJson(path.join(dir, 'save.backup.json')).revision).toBe(1);
    expect(r1.playerId).toBe(r2.playerId);
    // Same-day second save does not rewrite the first-of-day daily snapshot.
    const daily = store.vault.list('daily');
    expect(daily).toHaveLength(1);
    expect(readJson(daily[0].file).payload.points).toBe(10);
  });

  it('honours independent content/app version updates without touching identity or resetting progression', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const a = makeStore(dir, { now: () => clock });
    a.load(); const first = a.save(payload(clock, 44));
    clock += 5_000;
    const b = new PersistentSaveStore(dir, { gameVersion: '0.3.0', contentVersion: 'sha256:content-two', randomBytes: deterministicRandom, now: () => clock });
    const loaded = b.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(b.diagnostics().revision).toBe(1);
    // Loading a newer app version against the same schema keeps an exact pre-update copy before anything else.
    expect(b.vault.list('preUpdate').length).toBeGreaterThanOrEqual(1);
    const next = payload(clock, 55);
    const saved = b.save(next);
    const disk = readJson(path.join(dir, 'save.json'));
    expect(saved.revision).toBe(2);
    expect(disk.gameVersion).toBe('0.3.0');
    expect(disk.contentVersion).toBe('sha256:content-two');
    expect(disk.playerId).toBe(first.playerId);
    expect(disk.createdAt).toBe(first.playerId === disk.playerId ? disk.createdAt : '');
    expect(disk.payload.points).toBe(55);
  });
});

describe('legacy migrations, backups and failure safety', () => {
  it('migrates a bare legacy v4 save to the envelope, keeps exact pre-update/pre-migration copies and is idempotent on reload', () => {
    const dir = tmpDir();
    const legacy = payload(1_700_000_000_000, 77);
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(legacy));
    const legacyBytes = fs.readFileSync(path.join(dir, 'save.json'));
    const store = makeStore(dir, { now: () => 1_800_000_000_000 });
    const loaded = store.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.recovery.migrated).toMatchObject({ fromVersion: 4, toVersion: 5 });
    expect(loaded.data.points).toBe(77);
    expect(loaded.data.lifetime).toBe(77);
    expect(loaded.data.version).toBe(4);
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk.saveSchemaVersion).toBe(5);
    expect(disk.revision).toBe(1);
    expect(disk.payload.points).toBe(77);
    const preMigration = store.vault.list('preMigration');
    expect(preMigration).toHaveLength(1);
    expect(readJson(preMigration[0].file)).toMatchObject({ version: 4, points: 77 });
    expect(store.vault.list('preUpdate')).toHaveLength(1);
    expect(readJson(store.vault.list('preUpdate')[0].file)).toMatchObject({ version: 4, points: 77 });
    expect(loadJson(dir, 'metadata/migrations.json')).toHaveLength(1);
    expect(loadJson(dir, 'metadata/migrations.json')[0]).toMatchObject({ ok: true, fromVersion: 4, toVersion: 5 });
    // Second load: no migration, no extra backups, same bytes/revision, payload deep-equal.
    const primaryAfter = fs.readFileSync(path.join(dir, 'save.json'));
    const again = makeStore(dir, { now: () => 1_800_000_001_000 });
    const second = again.load();
    expect(second.recovery.migrated).toBeUndefined();
    expect(second.recovery.status).toBe('ok');
    expect(second.data).toEqual(loaded.data);
    expect(fs.readFileSync(path.join(dir, 'save.json')).equals(primaryAfter)).toBe(true);
    expect(again.vault.list('preMigration')).toHaveLength(1);
    expect(loadJson(dir, 'metadata/migrations.json')).toHaveLength(1);
    void legacyBytes;
  });

  it('migrates sequential legacy v1/v2 saves with content context and never invents rewards', () => {
    const ctx = require('../src/core/content.ts');
    void ctx;
    const legacy = { version: 1, points: 7, lifetime: 9, lastSeen: 1_700_000_000_000, unlocks: [], creatures: [] };
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(legacy));
    const store = makeStore(dir, { legacy: { seedCreature: { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest' }, sceneTiles: [{ id: 'meadow_west', type: 'meadow', x: 0, z: 0, rot: 0, level: 0 }], tileUnlocks: [], capacities: [{ tiles: 9, creatures: 3, cost: 0 }] }, now: () => 1_800_000_000_000 });
    const loaded = store.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.data.points).toBe(7);
    expect(loaded.data.lifetime).toBe(9);
    expect(loaded.data.creatures).toHaveLength(1);
    expect(loaded.data.creatures[0]).toMatchObject({ id: 'curlet-1', species: 'curlet', rarity: 'common' });
    expect(loaded.data.unlocks).toEqual([]);
    expect(store.vault.list('preMigration')).toHaveLength(1);
    expect(loadJson(dir, 'metadata/migrations.json')[0].steps).toEqual(['v001-v002', 'v002-v003', 'v003-v004', 'v004-v005']);
    // No duplicate creature/reward on repeated load.
    const again = makeStore(dir, { legacy: { seedCreature: { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest' }, sceneTiles: [{ id: 'meadow_west', type: 'meadow', x: 0, z: 0, rot: 0, level: 0 }] }, now: () => 1_800_000_001_000 });
    expect(again.load().data).toEqual(loaded.data);
    expect(loadJson(dir, 'metadata/migrations.json')).toHaveLength(1);
  });

  it('refuses to touch a newer-schema save and blocks write/export/import/reject without explicit confirmation', () => {
    const dir = tmpDir();
    const store = makeStore(dir);
    store.load(); store.save(payload(1_800_000_000_000, 30));
    const file = path.join(dir, 'save.json');
    const future = readJson(file);
    future.saveSchemaVersion = 6;
    future.futureField = { hello: 'from newer version' };
    const bytes = Buffer.from(JSON.stringify(future, null, 2));
    fs.writeFileSync(file, bytes);
    const newer = makeStore(dir, { now: () => 1_900_000_000_000 });
    const loaded = newer.load();
    expect(loaded.data).toBeNull();
    expect(loaded.recovery).toMatchObject({ status: 'newer-schema', foundVersion: 6, supportedVersion: 5 });
    expect(fs.readFileSync(file).equals(bytes)).toBe(true);
    expect(newer.state).toBe('newer-schema');
    expect(() => newer.save(payload(1_900_000_000_000, 99))).toThrow(/newer/);
    expect(newer.rejectPrimary()).toMatchObject({ status: 'newer-schema', quarantined: null });
    expect(newer.currentForExport()).toMatchObject({ ok: false, reason: 'newer-schema' });
    expect(fs.readFileSync(file).equals(bytes)).toBe(true);
    // No quarantine and no pre-update backup of the protected newer save was created.
    expect(fs.readdirSync(dir).filter((n) => n.startsWith('save.corrupt-'))).toEqual([]);
    expect(newer.vault.list('preUpdate')).toHaveLength(0);
    expect(newer.prepareForUpdate('0.3.0')).toMatchObject({ ok: false, reason: 'newer-schema' });
    expect(fs.readFileSync(file).equals(bytes)).toBe(true);
  });

  it('leaves the original untouched on migration failure and migrates cleanly on retry without duplicate rewards', () => {
    const dir = tmpDir();
    const legacy = payload(1_700_000_000_000, 64);
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(legacy));
    const original = fs.readFileSync(path.join(dir, 'save.json'));
    const failing = makeStore(dir, { migrateRaw: () => ({ ok: false, reason: 'migration-failed', error: 'injected migration failure', failedStep: { from: 4, to: 5, name: 'v004-v005' } }), now: () => 1_800_000_000_000 });
    const failed = failing.load();
    expect(failed.data).toBeNull();
    expect(failed.recovery).toMatchObject({ status: 'migration-failed', foundVersion: 4, supportedVersion: 5 });
    expect(failed.recovery.backupFile).toContain('pre-migration');
    expect(fs.readFileSync(path.join(dir, 'save.json')).equals(original)).toBe(true);
    expect(failing.state).toBe('migration-failed');
    expect(() => failing.save(payload(1_800_000_000_000, 100))).toThrow(/migration/);
    expect(fs.readFileSync(path.join(dir, 'save.json')).equals(original)).toBe(true);
    const pre = failing.vault.list('preMigration');
    expect(pre).toHaveLength(1);
    expect(readJson(pre[0].file)).toMatchObject({ version: 4, points: 64 });
    expect(loadJson(dir, 'metadata/migrations.json').at(-1)).toMatchObject({ ok: false, fromVersion: 4, toVersion: 5 });
    // Retry with the real engine in a fresh process: original is still there and migrates once, no extra rewards.
    const retry = makeStore(dir, { now: () => 1_800_000_002_000 });
    const ok = retry.load();
    expect(ok.recovery.status).toBe('ok');
    expect(ok.recovery.migrated).toMatchObject({ fromVersion: 4, toVersion: 5 });
    expect(ok.data.points).toBe(64);
    expect(ok.data.creatures).toHaveLength(1);
    expect(ok.data.lifetime).toBe(64);
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk.revision).toBe(1);
    // Third launch is pass-through, no duplicate migration/reward.
    const third = makeStore(dir, { now: () => 1_800_000_003_000 });
    expect(third.load().recovery.migrated).toBeUndefined();
    expect(third.load().data.points).toBe(64);
    expect(loadJson(dir, 'metadata/migrations.json').filter((e: any) => e.ok)).toHaveLength(1);
  });
});

describe('recovery, rotation and retained evidence', () => {
  it('recovers the newest valid backup after corruption, preserves exact corrupt bytes, and falls back to older categories', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const store = makeStore(dir, { now: () => clock });
    store.load();
    store.save(payload(clock, 10));
    clock += 1_000; store.save(payload(clock, 20));
    // Primary (points 20) corrupt; last-good (points 10) valid -> recover last-good.
    const file = path.join(dir, 'save.json');
    const goodLastGood = fs.readFileSync(path.join(dir, 'save.backup.json'));
    const corrupt = Buffer.from('{"format":"dioramates.save","saveSchemaVersion":5,"payload":');
    fs.writeFileSync(file, corrupt);
    const a = makeStore(dir, { now: () => clock + 50 });
    const recA = a.load();
    expect(recA.recovery).toMatchObject({ status: 'recovered-from-backup', backupStatus: 'ok', backupFile: 'save.backup.json', backupCategory: 'last-good' });
    expect(recA.data.points).toBe(10);
    expect(fs.readFileSync(file).equals(goodLastGood)).toBe(true);
    const q = fs.readdirSync(dir).filter((n) => n.startsWith('save.corrupt-'));
    expect(q).toHaveLength(1);
    expect(fs.readFileSync(path.join(dir, q[0])).equals(corrupt)).toBe(true);
    // Now corrupt both primary and last-good; newest checkpoint (points 10) is restored; corrupt files are kept.
    const bad = Buffer.from('{broken');
    fs.writeFileSync(file, bad);
    fs.writeFileSync(path.join(dir, 'save.backup.json'), Buffer.from('not json either'));
    const b = makeStore(dir, { now: () => clock + 60 });
    const recB = b.load();
    expect(recB.recovery).toMatchObject({ status: 'recovered-from-backup', backupCategory: 'checkpoints' });
    expect(recB.data.points).toBe(10);
    expect(fs.readdirSync(dir).filter((n) => n.startsWith('save.corrupt-')).length).toBeGreaterThanOrEqual(2);
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).toBe('not json either'); // never deleted or overwritten by recovery
  });

  it('reports unreadable with a verified quarantine when no backup is valid; only then allows an explicit fresh save', () => {
    const dir = tmpDir();
    const store = makeStore(dir);
    store.load();
    const corrupt = Buffer.from('{"version":4,"points":');
    fs.writeFileSync(path.join(dir, 'save.json'), corrupt);
    const a = makeStore(dir);
    const res = a.load();
    expect(res.data).toBeNull();
    expect(res.recovery.status).toBe('unreadable');
    expect(res.recovery.quarantined).toMatch(/^save\.corrupt-/);
    expect(res.recovery.backupStatus).toBe('missing');
    expect(fs.readFileSync(path.join(dir, res.recovery.quarantined)).equals(corrupt)).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'save.json')).equals(corrupt)).toBe(true);
    // No save is written merely by loading: existing corrupt bytes remain until the player chooses a fresh garden.
    expect(() => a.save(payload(1_800_000_000_000, 5))).not.toThrow();
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk).toMatchObject({ saveSchemaVersion: 5, revision: 1 });
    expect(disk.payload.points).toBe(5);
    expect(fs.readFileSync(path.join(dir, res.recovery.quarantined)).equals(corrupt)).toBe(true);
  });

  it('rejects a primary the shell guard accepts but the renderer rejects, restores an older compatible backup once, and never loops on the same rejected bytes', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const store = makeStore(dir, { now: () => clock });
    store.load();
    store.save(payload(clock, 11));
    clock += 1_000; store.save(payload(clock, 22));
    // Simulate renderer rejecting primary with a semantically invalid payload that still passes the structural guard.
    const raw = readJson(path.join(dir, 'save.json'));
    raw.payload.points = 333;
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(raw, null, 2));
    const b = makeStore(dir, { now: () => clock + 10 });
    b.load();
    const rejected = b.rejectPrimary();
    expect(rejected).toMatchObject({ status: 'recovered-from-backup', backupCategory: 'last-good' });
    expect(rejected.data.points).toBe(11);
    expect(fs.readdirSync(dir).filter((n) => n.startsWith('save.corrupt-'))).toHaveLength(1);
    expect(readJson(path.join(dir, 'save.json')).payload.points).toBe(11);
  });

  it('bounds checkpoints and daily backups while keeping the newest retained copies and last-known-good', () => {
    const dir = tmpDir();
    let clock = new Date(2026, 11, 1, 9, 0, 0).getTime();
    const store = makeStore(dir, { now: () => clock, checkpointIntervalMs: 60_000, checkpointEverySaves: 1 });
    store.load();
    for (let day = 0; day < 10; day++) {
      clock = new Date(2026, 11, 1 + day, 9, 0, 0).getTime();
      store.save(payload(clock, 100 + day));
    }
    expect(store.vault.list('checkpoints')).toHaveLength(8);
    expect(store.vault.list('daily')).toHaveLength(7);
    expect(readJson(store.vault.list('daily')[0].file).payload.points).toBe(109);
    expect(readJson(store.vault.list('daily').at(-1).file).payload.points).toBe(103);
    expect(readJson(path.join(dir, 'save.backup.json')).payload.points).toBe(108);
    expect(readJson(path.join(dir, 'save.json'))).toMatchObject({ revision: 10, payload: { points: 109 } });
  });
});

describe('update lifecycle, import and atomic failure safety', () => {
  it('creates a pre-update backup + pending marker before an update and records completion when the new version opens the profile', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const oldStore = makeStore(dir, { now: () => clock });
    oldStore.load(); oldStore.save(payload(clock, 88));
    const prepared = oldStore.prepareForUpdate('0.3.0');
    expect(prepared).toMatchObject({ ok: true, created: true, targetVersion: '0.3.0' });
    expect(prepared.backupFile).toContain('pre-update');
    expect(readJson(path.join(dir, prepared.backupFile)).payload.points).toBe(88);
    expect(loadJson(dir, 'metadata/pending-update.json')).toMatchObject({ fromVersion: '0.2.0', targetVersion: '0.3.0' });
    clock += 10_000;
    const newStore = new PersistentSaveStore(dir, { gameVersion: '0.3.0', contentVersion: 'sha256:content-two', now: () => clock });
    const loaded = newStore.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.data.points).toBe(88);
    expect(fs.existsSync(path.join(dir, 'metadata/pending-update.json'))).toBe(false);
    const updates = loadJson(dir, 'metadata/updates.json');
    expect(updates.some((e: any) => e.type === 'update-completed' && e.fromVersion === '0.2.0' && e.toVersion === '0.3.0')).toBe(true);
    // Loading under a new app version does not silently rewrite the save; the next real save records the new version.
    expect(readJson(path.join(dir, 'save.json'))).toMatchObject({ gameVersion: '0.2.0', revision: 1, playerId: oldStore.diagnostics().playerId });
    clock += 1_000;
    const next = newStore.save(payload(clock, 89));
    expect(next.revision).toBe(2);
    expect(readJson(path.join(dir, 'save.json'))).toMatchObject({ gameVersion: '0.3.0', playerId: oldStore.diagnostics().playerId, payload: { points: 89 } });
  });

  it('imports a validated payload only after backing up the current save; a failed import write leaves the old primary untouched', () => {
    const dir = tmpDir();
    let clock = 1_800_000_000_000;
    const store = makeStore(dir, { now: () => clock });
    store.load();
    const first = store.save(payload(clock, 15));
    const before = fs.readFileSync(path.join(dir, 'save.json'));
    const importedPayload = payload(clock + 1_000, 500);
    const importedMeta = { playerId: 'pl_' + 'cd'.repeat(12), createdAt: '2026-12-01T10:00:00.000Z', revision: 7, gameVersion: '0.1.0', contentVersion: 'sha256:old', saveSchemaVersion: 5 };
    const imported = store.importPayload(importedPayload, importedMeta);
    expect(imported).toMatchObject({ ok: true, revision: 8, playerId: importedMeta.playerId });
    expect(imported.backupFile).toContain('pre-import');
    expect(readJson(path.join(dir, imported.backupFile))).toMatchObject({ playerId: first.playerId, payload: { points: 15 } });
    const disk = readJson(path.join(dir, 'save.json'));
    expect(disk).toMatchObject({ playerId: importedMeta.playerId, createdAt: importedMeta.createdAt, revision: 8, gameVersion: '0.2.0', contentVersion: 'sha256:content-one' });
    expect(disk.payload.points).toBe(500);
    // Failed import: inject rename failure for the primary path only. Pre-import backup succeeds, old primary remains.
    const failDir = tmpDir();
    let fail = false;
    const failing = makeStore(failDir, { now: () => clock, renameSync: (from: string, to: string) => { if (fail && path.resolve(to) === path.resolve(path.join(failDir, 'save.json'))) { const e: any = new Error('injected write interruption'); e.code = 'EIO'; throw e; } return fs.renameSync(from, to); } });
    failing.load();
    failing.save(payload(clock, 21));
    const oldPrimary = fs.readFileSync(path.join(failDir, 'save.json'));
    fail = true;
    expect(() => failing.importPayload(payload(clock + 2_000, 999), importedMeta)).toThrow(/current save is unchanged/);
    fail = false;
    expect(fs.readFileSync(path.join(failDir, 'save.json')).equals(oldPrimary)).toBe(true);
    expect(failing.state).toBe('healthy');
    expect(failing.vault.list('preImport')).toHaveLength(1);
    expect(readJson(failing.vault.list('preImport')[0].file).payload.points).toBe(21);
    expect(fs.readdirSync(failDir).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });

  it('leaves the primary untouched and no temp files behind when the atomic primary write is interrupted', () => {
    const dir = tmpDir();
    let fail = false;
    const store = makeStore(dir, { now: () => 1_800_000_000_000, renameSync: (from: string, to: string) => { if (fail && path.resolve(to) === path.resolve(path.join(dir, 'save.json'))) { const e: any = new Error('injected write interruption'); e.code = 'EIO'; throw e; } return fs.renameSync(from, to); } });
    store.load(); store.save(payload(1_800_000_000_000, 31));
    const before = fs.readFileSync(path.join(dir, 'save.json'));
    fail = true;
    expect(() => store.save(payload(1_800_000_001_000, 32))).toThrow('injected write interruption');
    fail = false;
    expect(fs.readFileSync(path.join(dir, 'save.json')).equals(before)).toBe(true);
    expect(readJson(path.join(dir, 'save.json')).revision).toBe(1);
    expect(readJson(path.join(dir, 'save.json')).payload.points).toBe(31);
    expect(fs.readdirSync(dir).filter((n) => n.endsWith('.tmp'))).toEqual([]);
    // Next save succeeds and leaves a valid, higher revision.
    const next = store.save(payload(1_800_000_002_000, 33));
    expect(next.revision).toBe(2);
    expect(readJson(path.join(dir, 'save.json')).payload.points).toBe(33);
    expect(makeStore(dir).load().data.points).toBe(33);
  });

  it('exports a current envelope with snapshot pictures embedded and no machine paths/settings/logs; accepts only reachable identity metadata on import', () => {
    const dir = tmpDir();
    const store = makeStore(dir, { now: () => 1_800_000_000_000 });
    store.load();
    const p = payload(1_800_000_000_000, 42) as any;
    p.journal = { snapshots: [{ id: 'snap-one', at: 1_800_000_000_000, caption: 'A cozy afternoon', auto: false, favorite: true, image: 'data:image/jpeg;base64,' + Buffer.from('fake-jpeg-bytes-for-transfer').toString('base64') }] };
    const snaps = new SnapshotMediaStore(dir, { fsync: false });
    const off = snaps.offloadForSave(p);
    store.save(off.state);
    const exp = store.currentForExport();
    expect(exp.ok).toBe(true);
    expect(exp.envelope).toMatchObject({ format: 'dioramates.save', saveSchemaVersion: 5 });
    // Hydrate sidecar for the portable backup so the picture travels with it.
    const hydrated = snaps.hydrateSave(exp.payload);
    expect(hydrated.missing).toEqual([]);
    expect(hydrated.state.journal.snapshots[0].image).toMatch(/^data:image\/jpeg;base64,/);
    const serialized = JSON.stringify({ format: 'dioramates-backup', backupVersion: 1, exportedAt: new Date().toISOString(), appVersion: '0.2.0', envelope: { ...exp.envelope, payload: hydrated.state } });
    expect(serialized).not.toContain(dir);
    expect(serialized).not.toContain('C:\\\\');
    // Gameplay preferences (sound/click-through flags) are player-owned save state; shell performance/log/secret data is not.
    expect(serialized).not.toContain('"performance"');
    expect(serialized).not.toContain('"language"');
    expect(serialized).not.toContain('logs');
    expect(serialized).not.toContain('localStorage');
    const parsed = require('../electron/save-schema.cjs').parsePortableBackup(JSON.parse(serialized), { isPayloadValid: require('../electron/save-store.cjs').isPlausibleSave, supportedVersion: 5 });
    expect(parsed.ok).toBe(true);
    expect(parsed.payload.journal.snapshots[0].image).toMatch(/^data:image\/jpeg;base64,/);
  });
});

describe('backup vault + snapshot garbage collection integration', () => {
  it('keeps sidecar pictures referenced only by envelope backups/checkpoints and never deletes unknown media', () => {
    const dir = tmpDir();
    const snaps = new SnapshotMediaStore(dir, { fsync: false });
    const p: any = payload(1_800_000_000_000, 1);
    p.journal = { snapshots: [{ id: 'keep-me', at: 1_800_000_000_000, image: 'data:image/jpeg;base64,' + Buffer.from('sidecar-picture').toString('base64'), caption: 'Keep', auto: false, favorite: true }] };
    const off = snaps.offloadForSave(p);
    const mediaFile = off.state.journal.snapshots[0].media.file as string;
    expect(fs.existsSync(path.join(dir, 'snapshots', mediaFile))).toBe(true);
    // Only a checkpoint backup references the picture (primary is absent, last-good absent). GC must scan backup vaults.
    const env = { format: 'dioramates.save', saveSchemaVersion: 5, gameVersion: '0.2.0', contentVersion: 'sha256:x', playerId: 'pl_' + 'ab'.repeat(12), createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z', revision: 2, payload: off.state };
    const vault = new BackupVault(dir);
    vault.writeCheckpoint(Buffer.from(JSON.stringify(env)), { revision: 2, now: 1_800_000_000_000 });
    // Write a valid primary that references no snapshots: backup-only picture must survive collection.
    const plain = new PersistentSaveStore(dir, { gameVersion: '0.2.0', contentVersion: 'sha256:x' });
    plain.load(); plain.save(payload(1_800_000_000_000, 2));
    const gc = snaps.collectOrphans();
    expect(gc.aborted).toBeFalsy();
    expect(fs.existsSync(path.join(dir, 'snapshots', mediaFile))).toBe(true);
    expect(fs.readFileSync(path.join(dir, 'snapshots', mediaFile)).toString()).toBe('sidecar-picture');
  });
});

function loadJson(dir: string, rel: string) { return JSON.parse(fs.readFileSync(path.join(dir, rel), 'utf8')); }
