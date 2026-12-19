import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import materialLibrary from '../assets/creature/materials/a02-material-library.json';
import { assetBrief, buildCatalog, collectionTreeSources, rarityDisplay, sourceInventoryFrom } from '../src/studio/collection/catalog.ts';
import { loadContent } from './helpers.ts';
import { HABITAT_SCENES, parseSection } from '../src/core/content.ts';

describe('Studio collection catalog', () => {
  const content = loadContent();
  const scenes = Object.fromEntries(Object.entries(HABITAT_SCENES).map(([id, entry]) => {
    const result = parseSection('scene', JSON.parse(readFileSync('content/' + entry.file, 'utf8')));
    if (!result.ok) throw new Error(result.error);
    return [id, result.value];
  }));
  const catalog = buildCatalog(content, undefined, false, {}, scenes);
  const byKey = (key: string) => catalog.items.find((item) => item.key === key);

  it('reflects authored collection totals and capacities without completing planned targets', () => {
    expect(catalog.coverage.find((row) => row.label === 'Playable scenes')).toMatchObject({ actual: Object.keys(HABITAT_SCENES).length, target: Object.keys(HABITAT_SCENES).length });
    expect(catalog.coverage.find((row) => row.label === 'Collection themes')).toMatchObject({ actual: Object.keys(content.collection.habitats).length });
    expect(catalog.coverage.find((row) => row.label === 'Body families')).toMatchObject({ actual: 7, target: 7 });
    expect(catalog.coverage.find((row) => row.label === 'Skins')).toMatchObject({ actual: 8, target: 60 });
    expect(catalog.items.filter((item) => item.category === 'materials').map((item) => item.id).sort()).toEqual(Object.keys(content.materials.materials).sort());
    expect(catalog.coverage.find((row) => row.label === 'Unlocked land slots at full expansion')?.actual).toBe(36);
    expect(catalog.coverage.find((row) => row.label === 'Maximum active monsters at full land')?.actual).toBe(12); // floor(36 placed / 9) * 3
    expect(catalog.coverage.find((row) => row.label === 'Maximum active monsters at full land')?.note).toMatch(/placed tiles/);
    expect(byKey('capacity:1')?.facts).toEqual({ unlockedLandSlots: '18', slotsAdded: '9', cost: '350' });
    expect(catalog.items.filter((item) => item.category === 'habitat-themes' && item.status === 'Planned')).toHaveLength(16);
    expect(catalog.items.filter((item) => item.key.startsWith('body:') && item.status === 'Provisional')).toHaveLength(7);
    expect(catalog.items.filter((item) => item.key.startsWith('body:') && item.preview)).toHaveLength(7);
    expect(byKey('body:pipkin')).toMatchObject({ status: 'Provisional', preview: { kind: 'family', id: 'pipkin' } });
    expect(byKey('family-lineup:all')).toMatchObject({ category: 'bodies', status: 'Provisional', preview: { kind: 'family-lineup', id: 'all' } });
    expect(byKey('habitat:forest-glade')).toMatchObject({ status: 'Provisional', placement: 'Active', preview: { kind: 'habitat', id: 'forest-glade' } });
    expect(byKey('habitat-theme:park')?.status).toBe('Provisional');
    expect(byKey('habitat-theme:forest')?.requirements).toEqual([...new Set(content.collection.habitats.forest.tiles.map(({ tile }) => tile).filter(Boolean))].sort());
  });

  it('exposes only exact Curlet anatomy preview focuses while retaining unpreviewable authored options', () => {
    expect(byKey('body:curlet')?.preview).toMatchObject({ kind: 'creature', part: 'body' });
    expect(byKey('anatomy:curlet:eyes:glossy_pair')?.preview).toMatchObject({ part: 'eyes' });
    expect(byKey('anatomy:curlet:accessory:fern_curl')?.preview).toMatchObject({ part: 'curl' });
    expect(byKey('anatomy:pipkin:ears:tall_pair')?.preview).toBeUndefined();
    expect(byKey('anatomy:pipkin:ears:tall_pair')?.status).toBe('Provisional');
  });

  it('keeps each skin bound only to the registered creature variant and never invents planned bindings', () => {
    for (const [id, skin] of Object.entries(content.collection.skins)) {
      const item = byKey(`skin:${id}`)!;
      expect(item.rarity).toBe(skin.rarity);
      if (skin.status === 'planned') {
        expect(item.status).toBe('Planned');
        expect(item.preview).toBeUndefined();
        continue;
      }
      if (skin.binding && content.creature.variants[skin.binding.variant]) {
        expect(item.preview).toMatchObject({ kind: 'creature', id: skin.binding.species, variant: skin.binding.variant, skin: id });
      }
    }
  });

  it('does not infer missing assets from a partial or unavailable inventory', () => {
    expect(byKey('object:hybrid_tree_v1')?.status).toBe('Provisional');
    expect(catalog.items.some((item) => item.status === 'Missing')).toBe(false);
  });

  it('recognizes real public tree model files from supplied metadata without reading their contents', () => {
    const path = 'assets/environment/tree-lab/tree_v1.fidelity.glb';
    const size = statSync(`public/${path}`).size;
    const withManifest = buildCatalog(content, sourceInventoryFrom([{ path, kind: 'glb', size }])).items;
    const object = withManifest.find((item) => item.key === 'object:hybrid_tree_v1')!;
    const model = withManifest.find((item) => item.key === `model:${path}`)!;
    expect(object.status).toBe('Provisional');
    expect(model).toMatchObject({ id: path, facts: { size: `${size} bytes`, referenced: 'true' } });
  });

  it('preserves exact metadata-only source filenames and encodes spaces only in preview URLs', () => {
    const path = 'assets/models_mesh/trees/tree_pine _v1.glb';
    const size = statSync(path).size;
    const withSources = buildCatalog(content, sourceInventoryFrom([{ path, kind: 'glb', size }])).items;
    const model = withSources.find((item) => item.key === `model:${path}`)!;
    expect(model.id).toBe(path);
    expect(model.status).toBe('Provisional');
    expect(model.facts).toMatchObject({ kind: 'source', size: `${size} bytes` });
    expect(model.preview?.url).toBe('/assets/models_mesh/trees/tree_pine%20_v1.glb');
    expect(model.preview?.sourceBytes).toBe(size);
    expect(assetBrief(model)).toContain(`\`${path}\``);
  });

  it('registers all twenty source-to-runtime tree mappings once and preserves encoded original URLs', () => {
    expect(collectionTreeSources).toHaveLength(20);
    const rows = collectionTreeSources.flatMap((tree) => [
      { path: tree.file, kind: 'glb' as const, size: tree.bytes },
      { path: `assets/environment/tree-lab/tree_${tree.runtimeId}.runtime.glb`, kind: 'glb' as const, size: 1 },
    ]);
    const inventory = sourceInventoryFrom(rows);
    const { items } = buildCatalog(content, inventory, false, {
      v1: { bytes: 123, originalTriangles: 456, runtimeTriangles: 78, heightM: 3.6 },
    });
    const treeItems = items.filter((item) => /^object:hybrid_tree_[^:]+$/.test(item.key));
    expect(treeItems).toHaveLength(20);
    expect(new Set(treeItems.map((item) => item.id)).size).toBe(20);
    expect(new Set(treeItems.map((item) => item.source?.find((path) => path.startsWith('assets/models_mesh/trees/')))).size).toBe(20);
    for (const tree of collectionTreeSources) {
      const object = treeItems.find((item) => item.id === `hybrid_tree_${tree.runtimeId}`)!;
      expect(object.source).toContain(tree.file);
      expect(object.source).toContain(tree.reference);
      expect(object.preview).toMatchObject({ kind: 'object', id: `hybrid_tree_${tree.runtimeId}` });
      expect(object.reference).toBe(tree.reference);
      expect(object.tags).toContain(['v1', 'v2', 'v3', 'v4'].includes(tree.id) ? 'identity-verified' : 'identity-file-match');
      const model = items.find((item) => item.key === `model:${tree.file}`)!;
      expect(model.preview?.url).not.toContain(' ');
      if (tree.file.includes(' ')) expect(model.preview?.url).toContain('%20');
    }
    expect(treeItems.find((item) => item.id === 'hybrid_tree_v1')?.facts).toMatchObject({
      'Runtime bytes': '123', 'Source triangles': '456', 'Runtime triangles': '78', 'Metric height': '3.6 m',
    });
    expect(items.filter((item) => item.key === 'tree-group:all')).toHaveLength(1);
    expect(rarityDisplay(undefined)).toBe('Rarity not assigned');
  });

  it('derives all 60 native variants from families.json with only human-approved entries Ready', () => {
    const creatures = catalog.items.filter((item) => item.category === 'creatures');
    expect(creatures).toHaveLength(60);
    expect(new Set(creatures.map((item) => item.id)).size).toBe(60);
    expect(new Set(creatures.map((item) => item.key)).size).toBe(60);
    expect(creatures.filter((item) => item.status === 'Ready')).toHaveLength(52);
    expect(creatures.filter((item) => item.status === 'Provisional')).toHaveLength(8);
    expect(creatures.filter((item) => item.family === 'curlet' && item.status === 'Ready')).toHaveLength(10);
    expect(creatures.filter((item) => item.family === 'pipkin' && item.status === 'Ready')).toHaveLength(9);
    expect(creatures.filter((item) => item.family === 'puddlim' && item.status === 'Ready')).toHaveLength(9);
    expect(creatures.filter(item => item.family === 'nimbus' && item.status === 'Ready')).toHaveLength(8);
    expect(creatures.filter(item => item.family === 'cinderpuff' && item.status === 'Ready')).toHaveLength(8);
    expect(creatures.filter(item => item.family === 'noctule' && item.status === 'Ready')).toHaveLength(8);
    for (const [familyId, family] of Object.entries(content.families.families)) {
      const definedVariants = family.variants ?? {};
      const variants = creatures.filter((item) => item.family === familyId);
      expect(variants).toHaveLength(Object.keys(definedVariants).length);
      for (const [variantId, variant] of Object.entries(definedVariants)) {
        const item = byKey(`creature:${variantId}`)!;
        expect(item).toMatchObject({ id: variantId, name: variant.label, rarity: variant.rarity, status: variant.approval === 'approved' ? 'Ready' : 'Provisional', revision: variant.commit, runtimeGlb: variant.glb, preview: { kind: 'variant', id: familyId, variant: variantId } });
      }
    }
  });

  it('resolves every native runtime GLB, palette, material preset and reference image', () => {
    const creatures = catalog.items.filter((item) => item.category === 'creatures');
    for (const item of creatures) {
      expect(item.runtimeGlb, item.key).toBeTruthy();
      expect(statSync(`public/${item.runtimeGlb}`).isFile(), item.key).toBe(true);
      expect(item.palette?.length, item.key).toBeGreaterThan(0);
      for (const color of item.palette ?? []) expect(color, item.key).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.anatomy?.length, item.key).toBeGreaterThan(0);
      expect(item.materials?.length, item.key).toBeGreaterThan(0);
      for (const material of item.materials ?? []) expect(materialLibrary.presets[material as keyof typeof materialLibrary.presets], item.key).toBeDefined();
      expect(item.materialDefinitions?.[0]?.id, item.key).toBe(item.materials?.[0]);
      expect(item.referenceImage, item.key).toBeTruthy();
      expect(item.preview, item.key).toBeDefined();
    }
  });

  it('includes authored egg/capsule odds, palette colors, skin patterns, and Dewdrop rates', () => {
    expect(catalog.items.filter((item) => item.category === 'eggs').map((item) => item.id).sort()).toEqual(Object.keys(content.economy.eggs).sort());
    expect(catalog.items.filter((item) => item.category === 'capsules').map((item) => item.id).sort()).toEqual(Object.keys(content.collection.capsules).sort());
    expect(catalog.items.filter((item) => item.category === 'colors').map((item) => item.id).sort()).toEqual(Object.keys(content.palette.colors).sort());
    const patterns = new Set(Object.values(content.collection.bodies).flatMap((body) => body.anatomy.pattern ?? []));
    for (const skin of Object.values(content.collection.skins)) if (skin.presentation.pattern) patterns.add(skin.presentation.pattern);
    expect(catalog.items.filter((item) => item.category === 'patterns').map((item) => item.id).sort()).toEqual([...patterns].sort());
    const original = byKey('creature:CUR-001')!;
    expect(original.facts?.baseDewdropsPerMinute).toBe(String(content.creature.economy.basePointsPerMinute));
    expect(original.facts?.rarityAdjustedDewdropsPerMinute).toBe(String(content.creature.economy.basePointsPerMinute * content.economy.rarities[original.rarity!].pointsMultiplier));
    expect(assetBrief(original)).toContain(`- **ID:** \`${original.id}\``);
    expect(assetBrief(original)).toContain('- **Native palette:**');
  });

  it('retains nested object variant rarity and capsule reward bindings from their registries', () => {
    const [objectId, object] = Object.entries(content.objects.objects).find(([, object]) => Object.keys(object.variants).length > 1)!;
    const [variantId, variant] = Object.entries(object.variants).find(([, variant]) => variant.rarity)!;
    expect(byKey(`object:${objectId}:${variantId}`)).toMatchObject({ rarity: variant.rarity, preview: { kind: 'object', id: objectId, variant: variantId } });
    const reward = Object.entries(content.collection.objectRewards).find(([, reward]) => reward.object === objectId && reward.variant === variantId);
    if (reward) expect(byKey(`reward:object:${reward[0]}`)).toMatchObject({ rarity: reward[1].rarity, status: 'Provisional', requirements: [objectId, variantId] });
  });
});
