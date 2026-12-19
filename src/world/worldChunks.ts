/**
 * Tile-oriented world chunks and logical habitat ownership (Bible 16 Pillar 1–2, §5).
 *
 * Rendering chunks are a view over the resolved world: each tile gets stable metadata (habitat, bounds, fit points,
 * its tile view + prop views) used for frustum culling, projected-size LOD, resource accounting and the Lab overlays.
 * Logical state (nav, physics, surfaces, creatures, ledger) stays world-owned and completely independent of camera
 * visibility. A solo habitat is a one-habitat world; a composed 6×6 world has four 3×3 habitats = 36 tile chunks.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import type { ResolvedTile } from '../core/tiles.ts';
import type { TileView } from '../render/terrain.ts';
import type { PropView } from '../render/props.ts';

export interface WorldHabitatRuntime {
  /** Stable habitat-instance id (scene id in solo/Lab worlds). */
  id: string;
  label: string;
  sceneId: string;
  tileIds: string[];
  spawnTileIds: string[];
  bounds: THREE.Box3;
  fitPoints: THREE.Vector3[];
  center: [number, number];
}

export interface WorldChunkRuntime {
  id: string;
  habitatId: string;
  tileId: string;
  localId: string;
  typeId: string;
  index: number;
  origin: [number, number, number];
  level: number;
  bounds: THREE.Box3;
  fitPoints: THREE.Vector3[];
  tile: TileView;
  props: PropView[];
  waterCount: number;
  /** Last visibility decision by the adaptive runtime (UI/diagnostics; does not affect logic). */
  visible: boolean;
}

export interface WorldChunksResult {
  habitats: WorldHabitatRuntime[];
  chunks: WorldChunkRuntime[];
  fitPoints: THREE.Vector3[];
  defaultHabitatId: string;
  totalTiles: number;
  totalHabitatTiles: number;
}

function corners(b: THREE.Box3): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new THREE.Vector3(x, y, z));
  return out;
}

function emptyBox(): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(Infinity, Infinity, Infinity), new THREE.Vector3(-Infinity, -Infinity, -Infinity));
}

/**
 * Derive chunks + habitats from the built views. `tiles` and `props` are the live PocketWorld views (same order as
 * `resolvedTiles`); tiles of a composed world are namespaced `${habitatId}:${localId}`.
 */
export function buildWorldChunks(
  content: Pick<Content, 'standards' | 'scene' | 'objects'>,
  resolvedTiles: readonly ResolvedTile[],
  tiles: readonly TileView[],
  props: readonly PropView[],
  habitatLabel?: (id: string) => string,
): WorldChunksResult {
  const half = content.standards.tile.size / 2;
  const baseDepth = content.standards.tile.baseDepth;
  const soloId = content.scene.meta.id || 'primary';
  const isMulti = resolvedTiles.some((t) => t.id.includes(':'));
  const byHabitat = new Map<string, WorldHabitatRuntime>();
  const chunks: WorldChunkRuntime[] = [];
  const propsByTile = new Map<string, PropView[]>();
  for (const p of props) {
    const list = propsByTile.get(p.tileId) ?? [];
    list.push(p);
    propsByTile.set(p.tileId, list);
  }
  const H = (id: string) => {
    let h = byHabitat.get(id);
    if (!h) {
      h = { id, label: habitatLabel?.(id) ?? id, sceneId: content.scene.sceneByHabitat?.[id] ?? id, tileIds: [], spawnTileIds: [], bounds: emptyBox(), fitPoints: [], center: [0, 0] };
      byHabitat.set(id, h);
    }
    return h;
  };
  for (let i = 0; i < resolvedTiles.length; i++) {
    const t = resolvedTiles[i];
    const tile = tiles[i];
    if (!tile) continue;
    const sep = t.id.indexOf(':');
    const habitatId = sep > 0 ? t.id.slice(0, sep) : soloId;
    const localId = sep > 0 ? t.id.slice(sep + 1) : t.id;
    const h = H(habitatId);
    h.tileIds.push(t.id);
    const [ox, oy, oz] = t.origin;
    const tileBounds = new THREE.Box3(new THREE.Vector3(ox - half, oy - baseDepth, oz - half), new THREE.Vector3(ox + half, oy + 0.5, oz + half));
    const chunkBounds = tileBounds.clone();
    const chunkFit: THREE.Vector3[] = corners(tileBounds);
    const own = propsByTile.get(t.id) ?? [];
    for (const p of own) {
      p.group.updateWorldMatrix(true, true);
      const box = new THREE.Box3().setFromObject(p.group, true);
      if (!box.isEmpty()) {
        chunkBounds.union(box);
        chunkFit.push(...corners(box));
      }
    }
    h.bounds.union(chunkBounds);
    h.fitPoints.push(...chunkFit);
    chunks.push({
      id: t.id, habitatId, tileId: t.id, localId, typeId: t.typeId, index: i, origin: [ox, oy, oz], level: t.level,
      bounds: chunkBounds, fitPoints: chunkFit, tile, props: own, waterCount: tile.water ? 1 : 0, visible: true,
    });
  }
  for (const cr of content.scene.creatures) {
    const sep = cr.spawnTile.indexOf(':');
    const habitatId = sep > 0 ? cr.spawnTile.slice(0, sep) : soloId;
    const h = byHabitat.get(habitatId);
    if (h) h.spawnTileIds.push(cr.id);
  }
  const habitats = [...byHabitat.values()];
  for (const h of habitats) {
    if (h.bounds.isEmpty()) h.bounds.set(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1, 1));
    h.center = [h.bounds.min.x + (h.bounds.max.x - h.bounds.min.x) / 2, h.bounds.min.z + (h.bounds.max.z - h.bounds.min.z) / 2];
  }
  const fitPoints = habitats.flatMap((h) => h.fitPoints);
  const defaultHabitatId = isMulti ? (content.scene.creatures[0]?.spawnTile.split(':')[0] || habitats[0]?.id || soloId) : soloId;
  return { habitats, chunks, fitPoints, defaultHabitatId, totalTiles: chunks.length, totalHabitatTiles: habitats.reduce((n, h) => n + h.tileIds.length, 0) };
}
