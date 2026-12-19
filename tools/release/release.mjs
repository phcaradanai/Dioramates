#!/usr/bin/env node
/**
 * Dioramates — production packaging pipeline for `npm run dist` (local-only; never signs, publishes or uploads).
 *
 *   npm run dist                          # default: NSIS Setup (x64) + manifest, notes, build evidence
 *   node tools/release/release.mjs --target=portable   # legacy portable exe only (writes tmp evidence, not the manifest)
 *
 * What it does, in order:
 *   1. Static preflight (version/config/icon/tooling present) — fast; the full gate is `npm run release:check`.
 *   2. Runs `npm run build` (Vite production dist) and records the dist tree digest immediately before packaging.
 *   3. Runs the already-installed electron-builder (`--win nsis --x64 --publish never`) with ELECTRON_RUN_AS_NODE
 *      removed. No npm/npx installs, no downloads initiated by this script; the builder cache is used as-is.
 *   4. Verifies the fresh artifact: exists, non-empty, PE product/version metadata, NotSigned, embedded
 *      release/win-unpacked app package + resources, and that dist/ did not change while the builder ran.
 *   5. Writes `reports/production/release/release-manifest.json` + `RELEASE_NOTES.md` (copies next to the artifact
 *      under release/) and `build-evidence.json`; `validation.status` is `pending` until `npm run release:check`
 *      runs against this exact artifact hash and updates the manifest.
 *
 * Exit code 0 only when every packaging/build assertion passed. Older artifacts in release/ are never deleted.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT, EXPECTED, abs, rel, nowIso, round, parseCli, loadProject, staticPreflight, artifactPaths,
  dirDigest, dirStats, inspectPeFile, runLogged, runNpm, cleanEnv, gitInfo, electronVersion, builderVersion,
  contentMeta, schemaInfo, writeJson, readJsonSafe, sha256File, dirDigestSync,
} from './lib.mjs';
import { renderReleaseNotes, releaseTitle } from './notes.mjs';

const cli = parseCli();
if (cli.has('help') || cli.argv.includes('-h')) {
  console.log('Usage: node tools/release/release.mjs [--target=nsis|portable] [--log-dir=reports/tmp/release]');
  console.log('Builds dist with Vite, packages with the installed electron-builder (--publish never), verifies the artifact and writes release evidence.');
  process.exit(0);
}
const target = String(cli.val('target', 'nsis'));
if (!['nsis', 'portable'].includes(target)) { console.error(`[release] unknown --target=${target} (expected nsis|portable)`); process.exit(2); }
const logDir = abs(cli.val('log-dir', 'reports/tmp/release'));
const REPORT_DIR = path.join(ROOT, 'reports/production/release');
const RELEASE_TMP = path.join(ROOT, 'reports/tmp/release');
fs.mkdirSync(logDir, { recursive: true });
fs.mkdirSync(REPORT_DIR, { recursive: true });
fs.mkdirSync(RELEASE_TMP, { recursive: true });

const { pkg } = loadProject();
const paths = artifactPaths(pkg);
const version = pkg.version;
const targetInfo = target === 'nsis'
  ? { artifact: paths.nsis, cliArgs: ['--win', 'nsis', '--x64', '--publish', 'never'], kind: 'nsis' }
  : { artifact: paths.portable, cliArgs: ['--win', 'portable', '--x64', '--publish', 'never'], kind: 'portable' };
const builderCli = path.join(ROOT, 'node_modules/electron-builder/out/cli/cli.js');
const RUN_TAG = target === 'nsis' ? 'nsis' : 'portable';
const LOG = {
  build: path.join(logDir, `dist-${RUN_TAG}-build.log`),
  builder: path.join(logDir, `dist-${RUN_TAG}-electron-builder.log`),
  preflight: path.join(logDir, `dist-${RUN_TAG}-preflight.log`),
};
const MANIFEST_PATH = path.join(REPORT_DIR, 'release-manifest.json');
const NOTES_PATH = path.join(REPORT_DIR, 'RELEASE_NOTES.md');
const BUILD_EVIDENCE_PATH = path.join(REPORT_DIR, 'build-evidence.json');
const isNsis = target === 'nsis';
const evidencePath = isNsis ? BUILD_EVIDENCE_PATH : path.join(RELEASE_TMP, 'portable-build-evidence.json');

const startedAt = nowIso();
const t0 = Date.now();
const evidence = {
  tool: 'tools/release/release.mjs', command: isNsis ? 'npm run dist' : 'node tools/release/release.mjs --target=portable',
  at: startedAt, target, version, product: pkg.build?.productName ?? null, appId: pkg.build?.appId ?? null,
  localOnly: true, signed: false, published: false, publishMode: 'never',
  preflight: null, build: null, package: null, artifact: null, unpacked: null, checks: [], pass: false, exitCode: null,
};
const check = (id, ok, detail) => { evidence.checks.push({ id, ok: !!ok, detail }); if (!ok) console.error(`[release] CHECK FAILED ${id}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); return !!ok; };
function finish(code, error = null) {
  evidence.exitCode = code; evidence.finishedAt = nowIso(); evidence.elapsedSeconds = round((Date.now() - t0) / 1000, 1); evidence.pass = code === 0;
  if (error) evidence.error = String(error);
  writeJson(evidencePath, evidence);
  console.log(`[release] evidence ${rel(evidencePath)} (pass=${evidence.pass}, exit=${code})`);
  process.exit(code);
}

function builderTail(text, lines = 14) {
  return String(text || '').trimEnd().split(/\r?\n/).slice(-lines);
}

async function main() {
  console.log(`[release] Dioramates ${version} — target=${target} x64 — local unsigned candidate (no sign/publish/upload)`);
  console.log(`[release] artifact ${targetInfo.artifact.rel}`);

  // 1) Static preflight (fast). The full gate is `npm run release:check`.
  const pre = staticPreflight(pkg);
  const iconCheck = runLogged({ file: process.execPath, args: [path.join(ROOT, 'tools/release/make-icon.mjs'), '--check'], logFile: LOG.preflight, display: 'node tools/release/make-icon.mjs --check' });
  pre.checks.push({ id: 'icon.freshFromSvg', ok: iconCheck.exitCode === 0, detail: `make-icon --check exit=${iconCheck.exitCode}` });
  evidence.preflight = { ok: pre.checks.every((c) => c.ok), checks: pre.checks, log: rel(LOG.preflight) };
  evidence.checks.push(...pre.checks.map((c) => ({ ...c, group: 'preflight' })));
  if (!pre.checks.every((c) => c.ok)) {
    for (const c of pre.checks.filter((x) => !x.ok)) console.error(`[release] preflight failed: ${c.id} — ${c.detail}`);
    return finish(1, 'static preflight failed');
  }
  console.log(`[release] preflight ok (${pre.checks.length} checks)`);
  if (!fs.existsSync(builderCli)) return finish(1, `installed electron-builder CLI missing at ${rel(builderCli)}; refusing to install or download anything`);
  if (!fs.existsSync(targetInfo.artifact.abs) && target === 'portable') console.log('[release] note: legacy portable exe will be (re)built by this run');

  // 2) Vite production build.
  const distBefore = fs.existsSync(path.join(ROOT, 'dist')) ? await dirDigest(path.join(ROOT, 'dist'), { includeFiles: false }) : null;
  const buildStartMs = Date.now();
  const build = runNpm(['run', 'build'], { logFile: LOG.build, env: cleanEnv() });
  evidence.build = { command: 'npm run build', exitCode: build.exitCode, startedAt: build.startedAt, elapsedSeconds: build.elapsedSeconds, log: rel(LOG.build), previousDist: distBefore ? { fileCount: distBefore.fileCount, totalBytes: distBefore.totalBytes, aggregateSha256: distBefore.aggregateSha256 } : null };
  console.log(`[release] npm run build exit=${build.exitCode} (${build.elapsedSeconds}s)`);
  if (build.exitCode !== 0) { console.error(builderTail(build.stderr || build.stdout || build.error || '', 30).join('\n')); return finish(1, 'vite build failed'); }

  // 3) electron-builder — already-installed CLI, cache as-is, publish never.
  const distAfterBuild = await dirDigest(path.join(ROOT, 'dist'), { includeFiles: true });
  writeJson(path.join(RELEASE_TMP, `dist-provenance-${RUN_TAG}.json`), distAfterBuild);
  const distSummary = { fileCount: distAfterBuild.fileCount, totalBytes: distAfterBuild.totalBytes, aggregateSha256: distAfterBuild.aggregateSha256, hashMethod: distAfterBuild.hashMethod };
  console.log(`[release] dist/ ${distSummary.fileCount} files ${distSummary.totalBytes} bytes aggregateSha256=${distSummary.aggregateSha256}`);
  const builder = runLogged({ file: process.execPath, args: [builderCli, ...targetInfo.cliArgs], env: cleanEnv(), logFile: LOG.builder, display: `node node_modules/electron-builder/out/cli/cli.js ${targetInfo.cliArgs.join(' ')}` });
  evidence.package = { tool: 'electron-builder', version: builderVersion(), args: targetInfo.cliArgs, exitCode: builder.exitCode, startedAt: builder.startedAt, elapsedSeconds: builder.elapsedSeconds, log: rel(LOG.builder), tail: builderTail(builder.stdout || builder.stderr || '', 16) };
  console.log(`[release] electron-builder exit=${builder.exitCode} (${builder.elapsedSeconds}s)`);
  if (builder.exitCode !== 0) { console.error(builderTail(builder.stderr || builder.stdout || builder.error || '', 30).join('\n')); return finish(1, 'electron-builder failed'); }
  evidence.buildFinishedAt = nowIso();

  // 4) Artifact + dist invariance + unpacked evidence.
  const distAfter = await dirDigest(path.join(ROOT, 'dist'), { includeFiles: false });
  const distUnchanged = distAfter.aggregateSha256 === distAfterBuild.aggregateSha256;
  evidence.checks.push({ id: 'dist.unchangedDuringPackaging', group: 'build', ok: distUnchanged, detail: `before=${distAfterBuild.aggregateSha256} after=${distAfter.aggregateSha256}` });
  if (!distUnchanged) return finish(1, 'dist/ changed while electron-builder was running; artifact is not attested as built from the recorded dist');
  const art = targetInfo.artifact;
  if (!fs.existsSync(art.abs)) return finish(1, `builder succeeded but expected artifact is missing: ${art.rel}`);
  const st = fs.statSync(art.abs);
  const fresh = st.mtimeMs >= buildStartMs - 3000;
  const minBytes = 100 * 1024 * 1024;
  const pe = await inspectPeFile(art.abs, {
    expectedVersion: version,
    expectedFileDescription: target === 'nsis' ? [pkg.description, EXPECTED.productName] : [EXPECTED.productName, pkg.description],
    requireUnsigned: true, label: `${target} artifact`,
  });
  const artChecks = [
    { id: 'artifact.fresh', ok: fresh, detail: `mtime=${st.mtime.toISOString()} >= buildStart-3s (${new Date(buildStartMs - 3000).toISOString()})` },
    { id: 'artifact.nonTrivialSize', ok: st.size >= minBytes, detail: `${st.size} bytes >= ${minBytes}` },
    ...pe.checks,
  ];
  evidence.checks.push(...artChecks.map((c) => ({ ...c, group: 'artifact' })));
  evidence.artifact = { path: art.rel, bytes: st.size, mtime: st.mtime.toISOString(), fresh, sha256: pe.facts?.sha256 ?? null, pe: pe.facts?.pe ?? null };
  console.log(`[release] artifact ${art.rel} bytes=${st.size} sha256=${evidence.artifact.sha256} fresh=${fresh} PE.ProductName=${pe.facts?.pe?.ProductName ?? '?'} PE.ProductVersion=${pe.facts?.pe?.ProductVersion ?? '?'} PE.FileVersion=${pe.facts?.pe?.FileVersion ?? '?'} Sig=${pe.facts?.pe?.SignatureStatus ?? '?'}`);
  if (!artChecks.every((c) => c.ok)) return finish(1, 'artifact verification failed');

  let unpacked = null;
  if (target === 'nsis') {
    // The sibling release/win-unpacked tree is what electron-builder packed; verify it against repo sources.
    const exePath = paths.unpackedExe;
    const exePe = await inspectPeFile(exePath, { expectedVersion: version, expectedFileDescription: [EXPECTED.productName], requireUnsigned: true, label: 'unpacked app exe' });
    const pkgPath = path.join(paths.unpackedDir, 'resources/app/package.json');
    const embeddedPkg = readJsonSafe(pkgPath);
    const embeddedDist = await dirDigest(path.join(paths.unpackedDir, 'resources/app/dist'), { includeFiles: false });
    const embeddedContent = await dirDigest(path.join(paths.unpackedDir, 'resources/content'), { includeFiles: false });
    const embeddedLocales = await dirDigest(path.join(paths.unpackedDir, 'resources/locales'), { includeFiles: false });
    const repoContent = dirDigestOf(path.join(ROOT, 'content'));
    const repoLocales = dirDigestOf(path.join(ROOT, 'locales'));
    const unpackedChecks = [
      ...exePe.checks,
      { id: 'embedded.packageVersion', ok: embeddedPkg.ok && embeddedPkg.value?.version === version, detail: `resources/app/package.json version=${JSON.stringify(embeddedPkg.ok ? embeddedPkg.value.version : embeddedPkg.error)} expected=${JSON.stringify(version)}` },
      { id: 'embedded.distMatchesRepoDist', ok: embeddedDist.aggregateSha256 === distSummary.aggregateSha256, detail: `embedded=${embeddedDist.aggregateSha256} repo=${distSummary.aggregateSha256}` },
      { id: 'embedded.contentMatchesRepo', ok: embeddedContent.aggregateSha256 === repoContent.aggregateSha256 && embeddedContent.fileCount > 0, detail: `embedded=${embeddedContent.aggregateSha256} (${embeddedContent.fileCount} files) repo=${repoContent.aggregateSha256} (${repoContent.fileCount} files)` },
      { id: 'embedded.localesMatchRepo', ok: embeddedLocales.aggregateSha256 === repoLocales.aggregateSha256 && embeddedLocales.fileCount > 0, detail: `embedded=${embeddedLocales.aggregateSha256} (${embeddedLocales.fileCount} files) repo=${repoLocales.aggregateSha256} (${repoLocales.fileCount} files)` },
    ];
    evidence.checks.push(...unpackedChecks.map((c) => ({ ...c, group: 'unpacked' })));
    unpacked = {
      directory: rel(paths.unpackedDir), exe: rel(exePath), exeBytes: fs.existsSync(exePath) ? fs.statSync(exePath).size : null, exePe: exePe.facts?.pe ?? null,
      embeddedAppPackage: embeddedPkg.ok ? { name: embeddedPkg.value.name ?? null, version: embeddedPkg.value.version ?? null, productName: embeddedPkg.value.productName ?? null, main: embeddedPkg.value.main ?? null } : { error: embeddedPkg.error },
      embeddedDist: { fileCount: embeddedDist.fileCount, totalBytes: embeddedDist.totalBytes, aggregateSha256: embeddedDist.aggregateSha256 },
      embeddedContent: { fileCount: embeddedContent.fileCount, totalBytes: embeddedContent.totalBytes, aggregateSha256: embeddedContent.aggregateSha256 },
      embeddedLocales: { fileCount: embeddedLocales.fileCount, totalBytes: embeddedLocales.totalBytes, aggregateSha256: embeddedLocales.aggregateSha256 },
    };
    console.log(`[release] unpacked exe PE.ProductName=${exePe.facts?.pe?.ProductName ?? '?'} PE.ProductVersion=${exePe.facts?.pe?.ProductVersion ?? '?'} embeddedPkg.version=${unpacked.embeddedAppPackage.version ?? '?'} embeddedDist=${embeddedDist.aggregateSha256} embeddedContent=${embeddedContent.fileCount} files embeddedLocales=${embeddedLocales.fileCount} files`);
    if (!unpackedChecks.every((c) => c.ok)) return finish(1, 'unpacked embedded-tree verification failed');
  }

  // 5) Evidence outputs.
  const content = contentMeta();
  const schema = schemaInfo();
  const git = gitInfo();
  const finishedAt = nowIso();
  const elapsedSeconds = round((Date.now() - t0) / 1000, 1);

  if (!isNsis) {
    // Legacy portable target: never overwrite the NSIS release manifest/notes; record tmp evidence only.
    evidence.unpacked = unpacked;
    evidence.artifact = { ...evidence.artifact, target: 'portable' };
    evidence.after = { at: finishedAt, elapsedSeconds, dist: { ...distSummary, distUnchangedDuringPackaging: true } };
    return finish(0);
  }

  const manifest = {
    manifestVersion: 1,
    product: pkg.build?.productName ?? EXPECTED.productName,
    description: pkg.description,
    appId: pkg.build?.appId ?? null,
    version,
    releaseTitle: releaseTitle(version),
    releaseKind: 'local-unsigned-candidate',
    generatedAt: startedAt,
    signing: {
      status: 'unsigned', signed: false, authenticode: evidence.artifact.pe?.SignatureStatus ?? 'unknown',
      installerStatus: evidence.artifact.pe?.SignatureStatus ?? 'unknown', appExeStatus: unpacked?.exePe?.SignatureStatus ?? 'unknown',
      note: 'No code-signing certificate, timestamp authority, publisher identity or signing step is configured or was used. Both the Setup executable and the app executable are NotSigned.',
    },
    published: false,
    publishMode: 'never',
    source: {
      commit: git.commit, branch: git.branch, worktreeDirty: git.worktreeDirty, changedEntries: git.changedEntries,
      note: git.note,
      runtime: { electron: electronVersion(), builder: builderVersion(), node: process.version, platform: process.platform, arch: process.arch },
    },
    build: {
      command: 'npm run dist', tool: 'tools/release/release.mjs', target: 'nsis', arch: 'x64',
      startedAt, buildFinishedAt: finishedAt, elapsedSeconds,
      vite: { command: 'npm run build', exitCode: build.exitCode, elapsedSeconds: build.elapsedSeconds, log: rel(LOG.build) },
      builder: { name: 'electron-builder', version: builderVersion(), args: targetInfo.cliArgs, exitCode: builder.exitCode, elapsedSeconds: builder.elapsedSeconds, log: rel(LOG.builder) },
      dist: { ...distSummary, distUnchangedDuringPackaging: true },
      logDir: rel(logDir),
    },
    runtime: {
      schema,
      content: { version: content.content.version, identifier: content.content.identifier, files: content.content.files, digest: content.content.digest, source: content.content.source },
      locales: content.locales,
      fonts: content.fonts,
    },
    installer: {
      target: 'nsis', arch: 'x64', artifact: art.rel, artifactName: art.name,
      bytes: evidence.artifact.bytes, sha256: evidence.artifact.sha256, buildTime: evidence.artifact.mtime,
      pe: evidence.artifact.pe,
      unpacked,
      nsis: Object.fromEntries(Object.entries(pkg.build?.nsis ?? {}).filter(([k]) => !['installerIcon', 'uninstallerIcon'].includes(k))),
    },
    validation: { status: 'pending', note: 'Run `npm run release:check` to execute the full gate against this exact artifact hash; it updates this section.' },
    releaseNotes: {
      title: releaseTitle(version),
      path: rel(NOTES_PATH), manifestPath: rel(MANIFEST_PATH),
      buildCopy: rel(path.join(paths.outDir, `${art.name}.manifest.json`)),
      notesCopy: rel(path.join(paths.outDir, 'RELEASE_NOTES.md')),
    },
    evidence: {
      build: rel(BUILD_EVIDENCE_PATH), installation: 'reports/production/release/installation-verification.json', qa: 'docs/release/RELEASE_QA.md',
      workflow: 'docs/release/RELEASE_WORKFLOW.md',
    },
    limitations: [
      'Unsigned local candidate (NotSigned): no Authenticode signature, timestamp or publisher validation; Windows SmartScreen may warn. Not a public/signed/store release.',
      'No automatic update feed is configured or used by the release tooling; the runtime updater is explicit-feed only and does not use the auto-generated app-update.yml / electron-updater. Publishing and signing are owner decisions and were not performed.',
      'Release gate evidence is bound to this artifact SHA-256: rebuilding changes the hash and requires re-running `npm run release:check` (and the installed E2E for a release claim).',
    ],
  };
  writeJson(MANIFEST_PATH, manifest);
  fs.mkdirSync(paths.outDir, { recursive: true });
  writeJson(path.join(paths.outDir, `${art.name}.manifest.json`), manifest);
  const notes = renderReleaseNotes(manifest);
  fs.writeFileSync(NOTES_PATH, notes);
  fs.writeFileSync(path.join(paths.outDir, 'RELEASE_NOTES.md'), notes);

  evidence.after = { at: finishedAt, elapsedSeconds, dist: { ...distSummary, distUnchangedDuringPackaging: true }, manifest: rel(MANIFEST_PATH), releaseNotes: rel(NOTES_PATH) };
  evidence.manifest = { path: rel(MANIFEST_PATH), copy: rel(path.join(paths.outDir, `${art.name}.manifest.json`)), sha256: await sha256File(MANIFEST_PATH), validation: 'pending' };
  console.log(`[release] manifest ${rel(MANIFEST_PATH)} (+ ${rel(path.join(paths.outDir, `${art.name}.manifest.json`))})`);
  console.log(`[release] release notes ${rel(NOTES_PATH)} (+ ${rel(path.join(paths.outDir, 'RELEASE_NOTES.md'))})`);
  console.log(`[release] DONE in ${elapsedSeconds}s — artifact ${art.rel} (${evidence.artifact.bytes} bytes) sha256=${evidence.artifact.sha256}`);
  console.log('[release] next: npm run release:check  (full gate against this exact artifact hash; updates validation in the manifest)');
  return finish(0);
}

function dirDigestOf(dir) { return dirDigestSync(dir); }

main().catch((err) => {
  console.error('[release] unexpected error:', err && err.stack ? err.stack : err);
  try { finish(1, err && err.message ? err.message : String(err)); } catch { process.exit(1); }
});
