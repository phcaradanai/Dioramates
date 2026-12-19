import { describe, expect, it, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { newSave } from '../src/core/economy.ts';

const require = createRequire(import.meta.url);
const { SaveStore, isPlausibleSave, writeFileAtomic } = require('../electron/save-store.cjs') as {
  SaveStore: new (dir: string, opts?: Record<string, unknown>) => {
    load(): { data: any; recovery: any };
    save(data: unknown): { bytes: number; rotated: boolean };
    rejectPrimary(): { status: string; quarantined?: string | null; error?: string; data?: any };
    mainPath: string; backupPath: string; primaryHealthy: boolean;
  };
  isPlausibleSave: (raw: unknown) => boolean;
  writeFileAtomic: (file: string, data: string | Buffer, opts?: Record<string, unknown>) => void;
};

const dirs: string[] = [];
function tmpDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-save-store-'));
  dirs.push(dir);
  return dir;
}
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

function v3(points: number, now = 1_700_000_000_000) {
  const s = newSave(now);
  s.points = points;
  s.lifetime = points;
  return s;
}

const v2 = {
  version: 2, points: 42, lifetime: 99, lastSeen: 1_700_000_000_000, unlocks: ['path'],
  creatures: [{ id: 'curlet-1', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Curly', spawnTile: 'meadow_west', isNew: false }],
  onboarding: 'done', incubator: { slots: 1, eggs: [] }, placedTiles: [], unplacedTiles: [],
  objectVariants: {}, settings: { sound: true, clickThrough: true, alwaysOnTop: true },
};
const v1 = { version: 1, points: 7, lifetime: 7, lastSeen: 1_700_000_000_000, unlocks: [], creatures: [] };

describe('save plausibility guard', () => {
  it('accepts every supported save version and realistic v4 state', () => {
    expect(isPlausibleSave(v3(12))).toBe(true);
    expect(v3(12).version).toBe(4);
    expect(isPlausibleSave(v2)).toBe(true);
    expect(isPlausibleSave(v1)).toBe(true);
    const legacy3 = { ...v3(12) } as Record<string, any>; legacy3.version = 3; delete legacy3.transactions;
    expect(isPlausibleSave(legacy3)).toBe(true);
  });
  it('rejects malformed / truncated shapes that must never rotate into the backup slot', () => {
    expect(isPlausibleSave(null)).toBe(false);
    expect(isPlausibleSave([])).toBe(false);
    expect(isPlausibleSave({ ...v3(1), points: '1' })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), version: 99 })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), transactions: { nextSeq: 0, receipts: 'bad' } })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), transactions: undefined })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), collection: undefined })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), creatures: [{ id: 'x' }] })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), objectVariants: { a: 2 } })).toBe(false);
    expect(isPlausibleSave({ ...v3(1), incubator: { slots: 1, eggs: [{ slot: 0 }] } })).toBe(false);
    expect(isPlausibleSave({ ...v2, placedTiles: [{ id: 'x' }] })).toBe(false);
    // Values Zod rejects as unsafe integers must also fail the shell guard (renderer/shell parity).
    const base = v3(1);
    expect(isPlausibleSave({ ...base, collection: { ...base.collection, tier: 1e20 } })).toBe(false);
    expect(isPlausibleSave({ ...base, incubator: { ...base.incubator, slots: 1e20 } })).toBe(false);
  });
});

describe('SaveStore', () => {
  it('starts clean when no save exists, then rotates each previous good primary into the backup', () => {
    const dir = tmpDir();
    const store = new SaveStore(dir, { now: () => 1000 });
    expect(store.load()).toEqual({ data: null, recovery: { status: 'missing', backupStatus: 'missing' } });
    const a = v3(10); const b = v3(20); const c = v3(30);
    expect(store.save(a).rotated).toBe(false);
    expect(fs.existsSync(path.join(dir, 'save.backup.json'))).toBe(false);
    expect(store.save(b).rotated).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(10);
    store.save(c);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(30);
    const again = new SaveStore(dir).load();
    expect(again.recovery.status).toBe('ok');
    expect(again.data.points).toBe(30);
  });

  it('recovers a truncated primary from the previous good backup and keeps the damaged bytes', () => {
    const dir = tmpDir();
    const writer = new SaveStore(dir, { now: () => 5000 });
    writer.load();
    writer.save(v3(10)); writer.save(v3(20)); writer.save(v3(30));
    const full = fs.readFileSync(path.join(dir, 'save.json'));
    const damaged = full.subarray(0, Math.max(1, Math.floor(full.length / 2)));
    fs.writeFileSync(path.join(dir, 'save.json'), damaged);
    const beforeBackup = fs.readFileSync(path.join(dir, 'save.backup.json'));
    const res = new SaveStore(dir, { now: () => 7777 }).load();
    expect(res.recovery.status).toBe('recovered-from-backup');
    expect(res.recovery.quarantined).toBe('save.corrupt-7777.json');
    expect(res.data.points).toBe(20);
    expect(fs.readFileSync(path.join(dir, 'save.corrupt-7777.json'))).toEqual(damaged);
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(beforeBackup);
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'))).toEqual(beforeBackup);
  });

  it('also recovers JSON-valid but structurally invalid primaries, and a missing primary', () => {
    const dir = tmpDir();
    const store = new SaveStore(dir, { now: () => 8000 });
    store.load(); store.save(v3(10)); store.save(v3(20)); store.save(v3(30));
    const bad = { ...v3(999), collection: { tier: 0, tiles: 'not-an-array' } };
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(bad));
    const res = new SaveStore(dir, { now: () => 8001 }).load();
    expect(res.recovery.status).toBe('recovered-from-backup');
    expect(res.data.points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, res.recovery.quarantined), 'utf8')).points).toBe(999);
    fs.rmSync(path.join(dir, 'save.json'));
    const missing = new SaveStore(dir, { now: () => 8002 }).load();
    expect(missing.recovery.status).toBe('recovered-from-backup');
    expect(missing.recovery.quarantined ?? null).toBeNull();
    expect(missing.data.points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(20);
  });

  it('with no readable backup reports unreadable, preserves the primary untouched, and never promotes it to backup', () => {
    const dir = tmpDir();
    const damaged = Buffer.from('{"version":3,"points":12,"broken":', 'utf8');
    fs.writeFileSync(path.join(dir, 'save.json'), damaged);
    const store = new SaveStore(dir, { now: () => 9000 });
    const res = store.load();
    expect(res.data).toBeNull();
    expect(res.recovery.status).toBe('unreadable');
    expect(res.recovery.backupStatus).toBe('missing');
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(damaged);
    expect(fs.readFileSync(path.join(dir, 'save.corrupt-9000.json'))).toEqual(damaged);
    // The player explicitly chose a fresh start: the first new save is allowed, but corrupt data never enters the backup.
    const first = store.save(v3(1));
    expect(first.rotated).toBe(false);
    expect(fs.existsSync(path.join(dir, 'save.backup.json'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(1);
    expect(fs.readFileSync(path.join(dir, 'save.corrupt-9000.json'))).toEqual(damaged);
    expect(new SaveStore(dir).load().recovery.status).toBe('ok');
  });

  it('renderer rejection quarantines the primary and restores a guarded backup', () => {
    const dir = tmpDir();
    const writer = new SaveStore(dir, { now: () => 123 });
    writer.load(); writer.save(v3(10)); writer.save(v3(20)); writer.save(v3(30)); // primary 30, backup 20
    // Simulate a primary the lightweight shell guard accepted but the renderer rejected.
    const s = new SaveStore(dir, { validate: () => true, now: () => 456 });
    expect(s.load().data.points).toBe(30);
    const rejected = s.rejectPrimary();
    expect(rejected.status).toBe('recovered-from-backup');
    expect(rejected.quarantined).toBe('save.corrupt-456.json');
    expect(rejected.data.points).toBe(20);
    const q = rejected.quarantined ?? '';
    expect(JSON.parse(fs.readFileSync(path.join(dir, q), 'utf8')).points).toBe(30);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(20);
    // The restored primary is healthy again and can rotate before the next write.
    const saved = s.save(v3(40));
    expect(saved.rotated).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(40);
  });

  it('renderer rejection with no readable backup requires explicit fresh start only after a verified quarantine copy', () => {
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(v3(77)));
    const s = new SaveStore(dir, { validate: () => true, now: () => 456 });
    s.load();
    const rejected = s.rejectPrimary();
    expect(rejected.status).toBe('unreadable');
    expect(rejected.quarantined).toBe('save.corrupt-456.json');
    expect(s.save(v3(3)).rotated).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.corrupt-456.json'), 'utf8')).points).toBe(77);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(3);
  });

  it('treats unsafe-integer save shapes as corrupt and recovers the guarded backup', () => {
    const dir = tmpDir();
    const writer = new SaveStore(dir, { now: () => 123 });
    writer.load(); writer.save(v3(10)); writer.save(v3(20)); writer.save(v3(30));
    const bad = v3(999); (bad.collection as any).tier = 1e20; // parseSave/Zod rejects; Number.isInteger would accept
    fs.writeFileSync(path.join(dir, 'save.json'), JSON.stringify(bad));
    const res = new SaveStore(dir, { now: () => 321 }).load();
    expect(res.recovery.status).toBe('recovered-from-backup');
    expect(res.data.points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, res.recovery.quarantined), 'utf8')).points).toBe(999);
  });

  it('keeps a non-UTF-8 damaged primary byte-exact in quarantine', () => {
    const dir = tmpDir();
    const damaged = Buffer.from([0xff, 0xfe, 0x00, 0x7b, 0x80, 0x0a, 0xc3]);
    fs.writeFileSync(path.join(dir, 'save.json'), damaged);
    const res = new SaveStore(dir, { now: () => 4321 }).load();
    expect(res.recovery.status).toBe('unreadable');
    expect(res.recovery.quarantined).toBe('save.corrupt-4321.json');
    expect(fs.readFileSync(path.join(dir, 'save.corrupt-4321.json'))).toEqual(damaged);
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(damaged);
  });

  it('never overwrites or replaces the primary after a transient read I/O error', () => {
    const dir = tmpDir();
    const writer = new SaveStore(dir, { now: () => 123 });
    writer.load(); writer.save(v3(10)); writer.save(v3(20)); writer.save(v3(30));
    const primary30 = fs.readFileSync(path.join(dir, 'save.json'));
    const backup20 = fs.readFileSync(path.join(dir, 'save.backup.json'));
    let failReads = 1;
    const io = { ...fs, readFileSync: (file: any, ...rest: any[]) => {
      if (String(file) === path.join(dir, 'save.json') && failReads-- > 0) { const e: any = new Error('sharing violation'); e.code = 'EBUSY'; throw e; }
      return (fs.readFileSync as any)(file, ...rest);
    } };
    const s = new SaveStore(dir, { fs: io, now: () => 500 });
    const failed = s.load();
    expect(failed.data).toBeNull();
    expect(failed.recovery.status).toBe('io-error');
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(primary30);
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'))).toEqual(backup20);
    expect(fs.readdirSync(dir).filter((f) => f.startsWith('save.corrupt-'))).toEqual([]);
    // Retrying when the file is readable again returns the newer primary, not the older backup.
    const retried = s.load();
    expect(retried.recovery.status).toBe('ok');
    expect(retried.data.points).toBe(30);
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(primary30);
  });

  it('aborts a save on a transient read I/O error and retries cleanly without losing the previous version', () => {
    const dir = tmpDir();
    const writer = new SaveStore(dir, { now: () => 123 });
    writer.load(); writer.save(v3(10)); writer.save(v3(20)); writer.save(v3(30));
    let failReads = 0;
    const io = { ...fs, readFileSync: (file: any, ...rest: any[]) => {
      if (String(file) === path.join(dir, 'save.json') && failReads-- > 0) { const e: any = new Error('sharing violation'); e.code = 'EBUSY'; throw e; }
      return (fs.readFileSync as any)(file, ...rest);
    } };
    const s = new SaveStore(dir, { fs: io, now: () => 777 });
    expect(s.load().data.points).toBe(30);
    failReads = 1;
    expect(() => s.save(v3(40))).toThrow(/could not read the current save/);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(30);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(20);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    const saved = s.save(v3(40));
    expect(saved.rotated).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).points).toBe(40);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(30);
  });

  it('refuses any overwrite of a damaged save when the verified quarantine copy could not be written', () => {
    const dir = tmpDir();
    const main = path.join(dir, 'save.json');
    const damaged = Buffer.from('{damaged bytes', 'utf8');
    fs.writeFileSync(main, damaged);
    const io = { ...fs, renameSync: (from: string, to: string) => {
      if (path.basename(to).startsWith('save.corrupt-')) { const e: any = new Error('cannot copy evidence'); e.code = 'EIO'; throw e; }
      return fs.renameSync(from, to);
    } };
    const s = new SaveStore(dir, { fs: io, now: () => 999 });
    const res = s.load();
    expect(res.recovery.status).toBe('unreadable');
    expect(res.recovery.quarantined).toBeFalsy();
    expect(fs.readFileSync(main)).toEqual(damaged);
    expect(() => s.save(v3(1))).toThrow(/no verified quarantine copy/);
    expect(fs.readFileSync(main)).toEqual(damaged);
    expect(fs.existsSync(path.join(dir, 'save.backup.json'))).toBe(false);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('preserves the original raw legacy save in the backup slot before the first migrated v4 write', () => {
    const dir = tmpDir();
    const original = Buffer.from(JSON.stringify(v2, null, 2), 'utf8');
    fs.writeFileSync(path.join(dir, 'save.json'), original);
    const store = new SaveStore(dir, { now: () => 222 });
    const loaded = store.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.data.version).toBe(2);
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(original); // untouched until the app actually saves
    const migrated = v3(42);
    store.save(migrated);
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'))).toEqual(original);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).version).toBe(4);
  });

  it('preserves a raw v3 save unchanged until migration writes and keeps it as backup', () => {
    const dir = tmpDir();
    const legacy = { ...v3(77) } as Record<string, any>; legacy.version = 3; delete legacy.transactions;
    const original = Buffer.from(JSON.stringify(legacy, null, 2), 'utf8');
    fs.writeFileSync(path.join(dir, 'save.json'), original);
    const store = new SaveStore(dir, { now: () => 223 });
    const loaded = store.load();
    expect(loaded.recovery.status).toBe('ok');
    expect(loaded.data.version).toBe(3);
    expect(loaded.data.transactions).toBeUndefined();
    expect(fs.readFileSync(path.join(dir, 'save.json'))).toEqual(original);
    store.save(v3(78));
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'))).toEqual(original);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).version).toBe(4);
  });

  it('rejects an invalid backup as recovery source and allocates unique quarantine names', () => {
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'save.json'), '{"version":3}');
    fs.writeFileSync(path.join(dir, 'save.backup.json'), 'not json');
    const r = new SaveStore(dir, { now: () => 1 }).load();
    expect(r.recovery).toMatchObject({ status: 'unreadable', backupStatus: 'invalid', quarantined: 'save.corrupt-1.json' });
    // A second damaged primary in the same millisecond gets a non-colliding copy.
    fs.writeFileSync(path.join(dir, 'save.json'), '{"version":3,"other":1}');
    const r2 = new SaveStore(dir, { now: () => 1 }).load();
    expect(r2.recovery.quarantined).toBe('save.corrupt-1-1.json');
    expect(fs.readdirSync(dir).filter((f) => f.startsWith('save.corrupt-1')).sort()).toEqual(['save.corrupt-1-1.json', 'save.corrupt-1.json']);
  });
});

describe('atomic file replacement', () => {
  it('keeps the old primary intact and removes its temp file when the final rename fails', () => {
    const dir = tmpDir();
    const file = path.join(dir, 'save.json');
    fs.writeFileSync(file, 'old-good');
    let fail = 4; // exhaust the initial attempt + three bounded transient retries
    const io = { ...fs, renameSync: (from: string, to: string) => { if (to === file && fail-- > 0) { const e: any = new Error('busy'); e.code = 'EBUSY'; throw e; } return fs.renameSync(from, to); } };
    expect(() => writeFileAtomic(file, 'new', { fs: io, fsync: false })).toThrow('busy');
    expect(fs.readFileSync(file, 'utf8')).toBe('old-good');
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('a failed save leaves both the live primary and previous backup readable', () => {
    const dir = tmpDir();
    const main = path.join(dir, 'save.json');
    let failPrimary = false;
    const io = { ...fs, renameSync: (from: string, to: string) => { if (to === main && failPrimary) { const e: any = new Error('busy'); e.code = 'EBUSY'; throw e; } return fs.renameSync(from, to); } };
    const store = new SaveStore(dir, { fs: io, now: () => 42 });
    store.load(); store.save(v3(10)); store.save(v3(20));
    failPrimary = true;
    expect(() => store.save(v3(30))).toThrow('busy');
    expect(JSON.parse(fs.readFileSync(main, 'utf8')).points).toBe(20);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).points).toBe(20);
    expect(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp'))).toEqual([]);
    failPrimary = false;
    expect(store.save(v3(30)).rotated).toBe(true);
    expect(JSON.parse(fs.readFileSync(main, 'utf8')).points).toBe(30);
  });
});
