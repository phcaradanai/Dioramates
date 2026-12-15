import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TECHNIQUE_CATEGORIES, type TechniqueT } from '../src/core/schema.ts';
import { CATEGORY_LABEL, STATUS_ORDER, filterTechniques } from '../src/core/techniques.ts';
import { validateContent } from '../src/core/validate.ts';
import { DIRS } from '../tools/content-io.ts';
import { fresh, loadContent } from './helpers.ts';

/** The Technique Library is only useful if it is true: validated records must point at code and images that exist. */
const ROOT = path.dirname(DIRS.working);
const exists = (rel: string) => fs.existsSync(path.join(ROOT, rel));
const errors = (c: ReturnType<typeof fresh>) => validateContent(c).issues.filter((i) => i.severity === 'error');

describe('the shipped Technique Library', () => {
  const lib = loadContent().techniques;
  const all = Object.entries(lib.techniques);

  it('has no validation errors', () => {
    expect(errors(loadContent())).toEqual([]);
  });

  it('covers a known category with every record, and labels every category for the Studio', () => {
    for (const [id, t] of all) expect(TECHNIQUE_CATEGORIES as readonly string[], id).toContain(t.category);
    for (const c of TECHNIQUE_CATEGORIES) expect(CATEGORY_LABEL[c], c).toBeTruthy();
  });

  it('only promotes techniques whose code, examples and decision exist in the repository', () => {
    const validated = all.filter(([, t]) => t.status === 'validated');
    expect(validated.length).toBeGreaterThan(0);
    for (const [id, t] of validated) {
      expect(t.implementation?.files.length, `${id} has implementation files`).toBeGreaterThan(0);
      for (const f of t.implementation?.files ?? []) expect(exists(f), `${id}: ${f}`).toBe(true);
    }
    for (const [id, t] of all) {
      for (const e of t.evidence) expect(exists(e), `${id}: ${e}`).toBe(true);
      if (t.decision) expect(fs.existsSync(path.join(DIRS.bible, 'decisions', t.decision)), `${id}: ${t.decision}`).toBe(true);
    }
  });

  it('keeps the research log honest: only a registered skill source is installed, and an unread source says so', () => {
    const research = Object.entries(lib.research);
    expect(research.length).toBeGreaterThan(0);
    const registered = loadContent().skills.sources;
    for (const [id, r] of research) {
      if (r.installed) expect(registered[r.skillSource ?? ''], `${id} is installed but is not in skills.sources (ADR 0021)`).toBeDefined();
      else expect(r.skillSource, `${id} names a skillSource but is not installed`).toBeUndefined();
    }
    // study-only references stay study-only
    for (const id of ['small-world', 'three-js-manual', 'folio-2025']) expect(lib.research[id]?.installed, id).toBe(false);
    // folio-2025 was never read (the request was declined): it must never be described as read
    expect(lib.research['folio-2025']?.review).toBe('not-reviewed');
    for (const [id, t] of all) {
      for (const s of t.sources) {
        if (/folio/i.test(s.name)) expect(s.use, `${id} cites folio without having read it`).toBe('not-reviewed');
      }
    }
  });
});

describe('Technique Library validation rules', () => {
  const validatedId = 'ao-gbuffer-filter';

  it('refuses to call a technique validated without implementation, example, limits or source', () => {
    for (const strip of ['implementation', 'evidence', 'limitations', 'sources'] as const) {
      const c = fresh();
      const t = c.techniques.techniques[validatedId];
      if (strip === 'implementation') delete t.implementation;
      else t[strip] = [];
      const messages = errors(c).filter((e) => e.area === `techniques.${validatedId}`);
      expect(messages.length, strip).toBeGreaterThan(0);
    }
  });

  it('allows an idea without evidence while it is only studied', () => {
    const c = fresh();
    const t = c.techniques.techniques['bevel-every-visible-edge'];
    expect(t.status).toBe('studied');
    expect(t.evidence).toEqual([]);
    expect(errors(c)).toEqual([]);
  });

  it('never lets educational-only or unknown sources be adapted', () => {
    for (const license of ['educational-only', 'unknown']) {
      const c = fresh();
      c.techniques.techniques[validatedId].sources.push({ name: 'x', license, use: 'adapted' });
      expect(errors(c).map((e) => e.message).join('\n'), license).toMatch(/may be studied but never adapted/);
    }
  });

  it('rejects marking a research source installed unless the skill registry holds it (ADR 0021)', () => {
    const c = fresh();
    c.techniques.research['small-world'].installed = true;
    expect(errors(c).map((e) => e.message).join('\n')).toMatch(/names no skillSource/);
    c.techniques.research['small-world'].skillSource = 'not-a-source';
    expect(errors(c).map((e) => e.message).join('\n')).toMatch(/is not in skills\.sources/);
  });

  it('counts what it validated', () => {
    const { stats } = validateContent(loadContent());
    expect(stats.techniques).toBeGreaterThan(0);
    expect(stats.techniquesValidated).toBeGreaterThan(0);
    expect(stats.techniqueCategoriesValidated).toBeGreaterThan(0);
  });
});

describe('filterTechniques (Studio search)', () => {
  const mk = (over: Partial<TechniqueT>): TechniqueT => ({
    title: 't',
    category: 'rounded-geometry',
    status: 'studied',
    version: 1,
    updated: '2026-12-10',
    summary: '',
    tags: [],
    sources: [],
    parameters: [],
    evidence: [],
    measured: [],
    limitations: [],
    ...over,
  });
  const lib = {
    ...loadContent().techniques,
    techniques: {
      'soft-bevel': mk({ title: 'Soft bevel', summary: 'rounded edges for vinyl', tags: ['normals'], status: 'validated' }),
      'wind-sway': mk({ title: 'Wind sway', category: 'water-wind-vfx', tags: ['shader', 'vegetation'], status: 'trial' }),
      'bad-idea': mk({ title: 'Bad idea', category: 'water-wind-vfx', status: 'rejected', sources: [{ name: 'Some repo', license: 'MIT', use: 'idea-only' }] }),
    },
  };

  it('matches every word anywhere in the record, case-insensitively', () => {
    expect(filterTechniques(lib, { query: 'VINYL edges' }).map(([id]) => id)).toEqual(['soft-bevel']);
    expect(filterTechniques(lib, { query: 'shader vegetation' }).map(([id]) => id)).toEqual(['wind-sway']);
    expect(filterTechniques(lib, { query: 'some repo mit' }).map(([id]) => id)).toEqual(['bad-idea']);
    expect(filterTechniques(lib, { query: 'nothing like this' })).toEqual([]);
  });

  it('narrows by category and status and lists validated first', () => {
    expect(filterTechniques(lib, { category: 'water-wind-vfx' }).map(([id]) => id)).toEqual(['wind-sway', 'bad-idea']);
    expect(filterTechniques(lib, { status: 'rejected' }).map(([id]) => id)).toEqual(['bad-idea']);
    const order = filterTechniques(lib).map(([, t]) => STATUS_ORDER.indexOf(t.status));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(filterTechniques(lib)[0][0]).toBe('soft-bevel');
  });

  it('finds the shipped validated AO technique by what an agent would search for', () => {
    const shipped = loadContent().techniques;
    for (const q of ['ao', 'billboard artifact', 'PbGTAOPass', 'src/render/ao.ts']) {
      expect(filterTechniques(shipped, { query: q }).map(([id]) => id), q).toContain('ao-gbuffer-filter');
    }
  });
});
