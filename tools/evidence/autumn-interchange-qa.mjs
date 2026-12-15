#!/usr/bin/env node
/**
 * Export-side QA for the new Autumn Hollow props using the registered `blender-interchange-qa`
 * skill (EL4CTEO/blender-skills v2.0.0, MIT, scripts/check_export.py). Each GLB is imported into
 * a fresh background Blender process and measured against the authored bounds/triangle budget
 * plus UV/material requirements. Writes reports/autumn-hollow/interchange-qa.json.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync, readdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { blenderExecutable } from '../production/blender.mjs';

const root = resolve('.');
const qaDir = resolve(root, 'reports/autumn-hollow/blender-qa');
const reportFiles = existsSync(qaDir) ? readdirSync(qaDir).filter((f) => /^blender-build-report.*\.json$/.test(f)).sort() : [];
const expected = {};
for (const f of reportFiles) {
  const data = JSON.parse(readFileSync(resolve(qaDir, f), 'utf8'));
  const map = data.assets && typeof data.assets === 'object' && !data.assets.glb ? data.assets : data;
  for (const [id, exp] of Object.entries(map)) {
    if (exp && typeof exp === 'object' && exp.glb && exp.boundsM?.dimensions && Number.isFinite(exp.triangles)) expected[id] = exp;
  }
}
const script = resolve(root, '.claude/skills/blender-interchange-qa/scripts/check_export.py');
const results = [];
for (const [id, exp] of Object.entries(expected)) {
  const glb = resolve(root, exp.glb);
  const dims = exp.boundsM.dimensions.map((v) => Number(v.toFixed(4)));
  const maxTris = Math.ceil(exp.triangles * 1.02);
  const args = ['-b', '--factory-startup', '--python', script, '--', '--file', glb,
    '--dimensions', ...dims.map(String), '--tolerance', '0.015', '--max-tris', String(maxTris), '--require', 'uv', 'materials'];
  const run = spawnSync(blenderExecutable(), args, { encoding: 'utf8', timeout: 120000, windowsHide: true, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  const out = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
  const line = out.split(/\r?\n/).reverse().find((l) => l.startsWith('@@JSON@@'));
  let parsed = null;
  try { parsed = line ? JSON.parse(line.slice('@@JSON@@'.length)) : null; } catch { parsed = null; }
  const bytes = statSync(glb).size;
  const r = {
    id, file: exp.glb, bytes, expectedDimensionsM: dims, expectedTriangles: exp.triangles, maxTriangles: maxTris,
    exitStatus: run.status, pass: !!(parsed && parsed.ok && parsed.pass), errors: parsed?.errors ?? ['no parsable check_export result'],
    imported: parsed?.imported ? { tris: parsed.imported.tris, materials: parsed.imported.materials, meshes: parsed.imported.meshes, dimensions_m: parsed.imported.dimensions_m, missing_uv: parsed.imported.missing_uv, missing_material: parsed.imported.missing_material } : null,
  };
  results.push(r);
  console.log(`${r.pass ? 'PASS' : 'FAIL'} ${id.padEnd(24)} tris=${r.imported?.tris ?? '?'} dims=${r.imported?.dimensions_m?.map((v) => v.toFixed(3)).join('x') ?? '?'} errors=${r.errors.length}`);
}
const report = {
  generatedAt: new Date().toISOString(), tool: 'blender-interchange-qa/scripts/check_export.py', skillSource: 'EL4CTEO/blender-skills @ ab56338e2c785a959d99fbaf31424e3dbae301fd (v2.0.0, MIT)',
  sourceReports: reportFiles, blender: blenderExecutable(), mode: 'clean-process re-import; background only; never saves', tolerance: 0.015, requirements: ['uv', 'materials'], total: results.length, passed: results.filter((r) => r.pass).length, results,
};
writeFileSync(resolve(root, 'reports/autumn-hollow/interchange-qa.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`interchange-qa: ${report.passed}/${report.total} passed -> reports/autumn-hollow/interchange-qa.json`);
process.exitCode = report.total > 0 && report.passed === report.total ? 0 : 1;
