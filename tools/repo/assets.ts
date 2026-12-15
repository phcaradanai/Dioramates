#!/usr/bin/env node
/**
 * Dioramates local asset management CLI.
 *
 *   npm run assets:manifest                 regenerate publishing/asset-manifest.json from tracked files
 *   npm run assets:manifest -- --check      verify manifest is up to date with HEAD (no writes)
 *   npm run assets:verify                   verify required restored assets (SHA-256); optional missing reported
 *   npm run assets:verify -- --all          verify every excluded asset including evidence/candidates
 *   npm run assets:restore -- --from DIR    restore missing required assets from an owner directory or backup
 *   npm run assets:restore -- --from DIR --all [--dry-run] [--replace-invalid]
 *   npm run assets:export -- --to DIR       copy verified required assets into an owner asset directory
 *
 * Sources may be repeated with --from or comma/semicolon separated; DIORAMATES_ASSET_SOURCE is also honored.
 * A source can be the repository-shaped asset directory itself or a recovery checkpoint root containing worktree/.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_PATH, ROOT, formatBytes, listTracked, loadPolicy, planPublication, sha256, sha256File,
  type AssetManifest, type Category, type TrackedFile,
} from './policy.ts';
import {
  buildAssetManifest, exportAssets, loadManifest, manifestText, parseCategories, restoreAssets, verifyAssets,
  type VerifySelection,
} from './manifest.ts';

function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i >= 0 && i + 1 < args.length) return args[i + 1];
  const eq = args.find((a) => a.startsWith(`${name}=`));
  return eq ? eq.slice(name.length + 1) : undefined;
}
function flag(args: string[], name: string): boolean { return args.includes(name); }
function csv(value: string | undefined): string[] {
  return value ? value.split(/[;,]/).map((s) => s.trim()).filter(Boolean) : [];
}
function sourcesFrom(args: string[]): string[] {
  const values: string[] = [];
  for (let i = 0; i < args.length; i++) if (args[i] === '--from' && args[i + 1]) values.push(args[i + 1]);
  const eq = args.find((a) => a.startsWith('--from='));
  if (eq) values.push(eq.slice('--from='.length));
  if (values.length === 0 && process.env.DIORAMATES_ASSET_SOURCE) values.push(...csv(process.env.DIORAMATES_ASSET_SOURCE));
  return [...new Set(values.map((v) => path.resolve(v)))];
}
function selectionFrom(args: string[], manifest: AssetManifest): VerifySelection {
  const categories = parseCategories(argValue(args, '--category') ?? argValue(args, '--categories'), manifest);
  if (categories) return { mode: 'categories', categories: categories as Category[] };
  if (flag(args, '--all')) return { mode: 'all' };
  return { mode: 'required' };
}
function usage(): void {
  console.log('Usage: npm run assets:manifest [-- --check]');
  console.log('       npm run assets:verify [-- --all | --category <a,b>] [--json]');
  console.log('       npm run assets:restore -- --from <dir[,dir]> [--all | --category <a,b>] [--dry-run] [--replace-invalid] [--json]');
  console.log('       npm run assets:export -- --to <dir> [--all | --category <a,b>] [--replace-existing] [--dry-run] [--json]');
}

function cmdManifest(args: string[]): number {
  const root = ROOT;
  const check = flag(args, '--check');
  if (check) {
    const tracked: TrackedFile[] = listTracked(root, 'HEAD');
    const expected = buildAssetManifest(root, tracked);
    const existingPath = path.join(root, MANIFEST_PATH);
    if (!fs.existsSync(existingPath)) { console.error(`FAIL manifest missing: ${MANIFEST_PATH}. Run npm run assets:manifest.`); return 1; }
    const existing = fs.readFileSync(existingPath, 'utf8');
    if (existing === manifestText(expected)) {
      console.log(`PASS asset manifest is up to date (${expected.summary.excludedFiles} excluded files, ${formatBytes(expected.summary.excludedBytes)}).`);
      return 0;
    }
    console.error('FAIL asset manifest is stale or modified. Run npm run assets:manifest and commit the result.');
    return 1;
  }
  const tracked = listTracked(root, 'INDEX');
  const manifest = buildAssetManifest(root, tracked);
  const text = manifestText(manifest);
  fs.writeFileSync(path.join(root, MANIFEST_PATH), text);
  console.log(`Wrote ${MANIFEST_PATH}: ${manifest.summary.excludedFiles} excluded files, ${formatBytes(manifest.summary.excludedBytes)}; manifest SHA-256 ${sha256(text)}.`);
  for (const [cat, info] of Object.entries(manifest.summary.excludedByCategory).sort()) console.log(`  ${cat.padEnd(22)} ${String(info.files).padStart(5)} files  ${formatBytes(info.bytes)}`);
  return 0;
}

function cmdVerify(args: string[]): number {
  const root = ROOT;
  const manifest = loadManifest(root);
  const selection = selectionFrom(args, manifest);
  const result = verifyAssets(root, manifest, selection);
  if (flag(args, '--json')) {
    console.log(JSON.stringify({ mode: 'verify', selection, ...result, issues: result.issues.slice(0, 100) }, null, 2));
  } else {
    const scope = selection.mode === 'required' ? 'required (default restore set)' : selection.mode === 'all' ? 'all excluded assets' : `categories: ${selection.categories.join(', ')}`;
    console.log(`Asset verification — ${scope}`);
    console.log(`  selected valid: ${result.validRequired}/${result.checkedRequired} (missing ${result.missingRequired}, invalid ${result.invalidRequired})`);
    console.log(`  optional not selected: ${result.optionalPresent}/${result.optionalCount} present (${result.optionalMissing} absent; optional evidence/candidates/archives are reported, not required)`);
    console.log(`  expected restored bytes (required): ${formatBytes(manifest.assets.filter((a) => a.restoreByDefault).reduce((s, a) => s + a.bytes, 0))}`);
    if (result.issues.length) {
      console.log('  first issues:');
      for (const issue of result.issues.slice(0, 12)) console.log(`    [${issue.problem}] ${issue.path} (${issue.category})`);
      if (result.issues.length > 12) console.log(`    … ${result.issues.length - 12} more`);
    }
    if (result.status === 'fail') {
      console.log('Next step: npm run assets:verify -- --json   |   npm run assets:restore -- --from <owner-asset-directory-or-recovery-backup>');
    }
  }
  return result.status === 'pass' ? 0 : 1;
}

function cmdRestore(args: string[]): number {
  if (flag(args, '--help')) { usage(); return 0; }
  const root = ROOT;
  const manifest = loadManifest(root);
  const sources = sourcesFrom(args);
  if (sources.length === 0) {
    console.error('FAIL no asset source. Pass --from <owner-asset-directory-or-recovery-backup> or set DIORAMATES_ASSET_SOURCE.');
    return 1;
  }
  const selection = selectionFrom(args, manifest);
  const dryRun = flag(args, '--dry-run');
  const result = restoreAssets(root, manifest, sources, selection, { dryRun, replaceInvalid: flag(args, '--replace-invalid') });
  const failed = result.sourceMissing.length + result.sourceInvalid.length + result.targetInvalid.length + result.failed.length;
  if (flag(args, '--json')) {
    console.log(JSON.stringify({ mode: dryRun ? 'restore-dry-run' : 'restore', ...result, sources, selection, failedCount: failed, sourceMissing: result.sourceMissing.slice(0, 100), sourceInvalid: result.sourceInvalid.slice(0, 100), targetInvalid: result.targetInvalid.slice(0, 100), failedPaths: result.failed.slice(0, 100), failed: undefined }, null, 2));
  } else {
    console.log(`Asset ${dryRun ? 'restore dry-run' : 'restore'} — selected ${result.selected} (${selection.mode === 'required' ? 'required default set' : selection.mode})`);
    console.log(`  already valid: ${result.alreadyValid}; ${dryRun ? 'would restore' : 'restored'}: ${dryRun ? result.wouldRestore : result.restored}${result.replacedInvalid ? `; replaced invalid: ${result.replacedInvalid}` : ''}; ${dryRun ? 'would copy' : 'copied'}: ${formatBytes(result.bytesRestored)}`);
    for (const [src, count] of Object.entries(result.sourcesUsed)) console.log(`  source ${src}: ${count} files`);
    if (result.sourceMissing.length) { console.log(`  source missing (${result.sourceMissing.length}):`); for (const p of result.sourceMissing.slice(0, 10)) console.log(`    ${p}`); }
    if (result.sourceInvalid.length) { console.log(`  source hash/size mismatch (${result.sourceInvalid.length}):`); for (const p of result.sourceInvalid.slice(0, 10)) console.log(`    ${p}`); }
    if (result.targetInvalid.length) { console.log(`  target existing but invalid (${result.targetInvalid.length}) — left untouched; use --replace-invalid to quarantine and recopy:`); for (const p of result.targetInvalid.slice(0, 10)) console.log(`    ${p}`); }
    if (result.failed.length) { console.log(`  post-copy verification failed (${result.failed.length}):`); for (const p of result.failed.slice(0, 10)) console.log(`    ${p}`); }
    if (failed === 0) console.log('PASS all selected assets are present and match the manifest SHA-256.');
    else console.log('FAIL some selected assets are missing, invalid, or unavailable from the configured source. No placeholder assets were created.');
  }
  return failed === 0 ? 0 : 1;
}

function cmdExport(args: string[]): number {
  const root = ROOT;
  const dest = argValue(args, '--to');
  if (!dest) { console.error('FAIL --to <owner-asset-directory> is required.'); return 1; }
  const manifest = loadManifest(root);
  const selection = selectionFrom(args, manifest);
  const result = exportAssets(root, manifest, dest, selection, { replaceExisting: flag(args, '--replace-existing'), dryRun: flag(args, '--dry-run') });
  const failed = result.invalidSource.length + result.conflicts.length + result.failed.length;
  if (flag(args, '--json')) console.log(JSON.stringify({ mode: 'export', ...result, selection, failedCount: failed, invalidSource: result.invalidSource.slice(0, 100), conflicts: result.conflicts.slice(0, 100), failedPaths: result.failed.slice(0, 100), failed: undefined }, null, 2));
  else {
    console.log(`Asset export — ${selection.mode === 'required' ? 'required default set' : selection.mode}; destination ${result.destination}`);
    console.log(`  selected ${result.selected}; ${result.dryRun ? 'would export' : 'exported'} ${result.dryRun ? result.wouldExport : result.exported}; already present ${result.alreadyPresent}; ${result.dryRun ? 'would copy' : 'copied'} ${formatBytes(result.bytesExported)}`);
    if (result.invalidSource.length) console.log(`  invalid local source (${result.invalidSource.length}); run npm run assets:verify first`);
    if (result.conflicts.length) console.log(`  destination differs (${result.conflicts.length}) — left untouched; use --replace-existing to overwrite`);
    if (result.failed.length) console.log(`  post-copy verification failed (${result.failed.length})`);
    if (failed === 0) console.log(`PASS asset directory ready. Restore a fresh clone with: npm run assets:restore -- --from "${result.destination}"`);
  }
  return failed === 0 ? 0 : 1;
}

const args = process.argv.slice(2);
const command = args[0];
let code = 1;
try {
  if (flag(args, '--help') || !command) { usage(); code = command ? 0 : 1; }
  else if (command === 'manifest') code = cmdManifest(args);
  else if (command === 'verify') code = cmdVerify(args);
  else if (command === 'restore') code = cmdRestore(args);
  else if (command === 'export') code = cmdExport(args);
  else { console.error(`Unknown assets command: ${command}`); usage(); code = 1; }
} catch (error) {
  console.error(`FAIL ${error instanceof Error ? error.message : String(error)}`);
  code = 1;
}
process.exitCode = code;
