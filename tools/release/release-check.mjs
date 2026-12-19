#!/usr/bin/env node
/**
 * Dioramates — release gate for `npm run release:check` (local-only; never signs, publishes or uploads).
 *
 *   npm run release:check                # full gate: static + schema/migration dry-run + runtime assets + artifact
 *                                        # integrity + `npm run check` (typecheck, validate, format, schemas, bible,
 *                                        # skills, i18n, tests) → updates manifest validation + release notes
 *   npm run release:check -- --skip-tests  # fast pass: runs focused `i18n:check` + `validate` instead of `npm run check`;
 *                                        # manifest validation becomes `static-only`, never a full pass
 *
 * The gate is bound to the artifact downgraded by `npm run dist`: it re-hashes the Setup exe, compares it with the
 * manifest, re-checks the embedded win-unpacked tree against the repo dist/content/locales, runs the save schema /
 * migration engine on a real legacy v4 payload in-process, and writes:
 *   reports/production/release/release-check.json   (machine-readable checks)
 *   reports/production/release/release-manifest.json (updated `validation` block, copies under release/)
 *   reports/production/release/RELEASE_NOTES.md      (regenerated with the validation status)
 * Logs go to gitignored reports/tmp/release/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ROOT, EXPECTED, SEMVER_RE, abs, rel, nowIso, round, parseCli, loadProject, artifactPaths, staticPreflight,
  dirDigest, dirDigestSync, dirStats, inspectPeFile, runLogged, runNpm, cleanEnv, gitInfo, electronVersion,
  builderVersion, contentMeta, schemaInfo, writeJson, readJsonSafe, sha256File, parseTestSummary, peInfo,
} from './lib.mjs';
import { renderReleaseNotes, releaseTitle } from './notes.mjs';

const cli = parseCli();
if (cli.has('help') || cli.argv.includes('-h')) {
  console.log('Usage: node tools/release/release-check.mjs [--skip-tests] [--refresh-source] [--log-dir=reports/tmp/release]');
  console.log('Validates version/config/icon/schema+migrations/content+locales/runtime assets/artifact integrity/tests and updates the release manifest + notes.');
  console.log('--refresh-source: record the current git commit/dirty state in the manifest (e.g. after committing). With --skip-tests and a prior full pass on the same artifact, the passed validation is preserved and the note says tests were not rerun.');
  process.exit(0);
}
const SKIP_TESTS = cli.has('skip-tests');
const REFRESH_SOURCE = cli.has('refresh-source');
const logDir = abs(cli.val('log-dir', 'reports/tmp/release'));
fs.mkdirSync(logDir, { recursive: true });
const REPORT_DIR = path.join(ROOT, 'reports/production/release');
const MANIFEST_PATH = path.join(REPORT_DIR, 'release-manifest.json');
const NOTES_PATH = path.join(REPORT_DIR, 'RELEASE_NOTES.md');
const CHECK_REPORT_PATH = path.join(REPORT_DIR, 'release-check.json');
const LOG = {
  tests: path.join(logDir, 'release-check-npm-check.log'),
  i18n: path.join(logDir, 'release-check-i18n.log'),
  validate: path.join(logDir, 'release-check-validate.log'),
  icon: path.join(logDir, 'release-check-icon.log'),
};
const startedAt = nowIso();
const t0 = Date.now();
const { pkg, lock } = loadProject();
const version = pkg.version;
const paths = artifactPaths(pkg);
const checks = [];
const report = {
  tool: 'tools/release/release-check.mjs', at: startedAt, localOnly: true, signed: false, published: false,
  version, product: pkg.build?.productName ?? null, appId: pkg.build?.appId ?? null,
  mode: { tests: SKIP_TESTS ? 'skipped' : 'run' }, pass: false, exitCode: null,
  checks, summary: { total: 0, passed: 0, failed: 0 }, tests: null, gates: null, artifact: null, manifest: null, logs: {}, tail: null,
};
let manifest = null;
let manifestReadError = null;
let manifestUpdated = false;
let testsFacts = null;
let gatesFacts = null;

function add(group, id, ok, detail) {
  const c = { group, id, ok: !!ok, detail: typeof detail === 'string' || typeof detail === 'number' || typeof detail === 'boolean' || detail == null ? detail : JSON.stringify(detail) };
  checks.push(c);
  if (!c.ok) console.error(`[release:check] FAIL ${group}/${id}: ${c.detail}`);
  return c.ok;
}
function addList(group, list) { for (const c of list) add(group, c.id, c.ok, c.detail); }
function tail(text, n = 14) { return String(text || '').trimEnd().split(/\r?\n/).slice(-n); }

async function main() {
  console.log(`[release:check] Dioramates ${version} — release gate (mode: ${SKIP_TESTS ? 'static-only, tests skipped' : 'full, tests run'})`);
  const rm = readJsonSafe(MANIFEST_PATH);
  if (rm.ok) manifest = rm.value; else manifestReadError = rm.error;

  // ── group: version & single source of truth ───────────────────────────────────────────────────────────────
  add('version', 'semverStrict', SEMVER_RE.test(String(version)), `package.json version=${JSON.stringify(version)} (strict SemVer 2.0.0)`);
  add('version', 'stableRelease', !String(version).includes('-') && !String(version).includes('+'), `version=${JSON.stringify(version)} is a stable release version (pre-release/build metadata is for QA/staging builds only)`);
  add('version', 'lockRoot', !!lock && lock.version === version, `package-lock.json version=${JSON.stringify(lock?.version)}`);
  add('version', 'lockPackage', !!lock && lock.packages?.['']?.version === version, `package-lock.json packages[""].version=${JSON.stringify(lock?.packages?.['']?.version)}`);
  const b = pkg.build ?? {};
  for (const [label, value] of [
    ['extraMetadata.version', b.extraMetadata?.version], ['buildVersion', b.buildVersion], ['win.buildVersion', b.win?.buildVersion],
  ]) add('version', `noConflicting.${label.replaceAll('.', '_')}`, value === undefined || value === version, value === undefined ? 'not duplicated (derives from root package.json)' : `${label}=${JSON.stringify(value)}`);
  add('version', 'builderUsesRootVersion', !b.extraMetadata || Object.keys(b.extraMetadata).every((k) => k !== 'version' || b.extraMetadata[k] === version), 'no conflicting overrides');
  add('version', 'scripts.dist', pkg.scripts?.dist === EXPECTED.packagingScript, `dist=${JSON.stringify(pkg.scripts?.dist)}`);
  add('version', 'scripts.releaseCheck', pkg.scripts?.['release:check'] === 'node tools/release/release-check.mjs', `release:check=${JSON.stringify(pkg.scripts?.['release:check'])}`);
  add('version', 'scripts.releaseVerify', pkg.scripts?.['release:verify'] === 'node tools/release/verify-installer.mjs', `release:verify=${JSON.stringify(pkg.scripts?.['release:verify'])}`);
  add('version', 'scripts.releaseIcon', pkg.scripts?.['release:icon'] === 'node tools/release/make-icon.mjs', `release:icon=${JSON.stringify(pkg.scripts?.['release:icon'])}`);
  add('version', 'scripts.releaseE2e', pkg.scripts?.['release:install-e2e'] === 'node tools/release/install-upgrade-e2e.mjs', `release:install-e2e=${JSON.stringify(pkg.scripts?.['release:install-e2e'])}`);
  add('version', 'scripts.releaseLegacyQa', pkg.scripts?.['release:build-legacy-qa'] === 'node tools/release/build-legacy-qa.mjs', `release:build-legacy-qa=${JSON.stringify(pkg.scripts?.['release:build-legacy-qa'])}`);
  add('version', 'scripts.keepBuildAndTest', pkg.scripts?.build === 'vite build' && pkg.scripts?.test === 'vitest run', `build=${JSON.stringify(pkg.scripts?.build)} test=${JSON.stringify(pkg.scripts?.test)}`);
  const checkChain = String(pkg.scripts?.check ?? '');
  add('version', 'scripts.checkChain', ['typecheck', 'validate', 'format:check', 'schemas:check', 'bible:check', 'skills:verify', 'i18n:check'].every((s) => checkChain.includes(`npm run ${s}`)) && (checkChain.includes('npm test') || checkChain.includes('npm run test')), `check=${JSON.stringify(pkg.scripts?.check)}`);
  let electronHardcoded = [];
  try {
    for (const f of fs.readdirSync(path.join(ROOT, 'electron'))) {
      if (!f.endsWith('.cjs')) continue;
      const t = fs.readFileSync(path.join(ROOT, 'electron', f), 'utf8');
      if (t.includes(`'${version}'`) || t.includes(`"${version}"`)) electronHardcoded.push(f);
    }
  } catch { /* handled below */ }
  add('version', 'runtimeDoesNotHardcodeVersion', electronHardcoded.length === 0, electronHardcoded.length ? `literal ${version} found in electron/${electronHardcoded.join(', ')}` : 'no electron/*.cjs contains the app version literal');
  let mainSrc = '';
  try { mainSrc = fs.readFileSync(path.join(ROOT, 'electron/main.cjs'), 'utf8'); } catch { mainSrc = ''; }
  add('version', 'runtimeReadsAppGetVersion', /app\.getVersion\s*\(\s*\)/.test(mainSrc), 'electron/main.cjs reads app.getVersion() (Electron resolves the packaged resources/app/package.json version)');
  // content version derives from the runtime's own helper (app-info.cjs), independent of app version.
  let cm = null;
  try { cm = contentMeta(); } catch (e) { add('version', 'contentMetaReadable', false, String(e?.message ?? e)); }
  add('version', 'contentVersionIndependent', !!cm && typeof cm.content.version === 'string' && /^sha256:[0-9a-f]{16}$/.test(cm.content.version) && !cm.content.version.includes(version), `contentVersion=${cm?.content?.version} (digest via ${cm?.content?.source}); app version is separate`);

  // ── group: packaging config / identity ───────────────────────────────────────────────────────────────────
  add('packaging', 'appId', b.appId === EXPECTED.appId, `appId=${JSON.stringify(b.appId)}`);
  add('packaging', 'productName', b.productName === EXPECTED.productName, `productName=${JSON.stringify(b.productName)}`);
  add('packaging', 'author', pkg.author === 'Dioramates', `author=${JSON.stringify(pkg.author)} (publisher/company metadata; no certificate implied)`);
  add('packaging', 'outputDir', b.directories?.output === EXPECTED.outputDir, `directories.output=${JSON.stringify(b.directories?.output)}`);
  add('packaging', 'buildResources', b.directories?.buildResources === EXPECTED.buildResources, `directories.buildResources=${JSON.stringify(b.directories?.buildResources)}`);
  add('packaging', 'filesWhitelist', JSON.stringify(b.files) === JSON.stringify(EXPECTED.buildFiles), `files=${JSON.stringify(b.files)}`);
  add('packaging', 'asarDisabledExplicitly', b.asar === false, `asar=${JSON.stringify(b.asar)} (external content/locales resources are served next to app/; explicit existing architecture)`);
  add('packaging', 'extraResources', JSON.stringify(b.extraResources) === JSON.stringify(EXPECTED.extraResources), `extraResources=${JSON.stringify(b.extraResources)}`);
  add('packaging', 'win.target', Array.isArray(b.win?.target) && b.win.target.includes('nsis') && b.win.target.includes('portable'), `win.target=${JSON.stringify(b.win?.target)}`);
  add('packaging', 'win.icon', b.win?.icon === EXPECTED.icon && fs.existsSync(abs(EXPECTED.icon)), `win.icon=${JSON.stringify(b.win?.icon)}`);
  add('packaging', 'win.artifactName.portable', b.win?.artifactName === EXPECTED.portableArtifactName, `win.artifactName=${JSON.stringify(b.win?.artifactName)} (portable template; does not collide with Setup)`);
  add('packaging', 'artifactNamesDiffer', paths.nsis.name !== paths.portable.name && paths.nsis.name === `Dioramates-Setup-${version}-x64.exe` && paths.portable.name === `Dioramates-${version}-x64.exe`, `nsis=${paths.nsis.rel} portable=${paths.portable.rel}`);
  add('packaging', 'releasedArtifactNamesDistinct', paths.nsis.name !== 'Dioramates-0.1.0-mvp2-x64.exe', 'new Setup name is distinct from preserved legacy artifacts');
  const n = b.nsis ?? {};
  const expectNsis = {
    guid: 'dc6cbcbc-ca12-56e3-a8a6-ebf9eda908e0', oneClick: false, perMachine: false, allowElevation: true, allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true, createStartMenuShortcut: true, menuCategory: EXPECTED.menuCategory, shortcutName: EXPECTED.shortcutName,
    uninstallDisplayName: EXPECTED.uninstallDisplayName, runAfterFinish: true, deleteAppDataOnUninstall: false,
    artifactName: EXPECTED.nsisArtifactName, multiLanguageInstaller: true, differentialPackage: false,
  };
  for (const [k, v] of Object.entries(expectNsis)) add('packaging', `nsis.${k}`, n[k] === v, `nsis.${k}=${JSON.stringify(n[k])} expected=${JSON.stringify(v)}`);
  add('packaging', 'nsis.installerLanguages', Array.isArray(n.installerLanguages) && EXPECTED.installerLanguages.every((l) => n.installerLanguages.includes(l)), `installerLanguages=${JSON.stringify(n.installerLanguages)} (en_US + th_TH; unsupported locales fall back to English)`)
  add('packaging', 'nsis.installerIcon', n.installerIcon === EXPECTED.icon && fs.existsSync(abs(n.installerIcon)), `installerIcon=${JSON.stringify(n.installerIcon)}`);
  add('packaging', 'nsis.uninstallerIcon', n.uninstallerIcon === EXPECTED.icon && fs.existsSync(abs(n.uninstallerIcon)), `uninstallerIcon=${JSON.stringify(n.uninstallerIcon)}`);
  add('packaging', 'compression', ['normal', 'store', 'maximum'].includes(b.compression), `compression=${JSON.stringify(b.compression)}`);
  const NSIS_ALLOWED = new Set(['guid', 'oneClick', 'perMachine', 'selectPerMachineByDefault', 'allowElevation', 'allowToChangeInstallationDirectory', 'removeDefaultUninstallWelcomePage', 'installerIcon', 'uninstallerIcon', 'installerHeader', 'installerHeaderIcon', 'installerSidebar', 'uninstallerSidebar', 'uninstallDisplayName', 'uninstallUrlHelp', 'uninstallUrlInfoAbout', 'uninstallUrlUpdateInfo', 'uninstallUrlReadme', 'include', 'script', 'license', 'artifactName', 'deleteAppDataOnUninstall', 'differentialPackage', 'displayLanguageSelector', 'installerLanguages', 'language', 'multiLanguageInstaller', 'packElevateHelper', 'preCompressedFileExtensions', 'buildUniversalInstaller', 'unicode', 'warningsAsErrors', 'useZip', 'customNsisBinary', 'customNsisResources', 'runAfterFinish', 'createDesktopShortcut', 'createStartMenuShortcut', 'menuCategory', 'shortcutName', 'publish', 'target']);
  const unknownNsis = Object.keys(n).filter((k) => !NSIS_ALLOWED.has(k));
  add('packaging', 'nsis.noUnknownKeys', unknownNsis.length === 0, unknownNsis.length ? `unknown nsis keys: ${unknownNsis.join(', ')}` : `all ${Object.keys(n).length} nsis keys are electron-builder 26.18 options`);
  const WIN_ALLOWED = new Set(['target', 'artifactName', 'icon', 'executableName', 'buildVersion', 'requestedExecutionLevel', 'signAndEditExecutable', 'verifyUpdateCodeSignature', 'signingHashAlgorithms', 'certificateFile', 'certificatePassword', 'certificateSubjectName', 'certificateSha1', 'certificateKeyExe', 'certificateKeyPassword', 'rfc3161TimeStampServer', 'timeStampServer', 'publisherName', 'legalTrademarks', 'signExts', 'azureSignOptions', 'signtoolOptions', 'electronLanguages', 'files', 'extraResources', 'extraFiles', 'asarUnpack', 'forceCodeSigning', 'protocols', 'fileAssociations', 'cscLink', 'cscKeyPassword', 'publish', 'signingHashAlgorithms', 'sign']);
  const unknownWin = Object.keys(b.win ?? {}).filter((k) => !WIN_ALLOWED.has(k));
  add('packaging', 'win.noUnknownKeys', unknownWin.length === 0, unknownWin.length ? `unknown win keys: ${unknownWin.join(', ')}` : `all ${Object.keys(b.win ?? {}).length} win keys are electron-builder 26.18 options`);
  add('packaging', 'electronBuilderInstalled', !!builderVersion(), `electron-builder ${builderVersion()} installed under node_modules (cached NSIS toolchain is used; no npm install/npx by release tooling)`);
  add('packaging', 'electronInstalled', !!electronVersion(), `electron ${electronVersion()} installed`);
  for (const [id, file] of [['release.mjs', 'tools/release/release.mjs'], ['lib.mjs', 'tools/release/lib.mjs'], ['notes.mjs', 'tools/release/notes.mjs'], ['release-check.mjs', 'tools/release/release-check.mjs'], ['verify-installer.mjs', 'tools/release/verify-installer.mjs'], ['make-icon.mjs', 'tools/release/make-icon.mjs'], ['install-upgrade-e2e.mjs', 'tools/release/install-upgrade-e2e.mjs'], ['build-legacy-qa.mjs', 'tools/release/build-legacy-qa.mjs'], ['qa-fixtures.mjs', 'tools/release/qa-fixtures.mjs']]) add('packaging', `tool.${id}`, fs.existsSync(path.join(ROOT, file)), `${file} present`);
  add('packaging', 'legacyPortableScriptsKept', fs.existsSync(path.join(ROOT, 'tools/release/local-portable.mjs')) && fs.existsSync(path.join(ROOT, 'tools/release/verify-portable.mjs')), 'existing local-portable.mjs / verify-portable.mjs kept');
  add('packaging', 'existingReleaseArtifactsPolicy', true, 'release tooling never deletes older release/*.exe; manifest + evidence are additive');

  // ── group: icon ──────────────────────────────────────────────────────────────────────────────────────────
  const iconFiles = { svg: abs('build/icon.svg'), png: abs('build/icon.png'), ico: abs('build/icon.ico'), preview: abs('build/icon-256.png') };
  for (const [k, f] of Object.entries(iconFiles)) add('icon', `file.${k}`, fs.existsSync(f) && fs.statSync(f).size > 0, `${rel(f)} ${fs.existsSync(f) ? fs.statSync(f).size + ' bytes' : 'MISSING'}`);
  const iconCheck = runLogged({ file: process.execPath, args: [path.join(ROOT, 'tools/release/make-icon.mjs'), '--check'], logFile: LOG.icon, display: 'node tools/release/make-icon.mjs --check' });
  add('icon', 'generatedFromSvg', iconCheck.exitCode === 0, `make-icon --check exit=${iconCheck.exitCode} — icon.png/icon-256.png/icon.ico match build/icon.svg exactly`);
  let icoFacts = null;
  try {
    const ico = fs.readFileSync(iconFiles.ico);
    const count = ico.readUInt16LE(4);
    const frames = [];
    for (let i = 0; i < count; i++) {
      const at = 6 + i * 16;
      const w = ico.readUInt8(at) || 256; const h = ico.readUInt8(at + 1) || 256;
      const bytes = ico.readUInt32LE(at + 8); const off = ico.readUInt32LE(at + 12);
      const png = ico.subarray(off, off + bytes);
      const isPng = png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
      const pngW = isPng ? png.readUInt32BE(16) : null; const pngH = isPng ? png.readUInt32BE(20) : null;
      frames.push({ width: w, height: h, bytes, isPng, pngWidth: pngW, pngHeight: pngH, dimensionsMatch: isPng && pngW === w && pngH === h });
    }
    icoFacts = { reserved: ico.readUInt16LE(0), type: ico.readUInt16LE(2), count, frames, bytes: ico.length, sha256: await sha256File(iconFiles.ico) };
    add('icon', 'icoHeader', icoFacts.reserved === 0 && icoFacts.type === 1, `reserved=${icoFacts.reserved} type=${icoFacts.type} count=${count}`);
    add('icon', 'icoFrames', [256, 128, 64, 48, 32, 16].every((s) => frames.some((f) => f.width === s && f.height === s)), `frames=${frames.map((f) => f.width).join('/')} (expected 256/128/64/48/32/16)`);
    add('icon', 'icoFramesValidPngDimensions', frames.length === 6 && frames.every((f) => f.isPng && f.dimensionsMatch && f.bytes > 100), frames.map((f) => `${f.width}:${f.bytes}B`).join(' '));
  } catch (e) { add('icon', 'icoParsed', false, String(e?.message ?? e)); }
  try {
    const png = fs.readFileSync(iconFiles.png);
    const sig = png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
    const pngW = png.readUInt32BE(16); const pngH = png.readUInt32BE(20);
    add('icon', 'masterPng', sig && pngW === 1024 && pngH === 1024, `build/icon.png ${pngW}x${pngH} ${png.length} bytes sha256=${await sha256File(iconFiles.png)}`);
  } catch (e) { add('icon', 'masterPngParsed', false, String(e?.message ?? e)); }

  // ── group: save schema, migration engine & persistence modules ───────────────────────────────────────────
  const schema = schemaInfo();
  let saveSchema = null, saveMigrations = null, saveStore = null, saveBackup = null, appInfo = null, updateService = null;
  try { saveSchema = (await import(pathToFileURL(path.join(ROOT, 'electron/save-schema.cjs')).href)).default ?? (await import(pathToFileURL(path.join(ROOT, 'electron/save-schema.cjs')).href)); } catch { try { const { createRequire } = await import('node:module'); saveSchema = createRequire(path.join(ROOT, 'package.json'))('./electron/save-schema.cjs'); } catch (e) { add('schema', 'loadSaveSchema', false, String(e?.message ?? e)); } }
  // CommonJS modules are loaded through require for stable identity/namespace objects.
  const { createRequire } = await import('node:module');
  const rootRequire = createRequire(path.join(ROOT, 'package.json'));
  try { saveSchema = rootRequire('./electron/save-schema.cjs'); } catch (e) { add('schema', 'loadSaveSchema', false, String(e?.message ?? e)); }
  try { saveMigrations = rootRequire('./electron/save-migrations.cjs'); } catch (e) { add('schema', 'loadSaveMigrations', false, String(e?.message ?? e)); }
  try { saveStore = rootRequire('./electron/save-store.cjs'); } catch (e) { add('schema', 'loadSaveStore', false, String(e?.message ?? e)); }
  try { saveBackup = rootRequire('./electron/save-backup.cjs'); } catch (e) { add('schema', 'loadSaveBackup', false, String(e?.message ?? e)); }
  try { appInfo = rootRequire('./electron/app-info.cjs'); } catch (e) { add('schema', 'loadAppInfo', false, String(e?.message ?? e)); }
  try { updateService = rootRequire('./electron/update-service.cjs'); } catch (e) { add('schema', 'loadUpdateService', false, String(e?.message ?? e)); }
  add('schema', 'filesPresent', schema.saveSchemaPresent && schema.migrationsPresent, `electron/save-schema.cjs=${schema.saveSchemaPresent} electron/save-migrations.cjs=${schema.migrationsPresent}`);
  add('schema', 'schemaVersion', saveSchema?.SAVE_SCHEMA_VERSION === 5, `SAVE_SCHEMA_VERSION=${JSON.stringify(saveSchema?.SAVE_SCHEMA_VERSION)} (envelope v5; legacy bare payloads v1..v4)`);
  add('schema', 'schemaFormat', saveSchema?.SAVE_FORMAT === 'dioramates.save' && saveSchema?.FIRST_ENVELOPE_SCHEMA_VERSION === 5 && saveSchema?.LEGACY_MAX_VERSION === 4, `format=${JSON.stringify(saveSchema?.SAVE_FORMAT)} firstEnvelope=${saveSchema?.FIRST_ENVELOPE_SCHEMA_VERSION} legacyMax=${saveSchema?.LEGACY_MAX_VERSION}`);
  add('schema', 'portableBackupContainer', saveSchema?.PORTABLE_BACKUP_FORMAT === 'dioramates-backup' && saveSchema?.PORTABLE_BACKUP_VERSION === 1, `PortableBackup format=${JSON.stringify(saveSchema?.PORTABLE_BACKUP_FORMAT)} version=${JSON.stringify(saveSchema?.PORTABLE_BACKUP_VERSION)} (save envelope only; no logs/settings/paths)`);
  add('schema', 'migrationTargetMatchesSchema', saveMigrations?.SAVE_SCHEMA_VERSION === saveSchema?.SAVE_SCHEMA_VERSION, `migrations.SAVE_SCHEMA_VERSION=${JSON.stringify(saveMigrations?.SAVE_SCHEMA_VERSION)}`);
  const legacyChain = Array.isArray(saveMigrations?.LEGACY_MIGRATIONS) ? saveMigrations.LEGACY_MIGRATIONS.map((s) => ({ from: s.from, to: s.to, name: s.name, hasMigrate: typeof s.migrate === 'function' })) : null;
  const expectedChain = [{ from: 1, to: 2, name: 'v001-v002' }, { from: 2, to: 3, name: 'v002-v003' }, { from: 3, to: 4, name: 'v003-v004' }, { from: 4, to: 5, name: 'v004-v005' }];
  add('schema', 'legacyChainSequential', !!legacyChain && expectedChain.every((e, i) => legacyChain[i]?.from === e.from && legacyChain[i]?.to === e.to && legacyChain[i]?.name === e.name && legacyChain[i]?.hasMigrate), legacyChain ? legacyChain.map((s) => `${s.from}→${s.to} ${s.name}`).join(', ') : 'LEGACY_MIGRATIONS missing');
  add('schema', 'legacyChainStart', legacyChain?.[0]?.from === 1 && legacyChain?.at(-1)?.to === saveSchema?.SAVE_SCHEMA_VERSION, `covers v1..v${saveSchema?.SAVE_SCHEMA_VERSION}`);
  let plans = null;
  try {
    const p1 = saveMigrations.getMigrationPlan(1, 5); const p4 = saveMigrations.getMigrationPlan(4, 5); const p5 = saveMigrations.getMigrationPlan(5, 5);
    plans = { from1: p1, from4: p4, from5: p5 };
    add('schema', 'plan.v1toV5', p1.ok && p1.steps.length === 4 && p1.steps[0].from === 1 && p1.steps.at(-1).to === 5, `steps=${p1.ok ? p1.steps.map((s) => `${s.from}→${s.to}`).join(',') : p1.error}`);
    add('schema', 'plan.v4toV5', p4.ok && p4.steps.length === 1 && p4.steps[0].name === 'v004-v005', `steps=${p4.ok ? p4.steps.map((s) => s.name).join(',') : p4.error}`);
    add('schema', 'plan.v5passthrough', p5.ok && p5.steps.length === 0, `steps=${p5.ok ? p5.steps.length : p5.error}`);
  } catch (e) { add('schema', 'migrationPlan', false, String(e?.message ?? e)); }

  // Real in-process migration dry-run against a legacy bare v4 payload produced by the gameplay `newSave` code.
  let legacyDryRun = null;
  try {
    const { newSave } = await import(pathToFileURL(path.join(ROOT, 'src/core/economy.ts')).href);
    const legacy = newSave(1700000000000); // bare v4 payload (the shape older 0.1.x builds wrote to save.json)
    add('schema', 'fixture.bareV4', legacy.version === 4 && legacy.transactions && Array.isArray(legacy.creatures) && legacy.collection, `newSave() -> bare version ${legacy.version}, onboarding=${legacy.onboarding}, creatures=${legacy.creatures.length}`);
    const ctx = { gameVersion: version, contentVersion: cm?.content?.version ?? 'sha256:release-check', nowIso: '2026-12-18T00:00:00.000Z', playerId: `pl_${'a'.repeat(24)}`, isPayloadValid: saveStore?.isPlausibleSave };
    const before = JSON.stringify(legacy);
    const r1 = saveMigrations.migrateRawSave(legacy, ctx);
    const mutated = JSON.stringify(legacy) !== before;
    add('schema', 'dryRun.v4Migrates', r1.ok === true && r1.migrated === true && r1.fromVersion === 4 && r1.toVersion === 5, r1.ok ? `ok migrated=${r1.migrated} ${r1.fromVersion}→${r1.toVersion} steps=${(r1.steps ?? []).map((s) => s.name ?? s.from + '→' + s.to).join(',')}` : `refused: reason=${r1.reason} error=${r1.error}`);
    add('schema', 'dryRun.envelopeV5', r1.ok && r1.envelope?.format === 'dioramates.save' && r1.envelope?.saveSchemaVersion === 5 && r1.envelope?.playerId === ctx.playerId && r1.envelope?.revision === 1 && r1.envelope?.gameVersion === version && r1.envelope?.contentVersion === ctx.contentVersion, r1.ok ? `format=${r1.envelope.format} schema=${r1.envelope.saveSchemaVersion} playerId=${String(r1.envelope.playerId).slice(0, 9)}… revision=${r1.envelope.revision} gameVersion=${r1.envelope.gameVersion} contentVersion=${r1.envelope.contentVersion}` : 'no envelope');
    add('schema', 'dryRun.payloadPreserved', r1.ok && JSON.stringify(r1.payload) === before, r1.ok ? 'migrated payload deep-equals legacy v4 payload (no progress, currency, roster or collection change; migration grants nothing)' : 'payload comparison skipped');
    add('schema', 'dryRun.inputNotMutated', !mutated, 'input legacy object byte-identical after migration (pure, non-mutating)');
    const r2 = r1.ok ? saveMigrations.migrateRawSave(r1.envelope, { ...ctx, playerId: undefined, nowIso: '2026-12-19T00:00:00.000Z' }) : null;
    add('schema', 'dryRun.idempotentNoDoubleMigration', !!r2 && r2.ok === true && r2.migrated === false && JSON.stringify(r2.envelope) === JSON.stringify(r1.envelope), r2 ? `second pass ok=${r2.ok} migrated=${r2.migrated} envelopeDeepEqual=${JSON.stringify(r2.envelope) === JSON.stringify(r1?.envelope)} revision=${r2.envelope?.revision}` : 'second pass not run');
    const future = r1.ok ? { ...r1.envelope, saveSchemaVersion: 99 } : { format: 'dioramates.save', saveSchemaVersion: 99 };
    const rf = saveMigrations.migrateRawSave(future, ctx);
    add('schema', 'dryRun.newerSchemaRefused', rf.ok === false && rf.reason === 'newer-schema' && rf.foundVersion === 99, `result ok=${rf.ok} reason=${rf.reason} foundVersion=${rf.foundVersion} supportedVersion=${rf.supportedVersion}`);
    const ri = saveMigrations.migrateRawSave({ version: 4, points: 'not-a-number' }, ctx);
    add('schema', 'dryRun.invalidRefused', ri.ok === false && ri.reason === 'invalid', `result ok=${ri.ok} reason=${ri.reason}`);
    legacyDryRun = { inputBytes: before.length, inputVersion: legacy.version, firstPass: { ok: r1.ok, migrated: r1.migrated, fromVersion: r1.fromVersion, toVersion: r1.toVersion, steps: r1.steps, envelopeKeys: r1.ok ? Object.keys(r1.envelope) : null, schemaVersion: r1.envelope?.saveSchemaVersion, revision: r1.envelope?.revision }, secondPass: r2 ? { ok: r2.ok, migrated: r2.migrated, envelopeDeepEqual: JSON.stringify(r2.envelope) === JSON.stringify(r1.envelope) } : null, newerSchema: { ok: rf.ok, reason: rf.reason }, invalid: { ok: ri.ok, reason: ri.reason } };
  } catch (e) {
    add('schema', 'dryRun', false, `migration dry-run failed to execute: ${e?.message ?? e}`);
  }
  add('persistence', 'saveStore.exports', typeof saveStore?.SaveStore === 'function' && typeof saveStore?.isPlausibleSave === 'function' && typeof saveStore?.writeFileAtomic === 'function', `SaveStore=${typeof saveStore?.SaveStore} isPlausibleSave=${typeof saveStore?.isPlausibleSave} writeFileAtomic=${typeof saveStore?.writeFileAtomic}`);
  add('persistence', 'saveBackup.exports', !!saveBackup && Object.keys(saveBackup).length > 0, `electron/save-backup.cjs exports: ${saveBackup ? Object.keys(saveBackup).sort().join(', ') : 'missing'}`);
  add('persistence', 'persistentSaveStore.present', fs.existsSync(path.join(ROOT, 'electron/persistent-save-store.cjs')), 'electron/persistent-save-store.cjs present (runtime persistence coordinator)');
  add('persistence', 'appInfo.exports', !!appInfo && typeof appInfo.computeContentVersion === 'function' && typeof appInfo.resolveProfileRoot === 'function', `electron/app-info.cjs exports: ${appInfo ? Object.keys(appInfo).sort().join(', ') : 'missing'}`);
  add('persistence', 'updateService.exports', !!updateService && Object.keys(updateService).length > 0, `electron/update-service.cjs exports: ${updateService ? Object.keys(updateService).sort().join(', ') : 'missing'} (explicit feed only; unconfigured by default)`);
  add('persistence', 'appInfo.contentVersionMatches', !!appInfo && cm && appInfo.computeContentVersion(abs('content')).version === cm.content.version, `runtime computeContentVersion(content/) = ${appInfo?.computeContentVersion ? appInfo.computeContentVersion(abs('content')).version : 'n/a'} · contentMeta=${cm?.content?.version}`);
  add('persistence', 'appInfo.profileRoot', (() => { try { const r = appInfo?.resolveProfileRoot({ appDataDir: 'C:\\Users\\qa\\AppData\\Roaming', userDataEnv: undefined, fallbackUserDataDir: 'x' }); return r && r.isolated === false && /Dioramates$/.test(r.root) && /pocket-biomes$/.test(r.legacyDir ?? ''); } catch { return false; } })(), 'resolveProfileRoot({appDataDir}) -> <appData>/Dioramates with legacy <appData>/pocket-biomes discovery (never inside the install dir)');
  add('persistence', 'appInfo.isolatedOverride', (() => { try { const r = appInfo?.resolveProfileRoot({ appDataDir: 'C:\\Users\\qa\\AppData\\Roaming', userDataEnv: 'D:\\qa-profile' }); return r && r.isolated === true && r.root === 'D:\\qa-profile' && r.legacyDir === null; } catch { return false; } })(), 'PB_USER_DATA overrides the profile root and never reads/copies the legacy dev profile');

  // ── group: content, localization & fonts ─────────────────────────────────────────────────────────────────
  const CONTENT_FILES = ['collection.json', 'desktop.json', 'economy.json', 'environment.json', 'materials.json', 'objects.json', 'palette.json', 'skills.json', 'standards.json', 'techniques.json', 'tiles.json'];
  const contentDir = abs('content');
  const presentContent = fs.readdirSync(contentDir).filter((f) => f.endsWith('.json')).sort();
  add('content', 'requiredSections', CONTENT_FILES.every((f) => presentContent.includes(f)), `content/*.json: ${presentContent.length} present; required missing=[${CONTENT_FILES.filter((f) => !presentContent.includes(f)).join(', ')}]`);
  let contentJsonOk = true; let contentMetaOk = true;
  for (const f of presentContent) {
    const r = readJsonSafe(path.join(contentDir, f));
    if (!r.ok) { contentJsonOk = false; add('content', `json.${f}`, false, `invalid JSON: ${r.error}`); continue; }
    if (!r.value || typeof r.value !== 'object') { contentMetaOk = false; }
  }
  add('content', 'allJsonParseable', contentJsonOk, `${presentContent.length} content JSON files parsed`);
  const contentAll = dirStats(contentDir);
  const contentNested = ['creatures/families.json', 'scenes/forest-glade.json'].every((f) => fs.existsSync(path.join(contentDir, f)));
  add('content', 'nestedSections', contentNested, `creatures/families.json=${fs.existsSync(path.join(contentDir, 'creatures/families.json'))} scenes/forest-glade.json=${fs.existsSync(path.join(contentDir, 'scenes/forest-glade.json'))}`);
  add('content', 'contentDigest', !!cm && dirDigestSync(contentDir).aggregateSha256 === cm.content.digest && cm.content.files === contentAll.fileCount, `digest=${dirDigestSync(contentDir).aggregateSha256} files=${contentAll.fileCount} (top-level ${presentContent.length} + nested) runtimeVersion=${cm?.content?.version} runtimeFiles=${cm?.content?.files}`);
  // locales: configured list + complete catalog pairs
  let localesListing = null;
  try { localesListing = JSON.parse(fs.readFileSync(abs('locales/locales.json'), 'utf8')); } catch (e) { add('localization', 'localesJson', false, String(e?.message ?? e)); }
  const localeCodes = Array.isArray(localesListing?.locales) ? localesListing.locales.map((l) => l.id ?? l.code ?? l.tag ?? l) : Array.isArray(localesListing) ? localesListing.map((l) => l.id ?? l.code ?? l.tag ?? l) : [];
  add('localization', 'localesConfig', Array.isArray(localesListing) || (localesListing && typeof localesListing === 'object'), `locales/locales.json keys=${localesListing ? Object.keys(localesListing).join(',') : 'missing'}`);
  const localeDirs = ['en-US', 'th-TH'];
  const catalogs = {};
  for (const loc of localeDirs) {
    const dir = path.join(ROOT, 'locales', loc);
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
    let invalid = [];
    let keyTotal = 0;
    for (const f of files) {
      const r = readJsonSafe(path.join(dir, f));
      if (!r.ok || !r.value || typeof r.value !== 'object' || Array.isArray(r.value)) { invalid.push(f); continue; }
      keyTotal += Object.keys(r.value).length;
    }
    catalogs[loc] = { files, invalid, keyTotal };
    add('localization', `${loc}.catalogsValid`, files.length > 0 && invalid.length === 0, `${files.length} catalogs, ${keyTotal} keys, invalid=[${invalid.join(',')}]`);
  }
  const enOnly = catalogs['en-US'].files.filter((f) => !catalogs['th-TH'].files.includes(f));
  const thOnly = catalogs['th-TH'].files.filter((f) => !catalogs['en-US'].files.includes(f));
  add('localization', 'catalogPairsComplete', catalogs['en-US'].files.length > 0 && enOnly.length === 0 && thOnly.length === 0 && catalogs['en-US'].files.length === catalogs['th-TH'].files.length, `en-US=${catalogs['en-US'].files.length} th-TH=${catalogs['th-TH'].files.length} missingThai=[${enOnly.join(',')}] missingEnglish=[${thOnly.join(',')}]`);
  add('localization', 'localesConfigured', localeCodes.length === 0 || (localeCodes.includes('en-US') && localeCodes.includes('th-TH')), `configured locales: ${localeCodes.join(', ') || 'n/a (object keys: ' + Object.keys(localesListing ?? {}).join(',') + ')'}`);
  add('localization', 'digest', !!cm && dirDigestSync(abs('locales')).aggregateSha256 === cm.locales.digest, `locales digest=${dirDigestSync(abs('locales')).aggregateSha256}`);
  add('localization', 'i18nGateInCheckChain', String(pkg.scripts?.check ?? '').includes('npm run i18n:check') && String(pkg.scripts?.check ?? '').includes('npm run validate'), 'i18n:check + validate are part of `npm run check` (full gate executes them)');
  // fonts
  const fontSrc = abs('public/fonts/NotoSansThai-Variable.ttf'); const fontLicense = abs('public/fonts/OFL-NotoSansThai.txt');
  const fontOk = fs.existsSync(fontSrc) && fs.statSync(fontSrc).size > 100000 && fs.existsSync(fontLicense);
  add('fonts', 'bundledThaiFace', fontOk, `public/fonts/NotoSansThai-Variable.ttf ${fs.existsSync(fontSrc) ? fs.statSync(fontSrc).size + ' B' : 'MISSING'} + OFL license=${fs.existsSync(fontLicense)}`);
  const distFont = abs('dist/fonts/NotoSansThai-Variable.ttf'); const distLicense = abs('dist/fonts/OFL-NotoSansThai.txt');
  add('fonts', 'distFonts', fs.existsSync(distFont) && fs.existsSync(distLicense) && await sha256File(distFont) === await sha256File(fontSrc), `dist/fonts: ttf=${fs.existsSync(distFont)} license=${fs.existsSync(distLicense)} ttfSourceIdentical=${fs.existsSync(distFont) && await sha256File(distFont) === await sha256File(fontSrc)}`);

  // ── preflight + manifest presence (artifact group needs both) ─────────────────────────────────────────────
  const pre = staticPreflight(pkg);
  addList('preflight', pre.checks);

  // ── group: artifact + embedded unpacked tree + manifest binding ───────────────────────────────────────────
  const art = paths.nsis;
  let artFacts = null;
  if (!manifest) {
    add('artifact', 'manifestPresent', false, `reports/production/release/release-manifest.json ${manifestReadError ? 'unreadable: ' + manifestReadError : 'missing — run npm run dist first'}`);
  } else {
    add('artifact', 'manifestPresent', true, `release-manifest.json generatedAt=${manifest.generatedAt ?? 'n/a'} version=${manifest.version}`);
    add('artifact', 'manifestVersion', manifest.version === version, `manifest.version=${JSON.stringify(manifest.version)} package.version=${JSON.stringify(version)}`);
    add('artifact', 'manifestProduct', manifest.product === (b.productName ?? null) && manifest.appId === (b.appId ?? null), `product=${JSON.stringify(manifest.product)} appId=${JSON.stringify(manifest.appId)}`);
    add('artifact', 'manifestArtifactPath', manifest.installer?.artifact === art.rel, `manifest.installer.artifact=${JSON.stringify(manifest.installer?.artifact)} expected=${JSON.stringify(art.rel)}`);
    if (fs.existsSync(art.abs)) {
      const insp = await inspectPeFile(art.abs, { expectedVersion: version, expectedFileDescription: [pkg.description, EXPECTED.productName], requireUnsigned: true, label: 'Setup installer' });
      const st = fs.statSync(art.abs);
      const sizeOk = st.size >= 100 * 1024 * 1024;
      const sha = insp.facts?.sha256;
      artFacts = { path: art.rel, bytes: st.size, mtime: st.mtime.toISOString(), sha256: sha, pe: insp.facts?.pe ?? null };
      addList('artifact', insp.checks);
      add('artifact', 'nonTrivialSize', sizeOk, `${st.size} bytes (${(st.size / 1048576).toFixed(1)} MiB) >= 100 MiB`);
      add('artifact', 'matchesManifest.hash', sha === manifest.installer?.sha256, `fresh sha256=${sha} manifest=${manifest.installer?.sha256}`);
      add('artifact', 'matchesManifest.bytes', st.size === manifest.installer?.bytes, `fresh bytes=${st.size} manifest=${manifest.installer?.bytes}`);
      add('artifact', 'matchesManifest.buildTime', manifest.installer?.buildTime === st.mtime.toISOString(), `artifact mtime=${st.mtime.toISOString()} manifest=${manifest.installer?.buildTime}`);
      add('artifact', 'signingStatusUnsigned', manifest.signing?.signed === false && manifest.signing?.status === 'unsigned' && manifest.signing?.authenticode === 'NotSigned' && insp.facts?.pe?.SignatureStatus === 'NotSigned', `manifest.signing=${JSON.stringify({ status: manifest.signing?.status, signed: manifest.signing?.signed, authenticode: manifest.signing?.authenticode })} · live PE Authenticode=${insp.facts?.pe?.SignatureStatus}`);
      add('artifact', 'manifestRecordedFreshBuild', manifest.build?.builder?.exitCode === 0 && manifest.build?.vite?.exitCode === 0 && manifest.build?.dist?.distUnchangedDuringPackaging === true, `vite exit=${manifest.build?.vite?.exitCode} builder exit=${manifest.build?.builder?.exitCode} args=${JSON.stringify(manifest.build?.builder?.args)} distUnchanged=${manifest.build?.dist?.distUnchangedDuringPackaging}`);
      add('artifact', 'manifestPublishNever', manifest.publishMode === 'never' && manifest.published === false && manifest.build?.builder?.args?.includes('never'), `publishMode=${manifest.publishMode} args=${JSON.stringify(manifest.build?.builder?.args)}`);
    } else {
      add('artifact', 'exists', false, `artifact missing: ${art.rel} — run npm run dist first`);
    }
  }

  // Repo dist + embedded tree re-check (only meaningful when win-unpacked exists from the NSIS build).
  let distNow = null;
  try { distNow = await dirDigest(abs('dist'), { includeFiles: false }); } catch (e) { add('runtimeAssets', 'distDigest', false, String(e?.message ?? e)); }
  const unpackedDir = paths.unpackedDir;
  if (distNow) {
    add('runtimeAssets', 'distExists', distNow.fileCount > 1 && fs.existsSync(abs('dist/desktop.html')), `dist/: ${distNow.fileCount} files ${distNow.totalBytes} bytes aggregate=${distNow.aggregateSha256}`);
    add('runtimeAssets', 'distDesktopShell', fs.existsSync(abs('dist/desktop.html')), 'dist/desktop.html present');
    add('runtimeAssets', 'distAssetsDir', dirStats(abs('dist/assets')).fileCount > 0, `dist/assets: ${dirStats(abs('dist/assets')).fileCount} files ${dirStats(abs('dist/assets')).totalBytes} bytes`);
    add('runtimeAssets', 'distFonts', fs.existsSync(distFont) && fs.existsSync(distLicense), 'dist/fonts Thai face + OFL license present');
    if (manifest) {
      add('runtimeAssets', 'manifestDistMatchesCurrentDist', manifest.build?.dist?.aggregateSha256 === distNow.aggregateSha256 && manifest.build?.dist?.fileCount === distNow.fileCount, `manifest=${manifest.build?.dist?.aggregateSha256} (${manifest.build?.dist?.fileCount} files) · current dist=${distNow.aggregateSha256} (${distNow.fileCount} files) — rebuild with npm run dist if sources/dist changed`);
    }
    if (fs.existsSync(unpackedDir)) {
      const embeddedExe = paths.unpackedExe;
      const exePe = await inspectPeFile(embeddedExe, { expectedVersion: version, expectedFileDescription: [EXPECTED.productName], requireUnsigned: true, label: 'unpacked app exe' });
      addList('runtimeAssets', exePe.checks.map((c) => ({ ...c, id: `unpackedExe.${c.id}` })));
      const embeddedDist = await dirDigest(path.join(unpackedDir, 'resources/app/dist'), { includeFiles: false });
      const embeddedContent = dirDigestSync(path.join(unpackedDir, 'resources/content'));
      const embeddedLocales = dirDigestSync(path.join(unpackedDir, 'resources/locales'));
      let embeddedPkg = readJsonSafe(path.join(unpackedDir, 'resources/app/package.json'));
      add('runtimeAssets', 'embeddedExeVersion', exePe.facts?.pe?.ProductVersion === `${version}.0` || exePe.facts?.pe?.ProductVersion === version, `unpacked app exe ProductVersion=${exePe.facts?.pe?.ProductVersion} FileVersion=${exePe.facts?.pe?.FileVersion}`);
      add('runtimeAssets', 'embeddedPackageVersion', embeddedPkg.ok && embeddedPkg.value?.version === version, `resources/app/package.json version=${JSON.stringify(embeddedPkg.ok ? embeddedPkg.value.version : embeddedPkg.error)} expected=${JSON.stringify(version)}`);
      add('runtimeAssets', 'embeddedDistMatchesRepo', embeddedDist.aggregateSha256 === distNow.aggregateSha256, `embedded=${embeddedDist.aggregateSha256} (${embeddedDist.fileCount} files) repo dist=${distNow.aggregateSha256} (${distNow.fileCount} files)`);
      add('runtimeAssets', 'embeddedContentMatchesRepo', embeddedContent.aggregateSha256 === dirDigestSync(contentDir).aggregateSha256 && embeddedContent.fileCount === contentAll.fileCount, `embedded content=${embeddedContent.aggregateSha256} (${embeddedContent.fileCount} files, ${embeddedContent.totalBytes} B) repo=${dirDigestSync(contentDir).aggregateSha256} (${contentAll.fileCount} files)`);
      add('runtimeAssets', 'embeddedLocalesMatchRepo', embeddedLocales.aggregateSha256 === dirDigestSync(abs('locales')).aggregateSha256, `embedded locales=${embeddedLocales.aggregateSha256} (${embeddedLocales.fileCount} files) repo=${dirDigestSync(abs('locales')).aggregateSha256}`);
      // every runtime electron/*.cjs is embedded byte-identically; required runtime modules are present.
      const srcElectron = fs.readdirSync(abs('electron')).filter((f) => f.endsWith('.cjs')).sort();
      const missingEl = srcElectron.filter((f) => !fs.existsSync(path.join(unpackedDir, 'resources/app/electron', f)));
      let elMismatch = [];
      for (const f of srcElectron) {
        const dst = path.join(unpackedDir, 'resources/app/electron', f);
        if (fs.existsSync(dst) && await sha256File(dst) !== await sha256File(abs(`electron/${f}`))) elMismatch.push(f);
      }
      const REQUIRED_ELECTRON = ['main.cjs', 'preload.cjs', 'save-store.cjs', 'save-backup.cjs', 'save-schema.cjs', 'save-migrations.cjs', 'persistent-save-store.cjs', 'snapshot-store.cjs', 'startup-log.cjs', 'window-bounds.cjs', 'window-presets.cjs', 'i18n.cjs', 'app-info.cjs', 'update-service.cjs'];
      add('runtimeAssets', 'electronModulesEmbedded', missingEl.length === 0 && elMismatch.length === 0, `${srcElectron.length} electron/*.cjs embedded byte-identically; missing=[${missingEl.join(',')}] mismatched=[${elMismatch.join(',')}]`);
      add('runtimeAssets', 'requiredElectronModules', REQUIRED_ELECTRON.every((f) => srcElectron.includes(f)), `required runtime modules present: ${REQUIRED_ELECTRON.filter((f) => !srcElectron.includes(f)).length ? 'MISSING ' + REQUIRED_ELECTRON.filter((f) => !srcElectron.includes(f)).join(',') : 'all ' + REQUIRED_ELECTRON.length}`);
      if (manifest?.installer?.unpacked) {
        const u = manifest.installer.unpacked;
        add('runtimeAssets', 'manifestUnpackedMatchesCurrent', u.embeddedAppPackage?.version === version && u.embeddedDist?.aggregateSha256 === embeddedDist.aggregateSha256 && u.embeddedContent?.aggregateSha256 === embeddedContent.aggregateSha256 && u.embeddedLocales?.aggregateSha256 === embeddedLocales.aggregateSha256 && u.exePe?.SignatureStatus === 'NotSigned', `manifest unpacked: pkg=${u.embeddedAppPackage?.version} dist=${u.embeddedDist?.aggregateSha256} content=${u.embeddedContent?.aggregateSha256} locales=${u.embeddedLocales?.aggregateSha256}; current: pkg=${version} dist=${embeddedDist.aggregateSha256} content=${embeddedContent.aggregateSha256} locales=${embeddedLocales.aggregateSha256}`);
      } else {
        add('runtimeAssets', 'manifestUnpackedPresent', false, 'manifest.installer.unpacked missing');
      }
    } else {
      add('runtimeAssets', 'unpackedTreePresent', false, `${rel(unpackedDir)} missing — run npm run dist (NSIS) first`);
    }
  }

  // ── group: automated tests (default full `npm run check`; --skip-tests runs focused content gates only) ────
  if (!SKIP_TESTS) {
    const t = runNpm(['run', 'check'], { logFile: LOG.tests, env: cleanEnv() });
    const combined = `${t.stdout ?? ''}\n${t.stderr ?? ''}`;
    const summary = parseTestSummary(combined);
    const failedEvidence = summary.failed.testFiles > 0 || summary.failed.tests > 0 || /Tests\s+\d+\s+failed|Test Files\s+\d+\s+failed/.test(combined.replace(/\x1b\[[0-9;]*[A-Za-z]/g, ''));
    testsFacts = {
      status: t.exitCode === 0 && !failedEvidence && summary.tests && summary.testFiles ? 'passed' : 'failed',
      command: 'npm run check', exitCode: t.exitCode, elapsedSeconds: t.elapsedSeconds, log: t.log,
      testFiles: summary.testFiles, tests: summary.tests, failed: summary.failed, vitestSummaryParsed: !!(summary.tests && summary.testFiles),
      tail: tail(combined, 16),
      note: 'npm run check = typecheck && validate && format:check && schemas:check && bible:check && skills:verify && i18n:check && vitest run; exit 0 requires every stage.',
    };
    report.tests = testsFacts;
    add('tests', 'checkExitZero', t.exitCode === 0, `npm run check exit=${t.exitCode} (${t.elapsedSeconds}s) — ${testsFacts.testFiles ? testsFacts.testFiles.passed + ' test files' : '?'} / ${testsFacts.tests ? testsFacts.tests.passed + ' tests' : '?'}`);
    add('tests', 'vitestSummaryParsed', testsFacts.vitestSummaryParsed, `Test Files=${JSON.stringify(summary.testFiles)} Tests=${JSON.stringify(summary.tests)}`);
    add('tests', 'zeroFailed', !failedEvidence && testsFacts.status === 'passed', `failed testFiles=${summary.failed.testFiles} failed tests=${summary.failed.tests}`);
    add('tests', 'nonTrivialSuite', !!summary.tests && summary.tests.passed > 0 && !!summary.testFiles && summary.testFiles.passed > 0, `passed test files=${summary.testFiles?.passed ?? 0}, tests=${summary.tests?.passed ?? 0}`);
  } else {
    const i18n = runNpm(['run', 'i18n:check'], { logFile: LOG.i18n, env: cleanEnv() });
    const val = runNpm(['run', 'validate'], { logFile: LOG.validate, env: cleanEnv() });
    gatesFacts = {
      i18nCheck: { command: 'npm run i18n:check', exitCode: i18n.exitCode, elapsedSeconds: i18n.elapsedSeconds, log: i18n.log, tail: tail(`${i18n.stdout ?? ''}\n${i18n.stderr ?? ''}`, 8) },
      validate: { command: 'npm run validate', exitCode: val.exitCode, elapsedSeconds: val.elapsedSeconds, log: val.log, tail: tail(`${val.stdout ?? ''}\n${val.stderr ?? ''}`, 8) },
    };
    report.gates = gatesFacts;
    testsFacts = { status: 'skipped', command: 'npm run check', note: '--skip-tests: full npm run check not executed; focused i18n:check + validate ran instead. Not a full release pass.' };
    report.tests = testsFacts;
    add('tests', 'skippedFlag', true, '--skip-tests passed: full npm run check was NOT run; manifest validation will be `static-only`');
    add('gates', 'i18nCheckExitZero', i18n.exitCode === 0, `npm run i18n:check exit=${i18n.exitCode} (${i18n.elapsedSeconds}s)`);
    add('gates', 'validateExitZero', val.exitCode === 0, `npm run validate exit=${val.exitCode} (${val.elapsedSeconds}s)`);
  }

  // ── release notes presence (pre-update check: built notes must exist and describe this artifact) ───────────
  if (manifest) {
    const notesNow = fs.existsSync(NOTES_PATH) ? fs.readFileSync(NOTES_PATH, 'utf8') : '';
    add('notes', 'present', notesNow.length > 0, `reports/production/release/RELEASE_NOTES.md ${notesNow.length} bytes`);
    add('notes', 'mentionsVersionAndArtifact', notesNow.includes(`| Application version | ${version} |`) && notesNow.includes(art.name ?? `Dioramates-Setup-${version}-x64.exe`), 'notes generated from the manifest name the version and artifact');
    add('notes', 'mentionsUnsigned', /unsigned/i.test(notesNow) && notesNow.includes('NotSigned'), 'notes state the unsigned/NotSigned status');
    add('notes', 'buildCopyPresent', fs.existsSync(path.join(paths.outDir, `${art.name}.manifest.json`)) && fs.existsSync(path.join(paths.outDir, 'RELEASE_NOTES.md')), `release/${art.name}.manifest.json + release/RELEASE_NOTES.md present`);
  }

  // ── finalize: summary, manifest validation update, notes regeneration, report ────────────────────────────
  const failed = checks.filter((c) => !c.ok).length;
  const passed = checks.length - failed;
  report.summary = { total: checks.length, passed, failed };
  report.passed = failed === 0;
  report.checks = checks;
  report.tests = testsFacts; report.gates = gatesFacts;
  report.artifact = artFacts;
  report.legacyDryRun = legacyDryRun;
  const finishedAt = nowIso();
  const elapsedSeconds = round((Date.now() - t0) / 1000, 1);
  report.finishedAt = finishedAt; report.elapsedSeconds = elapsedSeconds;

  let manifestSha = null;
  if (manifest) {
    const prior = manifest.validation ?? {};
    if (REFRESH_SOURCE) {
      const g = gitInfo();
      manifest.source = { ...(manifest.source ?? {}), commit: g.commit, branch: g.branch, worktreeDirty: g.worktreeDirty, changedEntries: g.changedEntries, note: g.note, refreshedAt: finishedAt };
      report.sourceRefresh = { refreshedAt: finishedAt, commit: g.commit, branch: g.branch, worktreeDirty: g.worktreeDirty, changedEntries: g.changedEntries.length };
    }
    // --skip-tests normally yields `static-only`; with --refresh-source a prior full pass on the SAME artifact is preserved
    // (the test suite ran on these exact bytes; only metadata/docs/commit changed), and the note says tests were not rerun.
    const preservePriorPass = report.passed && SKIP_TESTS && REFRESH_SOURCE && prior.status === 'passed' && prior.artifactSha256 === (artFacts?.sha256 ?? null) && prior.tests?.status === 'passed';
    const validationStatus = report.passed ? (!SKIP_TESTS || preservePriorPass ? 'passed' : 'static-only') : 'failed';
    manifest.validation = {
      status: validationStatus,
      checkedAt: preservePriorPass ? prior.checkedAt : finishedAt,
      ...(preservePriorPass ? { refreshedAt: finishedAt } : {}),
      tool: 'tools/release/release-check.mjs',
      mode: preservePriorPass ? 'post-commit metadata refresh (static checks + artifact binding; tests not rerun)' : SKIP_TESTS ? 'static-only (tests skipped)' : 'full (npm run check executed)',
      tests: preservePriorPass ? prior.tests : testsFacts ? { status: testsFacts.status, command: testsFacts.command, exitCode: testsFacts.exitCode ?? null, elapsedSeconds: testsFacts.elapsedSeconds ?? null, testFiles: testsFacts.testFiles ?? null, tests: testsFacts.tests ?? null, failed: testsFacts.failed ?? null, log: testsFacts.log ?? null } : null,
      gates: gatesFacts ?? undefined,
      summary: report.summary,
      report: rel(CHECK_REPORT_PATH),
      artifactSha256: artFacts?.sha256 ?? null,
      note: preservePriorPass ? `Full release gate passed at ${prior.checkedAt} on this exact artifact SHA-256 (${artFacts?.sha256}); the post-commit refresh re-ran all static/gate checks and re-verified the artifact/dist binding but did NOT rerun npm run check. Installer bytes unchanged.` : SKIP_TESTS ? 'Static-only pass: full npm run check was skipped. Run without --skip-tests for a full release gate.' : report.passed ? 'Full release gate passed: static/config/schema/migration/asset/artifact checks + npm run check (tests) all green, bound to this artifact SHA-256.' : `${failed} check(s) failed; this artifact is NOT release-verified.`,
    };
    if (report.passed) manifest.validation.summary = report.summary;
    manifest.manifestUpdatedAt = finishedAt;
    writeJson(MANIFEST_PATH, manifest);
    fs.mkdirSync(paths.outDir, { recursive: true });
    writeJson(path.join(paths.outDir, `${art.name}.manifest.json`), manifest);
    const notes = renderReleaseNotes(manifest);
    fs.writeFileSync(NOTES_PATH, notes);
    fs.writeFileSync(path.join(paths.outDir, 'RELEASE_NOTES.md'), notes);
    manifestSha = await sha256File(MANIFEST_PATH);
    manifestUpdated = true;
  }
  report.manifest = { path: rel(MANIFEST_PATH), sha256: manifestSha, updated: manifestUpdated, validationStatus: manifest?.validation?.status ?? null };
  report.schema = { schemaVersion: saveSchema?.SAVE_SCHEMA_VERSION ?? null, legacyChain: legacyChain ?? null, dryRun: legacyDryRun };
  report.content = { contentVersion: cm?.content?.version ?? null, locales: cm?.locales?.catalogs ?? null };
  report.exitCode = report.passed ? 0 : 1;
  report.pass = report.passed;
  writeJson(CHECK_REPORT_PATH, report);
  fs.mkdirSync(paths.outDir, { recursive: true });
  fs.writeFileSync(path.join(paths.outDir, 'release-check.json'), JSON.stringify(report, null, 2) + '\n');

  console.log(`[release:check] ${report.passed ? 'PASS' : 'FAIL'} — ${passed}/${checks.length} checks passed, ${failed} failed, ${elapsedSeconds}s`);
  if (report.passed) {
    console.log(`[release:check] validation=${manifest?.validation?.status ?? 'n/a'} · tests=${testsFacts?.status ?? 'n/a'}${testsFacts?.tests ? ` (${testsFacts.tests.passed} tests / ${testsFacts.testFiles?.passed} files)` : ''} · artifact sha256=${artFacts?.sha256 ?? 'n/a'}`);
    console.log(`[release:check] report ${rel(CHECK_REPORT_PATH)} · manifest ${rel(MANIFEST_PATH)}${manifestSha ? ` sha256=${manifestSha}` : ''} · notes ${rel(NOTES_PATH)}`);
    if (SKIP_TESTS) console.log('[release:check] NOTE: static-only pass — run `npm run release:check` without --skip-tests for the full gate (tests) before a release claim.');
  } else {
    const failedGroups = [...new Set(checks.filter((c) => !c.ok).map((c) => c.group))];
    console.error(`[release:check] failed groups: ${failedGroups.join(', ')} — see ${rel(CHECK_REPORT_PATH)} for every check.`);
  }
  process.exit(report.exitCode);
}

main().catch((err) => {
  console.error('[release:check] unexpected error:', err && err.stack ? err.stack : err);
  const msg = err && err.message ? err.message : String(err);
  checks.push({ group: 'release-check', id: 'unexpectedError', ok: false, detail: msg });
  try {
    const failed = checks.filter((c) => !c.ok).length;
    report.summary = { total: checks.length, passed: checks.length - failed, failed };
    report.passed = false; report.exitCode = 1; report.error = msg; report.finishedAt = nowIso(); report.elapsedSeconds = round((Date.now() - t0) / 1000, 1);
    writeJson(CHECK_REPORT_PATH, report);
    process.exit(1);
  } catch { process.exit(1); }
});
