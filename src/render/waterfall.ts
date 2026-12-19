/**
 * Connected waterfalls (ADR 0078). Where two joined water tiles sit on levels one step apart, the upper pool spills
 * over the shared seam. The sheet is generated at runtime from the resolved tiles (no model geometry): one vertical
 * plane spanning the water along the seam, from the upper surface down into the lower pool. The material is the shared
 * \`waterfall_sheet\` (materials.ts, layered-waterfall-sheet technique): stretched flow, dual noise and foam, so the
 * sheet is not a second shader.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { type ResolvedTile, type Side, cellSize } from '../core/tiles.ts';
import type { MaterialLibrary } from './materials.ts';

export interface FallSheets {
  readonly group: THREE.Group;
  dispose(): void;
  /** number of sheets generated (one per connected waterfall seam) */
  readonly count: number;
}

const DIR: Record<Side, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/** Build one sheet per waterfall seam with the shared waterfall material (one draw per fall). */
export function buildFallSheets(tiles: ResolvedTile[], content: Content, lib: MaterialLibrary): FallSheets {
  const std = content.standards.tile;
  const n = std.cellsPerSide;
  const cs = cellSize(content.standards);
  const byCoord = new Map(tiles.map((t) => [`${t.placement.x},${t.placement.z}`, t] as const));
  const group = new THREE.Group();
  group.name = 'waterfalls';
  const geos: THREE.BufferGeometry[] = [];
  for (const t of tiles) {
    for (const side of ['e', 's'] as Side[]) {
      const rec = t.fluid?.[side];
      if (!rec || rec.state !== 'fall' || rec.levelDiff === 0) continue;
      const [dx, dz] = DIR[side];
      const nb = byCoord.get(`${t.placement.x + dx},${t.placement.z + dz}`);
      if (!nb) continue;
      const upper = rec.levelDiff > 0 ? nb : t;
      const lower = upper === t ? nb : t;
      // the water run along the seam, read from the upper tile's own edge column/row
      const seamSide: Side = upper === t ? side : side === 'e' ? 'w' : 'n';
      const edgeLine = seamLine(upper.cells, seamSide, n);
      if (!edgeLine) continue;
      const seamX = (t.origin[0] + nb.origin[0]) / 2;
      const seamZ = (t.origin[2] + nb.origin[2]) / 2;
      const vertical = side === 'e';
      const a0 = (edgeLine.from - n / 2) * cs, a1 = (edgeLine.to + 1 - n / 2) * cs;
      const span = a1 - a0;
      const alongOrigin = vertical ? upper.origin[2] : upper.origin[0];
      const topY = upper.origin[1] - std.waterDepth + 0.01;
      const botY = lower.origin[1] - std.waterDepth - 0.03;
      const h = Math.max(0.05, topY - botY);
      const g = new THREE.PlaneGeometry(span, h);
      if (vertical) g.rotateY(Math.PI / 2);
      g.translate(
        vertical ? seamX : alongOrigin + (a0 + a1) / 2,
        (topY + botY) / 2,
        vertical ? alongOrigin + (a0 + a1) / 2 : seamZ,
      );
      geos.push(g);
    }
  }
  const mesh = geos.length ? new THREE.Mesh(mergeGeometries(geos), lib.get('waterfall_sheet')) : null;
  if (mesh) {
    mesh.name = 'fall-sheets';
    mesh.renderOrder = 2;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    group.add(mesh);
  }
  return {
    group,
    count: geos.length,
    dispose() {
      for (const g of geos) g.dispose();
    },
  };
}

/** The contiguous run of water cells along one edge of a tile, as first/last index, or null. */
function seamLine(cells: readonly string[], side: Side, n: number): { from: number; to: number } | null {
  let from = -1, to = -1;
  for (let i = 0; i < n; i++) {
    const ch = side === 'e' ? cells[i][n - 1] : side === 'w' ? cells[i][0] : side === 'n' ? cells[0][i] : cells[n - 1][i];
    if (ch === 'w') {
      if (from < 0) from = i;
      to = i;
    }
  }
  return from < 0 ? null : { from, to };
}

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let pos = 0, uvs = 0, idx = 0;
  for (const g of geos) {
    pos += g.attributes.position.count;
    uvs += g.attributes.uv.count;
    idx += g.index ? g.index.count : 0;
  }
  const P = new Float32Array(pos * 3), U = new Float32Array(uvs * 2), I = new Uint32Array(idx);
  let po = 0, uo = 0, io = 0, base = 0;
  for (const g of geos) {
    const p = g.attributes.position.array as Float32Array;
    const u = g.attributes.uv.array as Float32Array;
    P.set(p, po * 3);
    U.set(u, uo * 2);
    const ix = g.index!.array as ArrayLike<number>;
    for (let i = 0; i < ix.length; i++) I[io + i] = ix[i] + base;
    po += g.attributes.position.count;
    uo += g.attributes.uv.count;
    io += ix.length;
    base += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  out.setIndex(new THREE.BufferAttribute(I, 1));
  out.computeVertexNormals();
  return out;
}
