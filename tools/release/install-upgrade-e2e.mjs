#!/usr/bin/env node
/**
 * Dioramates — REAL installed upgrade / migration / recovery / uninstall E2E (`npm run release:install-e2e`).
 *
 * This script performs actual Windows NSIS installs and drives the installed executables, not source checkouts:
 *   - OLD installer: release/qa/Dioramates-Setup-0.1.0-qa-x64.exe — built from the prior code at base commit e978a72b
 *     with the identical final NSIS packaging config (see tools/release/build-legacy-qa.mjs / qa-legacy-build.json).
 *   - NEW installer: release/Dioramates-Setup-<package version>-x64.exe — the final artifact from `npm run dist`.
 * Both are installed with real silent NSIS flags `/S /currentuser /D=<isolated folder under %LOCALAPPDATA%\\Programs>`.
 * The installed executables are launched through Playwright (`_electron.launch({ executablePath })`) with
 * `PB_USER_DATA` pointing at throw-away profiles so the real player profile under %APPDATA% is never written.
 *
 * Scenarios (all against the installed apps):
 *   A  Clean old-version install → launch old installed exe → real UI onboarding ('Start with a free egg' → 'Take the
 *      egg') + real Settings Graphics click → quit → relaunch → state/settings persisted; old save is bare v4.
 *   B  Rich legacy profile (seed: 50,000 QA dew; real old app performs a Shop UI egg purchase, Player purchases of an
 *      incubator slot / habitat tile / look / capacity, places the new tile, hatches the egg, renames the creature) →
 *      real NSIS install of NEW 0.2.0 over the old install in place → launch NEW exe on the same profile → bare v4
 *      migrated to envelope v5 with pre-migration + pre-update backups, progression intact, About shows 0.2.0 and
 *      honest update state, live Thai language switch + Graphics change persisted through quit/relaunch, new purchase.
 *   C  Idempotent migration: the real legacy save written by the old app is opened by NEW in a fresh profile, then
 *      relaunched → exactly one migration, one pre-migration backup, stable playerId/createdAt, no duplicated reward,
 *      migration log/backup counts unchanged on the second launch.
 *   D  Damaged primary save → NEW recovers from the last-known-good backup (`save.backup.json`), damaged bytes kept
 *      byte-for-byte as `save.corrupt-*.json`, progression resumes (not a silent fresh start).
 *   E  Real silent uninstall of NEW → application files/shortcuts/registry removed while the profile is byte-identical
 *      and the pre-existing local-runtime Start Menu shortcut is untouched → real reinstall → relaunch recovers the
 *      garden, version/language/graphics intact.
 *   F  Interrupted write: truncated envelope prefix + orphan atomic-write temp file, last-good backup intact → NEW
 *      recovers from the backup, quarantine holds the exact truncated bytes, orphan temp is never treated as the save.
 *   G  (extra) Newer-schema primary (envelope saveSchemaVersion 6) → explicit recovery gate, primary bytes untouched,
 *      no quarantine/backup/overwrite, no fresh-start action offered.
 *   P  Default-profile proof: installed NEW `--profile-info` with no PB_USER_DATA (read-only) reports canonical
 *      %APPDATA%\\Dioramates + version/schema/content; `%APPDATA%\\Dioramates` and `%APPDATA%\\pocket-biomes` are
 *      byte-identical before/after the whole run.
 *
 * Outputs: reports/production/release/installation-verification.json (machine evidence),
 *          reports/production/release/install-e2e/screens/*.png (real Settings/About & recovery screenshots),
 *          reports/production/release/install-e2e/artifacts/*.json (legacy save, envelopes, quarantine etc.),
 *          reports/tmp/release/install-e2e/<runId>/ (logs).
 *
 * Usage: node tools/release/install-upgrade-e2e.mjs [--old-artifact=<exe>] [--new-artifact=<exe>] [--keep-installed]
 *          [--keep-data] [--run-id=<id>] [--evidence=<json>]
 * Exit 0 only when every check passed. Never signs, publishes, uploads, commits or switches branches. Never touches
 * the real player profiles (guarded by before/after digests); never removes pre-existing shortcuts/installs.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';
import {
  ROOT, EXPECTED, abs, rel, nowIso, round, parseCli, loadProject, artifactPaths, inspectPeFile, sha256File,
  cleanEnv, readJsonSafe, writeJson, walk,
} from './lib.mjs';
import { prepareFixtures, buildLegacySeed, corruptPrimaryBytes, orphanTempName } from './qa-fixtures.mjs';

const cli = parseCli();
if (cli.has('help') || cli.argv.includes('-h')) {
  console.log('Usage: node tools/release/install-upgrade-e2e.mjs [--old-artifact=<exe>] [--new-artifact=<exe>] [--run-id=<id>] [--keep-installed] [--keep-data] [--evidence=<json>]');
  console.log('Installs the legacy QA installer and the final NSIS installer for real, then drives the installed exes for A–G + default-profile proof.');
  process.exit(0);
}
const { pkg } = loadProject();
const paths = artifactPaths(pkg);
const VERSION = pkg.version;
const OLD_VERSION = '0.1.0-qa';
const OLD_ARTIFACT = cli.val('old-artifact') ? abs(String(cli.val('old-artifact'))) : path.join(ROOT, 'release/qa/Dioramates-Setup-0.1.0-qa-x64.exe');
const NEW_ARTIFACT = cli.val('new-artifact') ? abs(String(cli.val('new-artifact'))) : paths.nsis.abs;
const EVIDENCE_PATH = abs(String(cli.val('evidence', 'reports/production/release/installation-verification.json')));
const EVIDENCE_DIR = path.join(ROOT, 'reports/production/release/install-e2e');
const SCREENS_DIR = path.join(EVIDENCE_DIR, 'screens');
const ARTIFACTS_DIR = path.join(EVIDENCE_DIR, 'artifacts');
const runId = String(cli.val('run-id', new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15)));
const STAGE = path.join(ROOT, 'reports/tmp/release/install-e2e', runId);
const LOCAL = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const ROAMING = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const INSTALL_DIR = path.join(LOCAL, 'Programs', `Dioramates-QA-e2e-${runId}`);
const DATA_ROOT = path.join(LOCAL, `Dioramates-QA-e2e-data-${runId}`);
const PROFILES = path.join(DATA_ROOT, 'profiles');
const GUID = 'dc6cbcbc-ca12-56e3-a8a6-ebf9eda908e0';
const UNINSTALL_KEY = `HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${GUID}`;
const SOFTWARE_KEY = `HKCU:\\Software\\${GUID}`;
const REAL_CANONICAL = path.join(ROAMING, 'Dioramates');
const REAL_LEGACY = path.join(ROAMING, 'pocket-biomes');
const KEEP_INSTALLED = cli.has('keep-installed');
const KEEP_DATA = cli.has('keep-data');
const oldExe = path.join(INSTALL_DIR, 'Dioramates.exe');
const oldUninstaller = path.join(INSTALL_DIR, 'Uninstall Dioramates.exe');

for (const [label, file] of [['old', OLD_ARTIFACT], ['new', NEW_ARTIFACT]]) {
  if (!fs.existsSync(file)) { console.error(`[e2e] ${label} artifact missing: ${file} — build it first (old: npm run release:build-legacy-qa; new: npm run dist)`); process.exit(2); }
}
for (const d of [SCREENS_DIR, ARTIFACTS_DIR, STAGE, PROFILES]) fs.mkdirSync(d, { recursive: true });
for (const f of fs.readdirSync(SCREENS_DIR)) if (f.endsWith('.png')) fs.rmSync(path.join(SCREENS_DIR, f));
for (const f of fs.readdirSync(ARTIFACTS_DIR)) fs.rmSync(path.join(ARTIFACTS_DIR, f), { force: true });

const t0 = Date.now();
const evidence = {
  tool: 'tools/release/install-upgrade-e2e.mjs', kind: 'real-installed-nsis-upgrade-e2e', at: nowIso(),
  localOnly: true, signed: false, published: false, realInstalls: true,
  runId, version: VERSION, oldVersion: OLD_VERSION,
  environment: { os: `${os.type()} ${os.release()}`, arch: process.arch, node: process.version, electron: null, localAppData: LOCAL, roamingAppData: ROAMING, isAdmin: null },
  artifacts: {}, installPaths: { installDir: INSTALL_DIR, dataRoot: DATA_ROOT, stage: STAGE, screenshots: rel(SCREENS_DIR), artifactCopies: rel(ARTIFACTS_DIR) },
  checks: [], scenarios: {}, screenshots: [], artifactCopies: [], installerRuns: [], uninstallerRuns: [], processLaunches: [], processQuiescence: [],
  realProfileGuard: null, cleanup: null, pass: false, exitCode: null,
};
const ctx = { installed: null, live: [], pids: new Set(), preShortcuts: null, upgradeProfile: null, oldSavePath: null, oldSaveSha: null, oldView: null, newFinalView: null, upgradeTargets: null, launchSeq: 0 };
const checks = [];
function check(id, ok, detail) {
  const c = { id, ok: !!ok, detail: typeof detail === 'string' || typeof detail === 'number' || typeof detail === 'boolean' || detail == null ? detail : JSON.stringify(detail) };
  checks.push(c);
  if (!c.ok) console.error(`[e2e] FAIL ${id}: ${c.detail}`);
  return c.ok;
}
const sleepSync = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const shaFileSync = (file) => sha(fs.readFileSync(file));
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const listDir = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []);
function dirDigest(dir) {
  const files = walk(dir).sort((a, b) => a.rel.localeCompare(b.rel));
  let total = 0; let input = '';
  for (const f of files) { const st = fs.statSync(f.abs); total += st.size; input += `${f.rel}\0${st.size}\0${shaFileSync(f.abs)}\n`; }
  return { fileCount: files.length, totalBytes: total, aggregateSha256: sha(Buffer.from(input, 'utf8')) };
}
/** Digest of player-owned profile entries only (excludes Chromium caches): used for the uninstall preservation proof. */
function playerDataDigest(profile) {
  const parts = [];
  const addPath = (p) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) { parts.push(dirDigest(p)); return; }
    if (st.isFile()) { const b = fs.readFileSync(p); parts.push({ fileCount: 1, totalBytes: b.length, aggregateSha256: sha(b) }); }
  };
  for (const name of ['save.json', 'save.backup.json', 'settings.json', 'backups', 'metadata', 'logs', 'snapshots']) {
    addPath(path.join(profile, name));
  }
  for (const f of listDir(profile)) if (/^save\.corrupt-.*\.json$/.test(f)) addPath(path.join(profile, f));
  const input = parts.map((p) => `${p.fileCount}\0${p.totalBytes}\0${p.aggregateSha256}\n`).join('');
  return { entries: parts.length, aggregateSha256: sha(Buffer.from(input, 'utf8')), fileCount: parts.reduce((s, p) => s + p.fileCount, 0), totalBytes: parts.reduce((s, p) => s + p.totalBytes, 0) };
}
function copyDurable(src, name) {
  const dst = path.join(ARTIFACTS_DIR, name);
  fs.copyFileSync(src, dst);
  const rec = { name, path: rel(dst), bytes: fs.statSync(dst).size, sha256: shaFileSync(dst), source: typeof src === 'string' ? src.replace(DATA_ROOT, '<dataRoot>') : null };
  evidence.artifactCopies.push(rec);
  return rec;
}
async function shot(page, name) {
  const file = path.join(SCREENS_DIR, `${name}.png`);
  await page.screenshot({ path: file });
  const rec = { name, path: rel(file), bytes: fs.statSync(file).size, sha256: await sha256File(file) };
  evidence.screenshots.push(rec);
  return rec;
}

// ── Windows helpers (PowerShell for registry / known folders / shortcuts) ─────────────────────────────────────
function psJson(script, envVars = {}) {
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference='Stop';[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;${script}`], { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, ...envVars } });
  if (res.status !== 0) throw new Error(`powershell failed: ${(res.stderr || res.stdout || String(res.error || '')).slice(0, 600)}`);
  const t = (res.stdout || '').trim();
  return t ? JSON.parse(t) : null;
}
function readRegistry() {
  return psJson([
    `$u='${UNINSTALL_KEY}'; $k='${SOFTWARE_KEY}';`,
    '$out=[ordered]@{uninstallKeyExists=(Test-Path $u);installKeyExists=(Test-Path $k);uninstall=$null;install=$null};',
    "if(Test-Path $u){$p=Get-ItemProperty $u; $out.uninstall=[ordered]@{DisplayName=$p.DisplayName;DisplayVersion=$p.DisplayVersion;UninstallString=$p.UninstallString;QuietUninstallString=$p.QuietUninstallString;DisplayIcon=$p.DisplayIcon}};",
    "if(Test-Path $k){$p=Get-ItemProperty $k; $out.install=[ordered]@{InstallLocation=$p.InstallLocation;KeepShortcuts=$p.KeepShortcuts;ShortcutName=$p.ShortcutName;MenuDirectory=$p.MenuDirectory}};",
    '$out | ConvertTo-Json -Depth 4 -Compress',
  ].join(' '));
}
function readShortcut(lnkPath) {
  if (!fs.existsSync(lnkPath)) return { exists: false, path: lnkPath, target: null };
  try {
    const r = psJson("$sa=New-Object -ComObject Shell.Application; $f=$sa.NameSpace($env:PB_DIR); $it=$f.ParseName($env:NAME); if($it -eq $null){[pscustomobject]@{Target=$null;Arguments=$null;WorkingDirectory=$null;Description=$null} | ConvertTo-Json -Compress}else{$l=$it.GetLink; [pscustomobject]@{Target=$l.Path;Arguments=$l.Arguments;WorkingDirectory=$l.WorkingDirectory;Description=$l.Description} | ConvertTo-Json -Compress}", { PB_DIR: path.dirname(lnkPath), NAME: path.basename(lnkPath) });
    return { exists: true, path: lnkPath, bytes: fs.statSync(lnkPath).size, sha256: shaFileSync(lnkPath), target: r?.Target ?? null, arguments: r?.Arguments ?? null, workingDirectory: r?.WorkingDirectory ?? null, description: r?.Description ?? null };
  } catch (e) { return { exists: true, path: lnkPath, bytes: fs.statSync(lnkPath).size, sha256: shaFileSync(lnkPath), target: null, error: String(e.message || e).slice(0, 200) }; }
}
function paths2() {
  const desktop = psJson("[Environment]::GetFolderPath('Desktop') | ConvertTo-Json -Compress");
  return { desktop, programs: path.join(ROAMING, 'Microsoft', 'Windows', 'Start Menu', 'Programs') };
}
const P = {};
const shortcuts = () => ({
  programsDir: P.programs,
  menuCategoryDir: path.join(P.programs, 'Dioramates'),
  menuCategoryLnk: path.join(P.programs, 'Dioramates', 'Dioramates.lnk'),
  preexistingStartMenuLnk: path.join(P.programs, 'Dioramates.lnk'),
  desktopLnk: path.join(P.desktop, 'Dioramates.lnk'),
});
function fileDigestOrNull(dir) { return fs.existsSync(dir) ? dirDigest(dir) : null; }
function realProfileSnapshot() {
  return { canonical: { path: REAL_CANONICAL, exists: fs.existsSync(REAL_CANONICAL), digest: fileDigestOrNull(REAL_CANONICAL) }, legacy: { path: REAL_LEGACY, exists: fs.existsSync(REAL_LEGACY), digest: fileDigestOrNull(REAL_LEGACY) } };
}
/** Processes whose executable lives inside OUR isolated QA install dir (never the local runtime or anything else). */
function installedProcesses() {
  try {
    const r = psJson("$p=@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:PB_INSTALL_DIR,[System.StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { [pscustomobject]@{ pid=$_.ProcessId; name=$_.Name } }); ConvertTo-Json -InputObject @($p) -Compress", { PB_INSTALL_DIR: INSTALL_DIR });
    if (!r) return [];
    return Array.isArray(r) ? r : [r];
  } catch { return []; }
}
/**
 * NSIS upgrades run the old uninstaller, which waits for/kills processes under the install dir before replacing files.
 * Give Electron helper processes of a just-quit installed app time to exit; if any of OUR installed-QA processes are
 * still alive, terminate them (by PID tree) so the real installer is not racing a dying helper. Only processes whose
 * executable path is inside the isolated QA install dir are considered.
 */
function waitInstalledProcessesGone(label, { timeoutMs = 9000 } = {}) {
  const t = Date.now();
  let procs = installedProcesses();
  if (!procs.length) { evidence.processQuiescence.push({ label, waitedMs: Date.now() - t, alreadyGone: true }); return true; }
  while (procs.length && Date.now() - t < timeoutMs) { sleepSync(350); procs = installedProcesses(); }
  const killed = [];
  if (procs.length) {
    for (const p of procs) { try { spawnSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { encoding: 'utf8', windowsHide: true, timeout: 15000 }); killed.push(`${p.name}:${p.pid}`); } catch { /* ignore */ } }
    sleepSync(900); procs = installedProcesses();
  }
  const rec = { label, waitedMs: Date.now() - t, remaining: procs.map((p) => `${p.name}:${p.pid}`), killed };
  evidence.processQuiescence.push(rec);
  if (procs.length) console.error(`[e2e] installed-QA processes still alive before ${label}: ${JSON.stringify(procs)}`);
  return procs.length === 0;
}

// ── install / uninstall / launch helpers ──────────────────────────────────────────────────────────────────────
function installArtifact(artifactAbs, label) {
  const rec = { label, artifact: rel(artifactAbs), artifactBytes: fs.statSync(artifactAbs).size, targetDir: INSTALL_DIR, startedAt: nowIso() };
  rec.installedProcessesQuiesced = waitInstalledProcessesGone(label);
  const t = Date.now();
  const res = spawnSync(artifactAbs, ['/S', '/currentuser', `/D=${INSTALL_DIR}`], { encoding: 'utf8', windowsHide: true, timeout: 300000, maxBuffer: 16 * 1024 * 1024 });
  rec.elapsedSeconds = round((Date.now() - t) / 1000, 1);
  rec.exitCode = res.status; rec.signal = res.signal ?? null; rec.error = res.error ? res.error.message : null; rec.timedOut = res.error?.code === 'ETIMEDOUT';
  rec.command = `"${path.basename(artifactAbs)}" /S /currentuser /D=<%LOCALAPPDATA%\\Programs\\Dioramates-QA-e2e-${runId}>`;
  rec.stdoutTail = (res.stdout || '').slice(-600); rec.stderrTail = (res.stderr || '').slice(-600);
  evidence.installerRuns.push(rec);
  console.log(`[e2e] install ${label}: exit=${rec.exitCode} elapsed=${rec.elapsedSeconds}s`);
  return rec;
}
function uninstallCurrent(label) {
  const rec = { label, dir: INSTALL_DIR, startedAt: nowIso() };
  rec.installedProcessesQuiesced = waitInstalledProcessesGone(label);
  const t = Date.now();
  if (!fs.existsSync(oldUninstaller)) { rec.exitCode = null; rec.error = 'uninstaller missing'; evidence.uninstallerRuns.push(rec); return rec; }
  const res = spawnSync(oldUninstaller, ['/currentuser', '/S'], { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  rec.exitCode = res.status; rec.signal = res.signal ?? null; rec.error = res.error ? res.error.message : null;
  let waited = 0; while (fs.existsSync(INSTALL_DIR) && waited < 45000) { sleepSync(250); waited += 250; }
  for (let i = 0; i < 30; i++) { try { const r = readRegistry(); if (!r.uninstallKeyExists && !r.installKeyExists) break; } catch { /* retry */ } sleepSync(200); }
  rec.elapsedSeconds = round((Date.now() - t) / 1000, 1); rec.dirRemovedAfterMs = waited; rec.dirStillExists = fs.existsSync(INSTALL_DIR);
  evidence.uninstallerRuns.push(rec);
  console.log(`[e2e] uninstall ${label}: exit=${rec.exitCode} dirExists=${rec.dirStillExists} elapsed=${rec.elapsedSeconds}s`);
  return rec;
}
function ensureInstalled(version, label) {
  const s = shortcuts();
  if (version === 'old') {
    if (ctx.installed === 'old') return null;
    if (ctx.installed === 'new') { uninstallCurrent(`${label}.uninstall-new-before-old`); ctx.installed = null; }
    const rec = installArtifact(OLD_ARTIFACT, label);
    if (rec.exitCode === 0 && fs.existsSync(oldExe)) ctx.installed = 'old';
    return rec;
  }
  if (ctx.installed === 'new') return null;
  const rec = installArtifact(NEW_ARTIFACT, label);
  if (rec.exitCode === 0 && fs.existsSync(oldExe)) ctx.installed = 'new';
  return rec;
}
async function readView(page) {
  return page.evaluate(() => {
    const v = window.pb.world.player.view();
    const gate = document.getElementById('pb-recovery-gate');
    return {
      points: v.points, lifetime: v.lifetime, onboarding: v.onboarding, incubatorSlots: v.incubatorSlots,
      eggs: (v.eggs || []).map((e) => ({ slot: e.slot, eggId: e.eggId, ready: !!e.ready })),
      creatures: (v.creatures || []).map((c) => ({ id: c.id, species: c.species, variant: c.variant, name: c.name, active: c.active, rarity: c.rarity })),
      placedTiles: (v.placedTiles || []).map((t) => ({ id: t.id, col: t.col, row: t.row })),
      unplacedTiles: (v.unplacedTiles || []).map((t) => ({ id: t.id, type: t.type })),
      ownedShop: (v.shop || []).filter((s) => s.owned).map((s) => s.key),
      shop: (v.shop || []).map((s) => ({ key: s.key, cost: s.cost, owned: !!s.owned, locked: !!s.locked, affordable: !!s.affordable })),
      capacity: v.capacity ? { tiles: v.capacity.tiles, creatures: v.capacity.creatures, placed: v.capacity.placed, purchased: v.capacity.purchased, limitedBy: v.capacity.limitedBy } : null,
      settings: v.settings, saveVersion: v.version,
      quality: window.pb?.world?.graphicsQuality ?? null,
      lang: document.documentElement.lang, title: document.title,
      toast: document.querySelector('#pb-ui .pb-toast')?.textContent ?? '',
      gate: gate ? { status: gate.getAttribute('data-recovery-status'), title: document.querySelector('#pb-recovery-title')?.textContent ?? '', body: document.querySelector('#pb-recovery-body')?.textContent ?? '', buttons: [...gate.querySelectorAll('button')].map((b) => ({ text: (b.textContent || '').trim(), cls: b.className, disabled: b.disabled })) } : null,
      uiInert: document.getElementById('pb-ui')?.hasAttribute('inert') ?? null,
    };
  });
}
async function appInfo(page) { return page.evaluate(async () => (window.pbDesktop && typeof window.pbDesktop.getAppInfo === 'function' ? await window.pbDesktop.getAppInfo() : null)); }
async function launch(exePath, profile, label, extraArgs = []) {
  fs.mkdirSync(profile, { recursive: true });
  const env = cleanEnv({ PB_USER_DATA: profile });
  const app = await _electron.launch({ executablePath: exePath, args: extraArgs, env, timeout: 120000 });
  let page;
  try { page = await app.firstWindow({ timeout: 120000 }); } catch (e) { try { await app.close(); } catch { /* ignore */ } throw e; }
  const errors = [];
  page.on('pageerror', (e) => errors.push({ kind: 'pageerror', text: String(e).slice(0, 400) }));
  page.on('console', (m) => { if (m.type() === 'error') errors.push({ kind: 'console-error', text: m.text().slice(0, 400) }); });
  const pid = app.process()?.pid ?? null;
  if (pid) ctx.pids.add(pid);
  await page.waitForFunction(() => !!document.querySelector('#pb-ui .pb-pill, #pb-recovery-gate'), null, { timeout: 120000 });
  await sleep(1600);
  const rec = { label, exe: exePath === oldExe ? 'installed exe (current)' : exePath, profile: profile.replace(DATA_ROOT, '<dataRoot>'), pid, args: extraArgs, startedAt: nowIso() };
  evidence.processLaunches.push(rec);
  const handle = { app, page, label, errors, pid, rec, startedAt: Date.now() };
  ctx.live.push(handle);
  ctx.current = handle;
  return handle;
}
async function quit(h) {
  if (!h || h.quit) return;
  h.quit = true;
  await sleep(450);
  try {
    const closed = new Promise((resolve) => { let done = false; const fin = () => { if (!done) { done = true; resolve(); } }; h.app.once('close', fin); setTimeout(fin, 7000); });
    await h.app.evaluate(({ app: ea }) => ea.quit());
    await closed;
  } catch { /* app may already be closed */ }
  try { await h.app.close(); } catch { /* already closed */ }
  await sleep(600);
  h.rec.elapsedSeconds = round((Date.now() - h.startedAt) / 1000, 1);
  h.rec.closedAt = nowIso(); h.rec.rendererErrors = h.errors;
  if (h.pid) { ctx.pids.delete(h.pid); h.pid = null; }
}
async function forceQuitCurrent() {
  const h = ctx.current; if (h && !h.quit) { try { await quit(h); } catch { /* ignore */ } }
  for (const p of [...ctx.pids]) { try { spawnSync('taskkill', ['/PID', String(p), '/T', '/F'], { encoding: 'utf8', windowsHide: true, timeout: 15000 }); } catch { /* ignore */ } ctx.pids.delete(p); }
}
const at = () => ctx.current;
async function readViewNow() { return readView(at().page); }

// settings / files helpers
const profileFile = (profile, ...p) => path.join(profile, ...p);
function backupFiles(profile) {
  const root = path.join(profile, 'backups');
  const out = {};
  if (fs.existsSync(root)) for (const cat of fs.readdirSync(root).sort()) { const d = path.join(root, cat); if (fs.statSync(d).isDirectory()) out[cat] = listDir(d).filter((f) => f.endsWith('.json')); }
  return out;
}
function saveSummary(profile) {
  return { top: listDir(profile).filter((f) => /^(save|settings|metadata)/.test(f)), backups: backupFiles(profile), metadata: listDir(path.join(profile, 'metadata')) };
}
function readEnvelopeFile(file) {
  const raw = fs.readdirSync(path.dirname(file)).includes(path.basename(file)) ? fs.readFileSync(file) : null;
  if (!raw) return null;
  const data = JSON.parse(raw.toString('utf8'));
  return { raw, data, isEnvelope: data?.format === 'dioramates.save' && data?.saveSchemaVersion === 5, shallow: { format: data?.format ?? null, saveSchemaVersion: data?.saveSchemaVersion ?? null, version: data?.version ?? null, playerId: data?.playerId ?? null, revision: data?.revision ?? null, gameVersion: data?.gameVersion ?? null, createdAt: data?.createdAt ?? null, payloadVersion: data?.payload?.version ?? null } };
}
function envelopeFilesIn(profile, cat) {
  const dir = path.join(profile, 'backups', cat);
  return listDir(dir).filter((f) => f.endsWith('.json')).map((f) => {
    try {
      const raw = fs.readFileSync(path.join(dir, f)); const data = JSON.parse(raw.toString('utf8'));
      return { name: f, sha256: sha(raw), bytes: raw.length, isEnvelope: data?.format === 'dioramates.save', saveSchemaVersion: data?.saveSchemaVersion ?? null, version: data?.version ?? null, payloadVersion: data?.payload?.version ?? null };
    } catch { return { name: f, error: true }; }
  });
}
function payloadOf(envelopeLike) { return envelopeLike?.payload ?? envelopeLike; }
/** Durable envelope v5 captured by the upgrade scenario (fallback: the verified second-launch envelope from C). */
function capturedEnvelopePath() {
  for (const name of ['B-after-upgrade-envelope-v5.json', 'C-second-launch-envelope-v5.json']) {
    const p = path.join(ARTIFACTS_DIR, name);
    if (fs.existsSync(p)) return p;
  }
  throw new Error('no captured envelope v5 artifact available (B/C did not reach their durable copy step)');
}
function viewFromPayload(p) {
  return {
    onboarding: p.onboarding, points: Math.floor(p.points), lifetime: p.lifetime,
    creatures: (p.creatures || []).map((c) => ({ id: c.id, species: c.species, variant: c.variant, name: c.name, active: c.active !== false, rarity: c.rarity })),
    eggs: (p.incubator?.eggs || []).map((e) => ({ slot: e.slot, eggId: e.eggId })),
    incubatorSlots: p.incubator?.slots ?? null,
    placed: (p.collection?.tiles || []).filter((t) => t.placed).map((t) => ({ id: t.id, col: t.placed.col, row: t.placed.row })),
    unplaced: (p.collection?.tiles || []).filter((t) => !t.placed).map((t) => t.id),
    ownedObjectKeys: (p.unlocks || []).slice(),
  };
}
function sameCreatures(a, b) { return JSON.stringify(a.map((c) => [c.id, c.species, c.variant, c.name]).sort()) === JSON.stringify(b.map((c) => [c.id, c.species, c.variant, c.name]).sort()); }
function samePlaced(a, b) { return JSON.stringify(a.map((t) => [t.id, t.col, t.row]).sort()) === JSON.stringify(b.map((t) => [t.id, t.col, t.row]).sort()); }

// UI interactions
async function openSettingsTab(tab) {
  const { page } = at();
  const dock = page.locator('#pb-ui .pb-dock button[data-dock="settings"]');
  // Clicking the already-active dock button would toggle the sheet CLOSED — only click it when Settings is not active.
  if ((await dock.count()) > 0) {
    const pressed = await dock.getAttribute('aria-pressed');
    if (pressed !== 'true') { await dock.click(); await sleep(520); }
  }
  const t = page.locator(`#pb-ui [role="tab"][data-tab="${tab}"]`);
  await t.waitFor({ state: 'visible', timeout: 20000 });
  const selected = await t.getAttribute('aria-selected');
  if (selected !== 'true') { await t.click(); await sleep(650); }
  return { dockPressed: await dock.getAttribute('aria-pressed'), selected };
}
async function waitAboutVersion(expected, timeout = 25000) {
  const { page } = at();
  await page.waitForFunction((v) => { const el = document.querySelector('[data-about-version]'); return !!el && (el.textContent || '').includes(v); }, expected, { timeout }).catch(() => {});
  return page.evaluate(() => {
    const pick = (sel) => document.querySelector(sel)?.textContent?.trim() ?? null;
    const buttons = [...document.querySelectorAll('[data-about-root] [data-action]')].map((b) => ({ action: b.dataset.action, text: (b.textContent || '').trim(), disabled: b.disabled, in: b.closest('[data-about-update-actions]') ? 'updates' : b.closest('[data-about-backup-actions]') ? 'backups' : 'other' }));
    return {
      appName: pick('[data-about-app]'), version: pick('[data-about-version]'), channel: pick('[data-about-channel]'), status: pick('[data-about-status]'), hint: pick('[data-about-hint]'), releaseNotes: pick('[data-about-release-notes]'),
      rootText: (document.querySelector('[data-about-root]')?.innerText || '').slice(0, 1600), buttons,
    };
  });
}
/** Bring the About & Updates block (bottom of the Window tab) into the visible Settings sheet before screenshots. */
async function scrollAbout() {
  const { page } = at();
  await page.evaluate(() => { const el = document.querySelector('[data-about-root]'); if (el) el.scrollIntoView({ block: 'start', inline: 'nearest' }); });
  await sleep(650);
}
async function clickLanguage(code) {
  const { page } = at();
  await openSettingsTab('language');
  const btn = page.locator(`#pb-ui .pb-chips[data-control="language"] button[data-value="${code}"]`);
  await btn.waitFor({ state: 'visible', timeout: 15000 });
  await btn.click(); await sleep(1000);
  return page.evaluate((c) => ({ lang: document.documentElement.lang, checked: document.querySelector(`#pb-ui .pb-chips[data-control="language"] button[data-value="${c}"]`)?.getAttribute('aria-checked') ?? null }), code);
}
async function clickGraphics(target) {
  const { page } = at();
  await openSettingsTab('graphics');
  const chips = await page.locator('#pb-ui .pb-chips[data-control="graphicsQuality"] button').evaluateAll((bs) => bs.map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') })));
  await page.locator(`#pb-ui .pb-chips[data-control="graphicsQuality"] button[data-value="${target}"]`).click(); await sleep(1300);
  const after = await page.locator('#pb-ui .pb-chips[data-control="graphicsQuality"] button').evaluateAll((bs) => bs.map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') })));
  return { chips, after, worldQuality: await page.evaluate(() => window.pb?.world?.graphicsQuality ?? null) };
}

// ── scenario helpers ──────────────────────────────────────────────────────────────────────────────────────────
async function verifyInstalled(label, expectedVersion, expectedExePeVersion) {
  const s = shortcuts();
  const reg = readRegistry();
  const pe = await inspectPeFile(oldExe, { expectedVersion: expectedVersion, expectedFileDescription: [EXPECTED.productName], requireUnsigned: true, label: 'installed app exe' });
  for (const c of pe.checks) check(`${label}.installedExe.${c.id}`, c.ok, c.detail);
  check(`${label}.installedExe.existsAndVersion`, pe.exists && pe.facts?.pe?.ProductName === EXPECTED.productName && (pe.facts?.pe?.ProductVersion === `${expectedExePeVersion}.0` || pe.facts?.pe?.ProductVersion === expectedExePeVersion || pe.facts?.pe?.FileVersion === expectedExePeVersion || pe.facts?.pe?.FileVersion === `${expectedExePeVersion}.0`), `installed ${rel(oldExe).replace('release/', '')} ProductName=${pe.facts?.pe?.ProductName} ProductVersion=${pe.facts?.pe?.ProductVersion} FileVersion=${pe.facts?.pe?.FileVersion} NotSigned=${pe.facts?.pe?.SignatureStatus === 'NotSigned'}`);
  check(`${label}.registry.uninstallKey`, reg.uninstallKeyExists && reg.uninstall?.DisplayName === 'Dioramates' && reg.uninstall?.DisplayVersion === expectedVersion, `uninstall key DisplayName=${JSON.stringify(reg.uninstall?.DisplayName)} DisplayVersion=${JSON.stringify(reg.uninstall?.DisplayVersion)} expected=${JSON.stringify(expectedVersion)}`);
  check(`${label}.registry.quietUninstall`, typeof reg.uninstall?.QuietUninstallString === 'string' && reg.uninstall.QuietUninstallString.includes('/currentuser') && reg.uninstall.QuietUninstallString.includes('/S') && reg.uninstall.QuietUninstallString.includes('Uninstall Dioramates.exe'), `QuietUninstallString=${JSON.stringify(reg.uninstall?.QuietUninstallString)}`);
  check(`${label}.registry.installLocation`, reg.installKeyExists && reg.install?.InstallLocation === INSTALL_DIR && String(reg.install?.KeepShortcuts) === 'true' && reg.install?.ShortcutName === 'Dioramates' && reg.install?.MenuDirectory === 'Dioramates', `InstallLocation=${JSON.stringify(reg.install?.InstallLocation)} matches custom /D dir=${reg.install?.InstallLocation === INSTALL_DIR}; KeepShortcuts=${JSON.stringify(reg.install?.KeepShortcuts)} ShortcutName=${JSON.stringify(reg.install?.ShortcutName)} MenuDirectory=${JSON.stringify(reg.install?.MenuDirectory)}`);
  const sm = readShortcut(s.menuCategoryLnk);
  const dt = readShortcut(s.desktopLnk);
  check(`${label}.shortcuts.startMenu`, sm.exists && sm.target === oldExe, `Start Menu Programs\\Dioramates\\Dioramates.lnk exists=${sm.exists} target=${JSON.stringify(sm.target)} expected installed exe=${JSON.stringify(oldExe)}`);
  check(`${label}.shortcuts.desktop`, dt.exists && dt.target === oldExe, `Desktop Dioramates.lnk exists=${dt.exists} target=${JSON.stringify(dt.target)} expected installed exe=${JSON.stringify(oldExe)} (not in default Programs dir)`);
  check(`${label}.shortcuts.customInstallDir`, path.basename(INSTALL_DIR).includes('Dioramates') && INSTALL_DIR !== path.join(LOCAL, 'Programs', 'Dioramates') && sm.target === oldExe, `installed into custom /D dir ${INSTALL_DIR.replace(LOCAL, '<LOCALAPPDATA>')} — the default %LOCALAPPDATA%\\Programs\\Dioramates (local runtime) is untouched`);
  return { reg, sm, dt, pe: pe.facts };
}

// ── scenarios ─────────────────────────────────────────────────────────────────────────────────────────────────
async function scenarioA() {
  console.log('[e2e] ── Scenario A: clean install of legacy 0.1.0-qa, real UI onboarding + relaunch persistence');
  const inst = ensureInstalled('old', 'A.install-old');
  check('A.install.exitZero', inst?.exitCode === 0, inst ? `silent NSIS install exit=${inst.exitCode} in ${inst.elapsedSeconds}s to isolated dir` : 'already installed');
  check('A.install.installedFiles', fs.existsSync(oldExe) && fs.existsSync(path.join(INSTALL_DIR, 'Uninstall Dioramates.exe')) && fs.existsSync(path.join(INSTALL_DIR, 'resources/app/electron/main.cjs')) && fs.existsSync(path.join(INSTALL_DIR, 'resources/content/economy.json')), `installed files: exe=${fs.existsSync(oldExe)} uninstaller=${fs.existsSync(oldUninstaller)} resources app/content present`);
  const v = await verifyInstalled('A', OLD_VERSION, '0.1.0');
  const installedExeSha = await sha256File(oldExe);
  const profile = path.join(PROFILES, 'old-ui');
  fs.rmSync(profile, { recursive: true, force: true });
  let h = await launch(oldExe, profile, 'A-old-fresh');
  const fresh = await readView(h.page);
  check('A.fresh.initialState', fresh.onboarding === 'welcome' && fresh.creatures.length === 0 && fresh.eggs.length === 0 && fresh.points === 0 && fresh.saveVersion === '4', `fresh old profile: onboarding=${fresh.onboarding} creatures=${fresh.creatures.length} eggs=${fresh.eggs.length} points=${fresh.points} saveVersion=${fresh.saveVersion}`);
  await shot(h.page, 'A-01-old-fresh-onboarding');
  const card = h.page.locator('#pb-ui .pb-card');
  const cardText0 = await card.innerText();
  check('A.ui.onboardingWelcomeShown', /free egg/i.test(cardText0) && /tiny world/i.test(cardText0), `old onboarding card: ${JSON.stringify(cardText0.slice(0, 110))}`);
  await card.getByRole('button', { name: /Start with a free egg/i }).click(); await sleep(700);
  const cardText1 = await card.innerText();
  await shot(h.page, 'A-02-old-onboarding-step2');
  await card.getByRole('button', { name: /Take the egg/i }).click(); await sleep(1300);
  const afterEgg = await readView(h.page);
  check('A.ui.onboardingRealClick', /first egg/i.test(cardText1) && afterEgg.onboarding === 'hatching' && afterEgg.eggs.length === 1 && afterEgg.eggs[0].eggId === 'meadow_egg', `real UI clicks: step2=${JSON.stringify(cardText1.slice(0, 70))} → onboarding=${afterEgg.onboarding} eggs=${JSON.stringify(afterEgg.eggs)}`);
  await shot(h.page, 'A-03-old-after-onboarding');
  // Real Settings → Graphics click on the old app.
  await h.page.locator('#pb-ui .pb-dock button[data-dock="settings"]').click(); await sleep(850);
  const chips = await h.page.locator('#pb-ui .pb-chips[data-control="graphicsQuality"] button').evaluateAll((bs) => bs.map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') })));
  const gfxTarget = (chips.find((c) => c.pressed !== 'true' && c.value === 'low') || chips.find((c) => c.pressed !== 'true'))?.value ?? null;
  check('A.settings.graphicsChips', chips.length >= 2 && !!gfxTarget, `old Settings Graphics chips=${JSON.stringify(chips)} → clicking ${JSON.stringify(gfxTarget)} (currently selected ${JSON.stringify(chips.find((c) => c.pressed === 'true')?.value)})`);
  await h.page.locator(`#pb-ui .pb-chips[data-control="graphicsQuality"] button[data-value="${gfxTarget}"]`).click(); await sleep(1100);
  await shot(h.page, 'A-04-old-settings-graphics');
  const preQuit = await readView(h.page);
  await quit(h); h = null;
  const saveFile = path.join(profile, 'save.json'); const backupFile = path.join(profile, 'save.backup.json');
  const oldSave = readJson(saveFile); const oldBackup = readJson(backupFile); const oldSettings = readJson(path.join(profile, 'settings.json'));
  check('A.persist.bareV4', !!oldSave && oldSave.version === 4 && oldSave.format === undefined && oldSave.saveSchemaVersion === undefined && oldSave.payload === undefined && oldSave.onboarding === 'hatching' && oldSave.incubator?.eggs?.length === 1, `old app save.json is a bare v4 payload: version=${oldSave?.version} format=${oldSave?.format} saveSchemaVersion=${oldSave?.saveSchemaVersion} onboarding=${oldSave?.onboarding} eggs=${oldSave?.incubator?.eggs?.length}`);
  check('A.persist.settingsWritten', oldSettings?.performance?.graphicsQuality === gfxTarget, `settings.json performance.graphicsQuality=${JSON.stringify(oldSettings?.performance?.graphicsQuality)} expected=${JSON.stringify(gfxTarget)} (clicked in real Settings UI)`);
  check('A.persist.backupRotated', !!oldBackup && oldBackup.version === 4 && oldBackup.format === undefined, `old save.backup.json exists=${!!oldBackup} bare version=${oldBackup?.version}`);
  copyDurable(saveFile, 'A-old-ui-save-bare-v4.json');
  // Relaunch and verify persisted UI state.
  h = await launch(oldExe, profile, 'A-old-relaunch');
  const post = await readView(h.page);
  check('A.relaunch.statePersisted', post.onboarding === preQuit.onboarding && post.onboarding === 'hatching' && JSON.stringify(post.eggs) === JSON.stringify(preQuit.eggs) && post.eggs.length === 1 && post.points >= preQuit.points && post.points <= preQuit.points + 10, `relaunch restored onboarding=${post.onboarding} eggs=${JSON.stringify(post.eggs)} points=${post.points} (pre-quit onboarding=${preQuit.onboarding} points=${preQuit.points}; passive accrual ≤10 allowed)`);
  check('A.relaunch.settingsPersisted', post.quality === gfxTarget, `world graphics quality after relaunch=${JSON.stringify(post.quality)} equals clicked target=${JSON.stringify(gfxTarget)}; settings.json=${JSON.stringify(readJson(path.join(profile, 'settings.json'))?.performance?.graphicsQuality)}`);
  check('A.relaunch.rendererErrors', h.errors.length === 0, h.errors.length ? h.errors : '0 renderer console/page errors on relaunch');
  await shot(h.page, 'A-05-old-relaunch-persisted');
  await quit(h);
  evidence.scenarios.A = { installedVersion: OLD_VERSION, installDir: INSTALL_DIR, profileName: 'old-ui', installedExeSha256: installedExeSha, onboardingCard: { step1: cardText0.slice(0, 400), step2: cardText1.slice(0, 400) }, graphicsTarget: gfxTarget, preQuit, relaunch: post, save: { version: oldSave.version, onboarding: oldSave.onboarding, eggs: oldSave.incubator.eggs.length, points: oldSave.points, sha256: shaFileSync(saveFile) }, summary: 'real old-version installer + real old-app UI onboarding & Settings click persisted across graceful quit/relaunch; bare v4 save' };
}

async function scenarioB() {
  console.log('[e2e] ── Scenario B: rich legacy progression in old app → real NSIS upgrade to 0.2.0 → migration + About/language/graphics + relaunch');
  if (ctx.installed !== 'old') ensureInstalled('old', 'B.ensure-old');
  const profile = path.join(PROFILES, 'upgrade');
  fs.rmSync(profile, { recursive: true, force: true }); fs.mkdirSync(profile, { recursive: true });
  ctx.upgradeProfile = profile;
  await prepareFixtures();
  const seed = buildLegacySeed({ now: Date.now(), points: 50000, lifetime: 50000, onboarding: 'done' });
  fs.writeFileSync(path.join(profile, 'save.json'), JSON.stringify(seed, null, 2) + '\n');
  let h = await launch(oldExe, profile, 'B-old-seeded');
  let view = await readView(h.page);
  check('B.old.seedLoaded', view.points === 50000 && view.onboarding === 'done' && view.placedTiles.length === 9 && view.creatures.length === 0, `old app loaded legacy v4 seed: points=${view.points} onboarding=${view.onboarding} placedTiles=${view.placedTiles.length} creatures=${view.creatures.length}`);
  await shot(h.page, 'B-01-old-seeded-rich');
  // Real Shop UI click: buy the first affordable item (meadow egg).
  await h.page.locator('#pb-ui .pb-dock button[data-dock="shop"]').click(); await sleep(950);
  const beforeBuy = await readView(h.page);
  const row = h.page.locator('#pb-ui .pb-row:has(button.pb-buy:not([disabled]))').first();
  const boughtKey = await row.getAttribute('data-shop-key');
  await row.locator('button.pb-buy').first().click(); await sleep(1000);
  const afterBuy = await readView(h.page);
  const boughtCost = beforeBuy.shop.find((s) => s.key === boughtKey)?.cost ?? null;
  // Passive dew keeps accruing between reads, so allow a small positive accrual on top of the exact price.
  check('B.old.uiShopPurchase', afterBuy.points >= beforeBuy.points - boughtCost && afterBuy.points <= beforeBuy.points - boughtCost + 10 && afterBuy.eggs.length === 1 && afterBuy.eggs[0].eggId === 'meadow_egg', `real old Shop UI click bought ${boughtKey}: points ${beforeBuy.points}→${afterBuy.points} (cost ${boughtCost}, passive accrual ≤10 allowed), eggs=${JSON.stringify(afterBuy.eggs)}`);
  // Real Player commands through the old runtime: incubator slot, habitat tile, look, capacity, then place the tile (layout change).
  const cmds = await h.page.evaluate(() => {
    const p = window.pb.world.player; const out = {};
    for (const key of ['incubator:slot', 'tile:expand_meadow', 'object:tree_round:autumn', 'capacity:1']) { try { out[key] = p.buy(key); } catch (e) { out[key] = { ok: false, error: String(e) }; } }
    try { const cells = p.placementCells('expand_meadow'); out.placementCells = cells.length; if (cells.length) out.placeTile = p.placeTile('expand_meadow', cells[0].col, cells[0].row); } catch (e) { out.placeTile = { ok: false, error: String(e) }; }
    return out;
  });
  await sleep(700);
  view = await readView(h.page);
  check('B.old.commands', ['incubator:slot', 'tile:expand_meadow', 'object:tree_round:autumn', 'capacity:1'].every((k) => cmds[k]?.ok === true) && cmds.placeTile?.ok === true, `old runtime Player commands: incubator:slot=${JSON.stringify(cmds['incubator:slot'])} tile:expand_meadow=${JSON.stringify(cmds['tile:expand_meadow'])} object:tree_round:autumn=${JSON.stringify(cmds['object:tree_round:autumn'])} capacity:1=${JSON.stringify(cmds['capacity:1'])} placeTile=${JSON.stringify(cmds.placeTile)}`);
  check('B.old.progressionState', view.placedTiles.length === 10 && view.placedTiles.some((t) => t.id === 'expand_meadow') && view.unplacedTiles.length === 0 && view.incubatorSlots === 2 && view.ownedShop.includes('tile:expand_meadow') && view.ownedShop.includes('object:tree_round:autumn') && view.capacity?.tiles >= 18, `old progression: placedTiles=${view.placedTiles.length} (new tile at ${JSON.stringify(view.placedTiles.find((t) => t.id === 'expand_meadow'))}) unplaced=${view.unplacedTiles.length} incubatorSlots=${view.incubatorSlots} ownedShop=${JSON.stringify(view.ownedShop)} capacity=${JSON.stringify(view.capacity)}`);
  await shot(h.page, 'B-02-old-progressed-waiting-egg');
  // Wait for the purchased egg to incubate in real time, then hatch + rename through the real old Player.
  const tEgg = Date.now(); let ready = false; let eggState = null;
  while (Date.now() - tEgg < 210000) {
    eggState = await h.page.evaluate(() => { const e = window.pb.world.player.view().eggs[0]; return e ? { ready: !!e.ready, slot: e.slot, eggId: e.eggId } : null; });
    if (eggState?.ready) { ready = true; break; }
    await sleep(4000);
  }
  const waitedSeconds = round((Date.now() - tEgg) / 1000, 1);
  check('B.old.eggIncubated', ready, `purchased meadow egg became hatch-ready after ${waitedSeconds}s real incubation (observed view.eggs[0].ready=${eggState?.ready})`);
  let hatch = null;
  if (ready) {
    hatch = await h.page.evaluate(() => {
      const p = window.pb.world.player; const slot = p.view().eggs[0]?.slot ?? 0; const h = p.hatch(slot); const v = p.view(); const id = v.creatures[0]?.id;
      if (id) p.rename(id, 'QA Sprout');
      const v2 = p.view(); return { hatch: h, renameApplied: v2.creatures[0]?.name === 'QA Sprout', creatures: v2.creatures.map((c) => ({ id: c.id, species: c.species, variant: c.variant, name: c.name, rarity: c.rarity, active: c.active })) };
    });
    await sleep(900);
    view = await readView(h.page);
    check('B.old.creatureHatched', hatch.hatch?.ok === true && hatch.renameApplied === true && view.creatures.length === 1 && view.creatures[0].name === 'QA Sprout' && view.eggs.length === 0, `hatch=${JSON.stringify(hatch.hatch)} renameApplied=${hatch.renameApplied} → creatures=${JSON.stringify(view.creatures)} eggs=${view.eggs.length}`);
  } else {
    check('B.old.creatureHatched', false, 'egg did not become ready within 210s; hatch skipped');
  }
  await shot(h.page, 'B-03-old-creature-hatched');
  const preUpgrade = await readView(h.page);
  await quit(h); h = null;
  const oldSaveRaw = fs.readFileSync(path.join(profile, 'save.json')); const oldSave = JSON.parse(oldSaveRaw.toString('utf8'));
  ctx.oldSaveSha = sha(oldSaveRaw);
  ctx.oldView = viewFromPayload(oldSave);
  check('B.legacySave.bareV4', oldSave.version === 4 && oldSave.format === undefined && oldSave.saveSchemaVersion === undefined && oldSave.payload === undefined && oldSave.creatures?.length === 1 && oldSave.creatures[0].name === 'QA Sprout' && oldSave.incubator?.eggs?.length === 0, `old app wrote bare v4 legacy save: version=${oldSave.version} format=${oldSave.format} saveSchemaVersion=${oldSave.saveSchemaVersion} creatures=${oldSave.creatures?.length} name=${JSON.stringify(oldSave.creatures?.[0]?.name)} points=${oldSave.points}`);
  const legacyCopy = copyDurable(path.join(profile, 'save.json'), 'B-legacy-v4-written-by-old-0.1.0-qa.json');
  ctx.oldSavePath = path.join(ARTIFACTS_DIR, legacyCopy.name);
  evidence.scenarios.B = { old: { shopUiPurchase: { key: boughtKey, cost: boughtCost, points: `${beforeBuy.points}→${afterBuy.points}` }, commands: cmds, hatch, waitedSeconds, preUpgrade, legacySave: { path: 'release/qa/Dioramates-Setup-0.1.0-qa-x64.exe', savePath: rel(ctx.oldSavePath), sha256: ctx.oldSaveSha, bytes: oldSaveRaw.length, version: oldSave.version, points: oldSave.points, creatures: oldSave.creatures, placedTiles: oldSave.collection.tiles.filter((t) => t.placed).length } } };
  // ── Real NSIS upgrade: install the NEW 0.2.0 Setup over the existing 0.1.0-qa install in place.
  const oldInstalledShaBeforeUpgrade = await sha256File(oldExe);
  const up = installArtifact(NEW_ARTIFACT, 'B.upgrade-install-new-over-old');
  ctx.installed = 'new';
  check('B.upgrade.exitZero', up.exitCode === 0, `NSIS /S /currentuser /D=<same dir> exit=${up.exitCode} in ${up.elapsedSeconds}s`);
  const newArt = evidence.artifacts.new || {};
  const newInstalledPe = await inspectPeFile(oldExe, { expectedVersion: VERSION, expectedFileDescription: [EXPECTED.productName], requireUnsigned: true, label: 'installed new app exe' });
  const newInstalledSha = await sha256File(oldExe);
  for (const c of newInstalledPe.checks) check(`B.upgrade.installedExe.${c.id}`, c.ok, c.detail);
  check('B.upgrade.exeReplaced', newInstalledSha !== oldInstalledShaBeforeUpgrade && newInstalledPe.facts?.pe?.ProductVersion === `${VERSION}.0`, `installed exe hash changed ${oldInstalledShaBeforeUpgrade.slice(0, 12)}…→${newInstalledSha.slice(0, 12)}…; ProductVersion=${newInstalledPe.facts?.pe?.ProductVersion} FileVersion=${newInstalledPe.facts?.pe?.FileVersion} NotSigned=${newInstalledPe.facts?.pe?.SignatureStatus === 'NotSigned'}`);
  await verifyInstalled('B.upgrade', VERSION, VERSION);
  evidence.scenarios.B.upgrade = { installedOverOldInPlace: true, installerExit: up.exitCode, elapsedSeconds: up.elapsedSeconds, installDirUnchanged: INSTALL_DIR, oldInstalledExeSha256: oldInstalledShaBeforeUpgrade, newInstalledExeSha256: newInstalledSha, newInstalledPe: newInstalledPe.facts?.pe ?? null };
  // ── Launch NEW installed exe on the same profile (real migration happens here).
  h = await launch(oldExe, profile, 'B-new-after-upgrade');
  const infoFirst = await appInfo(h.page);
  const viewFirst = await readView(h.page);
  check('B.new.appInfo', !!infoFirst && infoFirst.version === VERSION && infoFirst.packaged === true && infoFirst.saveSchemaVersion === 5 && infoFirst.channel === 'local' && infoFirst.savePath === profile && /^pl_[0-9a-f]{24}$/.test(String(infoFirst.playerId || '')), `new installed app info: version=${infoFirst?.version} packaged=${infoFirst?.packaged} saveSchemaVersion=${infoFirst?.saveSchemaVersion} channel=${infoFirst?.channel} savePath=<isolated profile>=${infoFirst?.savePath === profile} playerId=${String(infoFirst?.playerId || '').slice(0, 9)}… contentVersion=${infoFirst?.contentVersion}`);
  evidence.scenarios.B.new = { appInfoFirst: infoFirst, migration: {} };
  // File-level migration evidence (the shell migrates during pb:init before the renderer boots).
  const saveAfter = readEnvelopeFile(path.join(profile, 'save.json'));
  const preMig = envelopeFilesIn(profile, 'pre-migration'); const preUpd = envelopeFilesIn(profile, 'pre-update');
  const migLog = readJson(path.join(profile, 'metadata/migrations.json')); const updLog = readJson(path.join(profile, 'metadata/updates.json')); const installState = readJson(path.join(profile, 'metadata/install-state.json'));
  const migEntries = Array.isArray(migLog) ? migLog : Array.isArray(migLog?.entries) ? migLog.entries : Array.isArray(migLog?.migrations) ? migLog.migrations : [];
  const updEntries = Array.isArray(updLog) ? updLog : Array.isArray(updLog?.entries) ? updLog.entries : Array.isArray(updLog?.updates) ? updLog.updates : [];
  check('B.migration.envelopeV5', !!saveAfter && saveAfter.isEnvelope && saveAfter.data.payload?.version === 4 && saveAfter.data.gameVersion === VERSION && saveAfter.data.contentVersion === infoFirst?.contentVersion && saveAfter.data.playerId === infoFirst?.playerId && saveAfter.data.revision >= 1, `save.json after upgrade: format=${saveAfter?.data?.format} saveSchemaVersion=${saveAfter?.data?.saveSchemaVersion} payload.version=${saveAfter?.data?.payload?.version} gameVersion=${saveAfter?.data?.gameVersion} contentVersion=${saveAfter?.data?.contentVersion} playerId=${String(saveAfter?.data?.playerId || '').slice(0, 9)}… revision=${saveAfter?.data?.revision}`);
  check('B.migration.preMigrationBackupExact', preMig.length === 1 && preMig[0].sha256 === ctx.oldSaveSha && preMig[0].version === 4 && preMig[0].isEnvelope === false, `backups/pre-migration: ${preMig.length} file(s) ${JSON.stringify(preMig.map((f) => ({ name: f.name, sha256: f.sha256.slice(0, 12) + '…', version: f.version, envelope: f.isEnvelope })))} — exact raw old primary sha256 matches pre-upgrade save`);
  check('B.migration.preUpdateBackupExact', preUpd.length === 1 && preUpd[0].sha256 === ctx.oldSaveSha && preUpd[0].isEnvelope === false, `backups/pre-update: ${preUpd.length} file(s) exact raw old primary sha256 matches=${preUpd[0]?.sha256 === ctx.oldSaveSha}`);
  check('B.migration.logRecorded', migEntries.some((e) => e && e.ok === true && Number(e.fromVersion) === 4 && Number(e.toVersion) === 5) && installState?.lastRunAppVersion === VERSION && installState?.lastSaveSchemaVersion === 5, `metadata/migrations.json entries=${migEntries.length} (${JSON.stringify(migEntries.map((e) => ({ ok: e.ok, from: e.fromVersion, to: e.toVersion, steps: e.steps })))}) · install-state lastRunAppVersion=${installState?.lastRunAppVersion} lastSaveSchemaVersion=${installState?.lastSaveSchemaVersion}`);
  check('B.migration.updateLogRecorded', updEntries.some((e) => e && /pre-update/.test(String(e.type || ''))) && installState?.lastRunAppVersion === VERSION, `metadata/updates.json entries=${updEntries.length} (${JSON.stringify(updEntries.map((e) => e.type))})`);
  const newPayloadFirst = payloadOf(saveAfter?.data);
  check('B.migration.progressionIntactInEnvelope', !!newPayloadFirst && newPayloadFirst.version === 4 && newPayloadFirst.creatures?.length === 1 && newPayloadFirst.creatures[0].name === 'QA Sprout' && newPayloadFirst.collection?.tiles?.some((t) => t.id === 'expand_meadow' && t.placed) && newPayloadFirst.incubator?.slots === 2 && newPayloadFirst.points >= preUpgrade.points && newPayloadFirst.lifetime >= preUpgrade.lifetime, `migrated payload: points=${newPayloadFirst?.points} lifetime=${newPayloadFirst?.lifetime} creatures=${JSON.stringify((newPayloadFirst?.creatures || []).map((c) => ({ id: c.id, name: c.name, species: c.species })))} incubator.slots=${newPayloadFirst?.incubator?.slots} placed new tile=${!!newPayloadFirst?.collection?.tiles?.some((t) => t.id === 'expand_meadow' && t.placed)}`);
  const v1 = viewFirst;
  check('B.new.uiProgressionIntact', v1.creatures.length === 1 && v1.creatures[0].name === 'QA Sprout' && v1.creatures[0].id === hatch?.creatures?.[0]?.id && samePlaced(v1.placedTiles, preUpgrade.placedTiles) && v1.incubatorSlots === 2 && v1.ownedShop.includes('tile:expand_meadow') && v1.ownedShop.includes('object:tree_round:autumn') && v1.onboarding === preUpgrade.onboarding && v1.points >= preUpgrade.points && v1.points <= preUpgrade.points + 300 && v1.lifetime >= preUpgrade.lifetime, `new app UI after migration: points ${preUpgrade.points}→${v1.points} lifetime=${v1.lifetime} onboarding=${v1.onboarding} creatures=${JSON.stringify(v1.creatures)} placedTiles=${v1.placedTiles.length} (same ids/positions=${samePlaced(v1.placedTiles, preUpgrade.placedTiles)}) incubatorSlots=${v1.incubatorSlots} ownedShop=${JSON.stringify(v1.ownedShop)}`);
  await shot(h.page, 'B-04-new-upgraded-main');
  // ── About & Updates in Settings → Window (bottom), version from the single package source.
  await openSettingsTab('window');
  const aboutInitial = await waitAboutVersion(VERSION);
  const initialLang = await h.page.evaluate(() => document.documentElement.lang);
  evidence.scenarios.B.new.about = { initialLang, aboutInitial };
  check('B.about.version', !!aboutInitial.version && aboutInitial.version.includes(VERSION), `Settings → Window → About [data-about-version]=${JSON.stringify(aboutInitial.version)} includes ${VERSION} (documentElement.lang=${JSON.stringify(initialLang)})`);
  check('B.about.releaseFacts', /Dioramates|DIORAMATES/i.test(String(aboutInitial.appName || '')) && aboutInitial.rootText.length > 80 && aboutInitial.buttons.some((b) => b.action === 'export-save') && aboutInitial.buttons.some((b) => b.action === 'import-save') && aboutInitial.buttons.some((b) => b.action === 'open-save-folder'), `About shows app=${JSON.stringify(aboutInitial.appName)} channel=${JSON.stringify(aboutInitial.channel)} update-status=${JSON.stringify(aboutInitial.status)} with export/import/open-folder actions`);
  check('B.about.updateHonestUnconfigured', aboutInitial.buttons.some((b) => b.action === 'check-updates') && !aboutInitial.buttons.some((b) => b.action === 'install-update'), `update actions: ${JSON.stringify(aboutInitial.buttons.filter((b) => b.in === 'updates').map((b) => ({ action: b.action, disabled: b.disabled })))} · status=${JSON.stringify(aboutInitial.status)} hint=${JSON.stringify(aboutInitial.hint)} — no install action without a configured feed`);
  // English About screenshot: if the machine defaulted to Thai, switch to English first, then capture.
  if (initialLang !== 'en-US') {
    const sw = await clickLanguage('en-US');
    check('B.lang.switchEnglish', sw.lang === 'en-US' && sw.checked === 'true', `live language switch → documentElement.lang=${JSON.stringify(sw.lang)} aria-checked=${JSON.stringify(sw.checked)}`);
    await openSettingsTab('window');
  }
  const aboutEn = await waitAboutVersion(VERSION);
  check('B.about.versionEnglish', String(aboutEn.version || '').includes(VERSION), `About in English: version=${JSON.stringify(aboutEn.version)} channel=${JSON.stringify(aboutEn.channel)} status=${JSON.stringify(aboutEn.status)}`);
  await scrollAbout();
  check('B.about.visibleInSettings', await h.page.evaluate(() => { const el = document.querySelector('[data-about-version]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; }), 'About version element scrolled into the visible window viewport in the Settings sheet before screenshot');
  await shot(h.page, 'B-05-new-settings-about-en');
  // Live switch to Thai (the persisted target for the relaunch proof).
  const swTh = await clickLanguage('th-TH');
  await sleep(500);
  const settingsAfterLang = readJson(path.join(profile, 'settings.json'));
  check('B.lang.switchThaiLive', swTh.lang === 'th-TH' && swTh.checked === 'true', `live language switch → documentElement.lang=${JSON.stringify(swTh.lang)} aria-checked=${JSON.stringify(swTh.checked)}`);
  check('B.lang.persistedToSettings', settingsAfterLang?.language === 'th-TH', `settings.json language=${JSON.stringify(settingsAfterLang?.language)} after live Thai switch`);
  await openSettingsTab('window');
  const aboutTh = await waitAboutVersion(VERSION);
  check('B.about.versionThai', String(aboutTh.version || '').includes(VERSION) && aboutTh.rootText !== aboutEn.rootText, `About in Thai: version=${JSON.stringify(aboutTh.version)} (copy changed from English, version still ${VERSION})`);
  await scrollAbout();
  await shot(h.page, 'B-06-new-settings-about-th');
  evidence.scenarios.B.new.about.english = aboutEn; evidence.scenarios.B.new.about.thai = aboutTh;
  // Graphics quality change through the real Settings UI.
  const gfxBefore = await h.page.locator('#pb-ui [role="tab"][data-tab="graphics"]').count();
  await openSettingsTab('graphics');
  const gfxChips = await h.page.locator('#pb-ui .pb-chips[data-control="graphicsQuality"] button').evaluateAll((bs) => bs.map((b) => ({ value: b.dataset.value, pressed: b.getAttribute('aria-pressed') })));
  const gfxCurrent = gfxChips.find((c) => c.pressed === 'true')?.value ?? null;
  const gfxTarget = ['medium', 'low', 'high'].find((v) => v !== gfxCurrent && gfxChips.some((c) => c.value === v)) ?? null;
  let gfxClick = null;
  if (gfxTarget) gfxClick = await clickGraphics(gfxTarget);
  await sleep(800);
  const settingsAfterGfx = readJson(path.join(profile, 'settings.json'));
  check('B.graphics.uiChange', !!gfxTarget && gfxClick?.worldQuality === gfxTarget && gfxClick?.after?.find((c) => c.value === gfxTarget)?.pressed === 'true', `Settings → Graphics clicked ${JSON.stringify(gfxTarget)} (was ${JSON.stringify(gfxCurrent)}): world.graphicsQuality=${JSON.stringify(gfxClick?.worldQuality)} chips after=${JSON.stringify(gfxClick?.after)}`);
  check('B.graphics.persistedToSettings', settingsAfterGfx?.performance?.graphicsQuality === gfxTarget, `settings.json performance.graphicsQuality=${JSON.stringify(settingsAfterGfx?.performance?.graphicsQuality)} expected=${JSON.stringify(gfxTarget)}`);
  await shot(h.page, 'B-07-new-settings-graphics');
  // A new acquisition in the new runtime (continues the migrated progression and bumps the envelope).
  const beforeBuyNew = await readView(h.page);
  const buyNew = await h.page.evaluate(() => window.pb.world.player.buy('tile:expand_path'));
  await sleep(1200);
  const afterBuyNew = await readView(h.page);
  // 120 dew is debited exactly; a background passive-dew tick can add a few dew between the two reads (observed +1).
  check('B.new.purchaseAfterUpgrade', buyNew?.ok === true && afterBuyNew.points >= beforeBuyNew.points - 120 && afterBuyNew.points <= beforeBuyNew.points - 120 + 10 && afterBuyNew.unplacedTiles.some((t) => t.id === 'expand_path'), `new app Player.buy('tile:expand_path')=${JSON.stringify(buyNew)}: points ${beforeBuyNew.points}→${afterBuyNew.points} (price 120, passive accrual ≤10 allowed) unplacedTiles=${JSON.stringify(afterBuyNew.unplacedTiles)}`);
  ctx.upgradeTargets = { lang: 'th-TH', quality: gfxTarget, creatureName: 'QA Sprout', placedCount: preUpgrade.placedTiles.length };
  const preQuitNew = await readView(h.page);
  await quit(h); h = null;
  // Post-quit file assertions.
  const envFinal = readEnvelopeFile(path.join(profile, 'save.json'));
  const backupFinal = readEnvelopeFile(path.join(profile, 'save.backup.json'));
  const preMigAfter = envelopeFilesIn(profile, 'pre-migration'); const preUpdAfter = envelopeFilesIn(profile, 'pre-update'); const ck = envelopeFilesIn(profile, 'checkpoints'); const dl = envelopeFilesIn(profile, 'daily');
  const migLogAfter = readJson(path.join(profile, 'metadata/migrations.json'));
  const migEntriesAfter = Array.isArray(migLogAfter) ? migLogAfter : Array.isArray(migLogAfter?.entries) ? migLogAfter.entries : Array.isArray(migLogAfter?.migrations) ? migLogAfter.migrations : [];
  // The last-flush payload is read from disk after quit; a passive-dew tick between the renderer read and the flush can add a few dew.
  check('B.persist.envelopeAfterQuit', !!envFinal && envFinal.isEnvelope && envFinal.data.revision > (saveAfter?.data?.revision ?? 0) && envFinal.data.playerId === saveAfter?.data?.playerId && envFinal.data.createdAt === saveAfter?.data?.createdAt && envFinal.data.payload?.creatures?.[0]?.name === 'QA Sprout' && envFinal.data.payload?.collection?.tiles?.some((t) => t.id === 'expand_path' && !t.placed) && envFinal.data.payload?.points >= afterBuyNew.points && envFinal.data.payload?.points <= afterBuyNew.points + 10, `post-quit save.json: revision ${saveAfter?.data?.revision}→${envFinal?.data?.revision} (playerId/createdAt stable, envelope v5), creatures=${JSON.stringify((envFinal?.data?.payload?.creatures || []).map((c) => c.name))} expand_path unplaced=${!!envFinal?.data?.payload?.collection?.tiles?.some((t) => t.id === 'expand_path' && !t.placed)} points=${envFinal?.data?.payload?.points} (view after purchase ${afterBuyNew.points}; passive accrual ≤10 allowed)`);
  check('B.persist.lastGoodAndVault', !!backupFinal && backupFinal.isEnvelope && backupFinal.data.payload?.creatures?.[0]?.name === 'QA Sprout' && ck.length >= 1 && dl.length >= 1 && ck.every((f) => f.isEnvelope) && dl.every((f) => f.isEnvelope), `save.backup.json envelope=${backupFinal?.isEnvelope} rev=${backupFinal?.data?.revision}; checkpoints=${ck.length} ${JSON.stringify(ck.map((f) => f.name))}; daily=${dl.length} ${JSON.stringify(dl.map((f) => f.name))}`);
  check('B.migration.notDoubleOnSave', preMigAfter.length === 1 && preUpdAfter.length === 1 && migEntriesAfter.filter((e) => e?.ok === true && Number(e.fromVersion) === 4).length === 1, `after new-app saves/quit: pre-migration=${preMigAfter.length} pre-update=${preUpdAfter.length} migration-log v4→v5 successes=${migEntriesAfter.filter((e) => e?.ok === true && Number(e.fromVersion) === 4).length} (still exactly one migration)`);
  copyDurable(path.join(profile, 'save.json'), 'B-after-upgrade-envelope-v5.json');
  copyDurable(path.join(profile, 'backups/pre-migration') + path.sep + preMig[0].name, 'B-pre-migration-backup-raw-legacy-v4.json');
  evidence.scenarios.B.new.migration.afterQuit = { envelope: envFinal.shallow, backup: backupFinal.shallow, checkpoints: ck, daily: dl, preMigration: preMigAfter, preUpdate: preUpdAfter, migrationLogCount: migEntriesAfter.length, playerIdStable: envFinal.data.playerId === saveAfter?.data?.playerId, createdAtStable: envFinal.data.createdAt === saveAfter?.data?.createdAt };
  // ── Relaunch NEW without any flags or seeding: persistence proof.
  h = await launch(oldExe, profile, 'B-new-relaunch');
  const infoRe = await appInfo(h.page); const re = await readView(h.page);
  check('B.relaunch.version', infoRe?.version === VERSION && infoRe?.packaged === true && infoRe?.saveSchemaVersion === 5, `relaunch app info: version=${infoRe?.version} packaged=${infoRe?.packaged} saveSchemaVersion=${infoRe?.saveSchemaVersion}`);
  check('B.relaunch.progression', re.creatures.length === 1 && re.creatures[0].name === 'QA Sprout' && re.placedTiles.length === preUpgrade.placedTiles.length && re.placedTiles.some((t) => t.id === 'expand_meadow') && re.unplacedTiles.some((t) => t.id === 'expand_path') && re.points >= afterBuyNew.points && re.incubatorSlots === 2, `relaunch state: points=${re.points} (≥ ${afterBuyNew.points}) creatures=${JSON.stringify(re.creatures)} placed=${re.placedTiles.length} unplaced=${JSON.stringify(re.unplacedTiles.map((t) => t.id))} incubatorSlots=${re.incubatorSlots}`);
  check('B.relaunch.languagePersisted', re.lang === 'th-TH', `documentElement.lang after relaunch=${JSON.stringify(re.lang)} expected Thai persisted from live switch`);
  check('B.relaunch.graphicsPersisted', re.quality === gfxTarget && readJson(path.join(profile, 'settings.json'))?.performance?.graphicsQuality === gfxTarget, `world.graphicsQuality after relaunch=${JSON.stringify(re.quality)} expected=${JSON.stringify(gfxTarget)}; settings.json=${JSON.stringify(readJson(path.join(profile, 'settings.json'))?.performance?.graphicsQuality)}`);
  await shot(h.page, 'B-08-new-relaunch-persisted-th');
  const postRelaunch = await readView(h.page);
  await quit(h); h = null;
  const envAfterRe = readEnvelopeFile(path.join(profile, 'save.json'));
  check('B.relaunch.noRemigration', envelopeFilesIn(profile, 'pre-migration').length === 1 && envelopeFilesIn(profile, 'pre-update').length === 1 && envAfterRe.data.playerId === saveAfter?.data?.playerId && envAfterRe.data.createdAt === saveAfter?.data?.createdAt && envAfterRe.data.revision >= envFinal.data.revision, `after relaunch: pre-migration=${envelopeFilesIn(profile, 'pre-migration').length} pre-update=${envelopeFilesIn(profile, 'pre-update').length} playerId/createdAt stable, revision ${envFinal.data.revision}→${envAfterRe.data.revision}`);
  ctx.newFinalView = postRelaunch;
  evidence.scenarios.B.new.relaunch = { appInfo: infoRe, view: re, envelope: envAfterRe.shallow, summary: '0.2.0 relaunch without flags restored Thai language, chosen graphics quality, creature QA Sprout, placed tile, purchased expand_path, points and no re-migration' };
  evidence.scenarios.B.pass = checks.filter((c) => c.id.startsWith('B.')).every((c) => c.ok);
}

async function scenarioP() {
  console.log('[e2e] ── Scenario P: installed 0.2.0 default-profile proof (--profile-info, read-only) + real profile guards');
  if (ctx.installed !== 'new') ensureInstalled('new', 'P.ensure-new');
  const exe = oldExe;
  const runInfo = (extraEnv) => {
    const env = cleanEnv(extraEnv || {});
    for (const k of ['PB_USER_DATA']) if (!extraEnv || !(k in extraEnv)) delete env[k];
    const res = spawnSync(exe, ['--profile-info'], { encoding: 'utf8', windowsHide: true, timeout: 60000, env });
    const lines = (res.stdout || '').trim().split(/\r?\n/).filter(Boolean);
    let info = null; try { info = JSON.parse(lines[lines.length - 1] || 'null'); } catch { /* ignore */ }
    return { exitCode: res.status, stdoutLines: lines, info, stderr: (res.stderr || '').slice(-400), elapsedMs: res.elapsedMs, error: res.error ? res.error.message : null };
  };
  const t = Date.now();
  const def = runInfo({});
  const tookMs = Date.now() - t;
  check('P.profileInfo.defaultExit', def.exitCode === 0 && def.info?.exitAfterDiagnostic === true && def.stdoutLines.length === 1, `installed exe --profile-info (no PB_USER_DATA): exit=${def.exitCode} one JSON line=${def.stdoutLines.length} elapsed=${tookMs}ms`);
  const expectedUserData = path.join(ROAMING, 'Dioramates');
  check('P.profileInfo.canonicalDefault', def.info?.userData === expectedUserData && def.info?.canonicalProfileDir === expectedUserData && def.info?.profileIsolated === false && def.info?.packaged === true, `default profile discovery without launching the app: userData=${JSON.stringify(def.info?.userData)} canonicalProfileDir=${JSON.stringify(def.info?.canonicalProfileDir)} (expected %APPDATA%\\Dioramates = ${JSON.stringify(expectedUserData)}) profileIsolated=${def.info?.profileIsolated} packaged=${def.info?.packaged}`);
  check('P.profileInfo.runtimeFacts', def.info?.appVersion === VERSION && def.info?.saveSchemaVersion === 5 && def.info?.saveFormat === 'dioramates.save' && String(def.info?.contentVersion || '').startsWith('sha256:') && def.info?.appId === EXPECTED.appId && def.info?.channel === 'local', `profile-info facts: appVersion=${def.info?.appVersion} saveSchemaVersion=${def.info?.saveSchemaVersion} saveFormat=${def.info?.saveFormat} contentVersion=${def.info?.contentVersion} contentFiles=${def.info?.contentFiles} appId=${def.info?.appId} channel=${def.info?.channel}`);
  // Isolated --profile-info leaves the requested profile untouched (read-only diagnostic).
  const probeDir = path.join(STAGE, 'profile-info-probe');
  fs.rmSync(probeDir, { recursive: true, force: true });
  const iso = runInfo({ PB_USER_DATA: probeDir });
  const probeEntries = fs.existsSync(probeDir) ? fs.readdirSync(probeDir) : [];
  check('P.profileInfo.isolatedReadOnly', iso.exitCode === 0 && iso.info?.userData === probeDir && iso.info?.profileIsolated === true && probeEntries.length === 0 && iso.info?.legacyProfileCopied === false, `installed exe --profile-info with PB_USER_DATA: exit=${iso.exitCode} userData=<probe>=${iso.info?.userData === probeDir} profileIsolated=${iso.info?.profileIsolated} legacyProfileCopied=${iso.info?.legacyProfileCopied}; explicit PB_USER_DATA dir may be created empty by design — entries written=${probeEntries.length} (${JSON.stringify(probeEntries)})`);
  evidence.scenarios.P = { defaultInfo: def.info, isolatedInfo: iso.info, expectedUserData, probeDirCreated: fs.existsSync(probeDir), probeDirEntries: probeEntries };
  check('P.noRealProfileWritesYet', (() => { const c = realProfileSnapshot(); const before = evidence.realProfileGuard?.before; return !!before && JSON.stringify(c.canonical) === JSON.stringify(before.canonical) && JSON.stringify(c.legacy) === JSON.stringify(before.legacy); })(), 'real %APPDATA%\\Dioramates and %APPDATA%\\pocket-biomes digests unchanged so far (all app launches used isolated PB_USER_DATA)');
}

async function scenarioC() {
  console.log('[e2e] ── Scenario C: idempotent migration of the real old-app legacy save in a fresh profile');
  if (ctx.installed !== 'new') ensureInstalled('new', 'C.ensure-new');
  const profile = path.join(PROFILES, 'migration-idempotence');
  fs.rmSync(profile, { recursive: true, force: true }); fs.mkdirSync(profile, { recursive: true });
  fs.copyFileSync(ctx.oldSavePath, path.join(profile, 'save.json'));
  const legacy = readJson(path.join(profile, 'save.json'));
  let h = await launch(oldExe, profile, 'C-new-fresh-legacy-fixture');
  const info = await appInfo(h.page); const v1 = await readView(h.page);
  const env1 = readEnvelopeFile(path.join(profile, 'save.json'));
  const migLog1 = readJson(path.join(profile, 'metadata/migrations.json')); const migEntries1 = Array.isArray(migLog1) ? migLog1 : Array.isArray(migLog1?.entries) ? migLog1.entries : Array.isArray(migLog1?.migrations) ? migLog1.migrations : [];
  check('C.migrate.envelopeCreated', !!env1 && env1.isEnvelope && env1.data.payload?.version === 4 && env1.data.gameVersion === VERSION && env1.data.playerId === info?.playerId, `fresh profile with real old-app legacy save → launch new 0.2.0: envelope format=${env1?.data?.format} schema=${env1?.data?.saveSchemaVersion} payload.version=${env1?.data?.payload?.version} revision=${env1?.data?.revision} playerId=${String(env1?.data?.playerId || '').slice(0, 9)}… gameVersion=${env1?.data?.gameVersion}`);
  check('C.migrate.progressionIntact', v1.creatures.length === 1 && v1.creatures[0].name === 'QA Sprout' && samePlaced(v1.placedTiles, ctx.oldView.placed) && v1.points >= ctx.oldView.points && v1.points <= ctx.oldView.points + 300 && v1.lifetime >= ctx.oldView.lifetime && v1.onboarding === 'done' && v1.incubatorSlots === 2, `new app opened legacy save: points ${ctx.oldView.points}→${v1.points} lifetime=${v1.lifetime} creatures=${JSON.stringify(v1.creatures.map((c) => c.name))} placedTiles same=${samePlaced(v1.placedTiles, ctx.oldView.placed)} onboarding=${v1.onboarding}`);
  check('C.migrate.singleBackupSet', envelopeFilesIn(profile, 'pre-migration').length === 1 && envelopeFilesIn(profile, 'pre-migration')[0].sha256 === ctx.oldSaveSha && envelopeFilesIn(profile, 'pre-update').length === 1 && envelopeFilesIn(profile, 'pre-update')[0].sha256 === ctx.oldSaveSha, `backups after first migration: pre-migration=${JSON.stringify(envelopeFilesIn(profile, 'pre-migration').map((f) => f.sha256.slice(0, 12) + '…'))} pre-update=${JSON.stringify(envelopeFilesIn(profile, 'pre-update').map((f) => f.sha256.slice(0, 12) + '…'))} (both exact legacy bytes ${ctx.oldSaveSha.slice(0, 12)}…)`);
  await shot(h.page, 'C-01-new-opened-legacy-save');
  const v1BeforeQuit = v1; await quit(h); h = null;
  const envQ = readEnvelopeFile(path.join(profile, 'save.json'));
  const firstPlayerId = env1?.data?.playerId; const firstCreatedAt = env1?.data?.createdAt;
  // Second launch: nothing migrates again, nothing is rewarded twice.
  h = await launch(oldExe, profile, 'C-new-second-launch');
  const v2 = await readView(h.page);
  check('C.secondLaunch.stateStable', v2.creatures.length === 1 && v2.creatures[0].name === 'QA Sprout' && samePlaced(v2.placedTiles, v1BeforeQuit.placedTiles) && v2.incubatorSlots === 2 && v2.lifetime >= v1BeforeQuit.lifetime && v2.points >= v1BeforeQuit.points, `second launch: creatures=${JSON.stringify(v2.creatures.map((c) => c.name))} placedTiles same=${samePlaced(v2.placedTiles, v1BeforeQuit.placedTiles)} points ${v1BeforeQuit.points}→${v2.points} lifetime ${v1BeforeQuit.lifetime}→${v2.lifetime} (passive accrual only)`);
  await shot(h.page, 'C-02-second-launch-no-remigration');
  await quit(h); h = null;
  const env2 = readEnvelopeFile(path.join(profile, 'save.json'));
  const migLog2 = readJson(path.join(profile, 'metadata/migrations.json')); const migEntries2 = Array.isArray(migLog2) ? migLog2 : Array.isArray(migLog2?.entries) ? migLog2.entries : Array.isArray(migLog2?.migrations) ? migLog2.migrations : [];
  check('C.secondLaunch.noDoubleMigration', envelopeFilesIn(profile, 'pre-migration').length === 1 && envelopeFilesIn(profile, 'pre-update').length === 1 && migEntries2.length === migEntries1.length && migEntries2.filter((e) => e?.ok === true).length === 1, `after two launches + quits: pre-migration=${envelopeFilesIn(profile, 'pre-migration').length} pre-update=${envelopeFilesIn(profile, 'pre-update').length} migration log entries=${migEntries2.length} (successes=${migEntries2.filter((e) => e?.ok === true).length}) — no second migration`);
  check('C.secondLaunch.identityRevisionMonotonic', env2.data.playerId === firstPlayerId && env2.data.createdAt === firstCreatedAt && env2.data.revision > envQ.data.revision && envQ.data.revision >= env1.data.revision, `playerId/createdAt stable across launches; revision ${env1?.data?.revision}→(quit)${envQ?.data?.revision}→(second quit)${env2?.data?.revision}`);
  check('C.secondLaunch.noDuplicateReward', env2.data.payload.lifetime === v2.lifetime && env2.data.payload.lifetime >= legacy.lifetime && env2.data.payload.points <= legacy.points + 600 && env2.data.payload.creatures?.length === legacy.creatures.length && env2.data.payload.transactions?.receipts?.length === legacy.transactions?.receipts?.length, `no duplicated reward: lifetime=${env2.data.payload.lifetime} (legacy ${legacy.lifetime}); points=${env2.data.payload.points} (legacy ${legacy.points} + passive only ≤600); creatures=${env2.data.payload.creatures?.length} (legacy ${legacy.creatures.length}); transaction receipts=${env2.data.payload.transactions?.receipts?.length} (legacy ${legacy.transactions?.receipts?.length})`);
  copyDurable(path.join(profile, 'save.json'), 'C-second-launch-envelope-v5.json');
  evidence.scenarios.C = { profileName: 'migration-idempotence', legacySaveSha256: ctx.oldSaveSha, firstLaunch: { envelope: env1?.shallow, view: { points: v1.points, lifetime: v1.lifetime, creatures: v1.creatures.length, placedTiles: v1.placedTiles.length, onboarding: v1.onboarding }, preMigration: envelopeFilesIn(profile, 'pre-migration').length, preUpdate: envelopeFilesIn(profile, 'pre-update').length, migrationEntries: migEntries1.length }, afterQuit: envQ?.shallow, secondLaunch: { envelope: env2?.shallow, view: { points: v2.points, lifetime: v2.lifetime, creatures: v2.creatures.length, placedTiles: v2.placedTiles.length, onboarding: v2.onboarding }, preMigration: envelopeFilesIn(profile, 'pre-migration').length, preUpdate: envelopeFilesIn(profile, 'pre-update').length, migrationEntries: migEntries2.length }, summary: 'real old-app legacy save migrated exactly once; second launch is pass-through; stable identity, monotonic revisions, no duplicated reward' };
}

async function scenarioD() {
  console.log('[e2e] ── Scenario D: damaged primary save → auto recovery from last-known-good backup + byte-exact quarantine');
  if (ctx.installed !== 'new') ensureInstalled('new', 'D.ensure-new');
  const profile = ctx.upgradeProfile;
  const primaryPath = path.join(profile, 'save.json'); const backupPath = path.join(profile, 'save.backup.json');
  const primaryRaw = fs.readFileSync(primaryPath); const backupRaw = fs.readFileSync(backupPath);
  const primaryEnv = JSON.parse(primaryRaw.toString('utf8')); const backupEnv = JSON.parse(backupRaw.toString('utf8'));
  check('D.setup.validInputs', primaryEnv.format === 'dioramates.save' && primaryEnv.saveSchemaVersion === 5 && backupEnv.format === 'dioramates.save' && backupEnv.saveSchemaVersion === 5 && backupEnv.payload?.creatures?.[0]?.name === 'QA Sprout', `before corruption: primary envelope rev=${primaryEnv.revision} (${primaryEnv.payload?.creatures?.[0]?.name}, points ${primaryEnv.payload?.points}); last-good save.backup.json envelope rev=${backupEnv.revision} (${backupEnv.payload?.creatures?.[0]?.name}, points ${backupEnv.payload?.points})`);
  const corrupted = corruptPrimaryBytes(primaryRaw, 'garbage');
  fs.writeFileSync(primaryPath, corrupted);
  const preExistingQuarantine = listDir(profile).filter((f) => /^save\.corrupt-/.test(f));
  let h = await launch(oldExe, profile, 'D-new-corrupt-primary');
  const v = await readView(h.page);
  const envAfter = readEnvelopeFile(primaryPath);
  const quarantines = listDir(profile).filter((f) => /^save\.corrupt-.*\.json$/.test(f));
  const newQuarantines = quarantines.filter((f) => !preExistingQuarantine.includes(f));
  const backupAfter = readEnvelopeFile(backupPath);
  check('D.recovery.noGate', v.gate === null && v.uiInert !== true, `no recovery gate shown (auto-recovered silently): gate=${JSON.stringify(v.gate)} uiInert=${v.uiInert}`);
  check('D.recovery.resumedFromLastGood', v.creatures.length === 1 && v.creatures[0].name === 'QA Sprout' && samePlaced(v.placedTiles, viewFromPayload(backupEnv.payload).placed) && v.onboarding === backupEnv.payload.onboarding && v.points >= backupEnv.payload.points && v.points <= backupEnv.payload.points + 300 && v.points < 50000, `game resumed from last-known-good backup, not a fresh start: onboarding=${v.onboarding} creatures=${JSON.stringify(v.creatures.map((c) => c.name))} placedTiles=${v.placedTiles.length} points=${v.points} (backup payload points ${backupEnv.payload.points}; legacy seed was 50000) toast=${JSON.stringify(v.toast.slice(0, 80))}`);
  check('D.recovery.primaryReplacedByValidBackup', !!envAfter && envAfter.isEnvelope && envAfter.data.payload?.creatures?.[0]?.name === 'QA Sprout' && envAfter.data.playerId === backupEnv.playerId && envAfter.data.revision >= backupEnv.revision, `primary after recovery: envelope v${envAfter?.data?.saveSchemaVersion} rev=${envAfter?.data?.revision} playerId stable=${envAfter?.data?.playerId === backupEnv.playerId} creature=${envAfter?.data?.payload?.creatures?.[0]?.name} points=${envAfter?.data?.payload?.points}`);
  check('D.quarantine.byteExact', newQuarantines.length === 1 && fs.readFileSync(path.join(profile, newQuarantines[0])).equals(corrupted), `damaged primary preserved byte-for-byte as ${JSON.stringify(newQuarantines)} (${corrupted.length} bytes garbage, exact match=${newQuarantines[0] ? fs.readFileSync(path.join(profile, newQuarantines[0])).equals(corrupted) : false})`);
  check('D.recovery.lastGoodStillValid', !!backupAfter && backupAfter.isEnvelope && backupAfter.data.payload?.creatures?.[0]?.name === 'QA Sprout', `save.backup.json after recovery: envelope=${backupAfter?.isEnvelope} rev=${backupAfter?.data?.revision} creature=${backupAfter?.data?.payload?.creatures?.[0]?.name}`);
  await shot(h.page, 'D-01-recovered-from-backup');
  await quit(h); h = null;
  copyDurable(path.join(profile, newQuarantines[0]), 'D-quarantined-damaged-primary.bin');
  const envQuit = readEnvelopeFile(primaryPath);
  evidence.scenarios.D = { profileName: 'upgrade', corruption: { kind: 'garbage-invalid-json-overwrite', bytes: corrupted.length, sha256: sha(corrupted) }, before: { primary: { revision: primaryEnv.revision, points: primaryEnv.payload.points, creatures: primaryEnv.payload.creatures.length }, lastGood: { revision: backupEnv.revision, points: backupEnv.payload.points, creatures: backupEnv.payload.creatures.length } }, after: { gate: v.gate, creatures: v.creatures, placedTiles: v.placedTiles.length, points: v.points, onboarding: v.onboarding, toast: v.toast, envelope: envQuit?.shallow, backup: backupAfter?.shallow, quarantine: newQuarantines }, summary: 'invalid primary auto-recovered from save.backup.json; damaged bytes quarantined exactly; progression resumed — no silent reset' };
}

async function scenarioF() {
  console.log('[e2e] ── Scenario F: interrupted write (truncated envelope prefix + orphan .tmp) → backup recovery + quarantine');
  if (ctx.installed !== 'new') ensureInstalled('new', 'F.ensure-new');
  const profile = path.join(PROFILES, 'interrupted');
  fs.rmSync(profile, { recursive: true, force: true }); fs.mkdirSync(profile, { recursive: true });
  // Start from a valid envelope v5 (the post-upgrade envelope captured from the real upgrade profile).
  const seedPath = capturedEnvelopePath();
  fs.copyFileSync(seedPath, path.join(profile, 'save.json'));
  let h = await launch(oldExe, profile, 'F-new-seeded-envelope');
  const v0 = await readView(h.page);
  // A real command so the next checkpoint rotates a last-good backup, then graceful quit forces a final save.
  const act = await h.page.evaluate(() => window.pb.world.player.buy('object:bush_round:berry'));
  await sleep(900);
  await quit(h); h = null;
  const primaryRaw = fs.readFileSync(path.join(profile, 'save.json'));
  const v1 = await readView((await (async () => { h = await launch(oldExe, profile, 'F-new-baseline-verify'); return h; })()).page);
  await quit(h); h = null;
  const backupPath = path.join(profile, 'save.backup.json');
  const backupEnv = readJson(backupPath);
  check('F.setup.validBackups', !!backupEnv && backupEnv.format === 'dioramates.save' && backupEnv.saveSchemaVersion === 5 && backupEnv.payload?.creatures?.[0]?.name === 'QA Sprout' && envelopeFilesIn(profile, 'checkpoints').length >= 1 && envelopeFilesIn(profile, 'daily').length >= 1, `before interruption: baseline state points=${v1.points} creatures=${v1.creatures.length} (${v1.creatures[0]?.name}); last-good save.backup.json rev=${backupEnv?.revision} envelope=${backupEnv?.format}/${backupEnv?.saveSchemaVersion}; checkpoints=${envelopeFilesIn(profile, 'checkpoints').length} daily=${envelopeFilesIn(profile, 'daily').length}`);
  check('F.setup.actionCommitted', act?.ok === true && v1.ownedShop.includes('object:bush_round:berry') && v1.points >= v0.points - 80 && v1.points <= v0.points - 80 + 30, `setup purchase object:bush_round:berry=${JSON.stringify(act)} (price 80): baseline points ${v0.points}→${v1.points}, owned=${v1.ownedShop.includes('object:bush_round:berry')}`);
  // Simulate a crash mid-write: save.json is only a truncated prefix of the real envelope; an orphan atomic-write temp
  // file with partial JSON is left behind. The genuine last-good backup is untouched.
  const primaryBefore = fs.readFileSync(path.join(profile, 'save.json'));
  const truncated = corruptPrimaryBytes(primaryBefore, 'truncated');
  fs.writeFileSync(path.join(profile, 'save.json'), truncated);
  const orphanName = orphanTempName(Date.now()); const orphanPath = path.join(profile, orphanName);
  fs.writeFileSync(orphanPath, Buffer.concat([Buffer.from('{"format":"dioramates.save","saveSchemaVersion":5,"payload":{', 'utf8'), primaryBefore.subarray(0, 48)]));
  const orphanRaw = fs.readFileSync(orphanPath);
  h = await launch(oldExe, profile, 'F-new-truncated-primary-orphan-tmp');
  const v = await readView(h.page);
  const envAfter = readEnvelopeFile(path.join(profile, 'save.json'));
  const quarantines = listDir(profile).filter((f) => /^save\.corrupt-.*\.json$/.test(f));
  const orphanStillThere = fs.existsSync(orphanPath) ? fs.readFileSync(orphanPath) : null;
  check('F.recovery.noGateAndResumed', v.gate === null && v.uiInert !== true && v.creatures.length === 1 && v.creatures[0].name === 'QA Sprout' && samePlaced(v.placedTiles, v1.placedTiles) && v.onboarding === 'done' && v.points >= backupEnv.payload.points && v.points <= backupEnv.payload.points + 300, `truncated primary + orphan tmp: no gate; game resumed from valid backup — onboarding=${v.onboarding} creatures=${JSON.stringify(v.creatures.map((c) => c.name))} placedTiles=${v.placedTiles.length} points=${v.points} (backup payload points ${backupEnv.payload.points}) toast=${JSON.stringify(v.toast.slice(0, 80))}`);
  check('F.recovery.primaryRestoredFromBackup', !!envAfter && envAfter.isEnvelope && envAfter.data.payload?.version === 4 && envAfter.data.playerId === backupEnv.playerId && envAfter.data.payload?.creatures?.[0]?.name === 'QA Sprout' && envAfter.data.revision >= backupEnv.revision, `primary after interrupted-write recovery: envelope v${envAfter?.data?.saveSchemaVersion} rev=${envAfter?.data?.revision} payload v${envAfter?.data?.payload?.version} playerId stable=${envAfter?.data?.playerId === backupEnv.playerId} points=${envAfter?.data?.payload?.points}`);
  check('F.quarantine.byteExact', quarantines.length === 1 && fs.readFileSync(path.join(profile, quarantines[0])).equals(truncated), `quarantine ${JSON.stringify(quarantines)} holds the exact truncated prefix (${truncated.length} bytes of ${primaryBefore.length}); exact=${quarantines[0] ? fs.readFileSync(path.join(profile, quarantines[0])).equals(truncated) : false}`);
  check('F.orphanTmpNotTreatedAsSave', orphanStillThere === null || orphanStillThere.equals(orphanRaw), `orphan temp ${orphanName}: ${orphanStillThere === null ? 'removed by store' : 'left untouched, not read as primary/backup'} — recovered payload equals the valid backup, never the partial temp`);
  await shot(h.page, 'F-01-recovered-interrupted-write');
  await quit(h); h = null;
  copyDurable(path.join(profile, quarantines[0]), 'F-quarantined-truncated-primary-prefix.bin');
  evidence.scenarios.F = { profileName: 'interrupted', seed: rel(seedPath), baseline: { points: v1.points, creatures: v1.creatures, placedTiles: v1.placedTiles.length }, interruption: { truncatedBytes: truncated.length, originalBytes: primaryBefore.length, truncatedSha256: sha(truncated), orphanTempFile: orphanName, orphanBytes: orphanRaw.length }, backup: { revision: backupEnv.revision, points: backupEnv.payload.points, schemaVersion: backupEnv.saveSchemaVersion }, recovery: { gate: v.gate, creatures: v.creatures, points: v.points, onboarding: v.onboarding, toast: v.toast, envelope: envAfter?.shallow, quarantine: quarantines, orphanTemp: orphanStillThere === null ? 'removed' : 'left-untouched' }, summary: 'interrupted atomic write (truncated primary + orphan tmp) recovered from valid last-good backup; exact quarantine; no silent reset' };
}

async function scenarioG() {
  console.log('[e2e] ── Scenario G (extra): newer-schema primary → explicit gate, primary untouched, no quarantine/overwrite');
  if (ctx.installed !== 'new') ensureInstalled('new', 'G.ensure-new');
  const profile = path.join(PROFILES, 'newer-schema');
  fs.rmSync(profile, { recursive: true, force: true }); fs.mkdirSync(profile, { recursive: true });
  const seedPathG = capturedEnvelopePath();
  const base = JSON.parse(fs.readFileSync(seedPathG, 'utf8'));
  const future = { ...base, saveSchemaVersion: 6 };
  const raw = Buffer.from(JSON.stringify(future, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(profile, 'save.json'), raw);
  const futureSha = sha(raw);
  let h = await launch(oldExe, profile, 'G-new-newer-schema');
  let v = await readView(h.page);
  const gate = v.gate; const afterRaw = fs.readFileSync(path.join(profile, 'save.json'));
  const corrupt = listDir(profile).filter((f) => /^save\.corrupt-/.test(f)); const newBackup = listDir(profile).filter((f) => /^save\.backup/.test(f));
  check('G.gate.shown', !!gate && gate.status === 'newer-schema' && v.uiInert === true && gate.title.length > 0 && gate.body.length > 0, `gate status=${JSON.stringify(gate?.status)} uiInert=${v.uiInert} title=${JSON.stringify(gate?.title)} body=${JSON.stringify((gate?.body || '').slice(0, 140))}`);
  check('G.gate.primaryUntouched', afterRaw.equals(raw) && sha(afterRaw) === futureSha, `newer-schema primary bytes unchanged after launch (${raw.length} bytes sha256=${futureSha.slice(0, 12)}…); no quarantine created=${corrupt.length === 0}; no backup created=${newBackup.length === 0}`);
  check('G.gate.onlyRetryNoFreshStart', !!gate && gate.buttons.length === 1 && gate.buttons[0].cls.includes('pb-recovery-start') && gate.buttons[0].text.length > 0 && !/fresh|fresh garden/i.test(gate.buttons[0].text), `gate offers a single retry action only: ${JSON.stringify(gate?.buttons)} (no fresh-start overwrite for a newer save)`);
  await shot(h.page, 'G-01-newer-schema-gate');
  await sleep(1800);
  const later = fs.readFileSync(path.join(profile, 'save.json'));
  check('G.gate.noPeriodicOverwrite', later.equals(raw), 'after an additional wait, the newer-schema primary is still byte-identical (periodic autosave never overwrote it)');
  await quit(h); h = null;
  evidence.scenarios.G = { profileName: 'newer-schema', seed: rel(seedPathG), futureSchema: 6, bytes: raw.length, sha256: futureSha, gate, uiInert: v.uiInert, primaryUnchanged: afterRaw.equals(raw), quarantineCreated: corrupt.length, backupCreated: newBackup.length, summary: 'newer-schema primary protected: explicit gate with retry only, primary byte-identical, no quarantine/backup/overwrite' };
}

async function scenarioE() {
  console.log('[e2e] ── Scenario E: real uninstall preserves profile → real reinstall recovers garden');
  if (ctx.installed !== 'new') ensureInstalled('new', 'E.ensure-new');
  const profile = ctx.upgradeProfile;
  const s = shortcuts();
  const pwGuard = evidence.realProfileGuard?.before;
  const localRuntimeLnkBefore = readShortcut(s.preexistingStartMenuLnk);
  const beforeEnvelope = readEnvelopeFile(path.join(profile, 'save.json'));
  const beforeBackup = readEnvelopeFile(path.join(profile, 'save.backup.json'));
  const beforeDigest = playerDataDigest(profile);
  const beforeFiles = saveSummary(profile);
  const runsBefore = evidence.installerRuns.length;
  const un = uninstallCurrent('E.uninstall');
  ctx.installed = null;
  check('E.uninstall.exitZero', un.exitCode === 0 && un.dirStillExists === false, `silent uninstall /currentuser /S exit=${un.exitCode} elapsed=${un.elapsedSeconds}s; install dir removed=${!un.dirStillExists}`);
  const regAfterUn = readRegistry();
  check('E.uninstall.registryRemoved', !regAfterUn.uninstallKeyExists && !regAfterUn.installKeyExists, `uninstall key exists=${regAfterUn.uninstallKeyExists}, install key exists=${regAfterUn.installKeyExists}`);
  check('E.uninstall.appFilesRemoved', !fs.existsSync(oldExe) && !fs.existsSync(oldUninstaller) && !fs.existsSync(path.join(INSTALL_DIR, 'resources')), `installed exe/resources removed with install dir ${INSTALL_DIR.replace(LOCAL, '<LOCALAPPDATA>')}`);
  const smAfter = readShortcut(s.menuCategoryLnk); const deskAfter = readShortcut(s.desktopLnk);
  check('E.uninstall.shortcutsRemoved', smAfter.exists === false && deskAfter.exists === false, `installer Start Menu category shortcut exists=${smAfter.exists}; Desktop shortcut exists=${deskAfter.exists}`);
  check('E.uninstall.preexistingShortcutUntouched', localRuntimeLnkBefore.exists === true && localRuntimeLnkBefore.target === path.join(LOCAL, 'Programs', 'Dioramates', 'Dioramates.exe') && JSON.stringify(readShortcut(s.preexistingStartMenuLnk)) === JSON.stringify(localRuntimeLnkBefore), `pre-existing Programs\\Dioramates.lnk → local runtime untouched: exists=${localRuntimeLnkBefore.exists} target=${JSON.stringify(localRuntimeLnkBefore.target)} sha256=${String(localRuntimeLnkBefore.sha256).slice(0, 12)}…`);
  const afterDigest = playerDataDigest(profile);
  check('E.uninstall.profileByteIdentical', JSON.stringify(afterDigest) === JSON.stringify(beforeDigest), `player-owned profile files byte-identical across uninstall: ${beforeDigest.fileCount} files / ${beforeDigest.totalBytes} bytes aggregate=${beforeDigest.aggregateSha256}`);
  check('E.uninstall.saveStillPresent', !!readEnvelopeFile(path.join(profile, 'save.json'))?.isEnvelope && readEnvelopeFile(path.join(profile, 'save.json'))?.data?.payload?.creatures?.[0]?.name === 'QA Sprout' && JSON.stringify(saveSummary(profile)) === JSON.stringify(beforeFiles), `save.json envelope + vault/metadata untouched: top=${JSON.stringify(listDir(profile).filter((f) => /^(save|settings|metadata)/.test(f)))} backups=${JSON.stringify(Object.fromEntries(Object.entries(backupFiles(profile)).map(([k, v]) => [k, v.length])))}`);
  // Real reinstall into the same isolated directory.
  const re = installArtifact(NEW_ARTIFACT, 'E.reinstall-new');
  ctx.installed = 'new';
  check('E.reinstall.exitZero', re.exitCode === 0, `real NSIS reinstall exit=${re.exitCode} in ${re.elapsedSeconds}s`);
  const rePe = await inspectPeFile(oldExe, { expectedVersion: VERSION, expectedFileDescription: [EXPECTED.productName], requireUnsigned: true, label: 'reinstalled app exe' });
  check('E.reinstall.exeAndRegistry', rePe.exists && rePe.facts?.pe?.ProductName === 'Dioramates' && rePe.facts?.pe?.ProductVersion === `${VERSION}.0` && rePe.facts?.pe?.SignatureStatus === 'NotSigned', `reinstalled exe: ProductName=${rePe.facts?.pe?.ProductName} ProductVersion=${rePe.facts?.pe?.ProductVersion} FileVersion=${rePe.facts?.pe?.FileVersion} NotSigned=${rePe.facts?.pe?.SignatureStatus === 'NotSigned'}`);
  const regRe = readRegistry(); const smRe = readShortcut(s.menuCategoryLnk); const deskRe = readShortcut(s.desktopLnk);
  check('E.reinstall.registryAndShortcuts', regRe.uninstallKeyExists && regRe.uninstall?.DisplayVersion === VERSION && regRe.install?.InstallLocation === INSTALL_DIR && smRe.exists && smRe.target === oldExe && deskRe.exists && deskRe.target === oldExe, `reinstalled: DisplayVersion=${regRe.uninstall?.DisplayVersion} InstallLocation=${regRe.install?.InstallLocation === INSTALL_DIR} StartMenu target installed exe=${smRe.target === oldExe} Desktop target installed exe=${deskRe.target === oldExe}`);
  // Launch reinstalled app on the same untouched profile.
  let h = await launch(oldExe, profile, 'E-new-reinstalled-same-profile');
  const info = await appInfo(h.page); const v = await readView(h.page);
  check('E.relaunch.version', info?.version === VERSION && info?.packaged === true, `reinstalled app on preserved profile: version=${info?.version} packaged=${info?.packaged} playerId=${String(info?.playerId || '').slice(0, 9)}…`);
  check('E.relaunch.gardenRecovered', v.creatures.length === 1 && v.creatures[0].name === 'QA Sprout' && samePlaced(v.placedTiles, viewFromPayload(payloadOf(beforeEnvelope.data)).placed) && v.onboarding === 'done' && v.points >= beforeEnvelope.data.payload.points && v.unplacedTiles.some((t) => t.id === 'expand_path'), `garden found again after uninstall+reinstall: onboarding=${v.onboarding} creatures=${JSON.stringify(v.creatures.map((c) => c.name))} placedTiles=${v.placedTiles.length} unplaced=${JSON.stringify(v.unplacedTiles.map((t) => t.id))} points=${v.points} (pre-uninstall primary payload points ${beforeEnvelope.data.payload.points})`);
  check('E.relaunch.preferencesPersisted', v.lang === 'th-TH' && v.quality === ctx.upgradeTargets?.quality && String(info?.playerId) === String(beforeEnvelope.data.playerId), `preferences/profile across uninstall+reinstall: language=${JSON.stringify(v.lang)} graphics=${JSON.stringify(v.quality)} playerId stable=${String(info?.playerId) === String(beforeEnvelope.data.playerId)}`);
  await shot(h.page, 'E-01-reinstalled-garden-preserved');
  const postView = await readView(h.page);
  await quit(h); h = null;
  const envRe = readEnvelopeFile(path.join(profile, 'save.json'));
  check('E.relaunch.envelopeHealthy', envRe.isEnvelope && envRe.data.playerId === beforeEnvelope.data.playerId && envRe.data.createdAt === beforeEnvelope.data.createdAt && envRe.data.revision >= beforeEnvelope.data.revision, `post-reinstall save.json: envelope v${envRe.data.saveSchemaVersion} rev=${envRe.data.revision} (before uninstall rev=${beforeEnvelope.data.revision}) playerId/createdAt stable`);
  evidence.scenarios.E = { profileName: 'upgrade', uninstall: { exitCode: un.exitCode, elapsedSeconds: un.elapsedSeconds, registryRemoved: !regAfterUn.uninstallKeyExists && !regAfterUn.installKeyExists, shortcutsRemoved: !smAfter.exists && !deskAfter.exists, preexistingLocalRuntimeShortcutUntouched: true, profileDigestBefore: beforeDigest, profileDigestAfter: afterDigest, profileByteIdentical: JSON.stringify(afterDigest) === JSON.stringify(beforeDigest), savePreserved: true }, reinstall: { exitCode: re.exitCode, elapsedSeconds: re.elapsedSeconds, installedPe: rePe.facts?.pe ?? null, registry: regRe, startMenuTarget: smRe.target, desktopTarget: deskRe.target }, relaunch: { appInfo: info, view: postView, envelope: envRe.shallow }, summary: 'real silent uninstall removed app files/shortcuts/registry only; player profile byte-identical; real reinstall + relaunch recovered QA Sprout garden, Thai language, graphics and identity' };
  evidence.scenarios.E._runsBefore = runsBefore;
}

// ── main ──────────────────────────────────────────────────────────────────────────────────────────────────────
async function main() {
  P.desktop = (await import('./lib.mjs')) && null;
  const pf = paths2();
  P.desktop = pf.desktop; P.programs = pf.programs;
  const before = realProfileSnapshot();
  evidence.realProfileGuard = { before, rule: 'All installed-app launches use PB_USER_DATA=<isolated>; real %APPDATA%\\Dioramates and %APPDATA%\\pocket-biomes are only read (digested) before/after. --profile-info on the installed 0.2.0 exe is a read-only diagnostic with no PB_USER_DATA.' };
  // Artifact facts (pre-install).
  const oldPe = await inspectPeFile(OLD_ARTIFACT, { expectedVersion: OLD_VERSION, expectedFileDescription: [pkg.description, EXPECTED.productName], requireUnsigned: true, label: 'legacy QA installer' });
  const newPe = await inspectPeFile(NEW_ARTIFACT, { expectedVersion: VERSION, expectedFileDescription: [pkg.description, EXPECTED.productName], requireUnsigned: true, label: 'final Setup installer' });
  const oldBuild = readJsonSafe(abs('reports/production/release/qa-legacy-build.json'));
  const manifest = readJsonSafe(abs('reports/production/release/release-manifest.json'));
  evidence.artifacts = {
    old: { role: 'legacy 0.1.0-qa QA installer (prior code e978a72b + identical final NSIS packaging config)', path: rel(OLD_ARTIFACT), bytes: fs.statSync(OLD_ARTIFACT).size, sha256: oldPe.facts?.sha256, pe: oldPe.facts?.pe ?? null, builtFrom: oldBuild.ok ? { baseCommit: oldBuild.value.baseCommit, baseSubject: oldBuild.value.baseSubject, configSha256: oldBuild.value.config?.buildSha256, evidence: 'reports/production/release/qa-legacy-build.json' } : null },
    new: { role: 'final 0.2.0 release installer', path: rel(NEW_ARTIFACT), bytes: fs.statSync(NEW_ARTIFACT).size, sha256: newPe.facts?.sha256, pe: newPe.facts?.pe ?? null, manifest: manifest.ok ? { path: 'reports/production/release/release-manifest.json', version: manifest.value.version, validation: manifest.value.validation?.status ?? null, artifactSha256: manifest.value.installer?.sha256 ?? null, distAggregateSha256: manifest.value.build?.dist?.aggregateSha256 ?? null, embeddedUnpackedExeBytes: manifest.value.installer?.unpacked?.exeBytes ?? null } : null },
  };
  evidence.environment.electron = oldPe.facts?.pe ? 'packaged runtime electron (see app profile-info)' : null;
  check('setup.oldArtifact', oldPe.exists && oldPe.checks.every((c) => c.ok) && oldPe.facts?.pe?.ProductVersion === OLD_VERSION, `old QA installer ${rel(OLD_ARTIFACT)} ${fs.statSync(OLD_ARTIFACT).size} bytes sha256=${oldPe.facts?.sha256}`);
  check('setup.newArtifact', newPe.exists && newPe.checks.every((c) => c.ok) && newPe.facts?.pe?.ProductVersion === VERSION, `final installer ${rel(NEW_ARTIFACT)} ${fs.statSync(NEW_ARTIFACT).size} bytes sha256=${newPe.facts?.sha256}`);
  check('setup.newArtifactMatchesManifest', manifest.ok && manifest.value.version === VERSION && manifest.value.installer?.sha256 === newPe.facts?.sha256 && manifest.value.installer?.bytes === fs.statSync(NEW_ARTIFACT).size, `final artifact matches release-manifest.json: manifest version=${manifest.value?.version} sha256 match=${manifest.value?.installer?.sha256 === newPe.facts?.sha256} validation=${manifest.value?.validation?.status}`);
  check('setup.oldBuiltFromPriorCode', oldBuild.ok && oldBuild.value.pass === true && oldBuild.value.baseCommit === 'e978a72babb22448b1d1c2feae5b7a8935bcc29c' && oldBuild.value.config?.buildSha256, `legacy installer built from prior code ${oldBuild.value?.baseCommit?.slice(0, 12)}… (${JSON.stringify(oldBuild.value?.baseSubject)}) via release build-legacy-qa.mjs; packaging config sha256=${oldBuild.value?.config?.buildSha256?.slice(0, 16)}…`);
  // Safety preconditions: no existing NSIS installation of Dioramates in this user account, no pre-existing install dir.
  const reg0 = readRegistry();
  check('setup.noExistingNsisInstall', !reg0.uninstallKeyExists && !reg0.installKeyExists, `no pre-existing Dioramates NSIS uninstall/install registry keys before the test (${UNINSTALL_KEY.replace('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\', 'uninstall/')} absent=${!reg0.uninstallKeyExists}) — refusing to touch any existing installation if present`);
  if (reg0.uninstallKeyExists || reg0.installKeyExists) { console.error('[e2e] ABORT: an existing Dioramates NSIS installation is registered; refusing to overwrite/replace it. Uninstall it first.'); return 2; }
  if (fs.existsSync(INSTALL_DIR)) { console.error('[e2e] ABORT: isolated install dir unexpectedly exists:', INSTALL_DIR); return 2; }
  check('setup.isolatedInstallDir', path.basename(INSTALL_DIR).includes('Dioramates') && INSTALL_DIR !== path.join(LOCAL, 'Programs', 'Dioramates'), `install dir ${INSTALL_DIR.replace(LOCAL, '<LOCALAPPDATA>')} is an isolated custom /D path (default %LOCALAPPDATA%\\Programs\\Dioramates local runtime is not targeted)`);
  // Snapshot pre-existing shortcuts so cleanup can restore/verify them.
  const s0 = shortcuts();
  ctx.preShortcuts = {
    preexistingStartMenuLnk: readShortcut(s0.preexistingStartMenuLnk),
    menuCategoryDirExisted: fs.existsSync(s0.menuCategoryDir),
    desktopLnkExisted: fs.existsSync(s0.desktopLnk),
  };
  if (ctx.preShortcuts.menuCategoryDirExisted || ctx.preShortcuts.desktopLnkExisted) {
    console.error('[e2e] ABORT: a previous Dioramates Start Menu category / Desktop shortcut exists outside this run; clean it up first', JSON.stringify(ctx.preShortcuts)); return 2;
  }
  evidence.preExistingState = { startMenuLocalRuntimeShortcut: { exists: ctx.preShortcuts.preexistingStartMenuLnk.exists, target: ctx.preShortcuts.preexistingStartMenuLnk.target, sha256: ctx.preShortcuts.preexistingStartMenuLnk.sha256 }, localRuntimeInstallDirPresent: fs.existsSync(path.join(LOCAL, 'Programs', 'Dioramates')), note: 'the existing local-install runtime under %LOCALAPPDATA%\\Programs\\Dioramates and its Programs\\Dioramates.lnk are pre-existing and must remain untouched' };

  for (const [name, fn] of [['A', scenarioA], ['B', scenarioB], ['P', scenarioP], ['C', scenarioC], ['D', scenarioD], ['F', scenarioF], ['G', scenarioG], ['E', scenarioE]]) {
    try { await fn(); } catch (e) { check(`${name}.exception`, false, String(e?.stack ?? e).slice(0, 1200)); console.error(`[e2e] scenario ${name} threw:`, e?.message ?? e); await forceQuitCurrent(); }
  }
  return 0;
}

async function cleanup() {
  const c = { at: nowIso(), steps: [], preexistingShortcutsRestored: null, profileAfterFinalUninstall: null };
  evidence.cleanup = c; // recorded even if a cleanup step below throws
  // 1) Any still-running launched process is ours (tracked PIDs only) — kill its tree.
  for (const p of [...ctx.pids]) { try { spawnSync('taskkill', ['/PID', String(p), '/T', '/F'], { encoding: 'utf8', windowsHide: true, timeout: 15000 }); } catch { /* ignore */ } ctx.pids.delete(p); }
  // 2) Uninstall the QA installation unless asked to keep it (or already uninstalled).
  if (ctx.installed && !KEEP_INSTALLED) {
    const profile = ctx.upgradeProfile;
    const before = profile && fs.existsSync(profile) ? playerDataDigest(profile) : null;
    const un = uninstallCurrent('final-cleanup');
    ctx.installed = null;
    c.steps.push({ step: 'final-uninstall', ...un });
    if (profile && fs.existsSync(profile)) {
      const after = playerDataDigest(profile);
      c.profileAfterFinalUninstall = { before, after, byteIdentical: JSON.stringify(before) === JSON.stringify(after) };
    }
  } else if (ctx.installed && KEEP_INSTALLED) {
    c.steps.push({ step: 'kept-installed', requested: true, installDir: INSTALL_DIR });
  }
  // 3) Restore/verify pre-existing shortcuts (never delete a pre-existing shortcut we did not create).
  const s = shortcuts();
  const pre = ctx.preShortcuts;
  try {
    c.steps.push({ step: 'shortcut-restore', preexistingStartMenu: readShortcut(s.preexistingStartMenuLnk), preexistingUnchanged: pre ? JSON.stringify(readShortcut(s.preexistingStartMenuLnk)) === JSON.stringify(pre.preexistingStartMenuLnk) : null, menuCategoryDirExists: fs.existsSync(s.menuCategoryDir), desktopLnkExists: fs.existsSync(s.desktopLnk) });
    c.preexistingShortcutsRestored = pre ? JSON.stringify(readShortcut(s.preexistingStartMenuLnk)) === JSON.stringify(pre.preexistingStartMenuLnk) : null;
  } catch (e) { c.preexistingShortcutsRestored = false; c.shortcutRestoreError = String(e?.message ?? e); }
  // 4) Real player profiles unchanged (guarded by before/after digests).
  try {
    const after = realProfileSnapshot(); const before = evidence.realProfileGuard?.before;
    c.realProfiles = { before: before ?? null, after };
    c.realProfilesUnchanged = !!before && JSON.stringify(before.canonical) === JSON.stringify(after.canonical) && JSON.stringify(before.legacy) === JSON.stringify(after.legacy);
    c.realCanonicalAbsent = !after.canonical.exists || JSON.stringify(before?.canonical) === JSON.stringify(after.canonical);
  } catch (e) { c.realProfilesUnchanged = false; c.realProfileError = String(e?.message ?? e); }
  // 5) Remove our throw-away runtime data root (QA profiles only — under %LOCALAPPDATA%\\Dioramates-QA-e2e-data-<runId>).
  if (!KEEP_DATA && fs.existsSync(DATA_ROOT) && path.basename(DATA_ROOT).startsWith('Dioramates-QA-e2e-data-')) {
    try { fs.rmSync(DATA_ROOT, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); c.steps.push({ step: 'remove-qa-data-root', path: DATA_ROOT, removed: !fs.existsSync(DATA_ROOT) }); } catch (e) { c.steps.push({ step: 'remove-qa-data-root', path: DATA_ROOT, removed: false, error: String(e?.message ?? e) }); }
  } else if (KEEP_DATA) c.steps.push({ step: 'kept-qa-data-root', path: DATA_ROOT });
  // 6) Final environment state.
  try {
    const reg = readRegistry();
    c.finalState = { installDirExists: fs.existsSync(INSTALL_DIR), uninstallKeyExists: reg.uninstallKeyExists, installKeyExists: reg.installKeyExists, menuCategoryDirExists: fs.existsSync(s.menuCategoryDir), desktopLnkExists: fs.existsSync(s.desktopLnk), preexistingStartMenuLnkExists: fs.existsSync(s.preexistingStartMenuLnk), realCanonicalExists: fs.existsSync(REAL_CANONICAL), realLegacyExists: fs.existsSync(REAL_LEGACY), qaDataRootExists: fs.existsSync(DATA_ROOT) };
  } catch (e) { c.finalStateError = String(e?.message ?? e); }
  evidence.cleanup = c;
  // Cleanup assertions are part of the report's checks.
  const done = !KEEP_INSTALLED;
  if (done) {
    check('cleanup.installRemoved', c.finalState?.installDirExists === false && c.finalState?.uninstallKeyExists === false && c.finalState?.installKeyExists === false && c.finalState?.menuCategoryDirExists === false && c.finalState?.desktopLnkExists === false, `final state: installDir=${c.finalState?.installDirExists} uninstallKey=${c.finalState?.uninstallKeyExists} installKey=${c.finalState?.installKeyExists} StartMenuCategory=${c.finalState?.menuCategoryDirExists} DesktopShortcut=${c.finalState?.desktopLnkExists}`);
  } else {
    check('cleanup.keptInstalled', true, `--keep-installed: QA install kept at ${INSTALL_DIR.replace(LOCAL, '<LOCALAPPDATA>')} (uninstall it manually with "${oldUninstaller}" /currentuser /S)`);
  }
  check('cleanup.preexistingShortcutIntact', c.preexistingShortcutsRestored === true && c.finalState?.preexistingStartMenuLnkExists === true, `pre-existing Programs\\Dioramates.lnk (local runtime) unchanged and present; target=${JSON.stringify(readShortcut(s.preexistingStartMenuLnk).target)}`);
  check('cleanup.realProfilesUnchanged', c.realProfilesUnchanged === true, `real %APPDATA%\\Dioramates (${c.realProfiles?.after?.canonical?.exists ? 'present, identical' : 'absent before and after'}) and %APPDATA%\\pocket-biomes (${c.realProfiles?.after?.legacy?.exists ? 'present ' + c.realProfiles.after.legacy.digest.fileCount + ' files, digest identical' : 'absent before and after'}) were never written — every app launch used an isolated PB_USER_DATA profile`);
  check('cleanup.noLeftoverProcesses', ctx.pids.size === 0, `tracked launched-app PIDs still running: ${ctx.pids.size}`);
  check('cleanup.qaDataRootCleaned', KEEP_DATA ? true : c.steps.find((x) => x.step === 'remove-qa-data-root')?.removed === true, KEEP_DATA ? `--keep-data: QA profiles kept under ${DATA_ROOT.replace(LOCAL, '<LOCALAPPDATA>')}` : 'throw-away QA profiles removed; durable evidence copied to reports/production/release/install-e2e/');
  if (c.profileAfterFinalUninstall) check('cleanup.uninstallNeverTouchesProfile', c.profileAfterFinalUninstall.byteIdentical === true, `profile player-owned files byte-identical across the final cleanup uninstall too: ${c.profileAfterFinalUninstall.before?.fileCount} files aggregate=${c.profileAfterFinalUninstall.before?.aggregateSha256}`);
  evidence.cleanup = c;
}

function finish(code) {
  const failed = checks.filter((c) => c.ok === false).length;
  evidence.checks = checks;
  evidence.summary = { total: checks.length, passed: checks.length - failed, failed };
  evidence.finishedAt = nowIso(); evidence.elapsedSeconds = round((Date.now() - t0) / 1000, 1);
  evidence.exitCode = code === 0 ? (failed === 0 ? 0 : 1) : code;
  evidence.pass = evidence.exitCode === 0 && failed === 0;
  writeJson(EVIDENCE_PATH, evidence);
  const byPrefix = {};
  for (const c of checks) { const k = c.id.split('.')[0]; byPrefix[k] = byPrefix[k] || { passed: 0, failed: 0 }; if (c.ok) byPrefix[k].passed++; else byPrefix[k].failed++; }
  console.log(`[e2e] ${evidence.pass ? 'PASS' : 'FAIL'} — ${evidence.summary.passed}/${evidence.summary.total} checks, ${failed} failed, ${evidence.elapsedSeconds}s`);
  console.log(`[e2e] by scenario: ${Object.entries(byPrefix).map(([k, v]) => `${k}:${v.passed}✓${v.failed ? '/' + v.failed + '✗' : ''}`).join(' ')}`);
  console.log(`[e2e] evidence ${rel(EVIDENCE_PATH)} (screens ${evidence.screenshots.length}, artifact copies ${evidence.artifactCopies.length}, installs ${evidence.installerRuns.length}, uninstalls ${evidence.uninstallerRuns.length})`);
  process.exit(evidence.exitCode);
}

// Entry: run main, then always cleanup, then finish.
const origExit = process.exit;
let finishing = false;
(async () => {
  let mainCode = 0;
  try {
    const r = await main();
    if (typeof r === 'number') mainCode = r;
  } catch (err) {
    check('e2e.unexpectedError', false, String(err?.stack ?? err).slice(0, 1500));
    console.error('[e2e] unexpected error:', err?.stack ?? err);
    mainCode = 1;
    try { await forceQuitCurrent(); } catch { /* ignore */ }
  }
  try { await cleanup(); } catch (err) { check('cleanup.exception', false, String(err?.stack ?? err).slice(0, 1200)); console.error('[e2e] cleanup error:', err?.message ?? err); }
  finish(mainCode);
})();
