// Read-only inspection of every registered tree GLB (never writes the originals).
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SOURCES, root, sourcePath } from './source.mjs';

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const out = { generatedAt: new Date().toISOString(), sourceRegistry: 'tools/trees/sources.json', trees: {} };
for (const source of SOURCES) {
  const file = sourcePath(source.id);
  const doc = await io.read(file);
  const gltf = doc.getRoot();
  const scene = gltf.getDefaultScene() ?? gltf.listScenes()[0];
  const { min, max } = getBounds(scene);
  let tris = 0, verts = 0;
  const primitives = [];
  scene.traverse((node) => {
    const mesh = node.getMesh();
    if (!mesh) return;
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      const idx = prim.getIndices();
      const count = idx ? idx.getCount() : pos.getCount();
      const primitiveTris = count / 3;
      tris += primitiveTris;
      verts += pos.getCount();
      primitives.push({
        node: node.getName(), mesh: mesh.getName(), material: prim.getMaterial()?.getName() ?? null,
        mode: prim.getMode(), triangles: primitiveTris, vertices: pos.getCount(), indices: idx?.getCount() ?? null,
        attributes: prim.listSemantics(),
      });
    }
  });
  const textures = [];
  for (const texture of gltf.listTextures()) {
    const image = texture.getImage();
    const metadata = await sharp(Buffer.from(image)).metadata();
    textures.push({
      name: texture.getName(), mimeType: texture.getMimeType(), bytes: image.byteLength,
      width: metadata.width, height: metadata.height, channels: metadata.channels, format: metadata.format,
    });
  }
  const materials = gltf.listMaterials().map((material) => {
    const texture = (getter) => {
      const image = material[getter]()?.getImage();
      return image ? Buffer.byteLength(image) : null;
    };
    return {
      name: material.getName(), baseColorFactor: material.getBaseColorFactor(),
      metallicFactor: material.getMetallicFactor(), roughnessFactor: material.getRoughnessFactor(),
      alphaMode: material.getAlphaMode(), doubleSided: material.getDoubleSided(),
      textures: {
        baseColorBytes: texture('getBaseColorTexture'), normalBytes: texture('getNormalTexture'),
        metallicRoughnessBytes: texture('getMetallicRoughnessTexture'), occlusionBytes: texture('getOcclusionTexture'),
        emissiveBytes: texture('getEmissiveTexture'),
      },
    };
  });
  out.trees[source.id] = {
    id: source.id, runtimeId: source.runtimeId, name: source.name, file: source.file, reference: source.reference,
    sha256: source.sha256, bytes: source.bytes, nodes: gltf.listNodes().length, meshes: gltf.listMeshes().length,
    skins: gltf.listSkins().length, animations: gltf.listAnimations().length,
    extensionsUsed: gltf.listExtensionsUsed().map((extension) => extension.extensionName),
    extensionsRequired: gltf.listExtensionsRequired().map((extension) => extension.extensionName),
    bounds: { min, max, size: max.map((value, index) => +(value - min[index]).toFixed(5)) },
    triangles: tris, vertices: verts, primitives, materials, textures,
    sceneNodes: gltf.listNodes().map((node) => ({
      name: node.getName(), mesh: node.getMesh()?.getName() ?? null, skin: node.getSkin()?.getName() ?? null,
      translation: node.getTranslation(), rotation: node.getRotation(), scale: node.getScale(),
    })),
  };
  console.log(`${source.id}: ${tris} tris, ${gltf.listNodes().length} nodes, ${gltf.listMaterials().length} materials`);
}
const output = resolve(root, 'reports/trees/source-inspection.json');
mkdirSync(resolve(output, '..'), { recursive: true });
writeFileSync(output, JSON.stringify(out, null, 1));
console.log(output);

