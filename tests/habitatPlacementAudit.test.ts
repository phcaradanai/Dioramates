import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HABITAT_SCENES, parseSection } from '../src/core/content.ts';
import { assessHabitatPlacement, type HabitatPlacementAssessment } from '../src/production/habitatPlacementAudit.ts';
import { loadContent } from './helpers.ts';

const baseline = JSON.parse(readFileSync('tests/fixtures/habitat-placement-baseline.json', 'utf8')) as {
  habitats: Record<string, HabitatPlacementAssessment>;
};

function addedEntries(current: string[], previous: string[]): string[] {
  const counts = new Map<string, number>();
  for (const item of previous) counts.set(item, (counts.get(item) ?? 0) + 1);
  return current.filter((item) => {
    const remaining = counts.get(item) ?? 0;
    if (!remaining) return true;
    counts.set(item, remaining - 1);
    return false;
  });
}

describe('habitat placement preserves baseline navigation and clearance', () => {
  it.each(Object.entries(HABITAT_SCENES))('%s', (id, entry) => {
    const scene = parseSection('scene', JSON.parse(readFileSync('content/' + entry.file, 'utf8')));
    if (!scene.ok) throw new Error(scene.error);
    const previous = baseline.habitats[id];
    expect(previous, id + ' baseline').toBeDefined();
    const current = assessHabitatPlacement(loadContent(), scene.value);
    expect(current.islands).toBeLessThanOrEqual(previous.islands);
    expect(addedEntries(current.unreachable, previous.unreachable)).toEqual([]);
    expect(addedEntries(current.spatial, previous.spatial)).toEqual([]);
  });
});
