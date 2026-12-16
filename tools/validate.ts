/**
 * CLI: validate canonical content (schema + cross-references + tile standard + navigation + palette).
 *   node tools/validate.ts [--channel=approved] [--json]
 * Exit code 1 on any error (warnings never fail the run).
 */
import { parseContent, parseSection, HABITAT_SCENES } from '../src/core/content.ts';
import { validateContent, spatialIssues } from '../src/core/validate.ts';
import { measureCreature } from '../src/render/scale.ts';
import { familyPrepIssues, type FamilyPrep } from '../src/core/families.ts';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DIRS, readAllRaw, type Channel } from './content-io.ts';

const channel = (process.argv.find((a) => a.startsWith('--channel='))?.split('=')[1] ?? 'working') as Channel;
const asJson = process.argv.includes('--json');

const raw = readAllRaw(channel);
const { content, issues: schemaIssues } = parseContent(raw);
if (!content) {
  if (asJson) console.log(JSON.stringify({ ok: false, schemaIssues }, null, 2));
  else {
    console.error(`✖ ${channel}: schema validation failed`);
    for (const i of schemaIssues) console.error(`  [${i.section}] ${i.message.replace(/\n/g, '\n    ')}`);
  }
  process.exit(1);
}
const report = validateContent(content, { measure: measureCreature(content) });
// Spatial integrity (ADR 0044): the default scene here, every registered habitat in the loop below.
for (const i of spatialIssues(content)) {
  report.issues.push({ ...i, area: `scenes.forest-glade.${i.area}` });
  if (i.severity === 'error') report.stats.errors++;
  else if (i.severity === 'warning') report.stats.warnings++;
}
// A family's runtime derivative (public/assets/creature/<id>/<id>.prep.json) must agree with its content: collider, sockets, meshes.
let preps = 0;
for (const [id, fam] of Object.entries(content.families.families)) {
  if (fam.kind !== 'glb' || !fam.model) continue;
  const file = path.join(ROOT, 'public', fam.model.prep);
  if (!fs.existsSync(file)) {
    report.issues.push({ severity: 'warning', area: `families.${id}.model`, message: `prep report not found: public/${fam.model.prep}` });
    report.stats.warnings++;
    continue;
  }
  preps++;
  for (const i of familyPrepIssues(content, id, JSON.parse(fs.readFileSync(file, 'utf8')) as FamilyPrep)) {
    report.issues.push(i);
    if (i.severity === 'error') report.stats.errors++;
    else report.stats.warnings++;
  }
}
report.stats.familyPreps = preps;
const variantIssue = (severity: 'error' | 'warning', area: string, message: string): void => {
  report.issues.push({ severity, area, message });
  if (severity === 'error') report.stats.errors++;
  else report.stats.warnings++;
};
// Native variant assets: the runtime GLB is deployed under public/, the authoritative source files are still on
// disk, and every material preset resolves through the A02 library to a content finish or a renderer recipe.
interface A02Preset { runtimeHandoff?: string; gltfParity?: string }
interface A02Library { presets?: Record<string, A02Preset> }
interface ApprovalRegistry { modelFreeze?: { sha256?: Record<string, string> } }
interface GlbJson { meshes?: { name?: string; primitives?: { attributes?: Record<string, number> }[] }[] }
const presetLibraryFile = path.join(ROOT, 'assets', 'creature', 'materials', 'a02-material-library.json');
// Art-build files under assets/ and reports/ have no content schema; their shapes are fixed by the art pipeline.
const a02 = fs.existsSync(presetLibraryFile) ? (JSON.parse(fs.readFileSync(presetLibraryFile, 'utf8')) as A02Library) : {};
const presetLibrary = a02.presets ?? {};
let variantAssets = 0;
let variantPresets = 0;
for (const [family, fam] of Object.entries(content.families.families)) {
  for (const [key, v] of Object.entries(fam.variants ?? {})) {
    const area = `families.${family}.variants.${key}`;
    const runtimeFile = path.join(ROOT, 'public', v.glb);
    if (!fs.existsSync(runtimeFile)) variantIssue('error', area, `runtime glb public/${v.glb} is missing`);
    if (!fs.existsSync(path.join(ROOT, v.sourceGlb))) variantIssue('error', area, `sourceGlb ${v.sourceGlb} is missing`);
    else variantAssets++;
    if (v.sourceGlb.startsWith('public/')) variantIssue('error', area, `sourceGlb ${v.sourceGlb} must be the authority under assets/, not the deployed copy`);
    if (v.sourceBlend && !fs.existsSync(path.join(ROOT, v.sourceBlend))) variantIssue('warning', area, `sourceBlend ${v.sourceBlend} is missing`);
    if (!v.materialPreset) continue;
    const preset = presetLibrary[v.materialPreset];
    if (!preset) {
      variantIssue('error', area, `materialPreset "${v.materialPreset}" is not a preset of assets/creature/materials/a02-material-library.json`);
      continue;
    }
    const handoff = preset.runtimeHandoff ?? '';
    const finish = handoff.match(/project world shader `([a-z_]+)` finish/)?.[1];
    if (finish) {
      if (!content.materials.finishes[finish] && !content.materials.materials[finish])
        variantIssue('error', area, `materialPreset "${v.materialPreset}" binds the content finish "${finish}" that content/materials.json does not define`);
      else variantPresets++;
    } else if (/MeshPhysicalMaterial/.test(handoff) || content.materials.finishes[v.materialPreset] || content.materials.materials[v.materialPreset]) {
      variantPresets++; // a runtime MeshPhysicalMaterial recipe (src/render/variantRig.ts) or a direct content name
    } else if (/glTF|metallicRoughness|exported/i.test(preset.gltfParity ?? '')) {
      variantPresets++; // carried by the GLB's own exported PBR maps, no content override
    } else {
      variantIssue('warning', area, `materialPreset "${v.materialPreset}" names no content/materials.json finish and no runtime recipe; it renders as the GLB's PBR material`);
    }
  }
}
report.stats.variantAssets = variantAssets;
report.stats.variantPresets = variantPresets;
// PIP-009 Celestip: the frozen human-approved runtime GLB must carry the COLOR_1 pigment the celestip optics read,
// and its material preset is what selects applySatin/applyOpal in src/render/variantRig.ts.
const pip009 = content.families.families.pipkin?.variants?.['PIP-009'];
const pipArea = 'families.pipkin.variants.PIP-009';
if (!pip009) {
  variantIssue('error', pipArea, 'the approved Pipkin legendary PIP-009 (Celestip) is missing');
} else {
  if (pip009.approval !== 'approved') variantIssue('error', pipArea, 'PIP-009 must stay human-approved (Legendary Celestip)');
  if (pip009.materialPreset !== 'aurora_opal_gem') variantIssue('error', pipArea, `materialPreset "${pip009.materialPreset ?? 'none'}" must be "aurora_opal_gem" for the celestip optics`);
  const glbFile = path.join(ROOT, 'public', pip009.glb);
  const registryFile = path.join(ROOT, 'reports/art-production/pipkin-q4-approval-registry.json');
  if (!fs.existsSync(glbFile)) {
    variantIssue('error', pipArea, `runtime glb public/${pip009.glb} is missing`);
  } else {
    if (fs.existsSync(registryFile)) {
      const registry = JSON.parse(fs.readFileSync(registryFile, 'utf8')) as ApprovalRegistry;
      const freeze = registry.modelFreeze?.sha256 ?? {};
      const expected = freeze[`public/${pip009.glb}`];
      if (!expected) variantIssue('error', pipArea, `the Pipkin approval registry has no frozen hash for public/${pip009.glb}`);
      else {
        const actual = createHash('sha256').update(fs.readFileSync(glbFile)).digest('hex');
        if (actual !== expected) variantIssue('error', pipArea, `public/${pip009.glb} is not the frozen human-approved asset (${actual.slice(0, 12)}… vs ${expected.slice(0, 12)}…)`);
      }
    }
    try {
      const bytes = fs.readFileSync(glbFile);
      const jsonLength = bytes.readUInt32LE(12);
      const doc = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8')) as GlbJson;
      const crystal = (doc.meshes ?? []).filter((m) => /_(bud_|ear_|tail_)/.test(m.name ?? ''));
      if (!crystal.length) variantIssue('error', pipArea, 'the celestip GLB has no crystal meshes (buds, ears, tail) for applyOpal');
      else if (!crystal.every((m) => (m.primitives ?? []).every((pr) => pr.attributes?.COLOR_1 !== undefined)))
        variantIssue('error', pipArea, 'a celestip crystal mesh carries no COLOR_1 pigment attribute for applyOpal');
    } catch (e) {
      variantIssue('error', pipArea, `cannot read the runtime GLB JSON chunk: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
// Do not let a valid active layout mask a broken parked proposal.
const bank = content.scene.compositions;
if (bank) {
  report.stats.compositionLayouts = Object.keys(bank.layouts).length;
  for (const [id, layout] of Object.entries(bank.layouts)) {
    const { tile, slot } = layout.focus;
    const sceneTiles = layout.tiles ?? content.scene.tiles;
    const focus = sceneTiles.find((placement) => placement.id === tile);
    const issues = layout.tiles
      ? validateContent({ ...content, scene: { ...content.scene, tiles: sceneTiles } }).issues.filter((i) =>
          i.area.startsWith('scene') || i.area.startsWith('nav') || i.area.startsWith('scale') || i.severity === 'error')
      : [];
    if (!focus || (slot !== undefined && !focus.slots[slot]))
      issues.push({ severity: 'warning', area: 'focus', message: `Missing focal point ${slot ? `${tile}.${slot}` : tile}` });
    for (const i of issues) {
      report.issues.push({ ...i, area: `compositions.${id}.${i.area}` });
      if (i.severity === 'error') report.stats.errors++;
      if (i.severity === 'warning') report.stats.warnings++;
    }
  }
}
// Validate every standalone registered habitat scene file beyond the default forest-glade scene.
let extraScenes = 0;
for (const [sceneId, entry] of Object.entries(HABITAT_SCENES)) {
  if (sceneId === 'forest-glade') continue;
  const sceneFile = path.join(DIRS[channel], entry.file);
  if (!fs.existsSync(sceneFile)) continue;
  extraScenes++;
  const parsed = parseSection('scene', JSON.parse(fs.readFileSync(sceneFile, 'utf8')));
  if (!parsed.ok) {
    report.issues.push({ severity: 'error', area: `scenes.${sceneId}`, message: parsed.error });
    report.stats.errors++;
    continue;
  }
  const sceneContent = { ...content, scene: parsed.value };
  const sub = validateContent(sceneContent);
  sub.issues.push(...spatialIssues(sceneContent));
  for (const i of sub.issues) {
    if (!(i.area.startsWith('scene') || i.area.startsWith('nav') || i.area.startsWith('scale') || i.area.startsWith('spatial') || i.severity === 'error')) continue;
    report.issues.push({ ...i, area: `scenes.${sceneId}.${i.area}` });
    if (i.severity === 'error') report.stats.errors++;
    else report.stats.warnings++;
  }
}
if (extraScenes) report.stats.habitatScenes = extraScenes + 1;
if (asJson) {
  console.log(JSON.stringify({ ok: report.stats.errors === 0, ...report }, null, 2));
} else {
  const icon = { error: '✖', warning: '▲', info: '·' } as const;
  for (const i of report.issues) console.log(`${icon[i.severity]} ${i.area}: ${i.message}`);
  console.log(
    `\n${report.stats.errors ? '✖' : '✔'} ${channel}: ${report.stats.errors} errors, ${report.stats.warnings} warnings — ` +
      Object.entries(report.stats)
        .filter(([k]) => !['errors', 'warnings'].includes(k))
        .map(([k, v]) => `${k}=${v}`)
        .join(' '),
  );
}
process.exit(report.stats.errors ? 1 : 0);
