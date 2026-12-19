import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { BackupVault, BACKUP_RETENTION } = require('../electron/save-backup.cjs') as any;

const dirs: string[] = [];
function tmpDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-backup-vault-')); dirs.push(d); return d; }
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });
const DAY = 24 * 60 * 60 * 1000;

describe('BackupVault categories, retention and safety', () => {
  it('writes atomic, categorised copies and keeps the documented per-category retention limits', () => {
    const dir = tmpDir();
    let now = Date.UTC(2026, 11, 18, 10, 0, 0);
    const vault = new BackupVault(dir, { now: () => now });
    for (let i = 0; i < 12; i++) { now += 60_000; vault.writeCheckpoint(Buffer.from(JSON.stringify({ revision: i })), { revision: i }); }
    expect(vault.list('checkpoints')).toHaveLength(BACKUP_RETENTION.checkpoints);
    expect(BACKUP_RETENTION.checkpoints).toBe(8);
    vault.prune('checkpoints');
    const kept = vault.list('checkpoints');
    expect(kept).toHaveLength(8);
    expect(kept.map((r: any) => JSON.parse(fs.readFileSync(r.file, 'utf8')).revision)).toEqual([11, 10, 9, 8, 7, 6, 5, 4]);
    expect(vault.list('checkpoints').every((r: any) => r.relativePath.startsWith('backups/checkpoints/checkpoint-'))).toBe(true);
    expect(fs.readdirSync(path.join(dir, 'backups', 'checkpoints')).filter((f: string) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('keeps the first good save of each local calendar day, one file per day, within the daily limit', () => {
    const dir = tmpDir();
    let now = new Date(2026, 11, 1, 9, 0, 0).getTime();
    const vault = new BackupVault(dir, { now: () => now });
    const first = vault.writeDaily(Buffer.from('{"points":1}'), { now });
    expect(first.created).toBe(true);
    expect(first.name).toBe('daily-2026-12-01.json');
    const sameDay = vault.writeDaily(Buffer.from('{"points":2}'), { now: now + 3600_000 });
    expect(sameDay.created).toBe(false);
    expect(fs.readFileSync(path.join(dir, 'backups', 'daily', first.name), 'utf8')).toBe('{"points":1}');
    for (let d = 2; d <= 10; d++) {
      now = new Date(2026, 11, d, 9, 0, 0).getTime();
      vault.writeDaily(Buffer.from(JSON.stringify({ points: d })), { now });
    }
    vault.prune('daily');
    const names = vault.list('daily').map((r: any) => r.name);
    expect(names).toHaveLength(BACKUP_RETENTION.daily);
    expect(names[0]).toBe('daily-2026-12-10.json');
    expect(names.at(-1)).toBe('daily-2026-12-04.json');
  });

  it('never prunes unknown files, quarantine evidence, the primary or legacy backup slot', () => {
    const dir = tmpDir();
    const vault = new BackupVault(dir);
    fs.writeFileSync(path.join(dir, 'save.json'), '{"live":true}');
    fs.writeFileSync(path.join(dir, 'save.backup.json'), '{"lastGood":true}');
    fs.writeFileSync(path.join(dir, 'save.corrupt-123.json'), '{"damaged":true}');
    const cdir = path.join(dir, 'backups', 'checkpoints');
    fs.mkdirSync(cdir, { recursive: true });
    fs.writeFileSync(path.join(cdir, 'notes.txt'), 'keep me');
    fs.writeFileSync(path.join(cdir, 'foreign-backup.json'), '{"foreign":true}');
    for (let i = 0; i < 12; i++) vault.writeCheckpoint(Buffer.from('{}'), { revision: i, now: 1_700_000_000_000 + i });
    vault.pruneAll();
    expect(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).toBe('{"live":true}');
    expect(fs.readFileSync(path.join(dir, 'save.backup.json'), 'utf8')).toBe('{"lastGood":true}');
    expect(fs.existsSync(path.join(dir, 'save.corrupt-123.json'))).toBe(true);
    expect(fs.readFileSync(path.join(cdir, 'notes.txt'), 'utf8')).toBe('keep me');
    expect(fs.existsSync(path.join(cdir, 'foreign-backup.json'))).toBe(true);
    expect(vault.list('checkpoints')).toHaveLength(8);
  });

  it('orders recovery candidates: last-known-good, checkpoints newest-first, daily newest-first, then explicit pre-migration/pre-update/pre-import', () => {
    const dir = tmpDir();
    const vault = new BackupVault(dir);
    fs.writeFileSync(path.join(dir, 'save.backup.json'), '{"good":1}');
    vault.writePreMigration(Buffer.from('{"v":1}'), { fromVersion: 1, toVersion: 5, now: 1000 });
    vault.writePreUpdate(Buffer.from('{"u":1}'), { fromVersion: '0.1.0', toVersion: '0.2.0', now: 2000 });
    vault.writePreImport(Buffer.from('{"i":1}'), { now: 3000 });
    vault.writeDaily(Buffer.from('{"d":1}'), { now: new Date(2026, 11, 17, 9).getTime() });
    vault.writeDaily(Buffer.from('{"d":2}'), { now: new Date(2026, 11, 18, 9).getTime() });
    vault.writeCheckpoint(Buffer.from('{"c":1}'), { revision: 1, now: 4000 });
    vault.writeCheckpoint(Buffer.from('{"c":2}'), { revision: 2, now: 5000 });
    const cats = vault.recoveryCandidates().map((c: any) => c.category);
    expect(cats).toEqual(['last-good', 'checkpoints', 'checkpoints', 'daily', 'daily', 'preMigration', 'preUpdate', 'preImport']);
    expect(cats.indexOf('preMigration')).toBeLessThan(cats.indexOf('preUpdate'));
    expect(cats.indexOf('preUpdate')).toBeLessThan(cats.indexOf('preImport'));
    expect(vault.recoveryCandidates()[0].relativePath).toBe('save.backup.json');
    expect(fs.existsSync(vault.recoveryCandidates()[0].file)).toBe(true);
  });

  it('writes exact bytes atomically and leaves no partial files when an atomic write fails', () => {
    const dir = tmpDir();
    let fail = true;
    const vault = new BackupVault(dir);
    // Inject an atomic writer that fails before rename; the vault must leave no partial file and report the failure.
    const vault2 = new BackupVault(dir, { writeFile: (file: string, data: Buffer) => { const tmp = `${file}.${Date.now()}.tmp`; fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(tmp, data); try { if (fail) throw Object.assign(new Error('busy'), { code: 'EBUSY' }); fs.renameSync(tmp, file); } finally { try { fs.rmSync(tmp, { force: true }); } catch {} } } });
    expect(() => vault2.writeCheckpoint(Buffer.from('{"x":1}'), { revision: 1 })).toThrow('busy');
    expect(vault2.list('checkpoints')).toHaveLength(0);
    fail = false;
    const ok = vault2.writeCheckpoint(Buffer.from('{"x":2}'), { revision: 2 });
    expect(JSON.parse(fs.readFileSync(path.join(dir, ok.relativePath), 'utf8'))).toEqual({ x: 2 });
    expect(vault.list('preMigration')).toHaveLength(0);
  });
});
