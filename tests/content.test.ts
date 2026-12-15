import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECTION_BIBLE, SECTION_KEYS, parseSection, toFileJSON } from '../src/core/content.ts';
import { validateContent } from '../src/core/validate.ts';
import { DIRS, contentHash, readRaw, sectionPath } from '../tools/content-io.ts';
import { fresh, loadContent } from './helpers.ts';

describe('content files', () => {
  it('has all sixteen sections on disk and each parses against the schema', () => {
    expect(SECTION_KEYS).toHaveLength(16);
    for (const key of SECTION_KEYS) {
      expect(fs.existsSync(sectionPath(key)), `${key} file`).toBe(true);
      const r = parseSection(key, readRaw(key));
      expect(r.ok, `${key}: ${r.ok ? '' : r.error}`).toBe(true);
    }
  });

  it('is stored in the canonical format, so diffs only ever show real changes', () => {
    for (const key of SECTION_KEYS) {
      const text = fs.readFileSync(sectionPath(key), 'utf8');
      expect(toFileJSON(JSON.parse(text)), `${key} is not canonical: run npm run format`).toBe(text);
    }
  });

  it('points every section at an existing Bible chapter', () => {
    const c = loadContent();
    for (const key of SECTION_KEYS) {
      expect(c[key].meta.bible, key).toBe(SECTION_BIBLE[key]);
      expect(fs.existsSync(path.join(DIRS.bible, SECTION_BIBLE[key])), SECTION_BIBLE[key]).toBe(true);
    }
  });

  it('never calls a section approved unless it equals the human-approved snapshot (AGENTS.md rule 2)', () => {
    for (const key of SECTION_KEYS) {
      const working = readRaw(key, 'working') as { meta: { status: string } };
      if (working.meta.status !== 'approved') continue;
      const snapshot = readRaw(key, 'approved');
      expect(snapshot, `${key} says approved but has no approved snapshot`).toBeDefined();
      expect(contentHash(working), `${key} says approved but differs from its snapshot`).toBe(contentHash(snapshot));
    }
  });
});

describe('toFileJSON (the canonical file format)', () => {
  it('keeps short structures on one line and ends with a newline', () => {
    expect(toFileJSON({ a: [1, 2, 3], b: { c: 'x' } })).toBe('{ "a": [1, 2, 3], "b": { "c": "x" } }\n');
    expect(toFileJSON({ a: [], b: {} })).toBe('{ "a": [], "b": {} }\n');
  });

  it('expands what does not fit in 120 columns, two spaces per level', () => {
    const long = 'x'.repeat(80);
    expect(toFileJSON({ a: long, b: long })).toBe(`{\n  "a": "${long}",\n  "b": "${long}"\n}\n`);
  });

  it('drops undefined values and is idempotent', () => {
    expect(toFileJSON({ a: 1, b: undefined })).toBe('{ "a": 1 }\n');
    const once = toFileJSON({ list: Array.from({ length: 40 }, (_, i) => ({ id: i, label: `item ${i}` })), note: 'n' });
    expect(toFileJSON(JSON.parse(once))).toBe(once);
  });
});

describe('validator', () => {
  const errors = (c: ReturnType<typeof fresh>) => validateContent(c).issues.filter((i) => i.severity === 'error');
  const warnings = (c: ReturnType<typeof fresh>) => validateContent(c).issues.filter((i) => i.severity === 'warning');

  it('finds no errors in the shipped content', () => {
    expect(errors(loadContent())).toEqual([]);
  });

  it('actually checked something', () => {
    const { stats } = validateContent(loadContent());
    expect(stats.connections).toBeGreaterThan(0);
    expect(stats.badConnections).toBe(0);
    expect(stats.navComponents).toBe(1);
    expect(stats.paletteColors).toBeGreaterThan(0);
    expect(stats.paletteOutOfLimits).toBe(0);
    expect(stats.variantSwaps).toBeGreaterThan(0);
    expect(stats.reachablePois).toBeGreaterThan(0);
  });

  it('rejects a Bible pointer that names the wrong chapter', () => {
    const c = fresh();
    c.standards.meta.bible = 'nope.md';
    expect(errors(c).map((e) => e.area)).toContain('meta');
  });

  it('rejects dangling references inside the creature and economy sections', () => {
    const c = fresh();
    const [variantId] = Object.keys(c.creature.variants);
    c.creature.variants[variantId].finish = 'no_such_finish';
    expect(Object.values(c.creature.variants).some((v) => v.rarity === 'epic')).toBe(true);
    delete c.economy.rarities.epic; // creatures and the egg still use it
    c.economy.eggs.meadow_egg.pool[0].species = 'ghost';
    c.economy.objectVariants.push({ object: 'tree_round', variant: 'no_such_variant', cost: 1, status: 'provisional' });
    const messages = errors(c).map((e) => e.message).join('\n');
    expect(messages).toMatch(/unknown finish "no_such_finish"/);
    expect(messages).toMatch(/rarity "epic" is not in economy.rarities/);
    expect(messages).toMatch(/unknown rarity "epic"/);
    expect(messages).toMatch(/pool species "ghost" has no creature definition/);
    expect(messages).toMatch(/object "tree_round" has no variant "no_such_variant"/);
  });

  it('rejects a weighted egg tier with no hatchable creature, even when all odds sum to 100', () => {
    const c = fresh();
    c.economy.rarities.mythic = { ...c.economy.rarities.legendary, order: 99 };
    c.economy.rarities.common.weight -= 1;
    c.collection.exchangeDew.mythic = 1;
    c.economy.eggs.meadow_egg.rarityWeights.common -= 1;
    c.economy.eggs.meadow_egg.rarityWeights.mythic = 1;
    expect(errors(c)).toMatchObject([{ area: 'economy.eggs.meadow_egg', message: 'no creature variant of rarity "mythic" to hatch' }]);
  });
});
