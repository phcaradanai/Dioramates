import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import sources from './sources.json' with { type: 'json' };

const inspection = JSON.parse(readFileSync('reports/trees/source-inspection.json', 'utf8'));
const round = (n) => Number(n.toFixed(4));
const table = sources.map((source) => {
  const prepPath = `public/assets/environment/tree-lab/tree_${source.runtimeId}.prep.json`;
  const prep = JSON.parse(readFileSync(prepPath, 'utf8'));
  const sourceInfo = inspection.trees[source.id];
  const runtimePath = `public/assets/environment/tree-lab/tree_${source.runtimeId}.runtime.glb`;
  const runtimeBytes = statSync(runtimePath).size;
  const runtimeSha256 = createHash('sha256').update(readFileSync(runtimePath)).digest('hex');
  const bounds = prep.bounds;
  const size = bounds.size ?? bounds.min.map((v, i) => bounds.max[i] - v);
  const height = prep.height ?? size[1];
  const axis = prep.trunkAxis ?? [0, 0];
  const rootRadius = prep.rootFootprintRadius ?? round(Math.min(size[0], size[2]) * 0.14);
  const rootBounds = prep.rootBounds ?? {
    min: [axis[0] - rootRadius, bounds.min[1], axis[1] - rootRadius],
    max: [axis[0] + rootRadius, Math.min(bounds.max[1], bounds.min[1] + Math.min(0.35, height * 0.12)), axis[1] + rootRadius],
    method: 'lower-trunk estimate; legacy prep did not record root vertex bounds',
  };
  const colliderRadius = round(Math.max(0.18, rootRadius * 0.7));
  const colliderHeight = round(Math.max(0.3, Math.min(0.7, height * 0.16)));
  return {
    id: source.id,
    name: source.name,
    source: { file: source.file, bytes: source.bytes, triangles: sourceInfo.triangles, sha256: source.sha256 },
    runtime: { file: runtimePath, bytes: runtimeBytes, triangles: prep.trisAfter, sha256: runtimeSha256 },
    heightM: height,
    bounds,
    rootFootprintRadiusM: rootRadius,
    rootBounds,
    suggestedCollider: { shape: 'cylinder', offset: [round(axis[0]), round(colliderHeight / 2), round(axis[1])], size: [colliderRadius * 2, colliderHeight, colliderRadius * 2] },
    materials: sourceInfo.materials.map((material) => ({ name: material.name, textures: material.textures })),
    textureSizes: sourceInfo.textures.map(({ name, width, height, bytes, mimeType }) => ({ name, width, height, bytes, mimeType })),
  };
});
const report = { generatedAt: new Date().toISOString(), trees: table };
writeFileSync('reports/trees/integration-table.json', `${JSON.stringify(report, null, 2)}\n`);
const lines = ['# Tree asset integration table', '', '| ID | Source bytes | Runtime bytes | Source tris | Runtime tris | Height (m) | Root radius (m) | Suggested collider | Materials | Textures | Source SHA-256 | Runtime SHA-256 |', '|---|---:|---:|---:|---:|---:|---:|---|---|---|---|---|'];
for (const t of table) {
  const collider = `${t.suggestedCollider.shape} offset ${t.suggestedCollider.offset.join(',')} size ${t.suggestedCollider.size.join(',')}`;
  const mats = t.materials.map((m) => m.name).join(', ');
  const textures = t.textureSizes.map((x) => `${x.width}×${x.height}`).join(', ');
  lines.push(`| ${t.id} | ${t.source.bytes} | ${t.runtime.bytes} | ${t.source.triangles} | ${t.runtime.triangles} | ${t.heightM.toFixed(3)} | ${t.rootFootprintRadiusM.toFixed(3)} | ${collider} | ${mats} | ${textures} | \`${t.source.sha256}\` | \`${t.runtime.sha256}\` |`);
}
lines.push('', 'Legacy v1–v4 root footprints use a documented lower-trunk estimate because their existing prep metadata lacks root vertex bounds; new derivatives use measured lower-root vertex bounds.', '');
writeFileSync('reports/trees/integration-table.md', lines.join('\n'));
console.log(JSON.stringify({ trees: table.length, json: 'reports/trees/integration-table.json', markdown: 'reports/trees/integration-table.md' }));
