/**
 * Dioramates save storage guard (Electron shell).
 *
 * Roles:
 *   save.json            live save the page reads and writes
 *   save.backup.json     previous good primary, rotated before every new write
 *   save.corrupt-*.json  byte-exact quarantine evidence for an unreadable primary
 *
 * Writes are temp-file + fsync + atomic rename. A failed write never truncates the live save.
 * load() never overwrites a primary after a read I/O error. Invalid data is quarantined first and
 * verified byte-for-byte; only then may a readable backup be restored. If no verified backup exists,
 * the renderer receives `unreadable` with a confirmed quarantine name and must ask before starting fresh.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ONBOARDING = new Set(['welcome', 'first_egg', 'hatching', 'meet', 'spend', 'done']);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string';
const isBool = (v) => typeof v === 'boolean';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isInt = (v) => Number.isSafeInteger(v);
const isStrArray = (v) => Array.isArray(v) && v.every(isStr);
const isIntObj = (v, keys) => isObj(v) && keys.every((k) => isInt(v[k]));
const isPlacement = (v) => isObj(v) && isInt(v.col) && isInt(v.row) && isInt(v.level);
const isSettings = (v) =>
  isObj(v) &&
  isBool(v.sound) &&
  isBool(v.clickThrough) &&
  isBool(v.alwaysOnTop) &&
  (v.quality === undefined || ['eco', 'balanced', 'high'].includes(v.quality)) &&
  (v.frameCap === undefined || ['auto', '60', '30', '15'].includes(v.frameCap));
const isEgg = (v) => isObj(v) && isInt(v.slot) && v.slot >= 0 && isStr(v.eggId) && isNum(v.boughtAt) && isNum(v.hatchMs) && v.hatchMs > 0;
const isIncubator = (v) => isObj(v) && isInt(v.slots) && v.slots >= 1 && Array.isArray(v.eggs) && v.eggs.every(isEgg);
const isVariantRecord = (v) => isObj(v) && Object.values(v).every(isStr);
const isCreatureBase = (v) =>
  isObj(v) && isStr(v.id) && isStr(v.species) && isStr(v.variant) && isStr(v.rarity) && isStr(v.name) && isStr(v.spawnTile);
const isCreatureV2 = (v) => isCreatureBase(v) && (v.isNew === undefined || isBool(v.isNew));
const isCreatureV3 = (v) =>
  isCreatureV2(v) && (v.active === undefined || isBool(v.active)) && (v.skinId === undefined || v.skinId === null || isStr(v.skinId));
const FAILURE_REASONS = new Set(['poor', 'busy', 'owned', 'locked', 'unknown', 'full', 'blocked', 'storage', 'conflict']);
const isPlayerResult = (v) => isObj(v) && (v.ok === true || (v.ok === false && FAILURE_REASONS.has(v.reason)));
const isReceipt = (v) =>
  isObj(v) && isStr(v.opId) && v.opId.length >= 1 && v.opId.length <= 200 && isStr(v.kind) && v.kind.length >= 1 && v.kind.length <= 80 &&
  isStr(v.fingerprint) && v.fingerprint.length >= 1 && v.fingerprint.length <= 2048 && isPlayerResult(v.result) &&
  isNum(v.at) && isInt(v.seq) && v.seq >= 0;
const isTransactions = (v) => isObj(v) && isInt(v.nextSeq) && v.nextSeq >= 0 && Array.isArray(v.receipts) && v.receipts.length <= 128 && v.receipts.every(isReceipt);

/** Structural guard used by the shell before rotating a backup or overwriting the primary. */
function isPlausibleSave(raw) {
  if (!isObj(raw) || !isInt(raw.version)) return false;
  if (raw.version === 1) {
    return (
      isNum(raw.points) && isNum(raw.lifetime) && isNum(raw.lastSeen) && isStrArray(raw.unlocks) &&
      Array.isArray(raw.creatures) &&
      raw.creatures.every((c) => isObj(c) && isStr(c.id) && isStr(c.species) && isStr(c.variant) && isStr(c.rarity))
    );
  }
  if (raw.version === 2) {
    return (
      isNum(raw.points) && isNum(raw.lifetime) && isNum(raw.lastSeen) && isStrArray(raw.unlocks) &&
      Array.isArray(raw.creatures) && raw.creatures.every(isCreatureV2) &&
      ONBOARDING.has(raw.onboarding) && isIncubator(raw.incubator) &&
      Array.isArray(raw.placedTiles) &&
      raw.placedTiles.every((t) => isObj(t) && isStr(t.unlockId) && isStr(t.id) && isStr(t.type) && isInt(t.col) && isInt(t.row) && isInt(t.level)) &&
      isStrArray(raw.unplacedTiles) && isVariantRecord(raw.objectVariants) &&
      (raw.recolored === undefined || isStrArray(raw.recolored)) && isSettings(raw.settings)
    );
  }
  if (raw.version === 3 || raw.version === 4) {
    const c = raw.collection;
    return (raw.version !== 4 || isTransactions(raw.transactions)) && (
      isNum(raw.points) && isNum(raw.lifetime) && isNum(raw.lastSeen) && isStrArray(raw.unlocks) &&
      Array.isArray(raw.creatures) && raw.creatures.every(isCreatureV3) &&
      ONBOARDING.has(raw.onboarding) && isIncubator(raw.incubator) &&
      isObj(c) && isInt(c.tier) && c.tier >= 0 &&
      Array.isArray(c.tiles) &&
      c.tiles.every((t) => isObj(t) && isStr(t.id) && isStr(t.defId) && isStr(t.type) && isStr(t.rarity) && isBool(t.starter) && (t.origin === undefined || isIntObj(t.origin, ['col', 'row', 'level', 'rot'])) && (t.placed === null || isPlacement(t.placed))) &&
      Array.isArray(c.objects) &&
      c.objects.every((o) => isObj(o) && isStr(o.id) && isStr(o.defId) && isStr(o.object) && isStr(o.variant) && isStr(o.rarity) && (o.placedAt === null || isStr(o.placedAt))) &&
      Array.isArray(c.skins) &&
      c.skins.every((s) => isObj(s) && isStr(s.id) && isStr(s.defId) && isStr(s.rarity) && (s.equippedTo === null || isStr(s.equippedTo))) &&
      isVariantRecord(raw.objectVariants) && (raw.recolored === undefined || isStrArray(raw.recolored)) && isSettings(raw.settings)
    );
  }
  return false;
}

const TRANSIENT_RENAME = new Set(['EPERM', 'EACCES', 'EBUSY']);
function pause(ms) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); }
function asBuffer(data) { return Buffer.isBuffer(data) ? data : typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data); }

/** Temp-file + fsync + atomic rename. Leaves no temp file behind on failure. */
function writeFileAtomic(file, data, opts = {}) {
  const io = opts.fs ?? fs;
  const rename = opts.renameSync ?? io.renameSync.bind(io);
  io.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  let fd = null;
  try {
    fd = io.openSync(tmp, 'w');
    io.writeFileSync(fd, data);
    if (opts.fsync !== false) io.fsyncSync(fd);
    io.closeSync(fd);
    fd = null;
    for (let attempt = 0; ; attempt++) {
      try { rename(tmp, file); break; } catch (err) {
        if (attempt < 3 && TRANSIENT_RENAME.has(err?.code)) { pause(15); continue; }
        throw err;
      }
    }
    if (opts.fsync !== false) {
      try { const dfd = io.openSync(path.dirname(file), 'r'); try { io.fsyncSync(dfd); } finally { io.closeSync(dfd); } } catch { /* directory fsync is best-effort */ }
    }
  } catch (err) {
    if (fd !== null) { try { io.closeSync(fd); } catch { /* already closed */ } }
    try { io.rmSync(tmp, { force: true }); } catch { /* nothing else to clean */ }
    throw err;
  }
}

class SaveStore {
  constructor(dir, opts = {}) {
    this.dir = dir;
    this.io = opts.fs ?? fs;
    this.renameSync = opts.renameSync ?? this.io.renameSync.bind(this.io);
    this.now = opts.now ?? Date.now;
    this.fsync = opts.fsync !== false;
    this.validate = opts.validate ?? isPlausibleSave;
    this.mainPath = path.join(dir, 'save.json');
    this.backupPath = path.join(dir, 'save.backup.json');
    /** unknown | healthy | missing | quarantined | io-error | quarantine-failed */
    this.state = 'unknown';
    this.primaryHealthy = false;
    this.preservedRaw = null;
    this.preservedName = null;
  }

  _setHealthy() { this.state = 'healthy'; this.primaryHealthy = true; this.preservedRaw = null; this.preservedName = null; }
  _setState(state) { this.state = state; this.primaryHealthy = state === 'healthy'; }

  /** Raw bytes are kept for exact quarantine; a read I/O failure is distinct from invalid data. */
  _read(file) {
    let raw;
    try { raw = asBuffer(this.io.readFileSync(file)); } catch (err) {
      if (err?.code === 'ENOENT') return { ok: false, exists: false, reason: 'missing' };
      return { ok: false, exists: true, reason: 'read-error', raw: null, code: err?.code ?? 'EIO', error: err?.message ?? String(err) };
    }
    try { const data = JSON.parse(raw.toString('utf8')); if (this.validate(data)) return { ok: true, exists: true, raw, data }; return { ok: false, exists: true, reason: 'invalid-shape', raw }; }
    catch { return { ok: false, exists: true, reason: 'invalid-json', raw }; }
  }

  _atomic(file, data) {
    writeFileAtomic(file, data, { fs: this.io, renameSync: this.renameSync, fsync: this.fsync });
  }

  /** Write a quarantine copy and verify its bytes equal the damaged input. */
  _quarantine(raw) {
    raw = asBuffer(raw);
    this.io.mkdirSync(this.dir, { recursive: true });
    const stamp = this.now();
    for (let n = 0; n < 1000; n++) {
      const name = n === 0 ? `save.corrupt-${stamp}.json` : `save.corrupt-${stamp}-${n}.json`;
      const target = path.join(this.dir, name);
      if (this.io.existsSync(target)) continue;
      this._atomic(target, raw);
      let check;
      try { check = asBuffer(this.io.readFileSync(target)); } catch { try { this.io.rmSync(target, { force: true }); } catch { /* ignore */ } throw new Error('quarantine copy could not be read back'); }
      if (!check.equals(raw)) { try { this.io.rmSync(target, { force: true }); } catch { /* ignore */ } throw new Error('quarantine copy did not match the damaged bytes'); }
      return name;
    }
    throw new Error('could not allocate a unique quarantine filename');
  }

  _preserve(raw) {
    raw = asBuffer(raw);
    if (this.preservedRaw && this.preservedRaw.equals(raw) && this.preservedName) return this.preservedName;
    const name = this._quarantine(raw);
    this.preservedRaw = Buffer.from(raw);
    this.preservedName = name;
    return name;
  }

  /** Read primary, falling back to a guarded backup only after a verified quarantine copy of damaged bytes. */
  load() {
    this.io.mkdirSync(this.dir, { recursive: true });
    const main = this._read(this.mainPath);
    if (main.ok) { this._setHealthy(); return { data: main.data, recovery: { status: 'ok' } }; }
    if (main.reason === 'read-error') {
      this._setState('io-error'); this.preservedRaw = null; this.preservedName = null;
      return { data: null, recovery: { status: 'io-error', error: main.code } };
    }
    let quarantined = null;
    if (main.exists && main.raw !== null) {
      try { quarantined = this._preserve(main.raw); }
      catch (err) {
        this._setState('quarantine-failed'); this.preservedRaw = null; this.preservedName = null;
        return { data: null, recovery: { status: 'unreadable', quarantined: null, error: `could not keep a safe copy: ${err?.message ?? err}` } };
      }
    }
    const backup = this._read(this.backupPath);
    if (backup.reason === 'read-error') {
      this._setState('io-error');
      return { data: null, recovery: { status: 'io-error', quarantined, error: 'could not read the backup' } };
    }
    if (backup.ok) {
      try { this._atomic(this.mainPath, backup.raw); }
      catch (err) {
        this._setState('quarantined');
        return { data: null, recovery: { status: 'unreadable', quarantined, error: `could not restore the backup: ${err?.message ?? err}` } };
      }
      this._setHealthy();
      return { data: backup.data, recovery: { status: 'recovered-from-backup', quarantined, backupStatus: 'ok' } };
    }
    if (!main.exists) { this._setState('missing'); return { data: null, recovery: { status: 'missing', backupStatus: backup.exists ? 'invalid' : 'missing' } }; }
    this._setState('quarantined');
    return { data: null, recovery: { status: 'unreadable', quarantined, backupStatus: backup.exists ? 'invalid' : 'missing' } };
  }

  /**
   * The renderer's schema validator rejected a primary the lightweight shell guard accepted.
   * Quarantine and verify its bytes, then recover a guarded backup if one exists. When recovery is
   * possible the restored primary is durable before this returns `recovered-from-backup`.
   */
  rejectPrimary() {
    let raw;
    try { raw = asBuffer(this.io.readFileSync(this.mainPath)); }
    catch (err) {
      if (err?.code === 'ENOENT') { this._setState('missing'); return { status: 'missing', quarantined: null }; }
      this._setState('io-error');
      return { status: 'io-error', quarantined: null, error: err?.code ?? String(err) };
    }
    let quarantined = null;
    try { quarantined = this._preserve(raw); }
    catch (err) { this._setState('quarantine-failed'); return { status: 'unreadable', quarantined: null, error: err?.message ?? String(err) }; }
    const backup = this._read(this.backupPath);
    if (backup.reason === 'read-error') { this._setState('quarantined'); return { status: 'io-error', quarantined, error: 'could not read the backup' }; }
    if (backup.ok) {
      try { this._atomic(this.mainPath, backup.raw); }
      catch (err) { this._setState('quarantined'); return { status: 'unreadable', quarantined, error: `could not restore the backup: ${err?.message ?? err}` }; }
      this._setHealthy();
      return { status: 'recovered-from-backup', data: backup.data, quarantined };
    }
    this._setState('quarantined');
    return { status: 'unreadable', quarantined };
  }

  /**
   * Keep a byte-verified copy of the save as it is on disk now, before a migration/repair rewrites it
   * (e.g. tag 'capacity-repair' → save.pre-capacity-repair-<time>.json). Never touches the primary or backup.
   * Returns { ok, name } or { ok:false, reason } ('missing' when there is no primary yet: nothing to protect).
   */
  snapshot(tag) {
    const safe = String(tag || 'migration').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'migration';
    let raw;
    try { raw = asBuffer(this.io.readFileSync(this.mainPath)); }
    catch (err) { return { ok: false, reason: err?.code === 'ENOENT' ? 'missing' : 'read-error' }; }
    const stamp = this.now();
    for (let n = 0; n < 1000; n++) {
      const name = n === 0 ? `save.pre-${safe}-${stamp}.json` : `save.pre-${safe}-${stamp}-${n}.json`;
      const target = path.join(this.dir, name);
      if (this.io.existsSync(target)) continue;
      try {
        this._atomic(target, raw);
        const check = asBuffer(this.io.readFileSync(target));
        if (!check.equals(raw)) { try { this.io.rmSync(target, { force: true }); } catch { /* ignore */ } return { ok: false, reason: 'verify-failed' }; }
      } catch (err) { return { ok: false, reason: err?.message ?? String(err) }; }
      return { ok: true, name, bytes: raw.length };
    }
    return { ok: false, reason: 'no-name' };
  }

  /**
   * Persist the live save. A healthy previous primary becomes save.backup.json before replacement.
   * Any damaged or unexpected primary must have a verified quarantine copy before it can be replaced.
   * Read I/O errors abort the write without touching primary or backup. Throws on failure.
   */
  save(data) {
    if (!this.validate(data)) throw new Error('refusing to write an invalid save');
    if (this.state === 'quarantine-failed') throw new Error('refusing to overwrite a damaged save that has no verified quarantine copy');
    this.io.mkdirSync(this.dir, { recursive: true });
    const serialized = Buffer.from(JSON.stringify(data, null, 2), 'utf8');
    const current = this._read(this.mainPath);
    if (current.reason === 'read-error') {
      this._setState('io-error');
      const err = new Error(`could not read the current save before writing: ${current.code}`);
      err.code = current.code;
      throw err;
    }
    let rotated = false;
    // A healthy primary is the only file allowed to enter the backup slot.
    if (current.ok && (this.state === 'healthy' || this.state === 'io-error' || this.state === 'unknown')) {
      this._atomic(this.backupPath, current.raw);
      rotated = true;
    }
    if (current.exists && !current.ok) {
      try { this._preserve(current.raw); }
      catch (err) { this._setState('quarantine-failed'); throw new Error(`refusing to overwrite an unreadable save: ${err?.message ?? err}`); }
      this._setState('quarantined');
    } else if (current.ok && this.state !== 'healthy' && this.state !== 'io-error' && this.state !== 'unknown') {
      // Existing primary was not healthy in this session (missing/externally changed): preserve it before replacing.
      if (!(this.preservedRaw && this.preservedRaw.equals(current.raw))) {
        try { this._preserve(current.raw); }
        catch (err) { this._setState('quarantine-failed'); throw new Error(`refusing to overwrite an unverified primary: ${err?.message ?? err}`); }
      }
      this._setState('quarantined');
    }
    this._atomic(this.mainPath, serialized);
    this._setHealthy();
    return { bytes: serialized.length, rotated };
  }
}

module.exports = { SaveStore, isPlausibleSave, writeFileAtomic };
