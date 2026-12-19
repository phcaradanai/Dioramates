/**
 * Dioramates release engineering — shared helpers (local-only, no network, no signing/publishing).
 *
 * Used by release.mjs (npm run dist), release-check.mjs (npm run release:check),
 * verify-installer.mjs (npm run release:verify) and install-upgrade-e2e.mjs.
 * Everything here reads the already-installed toolchain; nothing installs packages or downloads binaries.
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const requireFromRoot = createRequire(path.join(ROOT, 'package.json'));

/** Product / packaging identity that release:check pins. Changing these is a deliberate release-engineering change. */
export const EXPECTED = {
  appId: 'com.dioramates.pocketbiomes',
  productName: 'Dioramates',
  shortcutName: 'Dioramates',
  uninstallDisplayName: 'Dioramates',
  menuCategory: 'Dioramates',
  nsisArtifactName: 'Dioramates-Setup-${version}-${arch}.exe',
  portableArtifactName: 'Dioramates-${version}-${arch}.exe',
  packagingScript: 'node tools/release/release.mjs',
  outputDir: 'release',
  buildResources: 'build',
  icon: 'build/icon.ico',
  iconSvg: 'build/icon.svg',
  iconPng: 'build/icon.png',
  installerLanguages: ['en_US', 'th_TH'],
  buildFiles: ['electron/**', 'dist/**', 'package.json'],
  extraResources: [{ from: 'content', to: 'content' }, { from: 'locales', to: 'locales' }],
};

/** Strict SemVer 2.0.0 pattern (what package.json version must satisfy). */
export const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');
export const abs = (p) => path.resolve(ROOT, p);
export const nowIso = () => new Date().toISOString();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const round = (n, digits = 2) => +Number(n).toFixed(digits);

export function parseCli(argv = process.argv.slice(2)) {
  return {
    argv,
    has: (name) => argv.includes(`--${name}`),
    val: (name, fallback = null) => {
      const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
      if (!hit) return fallback;
      return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
    },
  };
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function readJsonSafe(file) {
  try { return { ok: true, value: JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { return { ok: false, error: e.message }; }
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export async function sha256File(file) {
  const h = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
}

/** Recursively list regular files under `dir` (sorted by POSIX relative path). */
export function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const a = path.join(dir, e.name);
    if (e.isDirectory()) walk(a, base, out);
    else if (e.isFile()) out.push({ abs: a, rel: path.relative(base, a).split(path.sep).join('/') });
  }
  return out;
}

export function dirStats(dir) {
  const files = walk(dir);
  return { exists: fs.existsSync(dir), fileCount: files.length, totalBytes: files.reduce((s, f) => s + fs.statSync(f.abs).size, 0) };
}

/**
 * Aggregate tree digest: sha256 over sorted lines `rel\0bytes\0fileSha256\n`.
 * Same definition as the legacy local-portable.mjs dist aggregate so evidence is comparable.
 */
export async function dirDigest(dir, { includeFiles = true } = {}) {
  const entries = walk(dir).sort((a, b) => a.rel.localeCompare(b.rel));
  const files = [];
  for (const { abs: a, rel: r } of entries) {
    const st = fs.statSync(a);
    files.push({ rel: r, bytes: st.size, sha256: await sha256File(a) });
  }
  const aggInput = files.map((f) => `${f.rel}\0${f.bytes}\0${f.sha256}\n`).join('');
  return {
    dir: rel(dir), capturedAt: nowIso(), fileCount: files.length,
    totalBytes: files.reduce((s, f) => s + f.bytes, 0),
    aggregateSha256: sha256Buffer(Buffer.from(aggInput, 'utf8')),
    hashMethod: 'sha256 over sorted lines rel\\0bytes\\0sha256\\n for every file under the directory',
    ...(includeFiles ? { files } : {}),
  };
}

/** Child environment for spawning builders/npm: the harness exports ELECTRON_RUN_AS_NODE=1, which breaks Electron apps. */
export function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_ENABLE_LOGGING;
  delete env.PB_IPC_DEBUG;
  return env;
}

/**
 * Run a command synchronously, tee stdout/stderr into a log file and return structured facts.
 * `display` is the human-readable command line recorded in evidence (never contains secrets).
 */
export function runLogged({ file, args = [], cwd = ROOT, env = cleanEnv(), logFile, timeout = 0, display = null }) {
  const startedAt = nowIso();
  const t0 = Date.now();
  const res = spawnSync(file, args, { cwd, env, encoding: 'utf8', windowsHide: true, maxBuffer: 256 * 1024 * 1024, timeout: timeout || undefined });
  const elapsedSeconds = round((Date.now() - t0) / 1000, 1);
  const exitCode = res.status === null ? (res.error ? 1 : null) : res.status;
  const stdout = res.stdout ?? '';
  const stderr = res.stderr ?? '';
  if (logFile) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.writeFileSync(logFile, [
      `$ ${display || [file, ...args].join(' ')}`,
      `cwd=${cwd} startedAt=${startedAt} elapsedSeconds=${elapsedSeconds} exitCode=${exitCode} signal=${res.signal ?? ''}`,
      res.error ? `spawnError=${res.error.message}` : '',
      '--- stdout ---', stdout, '--- stderr ---', stderr, '',
    ].join('\n'));
  }
  return { file, args, display: display || [file, ...args].join(' '), exitCode, signal: res.signal ?? null, error: res.error ? res.error.message : null, startedAt, elapsedSeconds, stdout, stderr, log: logFile ? rel(logFile) : null, timedOut: res.error?.code === 'ETIMEDOUT' };
}

/** Run `npm <args>` through the Windows command processor (npm is npm.cmd) or directly elsewhere. */
export function runNpm(args, opts = {}) {
  const display = `npm ${args.join(' ')}`;
  if (process.platform === 'win32') {
    const comspec = process.env.ComSpec || 'cmd.exe';
    return runLogged({ file: comspec, args: ['/d', '/s', '/c', display], display, ...opts });
  }
  return runLogged({ file: 'npm', args, display, ...opts });
}

/** Read PE version-info + Authenticode status through Windows PowerShell (same fields the portable verifier used). */
export function peInfo(file) {
  if (process.platform !== 'win32') return { available: false, reason: 'PE/Authenticode inspection requires Windows PowerShell' };
  if (!fs.existsSync(file)) return { available: false, error: 'file missing' };
  const script = [
    "$ErrorActionPreference='Stop';",
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;',
    '$f=Get-Item -LiteralPath $env:PB_RELEASE_INSPECT_EXE;',
    '$v=$f.VersionInfo;',
    '$sig=Get-AuthenticodeSignature -LiteralPath $env:PB_RELEASE_INSPECT_EXE;',
    '$signer=$null; if($sig.SignerCertificate){$signer=$sig.SignerCertificate.Subject};',
    '$ts=$null; if($sig.TimeStamperCertificate){$ts=$sig.TimeStamperCertificate.Subject};',
    '[pscustomobject]@{FileDescription=$v.FileDescription;ProductName=$v.ProductName;ProductVersion=$v.ProductVersion;FileVersion=$v.FileVersion;OriginalFilename=$v.OriginalFilename;CompanyName=$v.CompanyName;InternalName=$v.InternalName;LegalCopyright=$v.LegalCopyright;LegalTrademarks=$v.LegalTrademarks;Comments=$v.Comments;SignatureStatus=[string]$sig.Status;SignerSubject=$signer;TimeStamperSubject=$ts;FileVersionRaw=($v.FileMajorPart.ToString()+[char]46+$v.FileMinorPart.ToString()+[char]46+$v.FileBuildPart.ToString()+[char]46+$v.FilePrivatePart.ToString())} | ConvertTo-Json -Compress',
  ].join(' ');
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PB_RELEASE_INSPECT_EXE: file } });
  if (res.status !== 0 || !res.stdout?.trim()) return { available: false, error: (res.stderr || res.stdout || String(res.error || 'powershell failed')).slice(0, 1200) };
  try { return { available: true, ...JSON.parse(res.stdout.trim()) }; } catch (e) { return { available: false, error: `could not parse PowerShell JSON: ${e.message}` }; }
}

/** Expected version fields may be dotted-quad in PE resources (0.2.0 vs 0.2.0.0) and prerelease identifiers are dropped by Windows. */
export function versionMatches(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false;
  const a = actual.trim();
  const e = expected.trim();
  if (a === e) return true;
  const numericCore = e.split('-')[0].split('+')[0];
  const variants = [e, numericCore, `${numericCore}.0`, `${numericCore}.0.0`];
  if (variants.includes(a)) return true;
  // Windows PE numeric version only carries the numeric core; accept 0.1.0.0 for 0.1.0-qa.
  if (e.includes('-') && a === `${numericCore}.0`) return true;
  return false;
}

/**
 * Inspect a Windows PE executable: size/hash/MZ header/PE version-info/Authenticode.
 * Returns facts and assertion list (does not throw on inspection problems).
 */
export async function inspectPeFile(file, { expectedProductName = EXPECTED.productName, expectedVersion = null, expectedFileDescription = null, requireUnsigned = true, label = path.basename(file) } = {}) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: !!ok, detail });
  if (!fs.existsSync(file)) {
    add('exists', false, `missing file: ${rel(file)}`);
    return { file: rel(file), exists: false, checks, facts: null };
  }
  const st = fs.statSync(file);
  const fd = fs.openSync(file, 'r');
  const magic = Buffer.alloc(2);
  try { fs.readSync(fd, magic, 0, 2, 0); } finally { fs.closeSync(fd); }
  const sha256 = await sha256File(file);
  const pe = peInfo(file);
  const facts = { file: rel(file), label, bytes: st.size, mtime: st.mtime.toISOString(), sha256, magicHex: magic.toString('hex'), isMZ: magic.toString('ascii') === 'MZ', pe };
  add('exists', st.isFile() && st.size > 0, `${label}: ${st.size} bytes`);
  add('peMZHeader', facts.isMZ, `magic=${magic.toString('hex')}`);
  add('peVersionInfoReadable', !!pe.available, pe.available ? 'PowerShell VersionInfo + Authenticode read' : pe.error);
  if (pe.available) {
    const allowedDescriptions = expectedFileDescription == null ? [expectedProductName] : [].concat(expectedFileDescription);
    add('peProductName', pe.ProductName === expectedProductName, `ProductName=${JSON.stringify(pe.ProductName)} expected=${JSON.stringify(expectedProductName)}`);
    add('peFileDescription', allowedDescriptions.includes(pe.FileDescription), `FileDescription=${JSON.stringify(pe.FileDescription)} accepted=${JSON.stringify(allowedDescriptions)}`);
    if (expectedVersion) {
      add('peProductVersion', versionMatches(pe.ProductVersion, expectedVersion), `ProductVersion=${JSON.stringify(pe.ProductVersion)} expected=${JSON.stringify(expectedVersion)}`);
      add('peFileVersion', versionMatches(pe.FileVersion, expectedVersion), `FileVersion=${JSON.stringify(pe.FileVersion)} expected=${JSON.stringify(expectedVersion)}`);
    }
    if (requireUnsigned) {
      add('authenticodeNotSigned', pe.SignatureStatus === 'NotSigned', `SignatureStatus=${JSON.stringify(pe.SignatureStatus)}${pe.SignerSubject ? ` signer=${pe.SignerSubject}` : ''}`);
    }
  }
  return { file: rel(file), exists: true, checks, facts };
}

/**
 * Save schema / migration engine facts. The runtime modules are owned by the persistence workstream; this reads
 * their exports defensively so release:check can fail clearly if they are missing and succeed once they exist.
 */
export function schemaInfo() {
  const out = {
    saveSchemaModule: 'electron/save-schema.cjs', migrationsModule: 'electron/save-migrations.cjs',
    saveSchemaPresent: fs.existsSync(path.join(ROOT, 'electron/save-schema.cjs')),
    migrationsPresent: fs.existsSync(path.join(ROOT, 'electron/save-migrations.cjs')),
    schemaVersion: null, schemaExports: [], migrationExports: [], legacyVersions: null, error: null,
  };
  for (const [relFile, key] of [['./electron/save-schema.cjs', 'schema'], ['./electron/save-migrations.cjs', 'migrations']]) {
    if (!fs.existsSync(path.join(ROOT, relFile))) continue;
    try {
      const m = requireFromRoot(relFile);
      const keys = Object.keys(m).sort();
      out[`${key}Exports`] = keys;
      if (key === 'schema') {
        const v = m.SAVE_SCHEMA_VERSION ?? m.SCHEMA_VERSION ?? m.CURRENT_SCHEMA_VERSION ?? m.SAVE_VERSION ?? m.version;
        if (typeof v === 'number' || typeof v === 'string') out.schemaVersion = v;
      } else {
        const listed = m.SUPPORTED_LEGACY_VERSIONS ?? m.LEGACY_VERSIONS ?? m.MIGRATION_VERSIONS ?? m.SOURCE_VERSIONS;
        if (Array.isArray(listed)) out.legacyVersions = listed;
      }
    } catch (e) {
      out.error = `${relFile}: ${e && e.message ? e.message : e}`;
    }
  }
  return out;
}

/** Resolve configured artifact locations. `version` defaults to the root package version. */
export function artifactPaths(pkg, version = pkg.version) {
  const outDirName = pkg.build?.directories?.output ?? 'release';
  const outDir = path.resolve(ROOT, outDirName);
  const render = (template) => String(template).replaceAll('${version}', version).replaceAll('${arch}', 'x64').replaceAll('${os}', 'win');
  const nsisName = render(pkg.build?.nsis?.artifactName ?? EXPECTED.nsisArtifactName);
  const portableName = render(pkg.build?.win?.artifactName ?? EXPECTED.portableArtifactName);
  return {
    outDirName, outDir,
    nsis: { name: nsisName, rel: `${outDirName}/${nsisName}`, abs: path.join(outDir, nsisName) },
    portable: { name: portableName, rel: `${outDirName}/${portableName}`, abs: path.join(outDir, portableName) },
    unpackedDir: path.join(outDir, 'win-unpacked'),
    unpackedExe: path.join(outDir, 'win-unpacked', `${pkg.build?.productName ?? EXPECTED.productName}.exe`),
    qaDir: path.join(outDir, 'qa'),
  };
}

/** Read package + lock and basic version facts (never throws for malformed lock; returns error fields). */
export function loadProject() {
  const pkg = readJson(path.join(ROOT, 'package.json'));
  const lockFile = path.join(ROOT, 'package-lock.json');
  const lock = readJsonSafe(lockFile);
  return { pkg, lock: lock.ok ? lock.value : null, lockError: lock.ok ? null : lock.error };
}

/** Git provenance: commit/branch/dirty state (uncommitted work is honest evidence, never assumed clean). */
export function gitInfo() {
  const run = (args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  const head = run(['rev-parse', 'HEAD']);
  const branch = run(['rev-parse', '--abbrev-ref', 'HEAD']);
  const status = run(['status', '--porcelain']);
  const lines = (status.stdout || '').split(/\r?\n/).filter(Boolean);
  return {
    commit: (head.stdout || '').trim() || null,
    branch: (branch.stdout || '').trim() || null,
    worktreeDirty: lines.length > 0,
    changedEntries: lines,
    note: 'Uncommitted changes are expected in this local workstream; the shipped runtime is identified by the dist aggregate SHA-256 and artifact SHA-256, not only by commit.',
  };
}

/** Runtime build version from installed electron devDependency (informational). */
export function electronVersion() {
  try { return readJson(path.join(ROOT, 'node_modules/electron/package.json')).version; } catch { return null; }
}

/** Builder version from the installed electron-builder (informational). */
export function builderVersion() {
  try { return readJson(path.join(ROOT, 'node_modules/electron-builder/package.json')).version; } catch { return null; }
}

/**
 * Content + locale digests. Prefers the runtime's own `electron/app-info.cjs: computeContentVersion` so the
 * manifest's content version is exactly what the app reports; falls back to an equivalent local computation.
 */
export function contentMeta() {
  const contentDir = path.join(ROOT, 'content');
  let version = null, files = null, source = 'local-fallback';
  try {
    const appInfo = requireFromRoot('./electron/app-info.cjs');
    if (typeof appInfo.computeContentVersion === 'function') {
      const r = appInfo.computeContentVersion(contentDir);
      version = r.version; files = r.files; source = 'electron/app-info.cjs#computeContentVersion';
    }
  } catch { /* runtime helper not present yet; fallback below */ }
  if (!version) {
    const entries = walk(contentDir).filter((f) => f.rel.endsWith('.json')).sort((a, b) => a.rel.localeCompare(b.rel));
    const h = crypto.createHash('sha256');
    for (const f of entries) h.update(f.rel).update('\0').update(fs.readFileSync(f.abs)).update('\n');
    version = `sha256:${h.digest('hex').slice(0, 16)}`;
    files = entries.length;
  }
  const localesDir = path.join(ROOT, 'locales');
  const enDir = path.join(localesDir, 'en-US');
  const thDir = path.join(localesDir, 'th-TH');
  const enCatalogs = fs.existsSync(enDir) ? fs.readdirSync(enDir).filter((f) => f.endsWith('.json')).sort() : [];
  const thCatalogs = fs.existsSync(thDir) ? fs.readdirSync(thDir).filter((f) => f.endsWith('.json')).sort() : [];
  const localesListing = readJsonSafe(path.join(localesDir, 'locales.json'));
  const localeDigest = dirDigestSync(localesDir);
  return {
    content: { version, identifier: version, files, source, dir: 'content', digest: dirDigestSync(contentDir).aggregateSha256 },
    locales: {
      dir: 'locales', digest: localeDigest.aggregateSha256, fileCount: localeDigest.fileCount, bytes: localeDigest.totalBytes,
      configured: localesListing.ok ? localesListing.value : null,
      catalogs: { 'en-US': enCatalogs.length, 'th-TH': thCatalogs.length },
      enUsOnly: enCatalogs.filter((f) => !thCatalogs.includes(f)),
      thThOnly: thCatalogs.filter((f) => !enCatalogs.includes(f)),
    },
    fonts: {
      thai: fs.existsSync(path.join(ROOT, 'public/fonts/NotoSansThai-Variable.ttf')) ? 'public/fonts/NotoSansThai-Variable.ttf' : null,
      thaiLicense: fs.existsSync(path.join(ROOT, 'public/fonts/OFL-NotoSansThai.txt')) ? 'public/fonts/OFL-NotoSansThai.txt' : null,
    },
  };
}

/** Sync aggregate digest for small trees (content/locales); same line format as dirDigest. */
export function dirDigestSync(dir) {
  const files = walk(dir).sort((a, b) => a.rel.localeCompare(b.rel));
  let total = 0;
  let input = '';
  for (const f of files) {
    const st = fs.statSync(f.abs);
    total += st.size;
    input += `${f.rel}\0${st.size}\0${sha256Buffer(fs.readFileSync(f.abs))}\n`;
  }
  return { dir: rel(dir), fileCount: files.length, totalBytes: total, aggregateSha256: sha256Buffer(Buffer.from(input, 'utf8')) };
}

/** Parse vitest summary lines from captured `npm run check` output (ANSI stripped). */
export function parseTestSummary(text) {
  const clean = String(text || '').replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
  const out = { testFiles: null, tests: null, typecheck: /typecheck/i.test(clean) ? null : undefined };
  const tf = clean.match(/Test Files\s+(\d+)\s+passed(?:\s*\((\d+)\))?/);
  const tfFailed = clean.match(/Test Files\s+(\d+)\s+failed/);
  const tt = clean.match(/(?:^|\n)\s*Tests\s+(\d+)\s+passed(?:\s*\((\d+)\))?/);
  const ttFailed = clean.match(/(?:^|\n)\s*Tests\s+(\d+)\s+failed/);
  if (tf) out.testFiles = { passed: Number(tf[1]), total: tf[2] ? Number(tf[2]) : Number(tf[1]) };
  if (tt) out.tests = { passed: Number(tt[1]), total: tt[2] ? Number(tt[2]) : Number(tt[1]) };
  out.failed = { testFiles: tfFailed ? Number(tfFailed[1]) : 0, tests: ttFailed ? Number(ttFailed[1]) : 0 };
  delete out.typecheck;
  return out;
}

/** Minimal static preflight (no tests, no build) shared by release.mjs and release-check.mjs. */
export function staticPreflight(pkg) {
  const checks = [];
  const add = (id, ok, detail) => checks.push({ id, ok: !!ok, detail });
  const b = pkg.build ?? {};
  add('version.semver', SEMVER_RE.test(String(pkg.version ?? '')), `package.json version=${JSON.stringify(pkg.version)}`);
  add('build.appId', b.appId === EXPECTED.appId, `appId=${JSON.stringify(b.appId)}`);
  add('build.productName', b.productName === EXPECTED.productName, `productName=${JSON.stringify(b.productName)}`);
  add('scripts.dist', pkg.scripts?.dist === EXPECTED.packagingScript, `dist=${JSON.stringify(pkg.scripts?.dist)}`);
  const tools = [
    ['release.mjs', pkg.scripts?.dist === EXPECTED.packagingScript],
    ['release-check.mjs', pkg.scripts?.['release:check'] === 'node tools/release/release-check.mjs'],
    ['verify-installer.mjs', pkg.scripts?.['release:verify'] === 'node tools/release/verify-installer.mjs'],
    ['make-icon.mjs', pkg.scripts?.['release:icon'] === 'node tools/release/make-icon.mjs'],
    ['install-upgrade-e2e.mjs', pkg.scripts?.['release:install-e2e'] === 'node tools/release/install-upgrade-e2e.mjs'],
  ];
  for (const [file, scriptOk] of tools) add(`tool.${file}`, fs.existsSync(path.join(ROOT, 'tools/release', file)) && scriptOk, 'script entry + file present');
  add('win.target.nsis', Array.isArray(b.win?.target) && b.win.target.includes('nsis'), `win.target=${JSON.stringify(b.win?.target)}`);
  add('win.icon', b.win?.icon === EXPECTED.icon && fs.existsSync(path.join(ROOT, EXPECTED.icon)), `win.icon=${JSON.stringify(b.win?.icon)} exists=${fs.existsSync(path.join(ROOT, EXPECTED.icon))}`);
  add('nsis.oneClick.false', b.nsis?.oneClick === false, `oneClick=${JSON.stringify(b.nsis?.oneClick)} (assisted installer)`);
  add('nsis.artifactName', b.nsis?.artifactName === EXPECTED.nsisArtifactName, `nsis.artifactName=${JSON.stringify(b.nsis?.artifactName)}`);
  add('build.files.whitelist', JSON.stringify(b.files) === JSON.stringify(EXPECTED.buildFiles), `files=${JSON.stringify(b.files)}`);
  add('build.extraResources', JSON.stringify(b.extraResources) === JSON.stringify(EXPECTED.extraResources), `extraResources=${JSON.stringify(b.extraResources)}`);
  for (const [name, ok] of [['content', 'content'], ['locales', 'locales'], ['dist', 'dist'], ['electron/main.cjs', 'electron/main.cjs'], ['electron/save-store.cjs', 'electron/save-store.cjs'], [EXPECTED.iconSvg, EXPECTED.iconSvg], [EXPECTED.iconPng, EXPECTED.iconPng]]) {
    add(`source.${name.replaceAll('/', '_')}`, fs.existsSync(path.join(ROOT, name)), `${name} present`);
  }
  add('lock.version', fs.existsSync(path.join(ROOT, 'package-lock.json')) && readJsonSafe(path.join(ROOT, 'package-lock.json')).value?.version === pkg.version, 'package-lock.json version matches package.json');
  return { checks, ok: checks.every((c) => c.ok) };
}
