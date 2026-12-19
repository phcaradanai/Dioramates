/** Compare the shared navigation and spatial checks for the baseline and revised scenes. */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseContent, HABITAT_SCENES } from '../../src/core/content.ts';
import { assessHabitatPlacement } from '../../src/production/habitatPlacementAudit.ts';
import { readAllRaw } from '../content-io.ts';

export const baselineCommit = '4da34910f9ceb84e1e2584635fd9438450292f66';
export const content = parseContent(readAllRaw('working')).content;
if (!content) throw new Error('Invalid content');
export const revisedScene = (id) => JSON.parse(fs.readFileSync('content/' + HABITAT_SCENES[id].file, 'utf8'));
export const baselineScene = (id) => JSON.parse(execFileSync('git', ['show', baselineCommit + ':content/' + HABITAT_SCENES[id].file], { encoding: 'utf8' }));

export const assess = (scene) => assessHabitatPlacement(content, scene);

if (process.argv[1]?.endsWith('placement-audit.mjs')) {
  const results = {};
  for (const id of Object.keys(HABITAT_SCENES)) {
    const before = assess(baselineScene(id)), after = assess(revisedScene(id));
    results[id] = { before, after };
    console.log(id, 'islands', before.islands, '→', after.islands, 'unreachable', before.unreachable.length, '→', after.unreachable.length,
      'spatial', before.spatial.length, '→', after.spatial.length);
  }
  fs.writeFileSync('reports/production/habitat-camera/placement-audit.json', JSON.stringify(results, null, 2) + '\n');
}
