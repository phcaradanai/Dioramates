/**
 * Dioramates update service (main process only).
 *
 * Manual in-place updates are the mandatory, always-available path: download the newer NSIS installer and run it;
 * the installer replaces application files in place and never touches %APPDATA%/Dioramates player data.
 *
 * Optional online checking is implemented against an explicitly configured, maintained release feed (a static JSON
 * manifest + NSIS installer URLs). No endpoint, credential or release is invented by the application: with no
 * `DIORAMATES_UPDATE_FEED_URL` configured the state is `unconfigured` and the UI explains the manual path. The feed
 * must be HTTPS except for loopback QA. Downloads are bounded, streamed with progress, written to a `.part` file and
 * accepted only when the SHA-256 matches the manifest. Installation is user-controlled: the caller flushes/backs up
 * the save, quits, then launches the verified installer interactively. No auto-apply/downgrade is performed.
 *
 * Feed schema (v1):
 *   { "schemaVersion": 1, "channel": "stable",
 *     "releases": [ { "version": "0.3.0", "notes": "…" | {"en-US":"…","th-TH":"…"}, "publishedAt": "ISO-8601",
 *                     "installer": { "url": "https://…/Dioramates-Setup-0.3.0-x64.exe", "sha256": "<64 lowercase hex>", "size": 123456789 } } ] }
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');

const MAX_MANIFEST_BYTES = 1024 * 1024;
const MAX_INSTALLER_BYTES = 1600 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 15000;
const UPDATE_STATES = Object.freeze(['unconfigured', 'idle', 'checking', 'up-to-date', 'available', 'downloading', 'ready-to-install', 'error', 'unsupported']);
const SEMVER = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

function parseSemver(value) {
  const m = SEMVER.exec(String(value ?? '').trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split('.') : [] };
}

function isValidSemver(value) {
  return !!parseSemver(value);
}

/** SemVer precedence: numeric core, prerelease identifiers (numeric < alphanumeric), release > prerelease. */
function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) throw new Error(`invalid semantic version: ${!pa ? a : b}`);
  for (const k of ['major', 'minor', 'patch']) if (pa[k] !== pb[k]) return pa[k] > pb[k] ? 1 : -1;
  if (!pa.pre.length && !pb.pre.length) return 0;
  if (!pa.pre.length) return 1;
  if (!pb.pre.length) return -1;
  const n = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < n; i++) {
    const x = pa.pre[i]; const y = pb.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x === y) continue;
    const xn = /^\d+$/.test(x); const yn = /^\d+$/.test(y);
    if (xn && yn) return Number(x) > Number(y) ? 1 : -1;
    if (xn !== yn) return xn ? -1 : 1;
    return x > y ? 1 : -1;
  }
  return 0;
}

function safeFeedUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, reason: 'unconfigured' };
  let u;
  try { u = new URL(s); } catch { return { ok: false, reason: 'invalid-feed-url' }; }
  const loopback = u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]' || u.hostname === '::1';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) return { ok: false, reason: 'insecure-feed-url' };
  return { ok: true, url: u.toString(), loopback };
}

function safeInstallerUrl(raw, feedUrl) {
  let u;
  try { u = new URL(String(raw ?? ''), feedUrl); } catch { return { ok: false, reason: 'invalid-installer-url' }; }
  const loopback = u.hostname === '127.0.0.1' || u.hostname === 'localhost' || u.hostname === '[::1]' || u.hostname === '::1';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && loopback)) return { ok: false, reason: 'insecure-installer-url' };
  return { ok: true, url: u.toString() };
}

function selectNotes(notes, locale) {
  if (typeof notes === 'string') return notes.slice(0, 4000);
  if (notes && typeof notes === 'object' && !Array.isArray(notes)) {
    const pick = typeof locale === 'string' && typeof notes[locale] === 'string' ? notes[locale] : typeof notes['en-US'] === 'string' ? notes['en-US'] : typeof notes.en === 'string' ? notes.en : '';
    return pick.slice(0, 4000);
  }
  return '';
}

/**
 * Validate a parsed manifest and choose the newest release for `channel` (releases without a channel match any).
 * Returns {ok, release?, latestVersion?} or {ok:false, reason}.
 */
function selectRelease(manifest, { channel = 'stable', locale = 'en-US' } = {}) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return { ok: false, reason: 'invalid-manifest' };
  if (manifest.schemaVersion !== 1) return { ok: false, reason: 'unsupported-manifest' };
  const list = Array.isArray(manifest.releases) ? manifest.releases : manifest.latest ? [manifest.latest] : [];
  if (!list.length) return { ok: false, reason: 'invalid-manifest' };
  const candidates = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') return { ok: false, reason: 'invalid-manifest' };
    if (r.channel && r.channel !== channel) continue;
    if (typeof r.version !== 'string' || !isValidSemver(r.version)) return { ok: false, reason: 'invalid-version' };
    const inst = r.installer;
    if (!inst || typeof inst !== 'object') return { ok: false, reason: 'invalid-installer' };
    if (typeof inst.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(inst.sha256)) return { ok: false, reason: 'invalid-sha256' };
    if (!Number.isSafeInteger(inst.size) || inst.size <= 0 || inst.size > MAX_INSTALLER_BYTES) return { ok: false, reason: 'invalid-installer-size' };
    const url = safeInstallerUrl(inst.url, manifest.__feedUrl);
    if (!url.ok) return { ok: false, reason: url.reason };
    candidates.push({ version: r.version, notes: selectNotes(r.notes, locale), publishedAt: typeof r.publishedAt === 'string' ? r.publishedAt : null, installer: { url: url.url, sha256: inst.sha256, size: inst.size } });
  }
  if (!candidates.length) return { ok: false, reason: 'no-release-for-channel' };
  candidates.sort((a, b) => compareSemver(b.version, a.version));
  return { ok: true, release: candidates[0], latestVersion: candidates[0].version };
}

function defaultHttpRequest(url, { timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = MAX_MANIFEST_BYTES } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { reject(new Error('invalid-feed-url')); return; }
    const lib = u.protocol === 'https:' ? https : u.protocol === 'http:' ? http : null;
    if (!lib) { reject(new Error('unsupported-protocol')); return; }
    const req = lib.get(u, { headers: { accept: 'application/json', 'user-agent': 'Dioramates-Updater/1' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        defaultHttpRequest(new URL(res.headers.location, u).toString(), { timeoutMs, maxBytes }).then(resolve, reject);
        return;
      }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`http-${res.statusCode}`)); return; }
      const chunks = []; let total = 0;
      res.on('data', (c) => { total += c.length; if (total > maxBytes) { req.destroy(); reject(new Error('manifest-too-large')); return; } chunks.push(c); });
      res.on('end', () => { if (total > maxBytes) return; try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('invalid-manifest-json')); } });
      res.on('error', reject);
    });
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', (err) => reject(new Error(err && err.code ? String(err.code) : 'network-error')));
  });
}

/**
 * Update client bound to one profile/current version. `request` may be injected by tests; `download` may be injected
 * for unit tests that do not want to hit the network. Status is also emitted to listeners for the About UI.
 */
class UpdateService {
  constructor(opts = {}) {
    this.currentVersion = String(opts.currentVersion || '0.0.0');
    this.channel = String(opts.channel || 'stable');
    this.feedUrlRaw = opts.feedUrl ?? process.env.DIORAMATES_UPDATE_FEED_URL ?? '';
    this.locale = opts.locale || (() => 'en-US');
    this.updatesDir = opts.updatesDir || null;
    this.request = opts.request || defaultHttpRequest;
    this.now = opts.now || (() => new Date().toISOString());
    this.maxInstallerBytes = opts.maxInstallerBytes || MAX_INSTALLER_BYTES;
    this.onStatus = opts.onStatus || null;
    this._listeners = new Set();
    this._release = null;
    this._readyFile = null;
    this._checkPromise = null;
    this._installPromise = null;
    this._status = { state: 'idle', currentVersion: this.currentVersion };
    if (!safeFeedUrl(this.feedUrlRaw).ok) this._status = { state: safeFeedUrl(this.feedUrlRaw).reason === 'unconfigured' ? 'unconfigured' : 'error', currentVersion: this.currentVersion, ...(safeFeedUrl(this.feedUrlRaw).reason === 'unconfigured' ? {} : { error: safeFeedUrl(this.feedUrlRaw).reason }) };
  }
  getStatus() { return { ...this._status }; }
  on(cb) { this._listeners.add(cb); return () => this._listeners.delete(cb); }
  _emit(patch) {
    this._status = { ...this._status, ...patch };
    for (const cb of this._listeners) { try { cb({ ...this._status }); } catch { /* listener errors never break update flow */ } }
    try { this.onStatus?.(this.getStatus()); } catch { /* status sink best effort */ }
    return this.getStatus();
  }
  _fail(reason, extra = {}) {
    return this._emit({ state: 'error', error: String(reason || 'update-failed').slice(0, 160), checkedAt: this.now(), ...extra });
  }
  /** Explicit user-initiated check. Never called automatically at startup. */
  async check() {
    if (this._checkPromise) return this._checkPromise;
    const feed = safeFeedUrl(this.feedUrlRaw);
    if (!feed.ok) {
      if (feed.reason === 'unconfigured') return this._emit({ state: 'unconfigured', currentVersion: this.currentVersion, checkedAt: this.now(), latestVersion: undefined, releaseNotes: undefined, error: undefined });
      return this._fail(feed.reason);
    }
    this._emit({ state: 'checking', currentVersion: this.currentVersion, error: undefined, progress: undefined });
    this._checkPromise = (async () => {
      try {
        const locale = typeof this.locale === 'function' ? this.locale() : this.locale;
        const manifest = await this.request(feed.url, { timeoutMs: DEFAULT_TIMEOUT_MS, maxBytes: MAX_MANIFEST_BYTES });
        // Pass the feed URL to relative installer resolution without mutating the fetched object.
        const picked = selectRelease({ ...manifest, __feedUrl: feed.url }, { channel: this.channel, locale });
        if (!picked.ok) return this._fail(picked.reason);
        const release = picked.release;
        this._release = release;
        if (compareSemver(release.version, this.currentVersion) > 0) {
          return this._emit({ state: 'available', currentVersion: this.currentVersion, latestVersion: release.version, releaseNotes: release.notes, publishedAt: release.publishedAt, downloadSize: release.installer.size, checkedAt: this.now(), error: undefined, progress: undefined });
        }
        this._release = null;
        return this._emit({ state: 'up-to-date', currentVersion: this.currentVersion, latestVersion: release.version, releaseNotes: release.notes, publishedAt: release.publishedAt, checkedAt: this.now(), error: undefined, progress: undefined });
      } catch (err) {
        return this._fail(err && err.message ? err.message : 'network-error');
      } finally {
        this._checkPromise = null;
      }
    })();
    return this._checkPromise;
  }
  /**
   * Download + verify the available installer (idempotent). Returns {ok, file?, bytes?, sha256?, error?}.
   * `download` (injectable) receives ({url, file, sha256, size, onProgress}) and must write `file` atomically/verify;
   * production uses `downloadInstallerFile` with Node https/http streaming + bounded size + SHA-256.
   */
  async prepareInstall() {
    if (this._installPromise) return this._installPromise;
    const release = this._release || (await this.check(), this._release);
    if (!release) return { ok: false, error: 'no-update-available' };
    if (this._status.state !== 'available' && this._status.state !== 'ready-to-install') return { ok: false, error: 'no-update-available' };
    if (this._readyFile && fs.existsSync(this._readyFile)) return { ok: true, file: this._readyFile, version: release.version, bytes: release.installer.size, sha256: release.installer.sha256 };
    this._installPromise = (async () => {
      try {
        if (!this.updatesDir) return this._fail('updates-directory-unavailable');
        fs.mkdirSync(this.updatesDir, { recursive: true });
        const safe = release.version.replace(/[^0-9A-Za-z._-]/g, '-');
        const file = path.join(this.updatesDir, `Dioramates-Setup-${safe}-x64.exe`);
        const part = `${file}.part`;
        this._emit({ state: 'downloading', progress: 0, error: undefined, latestVersion: release.version, releaseNotes: release.notes });
        let lastProgress = -1;
        const onProgress = (p) => {
          const pct = Math.max(0, Math.min(100, Math.round(p)));
          if (pct === lastProgress) return;
          lastProgress = pct;
          this._emit({ state: 'downloading', progress: pct });
        };
        await downloadInstallerFile({ url: release.installer.url, file, part, sha256: release.installer.sha256, size: release.installer.size, maxBytes: this.maxInstallerBytes, onProgress });
        if (!fs.existsSync(file) || path.resolve(file) !== path.resolve(path.join(this.updatesDir, `Dioramates-Setup-${safe}-x64.exe`))) throw new Error('installer-not-written');
        this._readyFile = file;
        this._emit({ state: 'ready-to-install', progress: 100, latestVersion: release.version, releaseNotes: release.notes, error: undefined });
        return { ok: true, file, version: release.version, bytes: release.installer.size, sha256: release.installer.sha256 };
      } catch (err) {
        this._readyFile = null;
        this._emit({ state: 'error', error: String(err && err.message ? err.message : err).slice(0, 160), progress: undefined, checkedAt: this.now() });
        return { ok: false, error: String(err && err.message ? err.message : err) };
      } finally {
        this._installPromise = null;
      }
    })();
    return this._installPromise;
  }
  /** Path of the verified installer ready to launch, or null. Caller must have flushed/backed up and must quit. */
  getInstallerFile() { return this._readyFile && fs.existsSync(this._readyFile) ? this._readyFile : null; }
}

/**
 * Stream a verified installer to `file` via a `.part` file. HTTPS in production (loopback HTTP allowed for QA).
 * Enforces manifest size + SHA-256; deletes partial files on any failure.
 */
function downloadInstallerFile({ url, file, part, sha256, size, maxBytes = MAX_INSTALLER_BYTES, onProgress, requestImpl } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { reject(new Error('invalid-installer-url')); return; }
    const lib = requestImpl || (u.protocol === 'https:' ? https : u.protocol === 'http:' ? http : null);
    if (!lib) { reject(new Error('unsupported-protocol')); return; }
    const tmp = part || `${file}.part`;
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    let settled = false;
    const cleanup = () => { try { fs.rmSync(tmp, { force: true }); } catch { /* best effort */ } };
    const fail = (err) => { if (settled) return; settled = true; cleanup(); reject(err instanceof Error ? err : new Error(String(err))); };
    const finish = () => { if (settled) return; settled = true; resolve({ ok: true, file, bytes: size, sha256 }); };
    const hash = crypto.createHash('sha256');
    let received = 0;
    let out = null;
    let req = null;
    try {
      out = fs.openSync(tmp, 'w');
      req = lib.get(u, { headers: { 'user-agent': 'Dioramates-Updater/1', accept: 'application/octet-stream' } }, (res) => {
        if (res.statusCode !== 200) { res.resume(); fail(new Error(`http-${res.statusCode}`)); return; }
        const declared = Number(res.headers['content-length']);
        if (Number.isFinite(declared) && declared > 0 && declared > maxBytes) { res.resume(); fail(new Error('installer-too-large')); return; }
        res.on('data', (chunk) => {
          if (settled) return;
          received += chunk.length;
          if (received > maxBytes || received > size) { res.destroy(); fail(new Error(received > size ? 'installer-size-mismatch' : 'installer-too-large')); return; }
          try { fs.writeSync(out, chunk); } catch (err) { res.destroy(); fail(err); return; }
          hash.update(chunk);
          if (typeof onProgress === 'function') { try { onProgress((received / size) * 100); } catch { /* progress callback must not break download */ } }
        });
        res.on('end', () => {
          if (settled) return;
          try {
            fs.fsyncSync(out); fs.closeSync(out); out = null;
            if (received !== size) { fail(new Error('installer-size-mismatch')); return; }
            const digest = hash.digest('hex');
            if (digest !== sha256) { fail(new Error('checksum-mismatch')); return; }
            fs.renameSync(tmp, file);
            finish();
          } catch (err) { fail(err); }
        });
        res.on('error', fail);
      });
      req.setTimeout(DEFAULT_TIMEOUT_MS * 4, () => { try { req.destroy(); } catch { /* closed */ } fail(new Error('timeout')); });
      req.on('error', fail);
    } catch (err) {
      if (out !== null) { try { fs.closeSync(out); } catch { /* closed */ } }
      fail(err);
    }
  });
}

module.exports = { UpdateService, UPDATE_STATES, compareSemver, isValidSemver, parseSemver, selectRelease, selectNotes, safeFeedUrl, safeInstallerUrl, defaultHttpRequest, downloadInstallerFile, MAX_MANIFEST_BYTES, MAX_INSTALLER_BYTES };
