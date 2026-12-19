import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MANIFEST_PATH, POLICY_PATH, ROOT, classifyTrackedPath, forbiddenPaths, loadPolicy, planPublication, scanTextForSecrets,
  sha256, type AssetManifest, type TrackedFile,
} from '../tools/repo/policy.ts';
import {
  buildAssetManifest, exportAssets, loadManifest, manifestText, restoreAssets, verifyAssets,
} from '../tools/repo/manifest.ts';

const policy = loadPolicy(ROOT);
const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  while (tempDirs.length) fs.rmSync(tempDirs.pop() as string, { recursive: true, force: true });
});

describe('lightweight publishing policy', () => {
  const MB = 1024 * 1024;
  it('includes source, docs, config and small runtime assets while excluding heavy binaries and evidence', () => {
    expect(classifyTrackedPath('src/world/world.ts', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('tests/repoPublishing.test.ts', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('content/objects.json', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('bible/README.md', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('.omp/config.yml', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('publishing/policy.json', 5000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('public/assets/creature/variants/curlet/CUR-001.runtime.glb', 4 * MB, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('public/assets/environment/moonbell/wooden_bridge.glb', 200 * 1024, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('public/assets/environment/tree-lab/tree_v4.fidelity.glb', 57 * MB, policy)).toMatchObject({ include: false, category: 'runtime-asset-local' });
    expect(classifyTrackedPath('assets/models_mesh/trees/tree_broadleaf _v1.glb', 72 * MB, policy)).toMatchObject({ include: false, category: 'source-asset' });
    expect(classifyTrackedPath('assets/creature/variants/curlet/CUR-001/source.blend', 2 * MB, policy)).toMatchObject({ include: false, category: 'source-asset' });
    expect(classifyTrackedPath('assets/creature/materials/a02-material-library.json', 50 * 1024, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('assets/references/trees/example.png', 2 * MB, policy)).toMatchObject({ include: false, category: 'reference-asset' });
    expect(classifyTrackedPath('assets/creature/collection-boards/curlet/board.png', 3 * MB, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('assets/creature/variants-recovery/curlet/backup.blend', 3 * MB, policy)).toMatchObject({ include: false, category: 'recovery-archive' });
    expect(classifyTrackedPath('candidates/some-review/shot.png', 100 * 1024, policy)).toMatchObject({ include: false, category: 'pending-review' });
    expect(classifyTrackedPath('reports/p03/final/native/integrated/E/e-native.mp4', 132 * MB, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/moonbell-springs/desktop-final.json', 2000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('reports/m03/PROGRESS.md', 2000, policy)).toMatchObject({ include: true });
    // Bulk per-angle renders stay local-only even inside selected report prefixes (2026-12-16 budget cleanup).
    expect(classifyTrackedPath('reports/trees/qa/tree_dungeon.png', 900 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/moonbell-springs/blender-qa/cozy_nest-angles.png', 850 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    // Binary report attachments stay local-only (2026-12-20 budget correction), even inside selected report prefixes
    // and even if an old explicit image entry is present. Markdown and numeric/text review records still publish.
    expect(classifyTrackedPath('reports/trees/owner-tree-contact-sheet.jpg', 1270 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/trees/desktop/tree-lab-dungeon.png', 240 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/moonbell-springs/shots-day/desktop-high.png', 120 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/screenshots/desktop-medium.png', 159 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/world-scalability/visual/studio-after-solo-autumn-ortho.jpg', 150 * 1024, policy)).toMatchObject({ include: false, category: 'generated-evidence' });
    expect(classifyTrackedPath('reports/autumn-hollow/qa-run.md', 2000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('reports/moonbell-springs/desktop-final.json', 2000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('reports/art-production/curlet-q4-approval-registry.json', 2000, policy)).toMatchObject({ include: true });
    expect(classifyTrackedPath('unknown-dir/thing.bin', 100, policy)).toMatchObject({ include: false, category: 'unclassified' });
  });

  it('keeps every required category restore-by-default and optional categories opt-in', () => {
    expect(policy.categories['source-asset'].restoreByDefault).toBe(true);
    expect(policy.categories['runtime-asset-local'].restoreByDefault).toBe(true);
    expect(policy.categories['reference-asset'].restoreByDefault).toBe(true);
    expect(policy.categories['runtime-asset-local'].requiredForRuntime).toBe(true);
    expect(policy.categories['source-asset'].requiredForRuntime).toBe(false);
    expect(policy.categories['generated-evidence'].restoreByDefault).toBe(false);
    expect(policy.categories['pending-review'].restoreByDefault).toBe(false);
    expect(policy.categories['recovery-archive'].restoreByDefault).toBe(false);
  });

  it('uses a 10 MiB review threshold and a 200 MiB remote target with no LFS', () => {
    expect(policy.reviewThresholdBytes).toBe(10 * 1024 * 1024);
    expect(policy.targetRemoteBytes).toBe(200 * 1024 * 1024);
    expect(policy.assetTextExtensions).not.toContain('.glb');
    expect(policy.assetTextExtensions).not.toContain('.blend');
  });
});

describe('asset manifest', () => {
  it('covers every excluded tracked file, matches policy flags, and does not list included paths or itself', () => {
    const manifest: AssetManifest = loadManifest(ROOT);
    expect(manifest.policy).toBe(policy.id);
    expect(manifest.schemaVersion).toBe(1);
    // Use Git's tracked index so the test works before/after committing new included tooling and docs.
    const raw = fs.readdirSync(path.join(ROOT, 'publishing'));
    expect(raw).toContain('policy.json');
    const listed = JSON.parse(fs.readFileSync(path.join(ROOT, MANIFEST_PATH), 'utf8')) as AssetManifest;
    const paths = new Set<string>();
    for (const a of listed.assets) {
      expect(paths.has(a.path)).toBe(false);
      paths.add(a.path);
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(a.bytes).toBeGreaterThanOrEqual(0);
      const cls = classifyTrackedPath(a.path, a.bytes, policy);
      expect(cls.include).toBe(false);
      expect(a.category).toBe(cls.category);
      const meta = policy.categories[a.category];
      // Evidence required by included skill/technique tests is promoted to required/default-restored while still
      // classified as generated-evidence (it stays local-only and is not published in the lightweight snapshot).
      if (a.restoreByDefault !== meta.restoreByDefault) {
        expect(a.category).toBe('generated-evidence');
        expect(a.requiredForTests).toBe(true);
      }
      expect(a.requiredForRuntime).toBe(policy.categories[a.category].requiredForRuntime);
      expect(a.requiredForTests).toBe(meta.requiredForTests || (a.category === 'generated-evidence' && a.restoreByDefault));
      expect(a.requiredForStudio).toBe(policy.categories[a.category].requiredForStudio);
      expect(a.restoration.command).toContain('assets:restore');
      expect(Array.isArray(a.dependencies.requiredBy)).toBe(true);
      expect(Array.isArray(a.dependencies.derivedFrom)).toBe(true);
      expect(a.path).not.toBe(MANIFEST_PATH);
    }
    const byCat: Record<string, { files: number; bytes: number }> = {};
    for (const a of listed.assets) {
      const b = byCat[a.category] ?? { files: 0, bytes: 0 };
      b.files++; b.bytes += a.bytes; byCat[a.category] = b;
    }
    expect(listed.summary.excludedFiles).toBe(listed.assets.length);
    expect(listed.summary.excludedBytes).toBe(listed.assets.reduce((s, a) => s + a.bytes, 0));
    expect(listed.summary.excludedByCategory).toEqual(byCat);
    expect(listed.localOnlyUntracked.length).toBeGreaterThan(0);
    expect(listed.recoveryArchives.length).toBeGreaterThan(0);
    // Every excluded file currently tracked by HEAD must be in the manifest (and no included file may be listed).
    const trackedPaths = fs.existsSync(path.join(ROOT, '.git')) ? gitTrackedHead() : [];
    for (const f of trackedPaths) {
      const cls = classifyTrackedPath(f.path, f.size, policy);
      if (!cls.include) expect(paths.has(f.path)).toBe(true);
      else expect(paths.has(f.path)).toBe(false);
    }
    expect(manifest.summary.excludedFiles).toBeGreaterThan(5000);
  });

  it('promotes test-referenced QA evidence to default restore without publishing it', () => {
    const manifest = loadManifest(ROOT);
    const promoted = manifest.assets.filter((a) => a.category === 'generated-evidence' && a.restoreByDefault);
    expect(promoted.length).toBeGreaterThanOrEqual(120);
    expect(promoted.every((a) => a.requiredForTests && a.restoration.command === 'npm run assets:restore -- --from <owner-asset-directory-or-recovery-backup>')).toBe(true);
    const paths = new Set(promoted.map((a) => a.path));
    expect(paths.has('reports/c01/representations.png')).toBe(true);
    expect(paths.has('reports/m03/studio-acceptance.json')).toBe(true);
    expect(paths.has('reports/p03/wp1/wind-parity.json')).toBe(true);
    expect(manifest.summary.promotedTestEvidence.files).toBe(promoted.length);
    expect(manifest.summary.promotedTestEvidence.bytes).toBe(promoted.reduce((s, a) => s + a.bytes, 0));
    // Large historical video evidence is not referenced by tests and stays optional.
    expect(manifest.assets.find((a) => a.path === 'reports/p03/final/native/integrated/E/e-native.mp4')?.restoreByDefault).toBe(false);
  });

  it('has complete SHA-256 entries for samples from every required category and raw owner models', () => {
    const manifest = loadManifest(ROOT);
    for (const rel of [
      'assets/models_mesh/trees/tree_broadleaf _v1.glb',
      'public/assets/environment/tree-lab/tree_v4.fidelity.glb',
      'public/assets/environment/tree-lab/tree_v1.runtime.glb',
    ]) {
      const entry = manifest.assets.find((a) => a.path === rel);
      expect(entry).toBeDefined();
      expect(entry?.restoreByDefault).toBe(true);
      const abs = path.join(ROOT, rel);
      expect(fs.existsSync(abs)).toBe(true);
      expect(fs.statSync(abs).size).toBe(entry?.bytes);
      expect(sha256(fs.readFileSync(abs))).toBe(entry?.sha256);
    }
    const source = manifest.assets.find((a) => a.path === 'assets/models_mesh/trees/tree_broadleaf _v1.glb');
    expect(source?.dependencies.requiredBy).toContain('tools/trees/sources.json');
    const fidelity = manifest.assets.find((a) => a.path === 'public/assets/environment/tree-lab/tree_v4.fidelity.glb');
    expect(fidelity?.dependencies.derivedFrom).toEqual(['assets/models_mesh/trees/tree_pine _v1.glb']);
    const evidence = manifest.assets.find((a) => a.path === 'reports/p03/final/native/integrated/E/e-native.mp4');
    expect(evidence?.category).toBe('generated-evidence');
    expect(evidence?.restoreByDefault).toBe(false);
    expect(evidence?.bytes).toBeGreaterThan(100 * 1024 * 1024);
  });
});

function gitTrackedHead(): TrackedFile[] {
  // Small local helper to avoid shelling out through the production tool during read-only tests.
  const names = execFileSync('git', ['-C', ROOT, 'ls-tree', '-r', '-z', '--name-only', 'HEAD'], { encoding: 'utf8', maxBuffer: 1024 * 1024 * 32 }).split('\0').filter(Boolean);
  return names.map((rel) => ({ path: rel, size: fs.statSync(path.join(ROOT, rel)).size }));
}

describe('secret and forbidden-path scanning', () => {
  it('detects representative credentials and ignores clean source', () => {
    const gh = 'ghp_' + 'A'.repeat(36);
    const sk = 'sk-proj-' + 'b'.repeat(24);
    const pem = '-----BEGIN ' + 'RSA PRIVATE KEY-----';
    expect(scanTextForSecrets(`const token = '${gh}';`, 'x.ts').some((f) => f.kind === 'github-token' && f.severity === 'blocker')).toBe(true);
    expect(scanTextForSecrets(`const key = "${sk}";`, 'x.ts').some((f) => f.kind === 'openai-anthropic-key' && f.severity === 'blocker')).toBe(true);
    expect(scanTextForSecrets(pem, 'key.txt').some((f) => f.kind === 'private-key' && f.severity === 'blocker')).toBe(true);
    expect(scanTextForSecrets("const aws = 'AKIA" + 'C'.repeat(16) + "';", 'x.ts').some((f) => f.kind === 'aws-access-key')).toBe(true);
    expect(scanTextForSecrets('export function updateWeather(kind: WeatherKind) { return kind; }', 'src/weather.ts')).toEqual([]);
  });

  it('blocks credential, save/profile, archive and generated-output filenames', () => {
    const fake = (p: string): TrackedFile => ({ path: p, size: 1 });
    const blocked = forbiddenPaths([
      fake('.env'), fake('config/.env.local'), fake('tools/id_rsa'), fake('certs/private.pem'), fake('data/save.json'),
      fake('reports/p03_1/B/profiles/after/save.json'), fake('recovery/backup.bundle'), fake('tmp/scratch.txt'), fake('node_modules/pkg/index.js'),
      fake('release/Dioramates-Setup-0.2.0-x64.exe'), fake('packages/example/dist/bundle.js'), fake('tools/example/node_modules/pkg/index.js'),
    ]).map((x) => x.path);
    expect(blocked).toEqual(expect.arrayContaining(['.env', 'tools/id_rsa', 'certs/private.pem', 'data/save.json', 'recovery/backup.bundle', 'tmp/scratch.txt', 'node_modules/pkg/index.js', 'release/Dioramates-Setup-0.2.0-x64.exe', 'packages/example/dist/bundle.js', 'tools/example/node_modules/pkg/index.js']));
    // `release` as a source/docs namespace is not generated output. Only the repository-root release/ directory is.
    const allowed = forbiddenPaths([
      fake('src/world/world.ts'), fake('assets/creature/variants/curlet/CUR-001.runtime.glb'), fake('PUBLISH-SOURCE.json'),
      fake('tools/release/release.mjs'), fake('docs/release/RELEASE_QA.md'), fake('reports/production/release/RELEASE_NOTES.md'),
    ]);
    expect(allowed).toEqual([]);
  });
});

describe('manifest verification, restoration and export on an isolated synthetic tree', () => {
  function setup() {
    const base = tempDir('pb-publish-test-');
    const root = path.join(base, 'repo');
    const source = path.join(base, 'source');
    const store = path.join(base, 'store');
    fs.mkdirSync(path.join(root, 'publishing'), { recursive: true });
    fs.mkdirSync(path.join(root, 'src'), { recursive: true });
    fs.mkdirSync(path.join(root, 'public/assets/environment/moonbell'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, POLICY_PATH), path.join(root, POLICY_PATH));
    fs.writeFileSync(path.join(root, 'src/main.ts'), "const model = 'assets/models_mesh/raw.glb';\nconst small = 'public/assets/environment/moonbell/small.glb';\n");
    fs.writeFileSync(path.join(root, 'public/assets/environment/moonbell/small.glb'), Buffer.from([1, 2, 3, 4]));
    fs.mkdirSync(path.join(root, 'assets/models_mesh'), { recursive: true });
    fs.writeFileSync(path.join(root, 'assets/models_mesh/raw.glb'), Buffer.from('RAW-ASSET-'.repeat(1000)));
    const big = path.join(root, 'public/assets/environment/tree-lab/big.glb');
    fs.mkdirSync(path.dirname(big), { recursive: true });
    fs.writeFileSync(big, Buffer.alloc(10 * 1024 * 1024 + 10, 7));
    fs.mkdirSync(path.join(root, 'candidates/sample'), { recursive: true });
    fs.writeFileSync(path.join(root, 'candidates/sample/a.json'), '{"pending":true}\n');
    const tracked: TrackedFile[] = [];
    (function walk(dir: string) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) walk(abs);
        else tracked.push({ path: path.relative(root, abs).replace(/\\/g, '/'), size: fs.statSync(abs).size });
      }
    })(root);
    const manifest = buildAssetManifest(root, tracked);
    const deterministic = manifestText(manifest) === manifestText(buildAssetManifest(root, tracked));
    fs.writeFileSync(path.join(root, MANIFEST_PATH), manifestText(manifest));
    // Keep the original excluded bytes outside the simulated fresh clone, then remove them from the clone tree.
    const originals = path.join(base, 'originals');
    for (const rel of ['assets/models_mesh/raw.glb', 'public/assets/environment/tree-lab/big.glb', 'candidates/sample/a.json']) {
      fs.mkdirSync(path.dirname(path.join(originals, rel)), { recursive: true });
      fs.cpSync(path.join(root, rel), path.join(originals, rel));
      fs.rmSync(path.join(root, rel));
    }
    // The real policy declares a hard 10 MiB runtime threshold; the synthetic big file must be excluded.
    return { base, root, source, store, manifest, originals, deterministic };
  }

  it('builds a deterministic manifest with dependencies and detects missing, invalid and restored assets', () => {
    const { root, source, manifest, originals, deterministic } = setup();
    expect(deterministic).toBe(true);
    expect(manifest.assets.map((a) => a.path)).toEqual(['assets/models_mesh/raw.glb', 'candidates/sample/a.json', 'public/assets/environment/tree-lab/big.glb']);
    const raw = manifest.assets.find((a) => a.path === 'assets/models_mesh/raw.glb');
    expect(raw).toMatchObject({ category: 'source-asset', restoreByDefault: true, requiredForRuntime: false, requiredForTests: true });
    expect(raw?.dependencies.requiredBy).toContain('src/main.ts');
    expect(manifest.assets.find((a) => a.path === 'candidates/sample/a.json')?.category).toBe('pending-review');
    expect(manifest.assets.find((a) => a.path === 'public/assets/environment/tree-lab/big.glb')?.category).toBe('runtime-asset-local');
    const missing = verifyAssets(root, manifest);
    expect(missing.status).toBe('fail');
    expect(missing.missingRequired).toBe(2);
    expect(missing.optionalMissing).toBe(1);

    // Populate only the worktree/ backup layout for one required raw model, corrupt the other source, and confirm no overwrite/placeholder.
    fs.mkdirSync(path.join(source, 'worktree/assets/models_mesh'), { recursive: true });
    fs.copyFileSync(path.join(originals, 'assets/models_mesh/raw.glb'), path.join(source, 'worktree/assets/models_mesh/raw.glb'));
    fs.mkdirSync(path.join(source, 'worktree/public/assets/environment/tree-lab'), { recursive: true });
    fs.writeFileSync(path.join(source, 'worktree/public/assets/environment/tree-lab/big.glb'), Buffer.alloc(10 * 1024 * 1024 + 10, 9));
    const bad = restoreAssets(root, manifest, [source]);
    expect(bad.alreadyValid).toBe(0); // the included small runtime is not an excluded asset and is not selected
    expect(bad.restored).toBe(1);
    expect(bad.sourceInvalid).toEqual(['public/assets/environment/tree-lab/big.glb']);
    expect(bad.sourceMissing).toEqual([]);
    expect(fs.existsSync(path.join(root, 'public/assets/environment/tree-lab/big.glb'))).toBe(false); // no placeholder fabricated
    expect(verifyAssets(root, manifest).missingRequired).toBe(1);

    // Fix the big source; restore completes. An existing invalid target is left untouched unless --replaceInvalid.
    fs.copyFileSync(path.join(originals, 'public/assets/environment/tree-lab/big.glb'), path.join(source, 'worktree/public/assets/environment/tree-lab/big.glb'));
    fs.writeFileSync(path.join(root, 'public/assets/environment/tree-lab/big.glb'), 'corrupt');
    const invalidTarget = restoreAssets(root, manifest, [source]);
    expect(invalidTarget.targetInvalid).toEqual(['public/assets/environment/tree-lab/big.glb']);
    expect(fs.readFileSync(path.join(root, 'public/assets/environment/tree-lab/big.glb'), 'utf8')).toBe('corrupt');
    const repaired = restoreAssets(root, manifest, [source], { mode: 'required' }, { replaceInvalid: true });
    expect(repaired.replacedInvalid).toBe(1);
    expect(repaired.restored).toBe(1);
    expect(verifyAssets(root, manifest).status).toBe('pass');
    expect(verifyAssets(root, manifest).optionalMissing).toBe(1);
    expect(verifyAssets(root, manifest, { mode: 'all' }).status).toBe('fail');
  });

  it('exports verified assets to an owner asset directory and restores a fresh clone from it', () => {
    const { base, root, source, store, manifest, originals } = setup();
    // Make local required assets valid.
    fs.mkdirSync(path.join(source, 'worktree/assets/models_mesh'), { recursive: true });
    fs.copyFileSync(path.join(originals, 'assets/models_mesh/raw.glb'), path.join(source, 'worktree/assets/models_mesh/raw.glb'));
    fs.mkdirSync(path.join(source, 'worktree/public/assets/environment/tree-lab'), { recursive: true });
    fs.copyFileSync(path.join(originals, 'public/assets/environment/tree-lab/big.glb'), path.join(source, 'worktree/public/assets/environment/tree-lab/big.glb'));
    expect(restoreAssets(root, manifest, [source]).restored).toBe(2);
    const exported = exportAssets(root, manifest, store);
    expect(exported).toMatchObject({ selected: 2, exported: 2, conflicts: [], invalidSource: [], failed: [] });
    expect(fs.existsSync(path.join(store, 'asset-manifest.json'))).toBe(true);

    // Fresh clone: only included files + generated metadata; no excluded assets.
    const clone = path.join(base, 'clone');
    fs.mkdirSync(path.join(clone, 'publishing'), { recursive: true });
    fs.cpSync(path.join(root, 'src'), path.join(clone, 'src'), { recursive: true });
    fs.cpSync(path.join(root, 'public/assets/environment/moonbell'), path.join(clone, 'public/assets/environment/moonbell'), { recursive: true });
    fs.copyFileSync(path.join(root, POLICY_PATH), path.join(clone, POLICY_PATH));
    fs.copyFileSync(path.join(root, MANIFEST_PATH), path.join(clone, MANIFEST_PATH));
    expect(verifyAssets(clone, manifest).status).toBe('fail');
    const restored = restoreAssets(clone, manifest, [store]);
    expect(restored.restored).toBe(2);
    expect(restored.sourceMissing).toEqual([]);
    expect(restored.sourceInvalid).toEqual([]);
    expect(verifyAssets(clone, manifest).status).toBe('pass');
    expect(fs.readFileSync(path.join(clone, 'public/assets/environment/tree-lab/big.glb')).equals(fs.readFileSync(path.join(originals, 'public/assets/environment/tree-lab/big.glb')))).toBe(true);

    // A source with a wrong hash must be rejected; nothing is fabricated.
    fs.rmSync(path.join(clone, 'assets/models_mesh/raw.glb'));
    fs.writeFileSync(path.join(store, 'assets/models_mesh/raw.glb'), 'tampered');
    const rejected = restoreAssets(clone, manifest, [store]);
    expect(rejected.sourceInvalid).toEqual(['assets/models_mesh/raw.glb']);
    expect(rejected.restored).toBe(0);
    expect(fs.existsSync(path.join(clone, 'assets/models_mesh/raw.glb'))).toBe(false);
    expect(verifyAssets(clone, manifest).status).toBe('fail');
  });
});
