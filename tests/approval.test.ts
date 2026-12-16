/**
 * The approval machinery (AGENTS.md rule 2, ADR 0003) is exercised ONLY against a throw-away copy of the project in
 * the OS temp directory:
 *   - `DIRS` is redirected into that copy before anything is written,
 *   - `sandboxed()` re-verifies it before EVERY test and throws (so nothing runs) if any directory is outside this
 *     run's own sandbox folder (not merely "somewhere under temp": the project itself may live under temp, e.g. on CI),
 *   - the real approved/, candidates/, rejected/ and assets/golden/ trees are fingerprinted at load and compared at the end.
 * Nothing here can approve, reject or move anything in the real project.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SECTION_KEYS } from '../src/core/content.ts';
import {
  DIRS,
  ROOT,
  approvalLog,
  approveCandidate,
  approveSection,
  createCandidate,
  listCandidates,
  readAllRaw,
  readRaw,
  rejectCandidate,
  statusReport,
  writeSection,
} from '../tools/content-io.ts';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const REAL_TREES = ['approved', 'candidates', 'rejected', path.join('assets', 'golden')].map((p) => path.join(ROOT, p));
function fingerprint(dir: string): string[] {
  if (!fs.existsSync(dir)) return [`(absent) ${dir}`];
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => {
      const file = path.join(e.parentPath, e.name);
      const s = fs.statSync(file);
      return `${path.relative(ROOT, file)}:${s.size}:${s.mtimeMs}`;
    })
    .sort();
}
const realBefore = REAL_TREES.map(fingerprint);

const savedDirs = { ...DIRS };
let tmp = '';

function sandboxed(): void {
  if (!tmp) throw new Error('refusing to run: the sandbox folder has not been created');
  const root = path.resolve(tmp); // this run's own pb-approval-* folder, never the project and never temp as a whole
  for (const key of ['working', 'approved', 'candidates', 'rejected', 'golden', 'reports', 'screenshots'] as const) {
    const rel = path.relative(root, path.resolve(DIRS[key]));
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error(`refusing to run: DIRS.${key} is not inside the sandbox (${DIRS[key]})`);
  }
}

beforeAll(() => {
  const real = readAllRaw('working'); // read BEFORE redirecting
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-approval-'));
  Object.assign(DIRS, {
    working: path.join(tmp, 'content'),
    approved: path.join(tmp, 'approved'),
    candidates: path.join(tmp, 'candidates'),
    rejected: path.join(tmp, 'rejected'),
    golden: path.join(tmp, 'golden'),
    reports: path.join(tmp, 'reports'),
    screenshots: path.join(tmp, 'reports', 'screenshots'),
  });
  sandboxed();
  for (const key of SECTION_KEYS) {
    const w = writeSection(key, real[key], 'working');
    if (!w.ok) throw new Error(`could not seed the sandbox with ${key}: ${w.error}`);
  }
});

afterAll(() => {
  Object.assign(DIRS, savedDirs);
  if (tmp && path.basename(tmp).startsWith('pb-approval-') && tmp.startsWith(os.tmpdir())) fs.rmSync(tmp, { recursive: true, force: true });
});

beforeEach(() => sandboxed());

type Palette = { meta: { status: string }; colors: Record<string, { role: string }> };
type Env = { meta: { status: string }; wind: { strength: number } };
const windier = (strength: number): Env => {
  const env = structuredClone(readRaw('environment')) as Env;
  env.wind.strength = strength;
  return env;
};

describe('the sandbox', () => {
  it('refuses to run if any directory points outside the temp folder', () => {
    const keep = DIRS.approved;
    DIRS.approved = path.join(ROOT, 'approved');
    try {
      expect(() => sandboxed()).toThrow(/refusing to run/);
    } finally {
      DIRS.approved = keep;
    }
    expect(() => sandboxed()).not.toThrow();
  });
});

describe('the approval guard (AGENTS.md rule 2)', () => {
  it('refuses a plain write that marks a section approved', () => {
    const body = structuredClone(readRaw('palette')) as Palette;
    body.meta.status = 'approved';
    const r = writeSection('palette', body);
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.error).toMatch(/human approval workflow/);
    expect((readRaw('palette') as Palette).meta.status).not.toBe('approved');
    expect(approvalLog()).toEqual([]);
  });

  it('records an approval as a snapshot plus a log line, and only then may the working file say approved', () => {
    const rec = approveSection('palette', 'looks right', 'test');
    expect('error' in rec).toBe(false);
    const snapshot = readRaw('palette', 'approved') as { meta: { status: string; approvalNote: string } };
    expect(snapshot.meta).toMatchObject({ status: 'approved', approvalNote: 'looks right' });
    expect(approvalLog()).toHaveLength(1);
    expect(approvalLog()[0]).toMatchObject({ section: 'palette', by: 'test', note: 'looks right' });
    const working = readRaw('palette') as Palette;
    expect(working.meta.status).toBe('approved');
    expect(writeSection('palette', working).ok, 'an identical body may keep the label').toBe(true);
    expect(statusReport().find((s) => s.key === 'palette')).toMatchObject({ status: 'approved', drift: false });
  });

  it('will not let an edited body keep the approved label, and shows the drift once it is saved as a candidate', () => {
    const working = structuredClone(readRaw('palette')) as Palette;
    const [first] = Object.keys(working.colors);
    working.colors[first].role = 'edited after approval';
    expect(writeSection('palette', working).ok).toBe(false);
    working.meta.status = 'candidate';
    expect(writeSection('palette', working).ok).toBe(true);
    expect(statusReport().find((s) => s.key === 'palette')).toMatchObject({ status: 'candidate', drift: true });
    expect((readRaw('palette', 'approved') as Palette).colors[first].role, 'the approved snapshot is untouched').not.toBe('edited after approval');
  });
});

describe('candidates', () => {
  it('rejects a candidate whose content does not match the schema, and creates nothing', () => {
    const r = createCandidate({ title: 'Broken', kind: 'environment', sections: { environment: { nonsense: true } } });
    expect(r).toHaveProperty('error');
    expect(listCandidates().candidates).toEqual([]);
  });

  it('stores a candidate with its screenshots, and lets a human reject it without changing anything else', () => {
    const made = createCandidate({ title: 'Windier', kind: 'environment', notes: 'n', createdBy: 'test', sections: { environment: windier(0.9) }, screenshots: { 'Wind Day': PNG } });
    if ('error' in made) throw new Error(made.error);
    expect(made).toMatchObject({ status: 'candidate', createdBy: 'test', screenshots: ['wind-day.png'] });
    expect(fs.readFileSync(path.join(DIRS.candidates, made.id, 'wind-day.png')).subarray(1, 4).toString()).toBe('PNG');
    expect(listCandidates().candidates.map((c) => c.id)).toEqual([made.id]);

    const logged = approvalLog().length;
    expect(rejectCandidate(made.id, 'too windy')).toMatchObject({ status: 'rejected', reason: 'too windy' });
    expect(listCandidates()).toMatchObject({ candidates: [], rejected: [{ id: made.id }] });
    expect(fs.existsSync(path.join(DIRS.rejected, made.id, 'wind-day.png'))).toBe(true);
    expect(approvalLog()).toHaveLength(logged);
    expect((readRaw('environment') as Env).wind.strength).not.toBe(0.9);
    expect(readRaw('environment', 'approved')).toBeUndefined();
  });

  it('turns an approved candidate into the standard: both channels, a log line per section, and Golden Reference shots', () => {
    const made = createCandidate({ title: 'Breezier', kind: 'environment', sections: { environment: windier(0.9) }, screenshots: { 'Wind Day': PNG } });
    if ('error' in made) throw new Error(made.error);
    const logged = approvalLog().length;
    const done = approveCandidate(made.id, 'golden');
    if ('error' in done) throw new Error(done.error);
    expect(done.approvals.map((a) => a.section)).toEqual(['environment']);
    expect(done.approvals[0]).toMatchObject({ candidate: made.id, by: 'human (Studio)', note: 'golden' });
    expect(approvalLog()).toHaveLength(logged + 1);
    for (const channel of ['working', 'approved'] as const) {
      const env = readRaw('environment', channel) as Env;
      expect(env.wind.strength, channel).toBe(0.9);
      expect(env.meta.status, channel).toBe('approved');
    }
    expect(fs.existsSync(path.join(DIRS.golden, `${made.id}--wind-day.png`))).toBe(true);
    expect(listCandidates()).toMatchObject({ candidates: [], approved: [{ id: made.id, status: 'approved' }] });
  });

  it('approves a scene candidate into its own habitat file without touching the default forest scene', () => {
    const defaultBefore = readRaw('scene', 'working');
    const candidateScene = structuredClone(defaultBefore) as { meta: Record<string, unknown>; tiles: { id: string }[] };
    candidateScene.meta = { ...candidateScene.meta, id: 'sakura-retreat', status: 'candidate' };
    const made = createCandidate({ title: 'Sakura layout', kind: 'scene', sections: { scene: candidateScene } });
    if ('error' in made) throw new Error(made.error);
    const done = approveCandidate(made.id, 'looks tidy');
    if ('error' in done) throw new Error(done.error);
    expect(done.approvals[0]).toMatchObject({ section: 'scene', sceneId: 'sakura-retreat' });
    expect(approvalLog().at(-1)).toMatchObject({ section: 'scene', sceneId: 'sakura-retreat' });
    expect(readRaw('scene', 'working')).toEqual(defaultBefore);
    for (const channel of ['working', 'approved'] as const) {
      const scene = readRaw('scene', channel, 'sakura-retreat') as { meta: { id: string; status: string } };
      expect(scene.meta.id).toBe('sakura-retreat');
      expect(scene.meta.status).toBe('approved');
    }
  });

  it('answers cleanly for a candidate that does not exist', () => {
    expect(approveCandidate('no-such-candidate', 'x')).toHaveProperty('error');
    expect(rejectCandidate('no-such-candidate', 'x')).toHaveProperty('error');
  });
});

describe('the real repository', () => {
  it('was never touched: approved/, candidates/, rejected/ and assets/golden/ are exactly as they were', () => {
    expect(REAL_TREES.map(fingerprint)).toEqual(realBefore);
    // and nothing in the real approvals log came from these tests
    const log = path.join(ROOT, 'approved', 'approvals.jsonl');
    if (fs.existsSync(log)) expect(fs.readFileSync(log, 'utf8')).not.toMatch(/"by":"test"/);
  });
});
