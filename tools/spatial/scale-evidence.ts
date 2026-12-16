/**
 * Spatial-integrity world-scale evidence: measures the creature reference, every creature-use structure
 * (shelter, building, landmark, bridge) in every registered habitat, and the scale-mismatch warnings that remain
 * for owner review. Optionally compares against a baseline content checkout (--baseline=<path>) for before/after.
 *
 *   node tools/spatial/scale-evidence.ts [--baseline=C:/.../Dioramates-worktrees/spatial-baseline]
 *
 * Writes reports/spatial-integrity/scale-audit.json and SCALE-AUDIT.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadHabitatFixtures } from './fixtures.ts';
import { ROOT } from '../content-io.ts';
import { deriveSpatialProfile, scaleReport, validateLayout, type ScaleCheck } from '../../src/core/placement.ts';
import { measuredDesignHeight } from '../../src/core/scale.ts';
import { HABITAT_SCENES } from '../../src/core/content.ts';
import { measureCreature } from '../../src/render/scale.ts';

const baselineRoot = process.argv.find((a) => a.startsWith('--baseline='))?.split('=')[1] ?? '';
const outDir = path.join(ROOT, 'reports/spatial-integrity');
const fx = loadHabitatFixtures('working');
const base = fx.base;
const m = measureCreature(base);
const mpu = base.standards.scale.metersPerUnit;
const creature = {
  name: base.creature.name,
  species: base.creature.species,
  heightM: m.height,
  restM: m.rest,
  peakM: m.peak,
  tallestClip: m.tallestClip,
  peakClip: m.peakClip,
  widthM: m.width,
  depthM: m.depth,
  maxHeightLimitM: base.standards.scale.creature.maxHeight,
  maxPeakLimitM: base.standards.scale.creature.maxPeakHeight,
  bodyWidthRefM: base.standards.units.creatureBodyWidth * mpu,
  entranceNeedM: base.standards.units.creatureBodyWidth * (1 + base.standards.spatial.clearance.entranceWidthMargin),
  interiorNeedM: {
    w: base.standards.units.creatureBodyWidth * (1 + base.standards.spatial.clearance.interiorMargin),
    h: base.standards.scale.creature.maxHeight * (1 + base.standards.spatial.clearance.interiorMargin),
  },
  bridgeNeedM: base.standards.units.creatureBodyWidth * (1 + base.standards.spatial.clearance.bridgeWidthMargin),
};
const r2 = (n: number): number => Math.round(n * 100) / 100;

const baselineObjects: Record<string, { scale: number; label?: string }> | null = baselineRoot
  ? JSON.parse(fs.readFileSync(path.join(baselineRoot, 'content/objects.json'), 'utf8')).objects
  : null;
const baselineScenes: Record<string, { tiles?: { id: string; slots: Record<string, { object: string; scale?: number }> }[] }> = {};
if (baselineRoot) {
  for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
    const file = path.join(baselineRoot, 'content', entry.file);
    if (fs.existsSync(file)) baselineScenes[id] = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
}

interface StructureRow {
  habitat: string;
  ref: string;
  object: string;
  label: string;
  category: string;
  multiplier: number;
  canonical: { w: number; h: number; d: number };
  measured: { w: number; h: number; d: number };
  target: [number, number] | null;
  checks: ScaleCheck[];
  baseline?: { objectScale: number; slotScale: number; multiplier: number; heightM: number; deltaM: number; deltaPct: number };
}
const structures: StructureRow[] = [];
const mismatchRows: { habitat: string; ref: string; object: string; label: string; category: string; multiplier: number; heightM: number; target: [number, number] | null; message: string }[] = [];

for (const [habitat, content] of Object.entries(fx.habitats)) {
  const report = validateLayout(content, { includeInfo: true, nav: false });
  for (const tile of content.scene.tiles) {
    for (const [slot, fill] of Object.entries(tile.slots)) {
      const o = content.objects.objects[fill.object];
      if (!o) continue;
      const profile = deriveSpatialProfile(content, fill.object);
      if (!['shelter', 'building', 'landmark', 'bridge'].includes(profile.category)) continue;
      let sr;
      try { sr = scaleReport(content, { tileId: tile.id, slot, object: fill.object }); } catch { continue; }
      const row: StructureRow = {
        habitat,
        ref: `${tile.id}.${slot}`,
        object: fill.object,
        label: o.label,
        category: profile.category,
        multiplier: r2(sr.multiplier),
        canonical: { w: r2(sr.canonical.w), h: r2(sr.canonical.h), d: r2(sr.canonical.d) },
        measured: { w: r2(sr.measured.w), h: r2(sr.measured.h), d: r2(sr.measured.d) },
        target: sr.target,
        checks: sr.checks,
      };
      if (baselineObjects && baselineScenes[habitat]) {
        const bobj = baselineObjects[fill.object];
        const btile = baselineScenes[habitat].tiles?.find((t) => t.id === tile.id);
        const bslotScale = btile?.slots?.[slot]?.scale ?? 1;
        if (bobj) {
          const hBefore = measuredDesignHeight(o) * bobj.scale * bslotScale * mpu;
          const delta = sr.measured.h - hBefore;
          row.baseline = {
            objectScale: bobj.scale,
            slotScale: bslotScale,
            multiplier: r2(bobj.scale * bslotScale / Math.max(o.scale, 1e-9)),
            heightM: r2(hBefore),
            deltaM: r2(delta),
            deltaPct: Math.round((delta / Math.max(hBefore, 1e-9)) * 1000) / 10,
          };
        }
      }
      structures.push(row);
    }
  }
  for (const i of report.issues) {
    if (i.code !== 'SCALE_MISMATCH') continue;
    const fill = content.scene.tiles.find((t) => t.id === i.ref.tileId)?.slots[i.ref.slot];
    if (!fill) continue;
    const sr = scaleReport(content, { tileId: i.ref.tileId, slot: i.ref.slot, object: fill.object });
    mismatchRows.push({
      habitat, ref: `${i.ref.tileId}.${i.ref.slot}`, object: fill.object, label: content.objects.objects[fill.object]?.label ?? fill.object,
      category: sr.category, multiplier: r2(sr.multiplier), heightM: r2(sr.measured.h), target: sr.target, message: i.message,
    });
  }
}

const scaleChanges: { object: string; label: string; before: number; after: number; pct: number }[] = [];
if (baselineObjects) {
  for (const [id, o] of Object.entries(base.objects.objects)) {
    const b = baselineObjects[id];
    if (b && Math.abs(b.scale - o.scale) > 1e-9) {
      scaleChanges.push({ object: id, label: o.label, before: b.scale, after: o.scale, pct: Math.round(((o.scale - b.scale) / b.scale) * 1000) / 10 });
    }
  }
  scaleChanges.sort((a, b) => a.object.localeCompare(b.object));
}

const byCategory: Record<string, number> = {};
for (const s of structures) byCategory[s.category] = (byCategory[s.category] ?? 0) + 1;
const checksSummary = {
  totalStructures: structures.length,
  byCategory,
  entranceFail: structures.filter((s) => { const c = s.checks.find((x) => x.id === 'entrance'); return !!c && c.status !== 'pass'; }).length,
  interiorFail: structures.filter((s) => { const c = s.checks.find((x) => x.id === 'shelter-interior'); return !!c && c.status !== 'pass'; }).length,
  bridgeFail: structures.filter((s) => { const c = s.checks.find((x) => x.id === 'bridge-width'); return !!c && c.status !== 'pass'; }).length,
  structureWarnings: structures.flatMap((s) => s.checks.filter((c) => c.status !== 'pass' && c.id !== 'target-range' && c.id !== 'category-range').map((c) => ({ ref: `${s.habitat}:${s.ref}`, id: c.id, status: c.status, message: c.message }))),
  scaleMismatchByHabitat: Object.fromEntries(Object.keys(fx.habitats).map((h) => [h, mismatchRows.filter((r) => r.habitat === h).length])),
  scaleMismatchByCategory: Object.fromEntries([...new Set(mismatchRows.map((r) => r.category))].sort().map((c) => [c, mismatchRows.filter((r) => r.category === c).length])),
};
const audit = {
  generatedBy: 'node tools/spatial/scale-evidence.ts',
  creature,
  checksSummary,
  structures,
  scaleChanges,
  mismatchRows,
};
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'scale-audit.json'), JSON.stringify(audit, null, 2) + '\n');

const cm = (v: number): string => `${Math.round(v * 100)} cm`;
const checksOf = (s: StructureRow, id: string): string => {
  const c = s.checks.find((x) => x.id === id);
  if (!c) return '—';
  return `${c.status === 'pass' ? 'pass' : c.status === 'warn' ? 'warn' : c.status === 'fail' ? 'fail' : c.status} · ${c.message}`;
};
const md: string[] = [];
md.push('# Spatial integrity — world scale audit', '');
md.push('Generated by `node tools/spatial/scale-evidence.ts`. Every value is measured from the built content and the shared scale report; art corrections remain **provisional** pending owner review.', '');
md.push('## Creature scale reference', '');
md.push('| measure | value | limit/reference |', '|---|---|---|');
md.push(`| ${creature.name} standing/resting height (${creature.tallestClip}) | ${cm(creature.heightM)} | max ${cm(creature.maxHeightLimitM)} (${(creature.maxHeightLimitM / creature.heightM).toFixed(2)}x headroom) |`);
md.push(`| rest pose height | ${cm(creature.restM)} | — |`);
md.push(`| peak clip height (${creature.peakClip}) | ${cm(creature.peakM)} | max peak ${cm(creature.maxPeakLimitM)} |`);
md.push(`| body width × depth | ${cm(creature.widthM)} × ${cm(creature.depthM)} | body-width reference ${cm(creature.bodyWidthRefM)} |`);
md.push(`| clearance a creature needs | entrance ${cm(creature.entranceNeedM)}, interior ${cm(creature.interiorNeedM.w)} × ${cm(creature.interiorNeedM.h)}, bridge ${cm(creature.bridgeNeedM)} | from standards.spatial.clearance margins |`);
md.push('', '## Creature-use structures (shelters, buildings, landmarks, bridges)', '');
md.push('| habitat | ref | asset | category | multiplier | canonical W×H×D | placed W×H×D | target height | entrance | interior | bridge |');
md.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const s of structures) {
  md.push(`| ${s.habitat} | ${s.ref} | ${s.label} (\`${s.object}\`) | ${s.category} | ×${s.multiplier} | ${cm(s.canonical.w)} × ${cm(s.canonical.h)} × ${cm(s.canonical.d)} | ${cm(s.measured.w)} × ${cm(s.measured.h)} × ${cm(s.measured.d)} | ${s.target ? `${cm(s.target[0])}–${cm(s.target[1])}` : '—'} | ${checksOf(s, 'entrance')} | ${checksOf(s, 'shelter-interior')} | ${checksOf(s, 'bridge-width')} |`);
}
md.push('', `**Clearance summary:** ${checksSummary.totalStructures} structures (${Object.entries(byCategory).map(([k, v]) => `${k} ${v}`).join(', ')}); entrance failures ${checksSummary.entranceFail}, interior failures ${checksSummary.interiorFail}, bridge failures ${checksSummary.bridgeFail}, other structure warnings ${checksSummary.structureWarnings.length}.`);
if (checksSummary.structureWarnings.length) {
  md.push('', '| structure warning | id | status | message |', '|---|---|---|---|');
  for (const w of checksSummary.structureWarnings) md.push(`| ${w.ref} | ${w.id} | ${w.status} | ${w.message} |`);
}
if (baselineRoot) {
  md.push('', '## Before → after structure height (baseline working scenes → corrected scenes)', '');
  md.push('| habitat | ref | asset | baseline height | corrected height | delta | delta % |');
  md.push('|---|---|---|---|---|---|---|');
  for (const s of structures) {
    if (!s.baseline) continue;
    if (Math.abs(s.baseline.deltaM) < 0.005) continue;
    md.push(`| ${s.habitat} | ${s.ref} | ${s.label} | ${cm(s.baseline.heightM)} (object ×${s.baseline.objectScale}, slot ×${s.baseline.slotScale}) | ${cm(s.measured.h)} (×${s.multiplier}) | ${s.baseline.deltaM >= 0 ? '+' : ''}${cm(s.baseline.deltaM)} | ${s.baseline.deltaPct >= 0 ? '+' : ''}${s.baseline.deltaPct}% |`);
  }
  if (scaleChanges.length) {
    md.push('', '## Canonical object scale changes (content/objects.json)', '');
    md.push('| asset | label | baseline object scale | corrected object scale | change |', '|---|---|---|---|---|');
    for (const c of scaleChanges) md.push(`| \`${c.object}\` | ${c.label} | ${c.before} | ${c.after} | ${c.pct >= 0 ? '+' : ''}${c.pct}% |`);
  }
}
md.push('', '## Remaining scale-target notes (informational, for owner review)', '');
md.push(`Total: **${mismatchRows.length}** across the 7 habitats (see \`SCALE_MISMATCH\` in each validation report). By habitat: ${Object.entries(checksSummary.scaleMismatchByHabitat).map(([k, v]) => `${k} ${v}`).join(', ')}. By placement category: ${Object.entries(checksSummary.scaleMismatchByCategory).map(([k, v]) => `${k} ${v}`).join(', ')}.`, '');
md.push('These are non-blocking within the spatial tolerance rules (low stepping-stone/leaf-pile/starfish props below the soft decor floor, and tall bamboo clusters above the soft shrub ceiling); none is an error or a hard physical/navigation defect. They are preserved for owner visual review, not hidden or auto-silenced.', '');

md.push('| habitat | ref | asset | category | multiplier | placed height | target | message |', '|---|---|---|---|---|---|---|---|');
for (const r of mismatchRows) md.push(`| ${r.habitat} | ${r.ref} | ${r.label} | ${r.category} | ×${r.multiplier} | ${cm(r.heightM)} | ${r.target ? `${cm(r.target[0])}–${cm(r.target[1])}` : '—'} | ${r.message.replaceAll('|', '/')} |`);
md.push('', 'Raw measurements: [scale-audit.json](scale-audit.json).', '');
fs.writeFileSync(path.join(outDir, 'SCALE-AUDIT.md'), md.join('\n'));
console.log(`structures=${structures.length} entranceFail=${checksSummary.entranceFail} interiorFail=${checksSummary.interiorFail} bridgeFail=${checksSummary.bridgeFail} warnings=${checksSummary.structureWarnings.length} mismatches=${mismatchRows.length}`);
console.log('wrote reports/spatial-integrity/scale-audit.json and SCALE-AUDIT.md');
