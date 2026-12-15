import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Content, ObjectDefT, RepresentationT } from '../core/schema.ts';
import { preloadVisuals, preloadVisualMeshes } from './visual.ts';

export interface ModelPart {
  material: string;
  geometry: THREE.BufferGeometry;
}

/** Parsed, immutable mesh templates in metres, independent of a world or palette. */
const models = new Map<string, ModelPart[]>();
const pending = new Map<string, Promise<void>>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export function modelParts(path: string): readonly ModelPart[] {
  const parts = models.get(path);
  if (!parts) throw new Error(`Prop model not loaded: ${path}`);
  return parts;
}

/** Parse a GLB's bytes into the immutable templates for `path` (the browser fetches them; Node tests read the file). */
export async function registerPropModel(path: string, bytes: ArrayBuffer): Promise<void> {
  const { scene } = await loader.parseAsync(bytes, '');
  const parts: ModelPart[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (Array.isArray(node.material)) throw new Error(`${path}: use a primitive per material`);
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(node.geometry.getIndex());
    // Expand normalized/interleaved attributes before transforming or applying contact shade.
    for (const name of ['position', 'normal', 'color']) {
      const source = node.geometry.getAttribute(name);
      if (!source) continue;
      if (source instanceof THREE.BufferAttribute && source.array instanceof Float32Array && source.itemSize === 3) {
        geometry.setAttribute(name, source.clone());
        continue;
      }
      const attribute = new THREE.BufferAttribute(new Float32Array(source.count * 3), 3);
      for (let i = 0; i < source.count; i++) attribute.setXYZ(i, source.getX(i), source.getY(i), source.getZ(i));
      geometry.setAttribute(name, attribute);
    }
    if (!geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    geometry.applyMatrix4(node.matrixWorld);
    parts.push({ material: node.material.name, geometry });
  });
  if (!parts.length) throw new Error(`${path}: no meshes exported`);
  models.set(path, parts);
}

/** Every authored model path an objects section references (placed or not). */
export function propModelPaths(objects: Content['objects']): string[] {
  const paths = new Set<string>();
  for (const object of Object.values(objects.objects)) {
    if (object.model) paths.add(object.model.path);
    for (const variant of Object.values(object.variants)) if (variant.model) paths.add(variant.model.path);
  }
  return [...paths];
}

/** Preload authored prop variants and the 3D references needed by this scene, not by parked layouts. */
export function preloadPropModels({ objects, scene }: Content, override: RepresentationT | null = null): Promise<void> | undefined {
  const loads = new Set<Promise<void>>();
  const queue = (path: string | undefined) => {
    if (!path || models.has(path)) return;
    let load = pending.get(path);
    if (!load) {
      load = fetch(`/${path}`)
        .then((response) => {
          if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
          return response.arrayBuffer();
        })
        .then((bytes) => registerPropModel(path, bytes))
        .finally(() => pending.delete(path));
      pending.set(path, load);
    }
    loads.add(load);
  };
  for (const object of Object.values(objects.objects)) {
    queue(object.model?.path);
    for (const variant of Object.values(object.variants)) queue(variant.model?.path);
  }
  const visual = preloadVisuals(objects);
  if (visual) loads.add(visual);
  const fullDefs = new Set<ObjectDefT>();
  for (const tile of scene.tiles) {
    for (const fill of Object.values(tile.slots)) {
      const def = objects.objects[fill.object];
      const rep = override ?? def?.visual?.representation;
      if (def?.visual && (rep === 'mesh' || rep === 'auto' || def.visual.representation === 'mesh' || def.visual.representation === 'auto')) fullDefs.add(def);
    }
  }
  const full = preloadVisualMeshes(fullDefs);
  if (full) loads.add(full);
  if (loads.size) return Promise.all(loads).then(() => undefined);
}
