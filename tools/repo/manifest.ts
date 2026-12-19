/**
 * Machine-readable excluded-asset manifest builder, verifier, restorer and exporter.
 * Assets are never fabricated: restoration copies only files whose size and SHA-256 match the manifest.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  MANIFEST_PATH, POLICY_PATH, ROOT, RESTORE_COMMAND, classifyTrackedPath, defaultRestoreCommand, formatBytes, loadPolicy,
  listTracked, normalizeRel, planPublication, sha256, sha256File, type AssetManifest, type Category, type CategoryPolicy, type ManifestAsset,
  type TrackedFile,
} from './policy.ts';

function classificationKind(meta: CategoryPolicy): ManifestAsset['classification'] {
  switch (meta.kind) {
    case 'source': return 'source';
    case 'runtime': return 'runtime';
    case 'reference': return 'reference';
    case 'review': return 'pending-review';
    case 'archive': return 'recovery-archive';
    case 'unclassified': return 'unclassified';
    default: return 'evidence';
  }
}

export function loadManifest(root = ROOT): AssetManifest {
  return JSON.parse(fs.readFileSync(path.join(root, MANIFEST_PATH), 'utf8')) as AssetManifest;
}

export function manifestText(manifest: AssetManifest): string {
  // Keep top-level metadata readable while canonicalising every asset entry to one compact JSON line. This keeps the
  // manifest below the 10 MiB per-file publication threshold as the local asset store grows and makes regeneration
  // diffs reviewable one asset per line. The output is deterministic and remains a single ordinary JSON document.
  const { assets, ...metadata } = manifest;
  const metadataBody = JSON.stringify(metadata, null, 2).slice(0, -1);
  const rows = assets.map((asset) => `    ${JSON.stringify(asset)}`).join(',\n');
  const assetsBlock = assets.length ? `[\n${rows}\n  ]` : '[]';
  return `${metadataBody},\n  "assets": ${assetsBlock}\n}\n`;
}

/**
 * Evidence files that included tests/registries require to exist locally: skills.test.ts checks every implementation
 * and evidence path of used/validated skills; techniques.test.ts checks evidence of every technique and implementation
 * files of validated techniques. These stay excluded from the lightweight GitHub snapshot (bulk evidence is local),
 * but are promoted to restoreByDefault / requiredForTests so a default assets:restore produces a fully green clone.
 * Directories referenced as evidence (e.g. reports/trees/qa) promote the excluded files beneath them so the directory
 * exists after restore (Git cannot track empty directories).
 */
function collectTestReferencedEvidence(root: string): { files: Set<string>; dirs: Set<string> } {
  const files = new Set<string>();
  const dirs = new Set<string>();
  const add = (ref: unknown): void => {
    if (typeof ref !== 'string' || !ref) return;
    const rel = normalizeRel(ref);
    const abs = path.join(root, rel);
    try {
      const st = fs.statSync(abs);
      if (st.isDirectory()) dirs.add(rel.replace(/\/$/, ''));
      else if (st.isFile()) files.add(rel);
    } catch { /* missing evidence is reported by the owning test; nothing to restore */ }
  };
  try {
    const skills = JSON.parse(fs.readFileSync(path.join(root, 'content/skills.json'), 'utf8')) as { skills?: Record<string, { status?: string; uses?: { implementation?: string[]; evidence?: string[] }[] }> };
    for (const skill of Object.values(skills.skills ?? {})) {
      if (!['used', 'validated'].includes(skill.status ?? '')) continue;
      for (const use of skill.uses ?? []) for (const ref of [...(use.implementation ?? []), ...(use.evidence ?? [])]) add(ref);
    }
  } catch { /* optional in synthetic trees */ }
  try {
    const tech = JSON.parse(fs.readFileSync(path.join(root, 'content/techniques.json'), 'utf8')) as { techniques?: Record<string, { status?: string; implementation?: { files?: string[] }; evidence?: string[] }> };
    for (const technique of Object.values(tech.techniques ?? {})) {
      if (technique.status === 'validated') for (const ref of technique.implementation?.files ?? []) add(ref);
      for (const ref of technique.evidence ?? []) add(ref);
    }
  } catch { /* optional in synthetic trees */ }
  return { files, dirs };
}

/** Builds the deterministic excluded-asset manifest from tracked files currently present in the working tree. */
export function buildAssetManifest(root = ROOT, tracked?: TrackedFile[]): AssetManifest {
  const policy = loadPolicy(root);
  const files = tracked ?? listTrackedForManifest(root);
  const plan = planPublication(files, policy);

  // Included text corpus used to record which published files depend on each restored asset.
  const corpus: { path: string; text: string }[] = [];
  for (const f of plan.included) {
    if (f.size > 2 * 1024 * 1024) continue;
    if (!/\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|txt|ya?ml|toml|html|css|py|ps1|sh|csv|xml|gitignore|gitattributes)$/i.test(f.path)) continue;
    const buf = fs.readFileSync(path.join(root, f.path));
    if (buf.includes(0)) continue;
    corpus.push({ path: f.path, text: buf.toString('utf8') });
  }

  let treeSources: { runtimeId?: string; file?: string }[] = [];
  try {
    treeSources = JSON.parse(fs.readFileSync(path.join(root, 'tools/trees/sources.json'), 'utf8')) as { runtimeId?: string; file?: string }[];
  } catch { /* optional */ }
  const testEvidence = collectTestReferencedEvidence(root);
  const excludedSet = new Set(plan.excluded.map((e) => e.path));
  const promotedEvidence = new Set<string>();
  for (const rel of testEvidence.files) if (excludedSet.has(rel)) promotedEvidence.add(rel);
  for (const dir of testEvidence.dirs) {
    for (const entry of plan.excluded) if (entry.path.startsWith(`${dir}/`)) promotedEvidence.add(entry.path);
  }

  const assets: ManifestAsset[] = plan.excluded.map((entry) => {
    const p = entry.path;
    const meta = policy.categories[entry.classification.category as Category];
    const abs = path.join(root, p);
    const actual = fs.statSync(abs);
    if (actual.size !== entry.size) throw new Error(`size changed while building manifest: ${p}`);
    const sha256Hex = sha256File(abs);
    const keys = [p];
    const base = p.slice(p.lastIndexOf('/') + 1);
    if (base.length >= 8 && base !== p) keys.push(base);
    const requiredBy = new Set<string>();
    if (meta.restoreByDefault) {
      for (const item of corpus) {
        if (keys.some((k) => item.text.includes(k))) requiredBy.add(item.path);
      }
      for (const fallback of meta.defaultRequiredBy ?? []) if (files.some((f) => f.path === fallback)) requiredBy.add(fallback);
    }
    const derivedFrom = new Set<string>();
    const treeMatch = /^public\/assets\/environment\/tree-lab\/tree_([^.]+)\.(runtime|fidelity)\.glb$/.exec(p);
    if (treeMatch) {
      const src = treeSources.find((s) => s.runtimeId === treeMatch[1]);
      if (src?.file) derivedFrom.add(src.file);
    }
    const category = entry.classification.category as Category;
    const promoted = promotedEvidence.has(p);
    const restoreByDefault = meta.restoreByDefault || promoted;
    return {
      path: p,
      id: `${category}:${p}`,
      bytes: entry.size,
      sha256: sha256Hex,
      category,
      kind: meta.kind,
      classification: classificationKind(meta),
      requiredForRuntime: meta.requiredForRuntime,
      requiredForTests: meta.requiredForTests || promoted,
      requiredForStudio: meta.requiredForStudio,
      restoreByDefault,
      restoration: {
        command: restoreByDefault ? RESTORE_COMMAND : defaultRestoreCommand(policy, category),
        sourceRelativePath: p,
        note: 'Copy from the owner asset directory or a verified recovery checkpoint with a matching SHA-256; never generate a placeholder. Use --all to include optional evidence, candidates and recovery archives.',
      },
      dependencies: {
        requiredBy: [...requiredBy].sort(),
        derivedFrom: [...derivedFrom].sort(),
      },
    };
  });

  const excludedByCategory: Record<string, { files: number; bytes: number }> = {};
  for (const a of assets) {
    const bucket = excludedByCategory[a.category] ?? { files: 0, bytes: 0 };
    bucket.files++;
    bucket.bytes += a.bytes;
    excludedByCategory[a.category] = bucket;
  }
  const policyRaw = fs.readFileSync(path.join(root, POLICY_PATH));
  const promoted = assets.filter((a) => a.restoreByDefault && !policy.categories[a.category].restoreByDefault);
  return {
    schemaVersion: 1,
    policy: policy.id,
    policySha256: sha256(policyRaw),
    generatedBy: 'tools/repo/manifest.ts',
    reviewThresholdBytes: policy.reviewThresholdBytes,
    restoreCommand: RESTORE_COMMAND,
    note: 'Every excluded tracked file is recorded here. Assets are local-only, never embedded in the lightweight GitHub snapshot. Selected lightweight evidence and all source/config files are published; see docs/publishing/STORAGE-POLICY.md. Counts cover excluded files only (the manifest itself is published metadata).',
    summary: {
      excludedFiles: assets.length,
      excludedBytes: assets.reduce((sum, a) => sum + a.bytes, 0),
      excludedByCategory,
      promotedTestEvidence: { files: promoted.length, bytes: promoted.reduce((sum, a) => sum + a.bytes, 0) },
    },
    assets,
    localOnlyUntracked: policy.localOnlyUntracked,
    recoveryArchives: policy.recoveryArchives,
  };
}

function listTrackedForManifest(root: string): TrackedFile[] {
  // The index includes newly staged files; the manifest itself is generated metadata and is never excluded.
  return listTracked(root, 'INDEX');
}

export type VerifySelection = { mode: 'required' } | { mode: 'all' } | { mode: 'categories'; categories: Category[] };

export interface VerifyIssue {
  path: string;
  category: string;
  problem: 'missing-required' | 'invalid-required' | 'missing-optional' | 'invalid-optional';
  expectedBytes: number;
  actualBytes?: number;
  expectedSha256: string;
  actualSha256?: string;
}

export interface VerifyResult {
  status: 'pass' | 'fail';
  checkedRequired: number;
  validRequired: number;
  invalidRequired: number;
  missingRequired: number;
  optionalCount: number;
  optionalPresent: number;
  optionalMissing: number;
  issues: VerifyIssue[];
  requiredMissingPaths: string[];
  requiredInvalidPaths: string[];
}

function inSelection(entry: ManifestAsset, selection: VerifySelection): boolean {
  if (selection.mode === 'all') return true;
  if (selection.mode === 'categories') return selection.categories.includes(entry.category);
  return entry.restoreByDefault;
}

export function verifyAssets(root: string, manifest: AssetManifest, selection: VerifySelection = { mode: 'required' }, onProgress?: (done: number, total: number) => void): VerifyResult {
  const issues: VerifyIssue[] = [];
  let checkedRequired = 0, validRequired = 0, invalidRequired = 0, missingRequired = 0;
  let optionalCount = 0, optionalPresent = 0, optionalMissing = 0;
  let done = 0;
  for (const entry of manifest.assets) {
    done++;
    if (onProgress && done % 250 === 0) onProgress(done, manifest.assets.length);
    const abs = path.join(root, entry.path);
    if (inSelection(entry, selection)) {
      checkedRequired++;
      if (!fs.existsSync(abs)) {
        missingRequired++;
        issues.push({ path: entry.path, category: entry.category, problem: 'missing-required', expectedBytes: entry.bytes, expectedSha256: entry.sha256 });
        continue;
      }
      const stat = fs.statSync(abs);
      const actualSha = stat.size === entry.bytes ? sha256File(abs) : undefined;
      if (stat.size !== entry.bytes || actualSha !== entry.sha256) {
        invalidRequired++;
        issues.push({ path: entry.path, category: entry.category, problem: 'invalid-required', expectedBytes: entry.bytes, actualBytes: stat.size, expectedSha256: entry.sha256, actualSha256: actualSha });
      } else validRequired++;
    } else {
      optionalCount++;
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) optionalPresent++;
      else {
        optionalMissing++;
        issues.push({ path: entry.path, category: entry.category, problem: 'missing-optional', expectedBytes: entry.bytes, expectedSha256: entry.sha256 });
      }
    }
  }
  // Selected files (required defaults, or all/category selections) must be valid. In required mode, missing
  // optional evidence/candidates/archives are reported but do not fail verification.
  const status: VerifyResult['status'] = missingRequired + invalidRequired === 0 ? 'pass' : 'fail';
  return {
    status, checkedRequired, validRequired, invalidRequired, missingRequired, optionalCount, optionalPresent, optionalMissing, issues,
    requiredMissingPaths: issues.filter((i) => i.problem === 'missing-required').map((i) => i.path),
    requiredInvalidPaths: issues.filter((i) => i.problem === 'invalid-required').map((i) => i.path),
  };
}

export interface RestoreResult {
  dryRun: boolean;
  selected: number;
  alreadyValid: number;
  restored: number;
  wouldRestore: number;
  replacedInvalid: number;
  sourceMissing: string[];
  sourceInvalid: string[];
  targetInvalid: string[];
  failed: string[];
  bytesRestored: number;
  sourcesUsed: Record<string, number>;
}

function resolveSource(root: string, rel: string, sources: string[]): string | null {
  for (const source of sources) {
    const base = path.resolve(source);
    for (const candidate of [path.join(base, rel), path.join(base, 'worktree', rel)]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }
  }
  return null;
}

function safeTarget(root: string, rel: string): string {
  const target = path.resolve(root, rel);
  const resolvedRoot = path.resolve(root);
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) throw new Error(`refusing path outside repository: ${rel}`);
  return target;
}

export interface RestoreOptions {
  dryRun?: boolean;
  replaceInvalid?: boolean;
  onProgress?: (done: number, total: number) => void;
}

/** Restores selected excluded assets from owner-configured source directories or recovery backups. Never overwrites valid files. */
export function restoreAssets(root: string, manifest: AssetManifest, sources: string[], selection: VerifySelection = { mode: 'required' }, options: RestoreOptions = {}): RestoreResult {
  if (sources.length === 0) throw new Error('No asset source configured. Pass --from <path> or set DIORAMATES_ASSET_SOURCE.');
  const result: RestoreResult = { dryRun: Boolean(options.dryRun), selected: 0, alreadyValid: 0, restored: 0, wouldRestore: 0, replacedInvalid: 0, sourceMissing: [], sourceInvalid: [], targetInvalid: [], failed: [], bytesRestored: 0, sourcesUsed: {} };
  const selected = manifest.assets.filter((a) => inSelection(a, selection));
  let done = 0;
  for (const entry of selected) {
    result.selected++;
    done++;
    if (options.onProgress && done % 50 === 0) options.onProgress(done, selected.length);
    const target = safeTarget(root, entry.path);
    const present = fs.existsSync(target);
    if (present) {
      const st = fs.statSync(target);
      if (st.isFile() && st.size === entry.bytes && sha256File(target) === entry.sha256) { result.alreadyValid++; continue; }
      if (!options.replaceInvalid) { result.targetInvalid.push(entry.path); continue; }
      if (!options.dryRun) {
        const quarantine = `${target}.invalid-${Date.now()}`;
        fs.renameSync(target, quarantine);
        result.replacedInvalid++;
      }
    }
    const source = resolveSource(root, entry.path, sources);
    if (!source) { result.sourceMissing.push(entry.path); continue; }
    const st = fs.statSync(source);
    if (!st.isFile() || st.size !== entry.bytes || sha256File(source) !== entry.sha256) { result.sourceInvalid.push(entry.path); continue; }
    if (options.dryRun) { result.wouldRestore++; continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
    const copied = fs.statSync(target);
    if (copied.size !== entry.bytes || sha256File(target) !== entry.sha256) { result.failed.push(entry.path); continue; }
    result.restored++;
    result.bytesRestored += entry.bytes;
    const baseKey = sources.find((s) => source === path.resolve(s) || source === path.resolve(s, 'worktree', entry.path)) ?? source;
    result.sourcesUsed[baseKey] = (result.sourcesUsed[baseKey] ?? 0) + 1;
  }
  return result;
}

export interface ExportOptions {
  replaceExisting?: boolean;
  dryRun?: boolean;
  onProgress?: (done: number, total: number) => void;
}

export interface ExportResult {
  dryRun: boolean;
  destination: string;
  selected: number;
  exported: number;
  alreadyPresent: number;
  wouldExport: number;
  invalidSource: string[];
  conflicts: string[];
  failed: string[];
  bytesExported: number;
}

/** Exports verified local excluded assets into an owner-controlled asset directory that assets:restore can read. */
export function exportAssets(root: string, manifest: AssetManifest, destination: string, selection: VerifySelection = { mode: 'required' }, options: ExportOptions = {}): ExportResult {
  const destRoot = path.resolve(destination);
  const resolvedRepo = path.resolve(root);
  if (destRoot === resolvedRepo || destRoot.startsWith(resolvedRepo + path.sep)) throw new Error('asset export destination must be outside the production repository');
  const result: ExportResult = { dryRun: Boolean(options.dryRun), destination: destRoot, selected: 0, exported: 0, alreadyPresent: 0, wouldExport: 0, invalidSource: [], conflicts: [], failed: [], bytesExported: 0 };
  const selected = manifest.assets.filter((a) => inSelection(a, selection));
  let done = 0;
  for (const entry of selected) {
    result.selected++;
    done++;
    if (options.onProgress && done % 50 === 0) options.onProgress(done, selected.length);
    const source = path.join(root, entry.path);
    if (!fs.existsSync(source)) { result.invalidSource.push(entry.path); continue; }
    const st = fs.statSync(source);
    if (!st.isFile() || st.size !== entry.bytes || sha256File(source) !== entry.sha256) { result.invalidSource.push(entry.path); continue; }
    const target = path.join(destRoot, entry.path);
    if (fs.existsSync(target)) {
      const tst = fs.statSync(target);
      if (tst.isFile() && tst.size === entry.bytes && sha256File(target) === entry.sha256) { result.alreadyPresent++; continue; }
      if (!options.replaceExisting) { result.conflicts.push(entry.path); continue; }
    }
    if (options.dryRun) { result.wouldExport++; continue; }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
    if (fs.statSync(target).size !== entry.bytes || sha256File(target) !== entry.sha256) { result.failed.push(entry.path); continue; }
    result.exported++;
    result.bytesExported += entry.bytes;
  }
  if (!options.dryRun) fs.writeFileSync(path.join(destRoot, 'asset-manifest.json'), manifestText(manifest));
  return result;
}

export function parseCategories(value: string | undefined, manifest: AssetManifest): Category[] | undefined {
  if (!value) return undefined;
  const cats = value.split(',').map((s) => s.trim()).filter(Boolean) as Category[];
  const known = new Set(manifest.assets.map((a) => a.category));
  for (const c of cats) if (!known.has(c)) throw new Error(`unknown asset category: ${c}. Known: ${[...known].sort().join(', ')}`);
  return cats;
}

export { formatBytes, path };
