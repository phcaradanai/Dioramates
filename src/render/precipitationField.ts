import * as THREE from 'three';
import type { SurfaceCell, SurfaceState } from '../core/surfaces.ts';
import type { PrecipitationHit } from './precipitation.ts';
import type { PropView } from './props.ts';
import type { WaterSurface } from './water.ts';

type Occluder = { x: number; y: number; z: number; sx: number; sy: number; sz: number; kind: 'foliage' | 'stone' | 'roof' };

/** Broad phase in the same columns as accumulation; continuous proxy heights within each column. */
export class PrecipitationField {
  private readonly buckets: (Occluder[] | undefined)[] = [];
  private readonly result: PrecipitationHit = { y: 0, kind: 'soil' };
  top = 0;

  build(state: SurfaceState, props: readonly PropView[]): void {
    this.buckets.length = 0;
    this.top = 0;
    const bounds = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
    for (const prop of props) {
      const category = prop.def.category;
      prop.group.updateMatrixWorld(true);
      for (const mesh of prop.pickables) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        bounds.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
        bounds.getCenter(c);
        bounds.getSize(s).multiplyScalar(0.5);
        const foliage = category === 'bush' || category === 'flower' || (category === 'tree' && /^(leaf|pine|blossom|crown|foliage|needles)/i.test(mesh.name));
        const kind = /roof|awning/i.test(mesh.name) ? 'roof' : foliage ? 'foliage' : 'stone';
        const proxy: Occluder = { x: c.x, y: c.y, z: c.z, sx: Math.max(0.01, s.x), sy: s.y, sz: Math.max(0.01, s.z), kind };
        this.top = Math.max(this.top, bounds.max.y);
        const half = state.cellSize * 0.5;
        for (const cell of state.cells) {
          if (Math.abs(cell.x - c.x) > s.x + half || Math.abs(cell.z - c.z) > s.z + half || bounds.max.y <= cell.y) continue;
          (this.buckets[cell.index] ??= []).push(proxy);
        }
      }
    }
  }

  exposure(cell: SurfaceCell, state: SurfaceState): number {
    const bucket = this.buckets[cell.index];
    if (!bucket) return 1;
    // Four inset samples stop narrow trunks and edge cells from cutting a full tile-cell hole in accumulation.
    const r = state.cellSize * 0.27;
    let cover = 0;
    for (const dx of [-r, r]) for (const dz of [-r, r]) {
      let sample = 0;
      for (const p of bucket) {
        if (this.height(p, cell.x + dx, cell.z + dz) > cell.y + 0.1) {
          sample = Math.max(sample, p.kind === 'foliage' ? state.config.shelter * Math.min(1, state.config.canopyRadius / 0.27) : 1);
        }
      }
      cover += sample;
    }
    return 1 - cover * 0.25;
  }

  hit(state: SurfaceState, waters: readonly WaterSurface[], x: number, z: number): PrecipitationHit | undefined {
    const cell = state.at(x, z);
    if (!cell) return;
    const result = this.result;
    result.y = cell.y;
    result.kind = state.profile(cell).kind;
    if (result.kind === 'water') {
      for (const water of waters) if (water.contains(x, z)) { result.y = water.rect.y; break; }
    }
    const bucket = this.buckets[cell.index];
    if (bucket) for (const p of bucket) {
      const y = this.height(p, x, z);
      if (y <= result.y) continue;
      result.y = y;
      result.kind = p.kind;
    }
    return result;
  }

  private height(p: Occluder, x: number, z: number): number {
    const dx = (x - p.x) / p.sx, dz = (z - p.z) / p.sz;
    if (p.kind === 'roof') return Math.abs(dx) <= 1 && Math.abs(dz) <= 1 ? p.y + p.sy * (1 - Math.abs(dx) * 0.44) : -Infinity;
    const r2 = dx * dx + dz * dz;
    return r2 < 1 ? p.y + p.sy * Math.sqrt(1 - r2) : -Infinity;
  }
}
