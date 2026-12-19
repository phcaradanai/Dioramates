/**
 * Persistent-world composition & capacity rules (Bible 16 Pillars 1–2, ADR 0038). Pure, Node-testable.
 *
 * A world is one `PocketWorld` built from a composed Scene. The solo game (one selected habitat) is a one-habitat
 * world; the World Scalability Lab composes the four registered production habitats into a 2×2 group inside the 6×6
 * tile world. Tiles keep their stable local ids inside their habitat and receive a `${habitatId}:${tileId}` world id.
 * Rendering chunks are derived from these tiles later; logical ownership (habitat, creature, surface, economy) is
 * independent from what the camera currently renders.
 */
import type { Content, SceneAtmosphereT, SceneT, TilePlacementT } from './schema.ts';

/** Local scene key for a tile, including repeated instances of a habitat in the Lab. */
export function owningHabitat(content: Content, id: string): string {
  return content.scene.meta.id === 'world-lab' && id.includes(':') ? id.split(':', 1)[0].split('#', 1)[0] : content.scene.meta.id;
}

export interface HabitatSlotDef {
  scene: string;
  origin: [number, number];
}

export interface WorldCapacity {
  maxHabitats: number;
  tilesPerHabitat: number;
  maxTiles: number;
  grid: [number, number];
}

export interface HabitatInput {
  id: string;
  label: string;
  sceneId: string;
  origin: [number, number];
  scene: SceneT;
}

export interface ComposedHabitat {
  id: string;
  label: string;
  sceneId: string;
  origin: [number, number];
  tileIds: string[];
  tiles: number;
  creatures: number;
}

export interface WorldComposeOptions {
  atmosphereFrom?: string | null;
  title?: string;
}

export interface WorldComposition {
  scene: SceneT;
  habitats: ComposedHabitat[];
  issues: string[];
  totalTiles: number;
}

/** Read the content-driven capacity + slot layout, with conservative defaults if an older content file lacks it. */
export function worldLayoutConfig(content: Pick<Content, 'environment'>): { capacity: WorldCapacity; slots: HabitatSlotDef[]; atmosphereFrom: string | null } {
  const w = (content.environment as unknown as { world?: { capacity?: WorldCapacity; slots?: HabitatSlotDef[]; atmosphereFrom?: string | null } }).world;
  return {
    capacity: w?.capacity ?? { maxHabitats: 4, tilesPerHabitat: 9, maxTiles: 36, grid: [6, 6] },
    slots: w?.slots ?? [],
    atmosphereFrom: w?.atmosphereFrom ?? null,
  };
}

/** Validate a world layout against the declared capacity. Returns human-readable issues (empty = valid). */
export function checkWorldCapacity(
  habitats: readonly Pick<HabitatInput, 'id' | 'origin' | 'scene'>[],
  capacity: WorldCapacity,
): string[] {
  const issues: string[] = [];
  if (habitats.length > capacity.maxHabitats) issues.push(`world has ${habitats.length} habitats; capacity is ${capacity.maxHabitats}`);
  const taken = new Map<string, string>();
  let total = 0;
  for (const h of habitats) {
    const tiles = h.scene.tiles;
    if (tiles.length !== capacity.tilesPerHabitat) issues.push(`habitat ${h.id}: ${tiles.length} tiles; standard is ${capacity.tilesPerHabitat}`);
    total += tiles.length;
    for (const t of tiles) {
      if (t.x < 0 || t.z < 0 || t.x > 2 || t.z > 2) issues.push(`habitat ${h.id}: tile ${t.id} local (${t.x},${t.z}) outside the 3×3 habitat grid`);
      const wx = h.origin[0] + t.x, wz = h.origin[1] + t.z;
      if (wx < 0 || wz < 0 || wx >= capacity.grid[0] || wz >= capacity.grid[1]) issues.push(`habitat ${h.id}: tile ${t.id} lands at (${wx},${wz}) outside the ${capacity.grid[0]}×${capacity.grid[1]} world grid`);
      const key = `${wx},${wz}`;
      if (taken.has(key)) issues.push(`world overlap at (${wx},${wz}): ${taken.get(key)} and ${h.id}:${t.id}`);
      else taken.set(key, `${h.id}:${t.id}`);
    }
  }
  if (total > capacity.maxTiles) issues.push(`world has ${total} tiles; capacity is ${capacity.maxTiles}`);
  return issues;
}

function mergeAtmosphere(habitats: readonly HabitatInput[], from: string | null | undefined): SceneAtmosphereT | undefined {
  if (!from) return undefined;
  return habitats.find((h) => h.sceneId === from || h.id === from)?.scene.atmosphere;
}

/**
 * Compose several registered habitat scenes into one persistent world Scene. The input content is never mutated;
 * the returned Content is a shallow clone with only `scene` replaced. Tile ids, creature ids and spawn tiles are
 * namespaced by habitat id so saving, POIs, nav, physics and ledger entries stay stable and collision-free.
 */
export function composeWorldContent(
  base: Content,
  habitats: readonly HabitatInput[],
  options: WorldComposeOptions = {},
): { content: Content; composition: WorldComposition } {
  const { capacity } = worldLayoutConfig(base);
  const issues = checkWorldCapacity(habitats, capacity);
  const waterByHabitat: NonNullable<SceneT['waterByHabitat']> = {};
  const tiles: TilePlacementT[] = [];
  const creatures: SceneT['creatures'] = [];
  const composed: ComposedHabitat[] = [];
  let butterflies = 0, fireflies = 0, birds = 0, clouds = 0, scatter = 0, seed = 7;
  // wildlife is summed per kind across member habitats; the renderer caps each kind, and absent everywhere means absent here
  const wildlifeSum = { dragonfly: 0, frog: 0, bee: 0 };
  let anyWildlife = false;
  for (const h of habitats) {
    const water = h.scene.atmosphere?.water;
    if (water && base.materials.gardens?.[h.sceneId]) waterByHabitat[h.sceneId] = water;
    const ids: string[] = [];
    for (const t of h.scene.tiles) {
      const id = `${h.id}:${t.id}`;
      ids.push(id);
      tiles.push({ ...t, id, x: h.origin[0] + t.x, z: h.origin[1] + t.z });
    }
    for (const c of h.scene.creatures) {
      creatures.push({ ...c, id: `${h.id}:${c.id}`, spawnTile: `${h.id}:${c.spawnTile}` });
    }
    butterflies += h.scene.ambient.butterflies;
    fireflies += h.scene.ambient.fireflies;
    birds += h.scene.ambient.birds;
    clouds += h.scene.ambient.clouds;
    if (h.scene.wildlife) {
      wildlifeSum.dragonfly += h.scene.wildlife.dragonfly ?? 0;
      wildlifeSum.frog += h.scene.wildlife.frog ?? 0;
      wildlifeSum.bee += h.scene.wildlife.bee ?? 0;
      anyWildlife = true;
    }
    scatter += h.scene.scatterDensity;
    seed += h.scene.seed;
    composed.push({ id: h.id, label: h.label, sceneId: h.sceneId, origin: [...h.origin] as [number, number], tileIds: ids, tiles: h.scene.tiles.length, creatures: h.scene.creatures.length });
  }
  const atmosphere = mergeAtmosphere(habitats, options.atmosphereFrom);
  const scene: SceneT = {
    meta: {
      ...base.scene.meta,
      id: 'world-lab',
      title: options.title ?? 'Connected world',
      version: base.scene.meta.version,
      status: base.scene.meta.status,
      notes: `Composed persistent world: ${habitats.map((h) => h.label || h.sceneId).join(' + ')}. One shared PocketWorld, one global season/weather, ${tiles.length} tiles, ${creatures.length} creatures. Provisional; technical evidence is not art approval.`,
    },
    label: options.title ?? 'Connected world',
    seed,
    tiles,
    creatures,
    ambient: { butterflies, fireflies, birds, clouds },
    ...(anyWildlife ? { wildlife: wildlifeSum } : {}),
    scatterDensity: habitats.length ? scatter / habitats.length : base.scene.scatterDensity,
    ...(atmosphere ? { atmosphere } : {}),
    sceneByHabitat: Object.fromEntries(composed.map(({ id, sceneId }) => [id, sceneId])),
    ...(Object.keys(waterByHabitat).length ? { waterByHabitat } : {}),
  } as SceneT;
  const composition: WorldComposition = { scene, habitats: composed, issues, totalTiles: tiles.length };
  return { content: { ...base, scene }, composition };
}

/**
 * Build the inputs for a connected-world fixture from a slot layout and a lookup of loaded scene documents.
 * Slots whose scene is absent are skipped (and reported). The Lab uses this with the four registered habitats.
 */
export function habitatsFromSlots(
  content: Pick<Content, 'environment'>,
  scenes: Readonly<Record<string, SceneT>>,
  wanted?: readonly string[],
): { habitats: HabitatInput[]; missing: string[] } {
  const { slots } = worldLayoutConfig(content);
  const habitats: HabitatInput[] = [];
  const missing: string[] = [];
  const seen = new Map<string, number>();
  for (const sceneId of wanted ?? slots.map((s) => s.scene)) {
    const slot = slots.find((s) => s.scene === sceneId);
    const scene = scenes[sceneId];
    if (!slot || !scene) { missing.push(sceneId); continue; }
    const n = (seen.get(sceneId) ?? 0) + 1;
    seen.set(sceneId, n);
    const id = n === 1 ? sceneId : `${sceneId}#${n}`;
    habitats.push({ id, label: scene.label ?? sceneId, sceneId, origin: slot.origin, scene });
  }
  return { habitats, missing };
}

/** Human-readable capacity report used by the Lab and evidence exports. */
export function worldCapacityReport(habitats: readonly Pick<ComposedHabitat, 'id' | 'label' | 'tileIds' | 'creatures' | 'origin'>[], capacity: WorldCapacity): {
  habitats: number; tiles: number; maxHabitats: number; maxTiles: number; grid: [number, number]; creatures: number;
} {
  return {
    habitats: habitats.length,
    tiles: habitats.reduce((n, h) => n + h.tileIds.length, 0),
    maxHabitats: capacity.maxHabitats,
    maxTiles: capacity.maxTiles,
    grid: capacity.grid,
    creatures: habitats.reduce((n, h) => n + h.creatures, 0),
  };
}
