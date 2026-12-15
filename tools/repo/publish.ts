#!/usr/bin/env node
/**
 * Dioramates lightweight publisher.
 *
 * Default is an audited DRY RUN (no repository or workspace writes):
 *   npm run repo:publish
 *   npm run repo:publish -- --dry-run --json --report <file>
 *
 * Publishing is explicit and requires owner authorization flags. It exports a filtered snapshot of local main into
 * a separate bare publishing workspace (default ~/Dioramates-publish) plus a materialized snapshot directory
 * (default ~/Dioramates-publish-snapshot). The original production repository, its history, branches, worktrees,
 * recovery refs and assets are never modified. Remote main is only ever fast-forwarded; there is no force path.
 *
 *   npm run repo:publish -- --push --authorized --confirm-public
 *
 * --confirm-public is required whenever the remote is public (or its visibility cannot be verified as private).
 * The tool refuses unknown non-publisher history on remote main, files over the review threshold, excluded paths,
 * secrets, LFS filters, stale asset manifests and unknown workspace directories.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MANIFEST_PATH, POLICY_PATH, ROOT, formatBytes, forbiddenPaths, loadPolicy, planPublication, scanFiles, sha256, sha256File,
  type AssetManifest, type Policy, type TrackedFile,
} from './policy.ts';
import { buildAssetManifest, loadManifest, manifestText } from './manifest.ts';
import { listTracked } from './policy.ts';

const REMOTE_BRANCH = 'main';
const PUBLISHER_MARKER = 'dioramates-publisher.json';
const SNAPSHOT_MARKER = '.publish-snapshot.json';

interface Options {
  push: boolean;
  json: boolean;
  report?: string;
  workspace: string;
  snapshot: string;
  authorized: boolean;
  confirmPublic: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Options {
  const val = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    if (i >= 0 && i + 1 < argv.length) return argv[i + 1];
    const eq = argv.find((a) => a.startsWith(`${name}=`));
    return eq ? eq.slice(name.length + 1) : undefined;
  };
  const workspace = path.resolve(val('--workspace') ?? process.env.DIORAMATES_PUBLISH_WORKSPACE ?? path.join(os.homedir(), 'Dioramates-publish'));
  const snapshot = path.resolve(val('--snapshot') ?? process.env.DIORAMATES_PUBLISH_SNAPSHOT ?? `${workspace}-snapshot`);
  return {
    push: argv.includes('--push'),
    json: argv.includes('--json'),
    report: val('--report'),
    workspace,
    snapshot,
    authorized: argv.includes('--authorized'),
    confirmPublic: argv.includes('--confirm-public'),
    help: argv.includes('--help'),
  };
}

function git(root: string, args: string[], env?: NodeJS.ProcessEnv): string {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', env: env ?? process.env, maxBuffer: 1024 * 1024 * 64 }).trim();
}
function tryGit(args: string[], env?: NodeJS.ProcessEnv): { ok: boolean; stdout: string; stderr: string; status: number | null } {
  const r = spawnSync('git', args, { encoding: 'utf8', env: env ?? process.env, maxBuffer: 1024 * 1024 * 64 });
  return { ok: r.status === 0, stdout: (r.stdout ?? '').trim(), stderr: (r.stderr ?? '').trim(), status: r.status };
}

interface RemoteInfo {
  url: string;
  provider: 'github' | 'other';
  owner?: string;
  repo?: string;
  visibility: 'public' | 'private' | 'unknown';
  apiStatus?: number;
  error?: string;
}

async function inspectRemote(url: string): Promise<RemoteInfo> {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(url);
  if (!m) return { url, provider: 'other', visibility: 'unknown', error: 'not a GitHub HTTPS URL; visibility must be confirmed manually' };
  const info: RemoteInfo = { url, provider: 'github', owner: m[1], repo: m[2], visibility: 'unknown' };
  try {
    const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(m[1])}/${encodeURIComponent(m[2])}`, {
      headers: { 'User-Agent': 'dioramates-lightweight-publisher', Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15000),
    });
    info.apiStatus = res.status;
    if (res.ok) {
      const body = (await res.json()) as { private?: boolean; visibility?: string; owner?: { login?: string }; fork?: boolean };
      if (body.private === false || body.visibility === 'public') info.visibility = 'public';
      else if (body.private === true || body.visibility === 'private' || body.visibility === 'internal') info.visibility = 'private';
      if (body.owner?.login) info.owner = body.owner.login;
    } else if (res.status === 404) {
      info.error = 'GitHub API returned 404 anonymously (private repository or missing); visibility cannot be verified as private';
    } else info.error = `GitHub API returned HTTP ${res.status}`;
  } catch (error) {
    info.error = `GitHub API visibility check failed: ${error instanceof Error ? error.message : String(error)}`;
  }
  return info;
}

function listRemoteMain(url: string): { commit: string | null; error?: string } {
  const r = tryGit(['ls-remote', '--heads', url, `refs/heads/${REMOTE_BRANCH}`]);
  if (!r.ok) return { commit: null, error: r.stderr || `git ls-remote exited ${r.status}` };
  const lines = r.stdout.split(/\r?\n/).filter(Boolean);
  if (lines.length === 0) return { commit: null };
  const commit = lines[0].split(/\s+/)[0];
  return { commit };
}

interface PublishResult {
  schemaVersion: number;
  mode: 'dry-run' | 'push';
  startedAt: string;
  finishedAt?: string;
  sourceRepository: string;
  sourceBranch: string;
  sourceCommit: string;
  sourceTree: string;
  policy: { id: string; path: string; sha256: string; reviewThresholdBytes: number; targetRemoteBytes: number };
  assetManifest: { path: string; sha256: string; excludedFiles: number; excludedBytes: number; excludedByCategory: Record<string, { files: number; bytes: number }> };
  remote: RemoteInfo & { branch: string; mainCommit: string | null; state: 'empty' | 'existing' | 'unknown'; error?: string };
  workspace: string;
  snapshotDirectory: string;
  publication: {
    includedFiles: number;
    includedBytes: number;
    snapshotFiles: number;
    snapshotBytes: number;
    maxFileBytes: number;
    largestIncluded: { path: string; bytes: number }[];
    targetBytes: number;
    withinTarget: boolean;
    overReviewThreshold: { path: string; bytes: number }[];
    refsToPush: string[];
  };
  excluded: { files: number; bytes: number; byCategory: Record<string, { files: number; bytes: number }> };
  secretScan: {
    status: 'pass' | 'fail';
    filesScanned: number;
    bytesScanned: number;
    binarySkipped: number;
    blockerCount: number;
    warningCount: number;
    warningCountsByKind: Record<string, number>;
    blockers: { file: string; line: number; kind: string; masked: string; context: string }[];
    warningsSample: { file: string; line: number; kind: string; masked: string; context: string }[];
  };
  forbiddenPaths: { path: string; kind: string; description: string }[];
  lfsFilters: string[];
  authorization: { pushRequested: boolean; authorizedFlag: boolean; confirmPublicFlag: boolean; requiresPublicConfirmation: boolean; ready: boolean };
  workspaceState?: { existed: boolean; initialized: boolean; commit?: string; tree?: string; parent?: string | null; remoteHeadBefore?: string | null; remoteHeadAfter?: string | null; remoteVerified?: boolean; pushAttempted?: boolean; pushExit?: number | null; pushOutput?: string; snapshotDigest?: string };
  blockers: string[];
  warnings: string[];
  ok: boolean;
}

function writeReport(options: Options, result: PublishResult): void {
  if (options.report) {
    const out = path.resolve(options.report);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  }
  if (options.json) console.log(JSON.stringify(result, null, 2));
  else printHuman(result);
}

function printHuman(r: PublishResult): void {
  console.log(`Dioramates lightweight publish — ${r.mode === 'dry-run' ? 'DRY RUN (no writes)' : r.mode === 'push' ? 'PUSH' : r.mode}`);
  console.log(`  source: ${r.sourceRepository} ${r.sourceBranch} @ ${r.sourceCommit} (tree ${r.sourceTree})`);
  console.log(`  policy: ${r.policy.id} (${r.policy.path}, sha256 ${r.policy.sha256.slice(0, 12)}…)`);
  console.log(`  asset manifest: ${r.assetManifest.excludedFiles} excluded files, ${formatBytes(r.assetManifest.excludedBytes)}; excluded from remote`);
  console.log(`  publish set: ${r.publication.includedFiles} project files, ${formatBytes(r.publication.includedBytes)}; with PUBLISH-SOURCE.json ${r.publication.snapshotFiles} files, ${formatBytes(r.publication.snapshotBytes)} (target < ${formatBytes(r.policy.targetRemoteBytes)}; max file ${formatBytes(r.publication.maxFileBytes)})`);
  console.log('  largest published files:');
  for (const f of r.publication.largestIncluded.slice(0, 5)) console.log(`    ${formatBytes(f.bytes).padStart(10)}  ${f.path}`);
  console.log(`  remote: ${r.remote.url} [${r.remote.provider}${r.remote.owner ? ` ${r.remote.owner}/${r.remote.repo}` : ''}; visibility ${r.remote.visibility}; main ${r.remote.state}${r.remote.mainCommit ? ` @ ${r.remote.mainCommit.slice(0, 12)}` : ''}]`);
  console.log(`  secret scan: ${r.secretScan.status.toUpperCase()} — ${r.secretScan.filesScanned} text files / ${formatBytes(r.secretScan.bytesScanned)} scanned; ${r.secretScan.blockerCount} blockers; ${r.secretScan.warningCount} warnings${Object.keys(r.secretScan.warningCountsByKind).length ? ` (${Object.entries(r.secretScan.warningCountsByKind).map(([k, v]) => `${k}:${v}`).join(', ')})` : ''}`);
  console.log(`  forbidden paths: ${r.forbiddenPaths.length}; LFS filters: ${r.lfsFilters.length}; unclassified excluded: ${r.excluded.byCategory['unclassified']?.files ?? 0}`);
  console.log(`  workspace: ${r.workspace}`);
  console.log(`  snapshot:  ${r.snapshotDirectory}`);
  console.log(`  refs planned: ${r.publication.refsToPush.join(', ')}`);
  if (r.workspaceState?.commit) {
    console.log(`  published commit: ${r.workspaceState.commit} (tree ${r.workspaceState.tree}; parent ${r.workspaceState.parent ?? 'none (root snapshot)'})`);
    console.log(`  remote main after: ${r.workspaceState.remoteHeadAfter ?? 'unknown'}; verified=${r.workspaceState.remoteVerified ?? false}; pushExit=${r.workspaceState.pushExit ?? 'n/a'}`);
  }
  if (r.warnings.length) {
    console.log(`  warnings (${r.warnings.length}):`);
    for (const w of r.warnings.slice(0, 20)) console.log(`    - ${w}`);
  }
  if (r.blockers.length) {
    console.log(`  BLOCKERS (${r.blockers.length}):`);
    for (const b of r.blockers) console.log(`    - ${b}`);
  }
  console.log(r.ok ? (r.mode === 'dry-run' ? 'PASS dry run complete; no push performed. Add --push --authorized (and --confirm-public if public) to publish.' : 'PASS lightweight snapshot pushed and remote ref verified.') : 'FAIL — nothing was pushed / publication blocked.');
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log('Usage: npm run repo:publish -- [--dry-run] [--push --authorized --confirm-public] [--json] [--report FILE] [--workspace DIR] [--snapshot DIR]');
    console.log('Default is dry-run. Pushing a public repository requires BOTH --authorized (owner authorization) and --confirm-public (owner confirmed public source publication).');
    console.log('Environment: DIORAMATES_PUBLISH_WORKSPACE, DIORAMATES_PUBLISH_SNAPSHOT.');
    return 0;
  }
  const policy: Policy = loadPolicy(ROOT);
  const startedAt = new Date().toISOString();
  const blockers: string[] = [];
  const warnings: string[] = [];

  // ── source repository integrity ──────────────────────────────────────────────────────────────
  const status = git(ROOT, ['status', '--porcelain']);
  if (status) blockers.push('production working tree is not clean; commit or preserve changes before publishing');
  const branch = git(ROOT, ['symbolic-ref', '--short', '-q', 'HEAD']);
  if (branch !== REMOTE_BRANCH) blockers.push(`source is on branch ${branch || '(detached)'} — publishing requires clean local ${REMOTE_BRANCH}`);
  const sourceCommit = git(ROOT, ['rev-parse', 'HEAD']);
  const sourceTree = git(ROOT, ['rev-parse', 'HEAD^{tree}']);
  const remoteUrl = git(ROOT, ['remote', 'get-url', 'origin']);
  if (!/^https:\/\//.test(remoteUrl)) blockers.push(`origin is not an HTTPS remote: ${remoteUrl}`);

  const tracked: TrackedFile[] = listTracked(ROOT, 'HEAD');
  const plan = planPublication(tracked, policy);

  // Asset manifest must be byte-identical to a fresh build from HEAD's excluded files.
  const expectedManifest = buildAssetManifest(ROOT, tracked);
  const manifestAbs = path.join(ROOT, MANIFEST_PATH);
  let existingManifestText = '';
  try { existingManifestText = fs.readFileSync(manifestAbs, 'utf8'); } catch { blockers.push(`${MANIFEST_PATH} is missing; run npm run assets:manifest and commit it`); }
  if (existingManifestText && existingManifestText !== manifestText(expectedManifest)) blockers.push(`${MANIFEST_PATH} is stale or differs from tracked HEAD; run npm run assets:manifest, review and commit it`);
  const manifest: AssetManifest = expectedManifest;

  const unclassified = plan.excluded.filter((e) => e.classification.category === 'unclassified');
  if (unclassified.length) blockers.push(`${unclassified.length} tracked path(s) are unclassified by policy (first: ${unclassified[0].path}); classify them before publishing`);

  const overReview = plan.included.filter((f) => f.size > policy.reviewThresholdBytes);
  if (overReview.length) blockers.push(`${overReview.length} included file(s) exceed the ${formatBytes(policy.reviewThresholdBytes)} review threshold: ${overReview.slice(0, 5).map((f) => `${f.path} (${formatBytes(f.size)})`).join('; ')}`);

  // Every included path must exist; compute snapshot facts.
  const includedWithHash = plan.included.map((f) => {
    const abs = path.join(ROOT, f.path);
    if (!fs.existsSync(abs)) { blockers.push(`included tracked file missing from working tree: ${f.path}`); return { ...f, sha256: '' }; }
    const st = fs.statSync(abs);
    if (st.size !== f.size) blockers.push(`included file size changed since checkout: ${f.path}`);
    return { ...f, sha256: sha256File(abs) };
  });
  const includedBytes = includedWithHash.reduce((s, f) => s + f.size, 0);
  const excludedBytes = plan.excluded.reduce((s, f) => s + f.size, 0);
  const excludedByCategory: Record<string, { files: number; bytes: number }> = {};
  for (const e of plan.excluded) {
    const cat = e.classification.category ?? 'unclassified';
    const b = excludedByCategory[cat] ?? { files: 0, bytes: 0 };
    b.files++; b.bytes += e.size; excludedByCategory[cat] = b;
  }
  const largestIncluded = [...includedWithHash].sort((a, b) => b.size - a.size).slice(0, 8).map((f) => ({ path: f.path, bytes: f.size }));
  const maxFileBytes = Math.max(0, ...includedWithHash.map((f) => f.size));

  // Forbidden filenames / LFS / secrets on the included set only.
  const forbidden = forbiddenPaths(plan.included);
  if (forbidden.length) blockers.push(`${forbidden.length} included path(s) match forbidden credential/profile/archive patterns (first: ${forbidden[0].path})`);
  const lfsFilters: string[] = [];
  for (const rel of ['.gitattributes']) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    for (const line of fs.readFileSync(abs, 'utf8').split(/\r?\n/)) if (/filter\s*=\s*lfs/.test(line) || /\blfs\b.*\btrack\b/.test(line)) lfsFilters.push(`${rel}: ${line.trim()}`);
  }
  if (lfsFilters.length) blockers.push(`Git LFS attributes detected; this publisher never uploads LFS objects: ${lfsFilters.join('; ')}`);
  const scan = scanFiles(ROOT, plan.included);
  if (scan.status === 'fail') blockers.push(`secret scan found ${scan.blockerCount} blocker finding(s) in included files`);
  if (scan.warningCount) warnings.push(`secret/PII scan reported ${scan.warningCount} warning finding(s) (${Object.entries(scan.warningCountsByKind).map(([k, v]) => `${k}:${v}`).join(', ')}); review docs/publishing/HISTORY-AUDIT-2026-12-15.md and the report warnings sample`);

  // ── remote inspection (read-only) ────────────────────────────────────────────────────────────
  const remoteInfo = await inspectRemote(remoteUrl);
  const remoteHeads = listRemoteMain(remoteUrl);
  const remoteState: 'empty' | 'existing' | 'unknown' = remoteHeads.error ? 'unknown' : remoteHeads.commit ? 'existing' : 'empty';
  if (remoteHeads.error) blockers.push(`cannot inspect remote main: ${remoteHeads.error}`);
  const requiresPublicConfirmation = remoteInfo.visibility !== 'private';
  const authReady = options.push && options.authorized && (!requiresPublicConfirmation || options.confirmPublic);
  if (options.push && !options.authorized) blockers.push('push requires --authorized (explicit owner authorization to publish)');
  if (options.push && requiresPublicConfirmation && !options.confirmPublic) blockers.push(`push to a ${remoteInfo.visibility} repository requires --confirm-public (explicit owner confirmation that source may be published publicly)`);

  // Workspace/snapshot paths must stay outside the production repo and be safe tool-managed locations.
  const checkOutside = (label: string, target: string): void => {
    const rel = path.relative(ROOT, target);
    if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) blockers.push(`${label} must be outside the production repository: ${target}`);
  };
  checkOutside('workspace', options.workspace);
  checkOutside('snapshot directory', options.snapshot);
  if (options.workspace === options.snapshot || options.snapshot.startsWith(options.workspace + path.sep) || options.workspace.startsWith(options.snapshot + path.sep)) blockers.push('workspace and snapshot directory must be distinct, non-nested paths');
  if (fs.existsSync(options.workspace)) {
    const st = fs.statSync(options.workspace);
    if (!st.isDirectory()) blockers.push(`workspace path is not a directory: ${options.workspace}`);
    else if (!fs.existsSync(path.join(options.workspace, PUBLISHER_MARKER))) blockers.push(`workspace exists but is not a Dioramates publishing workspace (missing ${PUBLISHER_MARKER}): ${options.workspace}`);
  }
  if (fs.existsSync(options.snapshot) && !fs.existsSync(path.join(options.snapshot, SNAPSHOT_MARKER))) blockers.push(`snapshot directory exists but was not created by this publisher (missing ${SNAPSHOT_MARKER}): ${options.snapshot}`);

  // Estimate metadata size for dry-run publication total.
  const placeholderMeta = { schemaVersion: 1, sourceCommit, sourceTree, snapshotDigest: '0'.repeat(64), policy: policy.id };
  const estimatedSnapshotBytes = includedBytes + Buffer.byteLength(JSON.stringify(placeholderMeta, null, 2)) + 2;
  const withinTarget = estimatedSnapshotBytes <= policy.targetRemoteBytes;
  if (!withinTarget) blockers.push(`publication size ${formatBytes(estimatedSnapshotBytes)} exceeds target ${formatBytes(policy.targetRemoteBytes)}`);

  const result: PublishResult = {
    schemaVersion: 1,
    mode: options.push ? 'push' : 'dry-run',
    startedAt,
    sourceRepository: ROOT,
    sourceBranch: branch,
    sourceCommit,
    sourceTree,
    policy: { id: policy.id, path: POLICY_PATH, sha256: sha256(fs.readFileSync(path.join(ROOT, POLICY_PATH))), reviewThresholdBytes: policy.reviewThresholdBytes, targetRemoteBytes: policy.targetRemoteBytes },
    assetManifest: { path: MANIFEST_PATH, sha256: fs.existsSync(manifestAbs) ? sha256File(manifestAbs) : '', excludedFiles: manifest.summary.excludedFiles, excludedBytes: manifest.summary.excludedBytes, excludedByCategory: manifest.summary.excludedByCategory },
    remote: { ...remoteInfo, branch: REMOTE_BRANCH, mainCommit: remoteHeads.commit ?? null, state: remoteState, error: remoteHeads.error ?? remoteInfo.error },
    workspace: options.workspace,
    snapshotDirectory: options.snapshot,
    publication: {
      includedFiles: plan.included.length, includedBytes, snapshotFiles: plan.included.length + 1, snapshotBytes: estimatedSnapshotBytes,
      maxFileBytes, largestIncluded, targetBytes: policy.targetRemoteBytes, withinTarget, overReviewThreshold: overReview.map((f) => ({ path: f.path, bytes: f.size })), refsToPush: [`refs/heads/${REMOTE_BRANCH}`],
    },
    excluded: { files: plan.excluded.length, bytes: excludedBytes, byCategory: excludedByCategory },
    secretScan: {
      status: scan.status, filesScanned: scan.filesScanned, bytesScanned: scan.bytesScanned, binarySkipped: scan.binarySkipped, blockerCount: scan.blockerCount, warningCount: scan.warningCount,
      warningCountsByKind: scan.warningCountsByKind,
      blockers: scan.findings.filter((f) => f.severity === 'blocker').slice(0, 50),
      warningsSample: scan.findings.filter((f) => f.severity === 'warning').slice(0, 50),
    },
    forbiddenPaths: forbidden,
    lfsFilters,
    authorization: { pushRequested: options.push, authorizedFlag: options.authorized, confirmPublicFlag: options.confirmPublic, requiresPublicConfirmation, ready: authReady },
    blockers,
    warnings,
    ok: false,
  };

  if (!options.push) {
    result.ok = blockers.length === 0;
    result.finishedAt = new Date().toISOString();
    writeReport(options, result);
    return result.ok ? 0 : 1;
  }
  if (blockers.length) {
    result.finishedAt = new Date().toISOString();
    writeReport(options, result);
    return 1;
  }

  // ── push: build the lightweight snapshot and fast-forward the publisher workspace ─────────────
  const ws = options.workspace;
  const snapshotDir = options.snapshot;
  let staging: string | null = null;
  let indexFile: string | null = null;
  let workspaceInitialized = false;
  try {
    const existed = fs.existsSync(ws);
    if (!existed) {
      fs.mkdirSync(ws, { recursive: true });
      const init = spawnSync('git', ['init', '--bare', ws], { encoding: 'utf8' });
      if (init.status !== 0) throw new Error(`git init --bare workspace failed: ${init.stderr}`);
      workspaceInitialized = true;
      fs.writeFileSync(path.join(ws, PUBLISHER_MARKER), `${JSON.stringify({ schemaVersion: 1, tool: 'tools/repo/publish.ts', policy: policy.id, remoteUrl, remoteBranch: REMOTE_BRANCH, createdAt: new Date().toISOString() }, null, 2)}\n`);
      const addRemote = tryGit(['--git-dir', ws, 'remote', 'add', 'origin', remoteUrl]);
      if (!addRemote.ok) throw new Error(`cannot configure workspace origin: ${addRemote.stderr}`);
    } else {
      if (!fs.existsSync(path.join(ws, PUBLISHER_MARKER))) throw new Error(`workspace missing ${PUBLISHER_MARKER}`);
      const marker = JSON.parse(fs.readFileSync(path.join(ws, PUBLISHER_MARKER), 'utf8')) as { policy?: string; remoteUrl?: string };
      if (marker.policy !== policy.id) throw new Error(`workspace policy mismatch (${marker.policy ?? 'missing'} != ${policy.id})`);
      const wsRemote = tryGit(['--git-dir', ws, 'remote', 'get-url', 'origin']);
      if (!wsRemote.ok || wsRemote.stdout !== remoteUrl) throw new Error(`workspace origin (${wsRemote.stdout || wsRemote.stderr}) does not match production origin (${remoteUrl})`);
    }
    // Set commit identity from the production repo configuration.
    // Commit identity: defaults to the production repo's configured identity; env overrides allow a GitHub noreply
    // address so a private personal email is not published in remote commit metadata.
    const userName = process.env.DIORAMATES_PUBLISH_NAME || tryGit(['-C', ROOT, 'config', 'user.name']).stdout || 'Dioramates Publisher';
    const userEmail = process.env.DIORAMATES_PUBLISH_EMAIL || tryGit(['-C', ROOT, 'config', 'user.email']).stdout || 'publisher@localhost';
    for (const [k, v] of [['user.name', userName], ['user.email', userEmail]] as const) {
      const c = tryGit(['--git-dir', ws, 'config', k, v]);
      if (!c.ok) throw new Error(`cannot configure workspace ${k}: ${c.stderr}`);
    }

    // Establish the fast-forward base; refuse foreign or non-lightweight remote history.
    let base: string | null = null;
    if (remoteHeads.commit) {
      base = remoteHeads.commit;
      const fetched = tryGit(['--git-dir', ws, 'fetch', '--no-tags', 'origin', `refs/heads/${REMOTE_BRANCH}:refs/remotes/origin/${REMOTE_BRANCH}`]);
      if (!fetched.ok) throw new Error(`cannot fetch existing remote main for fast-forward inspection: ${fetched.stderr}`);
      const fetchedHead = tryGit(['--git-dir', ws, 'rev-parse', `refs/remotes/origin/${REMOTE_BRANCH}`]).stdout;
      if (fetchedHead !== remoteHeads.commit) throw new Error(`remote main moved during inspection (${remoteHeads.commit} -> ${fetchedHead}); refusing to proceed`);
      const marker = tryGit(['--git-dir', ws, 'show', `${base}:PUBLISH-SOURCE.json`]);
      if (!marker.ok) throw new Error('existing remote main is not a lightweight Dioramates publication (missing PUBLISH-SOURCE.json); refusing to overwrite unknown history');
      let prior: { schemaVersion?: number; policy?: string };
      try { prior = JSON.parse(marker.stdout) as { schemaVersion?: number; policy?: string }; } catch { throw new Error('existing PUBLISH-SOURCE.json is not valid JSON; refusing to proceed'); }
      if (prior.schemaVersion !== 1 || prior.policy !== policy.id) throw new Error(`existing remote publication uses an incompatible schema/policy (${prior.schemaVersion}/${prior.policy}); refusing to proceed`);
      const remoteTree = tryGit(['--git-dir', ws, 'ls-tree', '-r', '-l', base]);
      if (!remoteTree.ok) throw new Error(`cannot inspect existing remote tree: ${remoteTree.stderr}`);
      let priorMax = 0;
      for (const line of remoteTree.stdout.split(/\r?\n/)) {
        const m = /^\S+\s+\S+\s+\S+\s+(\d+)\t/.exec(line);
        if (m) priorMax = Math.max(priorMax, Number(m[1]));
      }
      if (priorMax > policy.hardFileLimitBytes) throw new Error(`existing remote tree already contains a blob above the ${formatBytes(policy.hardFileLimitBytes)} hard limit; aborting`);
    }

    // Staging directory outside the production repository; never reuse an unrelated directory.
    if (fs.existsSync(snapshotDir)) {
      if (!fs.existsSync(path.join(snapshotDir, SNAPSHOT_MARKER))) throw new Error(`snapshot directory is not publisher-managed: ${snapshotDir}`);
    }
    staging = `${snapshotDir}.staging-${process.pid}-${Date.now()}`;
    if (fs.existsSync(staging)) throw new Error(`staging path already exists: ${staging}`);
    fs.mkdirSync(staging, { recursive: true });
    for (const file of plan.included) {
      const src = path.join(ROOT, file.path);
      const dst = path.join(staging, file.path);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }

    // Canonical snapshot digest over published project files (before generated provenance metadata): Git blob ids,
    // independent of Windows autocrlf checkout differences, so anyone can recompute it from the remote tree.
    const headBlobs = new Map(git(ROOT, ['ls-tree', '-r', '-z', 'HEAD']).split('\0').filter(Boolean).map((row) => {
      const [meta, p] = row.split('\t');
      return [p, meta.split(' ')[2]] as const;
    }));
    const missingBlob = includedWithHash.find((f) => !headBlobs.get(f.path));
    if (missingBlob) throw new Error(`included file has no HEAD blob id: ${missingBlob.path}`);
    const snapshotDigest = sha256(includedWithHash.map((f) => `${headBlobs.get(f.path)}  ${f.path}\n`).sort().join(''));
    const publishedAt = new Date().toISOString();
    const metadata = {
      schemaVersion: 1,
      publisher: 'tools/repo/publish.ts',
      policy: policy.id,
      sourceRepository: 'Dioramates',
      sourceRepositoryUrl: remoteUrl,
      sourceBranch: branch,
      sourceCommit,
      sourceTree,
      publishedAt,
      previousPublicationCommit: base,
      remote: remoteUrl,
      remoteBranch: REMOTE_BRANCH,
      includedFiles: plan.included.length,
      includedBytes,
      excludedFiles: plan.excluded.length,
      excludedBytes,
      assetManifest: MANIFEST_PATH,
      assetManifestSha256: result.assetManifest.sha256,
      snapshotDigest,
      snapshotDigestAlgorithm: 'sha256 over sorted "<git-blob-sha1>  <relative-path>\\n" lines for included project files (excluding PUBLISH-SOURCE.json); recomputable from git ls-tree HEAD',
      history: 'Lightweight filtered snapshot. The complete production Git history is local-only and not included in this remote. Large production assets, generated evidence, recovery archives and unapproved candidates are excluded and recorded in publishing/asset-manifest.json; restore them from the owner asset directory/recovery backup.',
    };
    const metadataText = `${JSON.stringify(metadata, null, 2)}\n`;
    fs.writeFileSync(path.join(staging, 'PUBLISH-SOURCE.json'), metadataText);
    result.publication.snapshotBytes = includedBytes + Buffer.byteLength(metadataText);
    result.publication.snapshotFiles = plan.included.length + 1;
    result.workspaceState = { existed, initialized: workspaceInitialized, snapshotDigest };

    // Load the staged snapshot into the bare workspace with a temporary index (no checkout/reset of any user tree).
    indexFile = path.join(os.tmpdir(), `dioramates-publish-index-${process.pid}-${Date.now()}`);
    const env: NodeJS.ProcessEnv = { ...process.env, GIT_DIR: ws, GIT_WORK_TREE: staging, GIT_INDEX_FILE: indexFile };
    // Remove inherited Git repository overrides that could redirect object writes.
    for (const key of ['GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR', 'GIT_PREFIX', 'GIT_NAMESPACE']) delete env[key];
    const add = spawnSync('git', ['add', '-A', '--', '.'], { cwd: staging, env, encoding: 'utf8' });
    if (add.status !== 0) throw new Error(`staging git add failed: ${(add.stderr ?? '').trim()}`);
    const writeTree = spawnSync('git', ['write-tree'], { cwd: staging, env, encoding: 'utf8' });
    if (writeTree.status !== 0) throw new Error(`git write-tree failed: ${(writeTree.stderr ?? '').trim()}`);
    const tree = writeTree.stdout.trim();
    if (!/^[0-9a-f]{40}$/.test(tree)) throw new Error(`unexpected tree id: ${tree}`);
    fs.rmSync(indexFile, { force: true }); indexFile = null;

    // Verify the staged tree contains exactly the planned files (plus PUBLISH-SOURCE.json) and nothing excluded.
    const treeList = spawnSync('git', ['--git-dir', ws, 'ls-tree', '-r', '--name-only', '-z', tree], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (treeList.status !== 0) throw new Error(`cannot list staged tree: ${treeList.stderr}`);
    const stagedPaths = treeList.stdout.split('\0').filter(Boolean);
    const expectedPaths = [...plan.included.map((f) => f.path), 'PUBLISH-SOURCE.json'].sort();
    const stagedSorted = [...stagedPaths].sort();
    if (stagedSorted.length !== expectedPaths.length || stagedSorted.some((p, i) => p !== expectedPaths[i])) throw new Error('staged tree file list does not match the audited include plan');
    const excludedSet = new Set(plan.excluded.map((f) => f.path));
    for (const p of stagedPaths) if (excludedSet.has(p)) throw new Error(`excluded path leaked into staged tree: ${p}`);

    const message = `Publish Dioramates lightweight snapshot from local main ${sourceCommit.slice(0, 12)}\n\nSource commit: ${sourceCommit}\nSource tree: ${sourceTree}\nPolicy: ${policy.id}\nPublished files: ${plan.included.length} + PUBLISH-SOURCE.json (${formatBytes(result.publication.snapshotBytes)})\nExcluded local-only assets/evidence: ${plan.excluded.length} files (${formatBytes(excludedBytes)})\n\nThis is a fresh lightweight snapshot history; the full production history remains local and is not pushed.\n`;
    const msgFile = path.join(os.tmpdir(), `dioramates-publish-msg-${process.pid}-${Date.now()}.txt`);
    fs.writeFileSync(msgFile, message);
    const commitArgs = ['--git-dir', ws, 'commit-tree', tree];
    if (base) commitArgs.push('-p', base);
    commitArgs.push('-F', msgFile);
    const commitResult = spawnSync('git', commitArgs, { encoding: 'utf8' });
    fs.rmSync(msgFile, { force: true });
    if (commitResult.status !== 0) throw new Error(`git commit-tree failed: ${(commitResult.stderr ?? '').trim()}`);
    const commit = commitResult.stdout.trim();
    result.workspaceState.commit = commit;
    result.workspaceState.tree = tree;
    result.workspaceState.parent = base;

    // Tool marker in the materialized snapshot (created after write-tree; never part of the Git tree).
    fs.writeFileSync(path.join(staging, SNAPSHOT_MARKER), `${JSON.stringify({ schemaVersion: 1, tool: 'tools/repo/publish.ts', workspace: ws, commit, tree, sourceCommit, publishedAt, remote: remoteUrl }, null, 2)}\n`);

    // Replace the tool-managed snapshot directory with this audited export.
    if (fs.existsSync(snapshotDir)) fs.rmSync(snapshotDir, { recursive: true, force: true });
    fs.renameSync(staging, snapshotDir); staging = null;

    const upd = tryGit(['--git-dir', ws, 'update-ref', `refs/heads/${REMOTE_BRANCH}`, commit]);
    if (!upd.ok) throw new Error(`cannot update workspace main: ${upd.stderr}`);

    result.workspaceState.pushAttempted = true;
    result.workspaceState.remoteHeadBefore = base;
    // Non-force push of main only. No --force, no other refspecs, no tags/branches/recovery refs.
    const push = spawnSync('git', ['--git-dir', ws, 'push', '--porcelain', 'origin', `refs/heads/${REMOTE_BRANCH}:refs/heads/${REMOTE_BRANCH}`], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 16 });
    result.workspaceState.pushExit = push.status;
    result.workspaceState.pushOutput = `${push.stdout ?? ''}${push.stderr ?? ''}`.trim().slice(0, 4000);
    const after = listRemoteMain(remoteUrl);
    result.workspaceState.remoteHeadAfter = after.commit;
    result.workspaceState.remoteVerified = after.commit === commit;
    if (push.status !== 0) {
      result.blockers.push(`non-force push failed (exit ${push.status}); remote main is ${after.commit ?? 'absent'}. Workspace commit ${commit} is retained. Never use force; resolve remote/network cause first.`);
    } else if (!result.workspaceState.remoteVerified) {
      result.blockers.push(`push reported success but remote main (${after.commit ?? 'absent'}) != published commit ${commit}; investigate before declaring synchronized`);
    } else {
      fs.writeFileSync(path.join(snapshotDir, 'PUBLISH-RESULT.json'), `${JSON.stringify({ sourceCommit, sourceTree, workspaceCommit: commit, tree, parent: base, remoteUrl, remoteBranch: REMOTE_BRANCH, remoteHeadAfter: after.commit, verified: true, pushedAt: new Date().toISOString() }, null, 2)}\n`);
    }
    result.ok = result.blockers.length === 0;
    result.finishedAt = new Date().toISOString();
    writeReport(options, result);
    return result.ok ? 0 : 1;
  } catch (error) {
    result.blockers.push(error instanceof Error ? error.message : String(error));
    result.ok = false;
    result.finishedAt = new Date().toISOString();
    writeReport(options, result);
    return 1;
  } finally {
    if (indexFile && fs.existsSync(indexFile)) fs.rmSync(indexFile, { force: true });
    if (staging && fs.existsSync(staging)) fs.rmSync(staging, { recursive: true, force: true });
  }
}

process.exitCode = await main();
