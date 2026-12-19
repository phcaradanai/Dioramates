import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_FILES, HABITAT_SCENES, DEFAULT_HABITAT, SECTION_KEYS, parseContent, parseSection, toFileJSON } from '../../src/core/content.ts';
import { activateComposition } from '../../src/core/compositions.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { habitatPlacements } from '../../src/core/habitatRegistry.ts';
import type { Content, SceneT } from '../../src/core/schema.ts';

const root = process.cwd();
const read = (file: string): unknown => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const issues: string[] = [];
const warnings: string[] = [];
const registry = read('content/registry.json') as { sections: Record<string, string | null> };
const sectionPaths = new Set<string>();
for (const [key, file] of Object.entries(registry.sections)) {
  if (key === 'scene') {
    if (file !== null) issues.push('The scene section must use the default habitat path');
    continue;
  }
  if (!file || path.isAbsolute(file) || file.split('/').includes('..')) {
    issues.push('Invalid section path: ' + key);
    continue;
  }
  if (sectionPaths.has(file)) issues.push('Duplicate section path: ' + file);
  sectionPaths.add(file);
}
const englishShell = read('locales/en-US/shell.json') as Record<string, string>;
const thaiShell = read('locales/th-TH/shell.json') as Record<string, string>;
const raw = Object.fromEntries(SECTION_KEYS.map((key) => [key, read('content/' + CONTENT_FILES[key])]));
const parsed = parseContent(raw);
if (!parsed.content) throw new Error(JSON.stringify(parsed.issues));
const content = parsed.content;
const scenes: Record<string, SceneT> = {};
const sceneFiles = new Set<string>();
if (!Object.hasOwn(HABITAT_SCENES, DEFAULT_HABITAT)) issues.push('Default habitat is not registered');
for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
  const nameKey = 'shell.habitat.' + id + '.name';
  if (englishShell[nameKey] !== entry.label || !thaiShell[nameKey]?.trim()) issues.push(id + ': missing or inconsistent localized name');
  if (path.isAbsolute(entry.file) || entry.file.split('/').includes('..')) issues.push(id + ': invalid scene path');
  if (sceneFiles.has(entry.file)) issues.push('Duplicate scene file: ' + entry.file);
  sceneFiles.add(entry.file);
  try {
    const result = parseSection('scene', read('content/' + entry.file));
    if (!result.ok) { issues.push(id + ': invalid scene'); continue; }
    if (result.value.meta.id !== id || result.value.label !== entry.label) issues.push(id + ': registry identity or label differs from scene');
    scenes[id] = result.value;
  } catch { issues.push(id + ': scene file missing or unreadable'); }
}
for (const name of fs.readdirSync('content/scenes').filter((file) => file.endsWith('.json'))) {
  if (!sceneFiles.has('scenes/' + name)) warnings.push('Unregistered scene file: ' + name);
}
for (const slot of content.environment.world.slots) if (!scenes[slot.scene]) issues.push('World slot references missing scene: ' + slot.scene);

const dependencies = new Map<string, Set<string>>();
const sources = new Map<string, Set<string>>();
const addSource = (file: string | undefined, owner: string) => {
  if (!file || !/^(assets|public\/assets)\//.test(file)) return;
  const key = file.replaceAll('\\', '/').replace(/^public\//, '');
  const owners = sources.get(key) ?? new Set<string>();
  owners.add(owner); sources.set(key, owners);
};
const add = (file: string | undefined, owner: string) => {
  if (!file) return;
  const key = file.replaceAll('\\', '/').replace(/^public\//, '').replace(/^\//, '');
  const owners = dependencies.get(key) ?? new Set<string>();
  owners.add(owner); dependencies.set(key, owners);
};
const objectPaths = (object: Content['objects']['objects'][string], id: string) => {
  add(object.model?.path, 'object:' + id);
  add(object.visual?.mesh, 'object:' + id);
  add(object.visual?.shadowMesh, 'object:' + id);
  add(object.visual?.recipe, 'object:' + id);
  for (const [variant, value] of Object.entries(object.variants)) add(value.model?.path, 'object:' + id + ':' + variant);
};
for (const [id, object] of Object.entries(content.objects.objects)) objectPaths(object, id);
for (const [id, family] of Object.entries(content.families.families)) {
  if (family.kind === 'glb') {
    add(family.model?.glb, 'family:' + id);
    addSource(family.model?.prep, 'family:' + id);
  }
  for (const [variant, value] of Object.entries(family.variants ?? {})) {
    const owner = 'creature:' + id + ':' + variant;
    add(value.glb, owner); addSource(value.sourceGlb, owner); addSource(value.sourceBlend, owner);
  }
}
// The procedural Curlet rig imports this asset through Vite rather than through a content model field.
add('assets/creature/curlet-hero.glb', 'runtime:src/render/creature.ts');
const trees = read('tools/trees/sources.json') as { runtimeId: string; file: string; reference: string }[];
for (const tree of trees) {
  addSource(tree.file, 'tree-source:' + tree.runtimeId);
  addSource(tree.reference, 'tree-reference:' + tree.runtimeId);
}
// Visual recipes own their atlas files, resolved relative to the recipe.
for (const [file, owners] of [...dependencies]) {
  if (!file.endsWith('/impostor.json')) continue;
  const disk = fs.existsSync(file) ? file : path.join('public', file);
  if (!fs.existsSync(disk)) continue;
  const recipe = read(disk) as { files?: Record<string, string> };
  for (const name of Object.values(recipe.files ?? {})) for (const owner of owners) add(path.posix.join(path.posix.dirname(file), name), owner);
}
const missing = [...dependencies.keys()].filter((file) => !fs.existsSync(file) && !fs.existsSync(path.join('public', file))).sort();
for (const file of missing) issues.push('Missing registered runtime dependency: ' + file);
for (const file of sources.keys()) if (!fs.existsSync(file) && !fs.existsSync(path.join('public', file)))
  issues.push('Missing registered source asset: ' + file);
const variantOwners = new Map<string, string>();
for (const [family, definition] of Object.entries(content.families.families)) {
  for (const variant of Object.keys(definition.variants ?? {})) {
    if (variantOwners.has(variant)) issues.push('Duplicate native variant ID: ' + variant);
    variantOwners.set(variant, family);
  }
}

const usedTiles = new Set<string>(), usedObjects = new Set<string>(), usedVariants = new Set<string>();
const habitatRows = [];
for (const [id, scene] of Object.entries(scenes)) {
  const layouts: Record<string, SceneT> = { [scene.compositions?.active ?? 'active']: scene };
  for (const key of Object.keys(scene.compositions?.layouts ?? {})) {
    if (key === scene.compositions?.active) continue;
    const copy = structuredClone(scene); activateComposition(copy, key); layouts[key] = copy;
  }
  const layoutRows = [];
  for (const [layout, candidate] of Object.entries(layouts)) {
    const resolved = resolveTiles({ ...content, scene: candidate });
    const slots = resolveSlots(content, resolved.tiles);
    for (const message of [...resolved.issues, ...slots.issues]) issues.push(id + '/' + layout + ': ' + message);
    for (const creature of candidate.creatures) {
      const family = content.families.families[creature.species];
      if (!family || (!family.variants?.[creature.variant] && !content.creature.variants[creature.variant]))
        issues.push(id + ': unknown creature ' + creature.species + '.' + creature.variant);
      if (!candidate.tiles.some((tile) => tile.id === creature.spawnTile)) issues.push(id + ': unknown spawn tile ' + creature.spawnTile);
    }
    layoutRows.push({ id: layout, tiles: candidate.tiles.length, objects: slots.slots.length,
      assignments: slots.slots.map(({ tileId, slotId, fill, variant }) => ({ tile: tileId, slot: slotId, object: fill.object, variant })) });
    if (layout === (scene.compositions?.active ?? 'active')) {
      for (const tile of candidate.tiles) usedTiles.add(tile.type);
      for (const slot of slots.slots) { usedObjects.add(slot.fill.object); usedVariants.add(slot.fill.object + ':' + slot.variant); }
      for (const tree of scene.treeSelection ?? []) {
        if (!slots.slots.some((slot) => slot.fill.object === tree.object)) warnings.push(id + ': tree selection not placed: ' + tree.object);
        const object = content.objects.objects[tree.object];
        if (!object || ![object.model?.path, object.visual?.mesh, object.visual?.shadowMesh].includes(tree.runtime))
          issues.push(id + ': tree runtime binding differs from object ' + tree.object);
        if (!trees.some((source) => source.file === tree.source)) issues.push(id + ': unknown tree source ' + tree.source);
      }
    }
  }
  habitatRows.push({ id, file: HABITAT_SCENES[id as keyof typeof HABITAT_SCENES].file, status: scene.meta.status,
    activeComposition: scene.compositions?.active ?? 'active', layouts: layoutRows,
    creatures: scene.creatures.map(({ species, variant, spawnTile }) => ({ species, variant, spawnTile })),
    trees: (scene.treeSelection ?? []).map(({ object, source, runtime, status }) => ({ object, source, runtime, status })) });
}
const diskAssets: string[] = [];
const assetExtension = /\.(glb|gltf|blend|fbx|obj|png|webp|jpg|jpeg|ktx2|bin)$/i;
function scan(dir: string) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (entry.isFile() && assetExtension.test(file)) diskAssets.push(file.replace(/^public\//, ''));
  }
}
for (const dir of ['assets', 'public/assets']) scan(dir);
// The lightweight checkout retains the local asset manifest for optional files that may not be restored.
const manifest = read('publishing/asset-manifest.json') as { assets: { path: string }[] };
for (const { path: file } of manifest.assets)
  if (/^(assets|public\/assets)\//.test(file) && assetExtension.test(file)) diskAssets.push(file.replace(/^public\//, ''));
// An absent direct binding does not establish that a source file may be deleted.
const sourceAssets = [...new Set(diskAssets)].filter((file) => sources.has(file) && !dependencies.has(file)).sort();
const unboundAssets = [...new Set(diskAssets)].filter((file) => !dependencies.has(file) && !sources.has(file)).sort();
const placements = habitatPlacements(scenes, content.objects.objects);
const objectRows = Object.entries(content.objects.objects).map(([id, object]) => ({
  id, category: object.category, status: object.status ?? content.objects.meta.status,
  placed: usedObjects.has(id), activeScenes: placements.objects.get(id) ?? [], parkedScenes: placements.parkedObjects.get(id) ?? [],
  variants: Object.keys(object.variants).map((variant) => ({ id: variant, placed: usedVariants.has(id + ':' + variant) })),
})).sort((a, b) => a.id.localeCompare(b.id));
const tileRows = Object.keys(content.tiles.types).sort().map((id) => ({ id, placed: usedTiles.has(id),
  activeScenes: placements.tiles.get(id) ?? [], parkedScenes: placements.parkedTiles.get(id) ?? [] }));
const familyRows = Object.entries(content.families.families).map(([id, family]) => ({
  id, kind: family.kind, variants: Object.entries(family.variants ?? {}).map(([variant, v]) => ({ id: variant, approval: v.approval, glb: v.glb })),
}));
const report = {
  counts: { registeredScenes: habitatRows.length, activeTiles: habitatRows.reduce((n, row) => n + row.layouts.find((layout) => layout.id === row.activeComposition)!.tiles, 0),
    tileTypes: tileRows.length, placedTileTypes: usedTiles.size, objects: objectRows.length, placedObjects: usedObjects.size,
    treeObjects: objectRows.filter((row) => row.category === 'tree').length, families: familyRows.length,
    nativeVariants: familyRows.reduce((n, row) => n + row.variants.length, 0), collectionThemes: Object.keys(content.collection.habitats).length,
    runtimeDependencies: dependencies.size, sourceAssetFiles: sourceAssets.length, unboundAssetFiles: unboundAssets.length },
  sections: SECTION_KEYS.map((key) => ({ id: key, file: CONTENT_FILES[key], status: content[key].meta.status, version: content[key].meta.version })),
  habitats: habitatRows, tiles: tileRows, objects: objectRows, families: familyRows,
  dependencies: [...dependencies].sort(([a], [b]) => a.localeCompare(b)).map(([file, owners]) => ({ file, owners: [...owners].sort() })),
  sourceAssets, assetsWithoutDirectBinding: unboundAssets, issues: issues.sort(), warnings: warnings.sort(),
};
const output = 'reports/production/project-sync/inventory.json';
const text = toFileJSON(report);
if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== text) issues.push('Generated inventory is stale');
} else {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, text);
}
console.log(JSON.stringify({ ...report.counts, issues, warnings }, null, 2));
if (issues.length) process.exitCode = 1;
