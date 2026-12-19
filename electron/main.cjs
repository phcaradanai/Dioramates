/**
 * Pocket Biomes desktop shell (Bible 09). A frameless, transparent, always-on-top corner window that runs
 * the same PocketWorld as the Studio. Content is read LIVE from the repo (content/ or approved/) through
 * the pb:// protocol and hot-reloaded on change, so Studio saves appear here without a restart.
 *
 *   electron .                 production page from dist/ (run `vite build` first; `npm run desktop` does both)
 *   electron . --dev           load the Vite dev server page (http://localhost:5173/desktop.html)
 *   electron . --selftest=30   measure every quality tier (active + idle phases) → reports/perf-desktop.json
 *   electron . --selftest=30 --tiers=medium,high --phases=active --out=run.json   a focused run (A/B work): only those tiers and phases
 *   electron . --e2e=hotreload     edit content/ like a Studio save, time the running window's update → reports/e2e-hotreload.json
 *   electron . --e2e=clickthrough  synthetic pointer over empty desktop vs the diorama → reports/e2e-clickthrough.json
 */
'use strict';
const { app, BrowserWindow, protocol, net, ipcMain, Tray, Menu, nativeImage, screen, shell, globalShortcut, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
const { SaveStore, writeFileAtomic, isPlausibleSave } = require('./save-store.cjs');
const { PersistentSaveStore } = require('./persistent-save-store.cjs');
const APP_INFO = require('./app-info.cjs');
const { SAVE_SCHEMA_VERSION, SAVE_FORMAT, classifySave, validateEnvelope, buildEnvelope, envelopeMeta, buildPortableBackup, parsePortableBackup, summarizePayload, sanitizeMeta } = require('./save-schema.cjs');
const { migrateRawSave } = require('./save-migrations.cjs');
const { UpdateService, safeFeedUrl } = require('./update-service.cjs');
const { createStartupLog, errorSummary } = require('./startup-log.cjs');
const { normalizeWindowBounds } = require('./window-bounds.cjs');
const windowPresets = require('./window-presets.cjs');
const { SnapshotMediaStore } = require('./snapshot-store.cjs');
const { createShellI18n } = require('./i18n.cjs');

// Shell copy (tray menu + native dialogs) reads the same catalogs as the renderer. The locale list
// is shared through locales/locales.json; a new language needs only catalogs + that config entry.
function systemLanguageTags() {
  try {
    if (typeof app.getPreferredSystemLanguages === 'function') {
      const list = app.getPreferredSystemLanguages();
      if (Array.isArray(list) && list.length) return list;
    }
    return [app.getLocale()];
  } catch {
    return [];
  }
}
const LOCALES_DIR = app.isPackaged ? path.join(process.resourcesPath, 'locales') : path.resolve(__dirname, '..', 'locales');
const i18n = createShellI18n({ localesDir: LOCALES_DIR, systemLanguage: systemLanguageTags() });
const shellMessage = (key, fallback) => (i18n.has(key) ? i18n.t(key) : fallback);

// e2e playtests point the app at an isolated profile without touching %APPDATA% (harmless in prod: unset)
const WANTS_SELFTEST_OR_E2E = process.argv.slice(1).some((a) => a === '--selftest' || a.startsWith('--selftest=') || a.startsWith('--e2e='));
const WANTS_PROFILE_INFO = process.argv.slice(1).includes('--profile-info');
let PROFILE_ISOLATED = false;
let legacyProfileDiscovery = null;
const OS_APP_DATA = app.getPath('appData');
const CANONICAL_PROFILE_DIR = path.resolve(OS_APP_DATA, APP_INFO.CANONICAL_PROFILE_DIRNAME);
if (process.env.PB_USER_DATA) {
  try {
    const isolated = path.resolve(process.env.PB_USER_DATA);
    fs.mkdirSync(isolated, { recursive: true });
    app.setPath('userData', isolated);
    PROFILE_ISOLATED = true;
  } catch (err) {
    // Fail closed: never fall back to the real player profile when an explicitly isolated/trial profile is unusable.
    const attempted = String(process.env.PB_USER_DATA).replace(/[\r\n]/g, ' ').slice(0, 260);
    try { console.error('[pb] cannot use PB_USER_DATA:', err && err.message ? err.message : err); } catch { /* no console */ }
    if (!WANTS_SELFTEST_OR_E2E) {
      try { dialog.showErrorBox(i18n.t('shell.dialog.profile.title'), i18n.t('shell.dialog.profile.body', { folder: attempted, reason: errorSummary(err).slice(0, 300) })); } catch { /* dialog unavailable */ }
    }
    process.exit(1);
  }
} else {
  // Stable player-data identity independent of the install directory and of Electron's dev app name. Packaged builds
  // already used %APPDATA%/Dioramates; a legacy dev profile at %APPDATA%/pocket-biomes is copied once (original left
  // untouched) when the canonical profile has no player entries yet.
  try {
    app.setPath('userData', CANONICAL_PROFILE_DIR);
  } catch (err) {
    try { console.error('[pb] cannot set canonical player-data folder:', err && err.message ? err.message : err); } catch { /* no console */ }
    if (!WANTS_SELFTEST_OR_E2E) {
      try { dialog.showErrorBox(i18n.t('shell.dialog.profile.title'), i18n.t('shell.dialog.profile.body', { folder: CANONICAL_PROFILE_DIR, reason: errorSummary(err).slice(0, 300) })); } catch { /* dialog unavailable */ }
    }
    process.exit(1);
  }
  if (WANTS_PROFILE_INFO) {
    // Read-only diagnostic: never copy a legacy profile or write anything while reporting the canonical path.
    legacyProfileDiscovery = { copied: false, entries: [], skipped: 'profile-info' };
  } else {
    try {
      legacyProfileDiscovery = APP_INFO.migrateLegacyDevProfile(CANONICAL_PROFILE_DIR, path.resolve(OS_APP_DATA, APP_INFO.LEGACY_DEV_PROFILE_DIRNAME));
    } catch (err) { legacyProfileDiscovery = { copied: false, entries: [], error: errorSummary(err) }; }
  }
}

if (WANTS_PROFILE_INFO) {
  // Diagnostic only: print resolved identity/paths/versions as ONE JSON line and exit without creating a profile,
  // writing logs, copying legacy data or acquiring any lock. Run with PB_USER_DATA=<isolated> for QA path checks.
  try {
    const contentDir = app.isPackaged ? path.join(process.resourcesPath, 'content') : path.resolve(__dirname, '..', 'content');
    let contentInfo = { version: 'sha256:unavailable', files: 0 };
    try { contentInfo = APP_INFO.computeContentVersion(contentDir); } catch { /* reported as unavailable */ }
    process.stdout.write(`${JSON.stringify({
      appName: APP_INFO.APP_DISPLAY_NAME, appId: APP_INFO.APP_ID, appVersion: app.getVersion(), packaged: app.isPackaged, channel: APP_INFO.RELEASE_CHANNEL,
      electron: process.versions.electron, userData: app.getPath('userData'), canonicalProfileDir: CANONICAL_PROFILE_DIR, profileIsolated: PROFILE_ISOLATED,
      legacyProfileCopied: false, legacyProfileDiscovery: 'skipped-for-diagnostic',
      saveSchemaVersion: SAVE_SCHEMA_VERSION, saveFormat: SAVE_FORMAT, contentVersion: contentInfo.version, contentFiles: contentInfo.files,
      appPath: app.getAppPath(), exitAfterDiagnostic: true,
    })}\n`);
  } catch (err) { try { process.stderr.write(`profile-info failed: ${errorSummary(err)}\n`); } catch { /* closed */ } }
  app.exit(0);
}

// ───────────────────────────────────────────── startup diagnostics (bounded, local only, best-effort scrubbed error text)
const startupLog = createStartupLog({ dir: path.join(app.getPath('userData'), 'logs') });
const BOOT_AT = Date.now();
let appReadyCompleted = false;
let fatalExitStarted = false;
startupLog.info('boot', 'shell starting', { version: app.getVersion(), electron: process.versions.electron, chromium: process.versions.chrome, node: process.versions.node, packaged: app.isPackaged, platform: process.platform, arch: process.arch });
startupLog.info('profile', PROFILE_ISOLATED ? 'isolated profile in use' : 'default player profile', { path: app.getPath('userData'), logPath: startupLog.path || 'unavailable' });
if (legacyProfileDiscovery && (legacyProfileDiscovery.copied || legacyProfileDiscovery.error)) startupLog.info('profile', 'legacy dev profile discovery', { copied: !!legacyProfileDiscovery.copied, entries: legacyProfileDiscovery.entries || [], error: legacyProfileDiscovery.error || null });
function reportFatal(stage, err) {
  if (fatalExitStarted) return;
  fatalExitStarted = true;
  startupLog.fatal(stage, err);
  try { console.error(`[pb] fatal ${stage}:`, err); } catch { /* no console attached */ }
  if (!WANTS_SELFTEST_OR_E2E) {
    try {
      const title = appReadyCompleted ? i18n.t('shell.dialog.fatal.title.running') : i18n.t('shell.dialog.fatal.title.starting');
      const intro = appReadyCompleted ? i18n.t('shell.dialog.fatal.intro.running') : i18n.t('shell.dialog.fatal.intro.starting');
      dialog.showErrorBox(title, i18n.t('shell.dialog.fatal.body', { intro, detail: errorSummary(err).slice(0, 420), log: startupLog.path || i18n.t('shell.dialog.log_unavailable') }));
    } catch { /* dialog unavailable; the log and exit code still record the failure */ }
  }
  try { app.exit(1); } catch { process.exit(1); }
}
process.on('uncaughtException', (err) => reportFatal('uncaught-exception', err));
process.on('unhandledRejection', (reason) => { const err = reason && reason.stack ? reason : new Error(String(reason)); reportFatal('unhandled-rejection', err); });
process.on('exit', (code) => { startupLog.info('exit', 'process exiting', { code }); });

const PACKAGED = app.isPackaged;
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
// packaged builds ship content/ as an extraResource next to app/; dev reads the repo folders
const DIRS = { working: PACKAGED ? path.join(process.resourcesPath, 'content') : path.join(ROOT, 'content'), approved: path.join(ROOT, 'approved') };
const REPORTS = path.join(ROOT, 'reports');
const CONTENT_VERSION_INFO = (() => { try { return APP_INFO.computeContentVersion(DIRS.working); } catch { return { version: 'sha256:unavailable', files: 0 }; } })();
const CONTENT_VERSION = CONTENT_VERSION_INFO.version;
const APP_RELEASE_CHANNEL = APP_INFO.RELEASE_CHANNEL;

const argv = process.argv.slice(1);
const flag = (name) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return undefined;
  const eq = hit.indexOf('=');
  return eq < 0 ? true : hit.slice(eq + 1);
};
const DEV = !!flag('dev');
const SELFTEST = flag('selftest') ? Number(flag('selftest')) || 30 : 0;
const ONLY_TIERS = typeof flag('tiers') === 'string' ? flag('tiers').split(',') : null;
const ONLY_PHASES = typeof flag('phases') === 'string' ? flag('phases').split(',') : null;
const ONLY_WEATHER = flag('weather');
const HABITAT_REGISTRY = JSON.parse(fs.readFileSync(path.join(DIRS.working, 'registry.json'), 'utf8'));
const HABITAT_IDS = Object.keys(HABITAT_REGISTRY.habitats);
const SCENE_FLAG = typeof flag('scene') === 'string' ? flag('scene') : null;
const WORLD_FLAG = typeof flag('world') === 'string' ? flag('world') : null;
/** `--trial=gacha` runs the isolated trial economy/gacha profile. It only works on an isolated profile (PB_USER_DATA) so a real save is never touched. */
const TRIAL = flag('trial') === 'gacha' && !!process.env.PB_USER_DATA ? 'gacha' : null;
if (flag('trial') && !TRIAL) console.warn('[trial] ignored: --trial=gacha needs an isolated profile (set PB_USER_DATA)');
/** `--world=lab` opens the four-habitat / 36-tile connected stress world (World Scalability Lab fixture). */
const WORLD_LAB = WORLD_FLAG === 'lab' || WORLD_FLAG === '4' || WORLD_FLAG === 'stress' || flag('world') === true;
const SELFTEST_FRAMING = typeof flag('framing') === 'string' ? flag('framing') : null;
const SELFTEST_HOUR = flag('hour') !== undefined ? Number(flag('hour')) : null;
const SELFTEST_YAW = flag('yaw') !== undefined ? Number(flag('yaw')) : null;
const VIEW_FLAG = typeof flag('view') === 'string' ? flag('view') : null;
const FOCUS_FLAG = typeof flag('focus') === 'string' ? flag('focus') : null;
const FPS_CAP_FLAG = flag('fps-cap') !== undefined ? String(flag('fps-cap')) : null;
if (FPS_CAP_FLAG && !['auto', '60', '30', '15'].includes(FPS_CAP_FLAG)) throw new Error('--fps-cap must be auto, 60, 30 or 15');
// User-controlled graphics/performance acceptance flags (ADR 0040). `--perf=<json>` applies a user settings change
// through the real page runtime; `--perf-mode` without JSON measures the settings already persisted on disk.
const PERF_JSON_FLAG = flag('perf') !== undefined ? String(flag('perf')) : null;
let PERF_OVERRIDE = null;
if (PERF_JSON_FLAG !== null) {
  try { PERF_OVERRIDE = JSON.parse(PERF_JSON_FLAG); } catch { throw new Error('--perf must be a JSON object'); }
  if (!PERF_OVERRIDE || typeof PERF_OVERRIDE !== 'object' || Array.isArray(PERF_OVERRIDE)) throw new Error('--perf must be a JSON object');
}
const PERF_MODE = PERF_JSON_FLAG !== null || flag('perf-mode') !== undefined;
const PERF_PAYLOAD = PERF_OVERRIDE ? { ...PERF_OVERRIDE, ...(flag('persist-settings') ? { persist: true } : {}) } : undefined;
const WINDOW_SIZE_FLAG = typeof flag('window-size') === 'string' ? flag('window-size').split('x').map(Number) : null;
const SHRINK_AFTER = flag('shrink-after') !== undefined ? Number(flag('shrink-after')) : null;
const CPU_LOAD_WORKERS = flag('cpu-load') !== undefined ? Math.max(0, Math.min(14, Math.floor(Number(flag('cpu-load')) || 0))) : 0;
const CPU_LOAD_SECONDS = flag('cpu-load-seconds') !== undefined ? Math.max(1, Number(flag('cpu-load-seconds')) || 20) : 24;
const cpuLoadChildren = [];
function startCpuLoad() {
  if (!CPU_LOAD_WORKERS) return;
  const script = `const end=Date.now()+${Math.round(CPU_LOAD_SECONDS * 1000)};let x=0.123;while(Date.now()<end){for(let i=0;i<20000;i++)x=Math.sqrt(x+i+1);} process.exit(0);`;
  for (let i = 0; i < CPU_LOAD_WORKERS; i++) {
    try {
      const ch = spawn(process.execPath, ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: 'ignore', windowsHide: true });
      ch.on('error', () => {});
      cpuLoadChildren.push(ch);
    } catch { /* load is best-effort */ }
  }
}
function stopCpuLoad() { for (const ch of cpuLoadChildren.splice(0)) { try { ch.kill(); } catch { /* already gone */ } } }
if (VIEW_FLAG && !['close', 'habitat', 'world', 'creature'].includes(VIEW_FLAG)) throw new Error('--view must be one of close, habitat, world, creature');
if (ONLY_WEATHER && (!SELFTEST || !['clear', 'rain', 'autumn', 'snow'].includes(ONLY_WEATHER))) {
  throw new Error('--weather requires --selftest and one of clear, rain, autumn or snow');
}
// a focused run never overwrites the full report
const SELFTEST_OUT = typeof flag('out') === 'string' ? path.resolve(flag('out')) : path.join(REPORTS, ONLY_TIERS || ONLY_PHASES || ONLY_WEATHER ? 'perf-desktop-partial.json' : 'perf-desktop.json');
const SELFTEST_SHOTS = typeof flag('shots') === 'string' ? path.resolve(flag('shots')) : path.join(REPORTS, 'screenshots');

protocol.registerSchemesAsPrivileged([
  { scheme: 'pb', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

startupLog.info('options', 'flags resolved', { dev: DEV, selftest: SELFTEST || null, trial: TRIAL || null, worldLab: WORLD_LAB, e2e: typeof flag('e2e') === 'string' ? String(flag('e2e')).slice(0, 32) : null, isolatedProfile: PROFILE_ISOLATED });
if (!SELFTEST) {
  startupLog.info('instance', 'requesting single-instance lock');
  if (!app.requestSingleInstanceLock()) {
    // A previous instance already owns this profile: it receives 'second-instance' and brings its window forward.
    startupLog.warn('instance', 'another instance is already running for this profile; handing over and exiting 0');
    app.quit();
    process.exit(0);
  }
  startupLog.info('instance', 'single-instance lock acquired');
} else {
  startupLog.info('instance', 'selftest mode: single-instance lock skipped by design');
}

// ─────────────────────────────────────────────────────────── settings & save (per user, never in the repo)
const userFile = (name) => path.join(app.getPath('userData'), name);
let saveStore = null;
/** Content-derived context for faithful legacy v1/v2 migrations (same scene/economy data the renderer boots with). */
function legacyMigrationContext() {
  const read = (rel) => { try { return JSON.parse(fs.readFileSync(path.join(DIRS.working, rel), 'utf8')); } catch { return null; } };
  let sceneId = typeof flag('scene') === 'string' ? flag('scene') : null;
  if (!sceneId) { try { if (settings && typeof settings.scene === 'string') sceneId = settings.scene; } catch { /* default scene */ } }
  const scene = read(HABITAT_REGISTRY.habitats[HABITAT_IDS.includes(sceneId) ? sceneId : HABITAT_REGISTRY.defaultScene].file);
  const families = read('creatures/families.json');
  const economy = read('economy.json');
  const collection = read('collection.json');
  const seed = scene && Array.isArray(scene.creatures) ? scene.creatures[0] : null;
  const family = seed ? families && families.families && families.families[seed.species] : null;
  const variant = family && family.variants ? family.variants[seed.variant] : null;
  return {
    ...(seed ? { seedCreature: { id: String(seed.id), species: String(seed.species), variant: String(seed.variant), rarity: String((variant && variant.rarity) || 'common'), name: String(seed.name), spawnTile: String(seed.spawnTile || '') } } : {}),
    sceneTiles: Array.isArray(scene && scene.tiles) ? scene.tiles.map((t) => ({ id: String(t.id), type: String(t.type), x: Number(t.x) || 0, z: Number(t.z) || 0, rot: Number(t.rot) || 0, level: Number(t.level) || 0 })) : [],
    tileUnlocks: Array.isArray(economy && economy.tileUnlocks) ? economy.tileUnlocks : [],
    capacities: Array.isArray(collection && collection.capacities) ? collection.capacities : [],
  };
}
function getSaveStore() {
  if (!saveStore) saveStore = new PersistentSaveStore(app.getPath('userData'), {
    gameVersion: app.getVersion(),
    contentVersion: CONTENT_VERSION,
    legacy: legacyMigrationContext(),
  });
  return saveStore;
}
let snapshotStore = null;
function getSnapshotStore() {
  if (!snapshotStore) snapshotStore = new SnapshotMediaStore(app.getPath('userData'));
  return snapshotStore;
}
/** Renderer state → strip snapshot image bytes into verified sidecars, then atomically save the small metadata state. */
function saveStateWithSnapshotMedia(state) {
  const off = getSnapshotStore().offloadForSave(state);
  getSaveStore().save(off.state); // throws: caller reports failure, no GC of still-referenced media happens
  let gc = null;
  try { gc = getSnapshotStore().collectOrphans(); } catch (err) { startupLog.warn('snapshots', 'orphan media cleanup failed', { error: errorSummary(err) }); }
  if (gc && gc.aborted) startupLog.warn('snapshots', 'orphan media cleanup skipped because saved-state references could not all be verified; no media was deleted', { filesOnDisk: gc.stats.files, bytesOnDisk: gc.stats.bytes });
  if (off.offloaded > 0 || off.dropped > 0 || (gc && gc.removed > 0)) startupLog.info('snapshots', 'separate media store updated', { mediaWritten: off.offloaded, mediaReused: off.reused, invalidDropped: off.dropped, mediaReferenced: off.mediaFiles, orphansRemoved: gc ? gc.removed : 0, filesOnDisk: gc && gc.stats ? gc.stats.files : off.mediaFiles, bytesOnDisk: gc && gc.stats ? gc.stats.bytes : null });
  return off;
}
/** Guarded save load → rehydrate sidecar images into ordinary data URLs for the renderer; legacy embedded images pass through. */
function loadStateWithSnapshotMedia() {
  const loaded = getSaveStore().load();
  if (!loaded.data) return loaded;
  const hydrated = getSnapshotStore().hydrateSave(loaded.data);
  if (hydrated.missing.length > 0) startupLog.warn('snapshots', 'some snapshot pictures were unavailable in the separate media store; their text memories are intact', { unavailable: hydrated.missing.length });
  if (hydrated.embedded > 0 || hydrated.hydrated > 0) startupLog.info('snapshots', 'snapshot pictures ready', { separateFiles: hydrated.hydrated, legacyEmbedded: hydrated.embedded });
  return { ...loaded, data: hydrated.state };
}
function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJSON(file, data) {
  writeFileAtomic(file, JSON.stringify(data, null, 2));
}

const desktopDef = readJSON(path.join(DIRS.working, 'desktop.json'), null) ?? {
  window: { width: 460, height: 430, minSize: [260, 240], maxSize: [1400, 1200], corner: 'bottom-right', margin: 18, alwaysOnTop: true, clickThrough: 'smart', showInTaskbar: false },
  camera: { framing: 'diorama', zoom: 1, zoomRange: [0.6, 2.4] },
  quality: { default: 'auto', tiers: { medium: {} } },
  channel: 'working',
};
/** Fixed window presets (V02): Mini / Standard / Max replace free resizing. */
const PRESETS = windowPresets.presetList(desktopDef.window);
const presetById = (id) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
/** The preset the player picked (persisted) and what the current monitor could actually fit. */
let presetFit = { requested: null, active: null, fitted: true };

let settings = {};
let win = null;
let tray = null;
let pendingPresent = false;
let startupShown = false;
let startupFailureShown = false;
let startupWatchdog = null;
/** Tiny helper window used ONLY by the acceptance harness to move real OS foreground focus away from the main window
 *  (focusing another application is a real win.blur()); it never sends synthetic activity signals. */
let focusThief = null;
function focusProbeWindow() {
  if (focusThief && !focusThief.isDestroyed()) return focusThief;
  focusThief = new BrowserWindow({
    width: 160, height: 96, x: 24, y: 24, frame: false, alwaysOnTop: true, skipTaskbar: true, show: false, title: 'Pocket Biomes focus probe',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  focusThief.loadURL('about:blank');
  return focusThief;
}
let hitState = null;
let channel = { requested: 'working', active: 'working', fallback: false };
let latestStats = null;
const START_MS = Date.now();
let firstStatsMs = null;
let quitting = false;

function setting(key, fallback) {
  return settings[key] ?? fallback;
}
function saveSettings(patch) {
  settings = { ...settings, ...patch };
  // Benchmarks use isolated PB_USER_DATA and normally must not persist settings. The explicit camera-persistence
  // scenario adds --persist-settings so it can verify save/restore across two real launches on that isolated profile.
  if (!SELFTEST || flag('persist-settings')) writeJSON(userFile('settings.json'), settings);
}

// ─────────────────────────────────────────────────────────── content channel
function contentFiles(dir) {
  const out = [];
  const walk = (d, rel) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(path.join(d, e.name), rel + e.name + '/');
      else if (e.name.endsWith('.json')) out.push(rel + e.name);
    }
  };
  walk(dir, '');
  return out;
}

/** approved/ is only usable when it holds every section the working channel has. */
function resolveChannel() {
  if (PACKAGED) return { requested: 'working', active: 'working', fallback: false }; // packaged builds ship one static channel
  const requested = setting('channel', desktopDef.channel ?? 'working');
  if (requested === 'approved') {
    const need = contentFiles(DIRS.working);
    const have = new Set(contentFiles(DIRS.approved));
    if (need.every((f) => have.has(f))) return { requested, active: 'approved', fallback: false };
    return { requested, active: 'working', fallback: true };
  }
  return { requested, active: 'working', fallback: false };
}

// ─────────────────────────────────────────────────────────── pb:// protocol
function inside(base, file) {
  const rel = path.relative(base, file);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function registerProtocol() {
  protocol.handle('pb', async (req) => {
    const url = new URL(req.url);
    const p = decodeURIComponent(url.pathname);
    let base = DIST;
    let file;
    if (p.startsWith('/content/')) {
      base = DIRS[channel.active];
      file = path.join(base, p.slice('/content/'.length));
    } else file = path.join(DIST, p === '/' ? 'desktop.html' : p);
    if (!inside(base, file) || !fs.existsSync(file)) return new Response('not found', { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString());
    if (!p.startsWith('/content/')) return res;
    const headers = new Headers(res.headers);
    headers.set('cache-control', 'no-store');
    headers.set('content-type', 'application/json; charset=utf-8');
    return new Response(res.body, { status: res.status, headers });
  });
}

// ─────────────────────────────────────────────────────────── hot reload (fs.watch is noisy on Windows)
const hashes = new Map();
function fileHash(file) {
  try {
    return crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex');
  } catch {
    return null;
  }
}
function primeHashes() {
  for (const ch of ['working', 'approved']) for (const f of contentFiles(DIRS[ch])) hashes.set(`${ch}:${f}`, fileHash(path.join(DIRS[ch], f)));
}

function watchContent() {
  primeHashes();
  const pending = new Map();
  let timer = null;
  const flush = () => {
    timer = null;
    const before = channel.active;
    channel = resolveChannel();
    const changed = [];
    for (const [key, ch] of pending) {
      const rel = key.slice(ch.length + 1);
      const h = fileHash(path.join(DIRS[ch], rel));
      if (h === hashes.get(key)) continue; // duplicate / no-op event
      hashes.set(key, h);
      if (ch === channel.active) changed.push(rel);
    }
    pending.clear();
    if ((changed.length || before !== channel.active) && win && !win.isDestroyed()) {
      win.webContents.send('pb:content-changed', { files: changed, channel });
    }
  };
  for (const ch of ['working', 'approved']) {
    fs.mkdirSync(DIRS[ch], { recursive: true });
    try {
      fs.watch(DIRS[ch], { recursive: true }, (_ev, file) => {
        if (!file || !String(file).endsWith('.json')) return;
        const rel = String(file).split(path.sep).join('/');
        pending.set(`${ch}:${rel}`, ch);
        clearTimeout(timer);
        timer = setTimeout(flush, 250);
      });
    } catch (err) {
      console.warn(`[pb] cannot watch ${DIRS[ch]}: ${err.message}`);
    }
  }
}

// ─────────────────────────────────────────────────────────── window
function cornerBounds(w, h) {
  const wa = screen.getPrimaryDisplay().workArea;
  const m = desktopDef.window.margin ?? 18;
  const c = desktopDef.window.corner ?? 'bottom-right';
  const x = c.endsWith('left') ? wa.x + m : wa.x + wa.width - w - m;
  const y = c.startsWith('top') ? wa.y + m : wa.y + wa.height - h - m;
  return { x: Math.round(x), y: Math.round(y), width: w, height: h };
}

function initialBounds() {
  if (PERF_MODE && WINDOW_SIZE_FLAG && WINDOW_SIZE_FLAG.length === 2 && WINDOW_SIZE_FLAG.every((n) => Number.isFinite(n) && n >= 260)) {
    return cornerBounds(Math.round(WINDOW_SIZE_FLAG[0]), Math.round(WINDOW_SIZE_FLAG[1]));
  }
  const wanted = windowPresets.legacyPresetId(settings, PRESETS, desktopDef.window.defaultPreset ?? 'standard');
  const savedRect = settings && settings.bounds && typeof settings.bounds === 'object' ? settings.bounds : null;
  const wa0 = windowPresets.workAreaFor(savedRect, screen.getAllDisplays().map((d) => d.workArea)) ?? screen.getPrimaryDisplay().workArea;
  const fit = windowPresets.fitPreset(PRESETS, wanted, wa0);
  presetFit = { requested: wanted, active: fit.preset.id, fitted: fit.fitted };
  if (!fit.fitted) startupLog.warn('window', 'window preset does not fit this display; using the largest that fits', { requested: wanted, active: fit.preset.id, workArea: wa0 });
  const [w, h] = fit.preset.size;
  const fallback = cornerBounds(w, h);
  if (!settings || settings.bounds === undefined || settings.bounds === null) {
    startupLog.info('window', 'no saved window position; using corner bounds', { bounds: fallback });
    return fallback;
  }
  // The saved position is kept; the size is always the preset's (free sizes from older versions are not restored).
  const placed = windowPresets.placePreset(savedRect, [w, h], wa0, desktopDef.window.corner);
  const result = normalizeWindowBounds({ ...settings.bounds, x: placed.x, y: placed.y, width: w, height: h }, screen.getAllDisplays().map((d) => ({ workArea: d.workArea })), { minWidth: w, minHeight: h, maxWidth: w, maxHeight: h }, fallback);
  if (result.recovered) {
    const b = settings.bounds && typeof settings.bounds === 'object' ? settings.bounds : {};
    startupLog.warn('window', 'saved window position was invalid or off-screen; recovered into a visible display', { reason: result.reason, priorX: Number.isFinite(b.x) ? Math.round(b.x) : null, priorY: Number.isFinite(b.y) ? Math.round(b.y) : null, priorWidth: Number.isFinite(b.width) ? Math.round(b.width) : null, priorHeight: Number.isFinite(b.height) ? Math.round(b.height) : null, recoveredBounds: result.bounds });
    try { saveSettings({ bounds: result.bounds }); startupLog.info('window', 'healed bounds saved for the next launch', { bounds: result.bounds }); } catch (err) { startupLog.warn('window', 'healed bounds could not be saved; launch still uses them', { error: errorSummary(err) }); }
  } else {
    startupLog.info('window', 'reusing saved window position', { bounds: result.bounds });
  }
  return result.bounds;
}

/** What we last told the OS about mouse pass-through (Electron has no getter); the click-through e2e check reads it. */
let lastIgnore = null;
function setIgnore(ignore, opts) {
  lastIgnore = ignore;
  win.setIgnoreMouseEvents(ignore, opts);
}

function applyClickThrough() {
  if (!win || win.isDestroyed()) return;
  const mode = setting('clickThrough', desktopDef.window.clickThrough);
  if (mode === 'never') setIgnore(false);
  else if (mode === 'always') setIgnore(true);
  else setIgnore(!hitState, { forward: true });
}

function applyOnTop() {
  if (!win || win.isDestroyed()) return;
  const on = setting('alwaysOnTop', desktopDef.window.alwaysOnTop);
  win.setAlwaysOnTop(on, 'floating');
}

function presentMainWindow(reason) {
  if (!win || win.isDestroyed()) { pendingPresent = true; startupLog.info('instance', 'present requested before the window exists; queued', { reason }); return false; }
  pendingPresent = false;
  const wasShown = startupShown;
  try {
    if (win.isMinimized()) win.restore();
    win.show(); win.focus(); rebuildMenu();
  } catch (err) { startupLog.warn('window', 'could not present window', { reason, error: errorSummary(err) }); return false; }
  startupShown = true; // presenting before the first ready-to-show/did-finish-load counts as a successful visible startup
  startupLog.info('window', 'presented', { reason, visible: win.isVisible(), focused: win.isFocused(), bounds: win.getBounds() });
  if (!wasShown && win.isVisible()) startupLog.info('startup-complete', 'game window is visible', { msSinceBoot: Date.now() - BOOT_AT, bounds: win.getBounds(), source: reason });
  return true;
}
function showStartupFailure(summary, detail) {
  startupLog.error('startup-failure', summary, detail);
  if (WANTS_SELFTEST_OR_E2E || startupFailureShown) return;
  startupFailureShown = true;
  try {
    const reasonBlock = detail && detail.reason ? i18n.t('shell.dialog.startup.reason', { reason: detail.reason }) + '\n\n' : '';
    dialog.showErrorBox(i18n.t('shell.dialog.startup.title'), i18n.t('shell.dialog.startup.body', {
      summary, reasonBlock, log: startupLog.path || i18n.t('shell.dialog.log_unavailable'),
    }));
  } catch { /* the log and exit path still record the failure */ }
}

let presetStepLock = 0;
/**
 * Switch the window to a preset: keep its screen corner, stay inside the monitor work area, step down to the largest
 * preset that fits when the requested one cannot, persist the choice and tell the page what happened.
 */
function applyWindowPreset(id, source) {
  if (!win || win.isDestroyed()) return;
  const wanted = presetById(id).id;
  const prev = win.getBounds();
  const wa = screen.getDisplayMatching(prev).workArea;
  const fit = windowPresets.fitPreset(PRESETS, wanted, wa);
  const b = windowPresets.placePreset(prev, fit.preset.size, wa, desktopDef.window.corner);
  presetFit = { requested: wanted, active: fit.preset.id, fitted: fit.fitted };
  try { win.setMinimumSize(Math.min(PRESETS[0].size[0], b.width), Math.min(PRESETS[0].size[1], b.height)); win.setBounds(b); } catch (err) { startupLog.warn('window', 'preset could not be applied', { id, error: errorSummary(err) }); return; }
  startupLog.info('window', 'window preset applied', { source, requested: wanted, active: fit.preset.id, fitted: fit.fitted, bounds: b });
  saveSettings({ windowPreset: wanted, bounds: b });
  sendPresetState();
  rebuildMenu();
}
function presetState() {
  return { presets: PRESETS.map((p) => ({ id: p.id, label: shellMessage(`shell.window.${p.id}.label`, p.label), size: p.size })), requested: presetFit.requested, active: presetFit.active, fitted: presetFit.fitted };
}
function sendPresetState() { send('pb:window-preset', presetState()); }
/** Displays come and go (unplug, DPI change): keep the window inside a visible work area at a preset that fits. */
function refitWindowPreset(reason) {
  if (!win || win.isDestroyed()) return;
  const prev = win.getBounds();
  const wa = screen.getDisplayMatching(prev).workArea;
  const fit = windowPresets.fitPreset(PRESETS, presetFit.requested ?? presetFit.active, wa);
  const b = windowPresets.placePreset(prev, fit.preset.size, wa, desktopDef.window.corner);
  if (b.x === prev.x && b.y === prev.y && b.width === prev.width && b.height === prev.height && fit.preset.id === presetFit.active) return;
  presetFit = { ...presetFit, active: fit.preset.id, fitted: fit.fitted };
  startupLog.info('window', 'display changed; window refitted', { reason, active: fit.preset.id, fitted: fit.fitted, bounds: b });
  try { win.setBounds(b); } catch {}
  saveSettings({ bounds: b });
  sendPresetState();
  rebuildMenu();
}

function createWindow() {
  const b = initialBounds();
  const perfSized = PERF_MODE && WINDOW_SIZE_FLAG && WINDOW_SIZE_FLAG.length === 2;
  // Presets only: never smaller than the smallest preset; programmatic resizes (preset switches, benchmarks) still work.
  const [minW, minH] = perfSized ? desktopDef.window.minSize : PRESETS[0].size;
  const [maxW, maxH] = desktopDef.window.maxSize;
  startupLog.info('window', 'creating BrowserWindow', { bounds: b, minWidth: minW, minHeight: minH, maxWidth: maxW, maxHeight: maxH, transparent: true, skipTaskbar: !setting('showInTaskbar', desktopDef.window.showInTaskbar) });
  startupShown = false;
  win = new BrowserWindow({
    ...b,
    minWidth: minW,
    minHeight: minH,
    maxWidth: maxW,
    maxHeight: maxH,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: !setting('showInTaskbar', desktopDef.window.showInTaskbar),
    title: 'Dioramates',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false, // keep living while unfocused; the page runs its own frame limiter
      spellcheck: false,
    },
  });
  // Explicit window-state signals: with backgroundThrottling:false a hidden BrowserWindow can keep document.hidden
  // false, so tray-hide/minimise must tell the page to stop rendering and run the hidden simulation tick instead.
  const activity = () => ({ hidden: !win.isVisible() || win.isMinimized(), focused: win.isFocused() });
  win.on('hide', () => { if (!win.isDestroyed()) { send('pb:window-hidden', true); send('pb:window-activity', { hidden: true, focused: false }); } });
  win.on('show', () => { if (!win.isDestroyed()) { send('pb:window-hidden', false); send('pb:window-activity', { hidden: false, focused: win.isFocused() }); } });
  win.on('minimize', () => { if (!win.isDestroyed()) { send('pb:window-hidden', true); send('pb:window-activity', { hidden: true, focused: false }); } });
  win.on('restore', () => { if (!win.isDestroyed()) { send('pb:window-hidden', false); send('pb:window-activity', { hidden: false, focused: win.isFocused() }); } });
  // Unfocused-but-visible is a distinct state from hidden: only focus/blur change the foreground/background policy.
  win.on('focus', () => { if (!win.isDestroyed()) send('pb:window-activity', activity()); });
  win.on('blur', () => { if (!win.isDestroyed()) send('pb:window-activity', activity()); });
  applyOnTop();
  applyClickThrough();
  const activeScene = SCENE_FLAG || setting('scene', HABITAT_REGISTRY.defaultScene);
  const q0 = WORLD_LAB ? '?world=lab' : activeScene && activeScene !== HABITAT_REGISTRY.defaultScene ? `?scene=${encodeURIComponent(activeScene)}` : '';
  const q = TRIAL ? `${q0 ? q0 + '&' : '?'}trial=${TRIAL}` : q0;
  const wc = win.webContents;
  const showMainWindow = (reason) => {
    if (!win || win.isDestroyed()) return;
    if (pendingPresent) { presentMainWindow(reason + ':queued-second-instance'); startupShown = true; return; }
    if (win.isVisible()) { startupShown = true; return; }
    try { win.showInactive(); } catch (err) { startupLog.warn('window', 'show failed', { reason, error: errorSummary(err) }); }
    startupShown = true;
    startupLog.info('window', 'shown', { reason, visible: win.isVisible(), focused: win.isFocused(), bounds: win.getBounds(), msSinceBoot: Date.now() - BOOT_AT });
    if (win.isVisible()) startupLog.info('startup-complete', 'game window is visible', { msSinceBoot: Date.now() - BOOT_AT, bounds: win.getBounds(), source: reason });
    rebuildMenu();
  };
  win.once('ready-to-show', () => showMainWindow('ready-to-show'));
  win.loadURL((DEV ? 'http://localhost:5173/desktop.html' : 'pb://app/desktop.html') + q).catch((err) => { startupLog.error('renderer', 'loadURL rejected', { error: errorSummary(err) }); showStartupFailure(i18n.t('shell.startup.load_window'), { reason: i18n.t('shell.startup.reason.page_load') }); });
  wc.once('dom-ready', () => startupLog.info('renderer', 'dom-ready', { msSinceBoot: Date.now() - BOOT_AT }));
  wc.once('did-finish-load', () => { startupLog.info('renderer', 'did-finish-load', { msSinceBoot: Date.now() - BOOT_AT }); if (!startupShown) showMainWindow('did-finish-load-fallback'); });
  wc.on('did-fail-load', (_event, errorCode, errorDescription, _validatedURL, isMainFrame) => {
    if (isMainFrame === false || errorCode === -3) return;
    startupLog.error('renderer', 'did-fail-load', { errorCode, errorDescription: String(errorDescription || '').slice(0, 120), msSinceBoot: Date.now() - BOOT_AT });
    showStartupFailure(i18n.t('shell.startup.load_failed'), { reason: i18n.t('shell.startup.reason.load_failed', { detail: errorDescription || i18n.t('shell.startup.reason.load_error'), code: errorCode }) });
  });
  wc.on('preload-error', (_event, preloadPath, error) => {
    startupLog.error('preload', 'preload-error', { file: path.basename(String(preloadPath || '')), error: errorSummary(error) });
    showStartupFailure(i18n.t('shell.startup.preload_failed'), { reason: i18n.t('shell.startup.reason.preload_failed') });
  });
  wc.on('unresponsive', () => startupLog.warn('renderer', 'unresponsive'));
  wc.on('responsive', () => startupLog.info('renderer', 'responsive'));
  if (startupWatchdog) clearTimeout(startupWatchdog);
  startupWatchdog = setTimeout(() => {
    if (!win || win.isDestroyed()) return;
    let visible = false, loading = true;
    try { visible = win.isVisible(); loading = wc.isLoading(); } catch { /* window gone */ }
    if (visible) startupShown = true; // an already-visible window presented early (tray/second-instance) is a healthy startup
    if (!startupShown) {
      let features = null; try { features = app.getGPUFeatureStatus(); } catch {}
      startupLog.error('startup-timeout', 'window did not become visible in time', { shown: startupShown, visible, loading, msSinceBoot: Date.now() - BOOT_AT });
      if (features) startupLog.info('gpu', 'feature status at timeout', { features });
      try { win.show(); } catch {}
      showStartupFailure(i18n.t('shell.startup.timeout'), { reason: i18n.t('shell.startup.reason.timeout', { seconds: Math.round((Date.now() - BOOT_AT) / 1000), loading: loading ? i18n.t('shell.common.yes') : i18n.t('shell.common.no') }) });
    } else {
      startupLog.info('startup-healthy', 'window still visible after watchdog interval', { msSinceBoot: Date.now() - BOOT_AT, bounds: win.getBounds() });
    }
  }, 15000);
  if (startupWatchdog.unref) startupWatchdog.unref();
  let t = null;
  const persist = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (win && !win.isDestroyed()) saveSettings({ bounds: win.getBounds() });
    }, 400);
  };
  win.on('moved', persist);
  win.on('resized', persist);
  win.on('closed', () => {
    startupLog.info('window', 'closed');
    win = null;
  });
  wc.on('render-process-gone', (_e, d) => {
    const detail = { reason: d && d.reason ? String(d.reason) : 'unknown', exitCode: d && Number.isFinite(d.exitCode) ? d.exitCode : null };
    console.error('[pb] renderer gone:', detail.reason);
    startupLog.error('renderer', 'render-process-gone', detail);
    if (detail.reason !== 'clean-exit') showStartupFailure(i18n.t('shell.startup.renderer_stopped'), { reason: i18n.t('shell.startup.reason.renderer_stopped', { reason: detail.reason }) });
  });
  // forward page logs to the shell's stdout (diagnostics, e2e checks)
  wc.on('console-message', (e) => {
    if (e.level === 'debug') return;
    if (e.level === 'error') startupLog.error('page-console', e.message);
    console.log(`[page] ${e.message}`);
  });
}

// ─────────────────────────────────────────────────────────── tray
function trayIcon() {
  // 32×32 BGRA bitmap drawn here so the app ships without binary assets: a peach dumpling with a green curl.
  const S = 32;
  const buf = Buffer.alloc(S * S * 4);
  const put = (x, y, r, g, b, a) => {
    const i = (y * S + x) * 4;
    buf[i] = b;
    buf[i + 1] = g;
    buf[i + 2] = r;
    buf[i + 3] = a;
  };
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = (x - 15.5) / 12, dy = (y - 19) / 11;
      const body = dx * dx + dy * dy;
      const cx = x - 19, cy = y - 7;
      const curl = Math.abs(Math.hypot(cx, cy) - 4.2) < 1.6 && !(cx < 0 && cy > 0);
      if (body <= 1) put(x, y, 247, 184, 150, body > 0.86 ? 200 : 255);
      else if (curl || (Math.abs(x - 15) < 1.2 && y > 6 && y < 10)) put(x, y, 92, 160, 92, 255);
    }
  return nativeImage.createFromBitmap(buf, { width: S, height: S });
}

function send(channelName, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channelName, data);
}

function buildMenu() {
  const environmentDef = readJSON(path.join(DIRS.working, 'environment.json'), {});
  const clockDefault = environmentDef.clock?.mode ?? 'local';
  const radio = (label, key, value, fallback, after) => ({
    label,
    type: 'radio',
    checked: setting(key, fallback) === value,
    click: () => {
      saveSettings({ [key]: value });
      after?.();
      send('pb:settings', settings);
      rebuildMenu();
    },
  });
  const tiers = Object.keys(desktopDef.quality.tiers);
  const qDefault = desktopDef.quality.default;
  const viewLabel = (f) => shellMessage(`shell.view.${f}`, f[0].toUpperCase() + f.slice(1));
  const presetLabel = (p) => shellMessage(`shell.window.${p.id}.label`, p.label);
  return Menu.buildFromTemplate([
    // Version information entry: always reports the installed application version from the single package.json source.
    { label: i18n.t('shell.tray.tooltip', { version: app.getVersion() }), click: () => { void showVersionInfo(); } },
    { label: PACKAGED ? i18n.t('shell.tray.version_shipped', { version: CONTENT_VERSION }) : channel.active === 'approved' ? i18n.t('shell.tray.channel.approved') : channel.fallback ? i18n.t('shell.tray.channel.working_incomplete') : i18n.t('shell.tray.channel.working_preview'), enabled: false },
    { type: 'separator' },
    { label: i18n.t('shell.tray.settings'), click: () => sendUiCommand('open-settings') },
    { label: i18n.t('shell.tray.check_updates'), click: () => sendUiCommand('check-updates') },
    { type: 'separator' },
    { label: win?.isVisible() ? i18n.t('shell.tray.hide') : i18n.t('shell.tray.open_game'), click: () => { if (win?.isVisible()) win.hide(); else { win?.show(); win?.focus(); } rebuildMenu(); } },
    { label: i18n.t('shell.tray.always_on_top'), type: 'checkbox', checked: setting('alwaysOnTop', desktopDef.window.alwaysOnTop), click: (i) => { saveSettings({ alwaysOnTop: i.checked }); applyOnTop(); } },
    {
      label: i18n.t('shell.tray.click_through'),
      submenu: [
        radio(i18n.t('shell.tray.click_through.smart'), 'clickThrough', 'smart', desktopDef.window.clickThrough, applyClickThrough),
        radio(i18n.t('shell.tray.click_through.always'), 'clickThrough', 'always', desktopDef.window.clickThrough, applyClickThrough),
        radio(i18n.t('shell.tray.click_through.never'), 'clickThrough', 'never', desktopDef.window.clickThrough, applyClickThrough),
      ],
    },
    {
      label: i18n.t('shell.tray.window_size'),
      submenu: PRESETS.map((p) => ({
        label: i18n.t('shell.window.preset_with_size', { label: presetLabel(p), width: p.size[0], height: p.size[1] }),
        type: 'radio',
        checked: presetFit.active === p.id,
        click: () => applyWindowPreset(p.id, 'tray'),
      })),
    },
    {
      label: i18n.t('shell.tray.language'),
      submenu: i18n.locales.map((l) => ({
        label: l.nativeName,
        type: 'radio',
        checked: i18n.locale === l.id,
        click: () => {
          i18n.setLocale(l.id);
          saveSettings({ language: l.id });
          send('pb:settings', settings);
          rebuildMenu();
        },
      })),
    },
    { label: i18n.t('shell.tray.show_collection'), click: () => send('pb:ui-open', { panel: 'collection' }) },
    {
      label: i18n.t('shell.tray.habitat'),
      submenu: HABITAT_IDS.map((id) =>
        radio(i18n.t(`shell.habitat.${id}.name`), 'scene', id, SCENE_FLAG || HABITAT_REGISTRY.defaultScene, () => {
          send('pb:content-changed', { files: ['scenes/*'], channel });
        }),
      ),
    },
    { label: i18n.t('shell.tray.view'), submenu: ['diorama', 'cozy', 'creature'].map((f) => radio(viewLabel(f), 'framing', f, desktopDef.camera.framing)) },
    { label: i18n.t('shell.tray.quality'), submenu: ['auto', ...tiers].map((q) => radio(q === 'auto' ? i18n.t('shell.quality.auto') : shellMessage(`shell.quality.${q}`, desktopDef.quality.tiers[q].label ?? q), 'quality', q, qDefault)) },
    {
      label: i18n.t('shell.tray.background'),
      submenu: Object.entries(environmentDef.backdrops ?? { transparent: { label: 'Transparent' } }).map(([k, b]) =>
        radio(shellMessage(`shell.backdrop.${k}`, b.label ?? k), 'backdrop', k, 'transparent'),
      ),
    },
    { label: i18n.t('shell.tray.time_of_day'), submenu: [radio(i18n.t('shell.tray.clock.accelerated'), 'clock', 'accelerated', clockDefault), radio(i18n.t('shell.tray.clock.local'), 'clock', 'local', clockDefault)] },
    { type: 'separator' },
    { label: i18n.t('shell.tray.reset_position'), click: () => { const [w, h] = presetById(presetFit.active).size; win.setBounds(cornerBounds(w, h)); } },
    // dev-only tools: the packaged build has no studio server and no live content editing
    ...(PACKAGED
      ? []
      : [
          { label: i18n.t('shell.tray.reload_content'), click: () => send('pb:content-changed', { files: ['*'], channel }) },
          { label: i18n.t('shell.tray.open_studio'), click: () => shell.openExternal('http://localhost:5173/') },
        ]),
    { type: 'separator' },
    { label: i18n.t('shell.tray.quit'), click: () => { quitting = true; app.quit(); } },
  ]);
}
function rebuildMenu() {
  if (!tray) return;
  tray.setContextMenu(buildMenu());
  // Tooltip stays in sync with both the installed version and a live language change from the tray or Settings.
  try { tray.setToolTip(i18n.t('shell.tray.tooltip', { version: app.getVersion() })); } catch { /* tray gone */ }
}

// ─────────────────────────────────────────────────────────── persistence, update and backup flows
const MAX_BACKUP_FILE_BYTES = 48 * 1024 * 1024;
let updateService = null;
const pendingFlushes = new Map();
let flushSeq = 0;
const pendingImports = new Map();
let backupFlowBusy = false;
let updateInstallInFlight = false;
// After a confirmed import replaces the on-disk primary, the old renderer must not write its pre-import memory over the
// imported save before its reload; likewise once an update installer is launched we only allow the quit flush. Cleared
// when the next page initializes (which reads the newly imported archive).
let importReloadPending = false;
let updateWritesBlocked = false;

/** Only our own window document may call privileged persistence/update/backup IPC (never arbitrary renderer content). */
function trustedSender(event) {
  try {
    if (!win || win.isDestroyed() || !event || event.sender !== win.webContents) return false;
    const raw = (event.senderFrame && event.senderFrame.url) || (event.sender && event.sender.getURL ? event.sender.getURL() : '');
    const u = new URL(raw);
    if (u.protocol === 'pb:' && u.host === 'app') return true;
    if (!PACKAGED && (u.protocol === 'http:' || u.protocol === 'https:') && ['localhost:5173', '127.0.0.1:5173'].includes(u.host)) return true;
    return false;
  } catch { return false; }
}
function isTrustedEvent(event) { return trustedSender(event); }

function getUpdateService() {
  if (!updateService) {
    updateService = new UpdateService({
      currentVersion: app.getVersion(),
      channel: process.env.DIORAMATES_UPDATE_CHANNEL || 'stable',
      locale: () => i18n.locale,
      feedUrl: process.env.DIORAMATES_UPDATE_FEED_URL || '',
      updatesDir: path.join(app.getPath('userData'), 'updates'),
      onStatus: (status) => { try { send('pb:update-status', status); } catch { /* window gone */ } },
    });
  }
  return updateService;
}

/** Ask the renderer to synchronously commit pending debounced state. Used before quit, update, export and import. */
function flushRendererSave({ timeoutMs = 1800, reason = null } = {}) {
  return new Promise((resolve) => {
    if (SELFTEST) { resolve({ ok: true, skipped: 'selftest' }); return; }
    if (!win || win.isDestroyed() || !win.webContents || win.webContents.isDestroyed()) { resolve({ ok: false, error: 'window unavailable' }); return; }
    const id = `flush-${++flushSeq}-${Date.now()}`;
    const timer = setTimeout(() => { pendingFlushes.delete(id); resolve({ ok: false, error: 'renderer save flush timed out' }); }, timeoutMs);
    if (timer.unref) timer.unref();
    pendingFlushes.set(id, { resolve, timer });
    try { win.webContents.send('pb:flush-request', { id, ...(reason ? { reason: String(reason).slice(0, 24) } : {}) }); } catch (err) { clearTimeout(timer); pendingFlushes.delete(id); resolve({ ok: false, error: errorSummary(err) }); }
  });
}
function onFlushAck(event, payload) {
  if (!event || !win || event.sender !== win.webContents) return;
  if (!payload || typeof payload !== 'object') return;
  const id = typeof payload.id === 'string' ? payload.id.slice(0, 120) : '';
  const p = pendingFlushes.get(id);
  if (!p) return;
  pendingFlushes.delete(id);
  clearTimeout(p.timer);
  p.resolve({ ok: payload.ok === true, ...(typeof payload.error === 'string' ? { error: payload.error.slice(0, 200) } : {}), ...(payload.skipped === true ? { skipped: true } : {}) });
}

function sendUiCommand(command) {
  if (!win || win.isDestroyed()) return;
  try { win.show(); win.focus(); } catch { /* window may be off-screen; show failure handled by Electron */ }
  startupLog.info('ui-command', 'sending renderer UI command', { command: String(command).slice(0, 40) });
  send('pb:ui-command', { command: String(command) });
  rebuildMenu();
}
async function showVersionInfo() {
  const title = i18n.t('shell.dialog.version.title');
  const channelKey = `shell.channel.${APP_RELEASE_CHANNEL}`;
  const body = i18n.t('shell.dialog.version.body', { version: app.getVersion(), schema: SAVE_SCHEMA_VERSION, content: CONTENT_VERSION, channel: i18n.has(channelKey) ? i18n.t(channelKey) : APP_RELEASE_CHANNEL });
  try {
    await dialog.showMessageBox(win && !win.isDestroyed() ? win : undefined, { type: 'info', title, message: i18n.t('shell.tray.tooltip', { version: app.getVersion() }), detail: body, buttons: [i18n.t('shell.common.ok')], noLink: true });
  } catch (err) { startupLog.warn('dialog', 'version info dialog failed', { error: errorSummary(err) }); }
}

function prunePendingImports() {
  const now = Date.now();
  for (const [token, entry] of pendingImports) if (!entry || entry.expiresAt <= now) pendingImports.delete(token);
  while (pendingImports.size >= 4) { const first = pendingImports.keys().next().value; if (first === undefined) break; pendingImports.delete(first); }
}
function importSummary(envelope, payload, backupAppVersion) {
  const counts = summarizePayload(payload);
  return {
    appVersion: typeof envelope.gameVersion === 'string' ? envelope.gameVersion : String(backupAppVersion || ''),
    backupAppVersion: typeof backupAppVersion === 'string' ? backupAppVersion : null,
    saveSchemaVersion: SAVE_SCHEMA_VERSION,
    schemaVersion: SAVE_SCHEMA_VERSION,
    originalSchemaVersion: typeof envelope.saveSchemaVersion === 'number' ? envelope.saveSchemaVersion : null,
    savedAt: typeof envelope.updatedAt === 'string' ? envelope.updatedAt : null,
    createdAt: typeof envelope.createdAt === 'string' ? envelope.createdAt : null,
    playerId: typeof envelope.playerId === 'string' ? envelope.playerId : '',
    revision: Number.isSafeInteger(envelope.revision) ? envelope.revision : null,
    ...counts,
  };
}
function publicBackupError(err) {
  const code = String(err && err.code ? err.code : '').slice(0, 40);
  if (code === 'ENOSPC') return 'disk-full';
  if (code === 'EACCES' || code === 'EPERM' || code === 'EROFS') return 'file-not-writable';
  return 'backup-failed';
}

async function exportSaveBackup() {
  if (backupFlowBusy) return { ok: false, error: 'busy' };
  backupFlowBusy = true;
  try {
    const flush = await flushRendererSave();
    if (!flush.ok && !flush.skipped) return { ok: false, error: 'save-flush-failed' };
    const store = getSaveStore();
    const current = store.currentForExport();
    if (!current.ok) return { ok: false, error: current.reason === 'newer-schema' ? 'newer-schema' : 'save-not-valid' };
    const snapshots = getSnapshotStore();
    let hydrated;
    try { hydrated = snapshots.hydrateSave(current.payload); } catch (err) { startupLog.warn('backup', 'snapshot hydration failed during export', { error: errorSummary(err) }); return { ok: false, error: 'save-not-valid' }; }
    // Export envelope keeps the exact save metadata/payload, with snapshot pictures embedded so the file is portable
    // between computers. No logs, shell settings, credentials, feed URLs or machine paths are copied.
    let backup;
    try {
      backup = buildPortableBackup({ envelope: { ...current.envelope, payload: hydrated.state }, exportedAt: new Date().toISOString(), appVersion: app.getVersion(), isPayloadValid: isPlausibleSave, supportedVersion: SAVE_SCHEMA_VERSION });
    } catch (err) { startupLog.warn('backup', 'exported envelope failed validation', { error: errorSummary(err) }); return { ok: false, error: 'save-not-valid' }; }
    const text = JSON.stringify(backup, null, 2);
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_BACKUP_FILE_BYTES) return { ok: false, error: 'backup-too-large' };
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const defaultName = `Dioramates-Backup-${stamp}-${String(current.envelope.playerId || '').slice(-6) || 'player'}.json`;
    let defaultDir = '';
    try { defaultDir = app.getPath('documents'); } catch { defaultDir = app.getPath('userData'); }
    const picked = await dialog.showSaveDialog(win && !win.isDestroyed() ? win : undefined, {
      title: i18n.t('shell.dialog.export.title'), defaultPath: path.join(defaultDir, defaultName),
      filters: [{ name: i18n.t('shell.dialog.export.filter'), extensions: ['json'] }], properties: ['createDirectory', 'showOverwriteConfirmation'],
    });
    if (picked.canceled || !picked.filePath) return { ok: true, canceled: true };
    try { writeFileAtomic(picked.filePath, text); }
    catch (err) { startupLog.warn('backup', 'export write failed', { error: errorSummary(err) }); return { ok: false, error: publicBackupError(err) }; }
    startupLog.info('backup', 'save backup exported', { bytes, fileName: path.basename(picked.filePath), snapshotsMissing: hydrated.missing.length });
    return { ok: true, fileName: path.basename(picked.filePath), bytes, ...(hydrated.missing.length ? { warnings: ['snapshot-media-unavailable'] } : {}) };
  } catch (err) {
    startupLog.warn('backup', 'export failed', { error: errorSummary(err) });
    return { ok: false, error: 'backup-failed' };
  } finally { backupFlowBusy = false; }
}

async function pickSaveBackup() {
  if (backupFlowBusy) return { ok: false, error: 'busy' };
  backupFlowBusy = true;
  try {
    prunePendingImports();
    const picked = await dialog.showOpenDialog(win && !win.isDestroyed() ? win : undefined, {
      title: i18n.t('shell.dialog.import.title'), filters: [{ name: i18n.t('shell.dialog.export.filter'), extensions: ['json'] }], properties: ['openFile'],
    });
    if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) return { ok: true, canceled: true };
    const file = picked.filePaths[0];
    let stat;
    try { stat = fs.statSync(file); } catch { return { ok: false, error: 'backup-unreadable' }; }
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_BACKUP_FILE_BYTES) return { ok: false, error: 'backup-too-large' };
    let raw;
    try { raw = fs.readFileSync(file, 'utf8'); } catch { return { ok: false, error: 'backup-unreadable' }; }
    if (Buffer.byteLength(raw, 'utf8') > MAX_BACKUP_FILE_BYTES) return { ok: false, error: 'backup-too-large' };
    let data;
    try { data = JSON.parse(raw); } catch { return { ok: false, error: 'backup-invalid' }; }
    const parsed = parsePortableBackup(data, { isPayloadValid: isPlausibleSave, supportedVersion: SAVE_SCHEMA_VERSION });
    if (!parsed.ok) {
      if (parsed.reason === 'newer-schema') return { ok: false, incompatible: true, foundVersion: parsed.foundVersion, supportedVersion: parsed.supportedVersion, error: 'backup-from-newer-version' };
      return { ok: false, error: 'backup-invalid' };
    }
    // Older embedded save envelopes migrate in memory here (never on disk yet). Incompatible/failed migrations are
    // reported without touching the current save.
    const migrated = migrateRawSave(parsed.envelope, { gameVersion: app.getVersion(), contentVersion: CONTENT_VERSION, nowIso: new Date().toISOString(), isPayloadValid: isPlausibleSave, legacy: legacyMigrationContext() });
    if (!migrated || !migrated.ok || !migrated.envelope) {
      if (migrated && migrated.reason === 'newer-schema') return { ok: false, incompatible: true, foundVersion: migrated.foundVersion, supportedVersion: migrated.supportedVersion, error: 'backup-from-newer-version' };
      return { ok: false, error: 'backup-invalid' };
    }
    const summary = importSummary(migrated.envelope, migrated.payload, parsed.backup.appVersion);
    const token = crypto.randomBytes(18).toString('hex');
    prunePendingImports();
    pendingImports.set(token, { envelope: migrated.envelope, summary, expiresAt: Date.now() + 5 * 60 * 1000 });
    startupLog.info('backup', 'import candidate validated; awaiting explicit confirmation', { schemaVersion: migrated.envelope.saveSchemaVersion, revision: migrated.envelope.revision, tokenBound: true });
    return { ok: true, token, summary };
  } catch (err) {
    startupLog.warn('backup', 'import pick failed', { error: errorSummary(err) });
    return { ok: false, error: 'backup-invalid' };
  } finally { backupFlowBusy = false; }
}

async function applySaveBackup(token) {
  if (backupFlowBusy) return { ok: false, error: 'busy' };
  if (typeof token !== 'string' || !/^[0-9a-f]{36}$/.test(token)) return { ok: false, error: 'invalid-token' };
  prunePendingImports();
  const entry = pendingImports.get(token);
  if (!entry) return { ok: false, error: 'confirmation-expired' };
  pendingImports.delete(token); // one-time token: a retry must re-pick and re-confirm
  backupFlowBusy = true;
  try {
    const store = getSaveStore();
    if (store.state === 'newer-schema' || store.state === 'migration-failed' || store.state === 'quarantine-failed') return { ok: false, error: 'save-not-ready' };
    const flush = await flushRendererSave();
    if (!flush.ok && !flush.skipped) return { ok: false, error: 'save-flush-failed' };
    // Offload any embedded snapshot pictures into verified sidecars first; if this fails nothing is replaced.
    let payload = entry.envelope.payload;
    let backupName;
    try {
      const off = getSnapshotStore().offloadForSave(payload);
      payload = off.state;
      const result = store.importPayload(payload, envelopeMeta(entry.envelope));
      backupName = result.backupFile ? path.basename(result.backupFile) : undefined;
    } catch (err) {
      startupLog.warn('backup', 'import apply failed; current save preserved', { error: errorSummary(err) });
      const code = err && err.code === 'newer-schema' ? 'newer-schema' : 'import-failed';
      return { ok: false, error: code };
    }
    try { getSnapshotStore().collectOrphans(); } catch (err) { startupLog.warn('snapshots', 'orphan cleanup after import failed', { error: errorSummary(err) }); }
    startupLog.info('backup', 'save backup imported', { revision: store.diagnostics().revision, backupName: backupName || null });
    importReloadPending = true;
    return { ok: true, backupName: backupName || undefined, summary: entry.summary };
  } finally { backupFlowBusy = false; }
}

async function installAvailableUpdate() {
  if (updateInstallInFlight) return { ok: false, error: 'update-already-installing' };
  updateInstallInFlight = true;
  try {
    const svc = getUpdateService();
    const prepared = await svc.prepareInstall();
    if (!prepared || !prepared.ok) { updateInstallInFlight = false; return { ok: false, error: (prepared && prepared.error) || 'download-failed' }; }
    const installerFile = svc.getInstallerFile();
    if (!installerFile || !fs.existsSync(installerFile)) { updateInstallInFlight = false; return { ok: false, error: 'installer-missing' }; }
    // Safe update lifecycle: flush renderer -> validate current save -> exact pre-update backup -> launch installer -> quit.
    const flush = await flushRendererSave();
    if (!flush.ok && !flush.skipped) { updateInstallInFlight = false; return { ok: false, error: 'save-flush-failed' }; }
    const targetVersion = svc.getStatus().latestVersion || 'next';
    const prep = getSaveStore().prepareForUpdate(targetVersion);
    if (!prep || !prep.ok) { updateInstallInFlight = false; return { ok: false, error: (prep && (prep.reason || prep.error)) || 'pre-update-backup-failed' }; }
    let child;
    try { child = spawn(installerFile, [], { detached: true, stdio: 'ignore', windowsHide: false }); child.unref(); }
    catch (err) { updateInstallInFlight = false; startupLog.warn('update', 'installer launch failed', { error: errorSummary(err) }); return { ok: false, error: 'installer-launch-failed' }; }
    updateWritesBlocked = true;
    startupLog.info('update', 'verified installer launched after save flush + pre-update backup', { targetVersion, backupFile: prep.backupFile || null, bytes: prepared.bytes });
    setTimeout(() => { quitting = true; app.quit(); }, 450);
    return { ok: true, version: prepared.version, backupFile: prep.backupFile || null };
  } catch (err) {
    updateInstallInFlight = false;
    startupLog.warn('update', 'update install failed before launch', { error: errorSummary(err) });
    return { ok: false, error: 'install-failed' };
  }
}

// ─────────────────────────────────────────────────────────── IPC
function ipc() {
  ipcMain.on('pb:flush-ack', onFlushAck);
  ipcMain.handle('pb:init', () => {
    // A page load is the only place these old-renderer write guards are released; the fresh page starts from disk.
    importReloadPending = false;
    updateWritesBlocked = false;
    // SaveStore keeps unreadable bytes under save.corrupt-*.json and restores the previous good backup when it can.
    let save = null;
    let saveRecovery = { status: 'none' };
    if (!ONLY_WEATHER) {
      const loaded = loadStateWithSnapshotMedia();
      save = loaded.data;
      saveRecovery = loaded.recovery;
    }
    return {
      settings,
      windowPreset: presetState(),
      save,
      saveRecovery,
      channel,
      selftest: SELFTEST,
      ...(TRIAL ? { trial: TRIAL } : {}),
      platform: process.platform,
      version: app.getVersion(),
      appInfo: { appName: APP_INFO.APP_DISPLAY_NAME, version: app.getVersion(), channel: APP_RELEASE_CHANNEL, packaged: PACKAGED, saveSchemaVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION },
    };
  });
  ipcMain.handle('pb:app-info', (event) => {
    if (!isTrustedEvent(event)) return null;
    let diag = { playerId: null, state: 'unknown' };
    try { diag = getSaveStore().diagnostics(); } catch { /* diagnostics best effort */ }
    return {
      appName: APP_INFO.APP_DISPLAY_NAME, version: app.getVersion(), channel: APP_RELEASE_CHANNEL, packaged: PACKAGED,
      saveSchemaVersion: SAVE_SCHEMA_VERSION, contentVersion: CONTENT_VERSION, savePath: app.getPath('userData'),
      playerId: diag.playerId || null, saveState: diag.state || null,
    };
  });
  ipcMain.handle('pb:save-export', async (event) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    return exportSaveBackup();
  });
  ipcMain.handle('pb:save-import-pick', async (event) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    return pickSaveBackup();
  });
  ipcMain.handle('pb:save-import-apply', async (event, token) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    return applySaveBackup(token);
  });
  ipcMain.handle('pb:save-import-discard', (event, token) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    if (typeof token === 'string' && /^[0-9a-f]{36}$/.test(token)) pendingImports.delete(token);
    return { ok: true };
  });
  ipcMain.handle('pb:open-save-folder', async (event) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    try {
      fs.mkdirSync(app.getPath('userData'), { recursive: true });
      const err = await shell.openPath(app.getPath('userData'));
      return err ? { ok: false, error: 'folder-unavailable' } : { ok: true };
    } catch { return { ok: false, error: 'folder-unavailable' }; }
  });
  ipcMain.handle('pb:update-check', async (event) => {
    if (!isTrustedEvent(event)) return { state: 'error', currentVersion: app.getVersion(), error: 'untrusted-sender' };
    return getUpdateService().check();
  });
  ipcMain.handle('pb:update-install', async (event) => {
    if (!isTrustedEvent(event)) return { ok: false, error: 'untrusted-sender' };
    return installAvailableUpdate();
  });
  ipcMain.on('pb:hit', (_e, hit) => {
    hit = !!hit;
    if (hit === hitState) return;
    hitState = hit;
    if (setting('clickThrough', desktopDef.window.clickThrough) === 'smart') applyClickThrough();
  });
  ipcMain.on('pb:move-by', (_e, dx, dy) => {
    if (!win || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const b = win.getBounds();
    win.setBounds({ x: Math.round(b.x + dx), y: Math.round(b.y + dy), width: b.width, height: b.height });
  });
  ipcMain.on('pb:resize-by', (_e, factor) => {
    // Ctrl + wheel steps through the presets (one step per gesture burst) instead of free resizing.
    if (!win || !Number.isFinite(factor) || factor === 1) return;
    const now = Date.now();
    if (now < presetStepLock) return;
    presetStepLock = now + 450;
    const at = PRESETS.findIndex((p) => p.id === presetFit.active);
    const next = PRESETS[Math.max(0, Math.min(PRESETS.length - 1, at + (factor > 1 ? 1 : -1)))];
    if (next && next.id !== presetFit.active) applyWindowPreset(next.id, 'ctrl-wheel');
  });
  ipcMain.handle('pb:window-preset-get', () => presetState());
  ipcMain.on('pb:window-preset', (_e, id) => {
    if (typeof id === 'string') applyWindowPreset(id, 'page');
  });
  ipcMain.on('pb:settings', (event, patch) => {
    if (!isTrustedEvent(event)) return;
    if (patch === null || typeof patch !== 'object') return;
    const clean = { ...patch };
    if ('language' in clean) {
      const active = i18n.match(clean.language) || i18n.detectSystem(systemLanguageTags()) || 'en-US';
      clean.language = active;
      i18n.setLocale(active);
    }
    saveSettings(clean);
    // window flags apply at once; the rest reaches the page through the echo below
    if ('clickThrough' in patch) applyClickThrough();
    if ('alwaysOnTop' in patch) applyOnTop();
    // echo so the page and the tray agree no matter which side changed a setting
    send('pb:settings', settings);
    rebuildMenu();
  });
  ipcMain.handle('pb:save-rejected', (event) => {
    if (!isTrustedEvent(event)) return { status: 'ignored', quarantined: null, error: 'untrusted-sender' };
    if (SELFTEST) return { status: 'ignored', quarantined: null };
    return getSaveStore().rejectPrimary();
  });
  ipcMain.on('pb:save', (event, state) => {
    if (!isTrustedEvent(event)) return;
    if (importReloadPending || updateWritesBlocked) return; // old renderer memory must never overwrite imported/updating save
    if (!state || typeof state !== 'object' || SELFTEST) return;
    try {
      saveStateWithSnapshotMedia(state);
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      console.error('[pb] save failed:', message);
      send('pb:save-status', { ok: false, error: message });
    }
  });
  // Synchronous commit for value-bearing player commands: the renderer blocks until the state + receipt are durable.
  // A one-time, byte-verified copy of the on-disk save before the renderer persists a migration/repair (P0 capacity repair).
  ipcMain.on('pb:save-snapshot', (event, tag) => {
    if (!isTrustedEvent(event)) { event.returnValue = { ok: false, reason: 'untrusted-sender' }; return; }
    if (SELFTEST) { event.returnValue = { ok: true, skipped: 'selftest' }; return; }
    try {
      const r = getSaveStore().snapshot(typeof tag === 'string' ? tag : 'migration');
      startupLog.info('save', r.ok ? 'pre-migration save copy kept' : 'pre-migration save copy not made', { tag: String(tag), ...(r.ok ? { name: r.name, bytes: r.bytes } : { reason: r.reason }) });
      event.returnValue = r;
    } catch (err) {
      event.returnValue = { ok: false, reason: err && err.message ? err.message : String(err) };
    }
  });
  ipcMain.on('pb:save-sync', (event, state) => {
    if (!isTrustedEvent(event)) { event.returnValue = { ok: false, error: 'untrusted-sender' }; return; }
    if (importReloadPending || updateWritesBlocked) { event.returnValue = { ok: true, skipped: true }; return; }
    if (SELFTEST) { event.returnValue = { ok: true, skipped: 'selftest' }; return; }
    if (!state || typeof state !== 'object') { event.returnValue = { ok: false, error: 'invalid save payload' }; return; }
    try {
      saveStateWithSnapshotMedia(state);
      event.returnValue = { ok: true };
    } catch (err) {
      const message = err && err.message ? err.message : String(err);
      console.error('[pb] synchronous save failed:', message);
      event.returnValue = { ok: false, error: message };
      send('pb:save-status', { ok: false, error: message });
    }
  });
  ipcMain.on('pb:stats', (_e, s) => {
    latestStats = { ...s, _recvAt: Date.now() };
    firstStatsMs ??= Date.now() - START_MS;
  });
  ipcMain.on('pb:applied', (_e, d) => {
    console.log(`[pb] content applied: ${(d?.changed ?? []).join(', ')} (${d?.ms ?? '?'} ms to rebuild)`);
    for (const fn of appliedWaiters.splice(0)) fn(d);
  });
  ipcMain.on('pb:menu', () => buildMenu().popup({ window: win }));
}

// ─────────────────────────────────────────────────────────── self-test (perf measurement)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sampleMetrics() {
  const m = app.getAppMetrics();
  const byType = {};
  let cpu = 0, mem = 0;
  for (const p of m) {
    const c = Math.max(0, p.cpu?.percentCPUUsage ?? 0);
    const w = (p.memory?.workingSetSize ?? 0) / 1024;
    cpu += c;
    mem += w;
    byType[p.type] = { cpu: +((byType[p.type]?.cpu ?? 0) + c).toFixed(2), memMB: +((byType[p.type]?.memMB ?? 0) + w).toFixed(1) };
  }
  return { cpuPercent: +cpu.toFixed(2), memMB: +mem.toFixed(1), byType };
}

/**
 * Real Electron player-UI acceptance: opens Settings through the actual dock button, clicks the preset, quality,
 * FPS, background-policy, Adaptive Graphics and Restore Defaults controls by their rendered labels/DOM, and reads the
 * shared runtime back from the page after each interaction. Captures the open Graphics & Performance sheet.
 */
async function uiSettingsTest() {
  fs.mkdirSync(SELFTEST_SHOTS, { recursive: true });
  win.show();
  win.focus();
  await sleep(700);
  const script = `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const steps = [];
    const dock = [...document.querySelectorAll('#pb-ui .pb-dock button')];
    const clickDock = (label) => { const b = dock.find((x) => x.textContent.trim() === label); if (!b) throw new Error('dock button missing: ' + label); b.click(); };
    const sheet = () => document.querySelector('#pb-ui .pb-sheet');
    const control = (name, value) => { const b = [...sheet().querySelectorAll('[data-control="' + name + '"] button')].find((x) => x.dataset.value === value); if (!b) throw new Error('control missing: ' + name + '=' + value); return b; };
    const read = (step) => {
      const s = window.pb.performance.get();
      const activePreset = [...sheet().querySelectorAll('[data-control="performancePreset"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const activeGraphics = [...sheet().querySelectorAll('[data-control="graphicsQuality"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const activeFocused = [...sheet().querySelectorAll('[data-control="focusedFps"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const activeUnfocused = [...sheet().querySelectorAll('[data-control="unfocusedFps"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const activeBackground = [...sheet().querySelectorAll('[data-control="backgroundPolicy"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const activeAdaptive = [...sheet().querySelectorAll('[data-control="adaptiveGraphics"] button[aria-pressed="true"]')].map((b) => b.textContent.trim());
      const unfocusedDisabled = [...sheet().querySelectorAll('[data-control="unfocusedFps"] button')].every((b) => b.disabled);
      return { step, title: sheet().querySelector('h3')?.textContent ?? null, presetId: s.presetId, presetLabel: s.presetLabel, settings: s.settings, effectiveQuality: s.effectiveQuality, activePreset, activeGraphics, activeFocused, activeUnfocused, activeBackground, activeAdaptive, unfocusedDisabled, status: sheet().querySelector('[data-perf-status]')?.textContent ?? null, restoreButton: sheet().querySelector('[data-action="restore-defaults"]')?.textContent ?? null, hintCount: sheet().querySelectorAll('.pb-perf-hint').length };
    };
    clickDock('Settings'); await sleep(550);
    steps.push(read('open Settings dock'));
    control('performancePreset', 'eco').click(); await sleep(850);
    steps.push(read('click preset Eco'));
    control('graphicsQuality', 'high').click(); await sleep(700);
    steps.push(read('click graphics High (manual → Custom)'));
    control('focusedFps', '30').click(); await sleep(700);
    steps.push(read('click focused FPS 30'));
    control('backgroundPolicy', 'constant').click(); await sleep(700);
    steps.push(read('click background Constant (unfocused disabled)'));
    control('adaptiveGraphics', 'off').click(); await sleep(700);
    steps.push(read('click Adaptive Graphics Off'));
    control('focusedFps', '22').click(); await sleep(700);
    steps.push(read('click focused FPS 22'));
    control('unfocusedFps', '60').click(); await sleep(650);
    steps.push(read('attempt unfocused FPS 60 while Constant (button disabled; value must stay 15)'));
    control('backgroundPolicy', 'adaptive').click(); await sleep(650);
    steps.push(read('click background Adaptive'));
    control('unfocusedFps', '60').click(); await sleep(650);
    steps.push(read('click unfocused FPS 60 (Adaptive)'));
    sheet().querySelector('[data-action="restore-defaults"]').click(); await sleep(900);
    steps.push(read('click Restore Defaults'));
    return { steps, final: window.pb.performance.get(), dockLabels: dock.map((b) => b.textContent.trim()) };
  })()`;
  let ui = null;
  let error = null;
  try { ui = await win.webContents.executeJavaScript(script); } catch (e) { error = e?.stack || String(e); }
  let screenshot = null;
  try {
    const img = await win.webContents.capturePage();
    screenshot = path.join(SELFTEST_SHOTS, 'desktop-settings-ui.png');
    fs.writeFileSync(screenshot, img.toPNG());
  } catch { screenshot = null; }
  const report = { kind: 'user-graphics-ui', at: new Date().toISOString(), runtime: 'Electron dev runtime on built dist/', ui, error, screenshot: screenshot ? path.basename(screenshot) : null, machine: { electron: process.versions.electron, chrome: process.versions.chrome, platform: process.platform }, note: 'Real Electron desktop page: a script clicks the rendered Settings dock button and control buttons by label/DOM; the resulting shared runtime state, preset/Custom labels, Unfocused-disabled state and Restore Defaults are read back from the page.' };
  writeJSON(SELFTEST_OUT, report);
  console.log('[selftest] wrote UI report', SELFTEST_OUT, 'error=', error, 'steps=', ui?.steps?.length ?? 0);
  quitting = true;
  app.quit();
}

async function selftest(seconds) {
  // Startup can take longer on a cold/software-cached GPU (especially under --no-sandbox where Chromium's shader
  // caches are unavailable); wait generously for the first real stats report before starting the schedule.
  for (let i = 0; i < 450 && !latestStats; i++) await sleep(100);
  if (flag('ui-test')) { await uiSettingsTest(); return; }
  const tiers = PERF_MODE ? ['user'] : Object.keys(desktopDef.quality.tiers).filter((t) => !ONLY_TIERS || ONLY_TIERS.includes(t));
  // Legacy phase names map onto the runtime policy; new phases exercise real focus/blur/hide/minimize.
  const phaseMap = {
    active: 'active', focused: 'active', idle: 'ambient', background: 'eco', ambient: 'ambient', eco: 'eco',
    hidden: 'hidden', unfocused: 'unfocused', minimized: 'minimized',
  };
  const requestedPhases = ONLY_PHASES?.length ? ONLY_PHASES : ['active'];
  const phases = [];
  for (const req of requestedPhases) {
    const mapped = phaseMap[req];
    if (mapped) phases.push(mapped); // duplicates are intentional: active → unfocused → active returns real focus to check recovery
  }
  if (!phases.length) throw new Error(`no valid --phases value in ${JSON.stringify(ONLY_PHASES)} (use active/focused, unfocused, hidden, minimized, ambient, eco)`);
  const results = [];
  fs.mkdirSync(SELFTEST_SHOTS, { recursive: true });
  const validVisible = phases.filter((p) => p !== 'hidden' && p !== 'minimized');
  if (validVisible.length) fs.mkdirSync(SELFTEST_SHOTS, { recursive: true });

  const setPhaseFocus = async (phase) => {
    console.log('[selftest] focus →', phase);
    if (!win || win.isDestroyed()) return;
    if (phase === 'unfocused') {
      // Move real foreground focus to another visible Electron window (a real OS blur of the main window, not a
      // synthetic activity message). The main window stays visible and alive — the same Chromium/Electron focus path
      // that fires when the player clicks another application.
      const thief = focusProbeWindow();
      if (!thief.isVisible()) thief.show();
      thief.moveTop();
      thief.focus();
      await sleep(260);
      if (win.isFocused()) { thief.focus(); await sleep(200); }
      if (win.isFocused()) { thief.blur(); thief.focus(); await sleep(200); }
      await sleep(200);
    } else {
      if (focusThief && !focusThief.isDestroyed() && focusThief.isVisible()) focusThief.hide();
      if (!win.isVisible()) win.showInactive();
      win.show();
      win.focus();
      win.webContents.focus();
      await sleep(420);
    }
    await sleep(150);
  };
  const activitySnapshot = () => win && !win.isDestroyed() ? { visible: win.isVisible(), minimized: win.isMinimized(), focused: win.isFocused() } : null;

  for (const tier of tiers) {
    for (const phase of phases) {
      latestStats = null;
      if (phase === 'hidden' || phase === 'minimized') {
        // Real Electron window-state test. Both hide() and minimize() suspend rendering; the page runs logical-only
        // 2 Hz hidden ticks (no presentation animation/particles). Restoration reconciles bounded missed time.
        await setPhaseFocus('active');
        send('pb:selftest', {
          tier, phase: 'active', performance: PERF_PAYLOAD,
          weather: ONLY_WEATHER, framing: SELFTEST_FRAMING, hour: Number.isFinite(SELFTEST_HOUR) ? SELFTEST_HOUR : undefined,
          view: VIEW_FLAG, focus: FOCUS_FLAG, fpsCap: FPS_CAP_FLAG ?? undefined,
        });
        await sleep(1800);
        const probe = () => win.webContents.executeJavaScript('(() => { const w = window.pb?.world; const r = window.pb?.runtime; const s = window.pbStats; return { points: w?.ledger?.state?.points ?? null, time: w?.time ?? null, visibility: document.visibilityState, hiddenState: r?.hiddenState ?? s?.hiddenState ?? null, hiddenPlan: r?.hiddenPlan ?? null, logical: w?.logicalProbe ? w.logicalProbe() : null, performance: r?.performance ?? s?.performance ?? null, focused: document.hasFocus() }; })()');
        const before = await probe().catch(() => null);
        const winBefore = win.getBounds();
        if (phase === 'hidden') win.hide(); else win.minimize();
        await sleep(1000);
        const during1 = await probe().catch(() => null);
        await sleep(2000);
        const during2 = await probe().catch(() => null);
        const winDuring = win.getBounds();
        if (phase === 'hidden') win.showInactive(); else win.restore();
        await sleep(1900);
        const after = await probe().catch(() => null);
        // Resume focused measurement for a clean restoration sample (showInactive/minimize-restore do not focus).
        win.focus();
        await sleep(900);
        const resumed = await probe().catch(() => null);
        const lw = (x) => x?.logical ?? null;
        const points = (v) => v?.points ?? null;
        const result = {
          tier, phase, mechanism: phase === 'hidden' ? 'win.hide()/showInactive()' : 'win.minimize()/restore()',
          hiddenWallSeconds: 3.0,
          activityBefore: { focused: before?.focused ?? null }, activityDuring: during2?.hiddenState ?? null, activityAfter: after?.hiddenState ?? null,
          hiddenStateDuring: during2?.hiddenState ?? during1?.hiddenState ?? null, focusedAfterResume: resumed?.focused ?? null,
          pointsBefore: points(before?.logical ?? before), pointsDuring: points(during1?.logical ?? during1), pointsDuring2: points(during2?.logical ?? during2), pointsAfter: points(after?.logical ?? after), pointsResumed: points(resumed?.logical ?? resumed),
          worldTimeBefore: lw(before?.logical ?? before)?.worldTime ?? before?.time ?? null, worldTimeDuring: lw(during1?.logical ?? during1)?.worldTime ?? during1?.time ?? null,
          worldTimeDuring2: lw(during2?.logical ?? during2)?.worldTime ?? during2?.time ?? null, worldTimeAfter: lw(after?.logical ?? after)?.worldTime ?? after?.time ?? null, worldTimeResumed: lw(resumed?.logical ?? resumed)?.worldTime ?? resumed?.time ?? null,
          logicalBefore: before?.logical ?? null, logicalDuring1: during1?.logical ?? null, logicalDuring: during2?.logical ?? null, logicalAfter: after?.logical ?? null,
          hiddenPlan: after?.hiddenPlan ?? null,
          visibilityDuring: during2?.visibility ?? during1?.visibility ?? null, visibilityAfter: after?.visibility ?? null,
          hiddenSimHz: desktopDef.power?.hiddenSimHz ?? null, maxCatchUpSeconds: desktopDef.power?.maxCatchUpSeconds ?? null,
          windowBefore: winBefore, windowDuring: winDuring, windowAfter: win.getBounds(),
          performanceBefore: before?.performance ?? null, performanceAfterResume: resumed?.performance ?? null,
          note: 'Real Electron window state: hide()/minimize() → rendering suspended, no rAF frames, logical-only ticks at power.hiddenSimHz (world.work.logicOnlySteps grows; presentationSteps/particleUpdates/animEvaluations frozen); restore/showInactive → bounded planHiddenReconcile; points/world time read from live page.',
        };
        results.push(result);
        console.log(`[selftest] ${tier}/${phase}: ${JSON.stringify({ phase, pointsBefore: result.pointsBefore, pointsDuring: result.pointsDuring, pointsDuring2: result.pointsDuring2, pointsAfter: result.pointsAfter, worldTimeBefore: result.worldTimeBefore, worldTimeDuring2: result.worldTimeDuring2, worldTimeAfter: result.worldTimeAfter, hiddenPlan: result.hiddenPlan, hiddenStateDuring: result.hiddenStateDuring })}`);
        continue;
      }

      await setPhaseFocus(phase);
      console.log('[selftest] sending payload', tier, phase);
      const payload = {
        tier, phase,
        weather: ONLY_WEATHER, framing: SELFTEST_FRAMING, hour: Number.isFinite(SELFTEST_HOUR) ? SELFTEST_HOUR : undefined,
        yaw: Number.isFinite(SELFTEST_YAW) ? SELFTEST_YAW : undefined,
        view: VIEW_FLAG, focus: FOCUS_FLAG, fpsCap: FPS_CAP_FLAG ?? undefined,
        performance: PERF_PAYLOAD,
        cameraTour: flag('tour') !== undefined,
        presetCycle: flag('preset-cycle') !== undefined,
      };
      send('pb:selftest', payload);
      console.log('[selftest] payload sent', tier, phase);
      // Optional real-pressure scenario: CPU-bound Node worker processes (separate from Electron) create temporary
      // system contention. Adaptive Graphics receives NO synthetic samples or forced state — only real frame timings.
      if (phase === 'active') startCpuLoad();
      // Budget switches can recompile shaders; let the first post-change frames settle before measuring. A clean
      // boundary (page restartMeasurement) discards compile/warm-up frames from both the page ring and the GPU timer.
      await sleep(PERF_MODE ? 4500 : 2600);
      latestStats = null; // only count reports received after this point (never warm-up/compile seconds)
      if (PERF_MODE) {
        try { await win.webContents.executeJavaScript('window.pb?.performance?.restartMeasurement?.()'); } catch { /* old page */ }
      }
      // Keep the requested activity through the warmup (nothing else should steal focus in the isolated profile).
      const actBefore = activitySnapshot();
      sampleMetrics(); // primes the per-process CPU counters
      const frames = [];
      const procSeries = [];
      const t0 = Date.now();
      let shrunk = false;
      while (Date.now() - t0 < (seconds * 1000) / phases.length) {
        await sleep(1000);
        if (SHRINK_AFTER !== null && !shrunk && (Date.now() - t0) >= SHRINK_AFTER * 1000 && win && !win.isDestroyed()) {
          // Transient pressure test: shrink a large high-quality window to the default size; Adaptive Graphics should
          // recover gradually if load falls below the calm threshold.
          win.setBounds(cornerBounds(PRESETS[0].size[0], PRESETS[0].size[1]));
          shrunk = true;
          await sleep(250);
          if (phase === 'unfocused') { const th = focusProbeWindow(); if (!th.isVisible()) th.show(); th.moveTop(); th.focus(); }
          else win.focus();
        }
        if (latestStats && (latestStats._recvAt ?? 0) >= t0) { frames.push(latestStats); procSeries.push(sampleMetrics()); }
      }
      const m = sampleMetrics();
      const avg = (k) => +(frames.reduce((s, f) => s + (f[k] ?? 0), 0) / Math.max(1, frames.length)).toFixed(2);
      const worst = frames.reduce((mx, f) => Math.max(mx, f.frameMaxMs ?? 0), 0);
      const gpuFrames = frames.filter((f) => typeof f.gpuMs === 'number');
      const gpuMs = gpuFrames.length ? +(gpuFrames.reduce((s, f) => s + f.gpuMs, 0) / gpuFrames.length).toFixed(3) : null;
      const gpuMaxMs = gpuFrames.length ? +Math.max(...gpuFrames.map((f) => f.gpuMaxMs ?? 0)).toFixed(2) : null;
      const lastFrame = frames.at(-1);
      const perfDiag = lastFrame?.performance ?? null;
      const result = {
        tier, phase, requestedPhase: phase,
        fps: avg('fps'), frameMs: avg('frameMs'), frameP50Ms: avg('frameP50Ms'), frameP95Ms: avg('frameP95Ms'), frameP99Ms: avg('frameP99Ms'), frameMaxMs: +worst.toFixed(2), gpuMs, gpuMaxMs,
        simMs: avg('simMs'), renderMs: avg('renderMs'), calls: avg('calls'), triangles: lastFrame?.triangles ?? null, heapMB: avg('heapMB'), heapLastMB: lastFrame?.heapMB ?? null,
        frameCap: lastFrame?.frameCap ?? null, powerMode: lastFrame?.powerMode ?? null, graphicsQuality: lastFrame?.graphicsQuality ?? null,
        camera: lastFrame?.camera ?? null, adaptive: lastFrame?.adaptive ?? null, world: lastFrame?.world ?? null, viewport: lastFrame?.viewport ?? null, dpr: lastFrame?.dpr ?? null, powerTargetFps: lastFrame?.powerTargetFps ?? null,
        activity: perfDiag?.activity ?? null, activityElectron: activitySnapshot(), activityElectronBefore: actBefore,
        policy: perfDiag?.policy ?? null, performance: perfDiag ?? null,
        logical: lastFrame?.logical ?? null, tour: lastFrame?.tour ?? null,
        process: { service: m, series: procSeries.map((p) => ({ cpuPercent: p.cpuPercent, memMB: p.memMB })) },
        series: frames.map((f) => ({
          fps: f.fps, frameMs: f.frameMs, p95: f.frameP95Ms, gpuMs: f.gpuMs, calls: f.calls, triangles: f.triangles, heapMB: f.heapMB,
          work: f.logical?.work ?? null, animEvaluations: f.logical?.agents?.reduce((s, a) => s + (a.animEvaluations ?? 0), 0) ?? null,
          targetFps: f.performance?.effectiveFpsCap ?? f.frameCap ?? null, measuredFps: f.performance?.measuredFps ?? null,
          preset: f.performance?.presetId ?? null, requestedQuality: f.performance?.graphics?.requestedBudget ?? null, effectiveQuality: f.performance?.graphics?.effectiveBudget?.effectiveQuality ?? null,
          adaptiveLevel: f.performance?.graphics?.adaptive?.level ?? null, adaptiveChanges: f.performance?.graphics?.adaptive?.changes?.length ?? 0,
          backgroundPolicy: f.performance?.backgroundPolicy ?? f.performance?.settings?.backgroundPolicy ?? null,
          activityMode: f.performance?.activity?.mode ?? null, focused: f.performance?.activity?.focused ?? null, hidden: f.performance?.activity?.hidden ?? null,
          particleUpdates: f.logical?.work?.particleUpdates ?? null, presentationSteps: f.logical?.work?.presentationSteps ?? null, logicOnlySteps: f.logical?.work?.logicOnlySteps ?? null,
          points: f.logical?.points ?? null, worldTime: f.logical?.worldTime ?? null,
        })),
        shrunkWindow: shrunk,
      };
      if (ONLY_WEATHER && lastFrame) Object.assign(result, { surface: lastFrame.surface, surfaceEvents: lastFrame.surfaceEvents });
      if (flag('preset-cycle') !== undefined) {
        result.presetCycle = await win.webContents.executeJavaScript('(() => ({ changes: window.pb?.__presetCycle ?? [], timer: !!window.pb?.__presetCycleTimer }))()').catch(() => null);
      }
      if (CPU_LOAD_WORKERS && phase === 'active') result.cpuLoad = { workers: CPU_LOAD_WORKERS, seconds: CPU_LOAD_SECONDS, childPids: cpuLoadChildren.map((c) => c.pid).filter(Boolean), note: 'External CPU-bound Node worker processes simulate other applications using the machine; real frame timings only, no synthetic adaptive input.' };
      results.push(result);
      if (phase === 'active' || phase === 'focused') {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(SELFTEST_SHOTS, `desktop-${tier}${ONLY_WEATHER ? `-${ONLY_WEATHER}` : ''}.png`), img.toPNG());
      } else {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(SELFTEST_SHOTS, `desktop-${tier}-${phase}${ONLY_WEATHER ? `-${ONLY_WEATHER}` : ''}.png`), img.toPNG());
      }
      console.log(`[selftest] ${tier}/${phase}: ${JSON.stringify({ fps: result.fps, p50: result.frameP50Ms, p95: result.frameP95Ms, gpuMs: result.gpuMs, calls: +result.calls.toFixed(1), triangles: result.triangles, mode: result.activity?.mode ?? result.activityElectron, focused: result.activityElectron?.focused, effectiveCap: result.policy?.effectiveFps ?? null, measuredFps: perfDiag?.measuredFps ?? null, preset: perfDiag?.presetId ?? null, quality: result.graphicsQuality, adaptive: result.adaptive?.overviewActive ?? null, tour: result.tour?.active ? { moved: result.tour.movedMetres, minVisible: result.tour.minVisible } : null, heapMB: result.heapMB })}`);
    }
  }
  const gpu = await app.getGPUInfo('basic').catch(() => null);
  stopCpuLoad();
  const d = screen.getPrimaryDisplay();
  const report = {
    kind: PERF_MODE ? 'user-graphics-performance' : 'perf-desktop',
    at: new Date().toISOString(),
    secondsPerTier: seconds,
    ...(PERF_MODE ? { perfMode: true, perfOverride: PERF_OVERRIDE, persistedPerformance: settings.performance ?? null } : {}),
    ...(ONLY_WEATHER ? { weather: ONLY_WEATHER } : {}),
    ...(WORLD_LAB ? { worldMode: 'connected-4-habitat' } : {}),
    ...(VIEW_FLAG ? { view: VIEW_FLAG } : {}),
    ...(FOCUS_FLAG ? { focus: FOCUS_FLAG } : {}),
    ...(FPS_CAP_FLAG ? { fpsCap: FPS_CAP_FLAG } : {}),
    ...(flag('tour') !== undefined ? { cameraTour: true } : {}),
    ...(flag('preset-cycle') !== undefined ? { presetCycle: true } : {}),
    ...(CPU_LOAD_WORKERS ? { cpuLoad: { workers: CPU_LOAD_WORKERS, seconds: CPU_LOAD_SECONDS } } : {}),
    machine: {
      platform: process.platform, arch: process.arch, release: os.release(), cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model,
      totalMemGB: +(os.totalmem() / 2 ** 30).toFixed(1), electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
      packaged: PACKAGED, runtime: PACKAGED ? 'packaged Electron' : 'Electron dev runtime on built dist/', userData: app.getPath('userData'),
    },
    gpu: gpu?.gpuDevice?.map((g) => ({ vendorId: g.vendorId, deviceId: g.deviceId, active: g.active })) ?? null,
    gpuAux: gpu ? { auxAttributes: gpu.auxAttributes ?? null } : null,
    display: { size: d.size, workAreaSize: d.workAreaSize, scaleFactor: d.scaleFactor, displayFrequency: d.displayFrequency ?? null, colorDepth: d.colorDepth ?? null },
    window: win.getBounds(),
    note: 'cpuPercent = sum over Electron processes of percentCPUUsage over the measurement window (100 = one core). fps/frameMs/frameP50/P95/P99 come from the page (frameMs = CPU time of update+render per rendered frame; fps = rendered frames per wall second). FPS caps are targets, not guarantees. GPU manager/device ids from Electron basic GPU info; GPU ms is a timer-query mean where measurable. working set = sum of Electron process workingSetSize. Logical = authoritative page state snapshot (world time, points, creature positions, animation clocks, particles, presentation counters).',
    firstFrameMs: firstStatsMs,
    results,
  };
  writeJSON(SELFTEST_OUT, report);
  console.log(`[selftest] wrote ${SELFTEST_OUT}`);
  quitting = true;
  app.quit();
}


// ─────────────────────────────────────────────────────────── e2e: file save → running window updated
const appliedWaiters = [];
const waitApplied = (ms) =>
  new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    appliedWaiters.push((d) => {
      clearTimeout(t);
      resolve(d);
    });
  });

/**
 * Edits content/environment.json exactly like a Studio save would (atomic replace), measures how long
 * until the running page reports the section applied, then restores the original bytes and measures again.
 */
async function e2eHotReload() {
  for (let i = 0; i < 100 && !latestStats; i++) await sleep(100);
  await sleep(1500);
  const file = path.join(DIRS.working, 'environment.json');
  const original = fs.readFileSync(file, 'utf8');
  const doc = JSON.parse(original);
  doc.wind.strength = +(doc.wind.strength + 0.137).toFixed(3);
  const runs = [];
  try {
    let t0 = Date.now();
    writeJSON(file, doc);
    const a = await waitApplied(8000);
    runs.push({ step: 'edit wind.strength', ok: !!a?.changed?.includes('environment'), latencyMs: Date.now() - t0, applied: a });
    await sleep(800);
    t0 = Date.now();
    fs.writeFileSync(file, original);
    const b = await waitApplied(8000);
    runs.push({ step: 'restore original', ok: !!b?.changed?.includes('environment'), latencyMs: Date.now() - t0, applied: b });
  } finally {
    if (fs.readFileSync(file, 'utf8') !== original) fs.writeFileSync(file, original);
  }
  const report = { kind: 'e2e-hotreload', at: new Date().toISOString(), pass: runs.every((r) => r.ok), runs, note: 'File write → fs.watch (debounced 250 ms, hash-deduped) → IPC → page re-fetch + zod validation → world.setContent.' };
  writeJSON(path.join(REPORTS, 'e2e-hotreload.json'), report);
  console.log(`[e2e] hot reload ${report.pass ? 'PASS' : 'FAIL'}: ${runs.map((r) => `${r.step} ${r.latencyMs} ms`).join(' · ')}`);
  quitting = true;
  app.quit();
}

/**
 * Drives the real window with synthetic pointer input and records what the shell tells the OS:
 * over empty desktop the page picks nothing, so the window ignores the mouse (clicks fall through to whatever is
 * beneath); over the diorama the page picks something, so the window takes the mouse; and back again.
 * The pass-through itself is Electron's setIgnoreMouseEvents(…, { forward: true }); this proves it is driven correctly.
 */
async function e2eClickThrough() {
  for (let i = 0; i < 100 && !latestStats; i++) await sleep(100);
  await sleep(1500);
  const mode = setting('clickThrough', desktopDef.window.clickThrough);
  const [w, h] = win.getContentSize();
  const probe = async (name, x, y, expectIgnoring) => {
    for (let i = 0; i < 4; i++) {
      win.webContents.sendInputEvent({ type: 'mouseMove', x, y }); // the page throttles picking to ~30 Hz
      await sleep(70);
    }
    await sleep(150);
    return { name, x, y, expectIgnoring, ignoring: lastIgnore, pageReportsHit: hitState, ok: lastIgnore === expectIgnoring };
  };
  const mid = [Math.round(w * 0.5), Math.round(h * 0.58)];
  const steps = [];
  if (mode === 'smart') {
    steps.push(await probe('empty corner (top-left)', 3, 3, true));
    steps.push(await probe('over the diorama', mid[0], mid[1], false));
    steps.push(await probe('empty corner (top-right)', w - 4, 3, true));
    steps.push(await probe('over the diorama again', mid[0], mid[1], false));
  }
  const report = {
    kind: 'e2e-clickthrough',
    at: new Date().toISOString(),
    pass: mode === 'smart' && steps.every((s) => s.ok),
    mode,
    window: { width: w, height: h },
    steps,
    note: 'Synthetic pointer moves → page pick → IPC pb:hit → setIgnoreMouseEvents(!hit, { forward: true }). Proves the shell drives pass-through correctly; the OS-level pass-through is Electron’s own.',
  };
  writeJSON(path.join(REPORTS, 'e2e-clickthrough.json'), report);
  console.log(`[e2e] click-through ${report.pass ? 'PASS' : 'FAIL'} (mode ${mode}): ${steps.map((s) => `${s.name} → ${s.ignoring ? 'ignores mouse' : 'takes mouse'}`).join(' · ')}`);
  quitting = true;
  app.quit();
}

// ─────────────────────────────────────────────────────────── boot
app.whenReady().then(() => {
  startupLog.info('app-ready', 'Electron ready', { msSinceBoot: Date.now() - BOOT_AT, electron: process.versions.electron, chromium: process.versions.chrome });
  settings = SELFTEST && !flag('persist-settings') ? {} : readJSON(userFile('settings.json'), {});
  i18n.setLocale(settings.language, systemLanguageTags());
  startupLog.info('settings', 'shell settings loaded', { hasStoredBounds: !!(settings && settings.bounds), storedQuality: typeof settings.quality === 'string' ? settings.quality.slice(0, 24) : null, shellLocale: i18n.locale });
  channel = resolveChannel();
  startupLog.info('content', 'content channel resolved', { channel: channel.active, fallback: !!channel.fallback, packaged: PACKAGED });
  registerProtocol();
  ipc();
  startupLog.info('ipc', 'protocol and window IPC registered');
  try { const gpu = app.getGPUFeatureStatus(); startupLog.info('gpu', 'initial feature status', { features: gpu }); } catch (err) { startupLog.warn('gpu', 'feature status unavailable', { error: errorSummary(err) }); }
  createWindow();
  for (const ev of ['display-removed', 'display-added', 'display-metrics-changed']) screen.on(ev, () => setTimeout(() => refitWindowPreset(ev), 300));
  startupLog.info('window', 'BrowserWindow created', { id: win && win.id ? win.id : null });
  if (!SELFTEST) {
    tray = new Tray(trayIcon());
    tray.setToolTip(i18n.t('shell.tray.tooltip', { version: app.getVersion() }));
    rebuildMenu();
    startupLog.info('tray', 'tray icon ready');
    tray.on('click', () => {
      if (!win) return;
      if (win.isVisible()) win.hide();
      else win.showInactive();
      rebuildMenu();
    });
  }
  if (!PACKAGED) watchContent(); // shipped content is static; the resources dir is not the place for fs.watch
  if (!SELFTEST) {
    // Ctrl+Alt+P opens the collection even when the window is hidden behind other work
    let shortcutOk = false;
    try {
      shortcutOk = globalShortcut.register('Ctrl+Alt+P', () => {
        if (!win) return;
        win.showInactive();
        send('pb:ui-open', { panel: 'collection' });
      });
    } catch (err) { startupLog.warn('shortcut', 'register threw', { error: errorSummary(err) }); }
    startupLog.info('shortcut', 'global shortcut registration finished', { registered: !!shortcutOk });
  }
  appReadyCompleted = true;
  startupLog.info('app-ready', 'startup sequence handed to Electron event loop', { msSinceBoot: Date.now() - BOOT_AT });
  if (SELFTEST) selftest(SELFTEST).catch((e) => { console.error('[selftest-fail]', e?.stack || String(e)); startupLog.error('selftest-fail', errorSummary(e)); stopCpuLoad(); quitting = true; app.quit(); });
  else if (flag('e2e') === 'hotreload') e2eHotReload().catch((err) => reportFatal('e2e-hotreload', err));
  else if (flag('e2e') === 'clickthrough') e2eClickThrough().catch((err) => reportFatal('e2e-clickthrough', err));
}).catch((err) => reportFatal('app-ready', err));

app.on('child-process-gone', (_event, details) => {
  const type = details && details.type ? String(details.type) : 'unknown';
  const reason = details && details.reason ? String(details.reason) : 'unknown';
  const exitCode = details && Number.isFinite(details.exitCode) ? details.exitCode : null;
  if (reason === 'clean-exit') startupLog.info('child-process', 'child exited', { type, reason, exitCode });
  else startupLog.error('child-process', 'child process ended unexpectedly', { type, reason, exitCode });
});
app.on('will-quit', () => { startupLog.info('quit', 'will-quit'); globalShortcut.unregisterAll(); });
let quitFlushDone = false;
let quitFlushInFlight = false;
app.on('before-quit', (event) => {
  startupLog.info('quit', 'before-quit');
  if (SELFTEST || quitFlushDone) return;
  // Never quit a live window before pending debounced renderer changes are durably committed. The renderer acks the
  // flush request synchronously; a bounded timeout guarantees a crashed/unresponsive page cannot hang shutdown.
  if (!appReadyCompleted || !win || win.isDestroyed() || !win.webContents || win.webContents.isDestroyed()) return;
  event.preventDefault();
  if (quitFlushInFlight) return;
  quitFlushInFlight = true;
  const started = Date.now();
  flushRendererSave({ timeoutMs: 1600, reason: 'quit' }).then((result) => {
    startupLog.info('quit', 'renderer save flush before quit', { ok: !!result.ok, skipped: !!result.skipped, ms: Date.now() - started, ...(result.error ? { error: result.error } : {}) });
    quitFlushInFlight = false;
    quitFlushDone = true;
    app.quit();
  }).catch((err) => {
    startupLog.warn('quit', 'renderer flush failed before quit', { error: errorSummary(err) });
    quitFlushInFlight = false;
    quitFlushDone = true;
    app.quit();
  });
});

app.on('second-instance', (_event, commandLine) => {
  startupLog.info('instance', 'second-instance received; presenting the existing window', { argumentCount: Array.isArray(commandLine) ? commandLine.length : 0 });
  presentMainWindow('second-instance');
});
app.on('window-all-closed', () => {
  startupLog.info('window', 'all windows closed', { quitting: !!quitting || SELFTEST > 0 });
  if (quitting || SELFTEST) app.quit();
});
