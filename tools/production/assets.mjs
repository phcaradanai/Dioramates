import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { Document, getBounds, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, textureCompress } from '@gltf-transform/functions';
import validator from 'gltf-validator';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { blenderExecutable } from './blender.mjs';

const output = 'reports/tmp/toolchain';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });


function runBlender(args, name) {
  mkdirSync(output, { recursive: true });
  const log = `${output}/${name}.log`;
  const run = spawnSync(blenderExecutable(), args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  writeFileSync(log, (run.stdout ?? '') + (run.stderr ?? ''));
  if (run.error) throw run.error;
  assert.equal(run.status, 0, `Blender exited with ${run.status}; see ${log}`);
  return run.stdout;
}
function triangleCount(primitive) {
  const count = primitive.getIndices()?.getCount() ?? primitive.getAttribute('POSITION').getCount();
  const mode = primitive.getMode();
  return mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
}

function inspect(document) {
  const root = document.getRoot();
  const scenes = root.listScenes().map((scene) => {
    const { min, max } = getBounds(scene);
    let triangles = 0;
    scene.traverse((node) => { for (const p of node.getMesh()?.listPrimitives() ?? []) triangles += triangleCount(p); });
    return { name: scene.getName(), boundsM: { min, max, dimensions: max.map((v, i) => v - min[i]) }, triangles };
  });
  const meshes = root.listMeshes().map((mesh) => ({ name: mesh.getName(), primitives: mesh.listPrimitives().map((p) => ({
    triangles: triangleCount(p), vertices: p.getAttribute('POSITION').getCount(), mode: p.getMode(),
    attributes: p.listSemantics().sort(), material: p.getMaterial()?.getName() ?? null,
    morphs: p.listTargets().map((t) => t.listSemantics().sort()),
  })) }));
  const materials = root.listMaterials().map((m) => ({ name: m.getName(), baseColor: m.getBaseColorFactor(),
    metalness: m.getMetallicFactor(), roughness: m.getRoughnessFactor(), emissive: m.getEmissiveFactor(),
    alphaMode: m.getAlphaMode(), alphaCutoff: m.getAlphaCutoff(), doubleSided: m.getDoubleSided() }));
  const textures = root.listTextures().map((t) => ({ name: t.getName(), dimensions: t.getSize(), mime: t.getMimeType(), bytes: t.getImage()?.byteLength }));
  const animations = root.listAnimations().map((a) => ({ name: a.getName(), channels: a.listChannels().map((channel) => {
    const sampler = channel.getSampler();
    const input = sampler.getInput();
    const times = input.getArray();
    return { node: channel.getTargetNode().getName(), path: channel.getTargetPath(), interpolation: sampler.getInterpolation(),
      samples: input.getCount(), firstS: times[0], lastS: times.at(-1) };
  }) }));
  return { scenes, meshes, materials, textures, animations, skins: root.listSkins().map((s) => s.listJoints().length),
    extensions: root.listExtensionsRequired().map((e) => e.extensionName).sort() };
}

async function validate(asset, bytes) {
  const { issues } = await validator.validateBytes(bytes, { uri: basename(asset), format: 'glb' });
  assert.equal(issues.numErrors, 0, `${asset}: ${JSON.stringify(issues.messages.filter(({ severity }) => severity === 0))}`);
  return issues;
}

async function load(asset) {
  const binary = readFileSync(asset);
  const issues = await validate(asset, binary);
  const document = await io.readBinary(binary);
  return { document, report: { file: asset, bytes: binary.byteLength, issues, ...inspect(document) } };
}

async function optimize(source, destination, webp) {
  assert.notEqual(resolve(source).toLowerCase(), resolve(destination).toLowerCase(), 'Use a separate destination GLB');
  const { document, report: before } = await load(source);
  const originalTextures = webp ? document.getRoot().listTextures().map((t) => t.getImage()) : null;
  if (webp) await document.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', lossless: true }));
  await document.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
  document.createExtension(EXTMeshoptCompression).setRequired(true);
  const binary = await io.writeBinary(document);
  const issues = await validate(destination, binary);
  const decoded = await io.readBinary(binary);
  const after = { file: destination, bytes: binary.byteLength, issues, ...inspect(decoded) };
  assert.deepEqual(after.scenes, before.scenes, 'World-space bounds and triangle counts must be unchanged');
  assert.deepEqual(after.meshes, before.meshes, 'Mesh and morph layout must be unchanged');
  assert.deepEqual(after.materials, before.materials, 'PBR parameters must be unchanged');
  assert.deepEqual(after.animations, before.animations, 'Clips and sample times must be unchanged');
  assert.deepEqual(after.skins, before.skins, 'Skin joint counts must be unchanged');
  assert.deepEqual(after.textures.map((t) => t.dimensions), before.textures.map((t) => t.dimensions), 'Texture dimensions must be unchanged');
  if (originalTextures) {
    const textures = decoded.getRoot().listTextures();
    const rgba = (image) => sharp(image).ensureAlpha().raw().toBuffer();
    for (const [i, t] of textures.entries()) {
      assert.deepEqual(await rgba(t.getImage()), await rgba(originalTextures[i]), `Decoded texture ${t.getName()} must be pixel-exact`);
    }
  }
  writeFileSync(destination, binary);
  return { before, after };
}

async function textureProbe() {
  const document = new Document(), buffer = document.createBuffer();
  const pixels = Buffer.alloc(256 * 256 * 3);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 3;
    pixels[i] = (x & 32) ? 232 : 118;
    pixels[i + 1] = (y & 32) ? 200 : 135;
    pixels[i + 2] = 108;
  }
  const png = await sharp(pixels, { raw: { width: 256, height: 256, channels: 3 } }).png().toBuffer();
  const texture = document.createTexture('fixture-color').setImage(png).setMimeType('image/png');
  const material = document.createMaterial('fixture-tex').setBaseColorTexture(texture);
  const accessor = (type, data) => document.createAccessor().setBuffer(buffer).setType(type).setArray(new Float32Array(data));
  const primitive = document.createPrimitive().setMaterial(material)
    .setAttribute('POSITION', accessor('VEC3', [-1, 0, -1, 0, 0, 1, 1, 0, -1]))
    .setAttribute('TEXCOORD_0', accessor('VEC2', [0, 0, 0.5, 1, 1, 0]));
  document.createScene().addChild(document.createNode().setMesh(document.createMesh().addPrimitive(primitive)));
  const source = `${output}/texture-original.glb`, destination = `${output}/texture-optimized.glb`;
  await io.write(source, document);
  const result = await optimize(source, destination, true);
  assert.equal(result.after.textures[0].mime, 'image/webp');
  assert.ok(result.after.textures[0].bytes < result.before.textures[0].bytes);
  return result;
}

const [command, source, destination, flag] = process.argv.slice(2);
if (command === 'inspect' || command === 'validate') {
  assert.ok(source && !destination, `${command} needs one GLB path`);
  console.log(JSON.stringify(command === 'inspect' ? (await load(source)).report : await validate(source, readFileSync(source)), null, 2));
} else if (command === 'optimize') {
  assert.ok(source && destination && (!flag || flag === '--webp'), 'optimize <source.glb> <output.glb> [--webp]');
  console.log(JSON.stringify(await optimize(source, destination, flag === '--webp'), null, 2));
} else if (command === 'angles') {
  const target = destination ?? `${output}/asset-review.png`;
  assert.ok(source?.toLowerCase().endsWith('.blend') && target.toLowerCase().endsWith('.png') && !flag, 'angles <source.blend> [sheet.png]');
  runBlender(['-b', '--disable-autoexec', resolve(source), '--python-exit-code', '1',
    '--python-expr', 'import sys; sys.dont_write_bytecode = True',
    '-P', '.claude/skills/blender-asset-qa/scripts/review_shots.py', '--', '--out', resolve(target),
    '--views', 'front', 'three_quarter', 'right', 'back', 'left', 'top'], 'angles');
  console.log(`Review sheet: ${target}`);
} else {
  assert.equal(command, undefined, 'Use no arguments for the fixture, or inspect, validate, optimize or angles');
  const stdout = runBlender(['-b', '--factory-startup', '--python-exit-code', '1', '-P', 'tools/production/build_fixture.py',
    '--', '--root', process.cwd(), '--out', output], 'blender');
  const marker = '@@JSON@@';
  const proof = stdout.split(/\r?\n/).findLast((line) => line.startsWith(marker));
  const blender = JSON.parse(proof.slice(marker.length));
  assert.ok(blender.ok && blender.qaSource.pass && blender.qaExport.pass &&
    [blender.loopSource, blender.loopExport].every((loop) => loop.loops && !loop.hitches.length),
    'Source and round-trip Blender QA and loop gates must pass');
  const geometry = await optimize(`${output}/original.glb`, `${output}/optimized.glb`, false);
  assert.ok(geometry.after.bytes < geometry.before.bytes && geometry.before.animations.length === 1);
  const texture = await textureProbe();
  writeFileSync(`${output}/assets.json`, JSON.stringify({ blender, geometry, texture }, null, 2) + '\n');
  console.log(`Geometry ${geometry.before.bytes} → ${geometry.after.bytes} bytes (${geometry.after.scenes[0].triangles} triangles); ` +
    `texture ${texture.before.textures[0].bytes} → ${texture.after.textures[0].bytes} bytes (pixel-exact); report ${output}/assets.json`);
}
