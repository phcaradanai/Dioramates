/**
 * Central application / profile identity helpers.
 *
 * - Application files live in the install directory (Program Files / per-user Programs / repo checkout for dev).
 * - Player data lives under the OS user-data root: `app.getPath('appData')/Dioramates` (Windows: %APPDATA%\Dioramates).
 *   This is an explicit stable identity independent of where the executable is installed and of npm's package `name`.
 *   Packaged builds from the previous productName already used `%APPDATA%/Dioramates`; dev builds used Electron's
 *   default `%APPDATA%/pocket-biomes`, which is discovered and copied (original left untouched) on first run.
 * - The application version comes only from package.json / Electron `app.getVersion()`; nothing here duplicates it.
 * - The content catalog version is a deterministic digest of the canonical content JSON tree, independent of the app
 *   version and of save schema version.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const APP_DISPLAY_NAME = 'DIORAMATES';
const APP_ID = 'com.dioramates.pocketbiomes';
const APP_PUBLISHER = 'Dioramates';
const CANONICAL_PROFILE_DIRNAME = 'Dioramates';
const LEGACY_DEV_PROFILE_DIRNAME = 'pocket-biomes';
const RELEASE_CHANNEL = 'local';
const PROFILE_ENTRIES = ['save.json', 'save.backup.json', 'settings.json', 'backups', 'snapshots', 'metadata'];

/** Hash the working content JSON tree: sorted POSIX relative path + bytes. Format `sha256:<16 hex>`. */
function computeContentVersion(contentDir) {
  const root = path.resolve(contentDir);
  const files = [];
  const walk = (dir, rel) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(abs, r);
      else if (e.isFile() && e.name.endsWith('.json')) files.push({ abs, rel: r });
    }
  };
  walk(root, '');
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(f.rel).update('\0').update(fs.readFileSync(f.abs)).update('\n');
  return { version: `sha256:${h.digest('hex').slice(0, 16)}`, files: files.length };
}

/** Resolve the canonical player-data root. PB_USER_DATA overrides everything (isolated tests/QA). */
function resolveProfileRoot({ appDataDir, userDataEnv, fallbackUserDataDir } = {}) {
  if (userDataEnv) return { root: path.resolve(String(userDataEnv)), isolated: true, legacyDir: null };
  if (!appDataDir) {
    if (!fallbackUserDataDir) throw new Error('appDataDir or fallbackUserDataDir is required');
    return { root: path.resolve(fallbackUserDataDir), isolated: false, legacyDir: null };
  }
  const root = path.resolve(appDataDir, CANONICAL_PROFILE_DIRNAME);
  const legacy = path.resolve(appDataDir, LEGACY_DEV_PROFILE_DIRNAME);
  return { root, isolated: false, legacyDir: legacy === root ? null : legacy };
}

/**
 * One-time discovery of a legacy dev profile. Only copies player-owned entries into a canonically empty profile and
 * never deletes or rewrites the legacy directory. If the canonical profile already has any player entry, nothing is
 * copied. Returns { copied:boolean, entries:string[] }.
 */
function migrateLegacyDevProfile(canonicalRoot, legacyRoot, opts = {}) {
  if (!canonicalRoot || !legacyRoot || path.resolve(canonicalRoot) === path.resolve(legacyRoot)) return { copied: false, entries: [] };
  const exists = opts.existsSync ?? fs.existsSync;
  const mkdir = opts.mkdirSync ?? fs.mkdirSync;
  const cp = opts.cpSync ?? fs.cpSync;
  const readdir = opts.readdirSync ?? fs.readdirSync;
  if (!exists(legacyRoot)) return { copied: false, entries: [] };
  try {
    const canonicalEntries = exists(canonicalRoot) ? readdir(canonicalRoot) : [];
    if (canonicalEntries.some((n) => PROFILE_ENTRIES.includes(n) || /^save\.(corrupt|pre-)/.test(n))) return { copied: false, entries: [] };
    const entries = [];
    for (const name of readdir(legacyRoot)) {
      if (!PROFILE_ENTRIES.includes(name) && !/^save\.corrupt-.*\.json$/.test(name)) continue;
      const src = path.join(legacyRoot, name);
      const dst = path.join(canonicalRoot, name);
      if (exists(dst)) continue;
      mkdir(canonicalRoot, { recursive: true });
      cp(src, dst, { recursive: true, force: false, errorOnExist: false });
      entries.push(name);
    }
    return { copied: entries.length > 0, entries };
  } catch (err) {
    return { copied: false, entries: [], error: err && err.message ? err.message : String(err) };
  }
}

module.exports = {
  APP_DISPLAY_NAME, APP_ID, APP_PUBLISHER, CANONICAL_PROFILE_DIRNAME, LEGACY_DEV_PROFILE_DIRNAME, RELEASE_CHANNEL,
  computeContentVersion, resolveProfileRoot, migrateLegacyDevProfile,
};
