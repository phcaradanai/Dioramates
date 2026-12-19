import { describe, expect, it } from 'vitest';
import { bakeGround, type GroundBake } from '../src/core/ground.ts';
import { resolveTiles } from '../src/core/tiles.ts';
import { bakeTerrainShore, terrainMaterialKey } from '../src/render/terrainFinish.ts';
import { fresh } from './helpers.ts';

function alphaAt(bake: GroundBake, x: number, z: number): number {
  const i = Math.floor((x - bake.rect.x0) / (bake.rect.x1 - bake.rect.x0) * bake.width);
  const j = Math.floor((z - bake.rect.z0) / (bake.rect.z1 - bake.rect.z0) * bake.height);
  return bake.data[(j * bake.width + i) * 4 + 3];
}

describe('terrain material finish', () => {
  it('bakes the shoreline through an open stream join without touching the ground shade RGB', () => {
    const c = fresh();
    c.scene.tiles = [
      { id: 'north', type: 'stream_straight', x: 0, z: 0, rot: 0, level: 0, slots: {} },
      { id: 'south', type: 'stream_straight', x: 0, z: 1, rot: 0, level: 0, slots: {} },
      { id: 'dry', type: 'meadow', x: 1, z: 0, rot: 0, level: 1, slots: {} },
    ];
    const bake = bakeGround({
      rect: { x0: -1, z0: -1, x1: 3, z1: 3 }, resolution: 128, seed: c.scene.seed,
      tint: c.tiles.ground.tint, shade: [0.5, 0.6, 0.7],
      occluders: [{ x: 0.3, z: 0.1, r: 0.8, strength: 0.6, soft: 0.8 }],
    });
    const rgb = bake.data.filter((_, i) => i % 4 !== 3);
    bakeTerrainShore(bake, c, resolveTiles(c).tiles);
    expect(bake.data.filter((_, i) => i % 4 !== 3)).toEqual(rgb);
    expect(alphaAt(bake, 0, 0.98)).toBeGreaterThan(245);
    expect(alphaAt(bake, 0, 1.02)).toBeGreaterThan(245);
    expect(alphaAt(bake, 1.02, 0)).toBe(0);
    c.materials.terrainShore = undefined;
    bakeTerrainShore(bake, c, resolveTiles(c).tiles);
    expect(bake.data.filter((_, i) => i % 4 === 3).every((x) => x === 0)).toBe(true);
  });

  it('keeps each connected habitat palette and gives explicit reward remaps priority', () => {
    const c = fresh();
    c.scene.meta.id = 'world-lab';
    const tile = { ...resolveTiles(c).tiles[0], id: 'autumn-hollow#2:amber_maple_grove' };
    expect(terrainMaterialKey(c, tile, 'grass_cap')).toBe('autumn_terrain_cap');
    expect(terrainMaterialKey(c, tile, 'grass_cap', { grass_cap: 'grass_cap_park' })).toBe('grass_cap_park');
    expect(terrainMaterialKey(c, tile, 'stone')).toBe('stone');
    c.scene.meta.id = 'moonbell-springs';
    expect(terrainMaterialKey(c, tile, 'grass_cap')).toBe('moonbell_terrain_cap');
  });
});
