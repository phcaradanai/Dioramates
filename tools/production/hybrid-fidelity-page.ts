// Copied into the capture sandbox as src/__fidelity.ts (never into the repo's src/). Loads a GLB with the product's loader setup and
// hands back baked geometry + textures that the page driver swaps into the world's own mesh material.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/**
 * normalizeHeight > 0: the original GLB, normalised the way tools/trees/prep.mjs did (node world matrix, uniform scale to that
 * height, xz centred on the bounding box, ground at y = 0). 0: a delivery that already carries its own root transform.
 */
export async function loadModel(url: string, normalizeHeight: number) {
  const gltf = await loader.loadAsync(url);
  gltf.scene.updateMatrixWorld(true);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh; });
  if (!mesh) throw new Error('no mesh in ' + url);
  const m = mesh as THREE.Mesh;
  const geometry = m.geometry;
  geometry.applyMatrix4(m.matrixWorld);
  geometry.computeBoundingBox();
  if (normalizeHeight > 0) {
    const b = geometry.boundingBox!;
    const s = normalizeHeight / (b.max.y - b.min.y);
    geometry.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
    geometry.scale(s, s, s);
    geometry.computeBoundingBox();
  }
  const mat = m.material as THREE.MeshStandardMaterial;
  const index = geometry.getIndex();
  return {
    geometry,
    maps: { map: mat.map, normalMap: mat.normalMap, metalnessMap: mat.metalnessMap, roughnessMap: mat.roughnessMap },
    triangles: (index ? index.count : geometry.getAttribute('position').count) / 3,
    bounds: { min: geometry.boundingBox!.min.toArray(), max: geometry.boundingBox!.max.toArray() },
  };
}
