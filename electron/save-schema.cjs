/**
 * Dioramates save schema — envelope v5 + portable backup container (Electron shell, pure CommonJS).
 *
 * Why this file exists
 * --------------------
 * The player save used to be a bare `PlayerSaveData` v4 object (`version: 4`) written straight to
 * `save.json`. Persistence release wraps that payload in a self-describing envelope so the shell can tell a
 * save apart from a foreign/backup file, keep stable player identity and monotonic revision metadata, and
 * reject files written by a newer app without quarantining or overwriting them. Legacy v1..v4 payloads stay
 * readable and are upgraded by `electron/save-migrations.cjs`.
 *
 * Envelope v5 (`SaveEnvelope`, exact keys, no others):
 *   {
 *     format: 'dioramates.save',
 *     saveSchemaVersion: 5,
 *     gameVersion: string,        // app version at the last write, 1..64 chars, non-blank, no control chars
 *     contentVersion: string,     // content revision at the last write, 1..96 chars, non-blank, no control chars
 *     playerId: 'pl_<24 lowercase hex>',  // stable for the life of the save; generated once (crypto.randomBytes)
 *     createdAt: ISO-8601 timestamp,      // when the envelope identity was first created; never rewritten
 *     updatedAt: ISO-8601 timestamp,      // last actual save write; never rewritten by a migration
 *     revision: non-negative safe integer,// first write = 1; each buildEnvelope(previous) increments by one
 *     payload: PlayerSaveData v4,         // the game's bare v4 save (the renderer's `parseSave` still owns it)
 *   }
 *
 * Portable backup v1 (`PortableBackup`, exact keys, no others):
 *   { format: 'dioramates-backup', backupVersion: 1, exportedAt: ISO-8601, appVersion: string, envelope: SaveEnvelope }
 *   Backups carry ONLY the save envelope — never file paths, logs, shell settings or profile data.
 *
 * Purity: this module performs no filesystem I/O, no logging, and never reads the clock (`Date.now`/`new Date()`)
 * or randomness (`crypto.randomBytes`) unless the caller leaves `nowIso`/`randomBytes`/`playerId` unspecified.
 * Time and entropy are injected so builds, migrations and tests are deterministic. Inputs are never mutated;
 * every returned envelope/backup is a defensive JSON clone (plain objects/arrays/primitives only).
 *
 * Layering: this file must NOT require `save-store.cjs` (which may evolve independently); payload validity is
 * always injected as `isPayloadValid(payload) -> boolean`, e.g. `isPlausibleSave` from `save-store.cjs`.
 *
 * Exports
 * -------
 * Constants: SAVE_SCHEMA_VERSION, SAVE_FORMAT, FIRST_ENVELOPE_SCHEMA_VERSION, LEGACY_MAX_VERSION,
 *            PORTABLE_BACKUP_FORMAT, PORTABLE_BACKUP_VERSION, METADATA_LIMITS, PLAYER_ID_PATTERN,
 *            ENVELOPE_KEYS, PORTABLE_BACKUP_KEYS
 * Detection: detectSaveKind(raw, opts?), classifySave(raw, opts?)
 * Envelope:  buildEnvelope({payload, meta, previous, nowIso, playerId?, randomBytes?, isPayloadValid?})
 *            validateEnvelope(raw, {isPayloadValid, supportedVersion?})
 *            envelopeMeta(envelope), nextRevision(previous), isLoadableSave(raw, {isPayloadValid, supportedVersion?})
 * Backup:    buildPortableBackup({envelope, exportedAt, appVersion, isPayloadValid, supportedVersion?})
 *            parsePortableBackup(raw, {isPayloadValid, supportedVersion?})
 * Display:   summarizePayload(payload), sanitizeMeta(raw)
 *
 * Version policy
 * --------------
 *   - legacy  = bare object with integer `version` 1..4 and no envelope marker. A bare `version: 99` is INVALID,
 *               never "future": only the envelope's `saveSchemaVersion` marker can announce a newer schema.
 *   - envelope = `format: 'dioramates.save'` and/or `saveSchemaVersion` marker, schema in [5, currentVersion].
 *   - future-envelope = a safe-integer `saveSchemaVersion` greater than the reference version (default 5). The
 *               marker alone is enough, because a future release may rename `format`; callers must refuse to
 *               overwrite it (never quarantine it as corrupt).
 *   - anything else = invalid (including unknown `format`, envelope schema < 5, missing schema marker alongside
 *               `format`, non-integer/unsafe versions and bare legacy versions outside 1..4).
 *
 * `supportedVersion`/`currentVersion` exists so the migration runner can target a parameterized version in tests
 * (e.g. a v5→v6→v7 registry). Production always uses SAVE_SCHEMA_VERSION = 5.
 */
'use strict';

const crypto = require('node:crypto');

const SAVE_SCHEMA_VERSION = 5;
const SAVE_FORMAT = 'dioramates.save';
/** First envelope schema version. v1..v4 are bare legacy payloads with no envelope. */
const FIRST_ENVELOPE_SCHEMA_VERSION = 5;
const LEGACY_MAX_VERSION = 4;

const PORTABLE_BACKUP_FORMAT = 'dioramates-backup';
const PORTABLE_BACKUP_VERSION = 1;

/** Bounds for envelope metadata. Player ids are fixed 27-char `pl_<24 hex>`; the limit is a defensive ceiling. */
const METADATA_LIMITS = Object.freeze({
  gameVersion: 64,
  contentVersion: 96,
  playerId: 64,
  isoTimestamp: 40,
  backupAppVersion: 64,
});

const PLAYER_ID_PATTERN = /^pl_[0-9a-f]{24}$/;
const PLAYER_ID_BYTES = 12;

const ENVELOPE_KEYS = Object.freeze([
  'format',
  'saveSchemaVersion',
  'gameVersion',
  'contentVersion',
  'playerId',
  'createdAt',
  'updatedAt',
  'revision',
  'payload',
]);
const ENVELOPE_KEY_SET = new Set(ENVELOPE_KEYS);

const PORTABLE_BACKUP_KEYS = Object.freeze(['format', 'backupVersion', 'exportedAt', 'appVersion', 'envelope']);
const PORTABLE_BACKUP_KEY_SET = new Set(PORTABLE_BACKUP_KEYS);

// ───────────────────────────────────────────── small pure predicates

/** True for JSON-style records: non-null, non-array, prototype Object.prototype or null. */
function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isString = (value) => typeof value === 'string';
const isBoolean = (value) => typeof value === 'boolean';
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isSafeInteger = (value) => typeof value === 'number' && Number.isSafeInteger(value);
const isNonNegativeSafeInteger = (value) => isSafeInteger(value) && value >= 0;

/** Define an own data property safely (never triggers `__proto__` setters on a fresh object). */
function defineData(target, key, value) {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

function errorMessage(err) {
  if (err instanceof Error && typeof err.message === 'string') return err.message;
  try {
    return String(err);
  } catch {
    return 'unknown error';
  }
}

const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/;
const CONTROL_CHARS_GLOBAL = /[\u0000-\u001f\u007f-\u009f]/g;

/**
 * Bounded free-text metadata: non-empty after trimming, at most `max` UTF-16 code units, no control characters.
 * The original string is preserved (not trimmed) — only validated. Used for gameVersion/contentVersion/appVersion.
 */
function isBoundedText(value, max) {
  return isString(value) && value.length >= 1 && value.length <= max && value.trim().length > 0 && !CONTROL_CHARS.test(value);
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * Strict ISO-8601 instant: `YYYY-MM-DDTHH:mm:ss[.fraction](Z|±HH:mm)`, real calendar date, 00-23h, 00-59m/s.
 * V8's `Date.parse` silently rolls 2026-02-31 over into March, so the calendar fields are checked here first.
 */
function isIsoTimestamp(value) {
  if (!isString(value) || value.length > METADATA_LIMITS.isoTimestamp) return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = Number(m[6]);
  const zone = m[8];
  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = month === 2 && leap ? 29 : DAYS_IN_MONTH[month - 1];
  if (day < 1 || day > maxDay) return false;
  if (zone !== 'Z') {
    const oh = Number(zone.slice(1, 3));
    const om = Number(zone.slice(4, 6));
    if (oh > 23 || om > 59) return false;
  }
  return Number.isFinite(Date.parse(value));
}

const isPlayerId = (value) => isString(value) && value.length <= METADATA_LIMITS.playerId && PLAYER_ID_PATTERN.test(value);
const isRevision = (value) => isNonNegativeSafeInteger(value);

// ───────────────────────────────────────────── JSON-safe cloning

/**
 * Deep-clone JSON-style data the way JSON serialization would: object properties whose value is `undefined`,
 * a function or a symbol are dropped; holes/undefined/function/symbol array items become `null`; every other
 * value is copied recursively. Unlike JSON.stringify, non-finite numbers, bigints, non-plain objects (Date,
 * Buffer, Map, class instances) and cycles are rejected instead of being silently coerced or mangled — a save
 * envelope must be exactly representable on disk. `__proto__` is kept as an own data property, never applied.
 */
function cloneJson(value, seen) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('non-finite number is not JSON-safe');
    return value;
  }
  if (typeof value !== 'object') throw new TypeError(`${typeof value} is not JSON-safe`);
  if (seen.has(value)) throw new TypeError('cyclic value is not JSON-safe');
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        out[i] = item === undefined || typeof item === 'function' || typeof item === 'symbol' ? null : cloneJson(item, seen);
      }
      return out;
    }
    if (!isPlainObject(value)) throw new TypeError('non-plain object is not JSON-safe');
    const out = {};
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue;
      defineData(out, key, cloneJson(item, seen));
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/** Clone a value that is known to be JSON-style data; throws TypeError on anything JSON cannot round-trip. */
function cloneJsonValue(value) {
  return cloneJson(value, new Set());
}

// ───────────────────────────────────────────── player identity

/**
 * Turn injected entropy into a stable player id. `randomBytes` (default `crypto.randomBytes`) is called with 12
 * and may return a Buffer/Uint8Array/byte array of at least 12 bytes or a hex string of at least 24 chars.
 * The first 12 bytes become `pl_<24 lowercase hex>`.
 */
function generatePlayerId(randomBytes) {
  let bytes;
  if (randomBytes === undefined || randomBytes === null) {
    bytes = crypto.randomBytes(PLAYER_ID_BYTES);
  } else if (typeof randomBytes === 'function') {
    bytes = randomBytes(PLAYER_ID_BYTES);
  } else {
    throw new TypeError('randomBytes must be a function returning at least 12 bytes');
  }
  let hex;
  if (typeof bytes === 'string') {
    if (!/^[0-9a-fA-F]{24,}$/.test(bytes)) throw new TypeError('randomBytes() string must be at least 24 hex characters');
    hex = bytes.slice(0, 24).toLowerCase();
  } else if (bytes instanceof Uint8Array || Array.isArray(bytes)) {
    if (bytes.length < PLAYER_ID_BYTES) throw new TypeError('randomBytes() must return at least 12 bytes');
    for (let i = 0; i < PLAYER_ID_BYTES; i++) {
      const b = bytes[i];
      if (!Number.isInteger(b) || b < 0 || b > 255) throw new TypeError('randomBytes() byte values must be integers 0..255');
    }
    hex = Buffer.from(bytes.slice(0, PLAYER_ID_BYTES)).toString('hex');
  } else {
    throw new TypeError('randomBytes() must return a Buffer/Uint8Array/byte array of at least 12 bytes or a hex string');
  }
  const id = `pl_${hex}`;
  if (!isPlayerId(id)) throw new TypeError('generated playerId is invalid');
  return id;
}

/** The revision a fresh write should carry. First save = 1; each subsequent write = previous.revision + 1. */
function nextRevision(previous) {
  if (previous === undefined || previous === null) return 1;
  if (!isPlainObject(previous)) throw new TypeError('previous must be an envelope, a metadata record, or null');
  if (!isRevision(previous.revision)) throw new TypeError('previous.revision must be a non-negative safe integer');
  if (previous.revision >= Number.MAX_SAFE_INTEGER) throw new RangeError('revision would exceed Number.MAX_SAFE_INTEGER');
  return previous.revision + 1;
}

// ───────────────────────────────────────────── classification

function resolveReferenceVersion(options, fieldLabel, functionLabel) {
  const opts = options === undefined || options === null ? {} : options;
  if (!isPlainObject(opts)) throw new TypeError(`${functionLabel}: options must be an object`);
  let v;
  if (hasOwn(opts, 'currentVersion') && opts.currentVersion !== undefined) v = opts.currentVersion;
  else if (hasOwn(opts, 'supportedVersion') && opts.supportedVersion !== undefined) v = opts.supportedVersion;
  else if (hasOwn(opts, 'targetVersion') && opts.targetVersion !== undefined) v = opts.targetVersion;
  else v = SAVE_SCHEMA_VERSION;
  if (!isSafeInteger(v) || v < SAVE_SCHEMA_VERSION) throw new TypeError(`${functionLabel}: ${fieldLabel} must be an integer >= ${SAVE_SCHEMA_VERSION}`);
  return v;
}

/**
 * Detailed save classification.
 * @param {unknown} raw parsed JSON value (not a string; callers JSON.parse first)
 * @param {{currentVersion?: number, supportedVersion?: number, targetVersion?: number}} [options] reference schema
 *        version for "future" (default SAVE_SCHEMA_VERSION = 5)
 * @returns {{kind: 'envelope'|'legacy'|'future-envelope'|'invalid', version: number|null, error: string|null}}
 *          `version` is the save schema version for envelope/future-envelope, the legacy version for legacy, and
 *          the offending integer version when one was found for invalid (e.g. bare `version: 99`, envelope v4).
 */
function classifySave(raw, options) {
  const ref = resolveReferenceVersion(options, 'currentVersion', 'classifySave');
  if (!isPlainObject(raw)) return { kind: 'invalid', version: null, error: 'save data must be a plain object' };
  const hasFormat = hasOwn(raw, 'format');
  const hasSchema = hasOwn(raw, 'saveSchemaVersion');
  const hasVersion = hasOwn(raw, 'version');
  const rawSchema = raw.saveSchemaVersion;
  const schemaIsInt = isSafeInteger(rawSchema) && rawSchema >= 1;

  // A numerically newer envelope marker is enough on its own: a future release may change `format` or metadata.
  // Refuse it as newer (never quarantine/overwrite) rather than pretending it is corrupt legacy data.
  if (hasSchema && schemaIsInt && rawSchema > ref) return { kind: 'future-envelope', version: rawSchema, error: null };

  // Envelope family: any `format` field or any `saveSchemaVersion` field marks an envelope attempt.
  if (hasFormat || hasSchema) {
    if (hasFormat && raw.format !== SAVE_FORMAT) {
      return { kind: 'invalid', version: schemaIsInt ? rawSchema : null, error: `unrecognized save format ${JSON.stringify(raw.format)}` };
    }
    if (!hasSchema) return { kind: 'invalid', version: null, error: 'save envelope is missing saveSchemaVersion' };
    if (!schemaIsInt) return { kind: 'invalid', version: null, error: 'saveSchemaVersion must be a positive safe integer' };
    if (rawSchema < FIRST_ENVELOPE_SCHEMA_VERSION) {
      return { kind: 'invalid', version: rawSchema, error: `unsupported envelope save schema v${rawSchema}; envelopes start at v${FIRST_ENVELOPE_SCHEMA_VERSION}` };
    }
    return { kind: 'envelope', version: rawSchema, error: null };
  }

  // Bare legacy saves: only versions 1..4 exist. A bare unknown `version: 99` is invalid, never "future".
  if (!hasVersion || !isSafeInteger(raw.version)) return { kind: 'invalid', version: null, error: 'save data must be a save envelope or a legacy save with an integer version' };
  if (raw.version < 1 || raw.version > LEGACY_MAX_VERSION) {
    return { kind: 'invalid', version: raw.version, error: `unsupported save version ${raw.version}` };
  }
  return { kind: 'legacy', version: raw.version, error: null };
}

/** Convenience wrapper returning only the kind: 'envelope' | 'legacy' | 'future-envelope' | 'invalid'. */
function detectSaveKind(raw, options) {
  return classifySave(raw, options).kind;
}

// ───────────────────────────────────────────── envelope helpers

/** Pick the public metadata summary (everything except `payload`) from a validated envelope. */
function envelopeMeta(envelope) {
  if (!isPlainObject(envelope)) throw new TypeError('envelopeMeta requires an envelope object');
  return {
    format: envelope.format,
    saveSchemaVersion: envelope.saveSchemaVersion,
    gameVersion: envelope.gameVersion,
    contentVersion: envelope.contentVersion,
    playerId: envelope.playerId,
    createdAt: envelope.createdAt,
    updatedAt: envelope.updatedAt,
    revision: envelope.revision,
  };
}

/**
 * Build the next envelope for an actual save write. Pure: never mutates `payload`, `meta` or `previous`.
 *
 * @param {object} input
 * @param {object} input.payload            PlayerSaveData v4 object (cloned; non-plain/cyclic/non-finite throws)
 * @param {{gameVersion: string, contentVersion: string}} input.meta  versions of the app/content doing the write
 * @param {object|null} [input.previous]    previous envelope OR metadata record `{playerId, createdAt, revision}`
 *        (e.g. `validateEnvelope().meta`). Identity fields present on `previous` are preserved:
 *          - playerId: previous.playerId (explicit `playerId` may only repeat it, never change it);
 *                      falls back to explicit `playerId`, then generated `pl_<24 hex>`.
 *          - createdAt: previous.createdAt (falls back to `nowIso` when previous has none).
 *          - revision: previous.revision + 1 (must be a non-negative safe integer; overflow throws RangeError).
 *        A full envelope in `previous` must have format SAVE_FORMAT and a schema version <= SAVE_SCHEMA_VERSION
 *        (continuing a newer envelope throws — newer schemas are never downgraded).
 *        `null`/`undefined` = first write: playerId from `playerId`/randomBytes, createdAt = updatedAt = nowIso,
 *        revision = 1.
 * @param {string} input.nowIso             injected ISO-8601 timestamp for `updatedAt` (and `createdAt` when fresh)
 * @param {string} [input.playerId]         explicit player id (fresh or repeating previous.playerId)
 * @param {Function} [input.randomBytes]    injected entropy `(n) => Buffer|Uint8Array|byte[]|hex string`
 * @param {Function} [input.isPayloadValid] optional payload validator; when supplied the cloned payload must pass
 * @returns {object} fresh SaveEnvelope (payload deep-cloned, no shared references with the inputs)
 */
function buildEnvelope(input) {
  if (!isPlainObject(input)) throw new TypeError('buildEnvelope requires an options object');
  const { payload, meta, previous, nowIso, playerId, randomBytes, isPayloadValid } = input;

  if (!isPlainObject(payload)) throw new TypeError('buildEnvelope: payload must be a plain PlayerSaveData v4 object');
  if (!isPlainObject(meta)) throw new TypeError('buildEnvelope: meta must be {gameVersion, contentVersion}');
  if (!isBoundedText(meta.gameVersion, METADATA_LIMITS.gameVersion)) {
    throw new TypeError(`buildEnvelope: meta.gameVersion must be a non-empty string of at most ${METADATA_LIMITS.gameVersion} characters without control characters`);
  }
  if (!isBoundedText(meta.contentVersion, METADATA_LIMITS.contentVersion)) {
    throw new TypeError(`buildEnvelope: meta.contentVersion must be a non-empty string of at most ${METADATA_LIMITS.contentVersion} characters without control characters`);
  }
  if (!isIsoTimestamp(nowIso)) throw new TypeError('buildEnvelope: nowIso must be an ISO-8601 timestamp string (e.g. new Date().toISOString())');
  if (isPayloadValid !== undefined && typeof isPayloadValid !== 'function') throw new TypeError('buildEnvelope: isPayloadValid must be a function when provided');

  let resolvedPlayerId;
  let createdAt;
  let revision;
  if (previous !== undefined && previous !== null) {
    if (!isPlainObject(previous)) throw new TypeError('buildEnvelope: previous must be an envelope, a metadata record, or null');
    if (hasOwn(previous, 'format') && previous.format !== SAVE_FORMAT) {
      throw new TypeError(`buildEnvelope: previous.format must be "${SAVE_FORMAT}"`);
    }
    if (hasOwn(previous, 'saveSchemaVersion') && previous.saveSchemaVersion !== undefined) {
      if (!isSafeInteger(previous.saveSchemaVersion) || previous.saveSchemaVersion < SAVE_SCHEMA_VERSION) {
        throw new TypeError(`buildEnvelope: previous.saveSchemaVersion must be an integer >= ${SAVE_SCHEMA_VERSION}`);
      }
      if (previous.saveSchemaVersion > SAVE_SCHEMA_VERSION) {
        throw new Error(`buildEnvelope: cannot continue newer save schema v${previous.saveSchemaVersion} with this v${SAVE_SCHEMA_VERSION} builder`);
      }
    }
    if (!isRevision(previous.revision)) throw new TypeError('buildEnvelope: previous.revision must be a non-negative safe integer');
    let basePlayerId;
    if (previous.playerId !== undefined) {
      if (!isPlayerId(previous.playerId)) throw new TypeError('buildEnvelope: previous.playerId must match pl_<24 lowercase hex>');
      basePlayerId = previous.playerId;
    }
    if (playerId !== undefined) {
      if (!isPlayerId(playerId)) throw new TypeError('buildEnvelope: playerId must match pl_<24 lowercase hex>');
      if (basePlayerId !== undefined && basePlayerId !== playerId) {
        throw new Error(`buildEnvelope: playerId cannot change for an existing save (previous ${basePlayerId}, requested ${playerId})`);
      }
      resolvedPlayerId = playerId;
    } else if (basePlayerId !== undefined) {
      resolvedPlayerId = basePlayerId;
    } else {
      resolvedPlayerId = generatePlayerId(randomBytes);
    }
    if (previous.createdAt !== undefined) {
      if (!isIsoTimestamp(previous.createdAt)) throw new TypeError('buildEnvelope: previous.createdAt must be an ISO-8601 timestamp');
      createdAt = previous.createdAt;
    } else {
      createdAt = nowIso;
    }
    if (previous.revision >= Number.MAX_SAFE_INTEGER) throw new RangeError('buildEnvelope: revision would exceed Number.MAX_SAFE_INTEGER');
    revision = previous.revision + 1;
  } else {
    if (playerId !== undefined) {
      if (!isPlayerId(playerId)) throw new TypeError('buildEnvelope: playerId must match pl_<24 lowercase hex>');
      resolvedPlayerId = playerId;
    } else {
      resolvedPlayerId = generatePlayerId(randomBytes);
    }
    createdAt = nowIso;
    revision = 1;
  }

  let clonedPayload;
  try {
    clonedPayload = cloneJsonValue(payload);
  } catch (err) {
    throw new TypeError(`buildEnvelope: payload is not JSON-safe: ${errorMessage(err)}`);
  }
  if (isPayloadValid !== undefined) {
    let valid;
    try {
      valid = isPayloadValid(clonedPayload);
    } catch (err) {
      throw new TypeError(`buildEnvelope: isPayloadValid threw: ${errorMessage(err)}`);
    }
    if (valid !== true) throw new TypeError('buildEnvelope: payload failed isPayloadValid');
  }

  return {
    format: SAVE_FORMAT,
    saveSchemaVersion: SAVE_SCHEMA_VERSION,
    gameVersion: meta.gameVersion,
    contentVersion: meta.contentVersion,
    playerId: resolvedPlayerId,
    createdAt,
    updatedAt: nowIso,
    revision,
    payload: clonedPayload,
  };
}

/**
 * Validate a parsed save envelope without mutating or trusting it. Never throws for bad save DATA (only for a
 * missing `isPayloadValid` function / bad options, which are programmer errors).
 *
 * @param {unknown} raw parsed JSON value
 * @param {{isPayloadValid: (payload: object) => boolean, supportedVersion?: number}} options
 *        `isPayloadValid` is REQUIRED (inject `isPlausibleSave`); `supportedVersion` defaults to 5 and exists for
 *        parameterized future-migration tests. Envelope schemas in [5, supportedVersion] share the v5 shape.
 * @returns {{ok: true, envelope: object, payload: object, meta: object} |
 *           {ok: false, reason: 'invalid'|'newer-schema', error: string, foundVersion?: number, supportedVersion?: number}}
 *          On success `envelope` is a defensive JSON clone and `payload === envelope.payload`. On failure the input
 *          is untouched and nothing is returned that a caller could accidentally persist.
 */
function validateEnvelope(raw, options) {
  const opts = options === undefined || options === null ? {} : options;
  if (!isPlainObject(opts)) throw new TypeError('validateEnvelope: options must be an object');
  const supportedVersion = resolveReferenceVersion(opts, 'supportedVersion', 'validateEnvelope');
  if (typeof opts.isPayloadValid !== 'function') throw new TypeError('validateEnvelope: options.isPayloadValid(payload) function is required (e.g. isPlausibleSave)');
  const isPayloadValid = opts.isPayloadValid;

  const fail = (error, foundVersion) => {
    const out = { ok: false, reason: 'invalid', error };
    if (isSafeInteger(foundVersion)) out.foundVersion = foundVersion;
    return out;
  };

  if (!isPlainObject(raw)) return fail('save envelope must be a plain object');
  const schemaVersion = raw.saveSchemaVersion;
  if (hasOwn(raw, 'saveSchemaVersion') && isSafeInteger(schemaVersion) && schemaVersion > supportedVersion) {
    return {
      ok: false,
      reason: 'newer-schema',
      error: `save schema v${schemaVersion} is newer than supported v${supportedVersion}`,
      foundVersion: schemaVersion,
      supportedVersion,
    };
  }
  if (!isSafeInteger(schemaVersion) || schemaVersion < 1) return fail('saveSchemaVersion must be a positive safe integer');
  if (schemaVersion < FIRST_ENVELOPE_SCHEMA_VERSION) {
    return fail(`unsupported envelope save schema v${schemaVersion}; envelopes start at v${FIRST_ENVELOPE_SCHEMA_VERSION}`, schemaVersion);
  }
  if (raw.format !== SAVE_FORMAT) return fail(`format must be "${SAVE_FORMAT}"`, schemaVersion);

  for (const key of ENVELOPE_KEYS) {
    if (!hasOwn(raw, key)) return fail(`missing envelope field "${key}"`, schemaVersion);
  }
  for (const key of Object.keys(raw)) {
    if (!ENVELOPE_KEY_SET.has(key)) return fail(`unexpected envelope field ${JSON.stringify(key)}`, schemaVersion);
  }

  if (!isBoundedText(raw.gameVersion, METADATA_LIMITS.gameVersion)) {
    return fail(`gameVersion must be a non-empty string of at most ${METADATA_LIMITS.gameVersion} characters without control characters`, schemaVersion);
  }
  if (!isBoundedText(raw.contentVersion, METADATA_LIMITS.contentVersion)) {
    return fail(`contentVersion must be a non-empty string of at most ${METADATA_LIMITS.contentVersion} characters without control characters`, schemaVersion);
  }
  if (!isPlayerId(raw.playerId)) return fail('playerId must match pl_<24 lowercase hex>', schemaVersion);
  if (!isIsoTimestamp(raw.createdAt)) return fail('createdAt must be an ISO-8601 timestamp string', schemaVersion);
  if (!isIsoTimestamp(raw.updatedAt)) return fail('updatedAt must be an ISO-8601 timestamp string', schemaVersion);
  if (!isRevision(raw.revision)) return fail('revision must be a non-negative safe integer', schemaVersion);
  if (!isPlainObject(raw.payload)) return fail('payload must be a plain PlayerSaveData v4 object', schemaVersion);

  let envelope;
  try {
    envelope = cloneJsonValue(raw);
  } catch (err) {
    return fail(`save envelope is not JSON-safe: ${errorMessage(err)}`, schemaVersion);
  }
  let valid;
  try {
    valid = isPayloadValid(envelope.payload);
  } catch (err) {
    return fail(`payload validator threw: ${errorMessage(err)}`, schemaVersion);
  }
  if (valid !== true) return fail('payload is not a valid PlayerSaveData v4 save', schemaVersion);

  return { ok: true, envelope, payload: envelope.payload, meta: envelopeMeta(envelope) };
}

/**
 * SaveStore load-guard helper: true when `raw` is a structurally valid save envelope of any schema version that
 * is not newer than `supportedVersion`, OR is a recognizable future envelope (so it is loaded untouched and then
 * refused by `migrateRawSave` instead of being quarantined as corrupt). Legacy v1..v4 payloads return false here;
 * validate those separately (`isPlausibleSave`). Invalid data, foreign formats and bare unknown `version: 99` return
 * false. `isPayloadValid` is required for current/older envelopes; a future envelope is recognized without it.
 */
function isLoadableSave(raw, options) {
  const opts = options === undefined || options === null ? {} : options;
  if (!isPlainObject(opts)) throw new TypeError('isLoadableSave: options must be an object');
  const supportedVersion = resolveReferenceVersion(opts, 'supportedVersion', 'isLoadableSave');
  const info = classifySave(raw, { currentVersion: supportedVersion });
  if (info.kind === 'future-envelope') return true;
  if (info.kind !== 'envelope') return false;
  return validateEnvelope(raw, { isPayloadValid: opts.isPayloadValid, supportedVersion }).ok;
}

// ───────────────────────────────────────────── portable backup container

function backupBuildError(message, details) {
  const err = new Error(message);
  if (details) {
    if (details.reason !== undefined) err.reason = details.reason;
    if (details.foundVersion !== undefined) err.foundVersion = details.foundVersion;
    if (details.supportedVersion !== undefined) err.supportedVersion = details.supportedVersion;
    if (details.error !== undefined) err.detail = details.error;
  }
  return err;
}

/**
 * Build a portable backup v1: ONLY `{format, backupVersion, exportedAt, appVersion, envelope}` — no file paths,
 * logs, shell settings or other profile data can leak into an exported file. The envelope is validated first
 * (including its payload through `isPayloadValid`) and deep-cloned.
 *
 * @param {{envelope: object, exportedAt: string, appVersion: string, isPayloadValid: Function, supportedVersion?: number}} input
 * @returns {{format: 'dioramates-backup', backupVersion: 1, exportedAt: string, appVersion: string, envelope: object}}
 * @throws {Error} with `.reason` ('invalid'|'newer-schema'), `.foundVersion?`, `.supportedVersion?` on bad input
 */
function buildPortableBackup(input) {
  if (!isPlainObject(input)) throw new TypeError('buildPortableBackup requires an options object');
  const { envelope, exportedAt, appVersion, isPayloadValid, supportedVersion } = input;
  const schemaSupported = resolveReferenceVersion({ supportedVersion }, 'supportedVersion', 'buildPortableBackup');
  if (!isIsoTimestamp(exportedAt)) throw new TypeError('buildPortableBackup: exportedAt must be an ISO-8601 timestamp string');
  if (!isBoundedText(appVersion, METADATA_LIMITS.backupAppVersion)) {
    throw new TypeError(`buildPortableBackup: appVersion must be a non-empty string of at most ${METADATA_LIMITS.backupAppVersion} characters without control characters`);
  }
  if (typeof isPayloadValid !== 'function') throw new TypeError('buildPortableBackup: isPayloadValid(payload) function is required');
  const checked = validateEnvelope(envelope, { isPayloadValid, supportedVersion: schemaSupported });
  if (!checked.ok) {
    const message = checked.reason === 'newer-schema'
      ? `buildPortableBackup: envelope is newer (v${checked.foundVersion}) than supported v${checked.supportedVersion}`
      : `buildPortableBackup: envelope is invalid: ${checked.error}`;
    throw backupBuildError(message, checked);
  }
  return {
    format: PORTABLE_BACKUP_FORMAT,
    backupVersion: PORTABLE_BACKUP_VERSION,
    exportedAt,
    appVersion,
    envelope: checked.envelope,
  };
}

/**
 * Validate a parsed portable backup file. Pure; never migrates and never throws for bad file data.
 *
 * Result on success:
 *   `{ok:true, backup, envelope, payload, meta, migrated:false, fromVersion, toVersion, originalVersion, kind:'portable-backup'}`
 *   `backup` is a canonical defensive clone containing ONLY the five backup fields; `backup.envelope === envelope`;
 *   `payload === envelope.payload`; `meta` is the envelope metadata summary. The embedded envelope is returned
 *   exactly as stored at its own `saveSchemaVersion` (which may be older than `supportedVersion`): pass it to
 *   `migrateRawSave(result.envelope, ctx)` (or `runMigrations`) to upgrade it; `migrated` is always false here.
 *
 * Failure:
 *   `{ok:false, reason:'invalid', error, foundVersion?}` for malformed/oversized/extra fields or a tampered envelope;
 *   `{ok:false, reason:'newer-schema', error, foundVersion, supportedVersion, scope:'backup'|'save'}` when the
 *   backup container's `backupVersion` is newer than 1 (`foundVersion`/`supportedVersion` are backup versions,
 *   scope 'backup') or when the embedded envelope's save schema is newer than `supportedVersion` (scope 'save').
 *
 * @param {unknown} raw parsed JSON value of the backup file
 * @param {{isPayloadValid: Function, supportedVersion?: number}} options
 */
function parsePortableBackup(raw, options) {
  const opts = options === undefined || options === null ? {} : options;
  if (!isPlainObject(opts)) throw new TypeError('parsePortableBackup: options must be an object');
  const schemaSupported = resolveReferenceVersion(opts, 'supportedVersion', 'parsePortableBackup');
  if (typeof opts.isPayloadValid !== 'function') throw new TypeError('parsePortableBackup: options.isPayloadValid(payload) function is required');
  const isPayloadValid = opts.isPayloadValid;

  const fail = (error, foundVersion) => {
    const out = { ok: false, reason: 'invalid', error };
    if (isSafeInteger(foundVersion)) out.foundVersion = foundVersion;
    return out;
  };

  if (!isPlainObject(raw)) return fail('backup file must be a plain object');
  if (raw.format !== PORTABLE_BACKUP_FORMAT) return fail(`backup format must be "${PORTABLE_BACKUP_FORMAT}"`);
  const backupVersion = raw.backupVersion;
  if (isSafeInteger(backupVersion) && backupVersion > PORTABLE_BACKUP_VERSION) {
    return {
      ok: false,
      reason: 'newer-schema',
      error: `backupVersion ${backupVersion} is newer than supported backup version ${PORTABLE_BACKUP_VERSION}`,
      foundVersion: backupVersion,
      supportedVersion: PORTABLE_BACKUP_VERSION,
      scope: 'backup',
    };
  }
  if (backupVersion !== PORTABLE_BACKUP_VERSION) return fail(`backupVersion must be ${PORTABLE_BACKUP_VERSION}`);
  for (const key of PORTABLE_BACKUP_KEYS) {
    if (!hasOwn(raw, key)) return fail(`missing backup field "${key}"`);
  }
  for (const key of Object.keys(raw)) {
    if (!PORTABLE_BACKUP_KEY_SET.has(key)) return fail(`unexpected backup field ${JSON.stringify(key)}; portable backups carry only save data`);
  }
  if (!isIsoTimestamp(raw.exportedAt)) return fail('exportedAt must be an ISO-8601 timestamp string');
  if (!isBoundedText(raw.appVersion, METADATA_LIMITS.backupAppVersion)) {
    return fail(`appVersion must be a non-empty string of at most ${METADATA_LIMITS.backupAppVersion} characters without control characters`);
  }
  if (!isPlainObject(raw.envelope)) return fail('backup envelope must be a plain save envelope object');

  const checked = validateEnvelope(raw.envelope, { isPayloadValid, supportedVersion: schemaSupported });
  if (!checked.ok) {
    if (checked.reason === 'newer-schema') {
      return {
        ok: false,
        reason: 'newer-schema',
        error: `backup ${checked.error}`,
        foundVersion: checked.foundVersion,
        supportedVersion: checked.supportedVersion,
        scope: 'save',
      };
    }
    return fail(`backup envelope is invalid: ${checked.error}`, checked.foundVersion);
  }

  const canonical = {
    format: PORTABLE_BACKUP_FORMAT,
    backupVersion: PORTABLE_BACKUP_VERSION,
    exportedAt: raw.exportedAt,
    appVersion: raw.appVersion,
    envelope: checked.envelope,
  };
  return {
    ok: true,
    backup: canonical,
    envelope: checked.envelope,
    payload: checked.payload,
    meta: checked.meta,
    migrated: false,
    fromVersion: checked.envelope.saveSchemaVersion,
    toVersion: checked.envelope.saveSchemaVersion,
    originalVersion: checked.envelope.saveSchemaVersion,
    kind: 'portable-backup',
  };
}

// ───────────────────────────────────────────── safe display summaries (UI / import preview)

const nonNegativeNumber = (value) => (isFiniteNumber(value) && value >= 0 ? (value === 0 ? 0 : value) : 0);
const countArray = (value) => (Array.isArray(value) ? value.length : 0);

/**
 * Safe, non-throwing counts for a UI summary / import preview. Works on any value (garbage → zeros/null) and
 * never reports negative or non-finite balances. Keys:
 *   points, lifetime, lastSeen (epoch ms or null), creatures, eggs, unlocks,
 *   tiles, placedTiles, objects, skins, journalEntries, achievements, snapshots, receipts.
 * `placedTiles` counts tile instances whose `placed` is a plain object; extra/unknown fields are ignored.
 */
function summarizePayload(payload) {
  const p = isPlainObject(payload) ? payload : {};
  const collection = isPlainObject(p.collection) ? p.collection : {};
  const incubator = isPlainObject(p.incubator) ? p.incubator : {};
  const transactions = isPlainObject(p.transactions) ? p.transactions : {};
  const journal = isPlainObject(p.journal) ? p.journal : null;
  const tiles = Array.isArray(collection.tiles) ? collection.tiles : [];
  let placedTiles = 0;
  for (const tile of tiles) {
    if (isPlainObject(tile) && isPlainObject(tile.placed)) placedTiles++;
  }
  return {
    points: nonNegativeNumber(p.points),
    lifetime: nonNegativeNumber(p.lifetime),
    lastSeen: isFiniteNumber(p.lastSeen) && p.lastSeen >= 0 ? (p.lastSeen === 0 ? 0 : p.lastSeen) : null,
    creatures: countArray(p.creatures),
    eggs: countArray(incubator.eggs),
    unlocks: countArray(p.unlocks),
    tiles: tiles.length,
    placedTiles,
    objects: countArray(collection.objects),
    skins: countArray(collection.skins),
    journalEntries: journal ? countArray(journal.entries) : 0,
    achievements: journal && isPlainObject(journal.achievements) ? Object.keys(journal.achievements).length : 0,
    snapshots: journal ? countArray(journal.snapshots) : 0,
    receipts: countArray(transactions.receipts),
  };
}

const displayText = (value, max) => {
  if (!isString(value)) return '';
  const cleaned = value.replace(CONTROL_CHARS_GLOBAL, ' ').replace(/\s+/g, ' ').trim();
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned;
};

/**
 * Tolerant, non-throwing metadata for UI / import previews. Accepts anything (a raw envelope, a validated
 * `meta`, a legacy save, a corrupt object). Valid values are preserved; invalid ones degrade predictably:
 * strings are stripped of control characters, collapsed and bounded; invalid timestamps become null; invalid
 * versions/revision become null; an invalid playerId is returned as bounded display text (never throws).
 * This is a DISPLAY sanitizer, not a validity check — use validateEnvelope/parsePortableBackup for decisions.
 *
 * @returns {{format: string, saveSchemaVersion: number|null, gameVersion: string, contentVersion: string,
 *            playerId: string, createdAt: string|null, updatedAt: string|null, revision: number|null}}
 */
function sanitizeMeta(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const schema = source.saveSchemaVersion;
  return {
    format: displayText(source.format, 64),
    saveSchemaVersion: isSafeInteger(schema) && schema >= 0 ? schema : null,
    gameVersion: displayText(source.gameVersion, METADATA_LIMITS.gameVersion),
    contentVersion: displayText(source.contentVersion, METADATA_LIMITS.contentVersion),
    playerId: isPlayerId(source.playerId) ? source.playerId : displayText(source.playerId, METADATA_LIMITS.playerId),
    createdAt: isIsoTimestamp(source.createdAt) ? source.createdAt : null,
    updatedAt: isIsoTimestamp(source.updatedAt) ? source.updatedAt : null,
    revision: isRevision(source.revision) ? source.revision : null,
  };
}

module.exports = {
  // constants
  SAVE_SCHEMA_VERSION,
  SAVE_FORMAT,
  FIRST_ENVELOPE_SCHEMA_VERSION,
  LEGACY_MAX_VERSION,
  PORTABLE_BACKUP_FORMAT,
  PORTABLE_BACKUP_VERSION,
  METADATA_LIMITS,
  PLAYER_ID_PATTERN,
  ENVELOPE_KEYS,
  PORTABLE_BACKUP_KEYS,
  // classification
  detectSaveKind,
  classifySave,
  // envelope
  buildEnvelope,
  validateEnvelope,
  envelopeMeta,
  nextRevision,
  isLoadableSave,
  // portable backup
  buildPortableBackup,
  parsePortableBackup,
  // display helpers
  summarizePayload,
  sanitizeMeta,
};
