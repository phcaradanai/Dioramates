#!/usr/bin/env node
/**
 * Dioramates — inspect and bounded-launch a LOCAL portable Windows artifact (R09 local release engineering).
 *
 * This is verification tooling for a local candidate build, not signing, release approval or publication. It:
 *   1. Hashes the portable executable and records its size/mtime plus PowerShell PE version-info and Authenticode status.
 *   2. Inspects the sibling release/win-unpacked tree (renamed packaged exe, embedded app package metadata, resources).
 *   3. Unless --inspect-only is passed, launches the portable executable through the NSIS stub for one bounded real
 *      selftest: `--no-sandbox --selftest=<seconds> --tiers=medium --phases=active --weather=clear` with PB_USER_DATA
 *      pointing at a fresh Low-integrity temp profile. ELECTRON_RUN_AS_NODE is removed from the child environment so
 *      the packaged Electron app actually starts as an app (not as Node). The real player profile is never used.
 *   4. Writes a compact evidence JSON (default reports/production/release/portable-verification.json) and raw logs to
 *      reports/tmp/release/. Exit 0 only when all recorded assertions pass. FPS is reported as observed, not as a
 *      release budget or performance waiver.
 *
 * Usage: node tools/release/verify-portable.mjs [--inspect-only] [--seconds=2] [--timeout-ms=300000]
 *          [--evidence=reports/production/release/portable-verification.json]
 *          [--raw-copy=reports/production/release/selftest-portable-raw.json] [--log-dir=reports/tmp/release]
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2);
const val = (name, fallback = null) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : fallback;
};
const has = (name) => argv.some((a) => a === `--${name}` || a.startsWith(`--${name}=`));
if (has('help') || argv.includes('-h')) {
  console.log('Usage: node tools/release/verify-portable.mjs [--inspect-only] [--seconds=2] [--timeout-ms=300000] [--evidence=<json>] [--raw-copy=<json>] [--log-dir=<dir>]');
  console.log('Inspects the local portable exe/PE metadata/unpacked tree and optionally runs one bounded packaged selftest in a fresh Low-integrity temp profile.');
  process.exit(0);
}
const INSPECT_ONLY = has('inspect-only');
const SECONDS = Math.min(30, Math.max(1, Number(val('seconds', '2')) || 2));
const TIMEOUT_MS = Math.min(900000, Math.max(30000, Number(val('timeout-ms', '300000')) || 300000));
const LOG_DIR = path.resolve(ROOT, val('log-dir', 'reports/tmp/release'));
fs.mkdirSync(LOG_DIR, { recursive: true });
const EVIDENCE_PATH = path.resolve(ROOT, val('evidence', 'reports/production/release/portable-verification.json'));
const RAW_COPY = val('raw-copy', null);
const TIERS = 'medium';
const PHASES = 'active';
const WEATHER = 'clear';

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const outDir = pkg.build?.directories?.output ?? 'release';
const expectedProductName = pkg.build?.productName ?? pkg.name;
const artifactName = (pkg.build?.win?.artifactName ?? '').replaceAll('${version}', pkg.version).replaceAll('${arch}', 'x64').replaceAll('${os}', 'win');
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
function dirStats(dir) {
  const files = walk(dir);
  return { exists: fs.existsSync(dir), fileCount: files.length, totalBytes: files.reduce((s, f) => s + fs.statSync(f.abs).size, 0) };
}
async function distProvenance() {
  const dir = path.join(ROOT, 'dist');
  const entries = walk(dir).sort((a, b) => a.rel.localeCompare(b.rel));
  const files = [];
  for (const { abs, rel: name } of entries) {
    const st = fs.statSync(abs);
    files.push({ rel: name, bytes: st.size, mtime: st.mtime.toISOString(), sha256: await sha256File(abs) });
  }
  const aggInput = files.map((f) => `${f.rel}\0${f.bytes}\0${f.sha256}\n`).join('');
  return { capturedAt: new Date().toISOString(), fileCount: files.length, totalBytes: files.reduce((s, f) => s + f.bytes, 0), aggregateSha256: crypto.createHash('sha256').update(aggInput).digest('hex'), hashMethod: 'sha256 over sorted lines rel\\0bytes\\0sha256\\n for every file under dist/', files };
}

function peInfo(abs) {
  if (process.platform !== 'win32') return { available: false, reason: 'PE/Authenticode inspection uses Windows PowerShell Get-Item.VersionInfo/Get-AuthenticodeSignature' };
  const script = [
    "$ErrorActionPreference='Stop';",
    "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;",
    "$f=Get-Item -LiteralPath $env:PB_RELEASE_INSPECT_EXE;",
    "$v=$f.VersionInfo;",
    "$sig=Get-AuthenticodeSignature -LiteralPath $env:PB_RELEASE_INSPECT_EXE;",
    "$signer=$null; if($sig.SignerCertificate){$signer=$sig.SignerCertificate.Subject};",
    "[pscustomobject]@{FileDescription=$v.FileDescription;ProductName=$v.ProductName;ProductVersion=$v.ProductVersion;FileVersion=$v.FileVersion;OriginalFilename=$v.OriginalFilename;CompanyName=$v.CompanyName;InternalName=$v.InternalName;LegalCopyright=$v.LegalCopyright;LegalTrademarks=$v.LegalTrademarks;Comments=$v.Comments;SignatureStatus=[string]$sig.Status;SignerSubject=$signer} | ConvertTo-Json -Compress",
  ].join(' ');
  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', windowsHide: true, maxBuffer: 4 * 1024 * 1024, env: { ...process.env, PB_RELEASE_INSPECT_EXE: abs } });
  if (res.status !== 0 || !res.stdout?.trim()) return { available: false, error: (res.stderr || res.stdout || String(res.error || 'powershell failed')).slice(0, 1200) };
  try { return { available: true, ...JSON.parse(res.stdout.trim()) }; } catch (e) { return { available: false, error: `could not parse PowerShell JSON: ${e.message}` }; }
}

function setLowIntegrity(dir) {
  fs.mkdirSync(dir, { recursive: true });
  if (process.platform !== 'win32') return { applied: false, reason: 'icacls is Windows-only' };
  const res = spawnSync('icacls', [dir, '/setintegritylevel', '(OI)(CI)Low', '/T', '/Q'], { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) throw new Error(`icacls Low integrity failed for ${dir}: ${res.stderr || res.stdout}`);
  return { applied: true, label: 'Low', command: 'icacls <fresh temp stage> /setintegritylevel (OI)(CI)Low /T /Q' };
}

const result = {
  tool: 'tools/release/verify-portable.mjs', at: new Date().toISOString(), mode: INSPECT_ONLY ? 'inspect-only' : 'inspect-and-bounded-packaged-selftest',
  localOnly: true, signed: false, published: false,
  packageMetadata: { name: pkg.name, version: pkg.version, description: pkg.description, productName: pkg.build?.productName ?? null, artifactName: pkg.build?.win?.artifactName ?? null, appId: pkg.build?.appId ?? null, target: pkg.build?.win?.target ?? null },
  assertions: {}, pass: false,
  limitations: [
    'Local unsigned portable candidate only: no code-signing certificate, no publisher identity validation, no public release/update/rollback matrix.',
    'Legacy npm package name pocket-biomes, appId com.dioramates.pocketbiomes and version 0.1.0-mvp2 are intentionally unchanged (BL-0019/BL-0025 residuals).',
    'One bounded selftest does not replace G01-G14 release qualification, full gameplay progression matrix, accessibility review, performance budgets or soak.',
  ],
};
const finish = (code) => {
  result.exitCode = code; result.finishedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(EVIDENCE_PATH), { recursive: true });
  fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(result, null, 2) + '\n');
  console.log(`[verify] evidence ${rel(EVIDENCE_PATH)} exit=${code} pass=${result.pass}`);
  process.exit(code);
};

async function main() {
  const artifactAbs = path.resolve(ROOT, val('exe', path.join(outDir, artifactName)));
  const unpackedDir = path.join(ROOT, outDir, 'win-unpacked');
  console.log('[verify] artifact', rel(artifactAbs));

  // 1) Artifact + PE metadata.
  if (!fs.existsSync(artifactAbs) || !fs.statSync(artifactAbs).isFile()) { result.error = `artifact missing: ${rel(artifactAbs)}`; result.assertions.artifactExistsAndNonEmpty = false; return finish(1); }
  const st = fs.statSync(artifactAbs);
  result.artifact = { path: rel(artifactAbs), bytes: st.size, mtime: st.mtime.toISOString(), sha256: await sha256File(artifactAbs), pe: peInfo(artifactAbs) };
  result.assertions.artifactExistsAndNonEmpty = st.isFile() && st.size > 0;
  result.assertions.portablePeMetadataReadable = !!result.artifact.pe.available;
  result.assertions.portablePeProductNameMatches = result.artifact.pe.ProductName === expectedProductName;
  result.assertions.portablePeNotSigned = result.artifact.pe.SignatureStatus === 'NotSigned';
  console.log(`[verify] artifact bytes=${result.artifact.bytes} sha256=${result.artifact.sha256} PE.ProductName=${result.artifact.pe.ProductName ?? '?'} Signature=${result.artifact.pe.SignatureStatus ?? '?'}`);

  // 2) Sibling unpacked tree produced by the same electron-builder invocation.
  const unpackedExe = path.join(unpackedDir, `${expectedProductName}.exe`);
  const legacyExe = path.join(unpackedDir, 'Pocket Biomes.exe');
  const appDir = path.join(unpackedDir, 'resources', 'app');
  const contentDir = path.join(unpackedDir, 'resources', 'content');
  const generatedPkgPath = path.join(appDir, 'package.json');
  const keyFiles = ['electron/main.cjs', 'electron/preload.cjs', 'electron/save-store.cjs', 'dist/desktop.html', 'dist/index.html', 'dist/assets'].map((p) => ({ p, exists: fs.existsSync(path.join(appDir, p)) }));
  let generatedPkg = null;
  if (fs.existsSync(generatedPkgPath)) { try { const j = JSON.parse(fs.readFileSync(generatedPkgPath, 'utf8')); generatedPkg = { name: j.name ?? null, version: j.version ?? null, description: j.description ?? null, productName: j.productName ?? null, main: j.main ?? null }; } catch (e) { generatedPkg = { error: e.message }; } }
  result.unpacked = {
    directory: rel(unpackedDir), exe: rel(unpackedExe), exeExists: fs.existsSync(unpackedExe), legacyOldExeStillPresent: fs.existsSync(legacyExe),
    exeBytes: fs.existsSync(unpackedExe) ? fs.statSync(unpackedExe).size : null, exePe: fs.existsSync(unpackedExe) ? peInfo(unpackedExe) : null,
    embeddedAppPackage: generatedPkg, embeddedApp: dirStats(appDir), embeddedContent: dirStats(contentDir), keyFiles,
  };
  result.assertions.unpackedExeExists = result.unpacked.exeExists;
  result.assertions.unpackedPeMetadataReadable = !!result.unpacked.exePe?.available;
  result.assertions.unpackedPeProductNameMatches = result.unpacked.exePe?.ProductName === expectedProductName;
  result.assertions.unpackedPeFileDescriptionMatches = result.unpacked.exePe?.FileDescription === expectedProductName;
  result.assertions.unpackedPeNotSigned = result.unpacked.exePe?.SignatureStatus === 'NotSigned';
  result.assertions.unpackedHasAppAndContentResources = result.unpacked.embeddedContent.exists && result.unpacked.embeddedContent.fileCount > 0 && result.unpacked.keyFiles.every((k) => k.exists);
  result.assertions.embeddedPackageMatchesVersion = generatedPkg?.version === pkg.version;
  if (!result.unpacked.exeExists) { result.error = `expected unpacked executable missing: ${rel(unpackedExe)}`; return finish(1); }
  await sleep(300);
  const distStart = await distProvenance();
  console.log(`[verify] unpacked exe=${result.unpacked.exeExists} bytes=${result.unpacked.exeBytes} PE.ProductName=${result.unpacked.exePe?.ProductName ?? '?'} PE.FileDescription=${result.unpacked.exePe?.FileDescription ?? '?'} embeddedContentFiles=${result.unpacked.embeddedContent.fileCount}`);

  if (INSPECT_ONLY) {
    result.pass = Object.values(result.assertions).every(Boolean);
    return finish(result.pass ? 0 : 1);
  }

  // 3) Bounded real launch of the portable executable in a fresh isolated Low-integrity temp stage.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-release-verify-'));
  const profile = path.join(stage, 'profile');
  const shotsDir = path.join(stage, 'shots');
  const rawDir = path.join(stage, 'raw');
  fs.mkdirSync(profile, { recursive: true }); fs.mkdirSync(shotsDir, { recursive: true }); fs.mkdirSync(rawDir, { recursive: true });
  result.launch = { workaround: '--no-sandbox in this Windows session; isolated PB_USER_DATA + raw report/screenshots under a dedicated Low-integrity temp staging directory; ELECTRON_RUN_AS_NODE removed from child env; real player profile untouched', stageIsTemp: stage.startsWith(os.tmpdir()), integrity: setLowIntegrity(stage) };
  const rawOut = path.join(rawDir, 'selftest.json');
  const testArgs = ['--no-sandbox', `--selftest=${SECONDS}`, `--tiers=${TIERS}`, `--phases=${PHASES}`, `--weather=${WEATHER}`, `--out=${rawOut}`, `--shots=${shotsDir}`];
  const env = { ...process.env, PB_USER_DATA: profile }; delete env.ELECTRON_RUN_AS_NODE; delete env.PB_IPC_DEBUG;
  const started = Date.now();
  const child = spawn(artifactAbs, testArgs, { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let stdout = '', stderr = '', killLog = '', timedOut = false, spawnError = null;
  const append = (cur, d) => cur.length < 4 * 1024 * 1024 ? cur + d.toString('utf8') : cur;
  child.stdout?.on('data', (d) => { stdout = append(stdout, d); });
  child.stderr?.on('data', (d) => { stderr = append(stderr, d); });
  const timer = setTimeout(() => {
    timedOut = true;
    const tk = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { encoding: 'utf8', windowsHide: true, timeout: 30000 });
    killLog += `[verify] timeout after ${TIMEOUT_MS} ms; taskkill exit=${tk.status} stdout=${(tk.stdout || '').trim()} stderr=${(tk.stderr || '').trim()}\n`;
  }, TIMEOUT_MS);
  const outcome = await new Promise((resolve) => {
    let done = false; const once = (x) => { if (!done) { done = true; resolve(x); } };
    child.once('error', (err) => { spawnError = String(err); once({ code: null, signal: null }); });
    child.once('close', (code, signal) => once({ code, signal }));
  });
  clearTimeout(timer);
  const elapsedSeconds = +((Date.now() - started) / 1000).toFixed(2);
  fs.writeFileSync(path.join(LOG_DIR, 'verify-portable.log'), [`$ ${artifactAbs} ${testArgs.join(' ')}`, `started=${new Date(started).toISOString()} elapsedSeconds=${elapsedSeconds} exit=${outcome.code} signal=${outcome.signal} timedOut=${timedOut}`, killLog, '--- stdout ---', stdout, '--- stderr ---', stderr].join('\n'));
  result.launch.process = { args: testArgs.map((a) => a.startsWith('--out=') || a.startsWith('--shots=') ? a.replace(stage, '<temp-stage>') : a), exitCode: outcome.code, signal: outcome.signal, elapsedSeconds, timedOut, spawnError, stdoutBytes: stdout.length, stderrBytes: stderr.length, log: rel(path.join(LOG_DIR, 'verify-portable.log')) };
  console.log(`[verify] packaged launch exit=${outcome.code} signal=${outcome.signal} timedOut=${timedOut} elapsed=${elapsedSeconds}s rawReport=${fs.existsSync(rawOut)}`);

  // 4) Validate the real report emitted by the packaged app.
  let raw = null;
  if (fs.existsSync(rawOut)) { try { raw = JSON.parse(fs.readFileSync(rawOut, 'utf8')); } catch (e) { result.error = `raw selftest report is not JSON: ${e.message}`; } }
  result.assertions.selftestProcessExitedZero = outcome.code === 0 && !timedOut && !spawnError;
  result.assertions.selftestReportWritten = !!raw;
  if (raw) {
    const samePath = (a, b) => typeof a === 'string' && typeof b === 'string' && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
    const first = raw.results?.[0] ?? null;
    const shots = fs.readdirSync(shotsDir).filter((f) => f.endsWith('.png')).map((f) => ({ name: f, bytes: fs.statSync(path.join(shotsDir, f)).size }));
    result.selftest = {
      kind: raw.kind ?? null, at: raw.at ?? null, secondsPerTier: raw.secondsPerTier ?? null, weather: raw.weather ?? null, kindExpected: raw.kind === 'perf-desktop',
      machine: raw.machine ?? null, window: raw.window ?? null, display: raw.display ?? null, firstFrameMs: raw.firstFrameMs ?? null, gpu: raw.gpu ?? null,
      results: (raw.results ?? []).map((r) => ({
        tier: r.tier, phase: r.phase, fps: r.fps ?? null, frameMs: r.frameMs ?? null, frameP50Ms: r.frameP50Ms ?? null, frameP95Ms: r.frameP95Ms ?? null, frameP99Ms: r.frameP99Ms ?? null, frameMaxMs: r.frameMaxMs ?? null,
        gpuMs: r.gpuMs ?? null, calls: r.calls ?? null, triangles: r.triangles ?? null, heapMB: r.heapMB ?? null, graphicsQuality: r.graphicsQuality ?? null, frameCap: r.frameCap ?? null, powerMode: r.powerMode ?? null,
        measuredFps: r.policy?.measuredFps ?? null, effectiveFpsCap: r.policy?.effectiveFps ?? null, sampleCount: r.series?.length ?? 0, points: r.logical?.points ?? null, worldTime: r.logical?.worldTime ?? null, activity: r.activity ?? null,
      })),
      screenshots: shots,
      rawReportBytes: fs.statSync(rawOut).size,
    };
    if (RAW_COPY) { const dest = path.resolve(ROOT, RAW_COPY); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(rawOut, dest); result.selftest.rawCopy = rel(dest); }
    for (const f of shots) { try { fs.copyFileSync(path.join(shotsDir, f.name), path.join(LOG_DIR, `portable-${f.name}`)); } catch { /* best-effort local copy */ } }
    result.assertions.selftestKindIsPerfDesktop = raw.kind === 'perf-desktop';
    result.assertions.selftestPackagedTrue = raw.machine?.packaged === true;
    result.assertions.selftestRuntimeIsPackagedElectron = raw.machine?.runtime === 'packaged Electron';
    result.assertions.selftestUsedIsolatedTempProfile = samePath(raw.machine?.userData, profile);
    result.assertions.selftestReturnedRequestedMediumActiveRow = first?.tier === 'medium' && first?.phase === 'active';
    result.assertions.selftestRenderedRealFrames = typeof first?.fps === 'number' && first.fps > 0 && (first.series?.length ?? 0) > 0;
    result.assertions.selftestScreenshotCaptured = shots.some((s) => s.bytes > 0);
    console.log(`[verify] selftest packaged=${raw.machine?.packaged} runtime=${raw.machine?.runtime} electron=${raw.machine?.electron} fps=${first?.fps} p95=${first?.frameP95Ms} calls=${first?.calls} tris=${first?.triangles} screenshots=${shots.length}`);
  }
  const distEnd = await distProvenance();
  result.dist = { atInspection: { fileCount: distStart.fileCount, totalBytes: distStart.totalBytes, aggregateSha256: distStart.aggregateSha256, capturedAt: distStart.capturedAt }, unchangedDuringVerification: distEnd.aggregateSha256 === distStart.aggregateSha256, hashMethod: distStart.hashMethod };
  result.assertions.distUnchangedDuringVerification = result.dist.unchangedDuringVerification;
  result.pass = Object.values(result.assertions).every(Boolean);
  return finish(result.pass ? 0 : 1);
}

main().catch((e) => { result.error = e?.stack || String(e); result.assertions.scriptCompleted = false; result.pass = false; try { finish(1); } catch { process.exit(1); } });
