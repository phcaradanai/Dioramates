/**
 * Conservative JS-side estimate of GPU-resident resource bytes (Bible 16 §9). WebGL/Three exposes no driver VRAM query;
 * `renderer.info` only counts objects, so this estimate walks the live scene and sums the bytes we upload:
 *   - unique BufferGeometry attribute + index arrays (one copy per geometry; InstancedMesh shares geometry);
 *   - InstancedMesh per-instance matrix/color buffers;
 *   - textures referenced by materials, at RGBA8 × 4/3 mip chain (or their declared image size);
 *   - the directional shadow depth map at the tier's mapSize (depth bytes);
 *   - the PMREM environment map (256² face estimate) when scene.environment is set.
 * It deliberately excludes driver overhead, compiled shader instruction storage, framebuffer alignment/padding,
 * compressed internal formats and any transient uploads. It is an ESTIMATE for the <=256 MB provisional GPU-memory
 * target, never a measured VRAM value, and is labelled as such in every report.
 */
import * as THREE from 'three';

export interface GpuBudgetEstimate {
  estimatedMB: number;
  geometryMB: number;
  instanceMB: number;
  textureMB: number;
  shadowMB: number;
  envMB: number;
  uniqueGeometries: number;
  uniqueMaterials: number;
  uniqueTextures: number;
  instancedMeshes: number;
  trianglesInScene: number;
  method: string;
  caveats: string[];
}

const MB = 1048576;

export function estimateGpuMemory(root: THREE.Object3D, shadowMapSize: number, environment: THREE.Texture | null = null): GpuBudgetEstimate {
  const geos = new Map<string, THREE.BufferGeometry>();
  const mats = new Map<string, THREE.Material>();
  const textures = new Map<string, THREE.Texture>();
  let instanceBytes = 0, instancedMeshes = 0, trianglesInScene = 0;

  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
    const geo = (mesh as THREE.Mesh).geometry;
    if (geo) geos.set(geo.uuid, geo);
    const mat = (mesh as THREE.Mesh).material;
    const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of list) if (m) {
      mats.set(m.uuid, m);
      for (const value of Object.values(m as unknown as Record<string, unknown>)) {
        if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) textures.set((value as THREE.Texture).uuid, value as THREE.Texture);
      }
    }
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      const im = mesh as THREE.InstancedMesh;
      instancedMeshes++;
      const n = im.instanceMatrix?.count ?? 0;
      instanceBytes += n * 16 * 4;
      if (im.instanceColor?.array) instanceBytes += im.instanceColor.array.byteLength;
      if (geo?.index) trianglesInScene += Math.round((geo.index.count * n) / 3);
      else if (geo?.attributes.position) trianglesInScene += Math.round((geo.attributes.position.count * n) / 3);
    } else if (geo) {
      if (geo.index) trianglesInScene += Math.round(geo.index.count / 3);
      else if (geo.attributes.position) trianglesInScene += Math.round(geo.attributes.position.count / 3);
    }
  });

  let geometryBytes = 0;
  for (const geo of geos.values()) {
    for (const v of Object.values(geo.attributes)) {
      const attr = v as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
      const bytes = (attr as unknown as { array?: ArrayBufferView }).array?.byteLength;
      if (bytes) geometryBytes += bytes;
    }
    if (geo.index?.array) geometryBytes += geo.index.array.byteLength;
  }
  let textureBytes = 0;
  for (const t of textures.values()) {
    const img = t.image as { width?: number; height?: number } | undefined;
    const w = Math.max(1, img?.width ?? 256), h = Math.max(1, img?.height ?? 256);
    // RGBA8 base + 1/3 mip chain, 4 bytes per texel. sRGB/linear/float source images are approximated as RGBA8 here.
    textureBytes += w * h * 4 * 1.3334;
  }
  // PMREM cube render target for the studio environment (three's PMREMGenerator default 256² faces, RGBA16F), if present.
  const envBytes = environment ? 256 * 256 * 8 * 6 * 1.3334 : 0;
  // Directional shadow map: depth is commonly 24/32-bit; count 4 bytes per texel.
  const shadowBytes = shadowMapSize > 0 ? shadowMapSize * shadowMapSize * 4 : 0;
  const total = geometryBytes + instanceBytes + textureBytes + envBytes + shadowBytes;
  return {
    estimatedMB: +(total / MB).toFixed(2), geometryMB: +(geometryBytes / MB).toFixed(2), instanceMB: +(instanceBytes / MB).toFixed(2),
    textureMB: +(textureBytes / MB).toFixed(2), shadowMB: +(shadowBytes / MB).toFixed(2), envMB: +(envBytes / MB).toFixed(2),
    uniqueGeometries: geos.size, uniqueMaterials: mats.size, uniqueTextures: textures.size, instancedMeshes, trianglesInScene,
    method: 'sum of unique BufferGeometry attribute/index bytes + InstancedMesh matrix/color buffers + material texture RGBA8 mip estimates + shadow depth map + PMREM env estimate (JS-side; no driver VRAM query)',
    caveats: ['Not a measured VRAM value; renderer.info does not expose GPU memory and is not used for this figure.', 'Excludes driver overhead, padding/alignment, shader program storage, compressed/float texture differences and framebuffer aliasing.', 'Shadow map counted only while the tier enables shadows; environment PMREM size is three.js default 256² estimate.'],
  };
}
