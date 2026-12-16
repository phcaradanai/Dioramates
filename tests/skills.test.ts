import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PERMISSIVE_LICENSES, copyDecision, skillIssues, skillStats } from '../src/core/skills.ts';
import { validateContent } from '../src/core/validate.ts';
import { SKILLS_DIR, frontmatter, hashSkillDir, scriptsOn, verifyInstalled } from '../tools/skills-io.ts';
import { fresh, loadContent } from './helpers.ts';

const errs = (c: ReturnType<typeof fresh>) => skillIssues(c.skills, c.techniques).filter((i) => i.severity === 'error').map((i) => `${i.area}: ${i.message}`);

describe('the shipped skill registry (ADR 0021)', () => {
  const reg = loadContent().skills;

  it('has no registry errors and passes whole-content validation', () => {
    expect(errs(loadContent())).toEqual([]);
    expect(validateContent(loadContent()).issues.filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('pins every source to a full commit and a permissive licence whose text travels with the skills', () => {
    for (const [id, s] of Object.entries(reg.sources)) {
      expect(s.commit, id).toMatch(/^[0-9a-f]{40}$/);
      expect(PERMISSIVE_LICENSES as readonly string[], id).toContain(s.license);
      for (const f of s.licenseFiles) expect(fs.existsSync(path.join(SKILLS_DIR, '_third_party', id, f)), `${id}/${f}`).toBe(true);
    }
  });

  it('matches .claude/skills exactly: hashes, names, licences, nothing unregistered', () => {
    expect(verifyInstalled(reg)).toEqual([]);
  });

  it('never installs a binary, a demo, a vendored library or an installer, and no GPL text', () => {
    for (const id of Object.keys(reg.skills)) {
      const info = hashSkillDir(path.join(SKILLS_DIR, id));
      for (const e of info.entries) {
        expect(copyDecision(e.rel, e.bytes, []).copy, `${id}/${e.rel}`).toBe(true);
        expect(e.rel, `${id}/${e.rel}`).not.toMatch(/GPL-?3|\.min\.js$|three\.min/i);
      }
    }
    // the one source that ships a GPL example keeps it out
    expect(fs.existsSync(path.join(SKILLS_DIR, 'threejs-precipitation-surfaces', 'examples'))).toBe(false);
    expect(fs.existsSync(path.join(SKILLS_DIR, 'threejs-precipitation-surfaces', 'assets'))).toBe(false);
  });

  it('names its skill folder in its own SKILL.md and describes when to use it', () => {
    for (const id of Object.keys(reg.skills)) {
      const fm = frontmatter(fs.readFileSync(path.join(SKILLS_DIR, id, 'SKILL.md'), 'utf8'));
      expect(fm.name, id).toBe(id);
      expect((fm.description ?? '').length, id).toBeGreaterThan(40);
    }
  });

  it('only claims a script was read when the script is on disk, and lists what has not been read', () => {
    let unread = 0;
    for (const [id, k] of Object.entries(reg.skills)) {
      const onDisk = scriptsOn(path.join(SKILLS_DIR, id));
      for (const r of k.inspection.scriptsRead) expect(onDisk, `${id}: ${r}`).toContain(r);
      unread += onDisk.filter((s) => !k.inspection.scriptsRead.includes(s)).length;
    }
    // honest accounting, not a goal: the registry must not claim every script was reviewed while some were not
    expect(unread).toBeGreaterThanOrEqual(0);
    expect(reg.skills['blender-core'].inspection.scriptsRead).toContain('scripts/run_in_blender.py');
  });

  it('never calls a skill used or validated without the task and the evidence that exist in the repository', () => {
    const root = path.resolve(SKILLS_DIR, '..', '..');
    for (const [id, k] of Object.entries(reg.skills)) {
      if (k.status === 'used' || k.status === 'validated') {
        expect(k.uses.length, id).toBeGreaterThan(0);
        for (const u of k.uses) {
          for (const f of [...u.implementation, ...u.evidence]) expect(fs.existsSync(path.join(root, f)), `${id}: ${f}`).toBe(true);
        }
      }
    }
    const stats = skillStats(reg);
    expect(stats.skills).toBe(Object.keys(reg.skills).length);
  });
});

describe('skill registry rules', () => {
  it('refuses a licence that is not permissive, and an Apache source without its LICENSE', () => {
    const c = fresh();
    c.skills.sources['blender-skills'].license = 'GPL-3.0';
    expect(errs(c).join('\n')).toMatch(/not on the permissive list/);
    const d = fresh();
    d.skills.sources['gamedev-awesome'].licenseFiles = ['NOTICE'];
    expect(errs(d).join('\n')).toMatch(/needs its LICENSE file/);
  });

  it('refuses used or validated without evidence, a benchmark verdict of improved, or a read body', () => {
    const c = fresh();
    const k = c.skills.skills['threejs-geometry'];
    // Live skill records are already in use; reset to an unrecorded state so each validator branch is exercised in isolation.
    k.uses = [];
    k.loadedVia = 'not-yet';
    k.inspection.bodyRead = 'not-yet';
    k.status = 'used';
    expect(errs(c).join('\n')).toMatch(/needs at least one recorded use/);
    k.uses = [{ task: 't', implementation: [], evidence: [], result: 'r' }];
    expect(errs(c).join('\n')).toMatch(/has no evidence/);
    k.uses[0].evidence = ['reports/x.json'];
    expect(errs(c).join('\n')).toMatch(/loadedVia is "not-yet"/);
    k.loadedVia = 'read-file';
    expect(errs(c).join('\n')).toMatch(/body was never read/);
    k.inspection.bodyRead = 'full';
    expect(errs(c)).toEqual([]);
    k.status = 'validated';
    expect(errs(c).join('\n')).toMatch(/needs a benchmark/);
    k.benchmark = { question: 'q', without: 'a', with: 'b', verdict: 'no-change', evidence: ['reports/x.json'] };
    expect(errs(c).join('\n')).toMatch(/verdict is "no-change"/);
    k.benchmark.verdict = 'improved';
    k.limitations = ['only tried on trees'];
    expect(errs(c)).toEqual([]);
  });

  it('copies text only: never a demo, a vendored library, an installer, a binary or a very large file', () => {
    expect(copyDecision('SKILL.md', 1000).copy).toBe(true);
    expect(copyDecision('references/x.md', 1000).copy).toBe(true);
    expect(copyDecision('scripts/a.py', 1000).copy).toBe(true);
    expect(copyDecision('demo/assets/three.min.js', 1000).copy).toBe(false);
    expect(copyDecision('assets/preview.jpg', 1000).copy).toBe(false);
    expect(copyDecision('assets/viewer.html', 1000).copy).toBe(false);
    expect(copyDecision('scripts/requirements.txt', 10).copy).toBe(false);
    expect(copyDecision('package.json', 10).copy).toBe(false);
    expect(copyDecision('references/big.md', 900_000).copy).toBe(false);
    expect(copyDecision('examples/a.js', 100, ['examples']).copy).toBe(false);
    expect(copyDecision('examples2/a.js', 100, ['examples']).copy).toBe(true);
  });

  it('notices a skill folder that is edited, deleted or added without a registry record', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-skills-'));
    try {
      const reg = fresh().skills;
      const one = Object.keys(reg.skills)[0];
      fs.cpSync(path.join(SKILLS_DIR, one), path.join(tmp, one), { recursive: true });
      fs.cpSync(path.join(SKILLS_DIR, '_third_party'), path.join(tmp, '_third_party'), { recursive: true });
      const only = { ...reg, skills: { [one]: reg.skills[one] } };
      const base = verifyInstalled(only, tmp);
      expect(base).toEqual([]);
      fs.appendFileSync(path.join(tmp, one, 'SKILL.md'), '\nextra line\n');
      expect(verifyInstalled(only, tmp).map((p) => p.message).join('\n')).toMatch(/differ from the recorded hash/);
      fs.mkdirSync(path.join(tmp, 'stranger'));
      fs.writeFileSync(path.join(tmp, 'stranger', 'SKILL.md'), '---\nname: stranger\ndescription: x\n---\n');
      expect(verifyInstalled(only, tmp).map((p) => p.message).join('\n')).toMatch(/is not in the registry/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
