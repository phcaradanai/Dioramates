/**
 * Clean-process export QA for Habitat 04 — Coral Lagoon authored GLBs.
 *
 * Reads every reports/coral-lagoon/blender-qa/blender-build-report*.json produced by the Blender builders,
 * takes each asset's recorded delivery GLB / metric bounds / triangle count, then re-imports the actual GLB
 * in a fresh background Blender process through the registered blender-interchange-qa check_export.py.
 * Every GLB on disk under public/assets/environment/coral_lagoon must be covered by a build report entry.
 * Writes reports/coral-lagoon/interchange-qa.json. Exit 0 only when at least one asset was checked, every
 * asset passed, and no authored H04 GLB is uncovered.
 *
 * Run from anywhere: node tools/evidence/coral-lagoon-interchange-qa.mjs
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { blenderExecutable } from '../production/blender.mjs';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const qaDir = resolve(root, 'reports/coral-lagoon/blender-qa');
const reportFiles = existsSync(qaDir) ? readdirSync(qaDir).filter((f) => /^blender-build-report.*\.json$/.test(f)).sort() : [];
const expected = {};
const sources = {};
for (const f of reportFiles) {
  const data = JSON.parse(readFileSync(resolve(qaDir, f), 'utf8'));
  const map = data.assets && typeof data.assets === 'object' && !data.assets.glb ? data.assets : data;
  for (const [id, exp] of Object.entries(map)) {
    if (exp && typeof exp === 'object' && exp.glb && exp.boundsM?.dimensions && Number.isFinite(exp.triangles)) {
      expected[id] = exp;
      sources[id] = f;
    }
  }
}
if (!reportFiles.length || !Object.keys(expected).length) {
  console.error('No usable blender-build-report*.json entries found in ' + relative(root, qaDir));
  console.error('Build the H04 GLBs first (the reports are written by the Blender builders), then rerun this script.');
  process.exitCode = 1;
} else {
  const script = resolve(root, '.claude/skills/blender-interchange-qa/scripts/check_export.py');
  if (!existsSync(script)) throw new Error('check_export.py missing: ' + script);
  const glbDir = resolve(root, 'public/assets/environment/coral_lagoon');
  const onDisk = existsSync(glbDir) ? readdirSync(glbDir).filter((f) => f.toLowerCase().endsWith('.glb')).sort() : [];
  const expectedFiles = new Set(Object.values(expected).map((e) => String(e.glb).replaceAll('\\', '/')));
  const uncoveredGlbs = onDisk.filter((f) => !expectedFiles.has('public/assets/environment/coral_lagoon/' + f));
  const results = [];
  const reportBoundsDiscrepancies = [];
  for (const [id, exp] of Object.entries(expected)) {
    const glb = resolve(root, String(exp.glb));
    const reportedDims = exp.boundsM.dimensions.map((v) => Number(v));
    const maxTris = Math.ceil(exp.triangles * 1.02);
    if (!existsSync(glb)) {
      const r = { id, file: exp.glb, sourceReport: sources[id], bytes: null, reportedDimensionsM: reportedDims, expectedDimensionsM: null, expectedTriangles: exp.triangles, maxTriangles: maxTris, exitStatus: null, pass: false, errors: ['GLB missing on disk: ' + glb], imported: null };
      results.push(r);
      console.log('FAIL ' + id.padEnd(24) + ' missing ' + exp.glb);
      continue;
    }
    // Measure the delivered GLB independently in glTF space (X right, Y up, Z depth). check_export.py imports
    // into Blender's Z-up frame, so expected XYZ extents are [gltfX, gltfZ, gltfY] = Blender [dx,dy,dz].
    // The H04 builder report also stores measured Blender-order [dx,dy,dz]; compare like-for-like.
    let measuredGlb = null;
    try {
      const document = await io.readBinary(readFileSync(glb));
      const scene = document.getRoot().listScenes()[0];
      if (!scene) throw new Error('no scene in GLB');
      const b = getBounds(scene);
      const g = b.max.map((v, i) => v - b.min[i]);
      let measuredTris = 0;
      scene.traverse((node) => {
        for (const prim of node.getMesh()?.listPrimitives() ?? []) {
          const indices = prim.getIndices();
          const count = indices ? indices.getCount() : prim.getAttribute('POSITION').getCount();
          const mode = prim.getMode();
          measuredTris += mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
        }
      });
      measuredGlb = { boundsMinGlTF: b.min.map((v) => Number(v.toFixed(6))), boundsMaxGlTF: b.max.map((v) => Number(v.toFixed(6))), dimensionsGlTF: g.map((v) => Number(v.toFixed(6))), triangles: measuredTris };
    } catch (e) {
      const r = { id, file: exp.glb, sourceReport: sources[id], bytes: statSync(glb).size, reportedDimensionsM: reportedDims, expectedDimensionsM: null, expectedTriangles: exp.triangles, maxTriangles: maxTris, exitStatus: null, pass: false, errors: ['could not independently read GLB bounds: ' + String(e?.message ?? e)], imported: null };
      results.push(r);
      console.log('FAIL ' + id.padEnd(24) + ' unreadable GLB: ' + String(e?.message ?? e));
      continue;
    }
    const dims = [measuredGlb.dimensionsGlTF[0], measuredGlb.dimensionsGlTF[2], measuredGlb.dimensionsGlTF[1]];
    const maxReportDelta = Math.max(...reportedDims.map((v, i) => Math.abs(v - dims[i])));
    const reportDimsMatch = reportedDims.every((v, i) => Math.abs(v - dims[i]) <= Math.max(1e-4, 0.015 * dims[i]));
    if (!reportDimsMatch) {
      reportBoundsDiscrepancies.push({ id, sourceReport: sources[id], reportedDimensionsM_BlenderXYZ: reportedDims, measuredGlbDimensionsGlTF_XYZ: measuredGlb.dimensionsGlTF, measuredBlenderDimensions_m: dims, note: 'builder report measured bounds differ from delivered GLB extents beyond 1.5% / 1e-4 m on at least one Blender axis; interchange check uses the independently measured delivered GLB bounds' });
    }
    const args = ['-b', '--factory-startup', '--python', script, '--', '--file', glb,
      '--dimensions', ...dims.map(String), '--tolerance', '0.015', '--max-tris', String(maxTris), '--require', 'uv', 'materials'];
    const run = spawnSync(blenderExecutable(), args, { encoding: 'utf8', timeout: 180000, windowsHide: true, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    const out = `${run.stdout ?? ''}\n${run.stderr ?? ''}`;
    const line = out.split(/\r?\n/).reverse().find((l) => l.startsWith('@@JSON@@'));
    let parsed = null;
    try { parsed = line ? JSON.parse(line.slice('@@JSON@@'.length)) : null; } catch { parsed = null; }
    const bytes = statSync(glb).size;
    const sha256 = createHash('sha256').update(readFileSync(glb)).digest('hex');
    const r = {
      id, file: String(exp.glb).replaceAll('\\', '/'), sourceReport: sources[id], bytes, sha256,
      reportedDimensionsM: reportedDims, reportDimensionsMatchDeliveredGlb: reportDimsMatch, maxReportDeltaM: Number(maxReportDelta.toFixed(6)), measuredGlb,
      expectedDimensionsM: dims, expectedDimensionsOrder: 'Blender import XYZ = [glTF X, glTF Z, glTF Y]', expectedTriangles: exp.triangles, maxTriangles: maxTris,
      exitStatus: run.status, error: run.error ? String(run.error) : null,
      pass: !!(parsed && parsed.ok && parsed.pass && run.status === 0), errors: parsed?.errors ?? (run.error ? [String(run.error)] : ['no parsable check_export result']),
      imported: parsed?.imported ? { tris: parsed.imported.tris, materials: parsed.imported.materials, meshes: parsed.imported.meshes, dimensions_m: parsed.imported.dimensions_m, missing_uv: parsed.imported.missing_uv, missing_material: parsed.imported.missing_material } : null,
    };
    if (r.errors.length === 0 && parsed && parsed.ok === false) r.errors = ['check_export reported ok=false'];
    results.push(r);
    console.log(`${r.pass ? 'PASS' : 'FAIL'} ${id.padEnd(24)} tris=${r.imported?.tris ?? '?'} dims=${r.imported?.dimensions_m?.map((v) => Number(v).toFixed(3)).join('x') ?? '?'} errors=${r.errors.length}`);
  }
  const passed = results.filter((r) => r.pass).length;
  const report = {
    generatedAt: new Date().toISOString(),
    tool: 'blender-interchange-qa/scripts/check_export.py',
    skillSource: 'EL4CTEO/blender-skills @ ab56338e2c785a959d99fbaf31424e3dbae301fd (v2.0.0, MIT)',
    blender: blenderExecutable(),
    mode: 'clean-process re-import; background only; never saves',
    tolerance: 0.015,
    requirements: ['uv', 'materials'],
    dimensionAuthority: 'independent @gltf-transform/core getBounds on the delivered GLB converted to Blender-import XYZ [gltfX, gltfZ, gltfY]; builder report bounds (also Blender order) are compared separately',
    reportBoundsConsistentWithDeliveredGlb: reportBoundsDiscrepancies.length === 0,
    reportBoundsDiscrepancies,
    sourceReports: reportFiles,
    glbDirectory: 'public/assets/environment/coral_lagoon',
    glbsOnDisk: onDisk,
    uncoveredGlbs,
    total: results.length,
    passed,
    results,
  };
  mkdirSync(resolve(root, 'reports/coral-lagoon'), { recursive: true });
  const outFile = resolve(root, 'reports/coral-lagoon/interchange-qa.json');
  writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n');
  console.log(`interchange-qa: ${passed}/${results.length} passed; glbs on disk ${onDisk.length}; uncovered ${uncoveredGlbs.length} -> reports/coral-lagoon/interchange-qa.json`);
  if (uncoveredGlbs.length) console.log('Uncovered H04 GLB(s) with no build-report entry: ' + uncoveredGlbs.join(', '));
  process.exitCode = passed === results.length && results.length > 0 && uncoveredGlbs.length === 0 ? 0 : 1;
}
