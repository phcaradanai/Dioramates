/** Shared authoring-time navigation and spatial evidence for habitat composition. */
import type { Content, SceneT } from '../core/schema.ts';
import { resolveTiles, resolveSlots } from '../core/tiles.ts';
import { buildPhysicalLayout } from '../core/physical.ts';
import { NavGrid, computePois } from '../core/nav.ts';
import { validateLayout } from '../core/placement.ts';

export interface HabitatPlacementAssessment {
  islands: number;
  isolatedCells: number;
  unreachable: string[];
  spatial: string[];
}

export function assessHabitatPlacement(content: Content, scene: SceneT): HabitatPlacementAssessment {
  const c = { ...content, scene };
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const nav = new NavGrid(c, tiles, slots, buildPhysicalLayout(c, tiles, slots));
  const components = nav.components();
  const { pois, issues: missing } = computePois(c, tiles, slots, nav);
  const unreachable = new Set(missing);
  for (const creature of scene.creatures) {
    const tile = tiles.find((t) => t.id === creature.spawnTile);
    const start = tile && nav.nearestWalkable(tile.origin[0], tile.origin[2], 2);
    if (!start) { unreachable.add('spawn:' + creature.id); continue; }
    const reachable = nav.reachable(start);
    for (const poi of pois) if (poi.cell && !reachable.has(poi.cell)) unreachable.add(poi.id);
  }
  const spatial = validateLayout(c).issues.map((i) => i.code + ':' + i.ref.tileId + '.' + (i.ref.slot ?? ''));
  return { islands: Math.max(0, components.length - 1), isolatedCells: components.slice(1).reduce((n, cells) => n + cells.length, 0),
    unreachable: [...unreachable].sort(), spatial: spatial.sort() };
}
