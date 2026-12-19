#!/usr/bin/env node
/**
 * Dioramates — inspect a Windows installer/app executable and report integrity facts (local-only, read-only).
 *
 *   npm run release:verify                         # default: release/Dioramates-Setup-<version>-x64.exe
 *   node tools/release/verify-installer.mjs --artifact=release/qa/Dioramates-Setup-0.1.0-qa-x64.exe --version=0.1.0-qa --json-out=reports/production/release/qa-old-installer-check.json
 *
 * Checks: exists, non-trivial size, PE MZ header, PowerShell VersionInfo (ProductName / FileDescription /
 * ProductVersion / FileVersion), Authenticode status (NotSigned expected for this local candidate). It does NOT install
 * or launch anything and does NOT sign/publish/upload. Real installation behaviour is covered by install-upgrade-e2e.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, EXPECTED, abs, rel, nowIso, parseCli, loadProject, artifactPaths, inspectPeFile, sha256File, writeJson } from './lib.mjs';

const cli = parseCli();
if (cli.has('help') || cli.argv.includes('-h')) {
  console.log('Usage: node tools/release/verify-installer.mjs [--artifact=<exe>] [--version=<semver>] [--json-out=<file>] [--allow-signed] [--min-bytes=<n>]');
  console.log('Inspects PE version metadata, size, SHA-256 and Authenticode status of the NSIS installer (or another Dioramates exe).');
  process.exit(0);
}
const { pkg } = loadProject();
const paths = artifactPaths(pkg);
const version = String(cli.val('version', pkg.version));
const artifactAbs = cli.val('artifact') ? path.resolve(ROOT, String(cli.val('artifact'))) : paths.nsis.abs;
const allowSigned = cli.has('allow-signed');
const isSetup = /setup/i.test(path.basename(artifactAbs)) || artifactAbs === paths.nsis.abs;
const minBytes = Number(cli.val('min-bytes', isSetup ? 100 * 1024 * 1024 : 1024 * 1024));
const jsonOut = cli.val('json-out') ? abs(String(cli.val('json-out'))) : null;

const report = {
  tool: 'tools/release/verify-installer.mjs', at: nowIso(), localOnly: true, signed: false, published: false,
  expected: { productName: pkg.build?.productName ?? EXPECTED.productName, description: pkg.description, version, minBytes, unsignedExpected: !allowSigned },
  pass: false, checks: [], artifact: null,
};
const finish = (code) => {
  report.exitCode = code; report.pass = code === 0;
  if (jsonOut) writeJson(jsonOut, report);
  console.log(`[verify-installer] ${report.pass ? 'PASS' : 'FAIL'} — ${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks${jsonOut ? ` · ${rel(jsonOut)}` : ''}`);
  process.exit(code);
};

async function main() {
  const insp = await inspectPeFile(artifactAbs, { expectedVersion: version, expectedFileDescription: [pkg.description, EXPECTED.productName], requireUnsigned: !allowSigned, label: path.basename(artifactAbs) });
  if (!insp.exists) {
    report.checks.push({ id: 'exists', ok: false, detail: `missing artifact: ${rel(artifactAbs)}` });
    console.error(`[verify-installer] missing artifact ${rel(artifactAbs)}`);
    return finish(1);
  }
  const bytes = fs.statSync(artifactAbs).size;
  // If --version differs from package.json, PE expectations still use the requested version; ProductName stays pinned.
  const checks = [
    ...insp.checks,
    { id: 'nonTrivialSize', ok: bytes >= minBytes, detail: `${bytes} bytes >= ${minBytes} (${isSetup ? 'installer' : 'app/portable'} threshold)` },
  ];
  report.artifact = { ...insp.facts, bytes, sha256: insp.facts.sha256, sha256Recomputed: await sha256File(artifactAbs), isSetup };
  report.checks = checks;
  const pe = insp.facts.pe ?? {};
  console.log(`[verify-installer] ${rel(artifactAbs)} bytes=${bytes} sha256=${insp.facts.sha256}`);
  console.log(`[verify-installer] PE ProductName=${pe.ProductName ?? '?'} ProductVersion=${pe.ProductVersion ?? '?'} FileVersion=${pe.FileVersion ?? '?'} FileDescription=${JSON.stringify(pe.FileDescription ?? null)} CompanyName=${JSON.stringify(pe.CompanyName ?? null)} Sig=${pe.SignatureStatus ?? '?'}`);
  for (const c of checks) console.log(`  ${c.ok ? 'ok  ' : 'FAIL'} ${c.id}: ${typeof c.detail === 'string' ? c.detail : JSON.stringify(c.detail)}`);
  return finish(checks.every((c) => c.ok) ? 0 : 1);
}

main().catch((err) => {
  report.error = err && err.message ? err.message : String(err);
  report.checks.push({ id: 'inspection', ok: false, detail: report.error });
  console.error('[verify-installer] error:', err && err.stack ? err.stack : err);
  try { finish(1); } catch { process.exit(1); }
});
