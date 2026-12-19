import { describe, expect, it } from 'vitest';
import { Brain } from '../src/core/brain.ts';
import { INDIVIDUAL_BOOST, individualBias, quirkOf, validatePersonalities } from '../src/core/personality.ts';
import { buildTrialPersonalities, loadTrialProfile } from '../src/core/trialProfile.ts';
import { loadContent } from './helpers.ts';

const content = loadContent();
const rules = buildTrialPersonalities(loadTrialProfile());
const behaviors = Object.keys(content.behavior.behaviors);
const BODY_FORMS = ['curlet', 'pipkin', 'puddlim', 'cinderpuff', 'nimbus', 'noctule', 'grubbin'];
const TALENTS: Record<string, string> = { curlet: 'Gardener', pipkin: 'Explorer', puddlim: 'Water Lover', cinderpuff: 'Comforter', nimbus: 'Dreamer', noctule: 'Night Wanderer', grubbin: 'Treasure Finder' };

describe('personality candidates', () => {
  it('cover all seven existing body forms with their established identity', () => {
    expect(Object.keys(rules).sort()).toEqual([...BODY_FORMS].sort());
    for (const f of BODY_FORMS) expect(rules[f].talent).toBe(TALENTS[f]);
    expect(Object.keys(content.families.families).sort()).toEqual([...BODY_FORMS].sort());
  });
  it('only lean toward behaviours the brain really has, inside a gentle range', () => {
    expect(validatePersonalities(rules, behaviors)).toEqual([]);
    expect(validatePersonalities({ x: { ...rules.curlet, bias: { fly: 1 } } }, behaviors)).toHaveLength(1);
    expect(validatePersonalities({ x: { ...rules.curlet, bias: { nap: 3 } } }, behaviors)).toHaveLength(1);
  });
  it('give each friend a stable individual taste: two personal favourites on top of the species lean', () => {
    for (const f of BODY_FORMS) {
      const a = individualBias(rules[f], 'friend-1', behaviors);
      expect(individualBias(rules[f], 'friend-1', behaviors)).toEqual(a);
      const lean = (id: string) => rules[f].bias[id] ?? 1;
      const boosted = Object.keys(a).filter((id) => a[id] > lean(id) + 1e-9);
      expect(boosted).toHaveLength(2);
      for (const id of boosted) expect(a[id]).toBeCloseTo(lean(id) * INDIVIDUAL_BOOST, 6);
    }
    const tastes = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(individualBias(rules.pipkin, `p-${i}`, behaviors))));
    expect(tastes.size).toBeGreaterThan(1); // different friends differ
    expect(individualBias(undefined, 'x', behaviors)).toEqual({});
    expect(quirkOf(rules.nimbus, 'n-1')).toBeTruthy();
  });
  it('bias moves the brain toward a favourite without making anything impossible', () => {
    const plain = new Brain(content.behavior, 1);
    const fond = new Brain(content.behavior, 1);
    fond.bias = individualBias(rules.puddlim, 'friend-1', behaviors);
    const p = Object.fromEntries(plain.scoreAll(false).map((r) => [r.id, r.p]));
    const f = Object.fromEntries(fond.scoreAll(false).map((r) => [r.id, r]));
    expect(f.pond_play.p).toBeGreaterThan(p.pond_play);
    expect(Object.values(f).filter((r) => r.available).every((r) => r.p > 0)).toBe(true);
  });
});
