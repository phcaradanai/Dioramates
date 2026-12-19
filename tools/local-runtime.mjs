#!/usr/bin/env node
/** Local runtime management shared by the desktop trial launcher and local installer.
 * Builds only when the installed copy is missing or older than the current working sources (content-hashed inputs).
 * The installed copy lives in the normal user-local Programs directory (standard Medium-integrity ACL), never inside
 * a restricted workspace, so Chromium's sandbox stays fully enabled. No Electron sandbox or Windows security setting
 * is changed here; only our own release output gets the ordinary desktop label restored. */
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_NAME = 'Dioramates';
const INSTALL_KIND = 'dioramates-local-runtime';
export function installRoot() {
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const target = path.resolve(path.join(local, 'Programs', APP_NAME));
  // Refuse anything but the fixed user-local Programs\Dioramates folder: this path is renamed/replaced on install.
  if (path.basename(target) !== APP_NAME || path.basename(path.dirname(target)).toLowerCase() !== 'programs') throw new Error('unexpected local runtime location');
  return target;
}
export function installedExe() { return path.join(installRoot(), 'Dioramates.exe'); }
export function stateFile() { return path.join(installRoot(), 'install.json'); }
export function readInstallState() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return null; } }
export function realUserDataDir() {
  const appdata = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appdata, 'pocket-biomes');
}
/** True only for profile folders explicitly reserved for isolated trial runs. */
export function isIsolatedTrialProfile(profile, root = ROOT) {
  if (!profile || typeof profile !== 'string') return false;
  const p = path.resolve(profile); const real = path.resolve(realUserDataDir()); const rel = path.relative(real, p);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) return false; // real profile or a child of it
  const repoRel = path.relative(root, p);
  if (p === path.parse(p).root || p === os.homedir()) return false;
  if (path.basename(p).startsWith('.trial-profile')) return true;
  if (repoRel.startsWith('reports' + path.sep + 'tmp' + path.sep)) return true;
  if (process.env.LOCALAPPDATA) { const managed = path.join(process.env.LOCALAPPDATA, 'Dioramates', 'trial-profiles'); const mr = path.relative(managed, p); if (mr && !mr.startsWith('..') && !path.isAbsolute(mr)) return true; }
  return false;
}
function walkFiles(dir, out = []) {
  let entries = []; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const e of entries) { const full = path.join(dir, e.name); if (e.isSymbolicLink()) continue; if (e.isDirectory()) walkFiles(full, out); else if (e.isFile()) out.push(full); }
  return out;
}
function hashFile(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
/** Content hash of every source/build input that determines the installed runtime (never trust mtime/size alone). */
export function sourceFingerprint(root = ROOT) {
  const h = crypto.createHash('sha256');
  const files = [];
  for (const dir of ['electron', 'src', 'content', 'public']) files.push(...walkFiles(path.join(root, dir)));
  for (const file of ['package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'desktop.html', 'index.html']) { const full = path.join(root, file); if (fs.existsSync(full)) files.push(full); }
  const uniq = [...new Set(files)].sort();
  for (const full of uniq) { try { const rel = path.relative(root, full).split(path.sep).join('/'); h.update(rel); h.update('\0'); h.update(hashFile(full)); h.update('\n'); } catch { /* unreadable input: omit is impossible for normal repo; install verification still compares packaged files */ } }
  return { hash: h.digest('hex'), files: uniq.length };
}
export function runtimeIsCurrent(root = ROOT) {
  const state = readInstallState();
  if (!state || !fs.existsSync(installedExe())) return { current: false, reason: 'the local installed copy is missing', state };
  const fp = sourceFingerprint(root);
  if (state.fingerprint !== fp.hash || state.fingerprintSchema !== 2) return { current: false, reason: 'the installed copy is older than the current sources/build', state };
  return { current: true, state };
}
/** Compare repo electron/dist/content trees with the packaged unpacked output by relative path and SHA-256 content. */
export function packagedFreshness(root = ROOT) {
  const unpacked = path.join(root, 'release', 'win-unpacked');
  if (!fs.existsSync(path.join(unpacked, 'Dioramates.exe'))) return { ok: false, reason: 'release/win-unpacked/Dioramates.exe is missing' };
  const pairs = [
    ['electron', path.join(root, 'electron'), path.join(unpacked, 'resources', 'app', 'electron')],
    ['dist', path.join(root, 'dist'), path.join(unpacked, 'resources', 'app', 'dist')],
    ['content', path.join(root, 'content'), path.join(unpacked, 'resources', 'content')],
  ];
  for (const [label, src, dst] of pairs) {
    const a = walkFiles(src).map((f) => path.relative(src, f)).sort(); const b = walkFiles(dst).map((f) => path.relative(dst, f)).sort();
    if (!a.length) return { ok: false, reason: `${label} source folder is empty or missing` };
    if (a.length !== b.length || a.some((f, i) => f !== b[i])) return { ok: false, reason: `packaged ${label} files do not match the current ${label} tree` };
    for (const rel of a) { const sf = path.join(src, rel), df = path.join(dst, rel); if (fs.statSync(sf).size !== fs.statSync(df).size || hashFile(sf) !== hashFile(df)) return { ok: false, reason: `packaged ${label}/${rel.split(path.sep).join('/')} is stale` }; }
  }
  return { ok: true };
}
/** Restore the normal Medium integrity label on build outputs. Some agent sandboxes mark workspace files Low integrity;
 * Chromium's sandbox child processes then fail before app code runs. This only raises our own release output to the
 * ordinary desktop-user label, and never changes Windows security policy, antivirus, or Electron sandbox flags. */
export function fixReleaseIntegrity(root = ROOT) {
  if (process.platform !== 'win32') return { ok: true, skipped: true };
  const release = path.join(root, 'release'); if (!fs.existsSync(release)) return { ok: false, error: 'release folder is missing' };
  const r = spawnSync('icacls', [release, '/setintegritylevel', '(OI)(CI)Medium'], { encoding: 'utf8', windowsHide: true });
  return { ok: r.status === 0, status: r.status, detail: String((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/).slice(0, 4).join(' | ') };
}
function copyDir(src, dst) { fs.cpSync(src, dst, { recursive: true, force: true, errorOnExist: false, verbatimSymlinks: true }); }
export function createShortcuts(installDir) {
  if (process.platform !== 'win32') return [];
  const ps = [
    "$ErrorActionPreference='Stop'",
    "$target=Join-Path $env:PB_LNK_TARGET 'Dioramates.exe'",
    "$sh=New-Object -ComObject WScript.Shell",
    "$made=@()",
    "foreach($folderKind in @('Programs','Desktop')){",
    "  try{",
    "    $base=if($folderKind -eq 'Programs'){[Environment]::GetFolderPath('Programs')}else{[Environment]::GetFolderPath('Desktop')}",
    "    if(-not $base){continue}; New-Item -ItemType Directory -Force -Path $base | Out-Null",
    "    $p=Join-Path $base 'Dioramates.lnk'",
    "    if(Test-Path $p){$ex=$sh.CreateShortcut($p).TargetPath; if($ex -and ($ex -ne $target)){continue}}",
    "    $sc=$sh.CreateShortcut($p); $sc.TargetPath=$target; $sc.WorkingDirectory=$env:PB_LNK_TARGET; $sc.Description='Dioramates desktop garden'; $sc.Save(); $made+=($folderKind+':'+$p)",
    "  }catch{}",
    "}",
    "Write-Output ($made -join '|')",
  ].join('\n');
  const env = { ...process.env, PB_LNK_TARGET: installDir }; delete env.ELECTRON_RUN_AS_NODE;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8', env, windowsHide: true });
  return r.status === 0 ? String(r.stdout || '').trim().split('|').filter(Boolean) : [];
}
/** Copy the verified packaged release/win-unpacked into the normal user-local Programs folder and record the fingerprint. */
export function installLocalRuntime({ root = ROOT, announce = true } = {}) {
  const source = path.join(root, 'release', 'win-unpacked');
  const fresh = packagedFreshness(root);
  if (!fresh.ok) { const err = new Error(`${fresh.reason}; refusing to stamp an older packaged runtime as current. Run npm run dist (or npm run play/install:local) to rebuild.`); err.code = 'STALE_ARTIFACT'; throw err; }
  const target = installRoot(); const parent = path.dirname(target); fs.mkdirSync(parent, { recursive: true });
  // Only replace a folder that is unmistakably our own prior local install (marker written by this installer).
  if (fs.existsSync(target)) {
    const oldMarker = (() => { try { return JSON.parse(fs.readFileSync(path.join(target, 'install.json'), 'utf8')); } catch { return null; } })();
    if (!oldMarker || oldMarker.app !== APP_NAME || (oldMarker.installKind !== undefined && oldMarker.installKind !== INSTALL_KIND)) throw new Error(`refusing to replace ${target}: it is not a recognised Dioramates local install (no matching install.json marker). Move it aside yourself or install on a clean user profile.`);
  }
  if (path.basename(target) !== APP_NAME || path.basename(parent).toLowerCase() !== 'programs') throw new Error('refusing unexpected install location');
  const staging = path.join(parent, `.Dioramates-installing-${process.pid}-${Date.now()}`); const old = path.join(parent, `.Dioramates-previous-${process.pid}-${Date.now()}`);
  const fp = sourceFingerprint(root);
  if (announce) console.log(`[install] verified packaged electron/dist/content trees; copying runtime to ${target} ...`);
  try { copyDir(source, staging); } catch (err) { try { fs.rmSync(staging, { recursive: true, force: true }); } catch {} throw new Error(`could not stage local runtime: ${err.message}`); }
  const pkg = (() => { try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return {}; } })();
  const state = { app: APP_NAME, installKind: INSTALL_KIND, fingerprintSchema: 2, version: pkg.version || 'unknown', fingerprint: fp.hash, fingerprintFiles: fp.files, installedAt: new Date().toISOString(), source: 'release/win-unpacked', exe: path.join(target, 'Dioramates.exe'), sandboxDisabled: false };
  fs.writeFileSync(path.join(staging, 'install.json'), JSON.stringify(state, null, 2));
  let movedOld = false;
  try { if (fs.existsSync(target)) { fs.renameSync(target, old); movedOld = true; } fs.renameSync(staging, target); }
  catch (err) { try { fs.rmSync(staging, { recursive: true, force: true }); } catch {} if (movedOld && !fs.existsSync(target)) { try { fs.renameSync(old, target); } catch {} } throw new Error(`could not activate local runtime (is Dioramates still running?): ${err.message}`); }
  if (movedOld && path.dirname(old) === parent && path.basename(old).startsWith('.Dioramates-previous-')) { try { fs.rmSync(old, { recursive: true, force: true }); } catch { /* harmless stale backup beside install */ } }
  const integrity = fixReleaseIntegrity(root);
  const shortcuts = createShortcuts(target);
  if (announce) {
    console.log(`[install] installed ${state.version} at ${path.join(target, 'Dioramates.exe')}`);
    console.log(`[install] source fingerprint ${fp.hash.slice(0, 16)}… (${fp.files} content-hashed build-input files)`);
    console.log(`[install] release output integrity: ${integrity.ok ? 'Medium (standard desktop label)' : 'not changed - use the installed Programs copy'}`);
    if (shortcuts.length) console.log(`[install] shortcuts: ${shortcuts.join(' ; ')}`);
  }
  return { ...state, shortcuts, integrity };
}
function runNodeBin(bin, args, cwd, label) {
  const r = spawnSync(process.execPath, [bin, ...args], { cwd, stdio: 'inherit', env: process.env });
  if (r.error) throw new Error(`${label} could not start: ${r.error.message}`);
  if (r.status !== 0) { const err = new Error(`${label} failed (exit ${r.status})`); err.exitCode = r.status ?? 1; throw err; }
}
/** Build only the unpacked runtime needed by the local installed copy (not the slower portable NSIS exe). */
export function buildUnpackedRuntime({ root = ROOT, log = console.log } = {}) {
  log('[play] building current local game runtime (vite build + electron-builder --win dir)...');
  runNodeBin(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ['build'], root, 'vite build');
  runNodeBin(path.join(root, 'node_modules', 'electron-builder', 'cli.js'), ['--win', 'dir'], root, 'electron-builder');
}
/** Build + package + install only when needed; returns the current install state and whether a build happened. */
export function ensureInstalledRuntime({ root = ROOT, forceBuild = false, log = console.log } = {}) {
  const check = runtimeIsCurrent(root);
  if (check.current && !forceBuild) return { state: check.state, built: false };
  log(`[play] ${check.reason}; preparing the local game runtime now (first build may take a minute)...`);
  buildUnpackedRuntime({ root, log });
  const state = installLocalRuntime({ root, announce: false });
  log(`[play] local runtime prepared: ${state.exe} (${state.version})`);
  return { state, built: true };
}
