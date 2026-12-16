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
const { app, BrowserWindow, protocol, net, ipcMain, Tray, Menu, nativeImage, screen, shell, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');

// e2e playtests point the app at an isolated profile without touching %APPDATA% (harmless in prod: unset)
if (process.env.PB_USER_DATA) {
  fs.mkdirSync(process.env.PB_USER_DATA, { recursive: true });
  app.setPath('userData', process.env.PB_USER_DATA);
}

const PACKAGED = app.isPackaged;
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
// packaged builds ship content/ as an extraResource next to app/; dev reads the repo folders
const DIRS = { working: PACKAGED ? path.join(process.resourcesPath, 'content') : path.join(ROOT, 'content'), approved: path.join(ROOT, 'approved') };
const REPORTS = path.join(ROOT, 'reports');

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
const SCENE_FLAG = typeof flag('scene') === 'string' ? flag('scene') : null;
const WORLD_FLAG = typeof flag('world') === 'string' ? flag('world') : null;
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

if (!SELFTEST && !app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

// ─────────────────────────────────────────────────────────── settings & save (per user, never in the repo)
const userFile = (name) => path.join(app.getPath('userData'), name);
function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  try {
    fs.renameSync(tmp, file);
  } catch {
    fs.copyFileSync(tmp, file);
    fs.rmSync(tmp, { force: true });
  }
}

const desktopDef = readJSON(path.join(DIRS.working, 'desktop.json'), null) ?? {
  window: { width: 460, height: 430, minSize: [260, 240], maxSize: [1400, 1200], corner: 'bottom-right', margin: 18, alwaysOnTop: true, clickThrough: 'smart', showInTaskbar: false },
  camera: { framing: 'diorama', zoom: 1, zoomRange: [0.6, 2.4] },
  quality: { default: 'auto', tiers: { medium: {} } },
  channel: 'working',
};
const SIZES = { small: [340, 320], medium: [desktopDef.window.width, desktopDef.window.height], large: [640, 600] };

let settings = {};
let win = null;
let tray = null;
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
  const b = settings.bounds;
  if (b && Number.isFinite(b.x) && Number.isFinite(b.y)) {
    // only reuse saved bounds if they are still on a connected display
    const visible = screen.getAllDisplays().some((d) => {
      const wa = d.workArea;
      return b.x + b.width > wa.x + 40 && b.x < wa.x + wa.width - 40 && b.y + b.height > wa.y + 40 && b.y < wa.y + wa.height - 40;
    });
    if (visible) return b;
  }
  const [w, h] = SIZES[setting('size', 'medium')] ?? SIZES.medium;
  return cornerBounds(w, h);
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

function createWindow() {
  const b = initialBounds();
  const [minW, minH] = desktopDef.window.minSize;
  const [maxW, maxH] = desktopDef.window.maxSize;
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
    resizable: true,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: !setting('showInTaskbar', desktopDef.window.showInTaskbar),
    title: 'Pocket Biomes',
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
  const activeScene = SCENE_FLAG || setting('scene', 'forest-glade');
  const q = WORLD_LAB ? '?world=lab' : activeScene && activeScene !== 'forest-glade' ? `?scene=${encodeURIComponent(activeScene)}` : '';
  win.loadURL((DEV ? 'http://localhost:5173/desktop.html' : 'pb://app/desktop.html') + q);
  win.once('ready-to-show', () => win.showInactive());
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
    win = null;
  });
  win.webContents.on('render-process-gone', (_e, d) => console.error('[pb] renderer gone:', d.reason));
  // forward page logs to the shell's stdout (diagnostics, e2e checks)
  win.webContents.on('console-message', (e) => {
    if (e.level === 'debug') return;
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
  return Menu.buildFromTemplate([
    { label: 'Pocket Biomes', enabled: false },
    { label: PACKAGED ? `v${app.getVersion()} · shipped content` : channel.active === 'approved' ? 'Content: approved' : channel.fallback ? 'Content: working (approved incomplete)' : 'Content: working (unapproved preview)', enabled: false },
    { type: 'separator' },
    { label: win?.isVisible() ? 'Hide' : 'Show', click: () => { if (win?.isVisible()) win.hide(); else win?.showInactive(); rebuildMenu(); } },
    { label: 'Always on top', type: 'checkbox', checked: setting('alwaysOnTop', desktopDef.window.alwaysOnTop), click: (i) => { saveSettings({ alwaysOnTop: i.checked }); applyOnTop(); } },
    {
      label: 'Click-through',
      submenu: [
        radio('Smart (only the diorama is clickable)', 'clickThrough', 'smart', desktopDef.window.clickThrough, applyClickThrough),
        radio('Always (look, don’t touch)', 'clickThrough', 'always', desktopDef.window.clickThrough, applyClickThrough),
        radio('Never', 'clickThrough', 'never', desktopDef.window.clickThrough, applyClickThrough),
      ],
    },
    {
      label: 'Size',
      submenu: Object.keys(SIZES).map((k) =>
        radio(k[0].toUpperCase() + k.slice(1), 'size', k, 'medium', () => {
          const [w, h] = SIZES[k];
          const b = win.getBounds();
          const right = b.x + b.width, bottom = b.y + b.height;
          win.setBounds({ x: right - w, y: bottom - h, width: w, height: h });
        }),
      ),
    },
    { label: 'Show collection', click: () => send('pb:ui-open', { panel: 'collection' }) },
    {
      label: 'Habitat',
      submenu: [
        ['forest-glade', "Curlet's Secret Garden"],
        ['moonbell-springs', 'Moonbell Springs'],
        ['sakura-retreat', 'Sakura Retreat'],
        ['autumn-hollow', 'Autumn Hollow'],
        ['coral-lagoon', 'Coral Lagoon'],
        ['frostveil-village', 'Frostveil Village'],
        ['sunbloom-desert', 'Sunbloom Desert'],
      ].map(([id, label]) =>
        radio(label, 'scene', id, SCENE_FLAG || 'forest-glade', () => {
          send('pb:content-changed', { files: ['scenes/*'], channel });
        }),
      ),
    },
    { label: 'View', submenu: ['diorama', 'cozy', 'creature'].map((f) => radio(f[0].toUpperCase() + f.slice(1), 'framing', f, desktopDef.camera.framing)) },
    { label: 'Quality', submenu: ['auto', ...tiers].map((q) => radio(q === 'auto' ? 'Auto (adaptive)' : desktopDef.quality.tiers[q].label ?? q, 'quality', q, qDefault)) },
    {
      label: 'Background',
      submenu: Object.entries(readJSON(path.join(DIRS.working, 'environment.json'), {}).backdrops ?? { transparent: { label: 'Transparent' } }).map(([k, b]) =>
        radio(b.label ?? k, 'backdrop', k, 'transparent'),
      ),
    },
    { label: 'Time of day', submenu: [radio('Gentle cycle', 'clock', 'accelerated', 'accelerated'), radio('My local time', 'clock', 'local', 'accelerated')] },
    { type: 'separator' },
    { label: 'Reset position', click: () => { const [w, h] = SIZES[setting('size', 'medium')] ?? SIZES.medium; win.setBounds(cornerBounds(w, h)); } },
    // dev-only tools: the packaged build has no studio server and no live content editing
    ...(PACKAGED
      ? []
      : [
          { label: 'Reload content', click: () => send('pb:content-changed', { files: ['*'], channel }) },
          { label: 'Open Studio (dev server)', click: () => shell.openExternal('http://localhost:5173/') },
        ]),
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]);
}

function rebuildMenu() {
  if (tray) tray.setContextMenu(buildMenu());
}

// ─────────────────────────────────────────────────────────── IPC
function ipc() {
  ipcMain.handle('pb:init', () => {
    // an unreadable save keeps a copy next to itself before the page starts fresh (survives reinstalls)
    if (!ONLY_WEATHER) {
      const file = userFile('save.json');
      if (fs.existsSync(file)) {
        try {
          JSON.parse(fs.readFileSync(file, 'utf8'));
        } catch {
          try {
            fs.copyFileSync(file, userFile(`save.corrupt-${Date.now()}.json`));
          } catch (err) {
            console.warn('[pb] could not back up the unreadable save:', err.message);
          }
        }
      }
    }
    return {
      settings,
      save: ONLY_WEATHER ? null : readJSON(userFile('save.json'), null),
      channel,
      selftest: SELFTEST,
      platform: process.platform,
      version: app.getVersion(),
    };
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
    if (!win || !Number.isFinite(factor)) return;
    const b = win.getBounds();
    const [minW, minH] = desktopDef.window.minSize;
    const [maxW, maxH] = desktopDef.window.maxSize;
    const w = Math.round(Math.min(maxW, Math.max(minW, b.width * factor)));
    const h = Math.round(Math.min(maxH, Math.max(minH, b.height * factor)));
    win.setBounds({ x: b.x + b.width - w, y: b.y + b.height - h, width: w, height: h });
  });
  ipcMain.on('pb:settings', (_e, patch) => {
    if (patch === null || typeof patch !== 'object') return;
    saveSettings(patch);
    // window flags apply at once; the rest reaches the page through the echo below
    if ('clickThrough' in patch) applyClickThrough();
    if ('alwaysOnTop' in patch) applyOnTop();
    // echo so the page and the tray agree no matter which side changed a setting
    send('pb:settings', settings);
    rebuildMenu();
  });
  ipcMain.on('pb:save', (_e, state) => {
    if (state && typeof state === 'object' && !SELFTEST) writeJSON(userFile('save.json'), state);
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
          win.setBounds(cornerBounds(SIZES.medium[0], SIZES.medium[1]));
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
  settings = SELFTEST && !flag('persist-settings') ? {} : readJSON(userFile('settings.json'), {});
  channel = resolveChannel();
  registerProtocol();
  ipc();
  createWindow();
  if (!SELFTEST) {
    tray = new Tray(trayIcon());
    tray.setToolTip('Pocket Biomes');
    rebuildMenu();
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
    globalShortcut.register('Ctrl+Alt+P', () => {
      if (!win) return;
      win.showInactive();
      send('pb:ui-open', { panel: 'collection' });
    });
  }
  if (SELFTEST) selftest(SELFTEST).catch((e) => { console.error('[selftest-fail]', e?.stack || String(e)); stopCpuLoad(); quitting = true; app.quit(); });
  else if (flag('e2e') === 'hotreload') e2eHotReload();
  else if (flag('e2e') === 'clickthrough') e2eClickThrough();
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('second-instance', () => win?.showInactive());
app.on('window-all-closed', () => {
  if (quitting || SELFTEST) app.quit();
});
