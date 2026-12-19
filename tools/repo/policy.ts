/**
 * Shared policy, classification, secret-scan and Git helpers for Dioramates repository publishing.
 * Policy is data in publishing/policy.json; this module only interprets it. Everything here is read-only
 * with respect to the production repository and its history.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const POLICY_PATH = 'publishing/policy.json';
export const MANIFEST_PATH = 'publishing/asset-manifest.json';

export type Category =
  | 'source-asset'
  | 'runtime-asset-local'
  | 'reference-asset'
  | 'generated-evidence'
  | 'pending-review'
  | 'recovery-archive'
  | 'unclassified';

export interface CategoryPolicy {
  kind: string;
  description: string;
  restoreByDefault: boolean;
  requiredForRuntime: boolean;
  requiredForTests: boolean;
  requiredForStudio: boolean;
  defaultRequiredBy?: string[];
}

export interface LocalOnlyEntry {
  path: string;
  category: string;
  reason: string;
}

export interface RecoveryArchiveEntry {
  path: string;
  role: string;
  trackedInGit: boolean;
}

export interface Policy {
  schemaVersion: number;
  id: string;
  description: string;
  reviewThresholdBytes: number;
  reviewThresholdNote: string;
  hardFileLimitBytes: number;
  targetRemoteBytes: number;
  includeRoots: string[];
  assetTextExtensions: string[];
  reportIncludePrefixes: string[];
  reportExcludePrefixes?: string[];
  reportExcludeNote?: string;
  /** Binary evidence extensions under reports/ that always stay local-only, even inside selected report prefixes. */
  reportExcludeBinaryExtensions?: string[];
  reportIncludeSuffixes: string[];
  reportIncludeFiles: string[];
  publicAssetMaxBytes: number;
  runtimeAssetIncludeNote: string;
  categories: Record<Category, CategoryPolicy>;
  localOnlyUntracked: LocalOnlyEntry[];
  recoveryArchives: RecoveryArchiveEntry[];
}

export interface Classification {
  include: boolean;
  category: Category | null;
  rule: string;
  reason: string;
}

export interface TrackedFile {
  path: string;
  size: number;
}

export interface ManifestDependency {
  requiredBy: string[];
  derivedFrom: string[];
}

export interface ManifestAsset {
  path: string;
  id: string;
  bytes: number;
  sha256: string;
  category: Category;
  kind: string;
  classification: 'source' | 'runtime' | 'reference' | 'evidence' | 'pending-review' | 'recovery-archive' | 'unclassified';
  requiredForRuntime: boolean;
  requiredForTests: boolean;
  requiredForStudio: boolean;
  restoreByDefault: boolean;
  restoration: {
    command: string;
    sourceRelativePath: string;
    note: string;
  };
  dependencies: ManifestDependency;
}

export interface AssetManifest {
  schemaVersion: number;
  policy: string;
  policySha256: string;
  generatedBy: string;
  reviewThresholdBytes: number;
  restoreCommand: string;
  note: string;
  summary: {
    excludedFiles: number;
    excludedBytes: number;
    excludedByCategory: Record<string, { files: number; bytes: number }>;
    promotedTestEvidence: { files: number; bytes: number };
  };
  assets: ManifestAsset[];
  localOnlyUntracked: LocalOnlyEntry[];
  recoveryArchives: RecoveryArchiveEntry[];
}

export const RESTORE_COMMAND = 'npm run assets:restore -- --from <owner-asset-directory-or-recovery-backup>';

export function loadPolicy(root = ROOT): Policy {
  return JSON.parse(fs.readFileSync(path.join(root, POLICY_PATH), 'utf8')) as Policy;
}

export function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export function sha256File(file: string): string {
  return sha256(fs.readFileSync(file));
}

export function normalizeRel(relPath: string): string {
  return relPath.replace(/\\/g, '/').replace(/^\.\//, '');
}

function extLower(relPath: string): string {
  const base = relPath.slice(relPath.lastIndexOf('/') + 1).toLowerCase();
  const i = base.lastIndexOf('.');
  return i > 0 ? base.slice(i) : '';
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GiB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} B`;
}

/** Trimmed tracked-file list from a Git tree-ish (defaults to HEAD) or, for manifest generation, the index. */
export function listTracked(root: string, rev = 'HEAD'): TrackedFile[] {
  const git = (args: string[]) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 128 });
  let paths: string[];
  if (rev === 'INDEX') {
    paths = git(['ls-files', '-z']).split('\0').filter(Boolean);
  } else {
    paths = git(['ls-tree', '-r', '-z', '--name-only', rev]).split('\0').filter(Boolean);
  }
  return paths.map((rel) => {
    const abs = path.join(root, rel);
    let size = 0;
    try {
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) throw new Error(`symlink tracking is not supported by the lightweight publisher: ${rel}`);
      size = st.size;
    } catch (error) {
      throw new Error(`tracked file missing from working tree: ${rel} (${String(error)})`);
    }
    return { path: normalizeRel(rel), size };
  });
}

/** Pure classification from path + size. The order of rules is the policy: first match wins. */
export function classifyTrackedPath(relPath: string, size: number, policy: Policy): Classification {
  const p = normalizeRel(relPath);
  const excluded = (category: Category, rule: string, reason: string): Classification => ({ include: false, category, rule, reason });
  const included = (rule: string): Classification => ({ include: true, category: null, rule, reason: 'published in the lightweight snapshot' });

  if (p.startsWith('candidates/')) {
    return excluded('pending-review', 'candidates/*', 'unapproved candidate queue is never published');
  }
  if (p.startsWith('reports/')) {
    if ((policy.reportExcludePrefixes ?? []).some((prefix) => p.startsWith(prefix))) {
      return excluded('generated-evidence', 'bulk QA renders inside selected report directories', 'bulk per-angle QA renders are local-only even when their parent report is selected');
    }
    // Screenshots, renders, contact sheets and recordings are generated evidence. The lightweight snapshot keeps
    // report Markdown and selected numeric/text records, not heavy binary attachments.
    if ((policy.reportExcludeBinaryExtensions ?? []).includes(extLower(p))) {
      return excluded('generated-evidence', 'report binary attachment', 'screenshots, renders, contact sheets and recordings under reports/ are local-only generated evidence');
    }
    if (policy.reportIncludePrefixes.some((prefix) => p.startsWith(prefix))) return included('selected-report-evidence');
    if (policy.reportIncludeSuffixes.some((suffix) => p.endsWith(suffix))) return included('selected-report-markdown');
    if (policy.reportIncludeFiles.includes(p)) return included('selected-report-file');
    return excluded('generated-evidence', 'reports/* (not selected)', 'bulk reports/QA evidence is local-only');
  }
  if (p.startsWith('public/assets/')) {
    if (size > policy.publicAssetMaxBytes) {
      return excluded('runtime-asset-local', `public/assets/* > ${policy.publicAssetMaxBytes} bytes`, 'essential runtime GLB above the lightweight per-file threshold; local asset store');
    }
    return included('runtime-asset');
  }
  if (p.startsWith('assets/')) {
    if (p.startsWith('assets/golden/')) return included('approval-record');
    if (p.startsWith('assets/creature/collection-boards/')) {
      return excluded('generated-evidence', 'assets/creature/collection-boards/*', 'generated collection boards/QA evidence');
    }
    if (p.startsWith('assets/creature/collection-boards-recovery/') || p.startsWith('assets/creature/variants-recovery/')) {
      return excluded('recovery-archive', 'assets/creature/*-recovery/*', 'recovery archive copies are local-only');
    }
    if (policy.assetTextExtensions.includes(extLower(p)) && size <= policy.reviewThresholdBytes) {
      return included('asset-config-text');
    }
    if (p.startsWith('assets/references/') || p.startsWith('assets/concepts/')) {
      return excluded('reference-asset', 'assets/references/* or assets/concepts/* (binary)', 'third-party mood/concept references stay local');
    }
    return excluded('source-asset', 'assets/* binary production input', 'raw/source production assets stay in the local asset store');
  }
  if (policy.includeRoots.some((root) => p === root || p.startsWith(`${root.replace(/\/$/, '')}/`))) {
    return included('project-root');
  }
  if (!p.includes('/')) return included('repository-root-file');
  return excluded('unclassified', 'no matching include/exclude rule', 'unclassified tracked path: blocked until explicitly classified');
}

export function defaultRestoreCommand(policy: Policy, category: Category): string {
  const meta = policy.categories[category];
  return meta.restoreByDefault ? RESTORE_COMMAND : `${RESTORE_COMMAND} --category ${category}`;
}

/** Plans the lightweight snapshot from a tracked-file list and policy. Never touches the filesystem beyond stat data. */
export function planPublication(files: TrackedFile[], policy: Policy) {
  const included: (TrackedFile & { rule: string })[] = [];
  const excluded: (TrackedFile & { classification: Classification })[] = [];
  for (const file of files) {
    const cls = classifyTrackedPath(file.path, file.size, policy);
    if (cls.include) included.push({ ...file, rule: cls.rule });
    else excluded.push({ ...file, classification: cls });
  }
  included.sort((a, b) => a.path.localeCompare(b.path));
  excluded.sort((a, b) => a.path.localeCompare(b.path));
  return { included, excluded };
}

// ── Secret / private-data scanning ────────────────────────────────────────────────────────────────
export interface SecretPattern {
  kind: string;
  severity: 'blocker' | 'warning';
  regex: RegExp;
  description: string;
}

/** Patterns run against decoded text of included files (and audited against reachable history separately). */
export const SECRET_PATTERNS: SecretPattern[] = [
  { kind: 'github-token', severity: 'blocker', regex: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})\b/g, description: 'GitHub token' },
  { kind: 'openai-anthropic-key', severity: 'blocker', regex: /\bsk-(?:ant-|proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g, description: 'OpenAI/Anthropic-style secret key' },
  { kind: 'aws-access-key', severity: 'blocker', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, description: 'AWS access key id' },
  { kind: 'google-api-key', severity: 'blocker', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g, description: 'Google API key' },
  { kind: 'slack-token', severity: 'blocker', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, description: 'Slack token' },
  { kind: 'stripe-key', severity: 'blocker', regex: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g, description: 'Stripe secret key' },
  { kind: 'private-key', severity: 'blocker', regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/g, description: 'PEM private key' },
  { kind: 'jwt', severity: 'blocker', regex: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, description: 'JSON Web Token' },
  { kind: 'bearer-token', severity: 'blocker', regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{24,}/g, description: 'literal bearer token' },
  { kind: 'url-basic-auth', severity: 'blocker', regex: /https?:\/\/[A-Za-z0-9._%+-]+:[^@\s/]+@[A-Za-z0-9.-]+/g, description: 'credentials in URL' },
  { kind: 'secret-assignment', severity: 'blocker', regex: /\b(?:api[_-]?key|apikey|client[_-]?secret|access[_-]?token|refresh[_-]?token|auth[_-]?token|secret[_-]?key|password|passwd|pwd)\b\s*[:=]\s*["']?[A-Za-z0-9_\-./+=]{12,}["']?/gi, description: 'literal credential assignment' },
  { kind: 'cookie-header', severity: 'blocker', regex: /\b(?:Cookie|Set-Cookie)\s*:\s*[A-Za-z0-9_-]+=[^;\s]{8,}/gi, description: 'literal cookie header' },
  { kind: 'email', severity: 'warning', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, description: 'email address (review PII)' },
  { kind: 'local-user-path', severity: 'warning', regex: /\b[A-Za-z]:[\\/]+Users[\\/]+[^\\/\s"'`]+/g, description: 'absolute local user path (review machine-specific data)' },
];

export interface ScanFinding {
  kind: string;
  severity: 'blocker' | 'warning';
  file: string;
  line: number;
  masked: string;
  context: string;
}

export interface SecretScanResult {
  status: 'pass' | 'fail';
  filesScanned: number;
  bytesScanned: number;
  binarySkipped: number;
  blockerCount: number;
  warningCount: number;
  findings: ScanFinding[];
  warningCountsByKind: Record<string, number>;
}

export function maskFinding(raw: string): string {
  if (raw.length <= 10) return '***';
  if (raw.startsWith('C:') || raw.startsWith('c:')) return raw.split(/[\\/]/).slice(0, 3).join('/') + '/<user>';
  return `${raw.slice(0, 3)}…${raw.slice(-2)} (${raw.length})`;
}

export function isTextFile(relPath: string): boolean {
  const base = relPath.slice(relPath.lastIndexOf('/') + 1).toLowerCase();
  if (base === '.gitignore' || base === '.gitattributes' || base === '.npmrc' || base === '.env') return true;
  const ext = extLower(relPath);
  return [
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.jsonc', '.md', '.txt', '.yml', '.yaml', '.toml', '.css', '.html',
    '.py', '.ps1', '.sh', '.bat', '.cmd', '.csv', '.xml', '.svg', '.ini', '.cfg', '.conf', '.log', '.gitignore', '.gitattributes',
  ].includes(ext);
}

export function scanTextForSecrets(text: string, file: string): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length > 4000) continue;
    for (const pattern of SECRET_PATTERNS) {
      pattern.regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      let count = 0;
      while ((m = pattern.regex.exec(line)) !== null && count < 3) {
        count++;
        if (m[0].length === 0) break;
        if (pattern.kind === 'email') {
          const email = m[0].toLowerCase();
          if (/@(?:types|vitest|vitejs|dimforge|gltf-transform|electron|google|anthropic|openai|opencode|modelcontextprotocol|babel|esbuild|rollup|jridgewell|sinclair|smithy|aws-sdk|isaacs|npmcli|pkgjs|sindresorhus|szmarczak|tootallnate|gar|humanwhocodes|nodelib|ungap|xmldom|yarnpkg|csstools|ampproject|bcoe|cspotcode|tsconfig|webassemblyjs|xtuc|discoveryjs|leichtgewicht|nicolo|trysound|bufbuild|connectrpc|grpc|opentelemetry|protobufjs|eslint|humanfs|nolyfill|pkgr|vue|cypress|testing-library|floating-ui|popperjs|radix-ui|react|tanstack|trpc|uppy|xterm|zowe)\b/.test(email)
            || /@(?:example|users\.noreply\.github)\.(?:com|org)$/.test(email)
            || /^(?:i@izs\.me|her…|.*\.(?:png|jpg|py|md)$)/.test(email)
            || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) continue;
        }
        findings.push({
          kind: pattern.kind,
          severity: pattern.severity,
          file,
          line: i + 1,
          masked: pattern.kind === 'email' ? maskFinding(m[0]) : maskFinding(m[0]),
          context: line.slice(Math.max(0, (m.index ?? 0) - 40), Math.min(line.length, (m.index ?? 0) + m[0].length + 40)).trim().slice(0, 140),
        });
      }
    }
  }
  return findings;
}

/** Scans selected tracked files in the working tree. Binary files are skipped (reported by count), never decoded. */
export function scanFiles(root: string, files: TrackedFile[]): SecretScanResult {
  const findings: ScanFinding[] = [];
  let filesScanned = 0;
  let bytesScanned = 0;
  let binarySkipped = 0;
  for (const file of files) {
    if (!isTextFile(file.path)) { binarySkipped++; continue; }
    if (file.size > 8 * 1024 * 1024) { binarySkipped++; continue; }
    const buf = fs.readFileSync(path.join(root, file.path));
    if (buf.includes(0)) { binarySkipped++; continue; }
    bytesScanned += buf.length;
    filesScanned++;
    findings.push(...scanTextForSecrets(buf.toString('utf8'), file.path));
  }
  const warningCountsByKind: Record<string, number> = {};
  for (const f of findings) if (f.severity === 'warning') warningCountsByKind[f.kind] = (warningCountsByKind[f.kind] ?? 0) + 1;
  const blockerCount = findings.filter((f) => f.severity === 'blocker').length;
  return {
    status: blockerCount === 0 ? 'pass' : 'fail',
    filesScanned,
    bytesScanned,
    binarySkipped,
    blockerCount,
    warningCount: findings.length - blockerCount,
    findings,
    warningCountsByKind,
  };
}

/** Forbidden names for files entering the lightweight snapshot (credentials, real saves/settings, profiles, backups). */
export const FORBIDDEN_PUBLISH_PATTERNS: { kind: string; regex: RegExp; description: string }[] = [
  { kind: 'dotenv', regex: /(^|\/)\.env(\.|$)/i, description: 'environment file' },
  { kind: 'secret-file', regex: /(^|\/)(credentials?|secrets?|id_rsa|id_ed25519|\.npmrc|\.netrc)(\.|\/|$)/i, description: 'credential/secret file' },
  { kind: 'key-file', regex: /\.(pem|key|p12|pfx|keystore|jks)$/i, description: 'private key / keystore' },
  { kind: 'profile-or-save', regex: /(^|\/)(save\.json|settings\.json|Local State|Preferences|Cookies|Login Data|Trust Tokens[^/]*|tmp-profile|profile-\d+|profiles\/|global-config\.snapshot\.yml|effective-settings\.json|config\.yml\.bak)(\/|$)/i, description: 'local save/profile/config snapshot' },
  { kind: 'backup-archive', regex: /\.(bundle|tar|tgz|zip|7z|rar)$/i, description: 'recovery bundle/archive' },
  // `release` is only generated output at the repository root. Legitimate source/docs trees such as tools/release/,
  // docs/release/ and reports/production/release/ use that word as a namespace and must not be blocked by filename.
  { kind: 'generated-output', regex: /^release\/|(^|\/)(node_modules|dist|tmp)\//, description: 'generated output or scratch' },
];

export function forbiddenPaths(files: TrackedFile[]): { path: string; kind: string; description: string }[] {
  const out: { path: string; kind: string; description: string }[] = [];
  for (const f of files) {
    for (const rule of FORBIDDEN_PUBLISH_PATTERNS) {
      if (rule.regex.test(f.path)) out.push({ path: f.path, kind: rule.kind, description: rule.description });
    }
  }
  return out;
}
