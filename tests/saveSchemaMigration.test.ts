/**
 * Persistence release — save envelope v5, portable backup v1 and the sequential migration engine.
 *
 * These tests exercise the pure CommonJS modules the Electron main process uses (`electron/save-schema.cjs`,
 * `electron/save-migrations.cjs`) from Node. No Electron, DOM or filesystem writes are involved: the real
 * `content/` is read through `loadContent()` to build the same migration context `world.ts` passes to
 * `parseSave` (authored seed creature, scene tiles, tile unlocks, capacities), and the real TypeScript
 * `parseSave` is the oracle for legacy v1/v2/v3 payload shape. The save-store plausibility guard is injected as
 * `isPayloadValid`, exactly like the shell does; `save-schema.cjs` never requires `save-store.cjs`.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import { newSave, parseSave } from '../src/core/economy.ts';
import { variantRarity } from '../src/core/families.ts';
import { loadContent } from './helpers.ts';

const require = createRequire(import.meta.url);
const schema = require('../electron/save-schema.cjs') as any;
const migrations = require('../electron/save-migrations.cjs') as any;
const { isPlausibleSave } = require('../electron/save-store.cjs') as { isPlausibleSave: (raw: unknown) => boolean };

afterEach(() => {
  vi.restoreAllMocks();
});

// ───────────────────────────────────────────── fixtures & helpers

const NOW = '2026-12-18T12:00:00.000Z';
const LATER = '2026-12-18T12:05:00.000Z';
const PLAYER_A = 'pl_0123456789abcdef01234567';
const PLAYER_B = 'pl_fedcba9876543210fedcba98';
const HEX_A = 'ab'.repeat(12);
const HEX_B = 'cd'.repeat(12);
const bytesA = (n: number) => Buffer.from('ab'.repeat(n), 'hex');
const bytesB = (n: number) => Buffer.from('cd'.repeat(n), 'hex');

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as Record<string, unknown>)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

function frozenCopy<T>(value: T): { frozen: T; before: T } {
  const before = structuredClone(value);
  const frozen = deepFreeze(structuredClone(value));
  return { frozen, before };
}

const content = loadContent();
const seed = content.scene.creatures[0];
const seedCreature = {
  id: seed.id,
  species: seed.species,
  variant: seed.variant,
  rarity: variantRarity(content, seed.species, seed.variant),
  name: seed.name,
  spawnTile: seed.spawnTile,
};
/** The same world-derived context `bootSave` in src/world/world.ts hands to `parseSave`. */
const realLegacy = {
  seedCreature,
  sceneTiles: content.scene.tiles,
  tileUnlocks: content.economy.tileUnlocks,
  capacities: content.collection.capacities,
} as any;

function makeCtx(overrides: Record<string, unknown> = {}) {
  return {
    gameVersion: '0.2.0-qa',
    contentVersion: 'content-test-hash',
    nowIso: NOW,
    randomBytes: bytesA,
    isPayloadValid: isPlausibleSave,
    legacy: realLegacy,
    ...overrides,
  } as any;
}

function expectSameAsTs(raw: any, ctx: any = makeCtx()): { res: any; ts: any } {
  const ts = parseSave(structuredClone(raw), ctx.legacy);
  expect(ts, 'TypeScript parseSave must accept the fixture').not.toBeNull();
  const res = migrations.migrateRawSave(raw, ctx);
  expect(res.ok, res.error).toBe(true);
  expect(res.payload).toEqual(ts);
  // The same guarantee after a JSON round-trip: the envelope payload is plain, serializable data.
  expect(JSON.parse(JSON.stringify(res.payload))).toEqual(JSON.parse(JSON.stringify(ts)));
  return { res, ts };
}

function v1Raw(overrides: Record<string, unknown> = {}) {
  return {
    version: 1,
    points: 7,
    lifetime: 7,
    lastSeen: 1_699_999_900_000,
    unlocks: ['object:bush_round:berry'],
    creatures: [],
    legacyNote: { preserved: ['v1', 1] },
    ...overrides,
  } as any;
}

function v2Raw(overrides: Record<string, unknown> = {}) {
  return {
    version: 2,
    points: 123.5,
    lifetime: 900,
    lastSeen: 1_699_999_600_000,
    unlocks: ['object:bush_round:berry', 'tile:expand_pond'],
    creatures: [
      { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest', isNew: false, strayCreatureField: 'strip me' },
      { id: 'curlet-2', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Bean', spawnTile: '', active: false, skinId: 'smuggled-skin' },
      { id: 'pipkin-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'Celes', spawnTile: '' },
      { id: 'curlet-3', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Moss', spawnTile: 'meadow_west', isNew: true },
      { id: 'curlet-4', species: 'curlet', variant: 'CUR-002', rarity: 'common', name: 'Clover', spawnTile: '' },
    ],
    onboarding: 'spend',
    incubator: {
      slots: 2,
      eggs: [
        { slot: 0, eggId: 'meadow_egg', boughtAt: 1_699_999_990_000, hatchMs: 60_000, strayEggField: 'strip me' },
        { slot: 1, eggId: 'creature_egg', boughtAt: 1_699_999_999_000, hatchMs: 120_000, fixed: { species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: false, strayFixedField: 'strip me' } },
      ],
    },
    placedTiles: [
      { unlockId: 'expand_meadow', id: 'shop-tile-1', type: 'meadow', col: 0, row: 2, level: 0, strayPlacedField: 'strip me' },
      { unlockId: 'expand_pond', id: 'shop-tile-2', type: 'pond', col: 2, row: 2, level: 0 },
    ],
    unplacedTiles: ['expand_path', 'unknown_tile_id'],
    objectVariants: { 'meadow_west:ne': 'berry', 't1:0': 'classic' },
    recolored: ['curlet-1'],
    settings: { quality: 'balanced', frameCap: '60', sound: false, clickThrough: true, alwaysOnTop: false, straySettingField: 'strip me' },
    legacyNote: { preserved: ['v2', 2] },
    ...overrides,
  } as any;
}

function v3Raw(overrides: Record<string, unknown> = {}) {
  return {
    version: 3,
    points: 321.25,
    lifetime: 640,
    lastSeen: 1_700_000_000_000,
    unlocks: ['object:bush_round:berry', 'tile:expand_path'],
    creatures: [
      { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest', isNew: false, active: true, skinId: null, strayCreatureField: 'strip me' },
      { id: 'pipkin-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'Celes', spawnTile: '', active: false, skinId: 'skin-1' },
      { id: 'curlet-2', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Bean', spawnTile: '' },
    ],
    onboarding: 'done',
    incubator: {
      slots: 2,
      eggs: [
        {
          slot: 0,
          eggId: 'meadow_egg',
          boughtAt: 1_699_999_990_000,
          hatchMs: 60_000,
          strayEggField: true,
          fixed: { species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: true, strayFixedField: 'strip me' },
        },
      ],
    },
    collection: {
      tier: 1,
      slots: 12,
      tiles: [
        { id: 'meadow_west', defId: 'starter:meadow', type: 'meadow', rarity: 'common', starter: true, origin: { col: 0, row: 0, level: 0, rot: 0, strayOriginField: 1 }, placed: { col: 0, row: 0, level: 0, strayPlacedField: 1 }, strayTileField: 1 },
        { id: 'shop-tile-1', defId: 'shop:expand_meadow', type: 'meadow', rarity: 'common', starter: false, placed: { col: 1, row: 2, level: 0 } },
        { id: 'expand_path', defId: 'shop:expand_path', type: 'path_straight', rarity: 'common', starter: false, placed: null },
      ],
      objects: [
        { id: 'obj-1', defId: 'object:bush_round', object: 'bush_round', variant: 'berry', rarity: 'common', placedAt: 'meadow_west:ne', strayObjectField: 1 },
        { id: 'obj-2', defId: 'object:stepping_stones', object: 'stepping_stones', variant: 'cream', rarity: 'common', placedAt: null },
      ],
      skins: [
        { id: 'skin-1', defId: 'skin:curlet:peach', rarity: 'common', equippedTo: 'pipkin-1', straySkinField: 1 },
        { id: 'skin-2', defId: 'skin:curlet:peach', rarity: 'common', equippedTo: null },
      ],
    },
    objectVariants: { 'meadow_west:ne': 'berry' },
    recolored: ['curlet-1'],
    settings: { quality: 'high', frameCap: '30', sound: true, clickThrough: false, alwaysOnTop: true, straySettingField: 1 },
    legacyNote: { preserved: ['v3', 3] },
    ...overrides,
  } as any;
}

function v4Raw(overrides: Record<string, unknown> = {}) {
  return {
    ...v3Raw(),
    version: 4,
    points: 512.5,
    lifetime: 2048,
    transactions: {
      nextSeq: 10,
      receipts: [
        { opId: 'op-buy-1', kind: 'buy', fingerprint: 'buy:["egg:meadow_egg"]', result: { ok: true }, at: 1_700_000_000_100, seq: 8, strayReceiptField: 'strip me' },
        { opId: 'op-hatch-2', kind: 'hatch', fingerprint: 'hatch:["curlet-1"]', result: { ok: false, reason: 'busy' }, at: 1_700_000_000_200, seq: 9, detail: '{"reason":"busy"}' },
      ],
    },
    gacha: {
      schemaVersion: 1,
      stardust: 15,
      tickets: { creature: 2 },
      counters: { creature: { epic: 3, legendary: 7 } },
      history: [{ seq: 1, at: 1_700_000_000_000, machineId: 'creature', poolId: 'default', rarity: 'common', rewardId: 'curlet', duplicate: false, stardustReturned: 0, ticketUsed: false, dewDelta: -120, guarantee: null }],
      nextSeq: 1,
    },
    presentation: 'companion',
    autoSnapshots: true,
    ...overrides,
  } as any;
}

/** A v5 envelope built through the public builder. */
function makeEnvelope(payloadOverrides: Record<string, unknown> = {}, inputOverrides: Record<string, unknown> = {}) {
  const payload: any = { ...newSave(1_700_000_000_000), ...payloadOverrides };
  return schema.buildEnvelope({
    payload,
    meta: { gameVersion: '0.2.0-qa', contentVersion: 'content-test-hash' },
    previous: null,
    nowIso: NOW,
    randomBytes: bytesA,
    ...inputOverrides,
  });
}

const validEnvelope = () => makeEnvelope({ points: 120, lifetime: 300 });

/** A registry extending the production chain with two test-only envelope migrations. */
const v5to6 = {
  from: 5,
  to: 6,
  name: 'v005-v006',
  description: 'test-only: attach a futureSix note',
  migrate: (env: any) => ({ ...env, saveSchemaVersion: 6, payload: { ...env.payload, futureSix: { added: true, tags: ['x'] } } }),
};
const v6to7 = {
  from: 6,
  to: 7,
  name: 'v006-v007',
  description: 'test-only: opt into auto snapshots',
  migrate: (env: any) => ({ ...env, saveSchemaVersion: 7, payload: { ...env.payload, autoSnapshots: true } }),
};
const customRegistry = [...migrations.MIGRATIONS, v5to6, v6to7];
const stepMeta = (step: any) => ({ from: step.from, to: step.to, name: step.name });

// ───────────────────────────────────────────── constants & schema shape

describe('save schema constants', () => {
  it('declares envelope v5, the portable backup v1 container and bounded metadata limits', () => {
    expect(schema.SAVE_SCHEMA_VERSION).toBe(5);
    expect(schema.FIRST_ENVELOPE_SCHEMA_VERSION).toBe(5);
    expect(schema.LEGACY_MAX_VERSION).toBe(4);
    expect(schema.SAVE_FORMAT).toBe('dioramates.save');
    expect(schema.PORTABLE_BACKUP_FORMAT).toBe('dioramates-backup');
    expect(schema.PORTABLE_BACKUP_VERSION).toBe(1);
    expect(schema.METADATA_LIMITS).toMatchObject({ gameVersion: 64, contentVersion: 96, playerId: 64 });
    expect(schema.PLAYER_ID_PATTERN.test(PLAYER_A)).toBe(true);
    expect(schema.ENVELOPE_KEYS).toEqual(['format', 'saveSchemaVersion', 'gameVersion', 'contentVersion', 'playerId', 'createdAt', 'updatedAt', 'revision', 'payload']);
    expect(schema.PORTABLE_BACKUP_KEYS).toEqual(['format', 'backupVersion', 'exportedAt', 'appVersion', 'envelope']);
    expect(Object.isFrozen(schema.METADATA_LIMITS)).toBe(true);
    expect(Object.isFrozen(schema.ENVELOPE_KEYS)).toBe(true);
    expect(migrations.SAVE_SCHEMA_VERSION).toBe(5);
  });
});

// ───────────────────────────────────────────── envelope build / validate / revision

describe('buildEnvelope — identity, revision and metadata', () => {
  it('builds a fresh v5 envelope: deterministic player id, revision 1, createdAt = updatedAt = injected now, cloned payload', () => {
    const payload: any = { ...newSave(1_700_000_000_000), points: 120, lifetime: 300 };
    const before = structuredClone(payload);
    const env = schema.buildEnvelope({
      payload,
      meta: { gameVersion: '0.2.0-qa', contentVersion: 'content-hash-1' },
      previous: null,
      nowIso: NOW,
      randomBytes: bytesA,
    });
    expect(env).toEqual({
      format: 'dioramates.save',
      saveSchemaVersion: 5,
      gameVersion: '0.2.0-qa',
      contentVersion: 'content-hash-1',
      playerId: `pl_${HEX_A}`,
      createdAt: NOW,
      updatedAt: NOW,
      revision: 1,
      payload,
    });
    expect(Object.keys(env)).toEqual(schema.ENVELOPE_KEYS);
    expect(env.payload).not.toBe(payload); // defensive clone
    expect(payload).toEqual(before); // inputs never mutated
    // No aliasing: mutating either side does not affect the other.
    payload.points = 999_999;
    expect(env.payload.points).toBe(120);
    env.payload.lifetime = 1;
    expect(payload.lifetime).toBe(300);
    expect(schema.detectSaveKind(env)).toBe('envelope');
    expect(schema.validateEnvelope(env, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: true });
  });

  it('generates pl_<24 lowercase hex> from injected entropy in every accepted form (Buffer, Uint8Array, byte array, hex string)', () => {
    const base = { payload: newSave(0), meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: null, nowIso: NOW };
    expect(schema.buildEnvelope({ ...base, randomBytes: bytesA }).playerId).toBe(`pl_${HEX_A}`);
    expect(schema.buildEnvelope({ ...base, randomBytes: (n: number) => new Uint8Array(n).fill(0x0f) }).playerId).toBe(`pl_${'0f'.repeat(12)}`);
    expect(schema.buildEnvelope({ ...base, randomBytes: (n: number) => Array.from({ length: n }, (_, i) => i) }).playerId).toBe('pl_000102030405060708090a0b');
    expect(schema.buildEnvelope({ ...base, randomBytes: () => HEX_B.toUpperCase() }).playerId).toBe(`pl_${HEX_B}`);
    // Different entropy → different stable ids; same entropy → identical id.
    const a1 = schema.buildEnvelope({ ...base, randomBytes: bytesA });
    const a2 = schema.buildEnvelope({ ...base, randomBytes: bytesA });
    const b = schema.buildEnvelope({ ...base, randomBytes: bytesB });
    expect(a1.playerId).toBe(a2.playerId);
    expect(a1.playerId).not.toBe(b.playerId);
    expect(a1.playerId).toMatch(/^pl_[0-9a-f]{24}$/);
  });

  it('uses an explicit playerId on a fresh save and never calls randomBytes for it', () => {
    const env = makeEnvelope({}, { playerId: PLAYER_A, randomBytes: () => { throw new Error('entropy must not be requested'); } });
    expect(env.playerId).toBe(PLAYER_A);
    expect(env.revision).toBe(1);
    expect(env.createdAt).toBe(NOW);
  });

  it('increments revision on each write and preserves playerId/createdAt from a previous envelope while updating versions and updatedAt', () => {
    const first = validEnvelope();
    const second = schema.buildEnvelope({
      payload: { ...first.payload, points: 121 },
      meta: { gameVersion: '0.2.1', contentVersion: 'content-hash-2' },
      previous: first,
      nowIso: LATER,
    });
    expect(second.revision).toBe(2);
    expect(second.playerId).toBe(first.playerId);
    expect(second.createdAt).toBe(NOW);
    expect(second.updatedAt).toBe(LATER);
    expect(second.gameVersion).toBe('0.2.1');
    expect(second.contentVersion).toBe('content-hash-2');
    expect(second.payload.points).toBe(121);
    expect(first.revision).toBe(1); // previous untouched
    expect(first.payload.points).toBe(120);
    expect(first.updatedAt).toBe(NOW);
    // A write that changes nothing still advances revision; revision is independent from payload content.
    const third = schema.buildEnvelope({
      payload: second.payload,
      meta: { gameVersion: '0.2.1', contentVersion: 'content-hash-2' },
      previous: second,
      nowIso: LATER,
    });
    expect(third.revision).toBe(3);
    expect(third.payload).toEqual(second.payload);
    expect(third.playerId).toBe(first.playerId);
    expect(third.createdAt).toBe(NOW);
    expect(schema.nextRevision(first)).toBe(2);
    expect(schema.nextRevision(second)).toBe(3);
    expect(schema.nextRevision(null)).toBe(1);
    expect(schema.nextRevision(undefined)).toBe(1);
    expect(schema.nextRevision({ revision: 0 })).toBe(1);
    expect(schema.nextRevision({ revision: 41 })).toBe(42);
  });

  it('accepts a previous metadata record (validateEnvelope().meta / {playerId, createdAt, revision}) exactly like a full envelope', () => {
    const first = validEnvelope();
    const validated = schema.validateEnvelope(first, { isPayloadValid: isPlausibleSave });
    expect(validated.ok).toBe(true);
    expect(validated.meta).toEqual(schema.envelopeMeta(first));
    expect(Object.keys(validated.meta)).toEqual(['format', 'saveSchemaVersion', 'gameVersion', 'contentVersion', 'playerId', 'createdAt', 'updatedAt', 'revision']);

    const fromMeta = schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '0.2.1', contentVersion: 'c2' }, previous: validated.meta, nowIso: LATER });
    expect(fromMeta).toMatchObject({ playerId: first.playerId, createdAt: NOW, updatedAt: LATER, revision: 2, gameVersion: '0.2.1', contentVersion: 'c2' });

    const identity = { playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', revision: 41 };
    const fromIdentity = schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '0.2.1', contentVersion: 'c2' }, previous: identity, nowIso: LATER });
    expect(fromIdentity).toMatchObject({ playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', updatedAt: LATER, revision: 42 });
    // A partial identity still works: missing fields fall back to explicit id/generated id and nowIso.
    expect(schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: { revision: 6 }, nowIso: NOW, randomBytes: bytesB })).toMatchObject({ playerId: `pl_${HEX_B}`, createdAt: NOW, revision: 7 });
    // revision 0 is a legal non-negative base → first write revision 1.
    expect(schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: { playerId: PLAYER_A, createdAt: NOW, revision: 0 }, nowIso: NOW }).revision).toBe(1);
  });

  it('tracks gameVersion and contentVersion independently from the save schema version, revision and payload', () => {
    const first = makeEnvelope({ points: 5 }, { meta: { gameVersion: '0.2.0', contentVersion: 'sha256:aaa' } });
    expect(first).toMatchObject({ saveSchemaVersion: 5, gameVersion: '0.2.0', contentVersion: 'sha256:aaa', revision: 1 });
    const second = schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '0.2.1-beta.1', contentVersion: 'sha256:bbb' }, previous: first, nowIso: LATER });
    expect(second).toMatchObject({ saveSchemaVersion: 5, gameVersion: '0.2.1-beta.1', contentVersion: 'sha256:bbb', revision: 2, createdAt: NOW, updatedAt: LATER });
    // Same app/content versions on the next write: only revision and updatedAt advance.
    const third = schema.buildEnvelope({ payload: first.payload, meta: { gameVersion: '0.2.1-beta.1', contentVersion: 'sha256:bbb' }, previous: second, nowIso: '2026-12-18T12:10:00.000Z' });
    expect(third).toMatchObject({ saveSchemaVersion: 5, gameVersion: '0.2.1-beta.1', contentVersion: 'sha256:bbb', revision: 3, createdAt: NOW, updatedAt: '2026-12-18T12:10:00.000Z' });
    expect(third.payload).toEqual(first.payload);
    // App/content version strings never influence save-schema classification or validation.
    expect(schema.validateEnvelope(second, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    expect(schema.detectSaveKind({ ...second, gameVersion: '99.0.0', contentVersion: 'x'.repeat(96) })).toBe('envelope');
    expect(schema.detectSaveKind({ ...first.payload, gameVersion: '99.0.0' })).toBe('legacy'); // stray app version on a legacy save is just passthrough
  });

  it('refuses to change identity or continue a newer/foreign envelope, and validates all builder inputs', () => {
    const first = validEnvelope();
    const payload = first.payload;
    const meta = { gameVersion: '0.2.0-qa', contentVersion: 'c' };
    const build = (over: Record<string, unknown> = {}) => () => schema.buildEnvelope({ payload, meta, previous: null, nowIso: NOW, randomBytes: bytesA, ...over });
    expect(build({ payload: null })).toThrow(/payload/);
    expect(build({ payload: [] })).toThrow(/payload/);
    expect(build({ payload: 'x' })).toThrow(/payload/);
    expect(build({ meta: null })).toThrow(/meta/);
    expect(build({ meta: { gameVersion: '', contentVersion: 'c' } })).toThrow(/gameVersion/);
    expect(build({ meta: { gameVersion: '   ', contentVersion: 'c' } })).toThrow(/gameVersion/);
    expect(build({ meta: { gameVersion: 'x'.repeat(65), contentVersion: 'c' } })).toThrow(/gameVersion/);
    expect(build({ meta: { gameVersion: 'v1\nv2', contentVersion: 'c' } })).toThrow(/gameVersion/);
    expect(build({ meta: { gameVersion: '1.0.0', contentVersion: '' } })).toThrow(/contentVersion/);
    expect(build({ meta: { gameVersion: '1.0.0', contentVersion: 'x'.repeat(97) } })).toThrow(/contentVersion/);
    expect(build({ nowIso: 'not-a-timestamp' })).toThrow(/nowIso/);
    expect(build({ nowIso: '2026-02-30T00:00:00Z' })).toThrow(/nowIso/);
    expect(build({ nowIso: 1_700_000_000_000 })).toThrow(/nowIso/);
    expect(build({ playerId: 'bob' })).toThrow(/playerId/);
    expect(build({ playerId: PLAYER_A.toUpperCase() })).toThrow(/playerId/);
    expect(build({ playerId: `pl_${'a'.repeat(23)}` })).toThrow(/playerId/);
    expect(build({ previous: 'nope' })).toThrow(/previous/);
    expect(build({ previous: { playerId: PLAYER_A, createdAt: NOW } })).toThrow(/previous\.revision/);
    expect(build({ previous: { playerId: PLAYER_A, createdAt: NOW, revision: -1 } })).toThrow(/previous\.revision/);
    expect(build({ previous: { playerId: PLAYER_A, createdAt: NOW, revision: 1.5 } })).toThrow(/previous\.revision/);
    expect(build({ previous: { playerId: 'bad', createdAt: NOW, revision: 1 } })).toThrow(/previous\.playerId/);
    expect(build({ previous: { playerId: PLAYER_A, createdAt: 'bad', revision: 1 } })).toThrow(/previous\.createdAt/);
    expect(build({ previous: { ...first, playerId: PLAYER_A }, playerId: PLAYER_B })).toThrow(/cannot change/);
    const wrongIdentity = schema.buildEnvelope({ payload, meta, previous: { playerId: PLAYER_B, createdAt: NOW, revision: 1 }, nowIso: LATER });
    expect(wrongIdentity.playerId).toBe(PLAYER_B); // without an explicit playerId the previous identity wins
    expect(build({ previous: { ...first, format: 'dioramates-backup' } })).toThrow(/previous\.format/);
    expect(build({ previous: { ...first, saveSchemaVersion: 6 } })).toThrow(/newer save schema v6/);
    expect(build({ previous: { ...first, saveSchemaVersion: 4 } })).toThrow(/previous\.saveSchemaVersion/);
    expect(build({ previous: { playerId: PLAYER_A, createdAt: NOW, revision: Number.MAX_SAFE_INTEGER } })).toThrow(/revision would exceed/);
    expect(build({ randomBytes: 42 })).toThrow(/randomBytes/);
    expect(build({ randomBytes: () => Buffer.alloc(11) })).toThrow(/at least 12 bytes/);
    expect(build({ randomBytes: () => 'xyz' })).toThrow(/hex/);
    expect(build({ randomBytes: () => 123 })).toThrow(/must return/);
    expect(build({ isPayloadValid: () => false })).toThrow(/failed isPayloadValid/);
    expect(build({ isPayloadValid: () => { throw new Error('validator exploded'); } })).toThrow(/validator exploded/);
    expect(build({ isPayloadValid: 'nope' })).toThrow(/isPayloadValid/);
    // A truthy non-boolean validator result is not acceptance.
    expect(build({ isPayloadValid: () => 1 })).toThrow(/failed isPayloadValid/);
    expect(build({ isPayloadValid: (p: any) => p.version === 4 && p.points === 120 })).not.toThrow();
    // Non-JSON-safe payloads are refused instead of being silently coerced.
    expect(build({ payload: { ...payload, weird: Number.NaN } })).toThrow(/JSON-safe/);
    expect(build({ payload: { ...payload, weird: Number.POSITIVE_INFINITY } })).toThrow(/JSON-safe/);
    expect(build({ payload: { ...payload, weird: 10n } })).toThrow(/JSON-safe/);
    expect(build({ payload: { ...payload, when: new Date() } })).toThrow(/JSON-safe/);
    const cyclic: any = { ...payload };
    cyclic.self = cyclic;
    expect(build({ payload: cyclic })).toThrow(/cyclic/);
    expect(() => schema.buildEnvelope(null)).toThrow(/options/);
    expect(() => schema.buildEnvelope('x')).toThrow(/options/);
  });

  it('drops undefined object properties / undefined array holes in payloads like JSON would, while keeping __proto__ as an own data key only', () => {
    const env = schema.buildEnvelope({
      payload: { version: 4, list: [1, undefined, 3], kept: 'yes', dropped: undefined },
      meta: { gameVersion: '1.0.0', contentVersion: 'c' },
      previous: null,
      nowIso: NOW,
      randomBytes: bytesA,
    });
    expect(env.payload).toEqual({ version: 4, list: [1, null, 3], kept: 'yes' });
    expect('dropped' in env.payload).toBe(false);
    const raw = JSON.parse('{"version":4,"__proto__":{"polluted":true},"ok":1}');
    const built = schema.buildEnvelope({ payload: raw, meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: null, nowIso: NOW, randomBytes: bytesA });
    expect(Object.prototype.hasOwnProperty.call(built.payload, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(built.payload)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect(built.payload.polluted).toBeUndefined();
  });
});

describe('validateEnvelope — accepting valid envelopes without mutating the input', () => {
  it('returns cloned envelope/payload plus the metadata summary, and tolerates deeply frozen input', () => {
    const env = validEnvelope();
    const { frozen, before } = frozenCopy(env);
    const res = schema.validateEnvelope(frozen, { isPayloadValid: isPlausibleSave });
    expect(res.ok).toBe(true);
    expect(res.envelope).toEqual(before);
    expect(res.envelope).not.toBe(frozen);
    expect(res.payload).toEqual(before.payload);
    expect(res.payload).toBe(res.envelope.payload);
    expect(res.meta).toEqual(schema.envelopeMeta(before));
    expect(frozen).toEqual(before);
    // Returned data is independent from the input: mutating the result never touches the caller's raw object.
    res.envelope.payload.points = 777_777;
    res.envelope.revision = 999;
    expect(frozen.payload.points).toBe(120);
    expect(frozen.revision).toBe(1);
    // The validated result feeds the next build as `previous.meta` or `previous.envelope`.
    const next = schema.buildEnvelope({ payload: res.payload, meta: { gameVersion: '0.2.0-qa', contentVersion: 'content-test-hash' }, previous: res.meta, nowIso: LATER });
    expect(next.revision).toBe(2);
    expect(next.playerId).toBe(before.playerId);
    expect(next.createdAt).toBe(before.createdAt);
  });

  it('accepts boundary metadata: 64/96-char versions, revision 0 and MAX_SAFE_INTEGER, offset timestamps, leap day', () => {
    const env = validEnvelope();
    const boundary = {
      ...env,
      gameVersion: 'g'.repeat(64),
      contentVersion: 'c'.repeat(96),
      revision: 0,
      createdAt: '2028-02-29T23:59:59.999999+07:00',
      updatedAt: '2026-12-18T12:00:00Z',
      payload: { ...env.payload, revision: 0 },
    };
    expect(schema.validateEnvelope(boundary, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    expect(schema.validateEnvelope({ ...boundary, revision: Number.MAX_SAFE_INTEGER }, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    expect(schema.validateEnvelope(JSON.parse(JSON.stringify(env)), { isPayloadValid: isPlausibleSave }).ok).toBe(true);
  });

  it('supports a parameterized supportedVersion for future-migration tests and still reports newer schemas', () => {
    const env = validEnvelope();
    const v6 = { ...env, saveSchemaVersion: 6 };
    const v8 = { ...env, saveSchemaVersion: 8 };
    expect(schema.validateEnvelope(v6, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 6, supportedVersion: 5 });
    expect(schema.validateEnvelope({ ...env, saveSchemaVersion: 99 }, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 99, supportedVersion: 5 });
    expect(schema.validateEnvelope(v6, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toMatchObject({ ok: true });
    expect(schema.validateEnvelope({ ...env, saveSchemaVersion: 7 }, { isPayloadValid: isPlausibleSave, supportedVersion: 7 }).envelope.saveSchemaVersion).toBe(7);
    expect(schema.validateEnvelope(v6, { isPayloadValid: isPlausibleSave, targetVersion: 7 }).ok).toBe(true);
    expect(schema.validateEnvelope(v8, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 8, supportedVersion: 7 });
    // A bare newer marker is refused as newer before any shape inspection (a future release may change the shape).
    expect(schema.validateEnvelope({ saveSchemaVersion: 99 }, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 99, supportedVersion: 5 });
    // Programmer errors throw: the payload validator is mandatory and version options are bounded.
    expect(() => schema.validateEnvelope(env)).toThrow(/isPayloadValid/);
    expect(() => schema.validateEnvelope(env, {})).toThrow(/isPayloadValid/);
    expect(() => schema.validateEnvelope(env, { isPayloadValid: 'x' })).toThrow(/isPayloadValid/);
    expect(() => schema.validateEnvelope(env, { isPayloadValid: isPlausibleSave, supportedVersion: 4 })).toThrow(/supportedVersion/);
    expect(() => schema.validateEnvelope(env, { isPayloadValid: isPlausibleSave, supportedVersion: '7' })).toThrow(/supportedVersion/);
  });

  it('uses the injected payload validator as the only authority on payload shape (data-URL journal payload and opaque payloads included)', () => {
    const photoPayload: any = {
      version: 4,
      kind: 'not-even-a-classic-v4',
      photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==',
    };
    const acceptPhoto = (p: any) => p.kind === 'not-even-a-classic-v4' && p.photo === photoPayload.photo;
    const env = schema.buildEnvelope({ payload: photoPayload, meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: null, nowIso: NOW, randomBytes: bytesA, isPayloadValid: acceptPhoto });
    const res = schema.validateEnvelope(env, { isPayloadValid: acceptPhoto });
    expect(res.ok).toBe(true);
    expect(res.payload.photo).toBe(photoPayload.photo);
    expect(schema.validateEnvelope(env, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(schema.validateEnvelope(env, { isPayloadValid: () => 1 })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(schema.validateEnvelope(env, { isPayloadValid: () => { throw new Error('nope'); } })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(schema.validateEnvelope(env, { isPayloadValid: () => { throw new Error('nope'); } }).error).toMatch(/validator threw/);
  });
});

describe('validateEnvelope — malformed, oversized and tampered envelopes are rejected', () => {
  const base = () => validEnvelope();
  const withPayload = (payload: any, extra: Record<string, unknown> = {}) => ({ ...base(), payload, ...extra });
  const invalid = (raw: unknown, pattern?: RegExp) => {
    const res = schema.validateEnvelope(raw, { isPayloadValid: isPlausibleSave });
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('invalid');
    expect(typeof res.error).toBe('string');
    if (pattern) expect(res.error).toMatch(pattern);
    expect(res.envelope).toBeUndefined();
    expect(res.payload).toBeUndefined();
    expect(res.meta).toBeUndefined();
    return res;
  };

  it('rejects non-objects and wrong/missing schema markers or format', () => {
    for (const raw of [null, undefined, [], 'save', 42, true]) invalid(raw);
    const env = base();
    const noSchema = { ...env };
    delete noSchema.saveSchemaVersion;
    invalid(noSchema, /saveSchemaVersion/);
    invalid({ ...env, saveSchemaVersion: '5' }, /saveSchemaVersion/);
    invalid({ ...env, saveSchemaVersion: 5.5 }, /saveSchemaVersion/);
    invalid({ ...env, saveSchemaVersion: 0 }, /saveSchemaVersion/);
    invalid({ ...env, saveSchemaVersion: -1 }, /saveSchemaVersion/);
    invalid({ ...env, saveSchemaVersion: 1e20 }, /saveSchemaVersion/);
    const low = invalid({ ...env, saveSchemaVersion: 4 }, /unsupported envelope save schema v4/);
    expect(low.foundVersion).toBe(4);
    invalid({ ...env, format: 'dioramates-backup' }, /format/);
    invalid({ ...env, format: undefined }, /format/);
    const noFormat = { ...env };
    delete noFormat.format;
    invalid(noFormat, /format/);
  });

  it('requires exactly the documented top-level fields — missing or unexpected fields are rejected', () => {
    const env = base();
    for (const key of schema.ENVELOPE_KEYS) {
      const copy = { ...env };
      delete copy[key];
      invalid(copy);
    }
    invalid({ ...env, path: 'C:/Users/someone/save.json' }, /unexpected envelope field/);
    invalid({ ...env, logs: ['x'] }, /unexpected envelope field/);
    invalid({ ...env, settings: { language: 'th-TH' } }, /unexpected envelope field/);
    invalid({ ...env, revisionLabel: 'rev 1' }, /unexpected envelope field/);
  });

  it('rejects malformed, blank, control-character or oversized metadata strings', () => {
    const env = base();
    for (const gameVersion of ['', ' ', '   ', 'x'.repeat(65), 'v1\nv2', 'v1\tv2', 'v1\u0000v2', 5, null, {}, ['0.2.0']]) invalid({ ...env, gameVersion }, /gameVersion/);
    for (const contentVersion of ['', ' ', 'x'.repeat(97), 'abc\ndef', 5, null]) invalid({ ...env, contentVersion }, /contentVersion/);
    for (const playerId of ['', 'bob', 'pl_', `pl_${'a'.repeat(23)}`, `pl_${'a'.repeat(25)}`, `pl_${'A'.repeat(24)}`, `PL_${'a'.repeat(24)}`, `xx_${'a'.repeat(24)}`, `pl_${'g'.repeat(24)}`, 5, null]) invalid({ ...env, playerId }, /playerId/);
  });

  it('rejects invalid ISO timestamps (including rolled-over calendar dates) and accepts offset/fraction forms', () => {
    const env = base();
    const bad = ['', 'not-a-time', '2026-12-18', '2026-12-18 12:00:00Z', '2026-12-18T12:00:00', '2026-02-30T00:00:00Z', '2026-02-31T00:00:00Z', '2027-02-29T00:00:00.000Z', '2026-13-01T00:00:00Z', '2026-00-10T00:00:00Z', '2026-12-00T00:00:00Z', '2026-12-18T24:00:00Z', '2026-12-18T12:60:00Z', '2026-12-18T12:00:60Z', '2026-12-18T12:00:00+25:00', '2026-12-18T12:00:00+07:60', ' 2026-12-18T12:00:00Z', '2026-12-18T12:00:00Z ', 1_700_000_000_000, null, new Date(NOW)];
    for (const createdAt of bad) invalid({ ...env, createdAt }, /createdAt/);
    for (const updatedAt of bad) invalid({ ...env, updatedAt }, /updatedAt/);
    for (const ok of ['2026-12-18T12:00:00Z', '2026-12-18T12:00:00.5Z', '2026-12-18T12:00:00.123456789Z', '2026-12-18T19:00:00+07:00', '2026-12-17T23:30:00-05:30', '2028-02-29T00:00:00.000Z']) {
      expect(schema.validateEnvelope({ ...env, updatedAt: ok }, { isPayloadValid: isPlausibleSave }).ok, ok).toBe(true);
    }
  });

  it('rejects invalid revisions and non-object payloads', () => {
    const env = base();
    for (const revision of [-1, 1.5, '1', null, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, {}, [1]]) invalid({ ...env, revision }, /revision/);
    for (const payload of [null, undefined, [], 'save', 42, true]) invalid({ ...env, payload });
  });

  it('rejects payloads the injected validator refuses, without throwing or echoing untrusted internals', () => {
    const env = base();
    const res = invalid(withPayload({ ...env.payload, points: 'lots' }), /payload/);
    expect(res.foundVersion).toBe(5);
    invalid(withPayload({ ...env.payload, collection: { tier: 0, tiles: 'nope' } }), /payload/);
    invalid({ ...env, payload: { ...env.payload, transactions: { nextSeq: 0, receipts: 'bad' } } }, /payload/);
    const throwing = schema.validateEnvelope(withPayload({ ...env.payload, weird: Number.NaN }), { isPayloadValid: isPlausibleSave });
    expect(throwing).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('rejects envelopes whose data is not JSON-safe (cyclic / non-finite / non-plain), even when optional unknown fields carry it', () => {
    const env = base();
    const cyclic: any = { ...env, payload: { ...env.payload } };
    cyclic.payload.self = cyclic.payload;
    invalid(cyclic, /JSON-safe/);
    invalid({ ...env, payload: { ...env.payload, extra: Number.NaN } }, /JSON-safe/);
    invalid({ ...env, payload: { ...env.payload, extra: Number.POSITIVE_INFINITY } }, /JSON-safe/);
    invalid({ ...env, payload: { ...env.payload, extra: 10n } }, /JSON-safe/);
    invalid({ ...env, payload: { ...env.payload, extra: new Date(NOW) } }, /JSON-safe/);
    // Invalid data never throws for bad builders either: validation only throws for a missing validator/options.
    expect(() => schema.validateEnvelope(cyclic, { isPayloadValid: isPlausibleSave })).not.toThrow();
  });
});

// ───────────────────────────────────────────── classification & load guard

describe('detectSaveKind / classifySave — legacy, envelope, future-envelope and invalid are distinct', () => {
  const env = validEnvelope();
  it('classifies bare legacy v1..v4, envelopes and newer envelopes precisely', () => {
    expect(schema.detectSaveKind(v1Raw())).toBe('legacy');
    expect(schema.detectSaveKind(v2Raw())).toBe('legacy');
    expect(schema.detectSaveKind(v3Raw())).toBe('legacy');
    expect(schema.detectSaveKind(v4Raw())).toBe('legacy');
    expect(schema.detectSaveKind(env)).toBe('envelope');
    expect(schema.detectSaveKind({ ...env, saveSchemaVersion: 6 })).toBe('future-envelope');
    expect(schema.detectSaveKind({ ...env, saveSchemaVersion: 99 })).toBe('future-envelope');
    expect(schema.classifySave(v2Raw())).toEqual({ kind: 'legacy', version: 2, error: null });
    expect(schema.classifySave(env)).toEqual({ kind: 'envelope', version: 5, error: null });
    expect(schema.classifySave({ ...env, saveSchemaVersion: 6 })).toEqual({ kind: 'future-envelope', version: 6, error: null });
    // A bare unknown version is NEVER future: only the envelope's saveSchemaVersion marker can say "newer".
    for (const raw of [{ version: 99 }, { version: 5 }, { version: 0 }, { version: -3 }, { version: 2.5 }, { version: '2' }, { version: 1e20 }, { version: true }, { version: null }]) {
      expect(schema.detectSaveKind(raw), JSON.stringify(raw)).toBe('invalid');
    }
    expect(schema.classifySave({ version: 99 })).toMatchObject({ kind: 'invalid', version: 99 });
    expect(schema.classifySave({ version: 0 })).toMatchObject({ kind: 'invalid', version: 0 });
    expect(schema.classifySave({ version: '2' })).toMatchObject({ kind: 'invalid', version: null });
    // Envelope-like markers with bad/foreign values are invalid, not legacy, even if a bare `version` is present.
    for (const raw of [
      null, undefined, [], 'v2', 2, true,
      { format: 'dioramates.save', version: 2 },
      { format: 'dioramates-backup', version: 1 },
      { format: 'foreign', saveSchemaVersion: 5 },
      { format: 'dioramates.save', saveSchemaVersion: 4 },
      { format: 'dioramates.save', saveSchemaVersion: '5' },
      { format: 'dioramates.save', saveSchemaVersion: 5.5 },
      { saveSchemaVersion: 0 },
      { version: 2, saveSchemaVersion: '5' },
    ]) {
      expect(schema.detectSaveKind(raw), JSON.stringify(raw)).toBe('invalid');
    }
    // A future schema marker alone is recognized as future even without the current format (future formats may change).
    expect(schema.detectSaveKind({ saveSchemaVersion: 99 })).toBe('future-envelope');
    expect(schema.detectSaveKind({ format: 'dioramates.save.v6', saveSchemaVersion: 6 })).toBe('future-envelope');
    // Envelope families with valid markers classify as envelope; shape validation is validateEnvelope's job.
    expect(schema.detectSaveKind({ format: 'dioramates.save', saveSchemaVersion: 5 })).toBe('envelope');
    expect(schema.detectSaveKind({ saveSchemaVersion: 5 })).toBe('envelope');
    expect(schema.classifySave({ saveSchemaVersion: 4 })).toMatchObject({ kind: 'invalid', version: 4 });
  });

  it('honours a parameterized reference version so custom target registries can treat v6 as a known envelope', () => {
    const env = validEnvelope();
    const v6 = { ...env, saveSchemaVersion: 6 };
    const v8 = { ...env, saveSchemaVersion: 8 };
    expect(schema.detectSaveKind(v6)).toBe('future-envelope');
    expect(schema.detectSaveKind(v6, { currentVersion: 7 })).toBe('envelope');
    expect(schema.detectSaveKind({ ...env, saveSchemaVersion: 7 }, { currentVersion: 7 })).toBe('envelope');
    expect(schema.detectSaveKind(v8, { currentVersion: 7 })).toBe('future-envelope');
    expect(schema.detectSaveKind(v6, { supportedVersion: 7 })).toBe('envelope');
    expect(schema.detectSaveKind(v6, { targetVersion: 7 })).toBe('envelope');
    expect(() => schema.detectSaveKind(env, { currentVersion: 4 })).toThrow(/currentVersion/);
    expect(() => schema.detectSaveKind(env, { currentVersion: '7' })).toThrow(/currentVersion/);
    expect(() => schema.detectSaveKind(env, 'opts')).toThrow(/options/);
  });
});

describe('isLoadableSave — SaveStore load-guard helper', () => {
  const env = validEnvelope();
  it('is true for valid envelopes of any non-future schema plus recognizable future envelopes, and false for legacy/invalid data', () => {
    const opts = { isPayloadValid: isPlausibleSave };
    expect(schema.isLoadableSave(env, opts)).toBe(true);
    expect(schema.isLoadableSave(JSON.parse(JSON.stringify(env)), opts)).toBe(true);
    expect(schema.isLoadableSave({ ...env, saveSchemaVersion: 6 }, opts)).toBe(true);
    expect(schema.isLoadableSave({ ...env, saveSchemaVersion: 99 }, opts)).toBe(true);
    expect(schema.isLoadableSave({ saveSchemaVersion: 99 }, opts)).toBe(true); // future marker: load untouched, then refuse
    expect(schema.isLoadableSave({ ...env, saveSchemaVersion: 6 }, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toBe(true);
    expect(schema.isLoadableSave({ ...env, saveSchemaVersion: 7 }, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toBe(true);
    // Legacy v1..v4 are validated separately with isPlausibleSave, never by isLoadableSave.
    for (const raw of [v1Raw(), v2Raw(), v3Raw(), v4Raw()]) {
      expect(isPlausibleSave(raw)).toBe(true);
      expect(schema.isLoadableSave(raw, opts)).toBe(false);
    }
    // Invalid data, malformed envelopes, foreign formats and bare unknown versions are never loadable.
    for (const raw of [null, undefined, [], 'env', 7, { version: 99 }, { version: 5 }, { format: 'dioramates-backup', backupVersion: 1 }, { format: 'foreign', saveSchemaVersion: 5 }, { ...env, saveSchemaVersion: 4 }, { ...env, revision: -1 }, { ...env, playerId: 'nope' }, { ...env, format: undefined }]) {
      expect(isPlausibleSave(raw), JSON.stringify(raw)).toBe(false);
      expect(schema.isLoadableSave(raw, opts), JSON.stringify(raw)).toBe(false);
    }
    // A current envelope whose payload the injected validator refuses is not loadable.
    expect(schema.isLoadableSave({ ...env, payload: { ...env.payload, points: 'bad' } }, opts)).toBe(false);
    // Combined guard the shell can pass to SaveStore: valid legacy OR envelope/future. Bare version 99 is rejected.
    const loadable = (raw: unknown) => isPlausibleSave(raw) || schema.isLoadableSave(raw, { isPayloadValid: isPlausibleSave });
    expect(loadable(v1Raw())).toBe(true);
    expect(loadable(v4Raw())).toBe(true);
    expect(loadable(env)).toBe(true);
    expect(loadable({ ...env, saveSchemaVersion: 6 })).toBe(true);
    expect(loadable({ version: 99 })).toBe(false);
    expect(loadable({ ...env, payload: { ...env.payload, points: 'bad' } })).toBe(false);
    expect(loadable('garbage')).toBe(false);
    // A future envelope is recognized without needing a payload validator; a current one requires it.
    expect(schema.isLoadableSave({ ...env, saveSchemaVersion: 6 }, {})).toBe(true);
    expect(() => schema.isLoadableSave(env, {})).toThrow(/isPayloadValid/);
  });
});

// ───────────────────────────────────────────── built-in legacy migrations (TypeScript parseSave parity)

describe('legacy migrations v1..v4 → envelope v5 — parity with TypeScript parseSave', () => {
  it('v1 with an empty roster seeds the authored scene creature, sets onboarding done, empty incubator/board/settings and preserves points/unlocks/unknown root fields', () => {
    const raw = v1Raw();
    const { frozen, before } = frozenCopy(raw);
    const { res } = expectSameAsTs(frozen, makeCtx());
    expect(frozen).toEqual(before); // frozen input proves nothing mutated
    expect(res.ok).toBe(true);
    expect(res.migrated).toBe(true);
    expect(res.kind).toBe('legacy');
    expect(res.fromVersion).toBe(1);
    expect(res.toVersion).toBe(5);
    expect(res.originalVersion).toBe(1);
    expect(res.steps).toEqual([
      { from: 1, to: 2, name: 'v001-v002' },
      { from: 2, to: 3, name: 'v002-v003' },
      { from: 3, to: 4, name: 'v003-v004' },
      { from: 4, to: 5, name: 'v004-v005' },
    ]);
    const p = res.payload;
    expect(p.version).toBe(4);
    expect(p.creatures).toEqual([{ ...seedCreature, active: true, skinId: null }]);
    expect(p.creatures).not.toBe(seedCreature); // cloned, not aliased to the caller's context
    expect(p.onboarding).toBe('done');
    expect(p.incubator).toEqual({ slots: 1, eggs: [] });
    expect(p.objectVariants).toEqual({});
    expect(p.settings).toEqual({ sound: true, clickThrough: true, alwaysOnTop: true });
    expect(p.unlocks).toEqual(raw.unlocks);
    expect(p.points).toBe(7);
    expect(p.lifetime).toBe(7);
    expect(p.lastSeen).toBe(raw.lastSeen);
    expect(p.legacyNote).toEqual({ preserved: ['v1', 1] });
    // No rewards/grants: only the authored seed creature (already the player's scene friend) is present.
    expect(p.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(p.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(p.collection.objects).toEqual([]);
    expect(p.collection.skins).toEqual([]);
    expect(p.collection.tier).toBe(0);
    expect(p.collection.tiles).toHaveLength(content.scene.tiles.length);
    expect(p.collection.tiles.every((t: any) => t.starter === true && t.rarity === 'common' && t.type === content.scene.tiles.find((s: any) => s.id === t.id)!.type)).toBe(true);
  });

  it('v1 with existing creatures maps each to name=id, spawnTile="" and isNew=false instead of seeding, keeping ids/species/variant/rarity and the roster size', () => {
    const raw = v1Raw({
      creatures: [
        { id: 'curlet-old-1', species: 'curlet', variant: 'peach', rarity: 'common', strayCreatureField: 'strip me' },
        { id: 'pipkin-old-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary' },
      ],
    });
    const { res } = expectSameAsTs(raw);
    const p = res.payload;
    expect(p.creatures).toEqual([
      { id: 'curlet-old-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'curlet-old-1', spawnTile: '', isNew: false, active: true, skinId: null },
      { id: 'pipkin-old-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'pipkin-old-1', spawnTile: '', isNew: false, active: true, skinId: null },
    ]);
    expect('strayCreatureField' in p.creatures[0]).toBe(false);
    expect(p.points).toBe(7);
    expect(p.unlocks).toEqual(raw.unlocks);
    // The seed creature is NOT added on top of an existing roster.
    expect(p.creatures.some((c: any) => c.id === seedCreature.id && c.name === seedCreature.name && c.spawnTile === seedCreature.spawnTile)).toBe(false);
  });

  it('v1 with an empty roster and no seedCreature in the context migrates to an empty roster (no invented creature)', () => {
    const { res } = expectSameAsTs(v1Raw(), makeCtx({ legacy: {} }));
    expect(res.payload.creatures).toEqual([]);
    expect(res.payload.points).toBe(7);
  });

  it('v1 empty roster with a custom seedCreature uses exactly the supplied seed (clone) and honours the capacity tier from the real scene', () => {
    const customSeed = { id: 'seed-x', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Own Seed', spawnTile: 'log_rest' };
    const { res } = expectSameAsTs(v1Raw(), makeCtx({ legacy: { ...realLegacy, seedCreature: customSeed } }));
    expect(res.payload.creatures).toEqual([{ ...customSeed, active: true, skinId: null }]);
    expect(res.payload.creatures[0]).not.toBe(customSeed);
  });

  it('v1 unknown root fields colliding with v2+ names (onboarding/settings/incubator/board/variants) are replaced by migration defaults, exactly like the TS spread', () => {
    const raw = v1Raw({
      onboarding: 'welcome',
      settings: { sound: false, clickThrough: false, alwaysOnTop: false },
      incubator: { slots: 4, eggs: [{ slot: 0, eggId: 'x', boughtAt: 1, hatchMs: 5 }] },
      placedTiles: [{ unlockId: 'expand_meadow', id: 'smuggled-tile', type: 'meadow', col: 0, row: 0, level: 0 }],
      unplacedTiles: ['expand_path'],
      objectVariants: { 'a:b': 'c' },
    });
    const { res } = expectSameAsTs(raw);
    const p = res.payload;
    expect(p.onboarding).toBe('done');
    expect(p.incubator).toEqual({ slots: 1, eggs: [] });
    expect(p.objectVariants).toEqual({});
    expect(p.settings).toEqual({ sound: true, clickThrough: true, alwaysOnTop: true });
    expect('placedTiles' in p).toBe(false); // v2's empty board is what migrates; the injected v1 fields never survive
    expect('unplacedTiles' in p).toBe(false);
    expect(p.collection.tiles.filter((t: any) => !t.starter)).toEqual([]);
    expect(p.collection.tiles.some((t: any) => t.id === 'smuggled-tile' || t.id === 'expand_path')).toBe(false);
    expect(p.legacyNote).toEqual({ preserved: ['v1', 1] });
  });

  it('v2 migrates the full fixture (creatures/eggs/tiles/capacities/settings/objectVariants/recolored) — deep-equal to parseSave and lossless', () => {
    const raw = v2Raw();
    const { frozen, before } = frozenCopy(raw);
    const { res } = expectSameAsTs(frozen, makeCtx());
    expect(frozen).toEqual(before);
    const p = res.payload;
    expect(res.steps).toEqual([
      { from: 2, to: 3, name: 'v002-v003' },
      { from: 3, to: 4, name: 'v003-v004' },
      { from: 4, to: 5, name: 'v004-v005' },
    ]);
    expect(res.fromVersion).toBe(2);
    expect(res.originalVersion).toBe(2);
    expect(res.toVersion).toBe(5);
    expect(res.migrated).toBe(true);
    expect(res.kind).toBe('legacy');
    expect(p.version).toBe(4);

    // Points / lifetime / unlocks / onboarding / eggs / settings / variants are untouched.
    expect(p.points).toBe(123.5);
    expect(p.lifetime).toBe(900);
    expect(p.unlocks).toEqual(raw.unlocks);
    expect(p.lastSeen).toBe(raw.lastSeen);
    expect(p.onboarding).toBe('spend');
    // Zod strips the stray nested fields on the egg/fixed objects; everything the schema owns is preserved.
    expect(p.incubator).toEqual({
      slots: 2,
      eggs: [
        { slot: 0, eggId: 'meadow_egg', boughtAt: 1_699_999_990_000, hatchMs: 60_000 },
        { slot: 1, eggId: 'creature_egg', boughtAt: 1_699_999_999_000, hatchMs: 120_000, fixed: { species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: false } },
      ],
    });
    expect(p.incubator.eggs[1].fixed).toEqual({ species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: false });
    expect(p.settings).toEqual({ quality: 'balanced', frameCap: '60', sound: false, clickThrough: true, alwaysOnTop: false });
    expect(p.objectVariants).toEqual(raw.objectVariants);
    expect(p.recolored).toEqual(['curlet-1']);

    // Roster: every creature kept in order, isNew preserved/absent as authored, active/skinId defaulted per capacity.
    const footprint = content.scene.tiles.length + raw.placedTiles.length;
    const expectedTier = content.collection.capacities.findIndex((c: any) => c.tiles >= footprint);
    expect(expectedTier).toBeGreaterThanOrEqual(0);
    expect(p.collection.tier).toBe(expectedTier);
    const capacity = content.collection.capacities[expectedTier];
    expect(p.creatures).toHaveLength(raw.creatures.length);
    raw.creatures.forEach((c: any, i: number) => {
      expect(p.creatures[i]).toMatchObject({ id: c.id, species: c.species, variant: c.variant, rarity: c.rarity, name: c.name, spawnTile: c.spawnTile, active: i < capacity.creatures, skinId: null });
      expect('isNew' in p.creatures[i]).toBe('isNew' in c);
      if ('isNew' in c) expect(p.creatures[i].isNew).toBe(c.isNew);
    });
    expect(p.creatures.map((c: any) => c.active)).toEqual(raw.creatures.map((_: any, i: number) => i < capacity.creatures));
    // v2's creature schema has no active/skinId: values smuggled under those names are stripped like Zod does and
    // the v2→v3 defaults (capacity-driven active, skinId null) are applied instead of being trusted.
    expect(p.creatures[1]).toMatchObject({ id: 'curlet-2', active: true, skinId: null });
    expect(p.creatures[1].active).not.toBe(false);
    expect(p.creatures[1].skinId).not.toBe('smuggled-skin');

    // Board: authored starters first, then placed shop tiles, then inventory; v2 board fields are dropped.
    expect('placedTiles' in p).toBe(false);
    expect('unplacedTiles' in p).toBe(false);
    expect(p.collection.tiles).toHaveLength(content.scene.tiles.length + raw.placedTiles.length + raw.unplacedTiles.length);
    const starters = p.collection.tiles.slice(0, content.scene.tiles.length);
    content.scene.tiles.forEach((t: any, i: number) => {
      expect(starters[i]).toEqual({ id: t.id, defId: `starter:${t.type}`, type: t.type, rarity: 'common', starter: true, origin: { col: t.x, row: t.z, level: t.level, rot: t.rot }, placed: { col: t.x, row: t.z, level: t.level } });
    });
    const shop = p.collection.tiles.slice(content.scene.tiles.length);
    expect(shop).toEqual([
      { id: 'shop-tile-1', defId: 'shop:expand_meadow', type: 'meadow', rarity: 'common', starter: false, placed: { col: 0, row: 2, level: 0 } },
      { id: 'shop-tile-2', defId: 'shop:expand_pond', type: 'pond', rarity: 'common', starter: false, placed: { col: 2, row: 2, level: 0 } },
      { id: 'expand_path', defId: 'shop:expand_path', type: content.economy.tileUnlocks.find((t: any) => t.id === 'expand_path')!.type, rarity: 'common', starter: false, placed: null },
      { id: 'unknown_tile_id', defId: 'shop:unknown_tile_id', type: '', rarity: 'common', starter: false, placed: null },
    ]);
    expect(p.collection.objects).toEqual([]);
    expect(p.collection.skins).toEqual([]);

    // Additive v4 fields start empty: no receipts, no gacha state, no reward granted.
    expect(p.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(p.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });

    // Unknown ROOT fields survive passthrough; unknown NESTED fields are stripped exactly as Zod does.
    expect(p.legacyNote).toEqual({ preserved: ['v2', 2] });
    expect('strayCreatureField' in p.creatures[0]).toBe(false);
    expect('strayPlacedField' in p.collection.tiles[content.scene.tiles.length]).toBe(false);
    expect('strayEggField' in p.incubator.eggs[0]).toBe(false);
    expect('strayFixedField' in p.incubator.eggs[1].fixed).toBe(false);
    expect('straySettingField' in p.settings).toBe(false);
    expect(p.legacyNote).not.toBe(raw.legacyNote);
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
  });

  it('v2 capacity tier sends creatures beyond capacity.creatures to rest (active:false) without dropping them', () => {
    // No placed shop tiles with the real scene → tier 0 covers the authored starters; its creature cap applies.
    const raw = v2Raw({ placedTiles: [], unplacedTiles: ['expand_path'] });
    const { res } = expectSameAsTs(raw, makeCtx());
    const footprint = content.scene.tiles.length;
    const tier = content.collection.capacities.findIndex((c: any) => c.tiles >= footprint);
    const cap = content.collection.capacities[tier].creatures;
    expect(cap).toBeLessThan(raw.creatures.length); // fixture exercises resting
    expect(res.payload.collection.tier).toBe(tier);
    expect(res.payload.creatures.filter((c: any) => c.active)).toHaveLength(cap);
    expect(res.payload.creatures.map((c: any) => c.active)).toEqual(raw.creatures.map((_: any, i: number) => i < cap));
    expect(res.payload.creatures.map((c: any) => c.id)).toEqual(raw.creatures.map((c: any) => c.id));
  });

  it('v2 over-capacity board clamps placed tiles to the chosen tier last-first (starters remain, extras become inventory) and matches parseSave', () => {
    // Unsorted coverage gap: footprint 11, no tier reaches it → last tier (8 tiles, 4 creatures) applies.
    const capacities = [{ tiles: 5, creatures: 2 }, { tiles: 8, creatures: 4 }];
    const legacy = { ...realLegacy, capacities };
    const { res } = expectSameAsTs(v2Raw(), makeCtx({ legacy }));
    const p = res.payload;
    expect(p.collection.tier).toBe(1);
    expect(p.collection.tiles.filter((t: any) => t.placed !== null)).toHaveLength(8);
    // Starters come first and are 9 of them: the 9th starter and the two placed shop tiles are rested, nothing removed.
    expect(p.collection.tiles).toHaveLength(content.scene.tiles.length + 4);
    expect(p.collection.tiles.filter((t: any) => t.starter && t.placed !== null)).toHaveLength(8);
    expect(p.collection.tiles.filter((t: any) => !t.starter && t.placed !== null)).toHaveLength(0);
    expect(p.creatures.map((c: any) => c.active)).toEqual([true, true, true, true, false]);
    expect(p.creatures).toHaveLength(5);
  });

  it('v2 falls back to legacy.creatureCapacity when no capacities are supplied, and otherwise treats the board as all-active/all-placed', () => {
    const withCap = expectSameAsTs(v2Raw(), makeCtx({ legacy: { sceneTiles: content.scene.tiles, creatureCapacity: 2 } }));
    expect(withCap.res.payload.collection.tier).toBe(0);
    expect(withCap.res.payload.collection.tiles.filter((t: any) => t.placed !== null)).toHaveLength(content.scene.tiles.length + 2);
    expect(withCap.res.payload.collection.tiles.filter((t: any) => t.placed === null)).toHaveLength(2); // unplaced inventory is kept
    expect(withCap.res.payload.creatures.map((c: any) => c.active)).toEqual([true, true, false, false, false]);
    expect(withCap.res.payload.creatures.every((c: any) => c.skinId === null)).toBe(true);

    const bare = expectSameAsTs(v2Raw(), makeCtx({ legacy: {} }));
    expect(bare.res.payload.collection.tier).toBe(0);
    expect(bare.res.payload.creatures.every((c: any) => c.active === true)).toBe(true);
    // No scene/unlock context: only the v2 placed (2) and unplaced (2) tiles become instances; nothing is invented from content.
    expect(bare.res.payload.collection.tiles).toHaveLength(v2Raw().placedTiles.length + v2Raw().unplacedTiles.length);
    expect(bare.res.payload.collection.tiles.find((t: any) => t.id === 'unknown_tile_id')).toMatchObject({ type: '', placed: null });
    expect(bare.res.payload.creatures.map((c: any) => c.id)).toEqual(v2Raw().creatures.map((c: any) => c.id));
  });

  it('v2 with a non-default onboarding step and no recolored field preserves them (onboarding never forced to done)', () => {
    const raw = v2Raw({ onboarding: 'first_egg', recolored: undefined });
    const { res } = expectSameAsTs(raw);
    expect(res.payload.onboarding).toBe('first_egg');
    expect('recolored' in res.payload).toBe(false);
  });

  it('v3 migrates losslessly: adds an empty ledger + empty gacha, preserves tiles/objects/skins/eggs/settings/creatures and absent optional defaults', () => {
    const raw = v3Raw();
    const { frozen, before } = frozenCopy(raw);
    const { res, ts } = expectSameAsTs(frozen, makeCtx());
    expect(frozen).toEqual(before);
    const p = res.payload;
    expect(res.steps).toEqual([
      { from: 3, to: 4, name: 'v003-v004' },
      { from: 4, to: 5, name: 'v004-v005' },
    ]);
    expect(res.fromVersion).toBe(3);
    expect(res.originalVersion).toBe(3);
    expect(p.version).toBe(4);
    expect(p.points).toBe(321.25);
    expect(p.lifetime).toBe(640);
    expect(p.unlocks).toEqual(raw.unlocks);
    expect(p.creatures).toEqual([
      { id: 'curlet-1', species: 'curlet', variant: 'peach', rarity: 'common', name: 'Sprig', spawnTile: 'log_rest', isNew: false, active: true, skinId: null },
      { id: 'pipkin-1', species: 'pipkin', variant: 'PIP-009', rarity: 'legendary', name: 'Celes', spawnTile: '', active: false, skinId: 'skin-1' },
      { id: 'curlet-2', species: 'curlet', variant: 'CUR-001', rarity: 'common', name: 'Bean', spawnTile: '' },
    ]);
    // v3 does not invent active/skinId where they were absent; those stay absent exactly as parseSave(v3) leaves them.
    expect('active' in p.creatures[2]).toBe(false);
    expect('skinId' in p.creatures[2]).toBe(false);
    expect(p.incubator).toEqual({
      slots: 2,
      eggs: [{ slot: 0, eggId: 'meadow_egg', boughtAt: 1_699_999_990_000, hatchMs: 60_000, fixed: { species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: true } }],
    });
    expect(p.incubator.eggs[0].fixed).toEqual({ species: 'curlet', variant: 'CUR-001', rarity: 'common', duplicate: true });
    expect(p.collection).toEqual(ts.collection); // nested stray fields stripped like Zod; whole collection preserved
    expect(p.collection.tiles).toHaveLength(3);
    expect(p.collection.objects).toHaveLength(2);
    expect(p.collection.skins).toHaveLength(2);
    expect(p.objectVariants).toEqual(raw.objectVariants);
    expect(p.recolored).toEqual(['curlet-1']);
    expect(p.settings).toEqual({ quality: 'high', frameCap: '30', sound: true, clickThrough: false, alwaysOnTop: true });
    expect(p.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(p.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(p.legacyNote).toEqual({ preserved: ['v3', 3] });
    expect('strayCreatureField' in p.creatures[0]).toBe(false);
    expect('strayTileField' in p.collection.tiles[0]).toBe(false);
    expect('strayOriginField' in p.collection.tiles[0].origin).toBe(false);
    expect('strayPlacedField' in p.collection.tiles[0].placed).toBe(false);
    expect('strayObjectField' in p.collection.objects[0]).toBe(false);
    expect('straySkinField' in p.collection.skins[0]).toBe(false);
    expect('straySettingField' in p.settings).toBe(false);
  });

  it('v3 additive step overrides any stray root gacha/transactions with empty defaults and keeps other unknown root fields (e.g. journal) untouched', () => {
    const legacyJournal = { version: 1, nextSeq: 2, entries: [{ seq: 1, at: 1_700_000_000_000, kind: 'moment', text: 'Sprig said hello' }], bonds: {}, counters: {}, achievements: {}, discoveries: {}, snapshots: [] };
    const raw = v3Raw({
      gacha: { schemaVersion: 1, stardust: 999, tickets: { creature: 5 }, counters: {}, history: [], nextSeq: 3 },
      transactions: { nextSeq: 7, receipts: [{ opId: 'old-op', kind: 'buy', fingerprint: 'buy', result: { ok: true }, at: 1, seq: 1 }] },
      journal: legacyJournal,
    });
    const { res } = expectSameAsTs(raw);
    expect(res.payload.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(res.payload.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(res.payload.gacha.stardust).toBe(0); // never carries a value forward as a grant
    expect(res.payload.journal).toEqual(legacyJournal); // v3 path preserves unknown root data verbatim, like parseSave
    expect(res.payload.journal).not.toBe(raw.journal);
    // Even wholly malformed stray gacha/transactions values on a v3 save are replaced by the additive defaults.
    const malformed = v3Raw({ gacha: 'not-a-wallet', transactions: 42, journal: ['kept', { as: 'is' }] });
    const { res: resMalformed } = expectSameAsTs(malformed);
    expect(resMalformed.payload.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(resMalformed.payload.transactions).toEqual({ nextSeq: 0, receipts: [] });
    expect(resMalformed.payload.journal).toEqual(['kept', { as: 'is' }]);
  });

  it('v4 wraps the validated payload without changing gameplay state; populated ledger and gacha survive and parseSave agrees for a clean v4', () => {
    const raw = v4Raw();
    const { frozen, before } = frozenCopy(raw);
    const { res, ts } = expectSameAsTs(frozen, makeCtx());
    expect(frozen).toEqual(before);
    const p = res.payload;
    expect(res.steps).toEqual([{ from: 4, to: 5, name: 'v004-v005' }]);
    expect(res.fromVersion).toBe(4);
    expect(res.originalVersion).toBe(4);
    expect(res.toVersion).toBe(5);
    expect(p.version).toBe(4);
    expect(p.points).toBe(512.5);
    expect(p.lifetime).toBe(2048);
    expect(p.transactions.nextSeq).toBe(10);
    expect(p.transactions.receipts).toEqual([
      { opId: 'op-buy-1', kind: 'buy', fingerprint: 'buy:["egg:meadow_egg"]', result: { ok: true }, at: 1_700_000_000_100, seq: 8 },
      { opId: 'op-hatch-2', kind: 'hatch', fingerprint: 'hatch:["curlet-1"]', result: { ok: false, reason: 'busy' }, at: 1_700_000_000_200, seq: 9, detail: '{"reason":"busy"}' },
    ]);
    expect(p.gacha).toEqual(raw.gacha);
    expect(p.collection).toEqual(ts.collection);
    expect(p.settings).toEqual({ quality: 'high', frameCap: '30', sound: true, clickThrough: false, alwaysOnTop: true });
    expect(p.presentation).toBe('companion');
    expect(p.autoSnapshots).toBe(true);
    expect(p.legacyNote).toEqual({ preserved: ['v3', 3] });
    expect('strayReceiptField' in p.transactions.receipts[0]).toBe(false);
    expect('strayCreatureField' in p.creatures[0]).toBe(false);
    expect('straySettingField' in p.settings).toBe(false);
    // Nothing gained or lost: same points/lifetime/unlocks/creatures/eggs as the raw v4 save.
    expect(p.points).toBe(raw.points);
    expect(p.lifetime).toBe(raw.lifetime);
    expect(p.unlocks).toEqual(raw.unlocks);
    expect(p.creatures).toHaveLength(raw.creatures.length);
    expect(p.incubator).toEqual(ts.incubator);
    expect(res.envelope.revision).toBe(1);
    expect(res.envelope.createdAt).toBe(NOW);
    expect(res.envelope.updatedAt).toBe(NOW);
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    expect(schema.isLoadableSave(res.envelope, { isPayloadValid: isPlausibleSave })).toBe(true);
  });

  it('v4 without an optional gacha (older v4) is wrapped without inventing fields; the renderer parseSave normalizes it identically on boot', () => {
    const raw = v4Raw({ points: 321 });
    delete raw.gacha;
    const before = structuredClone(raw);
    const res = migrations.migrateRawSave(raw, makeCtx());
    expect(res.ok).toBe(true);
    expect(raw).toEqual(before);
    expect('gacha' in res.payload).toBe(false); // the shell migration is additive-free: it only wraps
    expect(res.payload.points).toBe(321);
    const parsedRaw = parseSave(structuredClone(raw), realLegacy)!;
    expect(res.payload.transactions).toEqual(parsedRaw.transactions);
    const normalized = parseSave(res.payload, realLegacy)!;
    expect(normalized.points).toBe(321);
    expect(normalized.transactions).toEqual(parsedRaw.transactions);
    expect(normalized.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(normalized).toEqual(parseSave(structuredClone(raw), realLegacy));
  });

  it('v4 wrapping is payload-neutral for optional gameplay state: stray gacha/journal normalization stays with the renderer parseSave', () => {
    const raw = v4Raw({ gacha: 'not-a-wallet', points: 444 });
    const res = migrations.migrateRawSave(raw, makeCtx());
    expect(res.ok, res.error).toBe(true);
    // The shell never interprets, rewards, repairs or strips optional v4 state; it validates structure and wraps.
    expect(res.payload.gacha).toBe('not-a-wallet');
    expect(res.payload.points).toBe(444);
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    const booted = parseSave(structuredClone(res.payload), realLegacy)!;
    expect(booted.points).toBe(444);
    expect(booted.gacha).toEqual({ schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 });
    expect(booted.transactions).toEqual({
      nextSeq: 10,
      receipts: [
        { opId: 'op-buy-1', kind: 'buy', fingerprint: 'buy:["egg:meadow_egg"]', result: { ok: true }, at: 1_700_000_000_100, seq: 8 },
        { opId: 'op-hatch-2', kind: 'hatch', fingerprint: 'hatch:["curlet-1"]', result: { ok: false, reason: 'busy' }, at: 1_700_000_000_200, seq: 9, detail: '{"reason":"busy"}' },
      ],
    });
  });

  it('v4 receipts accept ok:true results carrying stray fields (stripped like Zod) and all failure reasons', () => {
    const reasons = ['poor', 'busy', 'owned', 'locked', 'unknown', 'full', 'blocked', 'storage', 'conflict'];
    const receipts = [
      { opId: 'ok-op', kind: 'buy', fingerprint: 'f', result: { ok: true, reason: 'busy', stray: 1 }, at: 1, seq: 0 },
      ...reasons.map((reason, i) => ({ opId: `fail-${reason}`, kind: 'hatch', fingerprint: `f-${i}`, result: { ok: false, reason }, at: 2 + i, seq: 1 + i })),
    ];
    const raw = v4Raw({ transactions: { nextSeq: 20, receipts } });
    const { res } = expectSameAsTs(raw);
    expect(res.payload.transactions.receipts[0].result).toEqual({ ok: true });
    expect(res.payload.transactions.receipts.slice(1).map((r: any) => r.result.reason)).toEqual(reasons);
    expect(res.payload.transactions.receipts).toHaveLength(10);
  });

  it('v1 empty roster without seedCreature but with real scene tiles/capacities lands in tier for the authored footprint', () => {
    const raw = v1Raw();
    const { res } = expectSameAsTs(raw, makeCtx({ legacy: { ...realLegacy, seedCreature: undefined } }));
    expect(res.payload.creatures).toEqual([]);
    const footprint = content.scene.tiles.length;
    const tier = content.collection.capacities.findIndex((c: any) => c.tiles >= footprint);
    expect(res.payload.collection.tier).toBe(tier);
    expect(res.payload.collection.tiles.filter((t: any) => t.placed)).toHaveLength(footprint);
  });

  it('legacy inputs with an own __proto__ root key are sanitized like Zod: dropped, never applied, no prototype pollution', () => {
    const raw = JSON.parse('{"version":1,"points":3,"lifetime":3,"lastSeen":1,"unlocks":[],"creatures":[],"__proto__":{"polluted":true}}');
    const { res } = expectSameAsTs(raw);
    expect(Object.prototype.hasOwnProperty.call(res.payload, '__proto__')).toBe(false);
    expect(Object.getPrototypeOf(res.payload)).toBe(Object.prototype);
    expect(({} as any).polluted).toBeUndefined();
    expect(res.payload.polluted).toBeUndefined();
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
  });
});

// ───────────────────────────────────────────── identity, revision, determinism and idempotence

describe('migration metadata: player identity, revision, determinism and idempotence', () => {
  it('derives a deterministic playerId from injected entropy and uses injected nowIso for a fresh legacy wrap', () => {
    const first = migrations.migrateRawSave(v2Raw(), makeCtx());
    const second = migrations.migrateRawSave(v2Raw(), makeCtx());
    expect(first.ok).toBe(true);
    expect(first.envelope).toEqual(second.envelope);
    expect(first.meta).toEqual(schema.envelopeMeta(first.envelope));
    expect(first.meta).toMatchObject({ format: 'dioramates.save', saveSchemaVersion: 5, gameVersion: '0.2.0-qa', contentVersion: 'content-test-hash', playerId: `pl_${HEX_A}`, createdAt: NOW, updatedAt: NOW, revision: 1 });
    const otherEntropy = migrations.migrateRawSave(v2Raw(), makeCtx({ randomBytes: bytesB }));
    expect(otherEntropy.envelope.playerId).toBe(`pl_${HEX_B}`);
    expect(otherEntropy.envelope.playerId).not.toBe(first.envelope.playerId);
    const later = migrations.migrateRawSave(v2Raw(), makeCtx({ nowIso: LATER }));
    expect(later.envelope).toMatchObject({ createdAt: LATER, updatedAt: LATER, revision: 1 });
    expect(later.payload).toEqual(first.payload); // timestamps never leak into gameplay payload
    expect(later.envelope.playerId).toBe(first.envelope.playerId);
  });

  it('uses an explicit ctx.playerId (without asking for entropy) and honours a hex-string randomBytes injection', () => {
    const explicit = migrations.migrateRawSave(v4Raw(), makeCtx({ playerId: PLAYER_A, randomBytes: () => { throw new Error('must not be called'); } }));
    expect(explicit.ok).toBe(true);
    expect(explicit.envelope.playerId).toBe(PLAYER_A);
    const hex = migrations.migrateRawSave(v4Raw(), makeCtx({ playerId: undefined, randomBytes: () => HEX_B }));
    expect(hex.envelope.playerId).toBe(`pl_${HEX_B}`);
  });

  it('reuses ctx.previous playerId/createdAt and sets revision = previous.revision + 1 for legacy v1..v4 wraps', () => {
    const previous = { playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', revision: 41 };
    for (const raw of [v1Raw(), v2Raw(), v3Raw(), v4Raw()]) {
      const res = migrations.migrateRawSave(raw, makeCtx({ previous }));
      expect(res.ok, res.error).toBe(true);
      expect(res.envelope).toMatchObject({ playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', updatedAt: NOW, revision: 42, gameVersion: '0.2.0-qa', contentVersion: 'content-test-hash' });
      expect(res.meta).toMatchObject({ playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', updatedAt: NOW, revision: 42 });
      expect(res.payload).toEqual(parseSave(structuredClone(raw), realLegacy));
    }
  });

  it('accepts a full previous envelope or opts.previous and never lets identity/revision drift across the envelope steps', () => {
    const base = migrations.migrateRawSave(v2Raw(), makeCtx({ nowIso: '2026-01-01T00:00:00.000Z' }));
    expect(base.ok).toBe(true);
    // Full previous envelope: revision continues, original createdAt kept.
    const fromEnvelope = migrations.migrateRawSave(v3Raw(), makeCtx({ previous: base.envelope }));
    expect(fromEnvelope.ok).toBe(true);
    expect(fromEnvelope.envelope).toMatchObject({ playerId: base.envelope.playerId, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: NOW, revision: 2 });
    // opts.previous overrides ctx.previous.
    const fromOpts = migrations.migrateRawSave(v1Raw(), makeCtx({ previous: { playerId: PLAYER_B, createdAt: NOW, revision: 100 } }), { previous: { playerId: PLAYER_A, createdAt: '2026-03-04T05:06:07.000Z', revision: 6 } });
    expect(fromOpts.ok, fromOpts.error).toBe(true);
    expect(fromOpts.envelope).toMatchObject({ playerId: PLAYER_A, createdAt: '2026-03-04T05:06:07.000Z', revision: 7 });
    // Envelope → envelope migration keeps revision/identity untouched (custom chain); it never bumps revision.
    const env = makeEnvelope({ points: 50 });
    const migrated = migrations.migrateRawSave(env, makeCtx({ previous: { playerId: PLAYER_B, createdAt: NOW, revision: 500 } }), { migrations: customRegistry, targetVersion: 7 });
    expect(migrated.ok, migrated.error).toBe(true);
    expect(migrated.envelope).toMatchObject({ playerId: env.playerId, createdAt: env.createdAt, revision: 1, updatedAt: env.updatedAt, gameVersion: env.gameVersion, contentVersion: env.contentVersion, saveSchemaVersion: 7 });
    expect(migrated.meta).toEqual(schema.envelopeMeta(migrated.envelope));
  });

  it('conflicting explicit ctx.playerId vs ctx.previous fails structured at the wrap step, leaving raw untouched', () => {
    const raw = v2Raw();
    const before = structuredClone(raw);
    const res = migrations.migrateRawSave(raw, makeCtx({ playerId: PLAYER_A, previous: { playerId: PLAYER_B, createdAt: NOW, revision: 3 } }));
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('migration-failed');
    expect(res.error).toMatch(/playerId cannot change/);
    expect(res.failedStep).toEqual({ from: 4, to: 5, name: 'v004-v005' });
    expect(res.steps).toEqual([{ from: 2, to: 3, name: 'v002-v003' }, { from: 3, to: 4, name: 'v003-v004' }]);
    expect(res.foundVersion).toBe(2);
    expect(res.kind).toBe('legacy');
    expect(res.originalVersion).toBe(2);
    expect(res).not.toHaveProperty('envelope');
    expect(res).not.toHaveProperty('payload');
    expect(raw).toEqual(before);
    // Same failure mode for explicit playerId against a full previous envelope.
    const env = makeEnvelope();
    const conflict = migrations.migrateRawSave(v4Raw(), makeCtx({ playerId: PLAYER_A, previous: env }));
    expect(conflict).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 4, to: 5, name: 'v004-v005' } });
    expect(conflict.error).toMatch(/playerId cannot change/);
  });

  it('reports a revision overflow as a structured failure at the wrap step instead of throwing or wrapping around', () => {
    const raw = v4Raw();
    const res = migrations.migrateRawSave(raw, makeCtx({ previous: { playerId: PLAYER_A, createdAt: NOW, revision: Number.MAX_SAFE_INTEGER } }));
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('migration-failed');
    expect(res.failedStep).toEqual({ from: 4, to: 5, name: 'v004-v005' });
    expect(res.error).toMatch(/revision would exceed/);
    expect(res).not.toHaveProperty('envelope');
  });

  it('passes through a current valid v5 envelope unchanged: migrated:false, same envelope/payload, no revision bump and no metadata rewrite', () => {
    const env = makeEnvelope({ points: 77, lifetime: 100 });
    const { frozen, before } = frozenCopy(env);
    const res = migrations.migrateRawSave(frozen, makeCtx({ nowIso: LATER, gameVersion: '9.9.9', contentVersion: 'other', randomBytes: bytesB, playerId: PLAYER_B }));
    expect(frozen).toEqual(before);
    expect(res.ok).toBe(true);
    expect(res.migrated).toBe(false);
    expect(res.kind).toBe('envelope');
    expect(res.fromVersion).toBe(5);
    expect(res.toVersion).toBe(5);
    expect(res.originalVersion).toBe(5);
    expect(res.steps).toEqual([]);
    expect(res.envelope).toEqual(before);
    expect(res.envelope).not.toBe(frozen);
    expect(res.envelope).not.toBe(env);
    expect(res.payload).toEqual(before.payload);
    expect(res.meta).toEqual(schema.envelopeMeta(before));
    // A second run (and a run with a completely different context) stays a fixed point.
    const again = migrations.migrateRawSave(res.envelope, makeCtx({ nowIso: '2030-01-01T00:00:00.000Z', gameVersion: '10.0.0' }));
    expect(again.ok).toBe(true);
    expect(again.migrated).toBe(false);
    expect(again.envelope).toEqual(res.envelope);
    expect(again.payload).toEqual(res.payload);
    expect(res.envelope.updatedAt).toBe(NOW);
    expect(res.envelope.revision).toBe(1);
  });

  it('running the engine on its own migrated output is idempotent for every legacy version (deep-equal envelope/payload, migrated:false)', () => {
    for (const raw of [v1Raw(), v2Raw(), v3Raw(), v4Raw()]) {
      const first = migrations.migrateRawSave(raw, makeCtx());
      expect(first.ok).toBe(true);
      const second = migrations.migrateRawSave(first.envelope, makeCtx());
      expect(second.ok).toBe(true);
      expect(second.migrated).toBe(false);
      expect(second.envelope).toEqual(first.envelope);
      expect(second.payload).toEqual(first.payload);
      expect(second.envelope.revision).toBe(1);
      expect(second.envelope.playerId).toBe(first.envelope.playerId);
      expect(second.envelope.createdAt).toBe(first.envelope.createdAt);
      // Re-running on the original raw with the same injected context is deterministic too.
      expect(migrations.migrateRawSave(raw, makeCtx()).envelope).toEqual(first.envelope);
    }
  });

  it('is deterministic with injected time/entropy and never calls Date.now / Math.random / real crypto when those are injected', () => {
    const nowSpy = vi.spyOn(Date, 'now');
    const randomSpy = vi.spyOn(Math, 'random');
    const raw = v2Raw();
    const a = migrations.migrateRawSave(raw, makeCtx());
    const b = migrations.migrateRawSave(raw, makeCtx());
    expect(a.ok).toBe(true);
    expect(a.envelope).toEqual(b.envelope);
    expect(nowSpy).not.toHaveBeenCalled();
    expect(randomSpy).not.toHaveBeenCalled();
  });

  it('does not grant rewards, roll gacha or create receipts in any migration (points/lifetime/creatures/unlocks/eggs are conserved)', () => {
    const fixtures: Array<[string, any]> = [['v1', v1Raw()], ['v1-with-roster', v1Raw({ creatures: [{ id: 'c1', species: 'curlet', variant: 'peach', rarity: 'common' }] })], ['v2', v2Raw()], ['v3', v3Raw()], ['v4', v4Raw()]];
    for (const [label, raw] of fixtures) {
      const res = migrations.migrateRawSave(raw, makeCtx());
      expect(res.ok, `${label}: ${res.error}`).toBe(true);
      const p = res.payload;
      expect(p.points, label).toBe(raw.points);
      expect(p.lifetime, label).toBe(raw.lifetime);
      expect(p.unlocks, label).toEqual(raw.unlocks);
      const expectedCreatures = raw.version === 1 ? (raw.creatures.length ? raw.creatures.length : 1) : raw.creatures.length;
      expect(p.creatures, label).toHaveLength(expectedCreatures);
      const tsOracle = parseSave(structuredClone(raw), realLegacy)!;
      const emptyLedger = { nextSeq: 0, receipts: [] };
      const emptyGacha = { schemaVersion: 1, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 };
      // v1..v3 start with an empty ledger and wallet; a v4 save keeps exactly the receipts/wallet it already had.
      const expectedLedger = raw.version === 4 ? tsOracle.transactions : emptyLedger;
      const expectedGacha = raw.version === 4 ? tsOracle.gacha : emptyGacha;
      expect(p.transactions, label).toEqual(expectedLedger);
      expect(p.gacha, label).toEqual(expectedGacha);
      expect(p.incubator, label).toEqual(raw.version === 1 ? { slots: 1, eggs: [] } : tsOracle.incubator);
      if (raw.version >= 2) expect(p.collection.objects, label).toEqual(raw.version === 2 ? [] : tsOracle.collection.objects);
      if (raw.version === 3) expect(p.collection, label).toEqual(tsOracle.collection);
      // No gacha tickets/history were added by any migration: the result carries only what the input already had.
      expect(p.gacha.tickets, label).toEqual(expectedGacha.tickets);
      expect(p.gacha.history, label).toEqual(expectedGacha.history);
      if (raw.version !== 4) {
        expect(p.gacha.stardust, label).toBe(0);
        expect(p.transactions, label).toEqual(emptyLedger);
      }
    }
  });
});

// ───────────────────────────────────────────── registry & planning

describe('migration registry metadata and planning', () => {
  it('exports frozen legacy, envelope and combined registries in sequential order', () => {
    expect(Object.isFrozen(migrations.MIGRATIONS)).toBe(true);
    expect(Object.isFrozen(migrations.LEGACY_MIGRATIONS)).toBe(true);
    expect(Object.isFrozen(migrations.ENVELOPE_MIGRATIONS)).toBe(true);
    expect(migrations.ENVELOPE_MIGRATIONS).toEqual([]);
    expect(migrations.LEGACY_MIGRATIONS.map((s: any) => [s.from, s.to, s.name])).toEqual([
      [1, 2, 'v001-v002'],
      [2, 3, 'v002-v003'],
      [3, 4, 'v003-v004'],
      [4, 5, 'v004-v005'],
    ]);
    expect(migrations.MIGRATIONS.map((s: any) => [s.from, s.to, s.name])).toEqual(migrations.LEGACY_MIGRATIONS.map((s: any) => [s.from, s.to, s.name]));
    for (const step of migrations.MIGRATIONS) {
      expect(Object.isFrozen(step)).toBe(true);
      expect(typeof step.migrate).toBe('function');
      expect(typeof step.description).toBe('string');
      expect(step.description.length).toBeGreaterThan(10);
      expect(step.to).toBe(step.from + 1);
    }
    expect(migrations.migrateV1ToV2).toBe(migrations.LEGACY_MIGRATIONS[0].migrate);
    expect(migrations.migrateV2ToV3).toBe(migrations.LEGACY_MIGRATIONS[1].migrate);
    expect(migrations.migrateV3ToV4).toBe(migrations.LEGACY_MIGRATIONS[2].migrate);
    expect(migrations.migrateV4ToV5).toBe(migrations.LEGACY_MIGRATIONS[3].migrate);
    expect(migrations.LEGACY_MAX_VERSION).toBe(4);
  });

  it('getMigrationPlan describes the path without executing anything and reports missing/ambiguous/bad registries', () => {
    expect(migrations.getMigrationPlan(1, 5, migrations.MIGRATIONS)).toEqual({ ok: true, steps: [{ from: 1, to: 2, name: 'v001-v002' }, { from: 2, to: 3, name: 'v002-v003' }, { from: 3, to: 4, name: 'v003-v004' }, { from: 4, to: 5, name: 'v004-v005' }] });
    expect(migrations.getMigrationPlan(3)).toEqual({ ok: true, steps: [{ from: 3, to: 4, name: 'v003-v004' }, { from: 4, to: 5, name: 'v004-v005' }] });
    expect(migrations.getMigrationPlan(5, 5)).toEqual({ ok: true, steps: [] });
    expect(migrations.getMigrationPlan(1, 7, customRegistry).ok).toBe(true);
    expect(migrations.getMigrationPlan(1, 7, customRegistry).steps).toHaveLength(6);
    expect(migrations.getMigrationPlan(5, 7, customRegistry).steps).toEqual([{ from: 5, to: 6, name: 'v005-v006' }, { from: 6, to: 7, name: 'v006-v007' }]);
    expect(migrations.getMigrationPlan(5, 7)).toEqual({ ok: false, error: 'no migration registered from v5', missingFrom: 5 });
    expect(migrations.getMigrationPlan(2, 5, [migrations.LEGACY_MIGRATIONS[0], migrations.LEGACY_MIGRATIONS[1]])).toEqual({ ok: false, error: 'no migration registered from v3', missingFrom: 3 });
    expect(migrations.getMigrationPlan(5, 7, [...migrations.MIGRATIONS, v5to6, { ...v5to6, name: 'duplicate-v005-v006' }])).toMatchObject({ ok: false, missingFrom: 5 });
    expect(migrations.getMigrationPlan(5, 7, [...migrations.MIGRATIONS, v5to6, { ...v5to6, name: 'duplicate-v005-v006' }]).error).toMatch(/ambiguous/);
    expect(migrations.getMigrationPlan(2, 5, [])).toEqual({ ok: false, error: 'no migration registered from v2', missingFrom: 2 });
    expect(migrations.getMigrationPlan(2, 5, 'nope')).toEqual({ ok: false, error: 'migrations must be an array' });
    // Registry-entry defects are reported, never executed.
    expect(migrations.getMigrationPlan(5, 6, [...migrations.MIGRATIONS, { from: 5, to: 5, name: 'noop', migrate() {} }])).toMatchObject({ ok: false, missingFrom: 5 });
    expect(migrations.getMigrationPlan(5, 6, [...migrations.MIGRATIONS, { from: 5, to: 5, name: 'noop', migrate() {} }]).error).toMatch(/greater than "from"/);
    expect(migrations.getMigrationPlan(5, 6, [...migrations.MIGRATIONS, { from: 5, to: 6, name: 'no-fn' }]).error).toMatch(/migrate must be a function/);
    expect(migrations.getMigrationPlan(5, 6, [...migrations.MIGRATIONS, { from: 5, to: 6, name: '', migrate() {} }]).error).toMatch(/name must be a non-empty string/);
    expect(migrations.getMigrationPlan(5, 6, [...migrations.MIGRATIONS, { from: 5, to: 8, name: 'too-far', migrate() {} }]).error).toMatch(/beyond target/);
  });

  it('does not mutate the registries while running and accepts a caller-built registry via frozen arrays', () => {
    const reg = Object.freeze([...migrations.MIGRATIONS, v5to6]);
    const res = migrations.migrateRawSave(makeEnvelope(), makeCtx(), { migrations: reg, targetVersion: 6 });
    expect(res.ok, res.error).toBe(true);
    expect(reg).toHaveLength(5);
    expect((migrations.MIGRATIONS as any[]).length).toBe(4);
    // migrateRawSave(raw, ctx, opts) is a direct alias of runMigrations(raw, ctx, opts).
    expect(migrations.migrateRawSave).not.toBe(migrations.runMigrations);
    expect(migrations.migrateRawSave(v2Raw(), makeCtx())).toEqual(migrations.runMigrations(v2Raw(), makeCtx()));
    expect(migrations.migrateRawSave(makeEnvelope(), makeCtx(), { migrations: reg, targetVersion: 6 })).toEqual(migrations.runMigrations(makeEnvelope(), makeCtx(), { migrations: reg, targetVersion: 6 }));
  });
});

// ───────────────────────────────────────────── newer-schema and invalid raw handling

describe('newer-schema rejection and malformed saves — structured failures, no mutation, nothing thrown', () => {
  it('refuses a future envelope with newer-schema and never touches it (v6, v99; default and custom targets)', () => {
    const env = makeEnvelope({ points: 88 });
    for (const version of [6, 7, 99]) {
      const raw = { ...structuredClone(env), saveSchemaVersion: version };
      const { frozen, before } = frozenCopy(raw);
      const res = migrations.migrateRawSave(frozen, makeCtx());
      expect(res).toEqual({ ok: false, reason: 'newer-schema', error: `save schema v${version} is newer than supported v5`, foundVersion: version, supportedVersion: 5 });
      expect(res).not.toHaveProperty('envelope');
      expect(res).not.toHaveProperty('payload');
      expect(res).not.toHaveProperty('steps');
      expect(frozen).toEqual(before);
    }
    // Bare future marker (missing format/fields) is still newer, not "invalid", and never overwritten.
    const bare = { saveSchemaVersion: 6, futureShape: [1, 2, 3] };
    const { frozen, before } = frozenCopy(bare);
    expect(migrations.migrateRawSave(frozen, makeCtx())).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 6, supportedVersion: 5 });
    expect(frozen).toEqual(before);
    // With a custom target, v8 is newer relative to 7; v6/v7 are not "newer".
    const v6 = { ...structuredClone(env), saveSchemaVersion: 6 };
    expect(migrations.migrateRawSave({ ...structuredClone(env), saveSchemaVersion: 8 }, makeCtx(), { migrations: customRegistry, targetVersion: 7 })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 8, supportedVersion: 7 });
    const asV6 = migrations.migrateRawSave(v6, makeCtx(), { migrations: customRegistry, targetVersion: 7 });
    expect(asV6.ok, asV6.error).toBe(true);
    expect(asV6.migrated).toBe(true);
    expect(asV6.steps).toEqual([{ from: 6, to: 7, name: 'v006-v007' }]);
    // A bare unknown legacy version 99 is invalid, NOT newer-schema — the existing guard rejects it.
    const bare99 = migrations.migrateRawSave({ version: 99 }, makeCtx());
    expect(bare99).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 99 });
    expect(bare99.reason).not.toBe('newer-schema');
    expect(bare99).not.toHaveProperty('supportedVersion');
    expect(bare99.error).toMatch(/unsupported save version 99/);
  });

  it('never throws and always returns a structured failure for non-object / unrecognized raw values', () => {
    for (const raw of [undefined, null, [], 'save', 42, true, Symbol('x'), () => {}, new Date(NOW), new Map()]) {
      let res: any;
      expect(() => { res = migrations.migrateRawSave(raw, makeCtx()); }).not.toThrow();
      expect(res.ok).toBe(false);
      expect(res.reason).toBe('invalid');
      expect(typeof res.error).toBe('string');
      expect(res).not.toHaveProperty('envelope');
      expect(res).not.toHaveProperty('payload');
    }
    expect(migrations.migrateRawSave(undefined).reason).toBe('invalid'); // malformed raw beats a missing context
    expect(migrations.migrateRawSave({ version: 5 }, makeCtx())).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 5 });
    expect(migrations.migrateRawSave({ version: 99 }, makeCtx())).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 99 });
    expect(migrations.migrateRawSave({ format: 'foreign', version: 2 }, makeCtx())).toMatchObject({ ok: false, reason: 'invalid' });
    expect(migrations.migrateRawSave({ format: 'dioramates.save', version: 2 }, makeCtx())).toMatchObject({ ok: false, reason: 'invalid' });
    expect(migrations.migrateRawSave({ format: 'dioramates.save', saveSchemaVersion: 4 }, makeCtx())).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 4 });
  });

  it('rejects malformed legacy v1 saves as invalid (never migration-failed) and leaves them untouched', () => {
    const bad: Array<[string, any, number?]> = [
      ['v1 points string', { ...v1Raw(), points: '7' }, 1],
      ['v1 points NaN', { ...v1Raw(), points: Number.NaN }, 1],
      ['v1 points Infinity', { ...v1Raw(), points: Number.POSITIVE_INFINITY }, 1],
      ['v1 lifetime string', { ...v1Raw(), lifetime: '7' }, 1],
      ['v1 lastSeen string', { ...v1Raw(), lastSeen: 'now' }, 1],
      ['v1 unlocks not strings', { ...v1Raw(), unlocks: ['ok', 2] }, 1],
      ['v1 creatures not array', { ...v1Raw(), creatures: {} }, 1],
      ['v1 creature incomplete', { ...v1Raw(), creatures: [{ id: 'x', species: 'curlet' }] }, 1],
      ['v1 creature numeric id', { ...v1Raw(), creatures: [{ id: 1, species: 'curlet', variant: 'peach', rarity: 'common' }] }, 1],
      ['v1 missing unlocks', (() => { const r = v1Raw(); delete r.unlocks; return r; })(), 1],
      ['v2 onboarding bogus', v2Raw({ onboarding: 'almost_done' }), 2],
      ['v2 onboarding missing', (() => { const r = v2Raw(); delete r.onboarding; return r; })(), 2],
      ['v2 incubator missing', (() => { const r = v2Raw(); delete r.incubator; return r; })(), 2],
      ['v2 incubator slots 0', v2Raw({ incubator: { slots: 0, eggs: [] } }), 2],
      ['v2 incubator slots unsafe', v2Raw({ incubator: { slots: 1e20, eggs: [] } }), 2],
      ['v2 egg missing hatchMs', v2Raw({ incubator: { slots: 1, eggs: [{ slot: 0, eggId: 'meadow_egg', boughtAt: 1 }] } }), 2],
      ['v2 egg hatchMs 0', v2Raw({ incubator: { slots: 1, eggs: [{ slot: 0, eggId: 'meadow_egg', boughtAt: 1, hatchMs: 0 }] } }), 2],
      ['v2 egg slot negative', v2Raw({ incubator: { slots: 1, eggs: [{ slot: -1, eggId: 'meadow_egg', boughtAt: 1, hatchMs: 5 }] } }), 2],
      ['v2 egg fixed empty species', v2Raw({ incubator: { slots: 1, eggs: [{ slot: 0, eggId: 'e', boughtAt: 1, hatchMs: 5, fixed: { species: '', variant: 'v', rarity: 'common', duplicate: false } }] } }), 2],
      ['v2 egg fixed rarity too long', v2Raw({ incubator: { slots: 1, eggs: [{ slot: 0, eggId: 'e', boughtAt: 1, hatchMs: 5, fixed: { species: 'curlet', variant: 'v', rarity: 'r'.repeat(41), duplicate: false } }] } }), 2],
      ['v2 creature missing name', v2Raw({ creatures: [{ id: 'c', species: 'curlet', variant: 'peach', rarity: 'common', spawnTile: '' }] }), 2],
      ['v2 creature isNew string', v2Raw({ creatures: [{ id: 'c', species: 'curlet', variant: 'peach', rarity: 'common', name: 'C', spawnTile: '', isNew: 'yes' }] }), 2],
      ['v2 creature isNew null', v2Raw({ creatures: [{ id: 'c', species: 'curlet', variant: 'peach', rarity: 'common', name: 'C', spawnTile: '', isNew: null }] }), 2],
      ['v2 placed tile float col', v2Raw({ placedTiles: [{ unlockId: 'expand_meadow', id: 't', type: 'meadow', col: 0.5, row: 0, level: 0 }] }), 2],
      ['v2 placed tile unsafe row', v2Raw({ placedTiles: [{ unlockId: 'expand_meadow', id: 't', type: 'meadow', col: 0, row: 1e20, level: 0 }] }), 2],
      ['v2 unplaced numeric', v2Raw({ unplacedTiles: ['expand_path', 4] }), 2],
      ['v2 objectVariants array', v2Raw({ objectVariants: [] }), 2],
      ['v2 objectVariants number value', v2Raw({ objectVariants: { a: 2 } }), 2],
      ['v2 objectVariants null', v2Raw({ objectVariants: null }), 2],
      ['v2 recolored number', v2Raw({ recolored: ['curlet-1', 5] }), 2],
      ['v2 settings sound string', v2Raw({ settings: { sound: 'yes', clickThrough: true, alwaysOnTop: true } }), 2],
      ['v2 settings quality bogus', v2Raw({ settings: { quality: 'ultra', sound: true, clickThrough: true, alwaysOnTop: true } }), 2],
      ['v2 settings frameCap number', v2Raw({ settings: { frameCap: 60, sound: true, clickThrough: true, alwaysOnTop: true } }), 2],
      ['v2 settings missing alwaysOnTop', v2Raw({ settings: { sound: true, clickThrough: true } }), 2],
      ['v2 settings null', v2Raw({ settings: null }), 2],
      ['v2 version string', { ...v2Raw(), version: '2' }, undefined],
      ['v2 version float', { ...v2Raw(), version: 2.5 }, undefined],
      ['v2 version 1e20', { ...v2Raw(), version: 1e20 }, undefined],
    ];
    for (const [label, raw, foundVersion] of bad) {
      const { frozen, before } = frozenCopy(raw);
      let res: any;
      expect(() => { res = migrations.migrateRawSave(frozen, makeCtx()); }, label).not.toThrow();
      expect(res.ok, label).toBe(false);
      expect(res.reason, label).toBe('invalid');
      expect(typeof res.error, label).toBe('string');
      expect(res.error.length, label).toBeGreaterThan(0);
      if (foundVersion !== undefined) expect(res.foundVersion, label).toBe(foundVersion);
      expect(res, label).not.toHaveProperty('envelope');
      expect(res, label).not.toHaveProperty('payload');
      expect(res, label).not.toHaveProperty('failedStep');
      expect(frozen, label).toEqual(before);
    }
  });

  it('rejects malformed legacy v3 and v4 saves as invalid (collection, transactions, receipts, result bounds)', () => {
    const receipt = { opId: 'op', kind: 'buy', fingerprint: 'f', result: { ok: true }, at: 1, seq: 0 };
    const bad: Array<[string, any, number?]> = [
      ['v3 collection missing', (() => { const r = v3Raw(); delete r.collection; return r; })(), 3],
      ['v3 tier negative', v3Raw({ collection: { ...v3Raw().collection, tier: -1 } }), 3],
      ['v3 tier unsafe', v3Raw({ collection: { ...v3Raw().collection, tier: 1e20 } }), 3],
      ['v3 slots over 1000', v3Raw({ collection: { ...v3Raw().collection, slots: 1001 } }), 3],
      ['v3 slots negative', v3Raw({ collection: { ...v3Raw().collection, slots: -1 } }), 3],
      ['v3 slots float', v3Raw({ collection: { ...v3Raw().collection, slots: 1.5 } }), 3],
      ['v3 tiles not array', v3Raw({ collection: { ...v3Raw().collection, tiles: {} } }), 3],
      ['v3 tile starter string', v3Raw({ collection: { ...v3Raw().collection, tiles: [{ ...v3Raw().collection.tiles[0], starter: 'yes' }] } }), 3],
      ['v3 tile placed invalid', v3Raw({ collection: { ...v3Raw().collection, tiles: [{ ...v3Raw().collection.tiles[0], placed: 'here' }] } }), 3],
      ['v3 tile origin float rot', v3Raw({ collection: { ...v3Raw().collection, tiles: [{ ...v3Raw().collection.tiles[0], origin: { col: 0, row: 0, level: 0, rot: 1.5 } }] } }), 3],
      ['v3 tile missing rarity', v3Raw({ collection: { ...v3Raw().collection, tiles: [{ id: 't', defId: 'd', type: 'meadow', starter: true, placed: null }] } }), 3],
      ['v3 object placedAt number', v3Raw({ collection: { ...v3Raw().collection, objects: [{ ...v3Raw().collection.objects[0], placedAt: 5 }] } }), 3],
      ['v3 skin equippedTo boolean', v3Raw({ collection: { ...v3Raw().collection, skins: [{ ...v3Raw().collection.skins[0], equippedTo: false }] } }), 3],
      ['v3 creature active string', v3Raw({ creatures: [{ ...v3Raw().creatures[0], active: 'yes' }] }), 3],
      ['v3 creature skinId number', v3Raw({ creatures: [{ ...v3Raw().creatures[0], skinId: 3 }] }), 3],
      ['v3 creature isNew number', v3Raw({ creatures: [{ ...v3Raw().creatures[0], isNew: 1 }] }), 3],
      ['v3 unlocks string', v3Raw({ unlocks: 'everything' }), 3],
      ['v3 settings null', v3Raw({ settings: null }), 3],
      ['v4 transactions missing', (() => { const r = v4Raw(); delete r.transactions; return r; })(), 4],
      ['v4 transactions null', v4Raw({ transactions: null }), 4],
      ['v4 nextSeq negative', v4Raw({ transactions: { nextSeq: -1, receipts: [] } }), 4],
      ['v4 nextSeq float', v4Raw({ transactions: { nextSeq: 1.5, receipts: [] } }), 4],
      ['v4 receipts not array', v4Raw({ transactions: { nextSeq: 0, receipts: 'none' } }), 4],
      ['v4 receipts over 128', v4Raw({ transactions: { nextSeq: 200, receipts: Array.from({ length: 129 }, (_, i) => ({ ...receipt, opId: `op-${i}`, seq: i })) } }), 4],
      ['v4 receipt opId empty', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, opId: '' }] } }), 4],
      ['v4 receipt opId too long', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, opId: 'o'.repeat(201) }] } }), 4],
      ['v4 receipt kind too long', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, kind: 'k'.repeat(81) }] } }), 4],
      ['v4 receipt fingerprint empty', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, fingerprint: '' }] } }), 4],
      ['v4 receipt fingerprint too long', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, fingerprint: 'f'.repeat(2049) }] } }), 4],
      ['v4 receipt result ok false no reason', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, result: { ok: false } }] } }), 4],
      ['v4 receipt result ok false bad reason', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, result: { ok: false, reason: 'gremlins' } }] } }), 4],
      ['v4 receipt result ok string', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, result: { ok: 'yes' } }] } }), 4],
      ['v4 receipt result missing', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, result: undefined }] } }), 4],
      ['v4 receipt at NaN', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, at: Number.NaN }] } }), 4],
      ['v4 receipt seq negative', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, seq: -1 }] } }), 4],
      ['v4 receipt detail too long', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, detail: 'd'.repeat(8193) }] } }), 4],
      ['v4 receipt detail number', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, detail: 5 }] } }), 4],
      ['v4 receipt seq string', v4Raw({ transactions: { nextSeq: 1, receipts: [{ ...receipt, seq: '1' }] } }), 4],
    ];
    for (const [label, raw, foundVersion] of bad) {
      const { frozen, before } = frozenCopy(raw);
      let res: any;
      expect(() => { res = migrations.migrateRawSave(frozen, makeCtx()); }, label).not.toThrow();
      expect(res.ok, label).toBe(false);
      expect(res.reason, label).toBe('invalid');
      expect(typeof res.error, label).toBe('string');
      expect(res.error.length, label).toBeGreaterThan(0);
      if (foundVersion !== undefined) expect(res.foundVersion, label).toBe(foundVersion);
      expect(res, label).not.toHaveProperty('envelope');
      expect(res, label).not.toHaveProperty('failedStep');
      expect(frozen, label).toEqual(before);
    }
  });

  it('a malformed legacy save stays invalid even when a throwing migration is registered (validation precedes steps)', () => {
    const exploding = [{ ...migrations.LEGACY_MIGRATIONS[1], migrate: () => { throw new Error('must not run'); } }, ...migrations.LEGACY_MIGRATIONS.slice(2)];
    const registry = [...migrations.LEGACY_MIGRATIONS.slice(0, 1), exploding[0], ...migrations.LEGACY_MIGRATIONS.slice(2)];
    const raw = v2Raw({ onboarding: 'bogus' });
    const { frozen, before } = frozenCopy(raw);
    const res = migrations.migrateRawSave(frozen, makeCtx(), { migrations: registry });
    expect(res).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 2 });
    expect(res.error).toMatch(/onboarding/);
    expect(res).not.toHaveProperty('failedStep');
    expect(frozen).toEqual(before);
  });

  it('rejects tampered current envelopes as invalid (not migration-failed) while keeping legacy separate', () => {
    const env = makeEnvelope({ points: 10 });
    const cases: Array<[string, any]> = [
      ['bad payload points', { ...env, payload: { ...env.payload, points: 'ten' } }],
      ['missing revision', (() => { const e = structuredClone(env); delete e.revision; return e; })(),],
      ['negative revision', { ...env, revision: -1 }],
      ['bad format', { ...env, format: 'dioramates-backup' }],
      ['missing format', (() => { const e = structuredClone(env); delete e.format; return e; })(),],
      ['oversized gameVersion', { ...env, gameVersion: 'x'.repeat(65) }],
      ['bad playerId', { ...env, playerId: 'not-a-player' }],
      ['bad createdAt', { ...env, createdAt: 'yesterday' }],
      ['extra field', { ...env, path: 'C:/tmp/save.json' }],
      ['non-object payload', { ...env, payload: [] }],
    ];
    for (const [label, raw] of cases) {
      const { frozen, before } = frozenCopy(raw);
      const res = migrations.migrateRawSave(frozen, makeCtx());
      expect(res.ok, label).toBe(false);
      expect(res.reason, label).toBe('invalid');
      expect(typeof res.error, label).toBe('string');
      expect(res, label).not.toHaveProperty('envelope');
      expect(res, label).not.toHaveProperty('failedStep');
      expect(frozen, label).toEqual(before);
    }
  });
});

// ───────────────────────────────────────────── failure injection & custom registries

describe('failure handling — no raw throws, original data untouched, failing step reported', () => {
  it('missing/invalid context is structured: missing validator, missing versions or invalid targetVersion never escape as exceptions', () => {
    const env = makeEnvelope();
    expect(() => migrations.migrateRawSave(v1Raw(), { legacy: {} })).not.toThrow();
    expect(migrations.migrateRawSave(v1Raw(), { legacy: {} })).toMatchObject({ ok: false, reason: 'migration-failed', error: /isPayloadValid/ });
    expect(migrations.migrateRawSave(env, {})).toMatchObject({ ok: false, reason: 'migration-failed', error: /isPayloadValid/, foundVersion: 5 });
    expect(migrations.migrateRawSave(v1Raw(), null)).toMatchObject({ ok: false, reason: 'migration-failed', error: /isPayloadValid/ });
    expect(migrations.migrateRawSave(v1Raw(), 'ctx')).toMatchObject({ ok: false, reason: 'migration-failed', error: /context must be an object/ });
    expect(migrations.migrateRawSave(v1Raw(), makeCtx({ isPayloadValid: 'nope' }))).toMatchObject({ ok: false, reason: 'migration-failed' });
    // Legacy shape errors still win over a missing validator: corrupt data is invalid, not a config failure.
    expect(migrations.migrateRawSave({ version: 2 }, { legacy: {} })).toMatchObject({ ok: false, reason: 'invalid', foundVersion: 2 });
    // Bad options are structured too (never raw throws from migrateRawSave / runMigrations).
    for (const options of [{ targetVersion: 4 }, { targetVersion: '7' }, { targetVersion: 5.5 }, { migrations: 'nope' }, 'opts', 42]) {
      expect(() => migrations.migrateRawSave(v1Raw(), makeCtx(), options as any)).not.toThrow();
      const res = migrations.migrateRawSave(v1Raw(), makeCtx(), options as any);
      expect(res.ok).toBe(false);
      expect(res.reason).toBe('migration-failed');
      expect(typeof res.error).toBe('string');
    }
    expect(migrations.migrateRawSave(v1Raw(), makeCtx(), { targetVersion: 4 }).error).toMatch(/targetVersion/);
    expect(migrations.migrateRawSave(v1Raw(), makeCtx(), { migrations: 'nope' }).error).toMatch(/migrations/);
  });

  it('a legacy v4→v5 wrap with missing/invalid gameVersion, contentVersion, nowIso or previous fails at v004-v005 after earlier in-memory steps, raw untouched', () => {
    const variants: Array<[string, Record<string, unknown>, RegExp]> = [
      ['missing gameVersion', { gameVersion: undefined }, /gameVersion/],
      ['missing contentVersion', { contentVersion: '' }, /contentVersion/],
      ['bad nowIso', { nowIso: 'today' }, /nowIso/],
      ['bad previous', { previous: { playerId: PLAYER_A, createdAt: NOW } }, /previous\.revision/],
      ['bad previous playerId', { previous: { playerId: 'bad', createdAt: NOW, revision: 1 } }, /previous\.playerId/],
    ];
    for (const [label, override, pattern] of variants) {
      const raw = v2Raw();
      const { frozen, before } = frozenCopy(raw);
      let res: any;
      expect(() => { res = migrations.migrateRawSave(frozen, makeCtx(override)); }, label).not.toThrow();
      expect(res.ok, label).toBe(false);
      expect(res.reason, label).toBe('migration-failed');
      expect(res.error, label).toMatch(pattern);
      expect(res.failedStep, label).toEqual({ from: 4, to: 5, name: 'v004-v005' });
      expect(res.steps, label).toEqual([{ from: 2, to: 3, name: 'v002-v003' }, { from: 3, to: 4, name: 'v003-v004' }]);
      expect(res.foundVersion, label).toBe(2);
      expect(res.kind, label).toBe('legacy');
      expect(res, label).not.toHaveProperty('envelope');
      expect(res, label).not.toHaveProperty('payload');
      expect(frozen, label).toEqual(before);
    }
  });

  it('an injected throwing envelope step yields migration-failed with failedStep/steps; the original raw (even frozen) is untouched', () => {
    const raw = makeEnvelope({ points: 10 });
    const { frozen, before } = frozenCopy(raw);
    const boom = { from: 5, to: 6, name: 'v005-v006', migrate: () => { throw new Error('injected boom'); } };
    let res: any;
    expect(() => { res = migrations.migrateRawSave(frozen, makeCtx(), { migrations: [...migrations.MIGRATIONS, boom], targetVersion: 6 }); }).not.toThrow();
    expect(res).toEqual({
      ok: false,
      reason: 'migration-failed',
      error: 'migration v005-v006 failed: injected boom',
      failedStep: { from: 5, to: 6, name: 'v005-v006' },
      steps: [],
      foundVersion: 5,
      kind: 'envelope',
      originalVersion: 5,
    });
    expect(res).not.toHaveProperty('envelope');
    expect(res).not.toHaveProperty('payload');
    expect(frozen).toEqual(before);
    // A non-Error throw is reported as text too.
    const throwString = { from: 5, to: 6, name: 'v005-v006', migrate: () => { throw 'plain string'; } };
    expect(migrations.migrateRawSave(raw, makeCtx(), { migrations: [...migrations.MIGRATIONS, throwString], targetVersion: 6 })).toMatchObject({ ok: false, reason: 'migration-failed', error: 'migration v005-v006 failed: plain string', failedStep: { from: 5, to: 6, name: 'v005-v006' } });
  });

  it('a step that mutates its input before failing cannot corrupt the caller raw: the runner hands steps a defensive clone', () => {
    const raw = makeEnvelope({ points: 10 });
    const before = structuredClone(raw);
    let seenInput: any = null;
    const mutator = {
      from: 5,
      to: 6,
      name: 'v005-v006',
      migrate(env: any) {
        seenInput = env;
        env.payload.points = 999_999;
        env.revision = 777;
        env.playerId = PLAYER_B;
        throw new Error('after mutating');
      },
    };
    const res = migrations.migrateRawSave(raw, makeCtx(), { migrations: [...migrations.MIGRATIONS, mutator], targetVersion: 6 });
    expect(res).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 5, to: 6, name: 'v005-v006' } });
    expect(seenInput).not.toBe(raw);
    expect(seenInput.payload).not.toBe(raw.payload);
    expect(raw).toEqual(before);
    expect(raw.payload.points).toBe(10);
    expect(raw.revision).toBe(1);
    expect(raw.playerId).toBe(`pl_${HEX_A}`);
  });

  it('reports the failing step and the completed steps for a mid-chain failure, and never leaks a partial envelope', () => {
    const raw = makeEnvelope({ points: 10 });
    const before = structuredClone(raw);
    const failing = { from: 6, to: 7, name: 'v006-v007', migrate: () => { throw new Error('second step down'); } };
    const res = migrations.migrateRawSave(raw, makeCtx(), { migrations: [...migrations.MIGRATIONS, v5to6, failing], targetVersion: 7 });
    expect(res).toEqual({
      ok: false,
      reason: 'migration-failed',
      error: 'migration v006-v007 failed: second step down',
      failedStep: { from: 6, to: 7, name: 'v006-v007' },
      steps: [{ from: 5, to: 6, name: 'v005-v006' }],
      foundVersion: 5,
      kind: 'envelope',
      originalVersion: 5,
    });
    expect(raw).toEqual(before);
  });

  it('a legacy step that throws, returns a non-object or reports the wrong version fails structured with steps completed so far; raw untouched', () => {
    const raw = v2Raw();
    const { frozen, before } = frozenCopy(raw);
    const throwing = { ...migrations.LEGACY_MIGRATIONS[1], migrate: () => { throw new Error('tile conversion exploded'); } };
    const resThrow = migrations.migrateRawSave(frozen, makeCtx(), { migrations: [migrations.LEGACY_MIGRATIONS[0], throwing, migrations.LEGACY_MIGRATIONS[2], migrations.LEGACY_MIGRATIONS[3]] });
    expect(resThrow).toEqual({
      ok: false,
      reason: 'migration-failed',
      error: 'migration v002-v003 failed: tile conversion exploded',
      failedStep: { from: 2, to: 3, name: 'v002-v003' },
      steps: [],
      foundVersion: 2,
      kind: 'legacy',
      originalVersion: 2,
    });
    expect(frozen).toEqual(before);

    // First step succeeds, second throws → only the first is reported as completed.
    const throwingSecond = { ...migrations.LEGACY_MIGRATIONS[2], migrate: () => { throw new Error('ledger exploded'); } };
    const resSecond = migrations.migrateRawSave(frozen, makeCtx(), { migrations: [migrations.LEGACY_MIGRATIONS[0], migrations.LEGACY_MIGRATIONS[1], throwingSecond, migrations.LEGACY_MIGRATIONS[3]] });
    expect(resSecond).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 3, to: 4, name: 'v003-v004' }, steps: [{ from: 2, to: 3, name: 'v002-v003' }], error: 'migration v003-v004 failed: ledger exploded' });

    const returnsNull = { ...migrations.LEGACY_MIGRATIONS[1], migrate: () => null };
    const resNull = migrations.migrateRawSave(raw, makeCtx(), { migrations: [migrations.LEGACY_MIGRATIONS[0], returnsNull, migrations.LEGACY_MIGRATIONS[2], migrations.LEGACY_MIGRATIONS[3]] });
    expect(resNull).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 2, to: 3, name: 'v002-v003' }, error: 'migration v002-v003 did not return a save object', steps: [] });

    const wrongVersion = { ...migrations.LEGACY_MIGRATIONS[1], migrate: (v2: any) => ({ ...v2, version: 9 }) };
    const resWrong = migrations.migrateRawSave(raw, makeCtx(), { migrations: [migrations.LEGACY_MIGRATIONS[0], wrongVersion, migrations.LEGACY_MIGRATIONS[2], migrations.LEGACY_MIGRATIONS[3]] });
    expect(resWrong).toMatchObject({ ok: false, reason: 'migration-failed', error: 'migration v002-v003 should produce a v3 save, got version 9', failedStep: { from: 2, to: 3, name: 'v002-v003' }, steps: [] });
    expect(raw).toEqual(before);
  });

  it('rejects envelope steps that break identity/format/version invariants or return a non-envelope', () => {
    const raw = makeEnvelope({ points: 10 });
    const before = structuredClone(raw);
    const run = (step: any, extra: Record<string, unknown> = {}) => migrations.migrateRawSave(raw, makeCtx(), { migrations: [...migrations.MIGRATIONS, step], targetVersion: 6, ...extra });
    const expectFailed = (step: any, pattern: RegExp) => {
      const res = run(step);
      expect(res.ok).toBe(false);
      expect(res.reason).toBe('migration-failed');
      expect(res.error).toMatch(pattern);
      expect(res.failedStep).toEqual({ from: 5, to: 6, name: 'v005-v006' });
      expect(res.steps).toEqual([]);
      expect(res).not.toHaveProperty('envelope');
      expect(res).not.toHaveProperty('payload');
      expect(raw).toEqual(before);
    };
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 6, revision: e.revision + 1 }) }, /must not change revision/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 6, playerId: PLAYER_B }) }, /must not change playerId/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 6, createdAt: LATER }) }, /must not change createdAt/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 6, format: 'other' }) }, /must keep envelope format/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 7 }) }, /should produce envelope schema v6, got 7/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: () => null }, /did not return an envelope object/);
    expectFailed({ from: 5, to: 6, name: 'v005-v006', migrate: () => 'envelope' }, /did not return an envelope object/);
    // Missing payload / metadata or a corrupt payload fails final validation and is attributed to the last step.
    const corrupt = run({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => ({ ...e, saveSchemaVersion: 6, payload: { ...e.payload, points: 'broken' } }) });
    expect(corrupt).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 5, to: 6, name: 'v005-v006' }, steps: [{ from: 5, to: 6, name: 'v005-v006' }], foundVersion: 5, kind: 'envelope', originalVersion: 5 });
    expect(corrupt.error).toMatch(/final validation/);
    expect(corrupt).not.toHaveProperty('envelope');
    const missingPayload = run({ from: 5, to: 6, name: 'v005-v006', migrate: (e: any) => { const { payload: _drop, ...rest } = e; return { ...rest, saveSchemaVersion: 6 }; } });
    expect(missingPayload).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 5, to: 6, name: 'v005-v006' }, steps: [{ from: 5, to: 6, name: 'v005-v006' }] });
    expect(missingPayload.error).toMatch(/final validation/);
    expect(raw).toEqual(before);
  });

  it('missing steps, ambiguous registries and jumpy steps fail structured before executing anything', () => {
    const raw = v2Raw();
    const before = structuredClone(raw);
    // Default registry targets 5; asking for 6 with v5→v6 missing fails without running legacy steps.
    const missing = migrations.migrateRawSave(raw, makeCtx(), { targetVersion: 6 });
    expect(missing).toMatchObject({ ok: false, reason: 'migration-failed', error: 'no migration registered from v5', missingFrom: 5, foundVersion: 2, kind: 'legacy', originalVersion: 2 });
    expect(missing).not.toHaveProperty('steps');
    expect(missing).not.toHaveProperty('envelope');
    expect(raw).toEqual(before);
    // Envelope input at v5 with target 7 but no envelope steps.
    const env = makeEnvelope();
    expect(migrations.migrateRawSave(env, makeCtx(), { targetVersion: 7 })).toMatchObject({ ok: false, reason: 'migration-failed', error: 'no migration registered from v5', missingFrom: 5, foundVersion: 5, kind: 'envelope', originalVersion: 5 });
    // A custom registry holding only envelope steps can migrate an envelope, not a legacy save.
    expect(migrations.migrateRawSave(env, makeCtx(), { migrations: [v5to6, v6to7], targetVersion: 7 }).ok).toBe(true);
    const legacyOnlyEnvelope = migrations.migrateRawSave(raw, makeCtx(), { migrations: [v5to6, v6to7], targetVersion: 7 });
    expect(legacyOnlyEnvelope).toMatchObject({ ok: false, reason: 'migration-failed', error: 'no migration registered from v2', missingFrom: 2, foundVersion: 2 });
    expect(legacyOnlyEnvelope).not.toHaveProperty('envelope');
    expect(raw).toEqual(before);
    // Ambiguous registry (two steps from v6) fails; earlier steps are not executed because planning happens first.
    const dup = { ...v6to7, name: 'v006-v007-alt' };
    expect(migrations.migrateRawSave(env, makeCtx(), { migrations: [...migrations.MIGRATIONS, v5to6, v6to7, dup], targetVersion: 7 })).toMatchObject({ ok: false, reason: 'migration-failed', missingFrom: 6, foundVersion: 5 });
    // A step jumping beyond the target is rejected at plan time.
    expect(migrations.migrateRawSave(env, makeCtx(), { migrations: [...migrations.MIGRATIONS, { from: 5, to: 9, name: 'v005-v009', migrate: (e: any) => e }], targetVersion: 7 })).toMatchObject({ ok: false, reason: 'migration-failed', missingFrom: 5 });
    expect(raw).toEqual(before);
  });
});

// ───────────────────────────────────────────── future envelope migrations (parameterized target)

describe('future-proof envelope migrations — custom registry v5 → v6 → v7', () => {
  const ctx = () => makeCtx();

  it('migrates an envelope v5 through v6 to v7 sequentially, preserving identity/revision/metadata and reporting the chain', () => {
    const env = makeEnvelope({ points: 42, lifetime: 84 });
    const { frozen, before } = frozenCopy(env);
    const res = migrations.migrateRawSave(frozen, ctx(), { migrations: customRegistry, targetVersion: 7 });
    expect(res.ok, res.error).toBe(true);
    expect(frozen).toEqual(before);
    expect(res.migrated).toBe(true);
    expect(res.kind).toBe('envelope');
    expect(res.fromVersion).toBe(5);
    expect(res.toVersion).toBe(7);
    expect(res.originalVersion).toBe(5);
    expect(res.steps).toEqual([
      { from: 5, to: 6, name: 'v005-v006' },
      { from: 6, to: 7, name: 'v006-v007' },
    ]);
    expect(res.envelope.saveSchemaVersion).toBe(7);
    expect(res.meta).toEqual(schema.envelopeMeta(res.envelope));
    expect(res.meta.saveSchemaVersion).toBe(7);
    // Metadata about the last actual write is not rewritten by a load-time migration.
    expect(res.envelope).toMatchObject({ format: 'dioramates.save', gameVersion: before.gameVersion, contentVersion: before.contentVersion, playerId: before.playerId, createdAt: before.createdAt, updatedAt: before.updatedAt, revision: before.revision });
    expect(res.envelope.revision).toBe(1);
    expect(res.payload).toMatchObject({ points: 42, lifetime: 84, futureSix: { added: true, tags: ['x'] }, autoSnapshots: true });
    expect(res.payload.points).toBe(42);
    expect(res.payload.futureSix).toEqual({ added: true, tags: ['x'] });
    // Every non-added field of the original payload survived.
    const { futureSix: _a, autoSnapshots: _b, ...restPayload } = res.payload;
    expect(restPayload).toEqual(before.payload);
    expect(res.envelope.payload).toBe(res.payload);
    // Validation against a parameterized supported version accepts it; production v5 refuses it as newer.
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toMatchObject({ ok: true });
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave })).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: 7, supportedVersion: 5 });
    expect(schema.isLoadableSave(res.envelope, { isPayloadValid: isPlausibleSave })).toBe(true);
    expect(schema.isLoadableSave(res.envelope, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toBe(true);
    // Re-running at target 7 is a pass-through; running at target 6 stops at v6 with only the first upgrade.
    const again = migrations.migrateRawSave(res.envelope, ctx(), { migrations: customRegistry, targetVersion: 7 });
    expect(again).toMatchObject({ ok: true, migrated: false, fromVersion: 7, toVersion: 7, originalVersion: 7, steps: [], kind: 'envelope' });
    expect(again.envelope).toEqual(res.envelope);
    expect(again.payload).toEqual(res.payload);
    const toSix = migrations.migrateRawSave(env, ctx(), { migrations: customRegistry, targetVersion: 6 });
    expect(toSix.ok, toSix.error).toBe(true);
    expect(toSix.steps).toEqual([{ from: 5, to: 6, name: 'v005-v006' }]);
    expect(toSix.toVersion).toBe(6);
    expect(toSix.envelope.saveSchemaVersion).toBe(6);
    expect(toSix.payload.futureSix).toEqual({ added: true, tags: ['x'] });
    expect('autoSnapshots' in toSix.payload).toBe(false);
    expect(schema.validateEnvelope(toSix.envelope, { isPayloadValid: isPlausibleSave, supportedVersion: 6 }).ok).toBe(true);
    // Starting from the v6 envelope, target 7 runs only the v6→v7 step.
    const fromSix = migrations.migrateRawSave(toSix.envelope, ctx(), { migrations: customRegistry, targetVersion: 7 });
    expect(fromSix.ok, fromSix.error).toBe(true);
    expect(fromSix.steps).toEqual([{ from: 6, to: 7, name: 'v006-v007' }]);
    expect(fromSix.fromVersion).toBe(6);
    expect(fromSix.toVersion).toBe(7);
    expect(fromSix.payload).toEqual(res.payload);
    // A future envelope beyond the target is still refused as newer (v8 vs target 7).
    const v8 = { ...structuredClone(res.envelope), saveSchemaVersion: 8 };
    const v8Before = structuredClone(v8);
    expect(migrations.migrateRawSave(v8, ctx(), { migrations: customRegistry, targetVersion: 7 })).toEqual({ ok: false, reason: 'newer-schema', error: 'save schema v8 is newer than supported v7', foundVersion: 8, supportedVersion: 7 });
    expect(v8).toEqual(v8Before);
  });

  it('runs the full legacy chain then the custom envelope steps for a legacy raw save targeting v7', () => {
    const raw = v2Raw();
    const res = migrations.migrateRawSave(raw, ctx(), { migrations: customRegistry, targetVersion: 7 });
    expect(res.ok, res.error).toBe(true);
    expect(res.kind).toBe('legacy');
    expect(res.migrated).toBe(true);
    expect(res.fromVersion).toBe(2);
    expect(res.toVersion).toBe(7);
    expect(res.originalVersion).toBe(2);
    expect(res.steps).toEqual([
      { from: 2, to: 3, name: 'v002-v003' },
      { from: 3, to: 4, name: 'v003-v004' },
      { from: 4, to: 5, name: 'v004-v005' },
      { from: 5, to: 6, name: 'v005-v006' },
      { from: 6, to: 7, name: 'v006-v007' },
    ]);
    expect(res.envelope.saveSchemaVersion).toBe(7);
    expect(res.envelope).toMatchObject({ playerId: `pl_${HEX_A}`, revision: 1, createdAt: NOW, updatedAt: NOW });
    const ts = parseSave(structuredClone(raw), realLegacy)!;
    const { futureSix: _a, autoSnapshots: _b, ...restPayload } = res.payload;
    expect(restPayload).toEqual(ts); // legacy semantics untouched by later steps
    expect(res.payload.futureSix).toEqual({ added: true, tags: ['x'] });
    expect(res.payload.autoSnapshots).toBe(true);
    expect(res.payload.points).toBe(raw.points);
    expect(schema.validateEnvelope(res.envelope, { isPayloadValid: isPlausibleSave, supportedVersion: 7 })).toMatchObject({ ok: true });
    // Idempotent at target 7.
    const again = migrations.migrateRawSave(res.envelope, ctx(), { migrations: customRegistry, targetVersion: 7 });
    expect(again).toMatchObject({ ok: true, migrated: false, envelope: res.envelope, payload: res.payload });
    // ctx.previous flows into the first envelope and survives the envelope steps unchanged (no revision drift).
    const withPrev = migrations.migrateRawSave(v1Raw(), makeCtx({ previous: { playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', revision: 9 } }), { migrations: customRegistry, targetVersion: 7 });
    expect(withPrev.ok, withPrev.error).toBe(true);
    expect(withPrev.steps).toHaveLength(6);
    expect(withPrev.envelope).toMatchObject({ playerId: PLAYER_B, createdAt: '2026-01-02T03:04:05.000Z', revision: 10, saveSchemaVersion: 7 });
    expect(withPrev.meta).toEqual(schema.envelopeMeta(withPrev.envelope));
  });

  it('an invalid intermediate/final payload from a future step is caught by final validation and reported with its step', () => {
    const raw = makeEnvelope({ points: 10 });
    const breaksPayload = { from: 6, to: 7, name: 'v006-v007', migrate: (env: any) => ({ ...env, saveSchemaVersion: 7, payload: { ...env.payload, points: 'seven' } }) };
    const res = migrations.migrateRawSave(raw, ctx(), { migrations: [...migrations.MIGRATIONS, v5to6, breaksPayload], targetVersion: 7 });
    expect(res).toMatchObject({ ok: false, reason: 'migration-failed', failedStep: { from: 6, to: 7, name: 'v006-v007' }, steps: [{ from: 5, to: 6, name: 'v005-v006' }, { from: 6, to: 7, name: 'v006-v007' }], foundVersion: 5, kind: 'envelope', originalVersion: 5 });
    expect(res.error).toMatch(/final validation/);
    expect(res).not.toHaveProperty('envelope');
    expect(raw.payload.points).toBe(10);
  });
});

// ───────────────────────────────────────────── portable backup container v1

describe('portable backup v1 — build and parse', () => {
  it('buildPortableBackup returns only the five container fields and a cloned, validated envelope — never paths, logs, settings or profile data', () => {
    const env = makeEnvelope({ points: 33, lifetime: 99 });
    const { frozen, before } = frozenCopy(env);
    const backup = schema.buildPortableBackup({ envelope: frozen, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    expect(Object.keys(backup)).toEqual(schema.PORTABLE_BACKUP_KEYS);
    expect(backup).toEqual({ format: 'dioramates-backup', backupVersion: 1, exportedAt: NOW, appVersion: '0.2.0-qa', envelope: before });
    expect(frozen).toEqual(before);
    expect(backup.envelope).not.toBe(frozen);
    expect(Object.keys(backup.envelope)).toEqual(schema.ENVELOPE_KEYS);
    // An envelope carrying extra junk is refused (never silently copied into the backup).
    expect(() => schema.buildPortableBackup({ envelope: { ...env, path: 'C:/Users/someone/save.json', logs: ['x'] }, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave })).toThrow(/envelope is invalid/);
    const serialized = JSON.stringify(backup);
    expect(serialized).not.toMatch(/save\.json|Users|PB_USER_DATA|language|tray/);
    expect(backup.envelope.payload.points).toBe(33);
    expect(backup.envelope.revision).toBe(1);
  });

  it('buildPortableBackup refuses invalid/newer envelopes and invalid container metadata with clear errors', () => {
    const env = makeEnvelope({ points: 33 });
    const good = { envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave };
    expect(() => schema.buildPortableBackup(null)).toThrow(/options/);
    for (const exportedAt of ['', 'today', '2026-02-30T00:00:00Z', 1_700_000_000_000]) {
      expect(() => schema.buildPortableBackup({ ...good, exportedAt }), String(exportedAt)).toThrow(/exportedAt/);
    }
    for (const appVersion of ['', ' ', 'x'.repeat(65), '0.2.0\nbeta', 5, null]) {
      expect(() => schema.buildPortableBackup({ ...good, appVersion }), String(appVersion)).toThrow(/appVersion/);
    }
    expect(() => schema.buildPortableBackup({ ...good, isPayloadValid: undefined })).toThrow(/isPayloadValid/);
    expect(() => schema.buildPortableBackup({ ...good, isPayloadValid: 'x' })).toThrow(/isPayloadValid/);

    let invalidErr: any;
    try { schema.buildPortableBackup({ ...good, envelope: { ...env, payload: { ...env.payload, points: 'bad' } } }); } catch (err) { invalidErr = err; }
    expect(invalidErr).toBeInstanceOf(Error);
    expect(invalidErr.message).toMatch(/envelope is invalid/);
    expect(invalidErr.reason).toBe('invalid');

    let newerErr: any;
    try { schema.buildPortableBackup({ ...good, envelope: { ...env, saveSchemaVersion: 6 } }); } catch (err) { newerErr = err; }
    expect(newerErr).toBeInstanceOf(Error);
    expect(newerErr.message).toMatch(/newer \(v6\) than supported v5/);
    expect(newerErr.reason).toBe('newer-schema');
    expect(newerErr.foundVersion).toBe(6);
    expect(newerErr.supportedVersion).toBe(5);

    // A parameterized supportedVersion lets a test build a v6 backup container from a v6-shaped envelope.
    const v6Backup = schema.buildPortableBackup({ ...good, envelope: { ...env, saveSchemaVersion: 6 }, supportedVersion: 7 });
    expect(v6Backup.envelope.saveSchemaVersion).toBe(6);
    expect(v6Backup.backupVersion).toBe(1);
    expect(() => schema.buildPortableBackup({ ...good, supportedVersion: 4 })).toThrow(/supportedVersion/);
  });

  it('parsePortableBackup accepts a canonical backup, returns the un-migrated envelope + metadata, and never mutates the input', () => {
    const env = makeEnvelope({ points: 33, lifetime: 99 });
    const backup = schema.buildPortableBackup({ envelope: env, exportedAt: LATER, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    const roundTripped = JSON.parse(JSON.stringify(backup));
    const { frozen, before } = frozenCopy(roundTripped);
    const res = schema.parsePortableBackup(frozen, { isPayloadValid: isPlausibleSave });
    expect(res.ok, res.error).toBe(true);
    expect(frozen).toEqual(before);
    expect(res.backup).toEqual(before);
    expect(res.backup).not.toBe(frozen);
    expect(res.backup.envelope).toBe(res.envelope);
    expect(res.envelope).toEqual(env);
    expect(res.payload).toEqual(env.payload);
    expect(res.payload).toBe(res.envelope.payload);
    expect(res.meta).toEqual(schema.envelopeMeta(env));
    expect(res.migrated).toBe(false);
    expect(res.fromVersion).toBe(5);
    expect(res.toVersion).toBe(5);
    expect(res.originalVersion).toBe(5);
    expect(res.kind).toBe('portable-backup');
    // The returned envelope feeds both migration and re-validation.
    expect(migrations.migrateRawSave(res.envelope, makeCtx())).toMatchObject({ ok: true, migrated: false, envelope: env });
    expect(schema.validateEnvelope(res.backup.envelope, { isPayloadValid: isPlausibleSave }).ok).toBe(true);
    expect(Object.keys(res.backup)).toEqual(schema.PORTABLE_BACKUP_KEYS);
  });

  it('parsePortableBackup returns newer-schema for a future embedded envelope (and lets a parameterized target accept and then migrate it)', () => {
    const env = makeEnvelope({ points: 12 });
    const backup = schema.buildPortableBackup({ envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    for (const version of [6, 99]) {
      const future = { ...structuredClone(backup), envelope: { ...structuredClone(backup.envelope), saveSchemaVersion: version } };
      const { frozen, before } = frozenCopy(future);
      const res = schema.parsePortableBackup(frozen, { isPayloadValid: isPlausibleSave });
      expect(res).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: version, supportedVersion: 5, scope: 'save' });
      expect(res.error).toMatch(/backup save schema/);
      expect(res).not.toHaveProperty('backup');
      expect(res).not.toHaveProperty('envelope');
      expect(res).not.toHaveProperty('payload');
      expect(frozen).toEqual(before);
    }
    // A v6 backup parsed for a v7-capable target is accepted un-migrated; the caller then migrates the envelope.
    const v6Backup = schema.buildPortableBackup({ envelope: { ...env, saveSchemaVersion: 6 }, exportedAt: NOW, appVersion: '0.3.0-qa', isPayloadValid: isPlausibleSave, supportedVersion: 7 });
    const parsed = schema.parsePortableBackup(v6Backup, { isPayloadValid: isPlausibleSave, supportedVersion: 7 });
    expect(parsed.ok, parsed.error).toBe(true);
    expect(parsed.migrated).toBe(false);
    expect(parsed.envelope.saveSchemaVersion).toBe(6);
    expect(parsed.fromVersion).toBe(6);
    expect(parsed.meta.saveSchemaVersion).toBe(6);
    const migrated = migrations.migrateRawSave(parsed.envelope, makeCtx(), { migrations: customRegistry, targetVersion: 7 });
    expect(migrated.ok, migrated.error).toBe(true);
    expect(migrated.migrated).toBe(true);
    expect(migrated.steps).toEqual([{ from: 6, to: 7, name: 'v006-v007' }]);
    expect(migrated.payload.autoSnapshots).toBe(true);
  });

  it('parsePortableBackup reports a newer backup container version separately from a newer embedded save schema', () => {
    const backup = schema.buildPortableBackup({ envelope: makeEnvelope(), exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    for (const backupVersion of [2, 7]) {
      const raw = { ...backup, backupVersion };
      const { frozen, before } = frozenCopy(raw);
      const res = schema.parsePortableBackup(frozen, { isPayloadValid: isPlausibleSave });
      expect(res).toMatchObject({ ok: false, reason: 'newer-schema', foundVersion: backupVersion, supportedVersion: 1, scope: 'backup' });
      expect(res.error).toMatch(/backupVersion/);
      expect(res).not.toHaveProperty('envelope');
      expect(frozen).toEqual(before);
    }
  });

  it('parsePortableBackup rejects malformed, foreign, oversized, extra-field and tampered backups with invalid', () => {
    const env = makeEnvelope({ points: 12 });
    const backup = schema.buildPortableBackup({ envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    const cases: Array<[string, unknown, RegExp?]> = [
      ['null', null],
      ['array', []],
      ['string', 'backup'],
      ['number', 7],
      ['wrong format', { ...backup, format: 'dioramates.save' }],
      ['missing format', (() => { const b = structuredClone(backup); delete b.format; return b; })()],
      ['backupVersion 0', { ...backup, backupVersion: 0 }],
      ['backupVersion string', { ...backup, backupVersion: '1' }],
      ['backupVersion float', { ...backup, backupVersion: 1.5 }],
      ['missing backupVersion', (() => { const b = structuredClone(backup); delete b.backupVersion; return b; })()],
      ['missing exportedAt', (() => { const b = structuredClone(backup); delete b.exportedAt; return b; })()],
      ['bad exportedAt', { ...backup, exportedAt: 'now' }],
      ['missing appVersion', (() => { const b = structuredClone(backup); delete b.appVersion; return b; })()],
      ['empty appVersion', { ...backup, appVersion: '' }],
      ['oversized appVersion', { ...backup, appVersion: 'v'.repeat(65) }],
      ['control appVersion', { ...backup, appVersion: '0.2\nbeta' }],
      ['missing envelope', (() => { const b = structuredClone(backup); delete b.envelope; return b; })()],
      ['envelope string', { ...backup, envelope: 'save' }],
      ['envelope array', { ...backup, envelope: [] }],
      ['extra path field', { ...backup, path: 'C:/Users/someone/AppData/Roaming/Dioramates/save.json' }, /unexpected backup field/],
      ['extra logs field', { ...backup, logs: ['exported'] }, /unexpected backup field/],
      ['extra settings field', { ...backup, settings: { language: 'th-TH' } }, /unexpected backup field/],
      ['tampered envelope payload', { ...backup, envelope: { ...env, payload: { ...env.payload, points: 'many' } } }, /backup envelope is invalid/],
      ['tampered envelope revision', { ...backup, envelope: { ...env, revision: -2 } }, /backup envelope is invalid/],
      ['tampered envelope extra field', { ...backup, envelope: { ...env, future: true } }, /backup envelope is invalid/],
    ];
    for (const [label, raw, pattern] of cases) {
      const { frozen, before } = frozenCopy(raw);
      let res: any;
      expect(() => { res = schema.parsePortableBackup(frozen, { isPayloadValid: isPlausibleSave }); }, label).not.toThrow();
      expect(res.ok, label).toBe(false);
      expect(res.reason, label).toBe('invalid');
      expect(typeof res.error, label).toBe('string');
      if (pattern) expect(res.error, label).toMatch(pattern);
      expect(res, label).not.toHaveProperty('backup');
      expect(res, label).not.toHaveProperty('envelope');
      expect(res, label).not.toHaveProperty('payload');
      expect(frozen, label).toEqual(before);
    }
    // Programmer errors throw: validator is mandatory; supportedVersion is bounded.
    expect(() => schema.parsePortableBackup(backup)).toThrow(/isPayloadValid/);
    expect(() => schema.parsePortableBackup(backup, {})).toThrow(/isPayloadValid/);
    expect(() => schema.parsePortableBackup(backup, { isPayloadValid: isPlausibleSave, supportedVersion: 4 })).toThrow(/supportedVersion/);
  });

  it('tolerates an embedded-data-URL journal payload (and opaque payloads) purely through the injected validator; the schema layer never strips the photo', () => {
    const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==';
    const payloadWithPhoto: any = {
      ...newSave(1_700_000_000_000),
      points: 12,
      journal: {
        version: 1,
        nextSeq: 2,
        entries: [{ seq: 1, at: 1_700_000_000_000, kind: 'snapshot', text: 'a small morning', snapshotId: 'snap-1' }],
        bonds: {},
        counters: {},
        achievements: {},
        discoveries: {},
        snapshots: [{ id: 'snap-1', at: 1_700_000_000_000, caption: 'sunrise', image: photo, auto: false, favorite: true }],
      },
    };
    const validator = vi.fn((p: any) => isPlausibleSave(p));
    const env = schema.buildEnvelope({ payload: payloadWithPhoto, meta: { gameVersion: '0.2.0-qa', contentVersion: 'content-test-hash' }, previous: null, nowIso: NOW, randomBytes: bytesA, isPayloadValid: validator });
    expect(validator).toHaveBeenCalledTimes(1);
    expect(validator.mock.calls[0][0]).toEqual(payloadWithPhoto);
    expect(validator.mock.calls[0][0]).not.toBe(payloadWithPhoto);
    const backup = schema.buildPortableBackup({ envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: validator });
    const fileText = JSON.stringify(backup, null, 2); // the exact bytes a backup file would hold
    expect(fileText).toContain(photo);
    const parsedFile = JSON.parse(fileText);
    const res = schema.parsePortableBackup(parsedFile, { isPayloadValid: validator });
    expect(res.ok, res.error).toBe(true);
    expect(res.payload.journal.snapshots[0].image).toBe(photo);
    expect(res.payload.journal.snapshots[0].caption).toBe('sunrise');
    expect(res.payload.journal.snapshots[0].favorite).toBe(true);
    expect(res.payload.points).toBe(12);
    expect(validator.mock.calls[validator.mock.calls.length - 1][0]).toEqual(payloadWithPhoto);
    // A validator refusing the same shape blocks build/parse; the schema layer itself imposes no payload-shape rule.
    const refusing = () => false;
    expect(() => schema.buildPortableBackup({ envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: refusing })).toThrow(/envelope is invalid/);
    expect(schema.parsePortableBackup(parsedFile, { isPayloadValid: refusing })).toMatchObject({ ok: false, reason: 'invalid' });
    expect(schema.validateEnvelope(env, { isPayloadValid: refusing })).toMatchObject({ ok: false, reason: 'invalid' });
    // Completely opaque payloads are fine when the injected validator accepts them (only metadata/payload transport is this module's job).
    const opaque = { kind: 'future-photo-album', blobs: [photo], note: 'data:image/png;base64,AAAA' };
    const acceptOpaque = (p: any) => p.kind === 'future-photo-album';
    const opaqueEnv = schema.buildEnvelope({ payload: opaque, meta: { gameVersion: '1.0.0', contentVersion: 'c' }, previous: null, nowIso: NOW, randomBytes: bytesA, isPayloadValid: acceptOpaque });
    const opaqueBackup = schema.buildPortableBackup({ envelope: opaqueEnv, exportedAt: NOW, appVersion: '1.0.0', isPayloadValid: acceptOpaque });
    const opaqueParsed = schema.parsePortableBackup(JSON.parse(JSON.stringify(opaqueBackup)), { isPayloadValid: acceptOpaque });
    expect(opaqueParsed.ok).toBe(true);
    expect(opaqueParsed.payload).toEqual(opaque);
  });
});

// ───────────────────────────────────────────── safe display summaries

describe('summarizePayload / sanitizeMeta — safe display helpers (UI & import preview)', () => {
  it('summarizePayload reports bounded counts for a realistic save and additions from journal/transactions', () => {
    const raw = v4Raw();
    const payload: any = {
      ...raw,
      journal: {
        version: 1,
        nextSeq: 2,
        entries: [{ seq: 1, at: 1, kind: 'moment', text: 'hi' }],
        bonds: {},
        counters: {},
        achievements: { 'first-hatch': 1, 'level-2': 2 },
        discoveries: {},
        snapshots: [{ id: 's', at: 1, caption: '', image: 'data:image/png;base64,AAAA', auto: false, favorite: false }],
      },
    };
    const summary = schema.summarizePayload(payload);
    expect(summary).toEqual({
      points: 512.5,
      lifetime: 2048,
      lastSeen: raw.lastSeen,
      creatures: 3,
      eggs: 1,
      unlocks: 2,
      tiles: 3,
      placedTiles: 2,
      objects: 2,
      skins: 2,
      journalEntries: 1,
      achievements: 2,
      snapshots: 1,
      receipts: 2,
    });
    expect(schema.summarizePayload(newSave(123))).toMatchObject({ points: 0, lifetime: 0, creatures: 0, eggs: 0, tiles: 0, placedTiles: 0, objects: 0, skins: 0, journalEntries: 0, achievements: 0, snapshots: 0, receipts: 0 });
    // lastSeen 0 is a legitimate timestamp (epoch 0), not null.
    expect(schema.summarizePayload({ lastSeen: 0 }).lastSeen).toBe(0);
  });

  it('summarizePayload never throws or reports unsafe values for garbage/tampered payloads', () => {
    for (const payload of [undefined, null, [], 'x', 42, true, {}, { points: -5, lifetime: Number.NaN, lastSeen: -Infinity, creatures: 'many', collection: null, incubator: 5, transactions: [], journal: 'yes' }]) {
      let summary: any;
      expect(() => { summary = schema.summarizePayload(payload); }).not.toThrow();
      expect(Object.keys(summary).sort()).toEqual(['achievements', 'creatures', 'eggs', 'journalEntries', 'lastSeen', 'lifetime', 'objects', 'placedTiles', 'points', 'receipts', 'skins', 'snapshots', 'tiles', 'unlocks']);
      for (const key of ['points', 'lifetime']) {
        expect(Number.isFinite(summary[key])).toBe(true);
        expect(summary[key]).toBeGreaterThanOrEqual(0);
      }
      for (const key of ['creatures', 'eggs', 'unlocks', 'tiles', 'placedTiles', 'objects', 'skins', 'journalEntries', 'achievements', 'snapshots', 'receipts']) {
        expect(Number.isSafeInteger(summary[key]), key).toBe(true);
        expect(summary[key], key).toBeGreaterThanOrEqual(0);
      }
      expect(summary.lastSeen === null || (Number.isFinite(summary.lastSeen) && summary.lastSeen >= 0)).toBe(true);
    }
    const hostile = schema.summarizePayload(JSON.parse('{"points":-1,"lifetime":1e400,"lastSeen":-9,"collection":{"tiles":[{"placed":{"col":0}},null,{"placed":null},{"placed":"x"}],"objects":"nope"},"journal":{"achievements":["a","b"],"entries":{},"snapshots":null},"transactions":{"receipts":{}}}'));
    expect(hostile).toMatchObject({ points: 0, lifetime: 0, lastSeen: null, tiles: 4, placedTiles: 1, objects: 0, achievements: 0, journalEntries: 0, snapshots: 0, receipts: 0 });
    // -0 is normalized to 0 so UI comparisons never see negative zero.
    expect(Object.is(schema.summarizePayload({ points: -0, lifetime: -0, lastSeen: -0 }).points, 0)).toBe(true);
    expect(Object.is(schema.summarizePayload({ lastSeen: -0 }).lastSeen, 0)).toBe(true);
  });

  it('sanitizeMeta preserves valid metadata and degrades hostile/invalid metadata predictably without throwing', () => {
    const env = makeEnvelope({ points: 5 });
    expect(schema.sanitizeMeta(env)).toEqual(schema.envelopeMeta(env));
    expect(schema.sanitizeMeta(schema.envelopeMeta(env))).toEqual(schema.envelopeMeta(env));
    expect(schema.sanitizeMeta(undefined)).toEqual({ format: '', saveSchemaVersion: null, gameVersion: '', contentVersion: '', playerId: '', createdAt: null, updatedAt: null, revision: null });
    expect(schema.sanitizeMeta(null)).toEqual(schema.sanitizeMeta(undefined));
    expect(schema.sanitizeMeta([])).toEqual(schema.sanitizeMeta(undefined));
    expect(schema.sanitizeMeta('save')).toEqual(schema.sanitizeMeta(undefined));
    const hostile: any = {
      format: `dioramates.save\n${'f'.repeat(100)}`,
      saveSchemaVersion: '5',
      gameVersion: `  v1\u0001\u0007\n\tbad ${'g'.repeat(100)}  `,
      contentVersion: `c\r\n\u0002${'h'.repeat(200)}`,
      playerId: `bad\u0001\nid ${'p'.repeat(100)}`,
      createdAt: '2026-02-30T00:00:00Z',
      updatedAt: '2026-12-18T19:00:00+07:00',
      revision: -1,
    };
    const safe = schema.sanitizeMeta(hostile);
    expect(safe.format.length).toBeLessThanOrEqual(64);
    expect(safe.format).not.toMatch(/[\u0000-\u001f]/);
    expect(safe.gameVersion.length).toBeLessThanOrEqual(64);
    expect(safe.gameVersion).toMatch(/^v1 bad/);
    expect(safe.gameVersion).not.toMatch(/[\u0000-\u001f]/);
    expect(safe.contentVersion.length).toBeLessThanOrEqual(96);
    expect(safe.contentVersion).not.toMatch(/[\u0000-\u001f]/);
    expect(safe.playerId.length).toBeLessThanOrEqual(64);
    expect(safe.playerId).not.toMatch(/[\u0000-\u001f]/);
    expect(safe.playerId).toMatch(/^bad id/);
    expect(safe.createdAt).toBeNull(); // rolled-over date is not valid metadata
    expect(safe.updatedAt).toBe('2026-12-18T19:00:00+07:00');
    expect(safe.saveSchemaVersion).toBeNull();
    expect(safe.revision).toBeNull();
    // Long-but-valid strings are simply truncated for display; invalid players are never treated as valid ids.
    const longValid = schema.sanitizeMeta({ gameVersion: 'g'.repeat(64), contentVersion: 'c'.repeat(96), playerId: `pl_${'a'.repeat(24)}`, revision: 0, saveSchemaVersion: 0, format: 'dioramates.save' });
    expect(longValid).toEqual({ format: 'dioramates.save', saveSchemaVersion: 0, gameVersion: 'g'.repeat(64), contentVersion: 'c'.repeat(96), playerId: `pl_${'a'.repeat(24)}`, createdAt: null, updatedAt: null, revision: 0 });
    const truncated = schema.sanitizeMeta({ gameVersion: 'g'.repeat(100), contentVersion: 'c'.repeat(200), playerId: `pl_${'a'.repeat(100)}` });
    expect(truncated.gameVersion).toHaveLength(64);
    expect(truncated.contentVersion).toHaveLength(96);
    expect(truncated.playerId).toHaveLength(64);
    expect(truncated.playerId.startsWith('pl_')).toBe(true);
    // It works on raw envelopes, validated meta, legacy saves and backups as import previews (never throws).
    const backup = schema.buildPortableBackup({ envelope: env, exportedAt: NOW, appVersion: '0.2.0-qa', isPayloadValid: isPlausibleSave });
    expect(schema.sanitizeMeta(backup.envelope)).toEqual(schema.envelopeMeta(env));
    expect(schema.sanitizeMeta(v4Raw())).toMatchObject({ format: '', saveSchemaVersion: null, gameVersion: '', playerId: '', revision: null });
  });
});
