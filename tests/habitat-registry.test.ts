import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_HABITAT, HABITAT_SCENES, parseSection, sceneFileFor } from '../src/core/content.ts';
import { habitatPlacements, loadHabitatScenes, sceneForPreview } from '../src/core/habitatRegistry.ts';
import { loadContent } from './helpers.ts';

describe('shared habitat registry', () => {
  const content = loadContent();
  const readScene = (file: string) => JSON.parse(readFileSync('content/' + file, 'utf8'));

  it('resolves each registered identity and the default to the same scene file', () => {
    expect(sceneFileFor(undefined)).toBe(HABITAT_SCENES[DEFAULT_HABITAT as keyof typeof HABITAT_SCENES].file);
    expect(sceneFileFor('unknown')).toBe(sceneFileFor(undefined));
    const paths = new Set<string>();
    for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
      const scene = parseSection('scene', readScene(entry.file));
      expect(scene.ok, id).toBe(true);
      if (scene.ok) {
        expect(scene.value.meta.id).toBe(id);
        expect(scene.value.label).toBe(entry.label);
      }
      expect(sceneFileFor(id)).toBe(entry.file);
      expect(paths.has(entry.file)).toBe(false);
      paths.add(entry.file);
    }
  });

  it('loads all scenes through the shared paths and reports failed responses', async () => {
    const fetcher = async (url: string) => new Response(JSON.stringify(readScene(url.replace('/content/', ''))));
    const loaded = await loadHabitatScenes(content.scene, fetcher);
    expect(loaded.issues).toEqual([]);
    expect(Object.keys(loaded.scenes).sort()).toEqual(Object.keys(HABITAT_SCENES).sort());
    const failed = await loadHabitatScenes(content.scene, async () => new Response('', { status: 404 }));
    expect(Object.keys(failed.scenes)).toEqual([content.scene.meta.id]);
    expect(failed.issues).toHaveLength(Object.keys(HABITAT_SCENES).length - 1);
  });

  it('previews parked layouts without mutating the active scene', () => {
    const source = structuredClone(content.scene);
    const before = structuredClone(source);
    const key = Object.keys(source.compositions?.layouts ?? {}).find((id) => id !== source.compositions?.active)!;
    const preview = sceneForPreview({ [source.meta.id]: source }, source.meta.id, key)!;
    expect(preview.compositions?.active).toBe(key);
    expect(preview.tiles).toEqual(before.compositions?.layouts[key].tiles);
    expect(source).toEqual(before);
    expect(sceneForPreview({}, 'unknown')).toBeUndefined();
  });

  it('separates active and parked assignments and resolves default variants', () => {
    const scene = structuredClone(content.scene);
    const objectId = Object.keys(content.objects.objects)[0];
    const object = content.objects.objects[objectId];
    scene.tiles[0].slots = { c: { object: objectId } };
    const parkedId = Object.keys(content.objects.objects).find((id) => id !== objectId)!;
    const key = Object.keys(scene.compositions!.layouts).find((id) => id !== scene.compositions!.active)!;
    scene.compositions!.layouts[key].tiles = structuredClone(scene.tiles);
    scene.compositions!.layouts[key].tiles![0].slots = { c: { object: parkedId } };
    const result = habitatPlacements({ test: scene }, content.objects.objects);
    expect(result.objects.get(objectId)).toContain('test');
    expect(result.variants.get(objectId + ':' + object.defaultVariant)).toContain('test');
    expect(result.parkedObjects.get(parkedId)).toContain('test');
  });
});
