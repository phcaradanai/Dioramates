#!/usr/bin/env node
/**
 * Owner-tree derivative: ornamental (small accent) Sakura.
 *
 * Policy (AGENTS.md Mandatory Tree Asset Reuse): Sakura trees already exist as owner-supplied models.
 * New Sakura tree geometry must not be generated. This tool only uniformly scales the existing
 * owner-derived runtime tree `public/assets/environment/tree-lab/tree_v3.runtime.glb` (from the
 * owner source `assets/models_mesh/trees/tree_sakura_v1.glb`, runtimeId v3) to a garden-accent
 * height while preserving every mesh, material, texture, skin and animation channel byte-for-byte.
 * It writes a derived runtime GLB beside the existing derivatives; the runtime master and the raw
 * owner file are never modified.
 *
 * Usage: node tools/trees/sakura_ornamental.mjs [--height 1.16]
 */
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { Document, getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const ROOT = resolve('.');
const SOURCE = resolve(ROOT, arg('source', 'public/assets/environment/tree-lab/tree_v3.runtime.glb'));
const OUT = resolve(ROOT, arg('out', 'public/assets/environment/tree-lab/tree_sakura_ornamental.runtime.glb'));
const META = resolve(ROOT, arg('meta', 'assets/environment/tree-lab/tree_sakura_ornamental.derivative.json'));
const TARGET_HEIGHT = Number(arg('height', '1.16'));
const sha256 = (b) => createHash('sha256').update(b).digest('hex');

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const beforeBytes = readFileSync(SOURCE);
const doc = await io.readBinary(new Uint8Array(beforeBytes));
const scene = doc.getRoot().listScenes()[0];
const before = getBounds(scene);
const height = before.max[1] - before.min[1];
const factor = TARGET_HEIGHT / height;
const roots = scene.listChildren();
if (!roots.length) throw new Error('owner runtime tree has no root nodes');
for (const node of roots) node.setScale(node.getScale().map((v) => v * factor));
const after = getBounds(scene);
const bytes = await io.writeBinary(doc);
mkdirSync(dirname(OUT), { recursive: true });
mkdirSync(dirname(META), { recursive: true });
writeFileSync(OUT, bytes);
const meta = {
  id: 'sakura_ornamental', label: 'Owner Sakura — ornamental garden accent derivative',
  policy: 'AGENTS.md Mandatory Tree Asset Reuse Policy: owner-supplied Sakura only; no generated tree geometry',
  sourceOwner: { file: 'assets/models_mesh/trees/tree_sakura_v1.glb', runtimeMaster: 'public/assets/environment/tree-lab/tree_v3.runtime.glb', runtimeId: 'v3', recipe: 'assets/environment/visuals/tree_v3/impostor.json' },
  transformation: 'uniform root-node scale only; meshes/materials/textures/animations untouched',
  targetHeightM: TARGET_HEIGHT, scaleFactor: factor,
  boundsBeforeM: { min: before.min, max: before.max, dimensions: before.max.map((v, i) => v - before.min[i]) },
  boundsAfterM: { min: after.min, max: after.max, dimensions: after.max.map((v, i) => v - after.min[i]) },
  sourceSha256: sha256(beforeBytes), derivedSha256: sha256(bytes),
  sourceBytes: beforeBytes.byteLength, derivedBytes: bytes.byteLength,
  generatedAt: new Date().toISOString(), tool: 'tools/trees/sakura_ornamental.mjs',
};
writeFileSync(META, JSON.stringify(meta, null, 2) + '\n');
console.log(JSON.stringify({ out: OUT, meta: META, ...meta }, null, 2));
