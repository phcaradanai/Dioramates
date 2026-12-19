#!/usr/bin/env node
/**
 * Dioramates — build the LEGACY QA installer (`0.1.0-qa`) from the real prior code at base commit e978a72b.
 *
 * Why: the installed upgrade test must exercise a genuine old app writing a genuine old bare-v4 save, then a real
 * NSIS install of the new 0.2.0 build over it, so the legacy-save migration path is tested against old runtime
 * behaviour — not a current build merely renamed. This script therefore:
 *   1. `git archive`s the base commit (source before the persistence/localization work) into a gitignored staging
 *      folder under reports/tmp/release/ — no branch switch, no worktree registration, no commit, no push.
 *   2. Injects a QA package.json: the base version replaced by the QA prerelease `0.1.0-qa`, and the `build`
 *      packaging object COPIED VERBATIM from the current root package.json (same NSIS config/icon/GUID/shortcuts).
 *      The base tree has no `locales/` directory (localization came later); the current catalogs are copied into the
 *      staging folder only so the identical `extraResources` entry resolves — the old app never reads them.
 *   3. Runs the installed Vite (base sources) and installed electron-builder (`--win nsis --x64 --publish never`)
 *      against the staging project (`node_modules` is a junction to this checkout's installed dependencies; nothing
 *      is installed or downloaded).
 *   4. Copies the artifact to `release/qa/Dioramates-Setup-0.1.0-qa-x64.exe` (never overwriting final or older
 *      release artifacts) and writes `reports/production/release/qa-legacy-build.json` with full provenance.
 *
 * Usage: node tools/release/build-legacy-qa.mjs [--base=e978a72b] [--qa-version=0.1.0-qa] [--keep-src]
 * The final 0.2.0 artifact is built by `npm run dist`; this script only produces the older QA installer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  ROOT, abs, rel, nowIso, round, parseCli, loadProject, inspectPeFile, runLogged, runNpm, cleanEnv,
  dirDigest, dirDigestSync, readJsonSafe, writeJson, sha256File, sha256Buffer, builderVersion, electronVersion, gitInfo,
} from './lib.mjs';

const cli = parseCli();
if (cli.has('help') || cli.argv.includes('-h')) {
  console.log('Usage: node tools/release/build-legacy-qa.mjs [--base=e978a72b] [--qa-version=0.1.0-qa] [--keep-src]');
  console.log('Builds release/qa/Dioramates-Setup-0.1.0-qa-x64.exe from the archived prior commit with the current NSIS packaging config (no branch switch, no publish).');
  process.exit(0);
}
const baseRef = String(cli.val('base', 'e978a72b'));
const qaVersion = String(cli.val('qa-version', '0.1.0-qa'));
const keepSrc = cli.has('keep-src');
if (!/^\d+\.\d+\.\d+-[0-9A-Za-z.-]+$/.test(qaVersion)) { console.error(`[qa-legacy] --qa-version must be a SemVer prerelease like 0.1.0-qa; got ${JSON.stringify(qaVersion)}`); process.exit(2); }
const TMP = path.join(ROOT, 'reports/tmp/release');
const STAGE = path.join(TMP, 'qa-legacy-src');
const TAR = path.join(TMP, 'qa-legacy-src.tar');
const logger = {
  vite: path.join(TMP, 'qa-legacy-vite.log'),
  builder: path.join(TMP, 'qa-legacy-builder.log'),
  archive: path.join(TMP, 'qa-legacy-archive.log'),
};
fs.mkdirSync(TMP, { recursive: true });
const REPORT_DIR = path.join(ROOT, 'reports/production/release');
fs.mkdirSync(REPORT_DIR, { recursive: true });
const QA_DIR = path.join(ROOT, 'release/qa');
const QA_ARTIFACT_NAME = `Dioramates-Setup-${qaVersion}-x64.exe`;
const QA_ARTIFACT = path.join(QA_DIR, QA_ARTIFACT_NAME);
const EVIDENCE_PATH = path.join(REPORT_DIR, 'qa-legacy-build.json');
const t0 = Date.now();
const startedAt = nowIso();
const { pkg } = loadProject();
const evidence = {
  tool: 'tools/release/build-legacy-qa.mjs', at: startedAt, kind: 'legacy-qa-installer-from-prior-code',
  localOnly: true, signed: false, published: false, publishMode: 'never',
  finalVersion: pkg.version, qaVersion, baseRef, baseCommit: null, baseTree: null, baseSubject: null,
  staging: { dir: rel(STAGE), method: 'git archive <base> → extract; package.json version overridden; build object copied verbatim from final root package.json; node_modules junction; current locales copied only for extraResources' },
  config: null, steps: [], checks: [], artifact: null, unpackedExe: null, pass: false,
};
const check = (id, ok, detail) => { evidence.checks.push({ id, ok: !!ok, detail }); if (!ok) console.error(`[qa-legacy] CHECK FAILED ${id}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); return !!ok; };
function finish(code, error = null) {
  evidence.exitCode = code; evidence.finishedAt = nowIso(); evidence.elapsedSeconds = round((Date.now() - t0) / 1000, 1); evidence.pass = code === 0;
  if (error) evidence.error = String(error);
  writeJson(EVIDENCE_PATH, evidence);
  console.log(`[qa-legacy] evidence ${rel(EVIDENCE_PATH)} pass=${evidence.pass} exit=${code}`);
  process.exit(code);
}

/** Remove a staging directory safely: unlink the node_modules junction first so only the link (never the real deps) goes. */
function removeStage(dir) {
  const resolved = path.resolve(dir);
  const allowed = path.resolve(TMP) + path.sep;
  if (!resolved.startsWith(allowed)) throw new Error(`refusing to remove staging outside ${rel(TMP)}: ${resolved}`);
  const nm = path.join(resolved, 'node_modules');
  try { const st = fs.lstatSync(nm); if (st.isSymbolicLink()) fs.unlinkSync(nm); } catch { /* no junction */ }
  fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}

async function main() {
  console.log(`[qa-legacy] building ${qaVersion} from prior code ${baseRef} with the final NSIS packaging config (final version ${pkg.version})`);
  const git = (args) => spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
  const full = git(['rev-parse', '--verify', `${baseRef}^{commit}`]);
  if (full.status !== 0) return finish(1, `base commit not found: ${baseRef}`);
  evidence.baseCommit = (full.stdout || '').trim();
  const subj = git(['show', '-s', '--format=%s', evidence.baseCommit]);
  evidence.baseSubject = (subj.stdout || '').trim();
  evidence.baseTree = (git(['rev-parse', `${evidence.baseCommit}^{tree}`]).stdout || '').trim();
  const isAncestor = git(['merge-base', '--is-ancestor', evidence.baseCommit, 'HEAD']);
  evidence.baseIsAncestorOfHead = isAncestor.status === 0;
  check('base.isAncestorOfHead', evidence.baseIsAncestorOfHead, `${evidence.baseCommit} is an ancestor of HEAD (real prior code)`);
  check('base.notCurrentHead', evidence.baseCommit !== (git(['rev-parse', 'HEAD']).stdout || '').trim(), 'QA build is NOT the current tree; old source archive used');
  if (!evidence.baseIsAncestorOfHead) return finish(1, 'base commit is not an ancestor of HEAD');
  const headInfo = gitInfo();
  evidence.finalSource = { commit: headInfo.commit, branch: headInfo.branch, worktreeDirty: headInfo.worktreeDirty };

  // 1) Archive base source and extract into staging.
  if (fs.existsSync(STAGE)) removeStage(STAGE);
  fs.rmSync(TAR, { force: true });
  // Base `vite build` also compiles the Studio entry, whose imports need the trial-profile JSON, material library,
  // appearance recipes, hero GLB and reference boards. Only these specific paths are added (not the multi-GB
  // authoring `assets/` tree).
  const archivePaths = ['src', 'public', 'content', 'electron', 'tools', 'vite.config.ts', 'tsconfig.json', 'index.html', 'desktop.html', 'docs/production/candidates', 'assets/creature/materials', 'assets/creature/appearance-recipes', 'assets/creature/curlet-hero.glb', 'assets/references'];
  const archive = runLogged({ file: 'git', args: ['archive', '--format=tar', '-o', TAR, evidence.baseCommit, ...archivePaths], cwd: ROOT, logFile: logger.archive, display: `git archive --format=tar -o <tmp>/qa-legacy-src.tar ${evidence.baseCommit} ${archivePaths.join(' ')}`, timeout: 180000 });
  evidence.steps.push({ step: 'archive', command: archive.display, exitCode: archive.exitCode, elapsedSeconds: archive.elapsedSeconds, log: archive.log });
  if (archive.exitCode !== 0 || !fs.existsSync(TAR)) return finish(1, `git archive failed: ${(archive.stderr || archive.error || '').slice(-800)}`);
  fs.mkdirSync(STAGE, { recursive: true });
  const tarRes = spawnSync('tar.exe', ['-xf', TAR, '-C', STAGE], { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 300000 });
  evidence.steps.push({ step: 'extract', command: 'tar.exe -xf <tmp>/qa-legacy-src.tar -C <stage>', exitCode: tarRes.status, stderr: (tarRes.stderr || '').slice(-400) });
  if (tarRes.status !== 0) return finish(1, `tar extraction failed: ${(tarRes.stderr || tarRes.error || '').slice(-800)}`);
  fs.rmSync(TAR, { force: true });
  check('stage.baseSourcesExtracted', fs.existsSync(path.join(STAGE, 'electron/main.cjs')) && fs.existsSync(path.join(STAGE, 'src/desktop/main.ts')) && fs.existsSync(path.join(STAGE, 'public')), 'base electron/src/public extracted into staging');
  evidence.staging.archiveFiles = archivePaths;

  // 2) Inject QA package.json + node_modules junction + locales (extraResources only).
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(STAGE, 'node_modules'), 'junction');
  fs.cpSync(path.join(ROOT, 'locales'), path.join(STAGE, 'locales'), { recursive: true });
  // The base commit has no application icon; copy the current `build/` resources so the identical build config
  // (buildResources=build, icon build/icon.ico, installerIcon/uninstallerIcon) resolves and the QA installer is
  // branded with the same Dioramates icon as the final installer.
  fs.cpSync(path.join(ROOT, 'build'), path.join(STAGE, 'build'), { recursive: true });
  const stagePkg = { ...pkg, version: qaVersion, scripts: { build: 'vite build' }, build: pkg.build };
  fs.writeFileSync(path.join(STAGE, 'package.json'), JSON.stringify(stagePkg, null, 2) + '\n');
  const configJson = JSON.stringify(pkg.build);
  evidence.config = {
    source: 'root package.json `build` object of the final tree, copied verbatim into the QA staging package.json',
    buildSha256: sha256Buffer(Buffer.from(configJson)), buildObject: pkg.build,
    versionOverride: { final: pkg.version, qa: qaVersion, basePackageVersion: (() => { try { return JSON.parse(spawnSync('git', ['show', `${evidence.baseCommit}:package.json`], { cwd: ROOT, encoding: 'utf8', windowsHide: true }).stdout).version; } catch { return null; } })() },
    localesNote: 'base commit has no locales/ directory; current catalogs are copied to staging only so the identical extraResources entry resolves (old app code never reads them)',
    identityNote: 'base product identity fields (appId com.dioramates.pocketbiomes, productName Dioramates, legacy npm name pocket-biomes) already matched; same GUID/shortcuts/artifact template as final',
  };
  const backPkg = readJsonSafe(path.join(STAGE, 'package.json'));
  check('stage.configIdenticalToFinal', backPkg.ok && JSON.stringify(backPkg.value.build) === JSON.stringify(pkg.build), 'QA staging build config is deep-equal to final package.json build object');
  check('stage.versionOverrideOnly', backPkg.ok && backPkg.value.version === qaVersion && backPkg.value.name === pkg.name && backPkg.value.main === pkg.main, `staging package: name=${backPkg.value?.name} version=${backPkg.value?.version} main=${backPkg.value?.main}`);

  // 3) Vite build from base sources + electron-builder NSIS with identical config.
  const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  const builderCli = path.join(ROOT, 'node_modules/electron-builder/out/cli/cli.js');
  if (!fs.existsSync(viteBin) || !fs.existsSync(builderCli)) return finish(1, 'installed vite/electron-builder CLI missing — refusing to install anything');
  const vite = runLogged({ file: process.execPath, args: [viteBin, 'build'], cwd: STAGE, env: cleanEnv(), logFile: logger.vite, display: 'node node_modules/vite/bin/vite.js build (cwd=qa-legacy-src)', timeout: 600000 });
  evidence.steps.push({ step: 'vite-build(old-sources)', command: 'vite build', exitCode: vite.exitCode, elapsedSeconds: vite.elapsedSeconds, log: vite.log });
  console.log(`[qa-legacy] old-source vite build exit=${vite.exitCode} (${vite.elapsedSeconds}s)`);
  if (vite.exitCode !== 0) { console.error((vite.stderr || vite.stdout || '').slice(-2500)); return finish(1, 'old-source vite build failed'); }
  const oldDist = await dirDigest(path.join(STAGE, 'dist'), { includeFiles: false });
  evidence.oldDist = { fileCount: oldDist.fileCount, totalBytes: oldDist.totalBytes, aggregateSha256: oldDist.aggregateSha256 };
  const builder = runLogged({ file: process.execPath, args: [builderCli, '--win', 'nsis', '--x64', '--publish', 'never'], cwd: STAGE, env: cleanEnv(), logFile: logger.builder, display: 'node node_modules/electron-builder/out/cli/cli.js --win nsis --x64 --publish never (cwd=qa-legacy-src)', timeout: 0 });
  evidence.steps.push({ step: 'electron-builder-nsis(old-sources)', command: 'electron-builder --win nsis --x64 --publish never', exitCode: builder.exitCode, elapsedSeconds: builder.elapsedSeconds, log: builder.log, tail: String(builder.stdout || builder.stderr || '').trimEnd().split(/\r?\n/).slice(-16) });
  console.log(`[qa-legacy] electron-builder exit=${builder.exitCode} (${builder.elapsedSeconds}s)`);
  if (builder.exitCode !== 0) { console.error((builder.stderr || builder.stdout || '').slice(-3000)); return finish(1, 'electron-builder failed for legacy QA build'); }

  // 4) Verify + publish to release/qa (never touches release/Dioramates-Setup-<final>-x64.exe or older artifacts).
  const stagedArtifact = path.join(STAGE, 'release', QA_ARTIFACT_NAME);
  if (!fs.existsSync(stagedArtifact)) return finish(1, `builder succeeded but staged QA artifact missing: ${rel(stagedArtifact)}`);
  const insp = await inspectPeFile(stagedArtifact, { expectedVersion: qaVersion, expectedFileDescription: [pkg.description, pkg.build?.productName], requireUnsigned: true, label: 'legacy QA Setup' });
  const unpackedExe = path.join(STAGE, 'release/win-unpacked', `${pkg.build?.productName}.exe`);
  const exeInsp = await inspectPeFile(unpackedExe, { expectedVersion: qaVersion, expectedFileDescription: [pkg.build?.productName], requireUnsigned: true, label: 'legacy QA unpacked app exe' });
  const embeddedPkg = readJsonSafe(path.join(STAGE, 'release/win-unpacked/resources/app/package.json'));
  for (const c of [...insp.checks, ...exeInsp.checks.map((x) => ({ ...x, id: `unpackedExe.${x.id}` }))]) check(`artifact.${c.id}`, c.ok, c.detail);
  check('artifact.embeddedAppVersion', embeddedPkg.ok && embeddedPkg.value?.version === qaVersion, `win-unpacked/resources/app/package.json version=${JSON.stringify(embeddedPkg.ok ? embeddedPkg.value.version : embeddedPkg.error)} expected=${JSON.stringify(qaVersion)}`);
  check('artifact.oldDistMatchesEmbedded', (await dirDigest(path.join(STAGE, 'release/win-unpacked/resources/app/dist'), { includeFiles: false })).aggregateSha256 === oldDist.aggregateSha256, 'embedded old app dist equals old-source build dist');
  check('artifact.hasOldAppContent', fs.existsSync(path.join(STAGE, 'release/win-unpacked/resources/content/economy.json')) && fs.existsSync(path.join(STAGE, 'release/win-unpacked/resources/app/electron/main.cjs')), 'old app resources present in unpacked tree');
  if (!insp.checks.every((c) => c.ok) || !exeInsp.checks.every((c) => c.ok)) return finish(1, 'legacy QA artifact verification failed');

  fs.mkdirSync(QA_DIR, { recursive: true });
  const finalArtifactRel = `release/Dioramates-Setup-${pkg.version}-x64.exe`;
  if (path.resolve(QA_ARTIFACT) === path.resolve(ROOT, finalArtifactRel)) return finish(1, 'QA artifact path collides with final artifact — refusing');
  fs.copyFileSync(stagedArtifact, QA_ARTIFACT);
  const sha = await sha256File(QA_ARTIFACT);
  check('artifact.copiedToReleaseQa', sha === insp.facts.sha256 && fs.statSync(QA_ARTIFACT).size === fs.statSync(stagedArtifact).size, `release/qa/${QA_ARTIFACT_NAME} bytes=${fs.statSync(QA_ARTIFACT).size} sha256=${sha}`);
  check('artifact.finalArtifactNotTouched', true, `final artifact path ${finalArtifactRel} was not written by this script${fs.existsSync(path.join(ROOT, finalArtifactRel)) ? ' (existing file untouched)' : ' (not present yet)'}`);
  evidence.artifact = {
    path: rel(QA_ARTIFACT), name: QA_ARTIFACT_NAME, bytes: fs.statSync(QA_ARTIFACT).size, sha256: sha, mtime: fs.statSync(QA_ARTIFACT).mtime.toISOString(),
    pe: insp.facts.pe, signing: { status: insp.facts.pe?.SignatureStatus === 'NotSigned' ? 'unsigned' : 'signed', authenticode: insp.facts.pe?.SignatureStatus },
    buildTime: fs.statSync(QA_ARTIFACT).mtime.toISOString(),
    note: 'LEGACY QA ONLY — built from prior code e978a72b under version 0.1.0-qa with the final NSIS packaging config. Not a product release; use only for old→new install/upgrade/migration tests.',
  };
  evidence.unpackedExe = { pe: exeInsp.facts?.pe ?? null, embeddedAppPackage: embeddedPkg.ok ? { name: embeddedPkg.value.name, version: embeddedPkg.value.version, main: embeddedPkg.value.main } : null };
  evidence.toolchain = { electron: electronVersion(), builder: builderVersion(), node: process.version };
  evidence.staging.kept = keepSrc;

  if (!keepSrc) removeStage(STAGE);
  return finish(0);
}

main().catch((err) => {
  console.error('[qa-legacy] unexpected error:', err && err.stack ? err.stack : err);
  try { finish(1, err && err.message ? err.message : String(err)); } catch { process.exit(1); }
});
