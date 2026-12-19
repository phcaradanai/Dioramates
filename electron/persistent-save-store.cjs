/**
 * Dioramates production save repository (main process).
 *
 * Extends the proven SaveStore atomic-write/quarantine mechanics with the release persistence contract:
 *   - on-disk envelope v5 `{format:'dioramates.save', saveSchemaVersion, gameVersion, contentVersion, playerId,
 *     createdAt, updatedAt, revision, payload}` wrapping the existing PlayerSaveData v4;
 *   - sequential, validated migrations via save-migrations.cjs for legacy v1..v4 and older envelopes, with exact
 *     pre-migration backup and no write of the new primary until migration + validation succeed;
 *   - pre-update backup whenever a different application version opens a profile (or an update is about to install);
 *   - rotating last-known-good (save.backup.json, legacy-compatible), bounded automatic checkpoints, daily backups,
 *     pre-migration/pre-update/pre-import evidence (BackupVault), byte-verified quarantine of damaged primaries;
 *   - recovery from the newest valid compatible backup, informing the renderer via `recovery.status` and never
 *     silently resetting; newer-schema primaries are never overwritten or quarantined and surface as `newer-schema`;
 *   - explicit import that backs up the current primary first, preserves it on any failure, and continues imported
 *     identity/revision rather than resetting progression;
 *   - bounded metadata logs under `<profile>/metadata/` (install state, migrations, updates).
 *
 * This class keeps the legacy SaveStore untouched for old unit tests and tightly-scoped compatibility. Main uses this
 * class exclusively. No gameplay values, timers or rewards are computed here: migrations are structural only.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { SaveStore, isPlausibleSave, writeFileAtomic } = require('./save-store.cjs');
const { BackupVault } = require('./save-backup.cjs');
const {
  SAVE_SCHEMA_VERSION, SAVE_FORMAT, classifySave, validateEnvelope, buildEnvelope, envelopeMeta,
} = require('./save-schema.cjs');
const { migrateRawSave } = require('./save-migrations.cjs');

const MAX_LOG_ENTRIES = 40;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const sanitizeError = (err, max = 300) => String(err && err.message !== undefined ? err.message : err).replace(/[\r\n\t]+/g, ' ').slice(0, max);
const readJsonSafe = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

class PersistentSaveStore extends SaveStore {
  constructor(profileDir, opts = {}) {
    super(profileDir, opts);
    this.gameVersion = String(opts.gameVersion || opts.appVersion || '0.0.0');
    this.contentVersion = String(opts.contentVersion || 'sha256:unknown');
    this.legacy = opts.legacy && typeof opts.legacy === 'object' ? opts.legacy : {};
    this.nowIso = opts.nowIso || (() => new Date(this.now()).toISOString());
    this.randomBytes = opts.randomBytes;
    // Test seam: production uses the shipped sequential migration registry; tests may inject a failing wrapper to
    // prove interruption/failure safety without weakening the real migration code.
    this._migrateRaw = typeof opts.migrateRaw === 'function' ? opts.migrateRaw : migrateRawSave;
    this._migrationOptions = opts.migrationOptions;
    this.checkpointIntervalMs = Number.isFinite(opts.checkpointIntervalMs) ? Math.max(0, opts.checkpointIntervalMs) : 5 * 60 * 1000;
    this.checkpointEverySaves = Number.isFinite(opts.checkpointEverySaves) ? Math.max(0, Math.floor(opts.checkpointEverySaves)) : 30;
    this.metaDir = path.join(this.dir, 'metadata');
    this.installStatePath = path.join(this.metaDir, 'install-state.json');
    this.migrationsLogPath = path.join(this.metaDir, 'migrations.json');
    this.updatesLogPath = path.join(this.metaDir, 'updates.json');
    this.pendingUpdatePath = path.join(this.metaDir, 'pending-update.json');
    this.vault = new BackupVault(this.dir, {
      now: this.now,
      retention: opts.retention,
      fsync: this.fsync,
      writeFile: (file, data) => this._atomic(file, data),
    });
    /** unknown | healthy | missing | quarantined | io-error | quarantine-failed | newer-schema | migration-failed */
    this.state = 'unknown';
    this.primaryHealthy = false;
    this.warnings = [];
    this._meta = null;
    this._lastEnvelope = null;
    this._lastCheckpointAt = null;
    this._savesSinceCheckpoint = 0;
    this._rejectedHashes = new Set();
    this._preUpdateBackup = null;
    this._migrationBackup = null;
  }

  _warn(code, detail) {
    if (this.warnings.length >= 30) this.warnings.shift();
    this.warnings.push({ at: this.nowIso(), code, detail: sanitizeError(detail, 180) });
  }

  _readRaw(file) {
    let raw;
    try { raw = Buffer.isBuffer(file) ? file : fs.readFileSync(file); } catch (err) {
      if (err && err.code === 'ENOENT') return { ok: false, exists: false, reason: 'missing' };
      return { ok: false, exists: true, reason: 'read-error', raw: null, code: (err && err.code) || 'EIO', error: err && err.message ? err.message : String(err) };
    }
    let data;
    try { data = JSON.parse(raw.toString('utf8')); } catch { return { ok: false, exists: true, reason: 'invalid-json', raw }; }
    return { ok: true, exists: true, raw, data };
  }

  _migrationContext(previous = null) {
    return {
      gameVersion: this.gameVersion,
      contentVersion: this.contentVersion,
      nowIso: this.nowIso(),
      isPayloadValid: this.validate,
      legacy: this.legacy,
      ...(previous ? { previous } : {}),
      ...(this.randomBytes ? { randomBytes: this.randomBytes } : {}),
    };
  }

  _runMigrations(raw, previous = null) {
    return this._migrateRaw(raw, this._migrationContext(previous), this._migrationOptions);
  }

  _readInstallState() {
    const s = readJsonSafe(this.installStatePath);
    return s && typeof s === 'object' && !Array.isArray(s) ? s : null;
  }

  _writeJson(file, value) {
    this._atomic(file, JSON.stringify(value, null, 2));
  }

  _appendLog(file, entry) {
    let list = [];
    try { const cur = readJsonSafe(file); if (Array.isArray(cur)) list = cur.slice(-(MAX_LOG_ENTRIES - 1)); } catch { /* best effort */ }
    list.push(entry);
    try { this._writeJson(file, list); } catch (err) { this._warn('metadata-log-write', err); }
  }

  _recordMigration(entry) {
    this._appendLog(this.migrationsLogPath, { at: this.nowIso(), appVersion: this.gameVersion, contentVersion: this.contentVersion, ...entry });
  }
  _recordUpdate(entry) {
    this._appendLog(this.updatesLogPath, { at: this.nowIso(), appVersion: this.gameVersion, ...entry });
  }

  _writeInstallState(extra = {}) {
    try {
      this._writeJson(this.installStatePath, {
        lastRunAppVersion: this.gameVersion,
        lastRunAt: this.nowIso(),
        lastContentVersion: this.contentVersion,
        lastSaveSchemaVersion: SAVE_SCHEMA_VERSION,
        canonicalProfileDir: 'Dioramates',
        ...extra,
      });
    } catch (err) { this._warn('install-state-write', err); }
  }

  _completePendingUpdate() {
    const pending = readJsonSafe(this.pendingUpdatePath);
    if (!pending || typeof pending !== 'object' || Array.isArray(pending)) return null;
    const fromVersion = typeof pending.fromVersion === 'string' ? pending.fromVersion : 'unknown';
    const toVersion = typeof pending.targetVersion === 'string' ? pending.targetVersion : this.gameVersion;
    this._recordUpdate({ type: 'update-completed', fromVersion, toVersion: this.gameVersion, targetVersion: toVersion, backupFile: typeof pending.backupFile === 'string' ? pending.backupFile : null });
    try { fs.rmSync(this.pendingUpdatePath, { force: true }); } catch { /* best effort */ }
    return { fromVersion, toVersion: this.gameVersion, backupFile: pending.backupFile ?? null };
  }

  /**
   * A different application version opening this profile (including a legacy profile from an older release) keeps an
   * exact pre-update copy of the raw primary before anything is migrated or rewritten. Returns the backup record.
   */
  _maybePreUpdateBackup(raw, kind, install) {
    if (!raw || !raw.length) return null;
    const prior = install && typeof install.lastRunAppVersion === 'string' ? install.lastRunAppVersion : null;
    const changed = prior !== this.gameVersion || (prior === null && kind === 'legacy') || (prior === null && kind === 'envelope');
    if (!changed) return null;
    try {
      const b = this.vault.writePreUpdate(raw, { fromVersion: prior ?? (kind === 'legacy' ? 'legacy' : 'unknown'), toVersion: this.gameVersion, now: this.now() });
      this._preUpdateBackup = b;
      this._recordUpdate({ type: 'pre-update-backup', fromVersion: prior ?? (kind === 'legacy' ? 'legacy' : 'unknown'), toVersion: this.gameVersion, backupFile: b.relativePath, bytes: b.bytes, sha256: b.sha256 });
      return b;
    } catch (err) { this._warn('pre-update-backup', err); return null; }
  }

  _backupCandidatesExist() {
    try { return this.vault.recoveryCandidates().length > 0; } catch { return false; }
  }

  /** Scan backup candidates in preference order; restore+migrate the first fully valid compatible one. */
  _recoverFromCandidates(quarantined) {
    let candidates = [];
    try { candidates = this.vault.recoveryCandidates(); } catch (err) { this._warn('candidate-list', err); }
    for (const c of candidates) {
      let rawBuf;
      try { rawBuf = fs.readFileSync(c.file); } catch { continue; }
      if (!rawBuf.length) continue;
      if (this._rejectedHashes.has(sha256(rawBuf))) continue;
      let data;
      try { data = JSON.parse(rawBuf.toString('utf8')); } catch { continue; }
      let mig;
      try { mig = this._runMigrations(data, this._meta); } catch (err) { mig = { ok: false, error: err }; }
      if (!mig || !mig.ok || !mig.envelope) continue;
      // For a current envelope restored bit-for-bit keep the raw bytes; for a legacy/older backup write the migrated envelope.
      const writeBuf = mig.migrated ? Buffer.from(JSON.stringify(mig.envelope, null, 2), 'utf8') : rawBuf;
      try { this._atomic(this.mainPath, writeBuf); } catch (err) {
        this._setState('quarantined');
        return { data: null, recovery: { status: 'unreadable', quarantined: quarantined ?? null, backupStatus: 'ok', backupFile: c.relativePath, backupCategory: c.category, error: 'could not restore the backup' } };
      }
      this._meta = envelopeMeta(mig.envelope);
      this._lastEnvelope = mig.envelope;
      if (mig.migrated) {
        this._recordMigration({ ok: true, fromVersion: mig.fromVersion ?? mig.originalVersion, toVersion: mig.toVersion ?? SAVE_SCHEMA_VERSION, originalVersion: mig.originalVersion, steps: Array.isArray(mig.steps) ? mig.steps.map((s) => s.name) : [], backupFile: c.relativePath, recoveredFromBackup: true });
      }
      this._setHealthy();
      this._writeInstallState();
      this._completePendingUpdate();
      return {
        data: mig.payload,
        recovery: {
          status: 'recovered-from-backup', quarantined: quarantined ?? null, backupStatus: 'ok',
          backupFile: c.relativePath, backupCategory: c.category,
          ...(mig.migrated ? { migrated: { fromVersion: mig.fromVersion ?? mig.originalVersion, toVersion: mig.toVersion ?? SAVE_SCHEMA_VERSION, steps: Array.isArray(mig.steps) ? mig.steps.map((s) => s.name) : [], backupFile: c.relativePath } } : {}),
        },
      };
    }
    return null;
  }

  /** Preserve the damaged primary's exact bytes, then recover the newest valid compatible backup (or report unreadable). */
  _handleCorruptPrimary(main) {
    let quarantined = null;
    if (main.exists && main.raw !== null) {
      try { quarantined = this._preserve(main.raw); }
      catch (err) {
        this._setState('quarantine-failed'); this.preservedRaw = null; this.preservedName = null;
        return { data: null, recovery: { status: 'unreadable', quarantined: null, error: `could not keep a safe copy: ${sanitizeError(err)}` } };
      }
      this._rejectedHashes.add(sha256(main.raw));
    }
    const recovered = this._recoverFromCandidates(quarantined);
    if (recovered) return recovered;
    if (!main.exists) {
      this._setState('missing');
      this._writeInstallState();
      return { data: null, recovery: { status: 'missing', backupStatus: this._backupCandidatesExist() ? 'invalid' : 'missing' } };
    }
    this._setState('quarantined');
    return { data: null, recovery: { status: 'unreadable', quarantined, backupStatus: this._backupCandidatesExist() ? 'invalid' : 'missing' } };
  }

  /** Read primary, validate/migrate, recover from the newest valid backup after verified quarantine. Never resets silently. */
  load() {
    this.io.mkdirSync(this.dir, { recursive: true });
    this._preUpdateBackup = null;
    this._migrationBackup = null;
    const main = this._readRaw(this.mainPath);
    if (main.reason === 'read-error') {
      this._setState('io-error'); this.preservedRaw = null; this.preservedName = null; this._meta = null; this._lastEnvelope = null;
      return { data: null, recovery: { status: 'io-error', error: main.code } };
    }
    const install = this._readInstallState();
    if (main.ok) {
      let info;
      try { info = classifySave(main.data); } catch { info = { kind: 'invalid' }; }
      if (info.kind === 'future-envelope') {
        // Newer save from a future release: do not quarantine, migrate, back up, overwrite or reset. Report only.
        this._setState('newer-schema'); this.preservedRaw = null; this.preservedName = null; this._meta = null; this._lastEnvelope = null;
        return { data: null, recovery: { status: 'newer-schema', foundVersion: info.version, supportedVersion: SAVE_SCHEMA_VERSION, error: info.error || `save schema v${info.version} is newer than supported v${SAVE_SCHEMA_VERSION}` } };
      }
      if (info.kind === 'envelope') {
        const checked = validateEnvelope(main.data, { isPayloadValid: this.validate, supportedVersion: SAVE_SCHEMA_VERSION });
        if (checked.ok) {
          this._maybePreUpdateBackup(main.raw, 'envelope', install);
          this._meta = envelopeMeta(checked.envelope);
          this._lastEnvelope = checked.envelope;
          this._setHealthy();
          this._writeInstallState({ lastLoadedRevision: checked.envelope.revision });
          this._completePendingUpdate();
          return { data: checked.payload, recovery: { status: 'ok', backupStatus: 'ok', ...(this._preUpdateBackup ? { preUpdateBackup: this._preUpdateBackup.relativePath } : {}) } };
        }
        // Semantic payload failure: quarantine verified bytes, then try backups.
      }
      if (info.kind === 'legacy') {
        // Legacy raw must migrate only after an exact pre-migration backup. A malformed current envelope falls through
        // to byte-verified quarantine + backup recovery instead of being labelled a migration failure.
        let preMigration;
        try { preMigration = this.vault.writePreMigration(main.raw, { fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, now: this.now() }); }
        catch (err) {
          this._setState('migration-failed'); this.preservedRaw = main.raw; this.preservedName = null;
          this._recordMigration({ ok: false, fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, originalVersion: info.version, error: `pre-migration backup failed: ${sanitizeError(err)}` });
          return { data: null, recovery: { status: 'migration-failed', foundVersion: info.version, supportedVersion: SAVE_SCHEMA_VERSION, error: 'pre-migration backup failed', backupFile: null } };
        }
        this._migrationBackup = preMigration;
        this._maybePreUpdateBackup(main.raw, info.kind, install);
        let mig;
        try { mig = this._runMigrations(main.data, null); } catch (err) { mig = { ok: false, reason: 'migration-failed', error: sanitizeError(err) }; }
        if (!mig || !mig.ok || !mig.envelope) {
          const reason = mig && mig.reason === 'newer-schema' ? 'newer-schema' : 'migration-failed';
          if (reason === 'newer-schema') {
            this._setState('newer-schema');
            return { data: null, recovery: { status: 'newer-schema', foundVersion: mig.foundVersion ?? info.version, supportedVersion: mig.supportedVersion ?? SAVE_SCHEMA_VERSION, error: sanitizeError(mig.error || 'newer save schema') } };
          }
          // A legacy raw save that fails structural validation is damaged data, not a migration bug: preserve its exact
          // bytes and recover the newest valid backup (never report a migration gate that would hide a recoverable save).
          if (mig && mig.reason === 'invalid') return this._handleCorruptPrimary(main);
          this._setState('migration-failed');
          this._recordMigration({ ok: false, fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, originalVersion: info.version, error: sanitizeError(mig && mig.error ? mig.error : 'migration failed'), backupFile: preMigration.relativePath });
          return { data: null, recovery: { status: 'migration-failed', foundVersion: info.version, supportedVersion: SAVE_SCHEMA_VERSION, error: sanitizeError(mig && mig.error ? mig.error : 'migration failed'), backupFile: preMigration.relativePath, preUpdateBackup: this._preUpdateBackup ? this._preUpdateBackup.relativePath : null } };
        }
        const serialized = Buffer.from(JSON.stringify(mig.envelope, null, 2), 'utf8');
        try { this._atomic(this.mainPath, serialized); } catch (err) {
          this._setState('migration-failed');
          this._recordMigration({ ok: false, fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, originalVersion: info.version, error: `migrated save could not be written: ${sanitizeError(err)}`, backupFile: preMigration.relativePath });
          return { data: null, recovery: { status: 'migration-failed', foundVersion: info.version, supportedVersion: SAVE_SCHEMA_VERSION, error: 'migrated save could not be written', backupFile: preMigration.relativePath } };
        }
        this._meta = envelopeMeta(mig.envelope);
        this._lastEnvelope = mig.envelope;
        this._setHealthy();
        this._recordMigration({ ok: true, fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, originalVersion: info.version, steps: Array.isArray(mig.steps) ? mig.steps.map((s) => s.name) : [], backupFile: preMigration.relativePath });
        this._writeInstallState({ lastLoadedRevision: mig.envelope.revision });
        this._completePendingUpdate();
        return {
          data: mig.payload,
          recovery: {
            status: 'ok', backupStatus: 'ok', backupFile: preMigration.relativePath,
            migrated: { fromVersion: info.version, toVersion: SAVE_SCHEMA_VERSION, originalVersion: mig.originalVersion ?? info.version, steps: Array.isArray(mig.steps) ? mig.steps.map((s) => s.name) : [], backupFile: preMigration.relativePath },
            preUpdateBackup: this._preUpdateBackup ? this._preUpdateBackup.relativePath : null,
          },
        };
      }
      // Invalid envelope/legacy shape falls through to verified quarantine + backup recovery below.
    }

    // Primary exists but is malformed / unreadable JSON / semantically invalid: preserve exact bytes first.
    return this._handleCorruptPrimary(main);
  }

  /**
   * Renderer's schema validator rejected a primary the lightweight shell guard accepted. Quarantine + verify, skip the
   * rejected candidate, and restore older compatible backups in order until one validates (or report unreadable).
   */
  rejectPrimary() {
    if (this.state === 'newer-schema' || this.state === 'migration-failed') {
      return { status: this.state, quarantined: null, error: 'primary is protected and was not modified' };
    }
    let raw;
    try { raw = fs.readFileSync(this.mainPath); }
    catch (err) {
      if (err && err.code === 'ENOENT') { this._setState('missing'); return { status: 'missing', quarantined: null }; }
      this._setState('io-error');
      return { status: 'io-error', quarantined: null, error: (err && err.code) || String(err) };
    }
    let quarantined = null;
    try { quarantined = this._preserve(raw); }
    catch (err) { this._setState('quarantine-failed'); return { status: 'unreadable', quarantined: null, error: sanitizeError(err) }; }
    this._rejectedHashes.add(sha256(raw));
    const recovered = this._recoverFromCandidates(quarantined);
    if (recovered && recovered.data !== null && recovered.recovery.status === 'recovered-from-backup') return { ...recovered.recovery, data: recovered.data };
    this._setState('quarantined');
    return { status: 'unreadable', quarantined, backupStatus: this._backupCandidatesExist() ? 'invalid' : 'missing' };
  }

  /** Best-effort backup copies after a successful primary write. Backups never turn a committed save into a failure. */
  _afterPrimaryWrite(raw, envelope) {
    const now = this.now();
    const result = { rotated: false, checkpoint: null, daily: null, warnings: [] };
    try { const d = this.vault.writeDaily(raw, { now }); result.daily = d.relativePath; if (!d.created) result.daily = null; } catch (err) { this._warn('daily-backup', err); result.warnings.push('daily'); }
    this._savesSinceCheckpoint += 1;
    const noCheckpoints = this._lastCheckpointAt === null;
    const due = noCheckpoints || (this.checkpointIntervalMs > 0 && now - this._lastCheckpointAt >= this.checkpointIntervalMs) || (this.checkpointEverySaves > 0 && this._savesSinceCheckpoint >= this.checkpointEverySaves);
    if (due) {
      try {
        const c = this.vault.writeCheckpoint(raw, { revision: envelope.revision, now });
        result.checkpoint = c.relativePath;
        this._lastCheckpointAt = now;
        this._savesSinceCheckpoint = 0;
      } catch (err) { this._warn('checkpoint-backup', err); result.warnings.push('checkpoint'); }
    }
    return result;
  }

  /**
   * Persist PlayerSaveData v4 as the next envelope. Previous healthy primary rotates into save.backup.json before
   * replacement. A damaged/unexpected primary must have a byte-verified quarantine copy before it can be replaced.
   * Newer-schema and failed-migration primaries are never overwritten here. Throws on failure; primary is unchanged.
   */
  save(data, opts = {}) {
    if (!this.validate(data) || data.version !== 4) throw new Error('refusing to write an invalid save payload');
    if (this.state === 'quarantine-failed') throw new Error('refusing to overwrite a damaged save that has no verified quarantine copy');
    if (this.state === 'newer-schema') { const e = new Error('refusing to overwrite a save from a newer version'); e.code = 'newer-schema'; throw e; }
    if (this.state === 'migration-failed') throw new Error('refusing to overwrite a save whose migration did not complete');
    this.io.mkdirSync(this.dir, { recursive: true });
    const current = this._readRaw(this.mainPath);
    if (current.reason === 'read-error') {
      this._setState('io-error');
      const err = new Error(`could not read the current save before writing: ${current.code}`);
      err.code = current.code;
      throw err;
    }
    let currentEnvelope = null;
    let currentOk = false;
    let currentFuture = null;
    if (current.ok) {
      let info;
      try { info = classifySave(current.data); } catch { info = { kind: 'invalid' }; }
      if (info.kind === 'future-envelope') currentFuture = info.version;
      else if (info.kind === 'envelope') {
        const c = validateEnvelope(current.data, { isPayloadValid: this.validate, supportedVersion: SAVE_SCHEMA_VERSION });
        if (c.ok) { currentOk = true; currentEnvelope = c.envelope; }
      } else if (info.kind === 'legacy') {
        // A raw legacy primary may be rotated only if structurally plausible; our normal load already migrated it.
        currentOk = this.validate(current.data);
      }
    }
    if (currentFuture !== null) {
      this._setState('newer-schema');
      const err = new Error(`refusing to overwrite save schema v${currentFuture} from a newer version`); err.code = 'newer-schema'; throw err;
    }
    let rotated = false;
    if (current.ok && currentOk && ['healthy', 'io-error', 'unknown'].includes(this.state)) {
      this._atomic(this.backupPath, current.raw);
      rotated = true;
    }
    if (current.exists && current.ok && !currentOk) {
      try { this._preserve(current.raw); } catch (err) { this._setState('quarantine-failed'); throw new Error(`refusing to overwrite an unreadable save: ${sanitizeError(err)}`); }
      this._setState('quarantined');
    } else if (current.ok && currentOk && !['healthy', 'io-error', 'unknown'].includes(this.state)) {
      if (!(this.preservedRaw && this.preservedRaw.equals(current.raw))) {
        try { this._preserve(current.raw); } catch (err) { this._setState('quarantine-failed'); throw new Error(`refusing to overwrite an unverified primary: ${sanitizeError(err)}`); }
      }
      this._setState('quarantined');
    } else if (current.exists && !current.ok) {
      // Corrupt primary that wasn't read as valid JSON: must already have a verified quarantine copy.
      if (!(this.preservedRaw && this.preservedRaw.equals(current.raw))) {
        try { this._preserve(current.raw); } catch (err) { this._setState('quarantine-failed'); throw new Error(`refusing to overwrite an unreadable save: ${sanitizeError(err)}`); }
      }
      this._setState('quarantined');
    }
    const previous = currentEnvelope ? envelopeMeta(currentEnvelope) : this._meta;
    // Defensive: never continue a newer metadata revision than this version understands.
    if (previous && Number.isSafeInteger(previous.saveSchemaVersion) && previous.saveSchemaVersion > SAVE_SCHEMA_VERSION) {
      const err = new Error(`refusing to continue newer save schema v${previous.saveSchemaVersion}`); err.code = 'newer-schema'; throw err;
    }
    let envelope;
    try {
      envelope = buildEnvelope({
        payload: data,
        meta: { gameVersion: this.gameVersion, contentVersion: this.contentVersion },
        previous: previous || null,
        nowIso: this.nowIso(),
        ...(this.randomBytes ? { randomBytes: this.randomBytes } : {}),
        isPayloadValid: this.validate,
      });
    } catch (err) {
      const wrapped = new Error(`refusing to write an invalid save: ${sanitizeError(err)}`);
      wrapped.cause = err;
      throw wrapped;
    }
    const serialized = Buffer.from(JSON.stringify(envelope, null, 2), 'utf8');
    this._atomic(this.mainPath, serialized);
    this._meta = envelopeMeta(envelope);
    this._lastEnvelope = envelope;
    this._setHealthy();
    const backups = this._afterPrimaryWrite(serialized, envelope);
    return { bytes: serialized.length, rotated, revision: envelope.revision, playerId: envelope.playerId, schemaVersion: SAVE_SCHEMA_VERSION, backup: backups };
  }

  /**
   * Validate the current primary and create an exact pre-update copy plus a pending-update marker before an online
   * update installs. Returns {ok, backupFile?, reason?}. The caller must have flushed renderer state and then quit.
   */
  prepareForUpdate(targetVersion) {
    let raw;
    try { raw = fs.readFileSync(this.mainPath); }
    catch (err) {
      if (err && err.code === 'ENOENT') return { ok: true, created: false, reason: 'missing', targetVersion: String(targetVersion || 'next') };
      return { ok: false, reason: 'read-error', error: (err && err.code) || String(err) };
    }
    let data;
    try { data = JSON.parse(raw.toString('utf8')); } catch { return { ok: false, reason: 'save-not-valid', error: 'primary save is not valid JSON' }; }
    let info;
    try { info = classifySave(data); } catch { return { ok: false, reason: 'save-not-valid', error: 'primary save is not recognized' }; }
    if (info.kind === 'future-envelope') return { ok: false, reason: 'newer-schema', foundVersion: info.version, supportedVersion: SAVE_SCHEMA_VERSION };
    if (info.kind === 'envelope') {
      const c = validateEnvelope(data, { isPayloadValid: this.validate, supportedVersion: SAVE_SCHEMA_VERSION });
      if (!c.ok) return { ok: false, reason: 'save-not-valid', error: c.error };
    } else if (info.kind === 'legacy') {
      const mig = this._runMigrations(data, null);
      if (!mig || !mig.ok) return { ok: false, reason: 'save-not-valid', error: sanitizeError(mig && mig.error ? mig.error : 'legacy migration validation failed') };
    } else return { ok: false, reason: 'save-not-valid', error: info.error || 'primary save is not recognized' };
    let backup;
    try { backup = this.vault.writePreUpdate(raw, { fromVersion: this.gameVersion, toVersion: String(targetVersion || 'next'), now: this.now() }); }
    catch (err) { return { ok: false, reason: 'backup-failed', error: sanitizeError(err) }; }
    const pending = { fromVersion: this.gameVersion, targetVersion: String(targetVersion || 'next'), backupFile: backup.relativePath, at: this.nowIso() };
    try { this._writeJson(this.pendingUpdatePath, pending); } catch (err) { this._warn('pending-update-write', err); }
    this._recordUpdate({ type: 'pre-update-backup', fromVersion: this.gameVersion, toVersion: String(targetVersion || 'next'), backupFile: backup.relativePath, bytes: backup.bytes, sha256: backup.sha256, reason: 'update-install' });
    return { ok: true, created: true, backupFile: backup.relativePath, bytes: backup.bytes, sha256: backup.sha256, targetVersion: String(targetVersion || 'next') };
  }

  /** Validated current envelope for portable export (after the caller flushed renderer state). */
  currentForExport() {
    const raw = this._readRaw(this.mainPath);
    if (!raw.ok) return { ok: false, reason: raw.reason || 'unreadable', error: raw.error || raw.code || 'primary save is not available' };
    let info;
    try { info = classifySave(raw.data); } catch { info = { kind: 'invalid' }; }
    if (info.kind === 'future-envelope') return { ok: false, reason: 'newer-schema', foundVersion: info.version };
    let mig;
    try { mig = this._runMigrations(raw.data, null); } catch (err) { mig = { ok: false, error: err }; }
    if (!mig || !mig.ok || !mig.envelope) return { ok: false, reason: mig && mig.reason ? mig.reason : 'save-not-valid', error: sanitizeError(mig && mig.error ? mig.error : 'primary save is not valid') };
    // For legacy primaries `mig.envelope` is already the first target envelope built from the same migration context,
    // so exporting reuses its identity/revision (no second fresh envelope generation per call).
    const envelope = mig.envelope;
    return { ok: true, envelope, payload: envelope.payload, meta: envelopeMeta(envelope), migrated: envelope !== mig.envelope };
  }

  /**
   * Replace the profile save with a player-confirmed imported payload. The current primary is backed up first (or
   * byte-verified quarantine evidence is kept if it is corrupt); any failure leaves the existing primary untouched.
   * Imported playerId/createdAt/revision continue under a new revision for this write; game/content versions reflect
   * the running app and the payload is validated before any file is touched.
   */
  importPayload(payload, importedMeta) {
    if (!this.validate(payload) || payload.version !== 4) throw new Error('refusing to import an invalid save payload');
    if (!importedMeta || typeof importedMeta !== 'object') throw new Error('refusing to import without verified save metadata');
    this.io.mkdirSync(this.dir, { recursive: true });
    // Validate the imported identity before touching the current save.
    let planned;
    try {
      planned = buildEnvelope({
        payload,
        meta: { gameVersion: this.gameVersion, contentVersion: this.contentVersion },
        previous: { ...(importedMeta.format ? { format: importedMeta.format } : {}), ...(Number.isSafeInteger(importedMeta.saveSchemaVersion) ? { saveSchemaVersion: importedMeta.saveSchemaVersion } : {}), playerId: importedMeta.playerId, createdAt: importedMeta.createdAt, revision: importedMeta.revision },
        nowIso: this.nowIso(),
        ...(this.randomBytes ? { randomBytes: this.randomBytes } : {}),
        isPayloadValid: this.validate,
      });
    } catch (err) { throw new Error(`refusing to import an invalid backup envelope: ${sanitizeError(err)}`); }
    const current = this._readRaw(this.mainPath);
    if (current.reason === 'read-error') throw new Error(`could not read the current save before import: ${current.code}`);
    let currentInfo = { kind: 'missing' };
    if (current.ok) { try { currentInfo = classifySave(current.data); } catch { currentInfo = { kind: 'invalid' }; } }
    if (current.ok && currentInfo.kind === 'future-envelope') { const e = new Error('refusing to overwrite a save from a newer version during import'); e.code = 'newer-schema'; throw e; }
    let preImport = null;
    let quarantine = null;
    if (current.exists) {
      let currentLegal = false;
      if (current.ok && currentInfo.kind === 'envelope') currentLegal = validateEnvelope(current.data, { isPayloadValid: this.validate, supportedVersion: SAVE_SCHEMA_VERSION }).ok;
      else if (current.ok && currentInfo.kind === 'legacy') currentLegal = this.validate(current.data);
      if (currentLegal) {
        try { preImport = this.vault.writePreImport(current.raw, { now: this.now() }); }
        catch (err) { throw new Error(`could not back up the current save before import; nothing was replaced: ${sanitizeError(err)}`); }
      } else {
        try { quarantine = this._preserve(current.raw); }
        catch (err) { throw new Error(`could not keep a verified copy of the current save before import; nothing was replaced: ${sanitizeError(err)}`); }
      }
    }
    const serialized = Buffer.from(JSON.stringify(planned, null, 2), 'utf8');
    try { this._atomic(this.mainPath, serialized); }
    catch (err) {
      // Primary was not replaced (atomic rename failed); keep previous state healthy if it was.
      if (this.state === 'healthy') this.primaryHealthy = true;
      const wrapped = new Error(`could not write the imported save; the current save is unchanged: ${sanitizeError(err)}`);
      wrapped.cause = err;
      throw wrapped;
    }
    this._meta = envelopeMeta(planned);
    this._lastEnvelope = planned;
    this._setHealthy();
    this._writeInstallState({ lastLoadedRevision: planned.revision });
    this._recordUpdate({ type: 'backup-imported', fromAppVersion: importedMeta.appVersion ?? null, importedRevision: importedMeta.revision, revision: planned.revision, backupFile: preImport ? preImport.relativePath : null, quarantined: quarantine });
    return { ok: true, revision: planned.revision, playerId: planned.playerId, bytes: serialized.length, backupFile: preImport ? preImport.relativePath : null, quarantined: quarantine };
  }

  /** Bounded metadata/backups summary for diagnostics/About without exposing file paths of other users. */
  diagnostics() {
    return {
      state: this.state,
      schemaVersion: SAVE_SCHEMA_VERSION,
      revision: this._meta ? this._meta.revision : null,
      playerId: this._meta ? this._meta.playerId : null,
      createdAt: this._meta ? this._meta.createdAt : null,
      updatedAt: this._meta ? this._meta.updatedAt : null,
      backups: {
        lastGood: fs.existsSync(this.backupPath),
        checkpoints: this.vault.list('checkpoints').length,
        daily: this.vault.list('daily').length,
        preMigration: this.vault.list('preMigration').length,
        preUpdate: this.vault.list('preUpdate').length,
        preImport: this.vault.list('preImport').length,
      },
      warnings: this.warnings.slice(-10),
    };
  }
}

module.exports = { PersistentSaveStore, SAVE_SCHEMA_VERSION, SAVE_FORMAT };
