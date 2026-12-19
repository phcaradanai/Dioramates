/** Compare the current physical layout with the integrated camera pass. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { HABITAT_SCENES, parseContent } from '../../src/core/content.ts';
import { readAllRaw } from '../content-io.ts';
import { assessHabitatPlacement } from '../../src/production/habitatPlacementAudit.ts';

const previous = 'a60d6c40a6947f2e296901d9536a82b5932e7339';
const content = parseContent(readAllRaw('working')).content;
assert.ok(content, 'Working content must parse');
function added(current, prior) {
  const counts = new Map();
  for (const item of prior) counts.set(item, (counts.get(item) ?? 0) + 1);
  return current.filter((item) => {
    const count = counts.get(item) ?? 0;
    if (count) counts.set(item, count - 1);
    return !count;
  });
}
const habitats = {}, totals = { before: { islands: 0, unreachable: 0, spatial: 0 }, after: { islands: 0, unreachable: 0, spatial: 0 } };
for (const [id, { file }] of Object.entries(HABITAT_SCENES)) {
  const baseline = JSON.parse(execFileSync('git', ['show', previous + ':content/' + file], { encoding: 'utf8' }));
  const current = JSON.parse(fs.readFileSync('content/' + file, 'utf8'));
  const before = assessHabitatPlacement(content, baseline), after = assessHabitatPlacement(content, current);
  assert.ok(after.islands <= before.islands, id + ' navigation islands');
  for (const key of ['unreachable', 'spatial']) assert.deepEqual(added(after[key], before[key]), [], id + ' new ' + key);
  habitats[id] = { before, after };
  for (const [stage, assessment] of [['before', before], ['after', after]]) {
    totals[stage].islands += assessment.islands;
    totals[stage].unreachable += assessment.unreachable.length;
    totals[stage].spatial += assessment.spatial.length;
  }
}
fs.writeFileSync('reports/production/habitat-function/placement-audit.json', JSON.stringify({ previous, totals, habitats }, null, 2) + '\n');
console.log('No new physical findings across ' + Object.keys(habitats).length + ' habitats.', totals);
