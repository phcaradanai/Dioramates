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
  win.on('hide', () => { if (!win.isDestroyed()) send('pb:window-hidden', true); });
  win.on('show', () => { if (!win.isDestroyed()) send('pb:window-hidden', false); });
  win.on('minimize', () => { if (!win.isDestroyed()) send('pb:window-hidden', true); });
  win.on('restore', () => { if (!win.isDestroyed()) send('pb:window-hidden', false); });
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
    latestStats = s;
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

async function selftest(seconds) {
  for (let i = 0; i < 100 && !latestStats; i++) await sleep(100);
  const tiers = Object.keys(desktopDef.quality.tiers).filter((t) => !ONLY_TIERS || ONLY_TIERS.includes(t));
  // Legacy phase names map onto the runtime power policy: idle → ambient (30 fps), background → eco (15 fps).
  const phaseMap = { active: 'active', idle: 'ambient', background: 'eco', ambient: 'ambient', eco: 'eco', hidden: 'hidden' };
  const phases = [];
  for (const req of ONLY_PHASES?.length ? ONLY_PHASES : ['active']) {
    const mapped = phaseMap[req];
    if (mapped && !phases.includes(mapped)) phases.push(mapped);
  }
  if (!phases.length) throw new Error(`no valid --phases value in ${JSON.stringify(ONLY_PHASES)} (use active, ambient/idle, eco/background, hidden)`);
  const results = [];
  if (phases.includes('active')) fs.mkdirSync(SELFTEST_SHOTS, { recursive: true });
  for (const tier of tiers) {
    for (const phase of phases) {
      if (phase === 'hidden') {
        // Real Electron window-state test: hide the window (no rendering; hidden tick runs), then restore and read the
        // page's bounded reconciliation plan, logical points and world time. No screenshot while hidden.
        send('pb:selftest', { tier, phase: 'active', weather: ONLY_WEATHER, framing: SELFTEST_FRAMING, hour: Number.isFinite(SELFTEST_HOUR) ? SELFTEST_HOUR : undefined });
        await sleep(1400);
        const probe = () => win.webContents.executeJavaScript('(() => { const w = window.pb?.world; const r = window.pb?.runtime; return { points: w?.ledger?.state?.points ?? null, time: w?.time ?? null, visibility: document.visibilityState, hiddenState: r?.hiddenState ?? null, hiddenPlan: r?.hiddenPlan ?? null, fps: window.pbStats?.fps ?? null, powerMode: window.pbStats?.powerMode ?? null }; })()');
        const before = await probe();
        win.hide();
        send('pb:window-hidden', true);
        await sleep(1000);
        const during1 = await probe().catch(() => null);
        await sleep(2000);
        const during2 = await probe().catch(() => null);
        win.showInactive();
        send('pb:window-hidden', false);
        await sleep(1800);
        const after = await probe().catch(() => null);
        results.push({
          tier, phase: 'hidden', hiddenWallSeconds: 3.0, visibilityBefore: before.visibility, visibilityDuring: during2?.visibility ?? during1?.visibility ?? null, visibilityAfter: after?.visibility ?? null,
          pointsBefore: before.points, pointsDuring: during1?.points ?? null, pointsDuring2: during2?.points ?? null, pointsAfter: after?.points ?? null,
          worldTimeBefore: before.time, worldTimeDuring: during1?.time ?? null, worldTimeDuring2: during2?.time ?? null, worldTimeAfter: after?.time ?? null,
          hiddenSimHz: desktopDef.power?.hiddenSimHz ?? null, maxCatchUpSeconds: desktopDef.power?.maxCatchUpSeconds ?? null, hiddenPlan: after?.hiddenPlan ?? null, hiddenStateDuring: during2?.hiddenState ?? during1?.hiddenState ?? null, hiddenStateAfter: after?.hiddenState ?? null,
          note: 'win.hide() → no rAF render; page hidden tick simulates at power.hiddenSimHz; win.showInactive() → bounded planHiddenReconcile restored; points/world time read from the live page.',
        });
        console.log(`[selftest] ${tier}/${phase}: ${JSON.stringify(results[results.length - 1])}`);
        continue;
      }
      send('pb:selftest', {
        tier,
        phase,
        weather: ONLY_WEATHER,
        framing: SELFTEST_FRAMING,
        hour: Number.isFinite(SELFTEST_HOUR) ? SELFTEST_HOUR : undefined,
        yaw: Number.isFinite(SELFTEST_YAW) ? SELFTEST_YAW : undefined,
        view: VIEW_FLAG,
        focus: FOCUS_FLAG,
        fpsCap: FPS_CAP_FLAG ?? undefined,
      });
      await sleep(2500);
      sampleMetrics(); // primes the per-process CPU counters
      const frames = [];
      const t0 = Date.now();
      while (Date.now() - t0 < (seconds * 1000) / phases.length) {
        await sleep(1000);
        if (latestStats) frames.push(latestStats);
      }
      const m = sampleMetrics();
      const avg = (k) => +(frames.reduce((s, f) => s + (f[k] ?? 0), 0) / Math.max(1, frames.length)).toFixed(2);
      const worst = frames.reduce((mx, f) => Math.max(mx, f.frameMaxMs ?? 0), 0);
      const gpuFrames = frames.filter((f) => typeof f.gpuMs === 'number');
      const gpuMs = gpuFrames.length ? +(gpuFrames.reduce((s, f) => s + f.gpuMs, 0) / gpuFrames.length).toFixed(3) : null;
      const gpuMaxMs = gpuFrames.length ? +Math.max(...gpuFrames.map((f) => f.gpuMaxMs ?? 0)).toFixed(2) : null;
      const lastFrame = frames.at(-1);
      results.push({
        tier, phase, fps: avg('fps'), frameMs: avg('frameMs'), frameP50Ms: avg('frameP50Ms'), frameP95Ms: avg('frameP95Ms'), frameP99Ms: avg('frameP99Ms'), frameMaxMs: +worst.toFixed(2), gpuMs, gpuMaxMs, simMs: avg('simMs'), renderMs: avg('renderMs'), calls: avg('calls'), triangles: avg('triangles'), heapMB: avg('heapMB'), ...m,
        frameCap: lastFrame?.frameCap ?? null, powerMode: lastFrame?.powerMode ?? null,
        camera: lastFrame?.camera ?? null, adaptive: lastFrame?.adaptive ?? null, world: lastFrame?.world ?? null, viewport: lastFrame?.viewport ?? null, dpr: lastFrame?.dpr ?? null, powerTargetFps: lastFrame?.powerTargetFps ?? null,
      });
      const last = frames.at(-1);
      if (ONLY_WEATHER && last) Object.assign(results.at(-1), { surface: last.surface, surfaceEvents: last.surfaceEvents });
      if (phase === 'active') {
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(SELFTEST_SHOTS, `desktop-${tier}${ONLY_WEATHER ? `-${ONLY_WEATHER}` : ''}.png`), img.toPNG());
      }
      console.log(`[selftest] ${tier}/${phase}: ${JSON.stringify(results[results.length - 1])}`);
    }
  }
  const gpu = await app.getGPUInfo('basic').catch(() => null);
  const d = screen.getPrimaryDisplay();
  const report = {
    kind: 'perf-desktop',
    at: new Date().toISOString(),
    secondsPerTier: seconds,
    ...(ONLY_WEATHER ? { weather: ONLY_WEATHER } : {}),
    ...(WORLD_LAB ? { worldMode: 'connected-4-habitat' } : {}),
    ...(VIEW_FLAG ? { view: VIEW_FLAG } : {}),
    ...(FOCUS_FLAG ? { focus: FOCUS_FLAG } : {}),
    ...(FPS_CAP_FLAG ? { fpsCap: FPS_CAP_FLAG } : {}),
    machine: { platform: process.platform, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, totalMemGB: +(os.totalmem() / 2 ** 30).toFixed(1), electron: process.versions.electron, chrome: process.versions.chrome },
    gpu: gpu?.gpuDevice?.map((g) => ({ vendorId: g.vendorId, deviceId: g.deviceId, active: g.active })) ?? null,
    display: { size: d.size, scaleFactor: d.scaleFactor },
    window: win.getBounds(),
    note: 'cpuPercent = sum over Electron processes of percentCPUUsage over the measurement window (100 = one core). fps/frameMs/frameP50/P95/P99 come from the page (frameMs = CPU time of update+render per rendered frame). phases: active = interacting; ambient (alias idle) = visible but idle after desktop.power.ambientAfterSeconds; eco (alias background) = after desktop.power.ecoAfterSeconds; hidden = real win.hide()/showInactive() window-state probe (no rendering; bounded hidden reconciliation). Effective targets are mode target capped by the tier and optional user frameCap; adaptive/camera/world fields are read-only live probes.',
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
  if (SELFTEST) selftest(SELFTEST);
  else if (flag('e2e') === 'hotreload') e2eHotReload();
  else if (flag('e2e') === 'clickthrough') e2eClickThrough();
});

app.on('will-quit', () => globalShortcut.unregisterAll());

app.on('second-instance', () => win?.showInactive());
app.on('window-all-closed', () => {
  if (quitting || SELFTEST) app.quit();
});
