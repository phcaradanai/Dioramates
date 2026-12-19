/**
 * Dioramates save migrations — pure CommonJS registry + sequential runner for the Electron shell and Node tests.
 *
 * Chain (production default, target = SAVE_SCHEMA_VERSION = 5):
 *   legacy v1 → v2 → v3 → v4 → envelope v5
 *   envelope v5 → (future envelope steps beyond 5; none shipped yet)
 *   current envelope v5 → pass-through (ok:true, migrated:false, envelope deep-equal to the validated input).
 *
 * The built-in legacy steps are a faithful CJS port of `src/core/economy.ts` (`migrateV1ToV2`, `migrateV2ToV3`,
 * `migrateV3ToV4`, `parseSave`). The renderer's TypeScript `parseSave` stays the source of truth for the game's
 * in-memory shape; for v1/v2/v3 inputs this engine's migrated payload deep-equals `parseSave(raw, legacyCtx)` for
 * the same context, including Zod's stripping of unknown keys inside nested schema objects and passthrough of
 * unknown ROOT keys. Legacy inputs are validated with Zod-equivalent rules before any step runs, so corrupt data
 * is reported as `invalid` instead of being partly migrated. v4 inputs are wrapped from their Zod-equivalent
 * parsed payload; the optional gacha/journal normalization that `parseSave` applies on the v4 path stays in the
 * renderer (the shell never rewards, rolls, normalizes wallets or rewrites optional gameplay state here).
 *
 * Context (`ctx`), all supplied by the caller so nothing in this module reads the clock, randomness, disk or
 * content files:
 *   {
 *     gameVersion: string, contentVersion: string, nowIso: ISO string,   // metadata for a v4→v5 wrap
 *     playerId?: string, randomBytes?: Function,                        // identity for a fresh legacy wrap
 *     previous?: SaveEnvelope | {playerId, createdAt, revision} | null,  // identity/revision to continue
 *     isPayloadValid: (payload) => boolean,                             // REQUIRED, e.g. isPlausibleSave
 *     legacy?: {                                                        // world/content context for legacy steps
 *       seedCreature?, sceneTiles?, tileUnlocks?, capacities?,
 *       creatureCapacity?                                               // optional direct cap when capacities is absent
 *     }
 *   }
 *
 * Identity & revision rules (see buildEnvelope in save-schema.cjs):
 *   - Migrating a legacy v1..v4 save builds the first envelope at the target: playerId/createdAt are taken from
 *     `previous` when supplied (else explicit playerId / randomBytes / nowIso), updatedAt = nowIso, and
 *     revision = previous.revision + 1 when `previous` is supplied, otherwise 1. Migrations never fabricate a
 *     previous revision and never grant anything.
 *   - Migrating an existing envelope (schema in [5, target]) preserves format, playerId, createdAt, revision,
 *     gameVersion, contentVersion and updatedAt: the runner rejects any step that changes format/playerId/
 *     createdAt/revision. Only actual SaveStore writes should advance revision/updatedAt/gameVersion/
 *     contentVersion (call `buildEnvelope` with the saved envelope as `previous` at write time).
 *   - Re-running the runner on its own output is a pass-through: `ok:true, migrated:false`, envelope/payload
 *     deep-equal to the first result.
 *
 * Failure contract — neither `migrateRawSave` nor `runMigrations` throws for bad save data, bad context or a
 * throwing migration; every failure is a structured object and the original `raw` object is never mutated:
 *   {ok:false, reason:'invalid', error, foundVersion?}                       malformed raw / envelope
 *   {ok:false, reason:'newer-schema', error, foundVersion, supportedVersion} future envelope; nothing read or
 *                                                                             rewritten beyond the version marker
 *   {ok:false, reason:'migration-failed', error, foundVersion?, kind?, originalVersion?, failedStep?, steps?,
 *    missingFrom?}                                                           a step threw/returned the wrong shape,
 *                                                                             identity was changed, a step is
 *                                                                             missing, or final validation failed.
 * `failedStep` is `{from,to,name}` for an executed step that failed or produced the invalid final envelope;
 * `steps` lists the steps completed before failure. `foundVersion` on a migration failure is the original save
 * version (what was found on disk); `missingFrom` is the version with no registered successor.
 *
 * Registry: an array of `{from, to, name, description?, migrate(value, ctx)}` steps, each advancing `to > from`.
 * Built-ins export as LEGACY_MIGRATIONS (v1→v2, v2→v3, v3→v4, v4→v5) and ENVELOPE_MIGRATIONS (empty in
 * production); MIGRATIONS = [...LEGACY_MIGRATIONS, ...ENVELOPE_MIGRATIONS] is the default registry. Future
 * envelope steps take an envelope and return the next envelope, e.g.
 *   { from: 5, to: 6, name: 'v005-v006', migrate(envelope, ctx) { return { ...envelope, saveSchemaVersion: 6, payload: upgrade(envelope.payload) }; } }
 * The runner can target a parameterized version for tests: `runMigrations(raw, ctx, {migrations: [...MIGRATIONS,
 * v5to6, v6to7], targetVersion: 7})`. v4→v5 produces envelope schema 5, after which envelope steps run up to the
 * target. A registry replaces the default wholesale; include LEGACY_MIGRATIONS (or extend MIGRATIONS) to migrate
 * legacy raw saves with custom envelope steps.
 *
 * Exports: SAVE_SCHEMA_VERSION, LEGACY_MAX_VERSION, MIGRATIONS, LEGACY_MIGRATIONS, ENVELOPE_MIGRATIONS,
 *          getMigrationPlan, validateLegacySave, migrateRawSave, runMigrations, migrateV1ToV2, migrateV2ToV3,
 *          migrateV3ToV4, migrateV4ToV5.
 */
'use strict';

const {
  SAVE_SCHEMA_VERSION,
  SAVE_FORMAT,
  LEGACY_MAX_VERSION,
  classifySave,
  validateEnvelope,
  buildEnvelope,
} = require('./save-schema.cjs');

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isPlainObject = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
const defineData = (target, key, value) => Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });

function errorMessage(err) {
  if (err instanceof Error && typeof err.message === 'string') return err.message;
  try {
    return String(err);
  } catch {
    return 'unknown error';
  }
}

// ───────────────────────────────────────────── legacy shape validation (Zod-equivalent, sanitizing)

/** Internal shape violation. Caught by validateLegacySave and turned into `{ok:false, error}`. */
class ShapeError extends Error {}
const shapeFail = (message) => {
  throw new ShapeError(message);
};

function asRecord(value, path) {
  if (!isPlainObject(value)) shapeFail(`${path} must be an object`);
  return value;
}
function str(value, path, opts = {}) {
  if (typeof value !== 'string') shapeFail(`${path} must be a string`);
  const min = opts.min === undefined ? 0 : opts.min;
  const max = opts.max === undefined ? Infinity : opts.max;
  if (value.length < min) shapeFail(`${path} must be at least ${min} characters`);
  if (value.length > max) shapeFail(`${path} must be at most ${max} characters`);
  return value;
}
/** z.number(): finite only (NaN/Infinity rejected, numeric strings rejected). */
function num(value, path) {
  if (typeof value !== 'number' || !Number.isFinite(value)) shapeFail(`${path} must be a finite number`);
  return value;
}
/** z.number().int(): Zod requires a SAFE integer, so 1e20 and 2**53 are rejected just like the TS parser. */
function int(value, path, opts = {}) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) shapeFail(`${path} must be a safe integer`);
  if (opts.min !== undefined && value < opts.min) shapeFail(`${path} must be >= ${opts.min}`);
  if (opts.max !== undefined && value > opts.max) shapeFail(`${path} must be <= ${opts.max}`);
  return value;
}
function bool(value, path) {
  if (typeof value !== 'boolean') shapeFail(`${path} must be a boolean`);
  return value;
}
function oneOf(value, path, allowed) {
  if (!allowed.includes(value)) shapeFail(`${path} must be one of ${allowed.join(', ')}`);
  return value;
}
function arrayOf(value, path, each, opts = {}) {
  if (!Array.isArray(value)) shapeFail(`${path} must be an array`);
  if (opts.max !== undefined && value.length > opts.max) shapeFail(`${path} must contain at most ${opts.max} items`);
  const out = new Array(value.length);
  for (let i = 0; i < value.length; i++) out[i] = each(value[i], `${path}[${i}]`);
  return out;
}
/** Zod `.optional()`: a missing property or an explicit `undefined` value is absent; `null` is not. */
const isAbsent = (raw, key) => !hasOwn(raw, key) || raw[key] === undefined;

/** JSON-style clone for passthrough ROOT values (unknown keys are preserved verbatim in meaning). */
function cloneUnknown(value, seen) {
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) shapeFail('a passthrough field is cyclic and cannot be stored as JSON');
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        const item = value[i];
        out[i] = item === undefined || typeof item === 'function' || typeof item === 'symbol' ? null : cloneUnknown(item, seen);
      }
      return out;
    }
    if (!isPlainObject(value)) shapeFail('a passthrough field contains a non-JSON value');
    const out = {};
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') continue;
      defineData(out, key, cloneUnknown(item, seen));
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/**
 * Copy unknown ROOT keys exactly as a Zod `.passthrough()` root would: unknown keys keep their insertion order
 * and values; an own `__proto__` key is dropped (Zod drops it too, and it must never touch prototypes).
 */
function copyPassthrough(raw, out, knownKeys) {
  for (const key of Object.keys(raw)) {
    if (knownKeys.has(key) || key === '__proto__') continue;
    const value = raw[key];
    if (value === undefined || typeof value === 'function' || typeof value === 'symbol') continue;
    defineData(out, key, cloneUnknown(value, new Set()));
  }
}

const ONBOARDING = Object.freeze(['welcome', 'first_egg', 'hatching', 'meet', 'spend', 'done']);
const QUALITY = Object.freeze(['eco', 'balanced', 'high']);
const FRAME_CAP = Object.freeze(['auto', '60', '30', '15']);
const FAILURE_REASONS = Object.freeze(['poor', 'busy', 'owned', 'locked', 'unknown', 'full', 'blocked', 'storage', 'conflict']);
const MAX_TRANSACTION_RECEIPTS = 128;

// Nested object schemas strip unknown keys in Zod (they are NOT passthrough), so each parser rebuilds only the
// schema's own fields. That is what lets the CJS payload deep-equal the TS `parseSave` result for fixtures that
// carry stray nested fields, while root passthrough keeps genuinely unknown future fields.

function parseCreatureV1(raw, path) {
  const o = asRecord(raw, path);
  return {
    id: str(o.id, `${path}.id`),
    species: str(o.species, `${path}.species`),
    variant: str(o.variant, `${path}.variant`),
    rarity: str(o.rarity, `${path}.rarity`),
  };
}

function parseCreatureV2(raw, path) {
  const o = asRecord(raw, path);
  const out = {
    id: str(o.id, `${path}.id`),
    species: str(o.species, `${path}.species`),
    variant: str(o.variant, `${path}.variant`),
    rarity: str(o.rarity, `${path}.rarity`),
    name: str(o.name, `${path}.name`),
    spawnTile: str(o.spawnTile, `${path}.spawnTile`),
  };
  if (!isAbsent(o, 'isNew')) out.isNew = bool(o.isNew, `${path}.isNew`);
  return out;
}

function parseCreatureV3(raw, path) {
  const o = asRecord(raw, path);
  const out = parseCreatureV2(o, path);
  if (!isAbsent(o, 'active')) out.active = bool(o.active, `${path}.active`);
  if (!isAbsent(o, 'skinId')) {
    const skinId = o.skinId;
    if (skinId !== null && typeof skinId !== 'string') shapeFail(`${path}.skinId must be a string or null`);
    out.skinId = skinId;
  }
  return out;
}

function parseFixedEgg(raw, path) {
  const o = asRecord(raw, path);
  return {
    species: str(o.species, `${path}.species`, { min: 1, max: 80 }),
    variant: str(o.variant, `${path}.variant`, { min: 1, max: 80 }),
    rarity: str(o.rarity, `${path}.rarity`, { min: 1, max: 40 }),
    duplicate: bool(o.duplicate, `${path}.duplicate`),
  };
}

function parseIncubator(raw, path) {
  const o = asRecord(raw, path);
  return {
    slots: int(o.slots, `${path}.slots`, { min: 1 }),
    eggs: arrayOf(o.eggs, `${path}.eggs`, (eggRaw, p) => {
      const e = asRecord(eggRaw, p);
      const egg = {
        slot: int(e.slot, `${p}.slot`, { min: 0 }),
        eggId: str(e.eggId, `${p}.eggId`),
        boughtAt: num(e.boughtAt, `${p}.boughtAt`),
        hatchMs: num(e.hatchMs, `${p}.hatchMs`),
      };
      if (!(egg.hatchMs > 0)) shapeFail(`${p}.hatchMs must be greater than 0`);
      if (!isAbsent(e, 'fixed')) egg.fixed = parseFixedEgg(e.fixed, `${p}.fixed`);
      return egg;
    }),
  };
}

function parseSettings(raw, path) {
  const o = asRecord(raw, path);
  const out = {};
  if (!isAbsent(o, 'quality')) out.quality = oneOf(o.quality, `${path}.quality`, QUALITY);
  if (!isAbsent(o, 'frameCap')) out.frameCap = oneOf(o.frameCap, `${path}.frameCap`, FRAME_CAP);
  out.sound = bool(o.sound, `${path}.sound`);
  out.clickThrough = bool(o.clickThrough, `${path}.clickThrough`);
  out.alwaysOnTop = bool(o.alwaysOnTop, `${path}.alwaysOnTop`);
  return out;
}

/** z.record(z.string(), z.string()): plain record of strings; an own `__proto__` key is dropped like Zod does. */
function parseVariantRecord(raw, path) {
  if (!isPlainObject(raw)) shapeFail(`${path} must be an object record of strings`);
  const out = {};
  for (const key of Object.keys(raw)) {
    if (key === '__proto__') continue;
    const value = raw[key];
    if (typeof value !== 'string') shapeFail(`${path}[${JSON.stringify(key)}] must be a string`);
    defineData(out, key, value);
  }
  return out;
}

function parsePlacedTile(raw, path) {
  const o = asRecord(raw, path);
  return {
    unlockId: str(o.unlockId, `${path}.unlockId`),
    id: str(o.id, `${path}.id`),
    type: str(o.type, `${path}.type`),
    col: int(o.col, `${path}.col`),
    row: int(o.row, `${path}.row`),
    level: int(o.level, `${path}.level`),
  };
}

function parseOrigin(raw, path) {
  const o = asRecord(raw, path);
  return {
    col: int(o.col, `${path}.col`),
    row: int(o.row, `${path}.row`),
    level: int(o.level, `${path}.level`),
    rot: int(o.rot, `${path}.rot`),
  };
}

function parsePlacement(raw, path) {
  const o = asRecord(raw, path);
  return { col: int(o.col, `${path}.col`), row: int(o.row, `${path}.row`), level: int(o.level, `${path}.level`) };
}

function parseTileInstance(raw, path) {
  const o = asRecord(raw, path);
  const out = {
    id: str(o.id, `${path}.id`),
    defId: str(o.defId, `${path}.defId`),
    type: str(o.type, `${path}.type`),
    rarity: str(o.rarity, `${path}.rarity`),
    starter: bool(o.starter, `${path}.starter`),
  };
  if (!isAbsent(o, 'origin')) out.origin = parseOrigin(o.origin, `${path}.origin`);
  out.placed = o.placed === null ? null : parsePlacement(o.placed, `${path}.placed`);
  return out;
}

function parseObjectInstance(raw, path) {
  const o = asRecord(raw, path);
  const placedAt = o.placedAt;
  if (placedAt !== null && typeof placedAt !== 'string') shapeFail(`${path}.placedAt must be a string or null`);
  return {
    id: str(o.id, `${path}.id`),
    defId: str(o.defId, `${path}.defId`),
    object: str(o.object, `${path}.object`),
    variant: str(o.variant, `${path}.variant`),
    rarity: str(o.rarity, `${path}.rarity`),
    placedAt,
  };
}

function parseSkinInstance(raw, path) {
  const o = asRecord(raw, path);
  const equippedTo = o.equippedTo;
  if (equippedTo !== null && typeof equippedTo !== 'string') shapeFail(`${path}.equippedTo must be a string or null`);
  return {
    id: str(o.id, `${path}.id`),
    defId: str(o.defId, `${path}.defId`),
    rarity: str(o.rarity, `${path}.rarity`),
    equippedTo,
  };
}

function parseCollection(raw, path) {
  const o = asRecord(raw, path);
  const out = { tier: int(o.tier, `${path}.tier`, { min: 0 }) };
  if (!isAbsent(o, 'slots')) out.slots = int(o.slots, `${path}.slots`, { min: 0, max: 1000 });
  out.tiles = arrayOf(o.tiles, `${path}.tiles`, parseTileInstance);
  out.objects = arrayOf(o.objects, `${path}.objects`, parseObjectInstance);
  out.skins = arrayOf(o.skins, `${path}.skins`, parseSkinInstance);
  return out;
}

function parsePlayerResult(raw, path) {
  const o = asRecord(raw, path);
  if (o.ok === true) return { ok: true };
  if (o.ok === false) return { ok: false, reason: oneOf(o.reason, `${path}.reason`, FAILURE_REASONS) };
  shapeFail(`${path}.ok must be a boolean`);
}

function parseReceipt(raw, path) {
  const o = asRecord(raw, path);
  const out = {
    opId: str(o.opId, `${path}.opId`, { min: 1, max: 200 }),
    kind: str(o.kind, `${path}.kind`, { min: 1, max: 80 }),
    fingerprint: str(o.fingerprint, `${path}.fingerprint`, { min: 1, max: 2048 }),
    result: parsePlayerResult(o.result, `${path}.result`),
    at: num(o.at, `${path}.at`),
    seq: int(o.seq, `${path}.seq`, { min: 0 }),
  };
  if (!isAbsent(o, 'detail')) out.detail = str(o.detail, `${path}.detail`, { max: 8192 });
  return out;
}

function parseTransactions(raw, path) {
  const o = asRecord(raw, path);
  return {
    nextSeq: int(o.nextSeq, `${path}.nextSeq`, { min: 0 }),
    receipts: arrayOf(o.receipts, `${path}.receipts`, parseReceipt, { max: MAX_TRANSACTION_RECEIPTS }),
  };
}

const V1_KEYS = new Set(['version', 'points', 'lifetime', 'lastSeen', 'unlocks', 'creatures']);
const V2_KEYS = new Set([
  'version', 'points', 'lifetime', 'lastSeen', 'unlocks', 'creatures', 'onboarding', 'incubator',
  'placedTiles', 'unplacedTiles', 'objectVariants', 'recolored', 'settings',
]);
const V3_KEYS = new Set([
  'version', 'points', 'lifetime', 'lastSeen', 'unlocks', 'creatures', 'onboarding', 'incubator',
  'collection', 'objectVariants', 'recolored', 'settings',
]);
const V4_KEYS = new Set([...V3_KEYS, 'transactions']);

function parseV1(raw) {
  const out = {
    version: 1,
    points: num(raw.points, 'points'),
    lifetime: num(raw.lifetime, 'lifetime'),
    lastSeen: num(raw.lastSeen, 'lastSeen'),
    unlocks: arrayOf(raw.unlocks, 'unlocks', (v, p) => str(v, p)),
    creatures: arrayOf(raw.creatures, 'creatures', parseCreatureV1),
  };
  copyPassthrough(raw, out, V1_KEYS);
  return out;
}

function parseV2(raw) {
  const out = {
    version: 2,
    points: num(raw.points, 'points'),
    lifetime: num(raw.lifetime, 'lifetime'),
    lastSeen: num(raw.lastSeen, 'lastSeen'),
    unlocks: arrayOf(raw.unlocks, 'unlocks', (v, p) => str(v, p)),
    creatures: arrayOf(raw.creatures, 'creatures', parseCreatureV2),
    onboarding: oneOf(raw.onboarding, 'onboarding', ONBOARDING),
    incubator: parseIncubator(raw.incubator, 'incubator'),
    placedTiles: arrayOf(raw.placedTiles, 'placedTiles', parsePlacedTile),
    unplacedTiles: arrayOf(raw.unplacedTiles, 'unplacedTiles', (v, p) => str(v, p)),
    objectVariants: parseVariantRecord(raw.objectVariants, 'objectVariants'),
  };
  if (!isAbsent(raw, 'recolored')) out.recolored = arrayOf(raw.recolored, 'recolored', (v, p) => str(v, p));
  out.settings = parseSettings(raw.settings, 'settings');
  copyPassthrough(raw, out, V2_KEYS);
  return out;
}

function parseV3(raw) {
  const out = {
    version: 3,
    points: num(raw.points, 'points'),
    lifetime: num(raw.lifetime, 'lifetime'),
    lastSeen: num(raw.lastSeen, 'lastSeen'),
    unlocks: arrayOf(raw.unlocks, 'unlocks', (v, p) => str(v, p)),
    creatures: arrayOf(raw.creatures, 'creatures', parseCreatureV3),
    onboarding: oneOf(raw.onboarding, 'onboarding', ONBOARDING),
    incubator: parseIncubator(raw.incubator, 'incubator'),
    collection: parseCollection(raw.collection, 'collection'),
    objectVariants: parseVariantRecord(raw.objectVariants, 'objectVariants'),
  };
  if (!isAbsent(raw, 'recolored')) out.recolored = arrayOf(raw.recolored, 'recolored', (v, p) => str(v, p));
  out.settings = parseSettings(raw.settings, 'settings');
  copyPassthrough(raw, out, V3_KEYS);
  return out;
}

function parseV4(raw) {
  const out = {
    version: 4,
    points: num(raw.points, 'points'),
    lifetime: num(raw.lifetime, 'lifetime'),
    lastSeen: num(raw.lastSeen, 'lastSeen'),
    unlocks: arrayOf(raw.unlocks, 'unlocks', (v, p) => str(v, p)),
    creatures: arrayOf(raw.creatures, 'creatures', parseCreatureV3),
    onboarding: oneOf(raw.onboarding, 'onboarding', ONBOARDING),
    incubator: parseIncubator(raw.incubator, 'incubator'),
    collection: parseCollection(raw.collection, 'collection'),
    objectVariants: parseVariantRecord(raw.objectVariants, 'objectVariants'),
  };
  if (!isAbsent(raw, 'recolored')) out.recolored = arrayOf(raw.recolored, 'recolored', (v, p) => str(v, p));
  out.settings = parseSettings(raw.settings, 'settings');
  out.transactions = parseTransactions(raw.transactions, 'transactions');
  copyPassthrough(raw, out, V4_KEYS);
  return out;
}

/**
 * Validate and sanitize a bare legacy save (v1..v4) with the same acceptance rules as Zod in `economy.ts`.
 * Returns `{ok:true, version, parsed}` where `parsed` is a fresh plain object shaped like Zod's parse output:
 * known fields validated in schema order, nested unknown keys stripped, unknown ROOT keys preserved through
 * passthrough (an own `__proto__` key is dropped, never applied). Returns `{ok:false, error}` on any violation.
 * Never mutates `raw` and never throws for bad save data.
 */
function validateLegacySave(raw) {
  if (!isPlainObject(raw)) return { ok: false, error: 'legacy save must be a plain object' };
  const version = raw.version;
  if (!Number.isSafeInteger(version)) return { ok: false, error: 'legacy save.version must be an integer 1..4' };
  if (version < 1 || version > LEGACY_MAX_VERSION) return { ok: false, error: `unsupported legacy save version ${version}` };
  try {
    let parsed;
    if (version === 1) parsed = parseV1(raw);
    else if (version === 2) parsed = parseV2(raw);
    else if (version === 3) parsed = parseV3(raw);
    else parsed = parseV4(raw);
    return { ok: true, version, parsed };
  } catch (err) {
    if (err instanceof ShapeError) return { ok: false, error: `save v${version}: ${err.message}` };
    throw err;
  }
}

// ───────────────────────────────────────────── built-in migrations

/** World/content context for legacy steps. Missing/!object → no context (empty starter board, no seed creature). */
function legacyContext(ctx) {
  if (!isPlainObject(ctx)) return {};
  return isPlainObject(ctx.legacy) ? ctx.legacy : {};
}

/**
 * v1 (passive-only) → v2 shape, mirroring `migrateV1ToV2`: existing creatures gain name=id, spawnTile='' and
 * isNew=false (their ids/species/variant/rarity are never changed); a v1 save with an EMPTY roster receives the
 * authored scene creature as its seed when the context provides one. Onboarding becomes 'done', the incubator
 * and board start empty, object variants reset to {} and settings take the safe defaults. Unknown root fields are
 * carried through the spread (fields the v2 shape owns are overwritten by the defaults above, like the TS step).
 */
function migrateV1ToV2(base, ctx) {
  const legacy = legacyContext(ctx);
  const creatures = base.creatures.length
    ? base.creatures.map((c) => ({ ...c, name: c.id, spawnTile: '', isNew: false }))
    : legacy.seedCreature
      ? [cloneUnknown(legacy.seedCreature, new Set())]
      : [];
  return {
    ...base,
    version: 2,
    creatures,
    onboarding: 'done',
    incubator: { slots: 1, eggs: [] },
    placedTiles: [],
    unplacedTiles: [],
    objectVariants: {},
    settings: { sound: true, clickThrough: true, alwaysOnTop: true },
  };
}

/**
 * v2 → v3, mirroring `migrateV2ToV3`:
 *   - authored scene tiles become owned starter instances at their authored cells (`starter:<type>`, common,
 *     origin preserved, placed at x/z/level);
 *   - `placedTiles` become owned `shop:<unlockId>` instances at their cells (common, non-starter);
 *   - `unplacedTiles` become owned inventory instances (`shop:<id>`, type looked up in `tileUnlocks` or '');
 *   - the capacity tier is the first `capacities` entry whose `tiles` covers the placed footprint, else the last
 *     tier; if that tier covers fewer tiles than the footprint, extra placed tiles (starters first, then shop
 *     tiles in order) are returned to inventory (`placed: null`), never destroyed;
 *   - creatures gain `active` (first `capacity.creatures`, else `creatureCapacity`, else all active) and
 *     `skinId: null`. v2's `placedTiles`/`unplacedTiles` fields are dropped; everything else (known and unknown
 *     ROOT fields) is carried through. No points, unlocks, eggs or creatures are added or removed.
 */
function migrateV2ToV3(v2, ctx) {
  const legacy = legacyContext(ctx);
  const sceneTiles = Array.isArray(legacy.sceneTiles) ? legacy.sceneTiles : [];
  const tileUnlocks = Array.isArray(legacy.tileUnlocks) ? legacy.tileUnlocks : [];
  const capacities = Array.isArray(legacy.capacities) ? legacy.capacities : undefined;

  const tiles = [];
  for (const t of sceneTiles) {
    tiles.push({
      id: t.id,
      defId: `starter:${t.type}`,
      type: t.type,
      rarity: 'common',
      starter: true,
      origin: { col: t.x, row: t.z, level: t.level, rot: t.rot },
      placed: { col: t.x, row: t.z, level: t.level },
    });
  }
  for (const p of v2.placedTiles) {
    tiles.push({
      id: p.id,
      defId: `shop:${p.unlockId}`,
      type: p.type,
      rarity: 'common',
      starter: false,
      placed: { col: p.col, row: p.row, level: p.level },
    });
  }
  for (const u of v2.unplacedTiles) {
    const unlock = tileUnlocks.find((t) => t.id === u);
    tiles.push({
      id: u,
      defId: `shop:${u}`,
      type: unlock?.type ?? '',
      rarity: 'common',
      starter: false,
      placed: null,
    });
  }

  const footprint = tiles.filter((tile) => tile.placed).length;
  const matchingTier = capacities !== undefined ? capacities.findIndex((capacity) => capacity.tiles >= footprint) : 0;
  const tier = matchingTier < 0 ? (capacities !== undefined ? capacities.length : 1) - 1 : matchingTier;
  const capacity = capacities !== undefined ? capacities[tier] : undefined;
  if (capacity) {
    let placed = 0;
    for (const tile of tiles) {
      if (tile.placed && ++placed > capacity.tiles) tile.placed = null;
    }
  }

  const creatureCapacity = capacity?.creatures ?? legacy.creatureCapacity;
  const creatures = v2.creatures.map((c, i) => ({
    ...c,
    active: c.active ?? (creatureCapacity === undefined ? true : i < creatureCapacity),
    skinId: c.skinId ?? null,
  }));

  const { version: _version, placedTiles: _placed, unplacedTiles: _unplaced, ...rest } = v2;
  return {
    ...rest,
    version: 3,
    creatures,
    collection: { tier, tiles, objects: [], skins: [] },
  };
}

/**
 * v3 → v4, mirroring `migrateV3ToV4`: additive only. Existing state (known and unknown root fields) is preserved;
 * the idempotency ledger starts empty `{nextSeq:0, receipts:[]}` and the gacha wallet starts empty
 * `{schemaVersion:1, stardust:0, tickets:{}, counters:{}, history:[], nextSeq:0}`. Any pre-existing root
 * `transactions`/`gacha` values are replaced by those empty defaults, exactly like the TS step. No rewards.
 */
function migrateV3ToV4(v3, _ctx) {
  return {
    ...v3,
    version: 4,
    transactions: { nextSeq: 0, receipts: [] },
    gacha: { schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 },
  };
}

/**
 * v4 → envelope v5: wraps the validated, Zod-sanitized v4 payload in the save envelope.
 * Metadata comes from `ctx`: `gameVersion`, `contentVersion`, `nowIso` (all required here; a missing/invalid one
 * makes this step throw and the runner reports `migration-failed` on v004-v005 without touching the raw save).
 * Identity/revision: `ctx.previous` (a full envelope or `{playerId, createdAt, revision}`) is preserved and its
 * revision incremented by one for this first envelope; without `previous` the envelope gets revision 1,
 * createdAt = updatedAt = nowIso, and playerId from explicit `ctx.playerId` or injected `ctx.randomBytes`.
 * This is the only built-in step that creates an envelope; envelope steps after it never bump revision.
 */
function migrateV4ToV5(v4, ctx) {
  const context = isPlainObject(ctx) ? ctx : {};
  const previous = context.previous === undefined ? null : context.previous;
  return buildEnvelope({
    payload: v4,
    meta: { gameVersion: context.gameVersion, contentVersion: context.contentVersion },
    previous,
    nowIso: context.nowIso,
    playerId: context.playerId,
    randomBytes: context.randomBytes,
  });
}

const LEGACY_MIGRATIONS = Object.freeze([
  Object.freeze({
    from: 1,
    to: 2,
    name: 'v001-v002',
    description: 'v1 passive-only save → v2: name/spawnTile/isNew defaults, seed creature fallback for an empty roster, onboarding done, empty incubator/board/settings.',
    migrate: migrateV1ToV2,
  }),
  Object.freeze({
    from: 2,
    to: 3,
    name: 'v002-v003',
    description: 'v2 board → owned tile instances: authored starters + placed shop tiles + unplaced tiles, capacity tier/resting, creature active/skinId defaults.',
    migrate: migrateV2ToV3,
  }),
  Object.freeze({
    from: 3,
    to: 4,
    name: 'v003-v004',
    description: 'v3 → v4 additive: empty transaction receipt ledger and empty gacha state; all existing state and unknown root fields preserved.',
    migrate: migrateV3ToV4,
  }),
  Object.freeze({
    from: 4,
    to: 5,
    name: 'v004-v005',
    description: 'v4 payload → envelope v5: wrap with stable player identity, revision and game/content versions; no payload changes.',
    migrate: migrateV4ToV5,
  }),
]);

/**
 * Future envelope steps (from >= 5) belong here; production currently targets schema 5 so this registry is empty.
 * Extend it in a later release (or pass `migrations: [...MIGRATIONS, step]` + `targetVersion` to the runner).
 */
const ENVELOPE_MIGRATIONS = Object.freeze([]);

/** Default full registry: legacy steps 1→5 followed by future envelope steps. Frozen; never mutated by the runner. */
const MIGRATIONS = Object.freeze([...LEGACY_MIGRATIONS, ...ENVELOPE_MIGRATIONS]);

const stepMeta = (step) => ({ from: step.from, to: step.to, name: step.name });

// ───────────────────────────────────────────── planning

/** Walk the registry from `fromVersion` toward `targetVersion`. Internal: returns live steps. */
function planSteps(fromVersion, targetVersion, migrations) {
  if (!Number.isSafeInteger(fromVersion) || fromVersion < 1) return { ok: false, error: 'invalid starting save version' };
  if (!Number.isSafeInteger(targetVersion) || targetVersion < SAVE_SCHEMA_VERSION) {
    return { ok: false, error: `targetVersion must be an integer >= ${SAVE_SCHEMA_VERSION}` };
  }
  if (targetVersion < fromVersion) return { ok: false, error: `cannot migrate save v${fromVersion} down to older v${targetVersion}` };
  if (fromVersion === targetVersion) return { ok: true, steps: [] };
  if (!Array.isArray(migrations)) return { ok: false, error: 'migrations must be an array' };
  const steps = [];
  let current = fromVersion;
  while (current < targetVersion) {
    if (steps.length >= 1000) return { ok: false, error: 'migration path exceeds 1000 steps' };
    const matches = migrations.filter((step) => isPlainObject(step) && step.from === current);
    if (matches.length === 0) return { ok: false, error: `no migration registered from v${current}`, missingFrom: current };
    if (matches.length > 1) return { ok: false, error: `ambiguous migration registry: ${matches.length} steps start at v${current}`, missingFrom: current };
    const step = matches[0];
    if (!Number.isSafeInteger(step.to) || step.to <= step.from) {
      return { ok: false, error: `invalid migration step at v${current}: "to" must be an integer greater than "from"`, missingFrom: current };
    }
    if (typeof step.name !== 'string' || step.name.length === 0) {
      return { ok: false, error: `invalid migration step from v${current}: name must be a non-empty string`, missingFrom: current };
    }
    if (typeof step.migrate !== 'function') {
      return { ok: false, error: `invalid migration step ${step.name}: migrate must be a function`, missingFrom: current };
    }
    if (step.to > targetVersion) {
      return { ok: false, error: `migration step ${step.name} jumps to v${step.to}, beyond target v${targetVersion}`, missingFrom: current };
    }
    steps.push(step);
    current = step.to;
  }
  return { ok: true, steps };
}

/**
 * Describe the migration path that `runMigrations` would take, without running anything.
 * @returns {{ok:true, steps: Array<{from:number,to:number,name:string}>} | {ok:false, error:string, missingFrom?:number}}
 */
function getMigrationPlan(fromVersion, targetVersion = SAVE_SCHEMA_VERSION, migrations = MIGRATIONS) {
  const plan = planSteps(fromVersion, targetVersion, migrations);
  if (!plan.ok) {
    const out = { ok: false, error: plan.error };
    if (plan.missingFrom !== undefined) out.missingFrom = plan.missingFrom;
    return out;
  }
  return { ok: true, steps: plan.steps.map(stepMeta) };
}

// ───────────────────────────────────────────── runner

/** Legacy raw v1..v4 → envelope at targetVersion. `raw` is never mutated. */
function runLegacy(raw, context, opts, targetVersion, migrations, fromVersion) {
  const validated = validateLegacySave(raw);
  if (!validated.ok) return { ok: false, reason: 'invalid', error: validated.error, foundVersion: fromVersion };
  if (typeof context.isPayloadValid !== 'function') {
    return {
      ok: false,
      reason: 'migration-failed',
      error: 'context.isPayloadValid(payload) function is required for the final envelope validation',
      foundVersion: fromVersion,
      kind: 'legacy',
      originalVersion: fromVersion,
    };
  }
  const plan = planSteps(fromVersion, targetVersion, migrations);
  if (!plan.ok) {
    const out = { ok: false, reason: 'migration-failed', error: plan.error, foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion };
    if (plan.missingFrom !== undefined) out.missingFrom = plan.missingFrom;
    return out;
  }

  const playerId = opts.playerId !== undefined ? opts.playerId : context.playerId;
  const randomBytes = opts.randomBytes !== undefined ? opts.randomBytes : context.randomBytes;
  const previous = opts.previous !== undefined ? opts.previous : context.previous;
  const stepCtx = { ...context, playerId, randomBytes, previous: previous === undefined ? null : previous };

  let current = validated.parsed;
  const completed = [];
  for (const step of plan.steps) {
    let next;
    try {
      next = step.migrate(current, stepCtx);
    } catch (err) {
      return {
        ok: false,
        reason: 'migration-failed',
        error: `migration ${step.name} failed: ${errorMessage(err)}`,
        failedStep: stepMeta(step),
        steps: completed,
        foundVersion: fromVersion,
        kind: 'legacy',
        originalVersion: fromVersion,
      };
    }
    if (!isPlainObject(next)) {
      return {
        ok: false, reason: 'migration-failed', error: `migration ${step.name} did not return a save object`,
        failedStep: stepMeta(step), steps: completed, foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion,
      };
    }
    if (step.to <= LEGACY_MAX_VERSION) {
      if (next.version !== step.to) {
        return {
          ok: false, reason: 'migration-failed', error: `migration ${step.name} should produce a v${step.to} save, got version ${JSON.stringify(next.version)}`,
          failedStep: stepMeta(step), steps: completed, foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion,
        };
      }
    } else if (next.saveSchemaVersion !== step.to) {
      return {
        ok: false, reason: 'migration-failed', error: `migration ${step.name} should produce envelope schema v${step.to}, got ${JSON.stringify(next.saveSchemaVersion)}`,
        failedStep: stepMeta(step), steps: completed, foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion,
      };
    }
    completed.push(stepMeta(step));
    current = next;
  }

  let checked;
  try {
    checked = validateEnvelope(current, { isPayloadValid: context.isPayloadValid, supportedVersion: targetVersion });
  } catch (err) {
    return {
      ok: false, reason: 'migration-failed', error: `migrated save failed final validation: ${errorMessage(err)}`,
      failedStep: completed.length ? completed[completed.length - 1] : null, steps: completed,
      foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion,
    };
  }
  if (!checked.ok || checked.envelope.saveSchemaVersion !== targetVersion) {
    const detail = !checked.ok ? checked.error : `expected saveSchemaVersion ${targetVersion}, got ${JSON.stringify(checked.envelope.saveSchemaVersion)}`;
    return {
      ok: false, reason: 'migration-failed', error: `migrated save failed final validation: ${detail}`,
      failedStep: completed.length ? completed[completed.length - 1] : null, steps: completed,
      foundVersion: fromVersion, kind: 'legacy', originalVersion: fromVersion,
    };
  }
  return {
    ok: true,
    envelope: checked.envelope,
    payload: checked.payload,
    meta: checked.meta,
    migrated: completed.length > 0,
    fromVersion,
    toVersion: targetVersion,
    steps: completed,
    kind: 'legacy',
    originalVersion: fromVersion,
  };
}

/** Envelope raw (schema in [5, target]) → validated pass-through or migrated envelope at targetVersion. */
function runEnvelope(raw, context, opts, targetVersion, migrations, fromVersion) {
  if (typeof context.isPayloadValid !== 'function') {
    return {
      ok: false, reason: 'migration-failed', error: 'context.isPayloadValid(payload) function is required',
      foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion,
    };
  }
  let input;
  try {
    input = validateEnvelope(raw, { isPayloadValid: context.isPayloadValid, supportedVersion: targetVersion });
  } catch (err) {
    return {
      ok: false, reason: 'migration-failed', error: `could not validate input envelope: ${errorMessage(err)}`,
      foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion,
    };
  }
  if (!input.ok) {
    if (input.reason === 'newer-schema') {
      return {
        ok: false, reason: 'newer-schema', error: input.error,
        foundVersion: input.foundVersion, supportedVersion: input.supportedVersion ?? targetVersion,
      };
    }
    return {
      ok: false, reason: 'invalid', error: input.error,
      foundVersion: input.foundVersion !== undefined ? input.foundVersion : fromVersion,
    };
  }

  const original = input.envelope; // defensive clone: raw is never handed to a migration step
  if (fromVersion === targetVersion) {
    // Current valid envelope: exact pass-through. No identity, metadata, revision or payload rewrite.
    return {
      ok: true,
      envelope: original,
      payload: input.payload,
      meta: input.meta,
      migrated: false,
      fromVersion,
      toVersion: targetVersion,
      steps: [],
      kind: 'envelope',
      originalVersion: fromVersion,
    };
  }

  const plan = planSteps(fromVersion, targetVersion, migrations);
  if (!plan.ok) {
    const out = { ok: false, reason: 'migration-failed', error: plan.error, foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion };
    if (plan.missingFrom !== undefined) out.missingFrom = plan.missingFrom;
    return out;
  }

  const identity = { format: SAVE_FORMAT, playerId: original.playerId, createdAt: original.createdAt, revision: original.revision };
  const stepCtx = { ...context, playerId: identity.playerId, targetVersion };
  const failStep = (step, error) => ({
    ok: false, reason: 'migration-failed', error, failedStep: stepMeta(step), steps: completed,
    foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion,
  });
  let current = original;
  const completed = [];
  for (const step of plan.steps) {
    let next;
    try {
      next = step.migrate(current, stepCtx);
    } catch (err) {
      return failStep(step, `migration ${step.name} failed: ${errorMessage(err)}`);
    }
    if (!isPlainObject(next)) return failStep(step, `migration ${step.name} did not return an envelope object`);
    if (next.saveSchemaVersion !== step.to) {
      return failStep(step, `migration ${step.name} should produce envelope schema v${step.to}, got ${JSON.stringify(next.saveSchemaVersion)}`);
    }
    if (next.format !== identity.format) return failStep(step, `migration ${step.name} must keep envelope format "${identity.format}"`);
    if (next.playerId !== identity.playerId) return failStep(step, `migration ${step.name} must not change playerId`);
    if (next.createdAt !== identity.createdAt) return failStep(step, `migration ${step.name} must not change createdAt`);
    if (next.revision !== identity.revision) return failStep(step, `migration ${step.name} must not change revision (revisions only advance on actual SaveStore writes)`);
    completed.push(stepMeta(step));
    current = next;
  }

  let checked;
  try {
    checked = validateEnvelope(current, { isPayloadValid: context.isPayloadValid, supportedVersion: targetVersion });
  } catch (err) {
    return {
      ok: false, reason: 'migration-failed', error: `migrated save failed final validation: ${errorMessage(err)}`,
      failedStep: completed.length ? completed[completed.length - 1] : null, steps: completed,
      foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion,
    };
  }
  if (!checked.ok || checked.envelope.saveSchemaVersion !== targetVersion) {
    const detail = !checked.ok ? checked.error : `expected saveSchemaVersion ${targetVersion}, got ${JSON.stringify(checked.envelope.saveSchemaVersion)}`;
    return {
      ok: false, reason: 'migration-failed', error: `migrated save failed final validation: ${detail}`,
      failedStep: completed.length ? completed[completed.length - 1] : null, steps: completed,
      foundVersion: fromVersion, kind: 'envelope', originalVersion: fromVersion,
    };
  }
  return {
    ok: true,
    envelope: checked.envelope,
    payload: checked.payload,
    meta: checked.meta,
    migrated: true,
    fromVersion,
    toVersion: targetVersion,
    steps: completed,
    kind: 'envelope',
    originalVersion: fromVersion,
  };
}

function runRaw(raw, ctx, options) {
  const opts = options === undefined || options === null ? {} : options;
  if (!isPlainObject(opts)) return { ok: false, reason: 'migration-failed', error: 'options must be an object' };
  const targetVersion = opts.targetVersion === undefined ? SAVE_SCHEMA_VERSION : opts.targetVersion;
  if (!Number.isSafeInteger(targetVersion) || targetVersion < SAVE_SCHEMA_VERSION) {
    return { ok: false, reason: 'migration-failed', error: `targetVersion must be an integer >= ${SAVE_SCHEMA_VERSION}` };
  }
  const migrations = opts.migrations === undefined ? MIGRATIONS : opts.migrations;
  if (!Array.isArray(migrations)) return { ok: false, reason: 'migration-failed', error: 'options.migrations must be an array' };
  const context = ctx === undefined || ctx === null ? {} : ctx;
  if (!isPlainObject(context)) return { ok: false, reason: 'migration-failed', error: 'context must be an object' };

  const info = classifySave(raw, { currentVersion: targetVersion });
  if (info.kind === 'future-envelope') {
    return {
      ok: false,
      reason: 'newer-schema',
      error: `save schema v${info.version} is newer than supported v${targetVersion}`,
      foundVersion: info.version,
      supportedVersion: targetVersion,
    };
  }
  if (info.kind === 'invalid') {
    const out = { ok: false, reason: 'invalid', error: info.error || 'unrecognized save data' };
    if (Number.isSafeInteger(info.version)) out.foundVersion = info.version;
    return out;
  }
  if (info.kind === 'legacy') return runLegacy(raw, context, opts, targetVersion, migrations, info.version);
  return runEnvelope(raw, context, opts, targetVersion, migrations, info.version);
}

/**
 * Run the sequential migrations from whatever `raw` is to the target envelope schema version.
 *
 * @param {unknown} raw parsed save data: bare legacy v1..v4 or an envelope in [5, targetVersion]
 * @param {object} ctx migration context (see file header); required for real use: `isPayloadValid` plus
 *        `gameVersion`/`contentVersion`/`nowIso` for legacy v4→v5 wrapping
 * @param {{migrations?: Array<object>, targetVersion?: number, playerId?: string, randomBytes?: Function, previous?: object|null}} [options]
 *        `migrations` defaults to MIGRATIONS, `targetVersion` defaults to 5; `playerId`/`randomBytes`/`previous`
 *        override the corresponding ctx fields for a legacy v4→v5 wrap.
 * @returns success: `{ok:true, envelope, payload, meta, migrated, fromVersion, toVersion, steps, kind, originalVersion}`
 *          failure: `{ok:false, reason:'invalid'|'newer-schema'|'migration-failed', error, foundVersion?,
 *                    supportedVersion?, failedStep?, steps?, missingFrom?, kind?, originalVersion?}`
 *          Never throws for bad data/context/steps; `raw` and its nested values are never mutated.
 */
function runMigrations(raw, ctx, options) {
  try {
    return runRaw(raw, ctx, options);
  } catch (err) {
    return { ok: false, reason: 'migration-failed', error: errorMessage(err) };
  }
}

/** Convenience alias: migrate a raw save of any supported version. See runMigrations for the full contract. */
function migrateRawSave(raw, ctx, options) {
  return runMigrations(raw, ctx, options);
}

module.exports = {
  SAVE_SCHEMA_VERSION,
  LEGACY_MAX_VERSION,
  LEGACY_MIGRATIONS,
  ENVELOPE_MIGRATIONS,
  MIGRATIONS,
  getMigrationPlan,
  validateLegacySave,
  runMigrations,
  migrateRawSave,
  migrateV1ToV2,
  migrateV2ToV3,
  migrateV3ToV4,
  migrateV4ToV5,
};
