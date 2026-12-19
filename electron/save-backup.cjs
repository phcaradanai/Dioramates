/**
 * Dioramates save backup vault.
 *
 * Owns the bounded, categorised copies that live under <userData>/backups/. It never touches the live primary or
 * the legacy last-known-good slot (save.backup.json, kept at the profile root for backwards compatibility); callers
 * pass already-validated raw bytes. Every write is temp-file + fsync + atomic rename. Retention is per category and
 * only ever removes files in that category that match our own prefix; unknown files and quarantine evidence are
 * never deleted.
 *
 * Categories:
 *   checkpoints/    recent automatic rollback points (created at a bounded cadence while saving)
 *   daily/          first good save of each local calendar day
 *   pre-migration/  exact raw primary before any schema migration
 *   pre-update/     exact raw primary when a different app version starts against this profile (or before an update)
 *   pre-import/     exact raw primary before a player-confirmed backup import replaces it
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const BACKUP_RETENTION = Object.freeze({
  checkpoints: 8,
  daily: 7,
  preMigration: 5,
  preUpdate: 5,
  preImport: 3,
});

const CATEGORY_INFO = Object.freeze({
  checkpoints: { dir: 'checkpoints', prefix: 'checkpoint-' },
  daily: { dir: 'daily', prefix: 'daily-' },
  preMigration: { dir: 'pre-migration', prefix: 'pre-migration-' },
  preUpdate: { dir: 'pre-update', prefix: 'pre-update-' },
  preImport: { dir: 'pre-import', prefix: 'pre-import-' },
});

const SAFE_VERSION = /^[0-9A-Za-z][0-9A-Za-z._-]{0,40}$/;
const asBuffer = (data) => (Buffer.isBuffer(data) ? data : typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const stampFor = (now) => new Date(now).toISOString().replace(/[:.]/g, '-');
const dayFor = (now) => {
  // Local calendar day is what a player expects for "daily" backups. Use local getters, not UTC.
  const d = new Date(now);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const safeVersion = (v) => {
  const s = String(v ?? 'unknown').replace(/[^0-9A-Za-z._-]/g, '-').slice(0, 40);
  return SAFE_VERSION.test(s) ? s : 'unknown';
};

class BackupVault {
  constructor(profileDir, opts = {}) {
    this.profileDir = path.resolve(profileDir);
    this.root = path.join(this.profileDir, 'backups');
    this.now = opts.now ?? Date.now;
    this.fsync = opts.fsync !== false;
    this.retention = { ...BACKUP_RETENTION, ...(opts.retention || {}) };
    this.lastGoodPath = path.join(this.profileDir, 'save.backup.json');
    /** @type {null | ((file: string, data: Buffer) => void)} */
    this.writeFile = opts.writeFile ?? ((file, data) => this._atomic(file, data));
    this.renameSync = opts.renameSync ?? fs.renameSync.bind(fs);
  }

  _ioDir(category) {
    const info = CATEGORY_INFO[category];
    if (!info) throw new Error(`unknown backup category: ${String(category)}`);
    return { dir: path.join(this.root, info.dir), prefix: info.prefix };
  }

  _atomic(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    let fd = null;
    try {
      fd = fs.openSync(tmp, 'w');
      fs.writeFileSync(fd, data);
      if (this.fsync) fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = null;
      for (let attempt = 0; ; attempt++) {
        try { this.renameSync(tmp, file); break; } catch (err) {
          const transient = err && ['EPERM', 'EACCES', 'EBUSY'].includes(err.code);
          if (attempt < 3 && transient) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15); continue; }
          throw err;
        }
      }
      if (this.fsync) { try { const dfd = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); } } catch { /* directory fsync best effort */ } }
    } catch (err) {
      if (fd !== null) { try { fs.closeSync(fd); } catch { /* closed */ } }
      try { fs.rmSync(tmp, { force: true }); } catch { /* best effort */ }
      throw err;
    }
  }

  /**
   * Write one raw backup copy. Returns { name, relativePath, bytes, sha256 }. `prefix` may be supplied to produce
   * readable names; it is sanitised and prefixed with the category prefix.
   */
  write(category, raw, opts = {}) {
    raw = asBuffer(raw);
    if (!raw.length) throw new Error('refusing to write an empty backup');
    const { dir, prefix } = this._ioDir(category);
    const now = opts.now ?? this.now();
    const unique = opts.unique !== false;
    const extra = opts.suffix ? `-${String(opts.suffix).replace(/[^0-9A-Za-z._-]/g, '-').slice(0, 40)}` : '';
    let name = String(opts.name || '').replace(/[^0-9A-Za-z._-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
    if (!name) name = `${prefix}${stampFor(now)}${extra}`;
    if (!name.startsWith(prefix)) name = `${prefix}${name}`;
    if (!name.endsWith('.json')) name += '.json';
    fs.mkdirSync(dir, { recursive: true });
    let target = path.join(dir, name);
    if (unique) {
      let n = 0;
      while (fs.existsSync(target)) { n++; name = name.replace(/(?:-\d+)?\.json$/, `-${n}.json`); target = path.join(dir, name); }
    }
    this.writeFile(target, raw);
    // Retention is enforced automatically on every category write so disk usage stays bounded even if the caller
    // never calls pruneAll(). Only files in this category matching our prefix are ever considered.
    try { this.prune(category); } catch { /* retention failure must not hide a successfully written backup */ }
    return { name, relativePath: path.posix.join('backups', path.basename(dir), name), bytes: raw.length, sha256: sha256(raw), at: new Date(now).toISOString() };
  }

  /** Raw primary bytes copied before a schema migration. */
  writePreMigration(raw, { fromVersion, toVersion, now } = {}) {
    return this.write('preMigration', raw, { now, suffix: `v${safeVersion(fromVersion)}-to-v${safeVersion(toVersion)}` });
  }

  /** Raw primary bytes copied before a different application version runs (or before an updater quits to install). */
  writePreUpdate(raw, { fromVersion, toVersion, now } = {}) {
    return this.write('preUpdate', raw, { now, suffix: `from-${safeVersion(fromVersion)}-to-${safeVersion(toVersion)}` });
  }

  /** Raw primary bytes copied before a confirmed import replaces the player's current progression. */
  writePreImport(raw, { now } = {}) {
    return this.write('preImport', raw, { now });
  }

  /** Automatic recent rollback point. */
  writeCheckpoint(raw, { revision, now, tag } = {}) {
    const rev = Number.isFinite(revision) ? `rev${Math.max(0, Math.floor(revision))}` : 'rev';
    return this.write('checkpoints', raw, { now, suffix: tag ? `${rev}-${String(tag).slice(0, 24)}` : rev });
  }

  /** First good save of a local day. Existing day file is kept (first-of-day semantics). */
  writeDaily(raw, { now } = {}) {
    const day = dayFor(now ?? this.now());
    const { dir, prefix } = this._ioDir('daily');
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `${prefix}${day}.json`);
    if (fs.existsSync(target)) return { name: `${prefix}${day}.json`, relativePath: path.posix.join('backups', path.basename(dir), `${prefix}${day}.json`), bytes: asBuffer(raw).length, created: false, at: new Date(now ?? this.now()).toISOString() };
    this.writeFile(target, asBuffer(raw));
    try { this.prune('daily'); } catch { /* retention best effort */ }
    return { name: `${prefix}${day}.json`, relativePath: path.posix.join('backups', path.basename(dir), `${prefix}${day}.json`), bytes: asBuffer(raw).length, created: true, at: new Date(now ?? this.now()).toISOString() };
  }

  /** Files in a category, newest first (name carries timestamp; mtime is the fallback). */
  list(category) {
    const { dir, prefix } = this._ioDir(category);
    let names = [];
    try { names = fs.readdirSync(dir).filter((n) => n.startsWith(prefix) && n.endsWith('.json')); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
    const rows = [];
    for (const name of names) {
      const file = path.join(dir, name);
      try {
        const st = fs.statSync(file);
        if (!st.isFile()) continue;
        rows.push({ category, name, relativePath: path.posix.join('backups', path.basename(dir), name), file, bytes: st.size, mtimeMs: st.mtimeMs });
      } catch { /* vanished between listing and stat: ignore */ }
    }
    rows.sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));
    return rows;
  }

  /** Enforce the per-category retention limit. Unknown files, quarantine evidence and other categories are untouched. */
  prune(category) {
    const limit = Number.isFinite(this.retention[category]) ? Math.max(0, Math.floor(this.retention[category])) : 0;
    const rows = this.list(category);
    const remove = rows.slice(limit);
    const removed = [];
    for (const row of remove) {
      try { fs.rmSync(row.file, { force: true }); removed.push(row.relativePath); } catch { /* best effort; retried next prune */ }
    }
    return { category, kept: rows.length - removed.length, removed };
  }

  pruneAll() {
    const out = {};
    for (const category of Object.keys(CATEGORY_INFO)) out[category] = this.prune(category);
    return out;
  }

  /**
   * Recovery candidates in preference order after the live primary has been rejected: last-known-good first, then
   * checkpoints newest→oldest, daily backups newest→oldest, then explicit pre-migration / pre-update / pre-import
   * snapshots. Host files outside backups/ are never enumerated. Callers validate and migrate each candidate.
   */
  recoveryCandidates() {
    const out = [];
    // Last known good lives at the profile root as save.backup.json (legacy-compatible slot).
    try {
      const st = fs.statSync(this.lastGoodPath);
      if (st.isFile() && st.size > 0) out.push({ category: 'last-good', name: 'save.backup.json', relativePath: 'save.backup.json', file: this.lastGoodPath, bytes: st.size, mtimeMs: st.mtimeMs });
    } catch { /* absent */ }
    for (const category of ['checkpoints', 'daily', 'preMigration', 'preUpdate', 'preImport']) {
      for (const row of this.list(category)) out.push(row);
    }
    return out;
  }
}

module.exports = { BackupVault, BACKUP_RETENTION, CATEGORY_INFO, dayFor, sha256 };
