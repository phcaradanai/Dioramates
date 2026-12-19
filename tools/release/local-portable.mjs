#!/usr/bin/env node
/**
 * Dioramates — local portable Windows packaging (R09 local release engineering only; NOT a release or publish tool).
 *
 * What it does, in order:
 *   1. Reads the installed project metadata/dependencies; never installs or downloads packages/tools.
 *   2. Runs `npm run build` immediately before packaging and records the full dist/ tree digest.
 *   3. Runs the already-installed electron-builder CLI (`--win portable --x64 --publish never`) in this checkout.
 *      Builder cache/toolchain behaviour is electron-builder's own; missing cache entries are reported as a failure,
 *      never worked around by this script or npm installs.
 *   4. Writes build/package logs and a compact result to reports/tmp/release/ (ignored), hashes the fresh artifact and
 *      confirms dist/ did not change while the builder was running.
 *
 * It does NOT sign, publish, upload, tag, commit, or delete older artifacts. The executable is written under release/
 * (gitignored) and is not a deliverable for version control or public distribution.
 *
 * Usage: node tools/release/local-portable.mjs [--log-dir=reports/tmp/release]
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const val = (name, fallback = null) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : fallback;
};
if (argv.includes('--help') || argv.includes('-h')) {
  console.log('Usage: node tools/release/local-portable.mjs [--log-dir=reports/tmp/release]');
  console.log('Builds npm run build, then packages the current checkout with the installed electron-builder (win portable x64, publish never).');
  process.exit(0);
}

const ARCH = 'x64';
const LOG_DIR = path.resolve(ROOT, val('log-dir', 'reports/tmp/release'));
fs.mkdirSync(LOG_DIR, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const outDirName = pkg.build?.directories?.output ?? 'release';
const artifactName = pkg.build?.win?.artifactName;
if (typeof artifactName !== 'string') { console.error('[release] package.json build.win.artifactName is missing'); process.exit(1); }
const targets = [].concat(pkg.build?.win?.target ?? []);
if (!targets.includes('portable')) { console.error('[release] build.win.target must include portable'); process.exit(1); }
const artifactRel = artifactName.replaceAll('${version}', pkg.version).replaceAll('${arch}', ARCH).replaceAll('${os}', 'win');
const artifactAbs = path.resolve(ROOT, outDirName, artifactRel);
const outDirAbs = path.resolve(ROOT, outDirName);
if (!artifactAbs.startsWith(outDirAbs + path.sep)) { console.error('[release] artifact path escapes output directory'); process.exit(1); }
const npmRun = process.env.npm_lifecycle_event ?? null; // diagnostic only
if (npmRun) console.log('[release] note: nested npm lifecycle detected:', npmRun);

const sha256File = async (file) => {
  const h = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
};
function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else if (e.isFile()) out.push({ abs, rel: path.relative(base, abs).split(path.sep).join('/') });
  }
  return out;
}
async function distProvenance() {
  const dir = path.join(ROOT, 'dist');
  const entries = walk(dir).sort((a, b) => a.rel.localeCompare(b.rel));
  const files = [];
  for (const { abs, rel } of entries) {
    const st = fs.statSync(abs);
    files.push({ rel, bytes: st.size, mtime: st.mtime.toISOString(), sha256: await sha256File(abs) });
  }
  const aggInput = files.map((f) => `${f.rel}\0${f.bytes}\0${f.sha256}\n`).join('');
  return {
    distPath: 'dist', capturedAt: new Date().toISOString(), fileCount: files.length,
    totalBytes: files.reduce((s, f) => s + f.bytes, 0),
    aggregateSha256: crypto.createHash('sha256').update(aggInput).digest('hex'),
    hashMethod: 'sha256 over sorted lines rel\\0bytes\\0sha256\\n for every file under dist/',
    files,
  };
}

const summary = {
  tool: 'tools/release/local-portable.mjs', startedAt: new Date().toISOString(),
  localOnly: true, signed: false, published: false,
  metadata: { name: pkg.name, version: pkg.version, description: pkg.description, productName: pkg.build?.productName ?? null, artifactName, appId: pkg.build?.appId ?? null, target: targets, output: outDirName },
  builder: { cli: 'node_modules/electron-builder/out/cli/cli.js', version: null, args: ['--win', 'portable', '--x64', '--publish', 'never'] },
};
const finish = (code) => {
  summary.exitCode = code; summary.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(LOG_DIR, 'last-run.json'), JSON.stringify(summary, null, 2) + '\n');
  process.exit(code);
};

const builderCli = path.join(ROOT, 'node_modules/electron-builder/out/cli/cli.js');
if (!fs.existsSync(builderCli)) { console.error('[release] installed electron-builder not found at', builderCli, '— refusing to install anything'); finish(1); }
const builderPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules/electron-builder/package.json'), 'utf8'));
summary.builder.version = builderPkg.version;
console.log('[release] metadata', JSON.stringify(summary.metadata));
console.log('[release] log dir', path.relative(ROOT, LOG_DIR) || '.');

// 1) Fresh production build immediately before packaging.
const buildStartMs = Date.now();
const buildStartedAt = new Date().toISOString();
const buildOptions = { cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 };
const build = process.platform === 'win32'
  ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm run build'], buildOptions)
  : spawnSync('npm', ['run', 'build'], buildOptions);
const buildElapsedSeconds = +((Date.now() - buildStartMs) / 1000).toFixed(2);
fs.writeFileSync(path.join(LOG_DIR, 'build.log'), [`$ npm run build`, `started=${buildStartedAt} elapsedSeconds=${buildElapsedSeconds} exit=${build.status}`, '--- stdout ---', build.stdout ?? '', '--- stderr ---', build.stderr ?? '', build.error ? `error=${build.error.message}` : ''].join('\n'));
summary.build = { command: 'npm run build', exitCode: build.status, startedAt: buildStartedAt, elapsedSeconds: buildElapsedSeconds, log: 'reports/tmp/release/build.log' };
console.log(`[release] npm run build exit=${build.status} (${buildElapsedSeconds}s)`);
if (build.status !== 0) { console.error((build.stderr || build.stdout || String(build.error || '')).slice(-4000)); finish(build.status || 1); }
const distAfterBuild = await distProvenance();
fs.writeFileSync(path.join(LOG_DIR, 'dist-after-build.json'), JSON.stringify(distAfterBuild, null, 2) + '\n');
summary.dist = { fileCount: distAfterBuild.fileCount, totalBytes: distAfterBuild.totalBytes, aggregateSha256: distAfterBuild.aggregateSha256, afterBuildAt: distAfterBuild.capturedAt };
console.log(`[release] dist/ ${distAfterBuild.fileCount} files ${distAfterBuild.totalBytes} bytes aggregateSha256=${distAfterBuild.aggregateSha256}`);

// 2) Package only with the already-installed builder; no installs, no publish path.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
delete env.ELECTRON_ENABLE_LOGGING;
const packStartMs = Date.now();
const packStartedAt = new Date().toISOString();
const pack = spawnSync(process.execPath, [builderCli, ...summary.builder.args], { cwd: ROOT, env, encoding: 'utf8', windowsHide: true, maxBuffer: 128 * 1024 * 1024 });
const packElapsedSeconds = +((Date.now() - packStartMs) / 1000).toFixed(2);
fs.writeFileSync(path.join(LOG_DIR, 'electron-builder.log'), [`$ node ${summary.builder.cli} ${summary.builder.args.join(' ')}`, `started=${packStartedAt} elapsedSeconds=${packElapsedSeconds} exit=${pack.status}`, '--- stdout ---', pack.stdout ?? '', '--- stderr ---', pack.stderr ?? '', pack.error ? `error=${pack.error.message}` : ''].join('\n'));
summary.package = { exitCode: pack.status, startedAt: packStartedAt, elapsedSeconds: packElapsedSeconds, log: 'reports/tmp/release/electron-builder.log' };
console.log(`[release] electron-builder exit=${pack.status} (${packElapsedSeconds}s)`);
if (pack.status !== 0) { console.error((pack.stderr || pack.stdout || String(pack.error || '')).slice(-5000)); finish(pack.status || 1); }

// 3) Artifact facts and dist invariance.
const distAfterPackage = await distProvenance();
summary.dist.distUnchangedDuringPackaging = distAfterPackage.aggregateSha256 === distAfterBuild.aggregateSha256;
if (!fs.existsSync(artifactAbs)) { console.error('[release] builder succeeded but expected artifact is missing:', artifactAbs); finish(1); }
const st = fs.statSync(artifactAbs);
if (!st.isFile() || st.size <= 0) { console.error('[release] artifact is not a non-empty file:', artifactAbs); finish(1); }
summary.artifact = { path: path.relative(ROOT, artifactAbs).split(path.sep).join('/'), bytes: st.size, mtime: st.mtime.toISOString(), sha256: await sha256File(artifactAbs), fresh: st.mtimeMs >= buildStartMs - 2000 };
console.log(`[release] artifact ${summary.artifact.path} bytes=${summary.artifact.bytes} sha256=${summary.artifact.sha256} fresh=${summary.artifact.fresh} distUnchanged=${summary.dist.distUnchangedDuringPackaging}`);
if (!summary.artifact.fresh || !summary.dist.distUnchangedDuringPackaging) { console.error('[release] freshness/invariance check failed; artifact is not attested as built from the recorded dist/'); finish(1); }
finish(0);
