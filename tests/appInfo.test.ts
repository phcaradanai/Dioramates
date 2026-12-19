import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const info = require('../electron/app-info.cjs') as any;
const { isValidSemver } = require('../electron/update-service.cjs') as any;
const { SAVE_SCHEMA_VERSION, SAVE_FORMAT } = require('../electron/save-schema.cjs') as any;
const { getMigrationPlan } = require('../electron/save-migrations.cjs') as any;

const ROOT = path.resolve(import.meta.dirname, '..');
const dirs: string[] = [];
function tmpDir() { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-appinfo-')); dirs.push(d); return d; }
afterEach(() => { for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true }); });

describe('release version and content identity consistency', () => {
  it('uses package.json as the single application version source and a valid SemVer/NSIS identity', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(isValidSemver(pkg.version)).toBe(true);
    expect(pkg.version).toBe('0.2.0');
    expect(pkg.build.appId).toBe(info.APP_ID);
    expect(pkg.build.productName).toBe('Dioramates');
    expect(pkg.build.win.target).toContain('nsis');
    expect(pkg.build.nsis.artifactName).toBe('Dioramates-Setup-${version}-${arch}.exe');
    expect(pkg.build.nsis.deleteAppDataOnUninstall).toBe(false);
    expect(pkg.build.nsis.perMachine).toBe(false);
    expect(pkg.build.nsis.oneClick).toBe(false);
    expect(pkg.build.nsis.allowToChangeInstallationDirectory).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'build', 'icon.ico'))).toBe(true);
    expect(pkg.main).toBe('electron/main.cjs');
    expect(pkg.scripts.dist).toContain('release');
    expect(pkg.scripts['release:check']).toContain('release-check');
    expect(fs.existsSync(path.join(ROOT, 'electron', 'save-schema.cjs'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'electron', 'save-migrations.cjs'))).toBe(true);
  });

  it('keeps save schema 5 independent from app/content versions and exposes a complete legacy migration path', () => {
    expect(SAVE_SCHEMA_VERSION).toBe(5);
    expect(SAVE_FORMAT).toBe('dioramates.save');
    // Every legacy schema version (1..4) has a contiguous registered path to the current schema.
    for (const from of [1, 2, 3, 4]) {
      const plan = getMigrationPlan(from);
      expect(plan.ok).toBe(true);
      expect(plan.steps[0]).toMatchObject({ from });
      expect(plan.steps.at(-1)).toMatchObject({ to: 5 });
      expect(plan.steps.map((s: any) => s.from).every((v: number, i: number) => i === 0 || v === plan.steps[i - 1].to)).toBe(true);
    }
    expect(getMigrationPlan(5)).toMatchObject({ ok: true, steps: [] });
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    expect(pkg.version).not.toBe(String(SAVE_SCHEMA_VERSION));
  });

  it('derives a deterministic, content-only catalog version digest independent of the app version', () => {
    const dir = tmpDir();
    fs.mkdirSync(path.join(dir, 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'a.json'), '{"v":1}');
    fs.writeFileSync(path.join(dir, 'scenes', 'b.json'), '{"x":2}');
    const a = info.computeContentVersion(dir);
    const b = info.computeContentVersion(dir);
    expect(a.version).toMatch(/^sha256:[0-9a-f]{16}$/);
    expect(a).toEqual(b);
    expect(a.files).toBe(2);
    const real = info.computeContentVersion(path.join(ROOT, 'content'));
    expect(real.files).toBeGreaterThan(10);
    expect(real.version).toMatch(/^sha256:[0-9a-f]{16}$/);
    fs.writeFileSync(path.join(dir, 'a.json'), '{"v":2}');
    expect(info.computeContentVersion(dir).version).not.toBe(a.version);
  });
});

describe('player-data identity and legacy dev-profile discovery', () => {
  it('resolves the canonical per-user profile independent of install location, with explicit isolated override', () => {
    const appData = tmpDir();
    const normal = info.resolveProfileRoot({ appDataDir: appData });
    expect(normal).toMatchObject({ isolated: false, root: path.join(appData, 'Dioramates'), legacyDir: path.join(appData, 'pocket-biomes') });
    const isolatedDir = path.join(tmpDir(), 'custom-profile');
    const isolated = info.resolveProfileRoot({ appDataDir: appData, userDataEnv: isolatedDir });
    expect(isolated).toMatchObject({ isolated: true, root: path.resolve(isolatedDir), legacyDir: null });
    // Same identity regardless of packaged/dev: no install path or npm package name enters the path.
    expect(info.resolveProfileRoot({ appDataDir: appData }).root).toBe(normal.root);
    expect(path.basename(normal.root)).toBe(info.CANONICAL_PROFILE_DIRNAME);
    expect(info.CANONICAL_PROFILE_DIRNAME).not.toBe('pocket-biomes');
  });

  it('copies player-owned legacy dev entries once into an empty canonical profile, leaving the legacy profile untouched', () => {
    const appData = tmpDir();
    const legacy = path.join(appData, 'pocket-biomes');
    const canonical = path.join(appData, 'Dioramates');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'save.json'), '{"legacy":true}');
    fs.writeFileSync(path.join(legacy, 'settings.json'), '{"language":"th-TH"}');
    fs.writeFileSync(path.join(legacy, 'save.backup.json'), '{"backup":true}');
    fs.writeFileSync(path.join(legacy, 'Cache'), 'not copied');
    const first = info.migrateLegacyDevProfile(canonical, legacy);
    expect(first.copied).toBe(true);
    expect(first.entries.sort()).toEqual(['save.backup.json', 'save.json', 'settings.json']);
    expect(fs.readFileSync(path.join(canonical, 'save.json'), 'utf8')).toBe('{"legacy":true}');
    expect(fs.readFileSync(path.join(legacy, 'save.json'), 'utf8')).toBe('{"legacy":true}'); // original never moved/changed
    expect(fs.existsSync(path.join(canonical, 'Cache'))).toBe(false);
    // Once canonical has player state, the discovery never runs again or overwrites newer progress.
    fs.writeFileSync(path.join(canonical, 'save.json'), '{"newer":true}');
    fs.writeFileSync(path.join(legacy, 'save.json'), '{"old":true}');
    const again = info.migrateLegacyDevProfile(canonical, legacy);
    expect(again.copied).toBe(false);
    expect(fs.readFileSync(path.join(canonical, 'save.json'), 'utf8')).toBe('{"newer":true}');
  });
});
