import * as THREE from 'three';
import { owningHabitat } from '../core/worldLayout.ts';
import type { Content, MaterialDefT } from '../core/schema.ts';
import { clamp, hash2, smoothstep } from '../core/rng.ts';
import { meadowField } from '../core/meadow.ts';
import type { GroundBake } from '../core/ground.ts';
import { tileWaterLayout } from '../core/physical.ts';
import type { ResolvedTile } from '../core/tiles.ts';

export type TerrainFinish = NonNullable<MaterialDefT['terrainFinish']>;

/** Two independent periodic value fields. Their wavelengths and projection differ in the shader. */
export function makeTerrainTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  function field(u: number, v: number, period: number, seed: number): number {
    const x = u * period, z = v * period;
    const i = Math.floor(x), j = Math.floor(z);
    const a = smoothstep(0, 1, x - i), b = smoothstep(0, 1, z - j);
    const sample = (dx: number, dz: number) => hash2(((i + dx) % period) + seed, (j + dz) % period) / 4294967295;
    const row0 = THREE.MathUtils.lerp(sample(0, 0), sample(1, 0), a);
    const row1 = THREE.MathUtils.lerp(sample(0, 1), sample(1, 1), a);
    return THREE.MathUtils.lerp(row0, row1, b);
  }
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (z + 0.5) / size;
      const offset = (z * size + x) * 4;
      data[offset] = Math.round(255 * (0.72 * field(u, v, 7, 47) + 0.28 * field(u, v, 15, 81)));
      data[offset + 1] = Math.round(255 * (0.58 * field(u, v, 19, 61) + 0.42 * field(u, v, 41, 117)));
      data[offset + 2] = Math.round(255 * field(u, v, 5, 201));
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.name = 'terrain-tone-and-grain';
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Multiply existing contact AO and add a smooth, world-anchored tint only to the tile's existing vertices. */
export function tintTerrainVertices(mesh: THREE.BufferGeometry, tile: ResolvedTile, finish: TerrainFinish | undefined): void {
  if (!finish?.vertex) return;
  const { position, normal, color } = mesh.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = tile.origin[0] + position.getX(i);
    const z = tile.origin[2] + position.getZ(i);
    const light = meadowField(x, z, 0.7, 71) - 0.5;
    const bevel = 1 - smoothstep(0.15, 0.97, normal.getY(i));
    const y = position.getY(i);
    const lower = smoothstep(0.04, 0.55, -y);
    const shade = 1 + finish.vertex * (light * 0.65 - bevel * 0.32 - lower * 0.30);
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
}

/** Reuse the unused baked-ground alpha channel for the land-side transition into the existing waterline. */
export function bakeTerrainShore(bake: GroundBake, content: Content, tiles: ResolvedTile[]): void {
  // Alpha is clear if the recipe is absent; RGB still carries the original AO and turf tint.
  for (let i = 3; i < bake.data.length; i += 4) bake.data[i] = 0;
  const config = content.materials.terrainShore;
  if (!config) return;
  const std = content.standards.tile;
  const half = std.size / 2;
  const dx = (bake.rect.x1 - bake.rect.x0) / bake.width;
  const dz = (bake.rect.z1 - bake.rect.z0) / bake.height;
  // The shore width varies smoothly. Sample a coarse world grid lazily and share its knots across wet tiles.
  const density = Math.min(24, config.scale * 4, 1 / Math.max(dx, dz));
  const firstX = Math.floor(bake.rect.x0 * density), firstZ = Math.floor(bake.rect.z0 * density);
  const stride = Math.ceil(bake.rect.x1 * density) - firstX + 1;
  const rows = Math.ceil(bake.rect.z1 * density) - firstZ + 1;
  const knots = new Float32Array(stride * rows).fill(NaN);
  const knot = (x: number, z: number): number => {
    const index = (z - firstZ) * stride + x - firstX;
    if (Number.isNaN(knots[index])) {
      knots[index] = (meadowField(x / density, z / density, 1 / config.scale, content.scene.seed) - 0.5) * 2 * config.breakup;
    }
    return knots[index];
  };
  const variation = (x: number, z: number): number => {
    const sx = x * density, sz = z * density;
    const i = Math.floor(sx), j = Math.floor(sz);
    const top = THREE.MathUtils.lerp(knot(i, j), knot(i + 1, j), sx - i);
    const bottom = THREE.MathUtils.lerp(knot(i, j + 1), knot(i + 1, j + 1), sx - i);
    return THREE.MathUtils.lerp(top, bottom, sz - j);
  };
  for (const tile of tiles) {
    const layout = tileWaterLayout(tile, std, content.tiles.types[tile.typeId].waterShape);
    if (!layout) continue;
    const [x0, , z0] = tile.origin;
    // Rasterize only this tile's level. Open edges extend the distance field through their shared water join.
    const minX = Math.max(0, Math.ceil((x0 - half - bake.rect.x0) / dx - 0.5));
    const maxX = Math.min(bake.width, Math.ceil((x0 + half - bake.rect.x0) / dx - 0.5));
    const minZ = Math.max(0, Math.ceil((z0 - half - bake.rect.z0) / dz - 0.5));
    const maxZ = Math.min(bake.height, Math.ceil((z0 + half - bake.rect.z0) / dz - 0.5));
    const water = layout.waterRects.map((r, i) => {
      const extension = config.width + config.breakup;
      const xMin = r.x0 - (layout.open.w && r.x0 <= -half ? extension : 0);
      const xMax = r.x1 + (layout.open.e && r.x1 >= half ? extension : 0);
      const zMin = r.z0 - (layout.open.n && r.z0 <= -half ? extension : 0);
      const zMax = r.z1 + (layout.open.s && r.z1 >= half ? extension : 0);
      const radius = i === 0 ? layout.sdfRadius : 0;
      return { x: (xMin + xMax) * 0.5, z: (zMin + zMax) * 0.5, hx: (xMax - xMin) * 0.5, hz: (zMax - zMin) * 0.5, radius };
    });
    for (let j = minZ; j < maxZ; j++) {
      const z = bake.rect.z0 + (j + 0.5) * dz;
      for (let i = minX; i < maxX; i++) {
        const x = bake.rect.x0 + (i + 0.5) * dx;
        let distance = Infinity;
        for (const r of water) {
          const a = Math.abs(x - x0 - r.x) - r.hx + r.radius;
          const b = Math.abs(z - z0 - r.z) - r.hz + r.radius;
          const boxDistance = a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b);
          distance = Math.min(distance, boxDistance - r.radius);
        }
        if (distance > config.width + config.breakup) continue;
        const offset = (j * bake.width + i) * 4 + 3;
        const value = distance <= -config.breakup ? 1 : 1 - smoothstep(0, config.width, distance + variation(x, z));
        bake.data[offset] = Math.round(clamp(value, 0, 1) * 255);
      }
    }
  }
}

/** Resolve the owning habitat from the same qualified tile ids used by the connected Lab. */
export function terrainMaterialKey(content: Content, tile: ResolvedTile, base: string, reward?: Record<string, string>): string {
  const habitat = owningHabitat(content, tile.id);
  return reward?.[base] ?? content.materials.terrainByHabitat?.[habitat]?.[base] ?? base;
}

export const TERRAIN_FINISH_DECL = /* glsl */ `
#ifdef PB_TERRAIN_FINISH
uniform sampler2D uTerrainGrain;
uniform vec3 uTerrainShade;
uniform vec3 uTerrainLight;
uniform vec3 uTerrainShore;
uniform vec4 uTerrainFinish;
uniform vec3 uTerrainEdge;
#endif
`;

/** Two filtered noise reads, world-anchored across separate meshes. Weather and forward lighting are still shared. */
export const TERRAIN_FINISH_BODY = /* glsl */ `
#ifdef PB_TERRAIN_FINISH
  vec3 surfaceNormal = inverseTransformDirection(normal, viewMatrix);
  float surfaceTop = smoothstep(0.25, 0.83, abs(surfaceNormal.y));
  vec2 surfaceSide = vec2(vPbWorld.x + vPbWorld.z * 0.83, vPbWorld.y + vPbWorld.z * 0.16);
  vec2 soilCoord = mix(surfaceSide, vPbWorld.xz, surfaceTop);
  vec2 grainCoord = mat2(0.8, -0.6, 0.6, 0.8) * soilCoord;
  float macroTone = texture2D(uTerrainGrain, soilCoord * uTerrainFinish.x).r;
  float grainValue = texture2D(uTerrainGrain, grainCoord * uTerrainFinish.y + vec2(0.17, 0.39)).g;
  float tone = macroTone;
  if (uTerrainEdge.y > 0.0) {
    float strata = texture2D(uTerrainGrain, surfaceSide * vec2(uTerrainFinish.x * 0.34, uTerrainEdge.y)).b;
    tone = mix(tone, strata, (1.0 - surfaceTop) * 0.65);
  }
  tone = smoothstep(0.16, 0.84, tone);
  vec3 terrainTint = mix(vec3(1.0), mix(uTerrainShade, uTerrainLight, tone), uTerrainEdge.z);
  #ifdef PB_GROUND
    terrainTint = mix(terrainTint, uTerrainShore, pbBakedGround.a * uTerrainEdge.x);
  #endif
  float terrainGrain = (grainValue - 0.5) * 2.0;
  diffuseColor.rgb *= terrainTint * (1.0 + terrainGrain * uTerrainFinish.z);
  roughnessFactor = clamp(roughnessFactor + terrainGrain * uTerrainFinish.w, 0.05, 1.0);
#endif
`;
