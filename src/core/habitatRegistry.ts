import { HABITAT_SCENES, parseSection } from './content.ts';
import type { Content, SceneT } from './schema.ts';
import { activateComposition } from './compositions.ts';

export type HabitatScenes = Readonly<Record<string, SceneT>>;

/** Load the same registered scene documents used by the desktop and Studio. */
export async function loadHabitatScenes(
  current: SceneT,
  fetcher: (url: string) => Promise<Response> = (url) => fetch(url, { cache: 'no-store' }),
): Promise<{ scenes: HabitatScenes; issues: string[] }> {
  const scenes: Record<string, SceneT> = {};
  const issues: string[] = [];
  await Promise.all(Object.entries(HABITAT_SCENES).map(async ([id, entry]) => {
    try {
      let scene: SceneT;
      if (current.meta.id === id) scene = current;
      else {
        const response = await fetcher('/content/' + entry.file);
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const parsed = parseSection('scene', await response.json());
        if (!parsed.ok) throw new Error(parsed.error);
        scene = parsed.value;
      }
      if (scene.meta.id !== id) throw new Error('scene ID is ' + scene.meta.id);
      scenes[id] = scene;
    } catch (error) {
      issues.push(id + ': ' + String(error));
    }
  }));
  return { scenes, issues: issues.sort() };
}

export function sceneForPreview(scenes: HabitatScenes, id: string, composition?: string): SceneT | undefined {
  const source = scenes[id];
  if (!source) return undefined;
  const scene = structuredClone(source);
  if (composition) activateComposition(scene, composition);
  return scene;
}

export function habitatPlacements(scenes: HabitatScenes, objects: Content['objects']['objects']) {
  const tiles = new Map<string, string[]>();
  const placedObjects = new Map<string, string[]>();
  const variants = new Map<string, string[]>();
  const parkedTiles = new Map<string, string[]>();
  const parkedObjects = new Map<string, string[]>();
  const parkedVariants = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, scene: string) => {
    const ids = map.get(key) ?? [];
    if (!ids.includes(scene)) ids.push(scene);
    map.set(key, ids);
  };
  const collect = (id: string, list: SceneT['tiles'], tileMap: Map<string, string[]>, objectMap: Map<string, string[]>, variantMap: Map<string, string[]>) => {
    for (const tile of list) {
      add(tileMap, tile.type, id);
      for (const fill of Object.values(tile.slots)) {
        add(objectMap, fill.object, id);
        const variant = fill.variant ?? objects[fill.object]?.defaultVariant;
        if (variant) add(variantMap, fill.object + ':' + variant, id);
      }
    }
  };
  for (const [id, scene] of Object.entries(scenes)) {
    collect(id, scene.tiles, tiles, placedObjects, variants);
    for (const [key, layout] of Object.entries(scene.compositions?.layouts ?? {})) {
      if (key === scene.compositions?.active) continue;
      if (layout.tiles) collect(id, layout.tiles, parkedTiles, parkedObjects, parkedVariants);
    }
  }
  for (const map of [tiles, placedObjects, variants, parkedTiles, parkedObjects, parkedVariants]) for (const ids of map.values()) ids.sort();
  return { tiles, objects: placedObjects, variants, parkedTiles, parkedObjects, parkedVariants };
}
