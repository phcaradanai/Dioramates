import { describe, expect, it } from 'vitest';
import { activateComposition } from '../src/core/compositions.ts';
import { computePois, NavGrid, type NavCell, type Poi } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { checkConnections, resolveSlots, resolveTiles, type ResolvedTile } from '../src/core/tiles.ts';
import { SceneSchema, type Content, type SceneT } from '../src/core/schema.ts';
import { fresh } from './helpers.ts';

const REQUIRED = ['original', 'golden', 'symmetric', 'asymmetric'] as const;

interface SceneState {
  tiles: ResolvedTile[];
  byCoord: ReturnType<typeof resolveTiles>['byCoord'];
  slots: ReturnType<typeof resolveSlots>['slots'];
  layout: ReturnType<typeof buildPhysicalLayout>;
  nav: NavGrid;
  pois: Poi[];
  issues: string[];
}

function state(content: Content): SceneState {
  const resolved = resolveTiles(content);
  const slots = resolveSlots(content, resolved.tiles);
  const layout = buildPhysicalLayout(content, resolved.tiles, slots.slots);
  const nav = new NavGrid(content, resolved.tiles, slots.slots, layout);
  const { pois, issues } = computePois(content, resolved.tiles, slots.slots, nav);
  return {
    tiles: resolved.tiles, byCoord: resolved.byCoord, slots: slots.slots, layout, nav, pois,
    issues: [...resolved.issues, ...slots.issues, ...issues],
  };
}

/** World-space metric envelope of the placed tiles: the footprint every layout of one scene must keep. */
function footprint(content: Content, tiles: ResolvedTile[]) {
  const half = content.standards.tile.size / 2;
  const values = (pick: (t: ResolvedTile) => number) => tiles.map(pick);
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  return {
    minX: round(Math.min(...values((t) => t.origin[0] - half))),
    maxX: round(Math.max(...values((t) => t.origin[0] + half))),
    minZ: round(Math.min(...values((t) => t.origin[2] - half))),
    maxZ: round(Math.max(...values((t) => t.origin[2] + half))),
    count: tiles.length,
  };
}

function tilesFor(content: Content, id: string) {
  const bank = content.scene.compositions;
  if (!bank) return undefined;
  return id === bank.active ? content.scene.tiles : bank.layouts[id]?.tiles;
}

function cellOnTile(nav: NavGrid, tile: ResolvedTile, predicate: (cell: NavCell) => boolean = () => true): NavCell | undefined {
  let best: NavCell | undefined;
  let bestDistance = Infinity;
  for (const cell of nav.cells.values()) {
    if (!cell.walkable || cell.tileId !== tile.id || !predicate(cell)) continue;
    const distance = Math.hypot(cell.x - tile.origin[0], cell.z - tile.origin[2]);
    if (distance < bestDistance) { bestDistance = distance; best = cell; }
  }
  return best;
}

/** A meaningful walk: start on the log-rest tile (or the creature spawn tile) and finish on the pond bank. */
function route(content: Content, scene: SceneState): { start: NavCell; goal: NavCell; path: NavCell[] } | undefined {
  const spawnTileId = content.scene.creatures[0]?.spawnTile;
  const startTile = scene.tiles.find((tile) => tile.id === 'log_rest') ?? scene.tiles.find((tile) => tile.id === spawnTileId) ?? scene.tiles[0];
  if (!startTile) return undefined;
  const start = cellOnTile(scene.nav, startTile);
  if (!start) return undefined;
  const reachable = scene.nav.reachable(start);
  let goal: NavCell | undefined;
  const pond = scene.tiles.find((tile) => tile.id === 'pond');
  if (pond) {
    const bank = cellOnTile(scene.nav, pond, (cell) => cell !== start && reachable.has(cell));
    if (bank && scene.nav.findPath(start, bank)) goal = bank;
  }
  if (!goal) {
    const candidates = [...reachable].filter((cell) => cell.tileId !== start.tileId);
    candidates.sort((a, b) => Math.hypot(b.x - start.x, b.z - start.z) - Math.hypot(a.x - start.x, a.z - start.z));
    goal = candidates.find((cell) => scene.nav.findPath(start, cell));
  }
  if (!goal) return undefined;
  const path = scene.nav.findPath(start, goal);
  return path ? { start, goal, path } : undefined;
}

function problems(content: Content, scene: SceneState): string[] {
  const out: string[] = [];
  if (scene.issues.length) out.push(...scene.issues.map((issue) => `resolve: ${issue}`));
  const badEdges = checkConnections(content, scene.tiles, scene.byCoord).filter((edge) => !edge.ok);
  out.push(...badEdges.map((edge) => `edge ${edge.a}/${edge.b} ${edge.side}: ${edge.reason ?? 'mismatch'}`));
  const components = scene.nav.components();
  if (components.length !== 1) out.push(`${components.length} walkable components (need one connected route network)`);
  if (components[0] && components[0].length !== scene.nav.walkableCount()) out.push('not every walkable cell is in the main component');
  const waterCells = [...scene.nav.cells.values()].filter((cell) => cell.code === 'w');
  if (!waterCells.length) out.push('no water surface cells found');
  if (waterCells.some((cell) => cell.walkable)) out.push('a water cell is walkable');
  for (const cell of scene.nav.cells.values()) {
    if (!cell.walkable) continue;
    const surface = scene.layout.sample(cell.x, cell.z);
    if (!surface) out.push(`walkable cell ${cell.key} has no physical surface`);
    else if (surface.water) out.push(`walkable cell ${cell.key} is over water`);
  }
  const walk = route(content, scene);
  if (!walk) out.push('no meaningful log-rest/spawn to pond-bank walk');
  else {
    if (walk.start.tileId === walk.goal.tileId) out.push('start and goal are on the same tile');
    for (const cell of walk.path) {
      if (!cell.walkable) out.push(`route crosses blocked cell ${cell.key}`);
      if (scene.layout.sample(cell.x, cell.z)?.water) out.push(`route crosses water at ${cell.key}`);
    }
    const reachable = scene.nav.reachable(walk.start);
    for (const poi of scene.pois) {
      if (poi.cell && !reachable.has(poi.cell)) out.push(`POI ${poi.id} is not reachable from the start`);
    }
    if (!scene.pois.some((poi) => poi.kind === 'pond' && poi.cell)) out.push('no reachable pond-edge POI');
  }
  return out;
}

function cloneContent(content: Content): Content {
  return structuredClone(content);
}

/** Search a representative edit that keeps every composition invariant true. */
function findValidEdit(base: Content, edits: ((content: Content) => string | undefined)[]): { content: Content; detail: string } | undefined {
  for (const edit of edits) {
    const content = cloneContent(base);
    const detail = edit(content);
    if (!detail) continue;
    if (problems(content, state(content)).length === 0) return { content, detail };
  }
  return undefined;
}

const base = fresh();
const bank = base.scene.compositions;
const ids = bank ? Object.keys(bank.layouts) : [];
const baseline = footprint(base, state(base).tiles);

describe('canonical composition layouts', () => {
  it('ships the four reviewed layouts and keeps the active buffer on scene.tiles', () => {
    expect(bank, 'content/scenes/forest-glade.json needs scene.compositions').toBeDefined();
    expect(ids).toEqual(expect.arrayContaining([...REQUIRED]));
    for (const id of ids) {
      const layout = bank!.layouts[id];
      expect(layout.label.length, id).toBeGreaterThan(0);
      expect(layout.story.length, id).toBeGreaterThan(0);
      expect(['thirds', 'golden', 'symmetric']).toContain(layout.guide);
      expect(typeof layout.focus.tile, id).toBe('string');
      if (id === bank!.active) expect(layout.tiles, `${id} is active; its tiles live in scene.tiles`).toBeUndefined();
      else expect(layout.tiles, `${id} is parked; it needs its own tiles`).toBeDefined();
    }
  });

  for (const id of ids) {
    it(`${id}: activation keeps the metric footprint, connected navigation, dry routes and reachable POIs`, () => {
      const content = fresh();
      const expected = structuredClone(tilesFor(content, id));
      expect(expected, `layout ${id} has no tiles`).toBeDefined();
      activateComposition(content.scene, id);
      expect(content.scene.compositions!.active).toBe(id);
      expect(content.scene.tiles).toEqual(expected);
      expect(SceneSchema.safeParse(content.scene).success, `activated scene ${id} is invalid`).toBe(true);
      expect(footprint(content, state(content).tiles)).toEqual(baseline);
      const scene = state(content);
      expect(problems(content, scene)).toEqual([]);
      expect(scene.nav.walkableCount()).toBeGreaterThan(20);
    });
  }

  it('roundtrips an edited active snapshot through another layout and back', () => {
    const content = fresh();
    const composition = content.scene.compositions!;
    const active = composition.active;
    const other = ids.find((id) => id !== active);
    expect(other).toBeDefined();
    const parkedBefore = structuredClone(composition.layouts[other!].tiles);
    const edited = structuredClone(content.scene.tiles);
    const tile = edited.find((item) => Object.keys(item.slots).length > 0);
    expect(tile).toBeDefined();
    const [slotId, fill] = Object.entries(tile!.slots)[0];
    fill.rot = (fill.rot ?? 0) + 17;
    fill.offset = [0.07, -0.05];
    tile!.slots[slotId] = fill;
    content.scene.tiles = edited;

    activateComposition(content.scene, other!);
    expect(content.scene.compositions!.active).toBe(other);
    expect(content.scene.compositions!.layouts[active].tiles).toEqual(edited);
    expect(content.scene.compositions!.layouts[other!].tiles).toBeUndefined();

    const snapshot = JSON.parse(JSON.stringify(content.scene)) as SceneT;
    content.scene = snapshot;
    activateComposition(content.scene, active);
    expect(content.scene.compositions!.active).toBe(active);
    expect(content.scene.tiles).toEqual(edited);
    expect(content.scene.compositions!.layouts[other!].tiles).toEqual(parkedBefore);

    // The edited candidate is still a valid, walkable scene.
    expect(SceneSchema.safeParse(content.scene).success).toBe(true);
    expect(problems(content, state(content))).toEqual([]);
  });

  it('accepts a representative valid rotation and keeps the footprint', () => {
    const before = footprint(base, state(base).tiles);
    const edits: ((content: Content) => string | undefined)[] = [];
    for (const tile of base.scene.tiles) {
      for (const delta of [1, 2, 3]) {
        edits.push((content) => {
          const target = content.scene.tiles.find((item) => item.id === tile.id)!;
          target.rot = (target.rot + delta) % 4;
          return `${tile.id} rot +${delta}`;
        });
      }
    }
    const found = findValidEdit(base, edits);
    expect(found, 'no single tile rotation keeps the composition valid').toBeDefined();
    expect(found!.detail).toMatch(/rot \+[123]/);
    expect(footprint(found!.content, state(found!.content).tiles)).toEqual(before);
    expect(problems(found!.content, state(found!.content))).toEqual([]);

    // It survives the same park/restore path as a reviewed layout.
    const composition = found!.content.scene.compositions!;
    const active = composition.active;
    const other = ids.find((id) => id !== active)!;
    const rotated = structuredClone(found!.content.scene.tiles);
    activateComposition(found!.content.scene, other);
    activateComposition(found!.content.scene, active);
    expect(found!.content.scene.tiles).toEqual(rotated);
  });

  it('accepts a representative valid rearrangement and keeps the footprint', () => {
    const before = footprint(base, state(base).tiles);
    const pairs: [number, number][] = [];
    for (let i = 0; i < base.scene.tiles.length; i++) {
      for (let j = i + 1; j < base.scene.tiles.length; j++) {
        const a = base.scene.tiles[i], b = base.scene.tiles[j];
        if (a.type === b.type && a.rot === b.rot && a.level === b.level) pairs.push([i, j]);
      }
    }
    expect(pairs.length, 'no same-type/direction tiles available to swap').toBeGreaterThan(0);
    const edits = pairs.map(([i, j]) => (content: Content) => {
      const a = content.scene.tiles[i], b = content.scene.tiles[j];
      [a.x, b.x] = [b.x, a.x];
      [a.z, b.z] = [b.z, a.z];
      return `swap ${a.id}/${b.id}`;
    });
    const found = findValidEdit(base, edits);
    expect(found, 'no tile rearrangement keeps the composition valid').toBeDefined();
    expect(found!.detail).toMatch(/^swap /);
    expect(footprint(found!.content, state(found!.content).tiles)).toEqual(before);
    expect(problems(found!.content, state(found!.content))).toEqual([]);
  });
});

describe('the Secret Garden (P02), parked byte-identical while the V01 creature-first layout is on stage', () => {
  // The owner-curated P02 spec stays protected: activate the parked layout and assert every original number.
  const secret = fresh();
  activateComposition(secret.scene, 'secret-garden');
  const garden = state(secret);

  it('is parked, not deleted, and the V01 creature-first layout is the active default', () => {
    expect(base.scene.compositions!.active).toBe('v01-creature-first');
    expect(base.scene.compositions!.layouts['secret-garden'].tiles).toBeDefined();
    expect(secret.scene.compositions!.active).toBe('secret-garden');
  });

  it('plants one full-size landmark tree at the focus slot', () => {
    const trees = garden.slots.filter((slot) => base.objects.objects[slot.fill.object].category === 'tree');
    expect(trees).toHaveLength(1);
    const tree = trees[0]!;
    expect(tree.fill.object).toBe('hybrid_tree_v3');
    expect(tree.tileId).toBe('sakura');
    expect(tree.slotId).toBe('c');
    expect(tree.pos[0]).toBeCloseTo(0.2, 6);
    expect(tree.pos[2]).toBeCloseTo(1.7, 6);
    expect(tree.scale).toBe(1); // fidelity mesh, no rescale
    expect(base.objects.objects.hybrid_tree_v3.height * tree.scale).toBeCloseTo(3.4, 1);
    expect(garden.layout.colliders.some((collider) => collider.id === 'sakura.c')).toBe(true);
    expect(garden.slots.some((slot) => slot.fill.object === 'tree_pine')).toBe(false);
  });

  it('keeps the reachable rest shelter on the log, never on the tree root', () => {
    const log = garden.slots.find((slot) => slot.tileId === 'sakura' && slot.slotId === 's')!;
    expect(log).toBeDefined();
    expect(log.fill.object).toBe('log_mossy');
    expect(log.pos[0]).toBeCloseTo(0.1, 6);
    expect(log.pos[2]).toBeCloseTo(2.6, 6);
    const rest = garden.pois.find((poi) => poi.id === 'sakura.s.rest_front');
    expect(rest).toBeDefined();
    expect(rest!.cell, 'the log rest anchor must own a nav cell').toBeDefined();
    expect(rest!.cell!.walkable).toBe(true);
    expect(rest!.cell!.tileId).toBe('mound');
    expect(rest!.cell!.y).toBeCloseTo(base.standards.tile.levelHeight, 5);
    const start = cellOnTile(garden.nav, garden.tiles.find((tile) => tile.id === 'log_rest')!);
    expect(start, 'the creature spawn tile has no walkable cell').toBeDefined();
    expect(garden.nav.reachable(start!).has(rest!.cell!), 'the rest shelter is not reachable from the spawn tile').toBe(true);
  });

  it('connects the spawn, meadow flowers and dry pond bank', () => {
    const walk = route(base, garden);
    expect(walk?.goal.tileId).toBe('pond');
    const flowers = garden.pois.find((poi) => poi.id === 'path_east.s.observe');
    expect(flowers?.objectId).toBe('flower_patch');
    expect(flowers?.cell).toBeDefined();
    expect(garden.nav.reachable(walk!.start).has(flowers!.cell!)).toBe(true);
  });

  it('floats the lily inside the water and leaves both shores walkable', () => {
    const lily = garden.slots.find((slot) => slot.tileId === 'pond' && slot.fill.object === 'lily_pads')!;
    expect(lily).toBeDefined();
    expect(Math.abs(lily.pos[0] - 4)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(lily.pos[2] - 2)).toBeLessThanOrEqual(0.5);
    const pondCells = [...garden.nav.cells.values()].filter((cell) => cell.tileId === 'pond' && cell.walkable);
    expect(pondCells.some((cell) => cell.z > 2.5), 'the near bank must stay open').toBe(true);
    expect(pondCells.some((cell) => cell.x < 3.5), 'the west bank must stay open').toBe(true);
  });

  it('keeps an open step between the spawn and the raised mound', () => {
    const hasStep = [...garden.nav.cells.values()].some((cell) =>
      cell.walkable && cell.tileId === 'log_rest' &&
      garden.nav.neighbors(cell).some(({ cell: neighbor }) =>
        neighbor.tileId === 'mound' && neighbor.y - cell.y === base.standards.tile.levelHeight,
      ),
    );
    expect(hasStep).toBe(true);
  });
});

describe('the V01 creature-first layout', () => {
  const v01 = state(base);
  const secret = fresh();
  activateComposition(secret.scene, 'secret-garden');
  const garden = state(secret);

  it('seats the owner sakura on the back tile at 3.1 to 4.0 m, uniform scale, so it frames the garden instead of covering it', () => {
    const trees = v01.slots.filter((slot) => base.objects.objects[slot.fill.object].category === 'tree');
    expect(trees).toHaveLength(1);
    const tree = trees[0]!;
    expect(tree.fill.object).toBe('hybrid_tree_v3');
    expect(tree.tileId).toBe('meadow_west');
    expect(tree.slotId).toBe('c');
    const height = base.objects.objects.hybrid_tree_v3.height * tree.scale;
    expect(height).toBeGreaterThanOrEqual(3.1);
    expect(height).toBeLessThanOrEqual(4.0);
    expect(base.objects.objects.hybrid_tree_v3.height).toBeCloseTo(3.4, 1);
    expect(v01.layout.colliders.some((collider) => collider.id === 'meadow_west.c')).toBe(true);
  });

  it('only thins repeated decoration and re-seats the one owner tree: nothing else was added, moved or replaced', () => {
    const key = (s: SceneState['slots'][number]) => `${s.tileId}.${s.slotId}.${s.fill.object}`;
    const before = new Set(garden.slots.map(key));
    // the single deliberate move: the owner sakura goes from the front sakura tile to the back meadow tile
    for (const slot of v01.slots) {
      if (slot.fill.object === 'hybrid_tree_v3') continue;
      expect(before.has(key(slot)), key(slot)).toBe(true);
    }
    expect(v01.slots.length).toBeLessThan(garden.slots.length);
    expect(v01.slots.filter((s) => s.fill.object === 'mushroom_cluster').length).toBe(1);
  });

  it('keeps connected navigation, the spawn tile and the rest shelter reachable', () => {
    expect(problems(base, v01)).toEqual([]);
    const start = cellOnTile(v01.nav, v01.tiles.find((tile) => tile.id === 'log_rest')!);
    expect(start).toBeDefined();
    const rest = v01.pois.find((poi) => poi.id === 'sakura.s.rest_front');
    expect(rest?.cell).toBeDefined();
    expect(v01.nav.reachable(start!).has(rest!.cell!)).toBe(true);
  });
});
