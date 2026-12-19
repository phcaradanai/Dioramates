/** The old R05 trial document still validates structurally, but it no longer calculates capacity or gates land. */
import { describe, expect, it } from 'vitest';
import { validateProgressionRules, type ProgressionRules } from '../src/core/progressionContract.ts';
import { maxActiveMonsters, type CapacityRule } from '../src/core/capacity.ts';
import { landRules } from '../src/core/land.ts';
import trial from '../docs/production/candidates/r05-progression-trial-v1.json' with { type: 'json' };
import { loadContent } from './helpers.ts';

const rules = trial.rules as unknown as ProgressionRules;
const content = loadContent();
describe('superseded R05 trial document (non-live candidate)', () => {
  it('remains structurally valid for historical parsing only', () => {
    expect(trial.live).toBe(false);
    expect(trial.status).toBe('candidate');
    expect(validateProgressionRules(rules)).toEqual([]);
    expect(validateProgressionRules({ ...rules, plotSide: 2.5 })).not.toEqual([]);
    expect(validateProgressionRules({ ...rules, schemaVersion: 2 as 1 })).toEqual(['schemaVersion must be 1']);
  });
  it('runtime capacity ignores every entitlement/edition/slot field and uses only the authoritative tile formula', () => {
    const rule = content.collection.habitatCapacity as CapacityRule;
    expect(maxActiveMonsters(9, rule)).toBe(3);
    expect(maxActiveMonsters(18, rule)).toBe(6);
    expect(maxActiveMonsters(27, rule)).toBe(9);
    expect(rule).toEqual({ tilesPerHabitat: 9, creaturesPerHabitat: 3 });
    // Land comes from the approved expansion table, not the trial profile's maxTiles/slot schedule.
    const land = landRules(content);
    expect(land.tiers.map((t) => t.unlockedSlots)).toEqual([9, 18, 27, 36]);
    expect(land.tiers.map((t) => t.cost)).toEqual([0, 350, 800, 1600]);
  });
});
