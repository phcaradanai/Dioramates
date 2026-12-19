/**
 * Quick per-garden spatial check used while authoring layouts (read-only).
 * Usage: node tools/living-gardens/check-garden.ts <habitat-id> [...]
 * Prints spatial errors + warnings, nav components, POI issues, behaviour warnings and local discovery matches.
 */
import fs from 'node:fs';
import path from 'node:path';
import { HABITAT_SCENES, parseSection } from '../../src/core/content.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { NavGrid, computePois } from '../../src/core/nav.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { validateContent } from '../../src/core/validate.ts';
import { validateLayout } from '../../src/core/placement.ts';
import { loadContent } from '../../tests/helpers.ts';

const base = loadContent();
let failed = false;
for (const id of process.argv.slice(2)) {
  const meta = (HABITAT_SCENES as Record<string, { file: string }>)[id];
  const parsed = parseSection('scene', JSON.parse(fs.readFileSync(path.join('content', meta.file), 'utf8')));
  if (!parsed.ok) { console.log('==', id, 'PARSE', parsed.error); failed = true; continue; }
  const content = { ...base, scene: parsed.value };
  const { tiles, issues: tileIssues } = resolveTiles(content);
  const { slots, issues: slotIssues } = resolveSlots(content, tiles);
  const nav = new NavGrid(content, tiles, slots, buildPhysicalLayout(content, tiles, slots));
  const { pois, issues: poiIssues } = computePois(content, tiles, slots, nav);
  const comps = nav.components();
  const main = new Set(comps[0] ?? []);
  const spatial = validateLayout(content);
  const behavior = validateContent(content).issues.filter((i) => i.area === 'behavior' || i.severity === 'error');
  const local = base.behavior.living?.discoveries?.[id];
  const ponds = pois.filter((p) => p.cell && main.has(p.cell) && p.tags.includes('pond')).length;
  const disc = local ? pois.filter((p) => p.cell && main.has(p.cell) && local.tags.some((t) => p.tags.includes(t))).length : -1;
  console.log('==', id, 'objects', slots.length, 'walk', nav.walkableCount(), 'comps', JSON.stringify(comps.map((c) => c.length)),
    'errors', spatial.counts.error, 'warnings', spatial.counts.warning, 'pondPois', ponds, 'discoveryPois', disc);
  for (const i of [...tileIssues, ...slotIssues]) console.log('   TILE', i);
  for (const i of spatial.issues) if (i.severity !== 'info') console.log('  ', i.severity.toUpperCase(), i.code, i.message);
  for (const p of poiIssues) console.log('   POI', p);
  for (const b of behavior) console.log('   BEH', b.severity, b.message);
  if (spatial.counts.error || comps.length !== 1 || !ponds) failed = true;
}
process.exitCode = failed ? 1 : 0;
