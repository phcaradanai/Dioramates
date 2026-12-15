/**
 * CLI: write the metric scale audit of the working content (ADR 0022) to reports/m03/scale-audit.json.
 *   node tools/scale-report.ts [--print]
 * Everything is measured from the built rig and the resolved scene, never copied from content declarations: the
 * creature per clip (every clip posed, vertex-exact bounds), every object by category range, every placed tree, and the
 * navigation grid. Compare it with `reports/m03-baseline-scale-audit.json` (Milestone 02, before the migration).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseContent } from '../src/core/content.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { objectHeight } from '../src/core/scale.ts';
import { validateContent } from '../src/core/validate.ts';
import { measureCreature } from '../src/render/scale.ts';
import { readAllRaw } from './content-io.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { content: c, issues: schemaIssues } = parseContent(readAllRaw('working'));
if (!c) {
  console.error('content does not parse:', schemaIssues.map((i) => `[${i.section}] ${i.message.split('\n')[0]}`).join('; '));
  process.exit(1);
}

const round = (v: number, d = 3) => +v.toFixed(d);
const m = measureCreature(c);
const s = c.standards.scale;
const { tiles } = resolveTiles(c);
const { slots } = resolveSlots(c, tiles);
const report = validateContent(c, { measure: m });

const objects = Object.entries(c.objects.objects).map(([id, o]) => {
  const range = s.categories[o.category]?.height ?? [0, 0];
  const placed = slots.filter((p) => p.fill.object === id).map((p) => round(o.height * p.scale * s.metersPerUnit, 2));
  return {
    id,
    category: o.category,
    designHeight: o.height,
    scale: o.scale,
    heightM: round(objectHeight(c, id), 3),
    categoryRangeM: range,
    placedHeightsM: placed,
    inRange: objectHeight(c, id) >= range[0] - 1e-9 && objectHeight(c, id) <= range[1] + 1e-9,
  };
});
const trees = objects.filter((o) => o.category === 'tree').flatMap((o) => o.placedHeightsM);

const out = {
  purpose: 'Metric scale audit of the working content, measured from the built rig and the resolved scene (ADR 0022). Before: reports/m03-baseline-scale-audit.json.',
  units: {
    metersPerUnit: s.metersPerUnit,
    tileM: c.standards.tile.size * s.metersPerUnit,
    surfaceCellM: (c.standards.tile.size / c.standards.tile.cellsPerSide) * s.metersPerUnit,
    navCellM: (c.standards.tile.size / (c.standards.tile.cellsPerSide * c.standards.tile.navSubdivision)) * s.metersPerUnit,
  },
  humanReference: s.human,
  creature: {
    species: c.creature.species,
    scale: c.creature.scale,
    limitM: s.creature.maxHeight,
    peakLimitM: s.creature.maxPeakHeight,
    heightM: round(m.height),
    restM: round(m.rest),
    tallestStandingClip: m.tallestClip,
    peakM: round(m.peak),
    peakClip: m.peakClip,
    widthM: round(m.width),
    depthM: round(m.depth),
    byClipM: Object.fromEntries(Object.entries(m.byClip).map(([k, v]) => [k, round(v)]).sort((a, b) => (b[1] as number) - (a[1] as number))),
    underLimit: m.height <= s.creature.maxHeight,
  },
  objects,
  trees: { minM: trees.length ? Math.min(...trees) : null, maxM: trees.length ? Math.max(...trees) : null, ratioToCreature: trees.length ? round(Math.min(...trees) / m.height, 2) : null, required: s.treeToCreatureMin },
  validation: { errors: report.stats.errors, warnings: report.stats.warnings, stats: report.stats, issues: report.issues },
};

const file = resolve(root, 'reports', 'm03', 'scale-audit.json');
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(
  `✔ reports/m03/scale-audit.json: creature ${round(m.height * 100, 1)} cm standing (limit ${s.creature.maxHeight * 100} cm), peak ${round(m.peak * 100, 0)} cm, ` +
    `smallest tree ${trees.length ? round(Math.min(...trees), 2) : '–'} m, ${report.stats.errors} errors`,
);
if (process.argv.includes('--print')) console.log(JSON.stringify(out.creature, null, 2));
process.exit(report.stats.errors ? 1 : 0);
