#!/usr/bin/env node
/**
 * Dioramates — deterministic QA fixtures for the real installed upgrade / recovery tests.
 *
 * These are TEST fixtures only. They never contain real player data and are only ever written into the isolated
 * PB_USER_DATA profile directories created by install-upgrade-e2e.mjs (or into the ignored/durable QA fixture folder
 * when the CLI is run directly).
 *
 * Fixtures:
 *   legacy-v4-seed.json   A bare legacy `PlayerSaveData` v4 object (`version: 4`, no envelope) built from the gameplay
 *                         `newSave()` with generous QA currency and onboarding already done. It is written to an isolated
 *                         old-profile as `save.json`; the REAL previous app (0.1.0-qa, base e978a72b) loads it, performs
 *                         old-app purchases/placement writes and saves it back in its own legacy format — that
 *                         old-app-written bare v4 file is what the new 0.2.0 app then migrates on upgrade.
 *   corrupt-primary-garbage.bin / interrupted-primary-truncated.bin
 *                         Sample damaged primaries derived from a representative envelope v5 (for documentation and
 *                         `--emit`). The E2E itself corrupts the live copied envelope of the scenario profile, using
 *                         the same two helpers, so the bytes under test are exactly the player's real save bytes.
 *
 * CLI: node tools/release/qa-fixtures.mjs [--out=reports/production/release/qa-fixtures] [--now=<epoch-ms>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, abs, rel, nowIso, parseCli } from './lib.mjs';

let newSaveFn = null;
async function loadNewSave() {
  if (newSaveFn) return newSaveFn;
  const mod = await import(pathToFileURL(path.join(ROOT, 'src/core/economy.ts')).href);
  if (typeof mod.newSave !== 'function') throw new Error('src/core/economy.ts no longer exports newSave()');
  newSaveFn = mod.newSave;
  return newSaveFn;
}
/** Synchronous once `prepare()` has loaded the gameplay helper (install-upgrade-e2e awaits prepare() first). */
export function buildLegacySeed({ now = Date.now(), points = 50000, lifetime = 50000, onboarding = 'done' } = {}) {
  if (!newSaveFn) throw new Error('qa-fixtures not prepared: await prepareFixtures() before buildLegacySeed()');
  const base = newSaveFn(now);
  if (base.version !== 4) throw new Error(`unexpected gameplay payload version ${base.version} from newSave(); legacy fixtures require bare v4`);
  return { ...JSON.parse(JSON.stringify(base)), points, lifetime, onboarding };
}
/** A bare legacy v4 save accepted by the old app and by `isPlausibleSave` / the migration engine. */
export async function prepareFixtures() { await loadNewSave(); }
export async function makeLegacyV4SeedAsync(opts = {}) { await loadNewSave(); return buildLegacySeed(opts); }

/** Damaged primary bytes, mode 'garbage': invalid JSON / invalid UTF-8, as if foreign bytes overwrote the save. */
export function corruptPrimaryBytes(raw, mode = 'garbage') {
  const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(String(raw), 'utf8');
  if (mode === 'garbage') {
    return Buffer.concat([
      Buffer.from('{"format":"dioramates.save","saveSchemaVersion":5,"payload":', 'utf8'),
      Buffer.from([0x00, 0x01, 0x02, 0xfe, 0xff, 0x7b, 0x22]),
      Buffer.from('DIORAMATES_QA_CORRUPT_PRIMARY_NOT_A_SAVE', 'utf8'),
    ]);
  }
  if (mode === 'truncated') {
    // An interrupted write leaves only a prefix of the real envelope: valid UTF-8 prefix, incomplete JSON.
    return buf.subarray(0, Math.max(16, Math.floor(buf.length * 0.37)));
  }
  throw new Error(`unknown corrupt mode: ${mode}`);
}

/** Name an orphan temp file shaped like the store's atomic-write temp files (used by the interrupted-save scenario). */
export function orphanTempName(now = Date.now()) {
  return `save.json.${process.pid}.${now}.deadbeef.tmp`;
}

/** Build a representative envelope v5 (not used by the E2E scenarios; only for the documented sample fixtures). */
export async function makeSampleEnvelope({ version = '0.2.0', now = Date.now() } = {}) {
  await loadNewSave();
  const { createRequire } = await import('node:module');
  const req = createRequire(path.join(ROOT, 'package.json'));
  const { buildEnvelope } = req('./electron/save-schema.cjs');
  const { isPlausibleSave } = req('./electron/save-store.cjs');
  const { computeContentVersion } = req('./electron/app-info.cjs');
  const payload = { ...buildLegacySeed({ now, points: 4321, lifetime: 9001 }), onboarding: 'done' };
  const contentVersion = computeContentVersion(path.join(ROOT, 'content')).version;
  return buildEnvelope({
    payload,
    meta: { gameVersion: version, contentVersion },
    previous: null,
    nowIso: new Date(now).toISOString(),
    playerId: `pl_${'f'.repeat(24)}`,
    isPayloadValid: isPlausibleSave,
  });
}

async function main() {
  const cli = parseCli();
  if (cli.has('help') || cli.argv.includes('-h')) {
    console.log('Usage: node tools/release/qa-fixtures.mjs [--out=reports/production/release/qa-fixtures] [--now=<epoch-ms>]');
    console.log('Writes test-only fixtures: legacy-v4-seed.json, sample envelope v5, corrupt/interrupted primary samples. No real player data.');
    process.exit(0);
  }
  const out = abs(cli.val('out', 'reports/production/release/qa-fixtures'));
  const now = Number(cli.val('now', Date.now())) || Date.now();
  fs.mkdirSync(out, { recursive: true });
  await prepareFixtures();
  const seed = buildLegacySeed({ now, points: 50000, lifetime: 50000, onboarding: 'done' });
  fs.writeFileSync(path.join(out, 'legacy-v4-seed.json'), JSON.stringify(seed, null, 2) + '\n');
  const envelope = await makeSampleEnvelope({ now });
  const envRaw = Buffer.from(JSON.stringify(envelope, null, 2), 'utf8');
  fs.writeFileSync(path.join(out, 'sample-envelope-v5.json'), envRaw);
  const garbage = corruptPrimaryBytes(envRaw, 'garbage');
  const truncated = corruptPrimaryBytes(envRaw, 'truncated');
  fs.writeFileSync(path.join(out, 'corrupt-primary-garbage.bin'), garbage);
  fs.writeFileSync(path.join(out, 'interrupted-primary-truncated.bin'), truncated);
  console.log(`[qa-fixtures] wrote ${rel(out)}/: legacy-v4-seed.json (version=${seed.version}, points=${seed.points}, onboarding=${seed.onboarding}), sample-envelope-v5.json (schema=${envelope.saveSchemaVersion}, payload v${envelope.payload.version}), corrupt-primary-garbage.bin (${garbage.length} B), interrupted-primary-truncated.bin (${truncated.length} B)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'tools/release/qa-fixtures.mjs')) {
  main().catch((e) => { console.error('[qa-fixtures] ' + (e?.stack ?? e)); process.exit(1); });
}
