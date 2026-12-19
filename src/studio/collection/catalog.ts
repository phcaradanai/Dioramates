import type { Content } from '../../core/schema.ts';
import { HABITAT_SCENES } from '../../core/content.ts';
import { habitatPlacements, type HabitatScenes } from '../../core/habitatRegistry.ts';
import materialLibrary from '../../../assets/creature/materials/a02-material-library.json';
import treeSources from '../../../tools/trees/sources.json';
import type { SourceAssetRecord } from './sourceInventory.ts';
import { creatureReferenceAssets, treeReferenceAssets } from './referenceAssets.ts';

export const collectionTreeSources = treeSources;

export type PreviewSpec = {
  kind: 'creature' | 'variant' | 'family' | 'family-lineup' | 'habitat' | 'tile' | 'object' | 'model' | 'tree-group' | 'animation' | 'effect';
  id: string;
  variant?: string;
  skin?: string;
  part?: string;
  url?: string;
  sourceBytes?: number;
  composition?: string;
  /** Freeze the desktop camera and lighting for the recorded comparison. */
  cameraStudy?: boolean;
};

export type MaterialDefinition = { id: string; label: string; gltfParity?: string; runtimeHandoff?: string };

export type CollectionItem = {
  key: string;
  id: string;
  name: string;
  category: string;
  tags: string[];
  placement?: 'Active' | 'Parked' | 'Unused' | 'Unknown';
  approval?: 'approved' | 'candidate' | 'provisional' | 'deprecated' | 'rejected';
  rarity?: string;
  theme?: string;
  body?: string;
  family?: string;
  bodyForm?: string;
  palette?: string[];
  anatomy?: string[];
  revision?: string;
  runtimeGlb?: string;
  materialDefinitions?: MaterialDefinition[];
  referenceImage?: string;
  compatibility?: string[];
  status: 'Ready' | 'Provisional' | 'Placeholder' | 'Planned' | 'Missing' | 'Unregistered' | 'Deprecated' | 'Rejected';
  runtime: string;
  description?: string;
  source?: string[];
  models?: string[];
  materials?: string[];
  requirements?: string[];
  limitations?: string[];
  facts?: Record<string, string>;
  preview?: PreviewSpec;
  alternatePreviews?: { label: string; preview: PreviewSpec }[];
  swatches?: string[];
  reference?: string;
};

export type CoverageRow = { label: string; actual: number; target?: number; note?: string };
export const rarityDisplay = (rarity: string | undefined) => rarity ?? 'Rarity not assigned';
export const categories: readonly [string, string][] = [
  ['habitats', 'Playable scenes'], ['habitat-themes', 'Collection themes'], ['bodies', 'Body families'], ['anatomy', 'Anatomy options'], ['creatures', 'Creatures'], ['skins', 'Skins'],
  ['tiles', 'Tiles'], ['objects', 'Objects'], ['vegetation', 'Vegetation'], ['unregistered', 'Unregistered assets'], ['rewards', 'Rewards'], ['capsules', 'Capsules'],
  ['eggs', 'Eggs'], ['materials', 'Materials'], ['colors', 'Colors'], ['patterns', 'Patterns'],
  ['behaviors', 'Behaviors'], ['animations', 'Animations'], ['effects', 'Effects'],
  ['models', 'Model assets'], ['capacities', 'Capacities'],
];

/** Only the small runtime hero model enters the Vite URL graph. Large source binaries come from the read-only metadata API. */
type AssetUrlLoader = () => Promise<string>;
type SourceAssetMetadata = { kind: string; size: number };
export type SourceInventory = Readonly<Record<string, AssetUrlLoader | true | SourceAssetMetadata>>;
const runtimeModelAssets = import.meta.glob('../../../assets/creature/curlet-hero.glb', { query: '?url', import: 'default' }) as Readonly<Record<string, AssetUrlLoader>>;
type AppearanceRecipe = { boardId?: string; recipeId?: string; revision?: string; humanVisualApproval?: string; frozenCommit?: string; palette?: string[]; parts?: Record<string, string | null>; materialPreset?: string };
const appearanceRecipeAssets = import.meta.glob('../../../assets/creature/appearance-recipes/*/*.json', { eager: true, import: 'default' }) as Readonly<Record<string, AppearanceRecipe>>;
const materialPresets = materialLibrary.presets as Readonly<Record<string, { label?: string; gltfParity?: string; runtimeHandoff?: string }>>;
/** Appearance recipes are source material beside each runtime variant; they enrich the registry entry, never add one. */
const recipeRows = new Map<string, { recipe: AppearanceRecipe; path: string }[]>();
for (const [path, recipe] of Object.entries(appearanceRecipeAssets)) {
  const file = path.split('/').at(-1)?.replace(/\.json$/i, '') ?? path;
  if (!recipe || file === 'index') continue;
  const id = recipe.boardId ?? file.replace(/-q\d+$/i, '');
  const rows = recipeRows.get(id) ?? [];
  rows.push({ recipe, path: path.replace(/^\.\.\/\.\.\/\.\.\//, '').replaceAll('\\', '/') });
  recipeRows.set(id, rows);
}
function recipeForVariant(id: string, variant: { approval: 'approved' | 'provisional'; commit?: string }) {
  const rows = recipeRows.get(id) ?? [];
  if (!rows.length) return undefined;
  if (variant.commit) {
    const exact = rows.find(({ recipe }) => recipe.frozenCommit === variant.commit);
    if (exact) return exact;
  }
  const q4 = rows.find(({ recipe }) => recipe.revision === 'q4' || recipe.recipeId?.endsWith('-q4'));
  if (variant.approval === 'approved' && q4) return q4;
  return rows.find(({ recipe }) => recipe.revision !== 'q4' && !recipe.recipeId?.endsWith('-q4')) ?? rows[0];
}
function creatureReferenceEntry(familyId: string) {
  return Object.entries(creatureReferenceAssets).find(([path]) =>
    path.split('/').slice(0, -1).some((segment) => segment.toLocaleLowerCase() === familyId.toLocaleLowerCase()),
  );
}
function materialDefinition(id: string | undefined): MaterialDefinition[] {
  if (!id || !materialPresets[id]) return [];
  const preset = materialPresets[id];
  return [{ id, label: preset.label ?? id.replaceAll('_', ' '), ...(preset.gltfParity ? { gltfParity: preset.gltfParity } : {}), ...(preset.runtimeHandoff ? { runtimeHandoff: preset.runtimeHandoff } : {}) }];
}
export function treeReferenceUrl(path: string): string | undefined {
  const suffix = `/${path.split('/').at(-1)}`;
  const entry = Object.entries(treeReferenceAssets).find(([key]) => key.endsWith(suffix));
  return entry?.[1];
}
export function sourceInventoryFrom(records: readonly SourceAssetRecord[]): SourceInventory {
  const inventory = new Map<string, AssetUrlLoader | SourceAssetMetadata>();
  for (const [path, loader] of Object.entries(runtimeModelAssets)) inventory.set(cleanAssetPath(path).replaceAll('\\', '/'), loader);
  for (const record of records) inventory.set(record.path.replaceAll('\\', '/'), { kind: record.kind, size: record.size });
  return Object.fromEntries(inventory);
}

const displayStatus = (status: string | undefined): CollectionItem['status'] => {
  if (status === 'playable' || status === 'approved') return 'Ready';
  if (status === 'provisional' || status === 'candidate') return 'Provisional';
  if (status === 'deprecated') return 'Deprecated';
  if (status === 'rejected') return 'Rejected';
  if (status === 'planned') return 'Planned';
  return 'Unregistered';
};
const entries = <T>(record: Record<string, T> | undefined): [string, T][] => Object.entries(record ?? {});
const sorted = (values: string[]) => [...new Set(values)].sort();
const cleanAssetPath = (path: string) => path.replace(/^\.\.\/\.\.\/\.\.\//, '');

function modelAsset(path: string, inventory: SourceInventory): boolean {
  const normalized = cleanAssetPath(path).replaceAll('\\', '/');
  return Object.keys(inventory).some((key) => cleanAssetPath(key).replaceAll('\\', '/') === normalized);
}

export type TreePrepFacts = Record<string, { bytes?: number; trisAfter?: number; height?: number; originalBytes?: number; originalTriangles?: number; runtimeTriangles?: number; heightM?: number }>;

export function buildCatalog(content: Content, inventory: SourceInventory = runtimeModelAssets, inventoryComplete = false, treePrep: TreePrepFacts = {}, scenes: HabitatScenes = { [content.scene.meta.id]: content.scene }): { items: CollectionItem[]; coverage: CoverageRow[] } {
  const items: CollectionItem[] = [];
  const coll = content.collection;
  const materialIds = Object.keys(content.materials.materials);
  const objectIds = Object.keys(content.objects.objects);
  const tileIds = Object.keys(content.tiles.types);
  const placements = habitatPlacements(scenes, content.objects.objects);
  const complete = Object.keys(scenes).length === Object.keys(HABITAT_SCENES).length;
  const placement = (ids: string[] | undefined, parked?: string[]): CollectionItem['placement'] => ids?.length ? 'Active' : parked?.length ? 'Parked' : complete ? 'Unused' : 'Unknown';
  for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
    const scene = scenes[id];
    const layouts = scene?.compositions ? Object.entries(scene.compositions.layouts).filter(([key]) => key !== scene.compositions!.active) : [];
    const slots = scene?.tiles.flatMap((tile) => Object.values(tile.slots)) ?? [];
    items.push({ key: 'habitat:' + id, id, name: scene?.label ?? entry.label, category: 'habitats', tags: ['habitat', 'runtime-scene'],
      status: scene ? displayStatus(scene.meta.status) : 'Missing', approval: scene?.meta.status, placement: 'Active',
      runtime: 'Registered desktop scene and Studio composition', source: ['content/' + entry.file],
      facts: scene ? { 'Placed tiles': String(scene.tiles.length), 'Placed objects': String(slots.length), 'Authored creatures': String(scene.creatures.length),
        'Active composition': scene.compositions?.active ?? 'single layout', 'Tree selections': scene.treeSelection?.map((tree) => tree.object).join(', ') || 'none',
        'Object assignments': [...new Set(slots.map((slot) => slot.object))].sort().join(', ') } : {},
      preview: scene ? { kind: 'habitat', id } : undefined,
      alternatePreviews: layouts.map(([key, layout]) => ({ label: layout.label ?? key, preview: { kind: 'habitat', id, composition: key } })),
    });
  }

  for (const [id, habitat] of entries(coll.habitats)) {
    const bound = habitat.tiles.map((tile) => tile.tile).filter((x): x is string => Boolean(x));
    const missing = habitat.tiles.filter((tile) => !tile.tile || !content.tiles.types[tile.tile]);
    items.push({ key: `habitat-theme:${id}`, id, name: habitat.label, category: 'habitat-themes', tags: ['collection-theme', habitat.status], rarity: habitat.rarity, theme: habitat.theme,
      status: habitat.status === 'planned' ? 'Planned' : missing.length ? 'Missing' : displayStatus(habitat.status), runtime: habitat.status === 'playable' ? 'Bound to runtime tile registry' : habitat.status === 'provisional' ? 'Bound concept; not represented as playable runtime content' : 'Unbound design only; never acquirable',
      description: habitat.atmosphere, source: ['content/collection.json'], models: [], materials: sorted(habitat.materials), requirements: sorted(bound), limitations: missing.length ? [`${missing.length} of 9 logical tile slots have no registered tile binding`] : undefined,
      facts: { 'Logical tiles': String(habitat.tiles.length), 'Bound tiles': String(bound.length), 'Missing tile bindings': String(missing.length), 'Environment': habitat.environment, bindings: habitat.tiles.map((tile) => `${tile.label}→${tile.tile ?? 'unbound'}`).join('; ') } });
  }

  const creature = content.creature;
  for (const [familyId, family] of entries(content.families.families)) {
    const body = coll.bodies[familyId];
    const familyLabel = body?.label ?? family.label;
    const reference = creatureReferenceEntry(familyId);
    const referencePath = reference?.[0].replace(/^\.\.\/\.\.\/\.\.\//, '').replaceAll('\\', '/');
    const rigFeatures = (family.parts ?? []).map((part) => `${part.kind}:${part.node}`);
    for (const [variantId, variant] of entries(family.variants)) {
      const recipeRow = recipeForVariant(variantId, variant);
      const recipe = recipeRow?.recipe;
      const palette = (recipe?.palette ?? []).filter((color): color is string => Boolean(color));
      const authoredFeatures = Object.entries(recipe?.parts ?? {}).filter(([, value]) => Boolean(value)).map(([part, value]) => `${part}:${value}`);
      const anatomy = sorted([...authoredFeatures, ...rigFeatures]);
      const clips = family.preview ? sorted(Object.values(family.preview).filter((clip) => Boolean(content.animation.clips[clip]))) : [];
      const approvalRegistry = variant.approval === 'approved' && (familyId === 'curlet' || familyId === 'pipkin' || familyId === 'puddlim' || familyId === 'cinderpuff' || familyId === 'nimbus' || familyId === 'noctule')
        ? `reports/art-production/${familyId}-q4-approval-registry.json`
        : undefined;
      const approved = variant.approval === 'approved';
      items.push({
        key: `creature:${variantId}`,
        id: variantId,
        name: variant.label,
        category: 'creatures',
        tags: ['creature', 'native-variant', familyId, variant.approval, variant.rarity],
        rarity: variant.rarity,
        family: familyId,
        body: familyLabel,
        bodyForm: `${familyLabel} · ${family.locomotion}`,
        palette,
        anatomy,
        revision: variant.commit,
        runtimeGlb: variant.glb,
        materialDefinitions: materialDefinition(variant.materialPreset),
        referenceImage: reference?.[1],
        status: approved ? 'Ready' : 'Provisional', approval: variant.approval,
        runtime: approved
          ? `Human-approved runtime GLB; loads ${variant.glb} as the collectible appearance`
          : `Provisional runtime GLB; loads ${variant.glb} for review only`,
        description: body?.concept ?? `${family.label} body family.`,
        source: sorted([variant.sourceGlb, variant.sourceBlend, 'content/creatures/families.json', ...(recipeRow ? [recipeRow.path] : [])]),
        models: [variant.glb],
        materials: variant.materialPreset ? [variant.materialPreset] : [],
        compatibility: [familyId],
        requirements: sorted([...(family.sockets ?? []), ...anatomy]),
        facts: {
          Family: familyLabel,
          'Body form': family.locomotion,
          'Native palette': palette.join(' ') || 'not authored',
          'Anatomical features': anatomy.join('; ') || 'none registered',
          'Production status': variant.approval,
          'Approved revision': approved ? `${recipe?.revision ?? 'q4'} · ${variant.commit ?? 'commit not recorded'}` : `provisional · ${variant.commit ?? 'unversioned'}`,
          ...(approvalRegistry ? { 'Approval registry': approvalRegistry } : {}),
          'Runtime GLB': variant.glb,
          'Material preset': variant.materialPreset ?? 'not assigned',
          'Preview clips': clips.join(', ') || 'none',
          ...(referencePath ? { 'Reference image': referencePath } : {}),
          baseDewdropsPerMinute: String(creature.economy.basePointsPerMinute),
          rarityAdjustedDewdropsPerMinute: String(creature.economy.basePointsPerMinute * (content.economy.rarities[variant.rarity]?.pointsMultiplier ?? 1)),
        },
        preview: { kind: 'variant', id: familyId, variant: variantId },
      });
    }
  }

  const curletAnatomyParts: Record<string, string> = { glossy_pair: 'eyes', tiny_line: 'mouth', blush_pair: 'cheeks', puff: 'tail', fern_curl: 'curl', side_leaf: 'leaf' };
  for (const [id, body] of entries(coll.bodies)) {
    const family = content.families.families[id];
    const familyModel = family?.kind === 'glb' ? family.model : undefined;
    const runtimePath = familyModel?.glb;
    const familySockets = family?.sockets ?? [];
    items.push({ key: `body:${id}`, id, name: body.label, category: 'bodies', tags: ['body-family', body.status], status: displayStatus(body.status), runtime: id === 'curlet' ? 'Curlet rig in src/render/creature.ts' : `Bound to ${runtimePath ?? 'the shared FamilyRig'} through content/creatures/families.json; status remains provisional`, description: body.concept,
      source: ['content/collection.json', ...(familyModel ? [familyModel.glb, familyModel.prep] : [])], models: runtimePath ? [runtimePath] : [], compatibility: Object.entries(body.anatomy).flatMap(([part, options]) => options.map((option) => `${part}:${option}`)), requirements: Object.keys(body.sockets), facts: { sockets: String(Object.keys(body.sockets).length), 'runtime sockets': familySockets.join(', '), 'anatomy restrictions': String(Object.keys(body.anatomy).length) }, preview: family ? { kind: id === 'curlet' ? 'creature' : 'family', id: id === 'curlet' ? content.creature.meta.id : id, part: id === 'curlet' ? 'body' : undefined } : undefined });
    for (const [part, options] of Object.entries(body.anatomy)) {
      for (const option of options) {
        const focus = id === 'curlet' ? curletAnatomyParts[option] : undefined;
        items.push({ key: `anatomy:${id}:${part}:${option}`, id: `${id}.${part}.${option}`, name: `${body.label} · ${part}: ${option}`, category: 'anatomy', tags: ['anatomy-option', part, option], status: displayStatus(body.status), runtime: focus ? `Authored Curlet anatomy option; preview focus is ${focus}` : 'Authored anatomy design option; no corresponding runtime part/variant preview is bound', source: ['content/collection.json'], compatibility: [id], requirements: [`${part}:${option}`], facts: { body: id, anatomyPart: part, option }, preview: focus ? { kind: 'creature', id: content.creature.meta.id, part: focus } : undefined });
      }
    }
  }

  for (const [id, skin] of entries(coll.skins)) {
    const binding = skin.binding;
    const creature = binding?.species === content.creature.meta.id ? content.creature : undefined;
    const variant = binding ? creature?.variants[binding.variant] : undefined;
    const status: CollectionItem['status'] = skin.status === 'planned' ? 'Planned' : !binding || !creature || !variant ? 'Missing' : skin.status === 'provisional' ? 'Provisional' : displayStatus(skin.status);
    const bodyRefs = skin.bodies;
    items.push({ key: `skin:${id}`, id, name: skin.label, category: 'skins', tags: ['skin', skin.family, skin.status], rarity: skin.rarity, theme: skin.concept, body: bodyRefs.join(', '), compatibility: bodyRefs,
      status, runtime: variant ? `Bound to ${binding!.species}.${binding!.variant}; skin patterns render on the existing creature rig` : 'Design only; no standalone geometry or bound runtime style', description: skin.concept, source: ['content/collection.json', ...(binding ? [`content/creatures/${binding.species}.json`] : [])],
      materials: [skin.presentation.finish], requirements: [skin.presentation.finish, ...(skin.presentation.pattern ? [`pattern:${skin.presentation.pattern}`] : []), ...(skin.attachments ?? []).map((a) => `${a.socket}:${a.option}`)], limitations: !binding ? ['No creature variant binding; not acquirable'] : !variant ? [`Missing creature variant ${binding.species}.${binding.variant}`] : undefined,
      facts: { family: skin.family, bodies: bodyRefs.join(', '), finish: skin.presentation.finish, ...(binding ? { binding: `${binding.species}.${binding.variant}` } : {}) }, swatches: Object.values(skin.presentation.colors), preview: variant ? { kind: 'creature', id: binding!.species, variant: binding!.variant, skin: id } : undefined,
      alternatePreviews: variant ? [{ label: `${variant.label} · base appearance`, preview: { kind: 'creature', id: binding!.species, variant: binding!.variant } }] : undefined });
  }

  for (const [id, type] of entries(content.tiles.types)) {
    items.push({ key: `tile:${id}`, id, name: type.label, category: 'tiles', tags: ['tile', ...(type.tags ?? [])], status: displayStatus(content.tiles.meta.status), placement: placement(placements.tiles.get(id), placements.parkedTiles.get(id)), approval: content.tiles.meta.status, runtime: 'Registered tile type; runtime contract in src/render/terrain.ts', description: type.description,
      source: ['content/tiles.json'], materials: sorted([type.cap, type.body, ...content.tiles.path.materials].filter((x): x is string => Boolean(x))), facts: { surfaces: sorted(type.cells.join('').split('')).join(', '), tags: type.tags?.join(', ') ?? '',
        'Active scenes': placements.tiles.get(id)?.join(', ') ?? 'none', 'Parked scenes': placements.parkedTiles.get(id)?.join(', ') ?? 'none' }, preview: { kind: 'tile', id } });
  }

  for (const [id, object] of entries(content.objects.objects)) {
    const visual = object.visual;
    const meshPath = visual?.mesh ?? object.model?.path;
    const meshExists = !meshPath || !inventoryComplete || modelAsset(meshPath, inventory);
    const treeSource = treeSources.find((source) => id === `hybrid_tree_${source.runtimeId}`);
    const treeRuntimePath = treeSource ? `assets/environment/tree-lab/tree_${treeSource.runtimeId}.runtime.glb` : undefined;
    const prep = treeSource ? treePrep[treeSource.runtimeId] : undefined;
    const treeThemes = treeSource ? (object as typeof object & { habitatThemes?: { habitats?: string[] } }).habitatThemes?.habitats : undefined;
    const baseStatus: CollectionItem['status'] = content.objects.meta.status === 'provisional' ? 'Provisional' : displayStatus(content.objects.meta.status);
    const status = meshPath && !meshExists ? 'Missing' : object.status ? displayStatus(object.status) : baseStatus;
    const variants = entries(object.variants);
    items.push({ key: `object:${id}`, id, name: object.label, category: object.category === 'tree' ? 'vegetation' : 'objects', tags: ['object', object.category, ...(object.parts?.length ? ['procedural-parts'] : [])], status, placement: placement(placements.objects.get(id), placements.parkedObjects.get(id)), approval: object.status ?? content.objects.meta.status,
      rarity: object.variants[object.defaultVariant]?.rarity, runtime: visual ? `Runtime representation: ${visual.representation}; physical object contract remains registry-based` : object.model ? 'Runtime authored model' : 'Runtime procedural object registry', description: object.description,
      source: ['content/objects.json', ...(visual?.recipe ? [visual.recipe] : []), ...(meshPath ? [meshPath] : []), ...(treeSource ? [treeSource.file, treeRuntimePath!, `public/assets/environment/tree-lab/tree_${treeSource.runtimeId}.prep.json`, treeSource.reference] : [])], models: meshPath ? [meshPath] : [], reference: treeSource?.reference, materials: sorted([...(object.parts ?? []).map((part) => part.material).filter((x): x is string => Boolean(x)), ...variants.flatMap(([, variant]) => Object.values(variant.materials ?? {}))]),
      requirements: sorted(variants.map(([variant]) => variant)), limitations: [meshPath && !meshExists ? `Referenced model file is absent: ${meshPath}` : undefined].filter((value): value is string => Boolean(value)),
      facts: { category: object.category, scale: String(object.scale), footprint: String(object.footprint.radius), height: String(object.height), scaledHeightM: String(object.height * object.scale), representation: visual?.representation ?? 'procedural', visualMesh: meshPath ?? 'none', variants: String(variants.length), parts: String(object.parts?.length ?? 0), anchors: String(Object.keys(object.anchors ?? {}).length),
        'Active scenes': placements.objects.get(id)?.join(', ') ?? 'none', 'Parked scenes': placements.parkedObjects.get(id)?.join(', ') ?? 'none',
        ...(treeSource ? { 'Source identity': ['v1', 'v2', 'v3', 'v4'].includes(treeSource.id) ? 'sha256 match' : 'source identity: file match', 'Source file': treeSource.file, 'Source SHA-256': treeSource.sha256, 'Source bytes': String(treeSource.bytes), 'Runtime mesh': treeRuntimePath!, 'Runtime bytes': prep?.bytes === undefined ? 'loading prep metadata' : String(prep?.bytes), ...(prep?.originalTriangles === undefined ? {} : { 'Source triangles': String(prep?.originalTriangles) }), 'Runtime triangles': (prep?.runtimeTriangles ?? prep?.trisAfter) === undefined ? 'loading prep metadata' : String(prep?.runtimeTriangles ?? prep?.trisAfter), 'Metric height': (prep?.heightM ?? prep?.height) === undefined ? `${object.height * object.scale} m` : `${prep?.heightM ?? prep?.height} m`, 'Reference image': treeSource.reference, 'Integration status': meshPath ? meshExists ? 'runtime mesh registered' : 'runtime mesh missing' : 'runtime mesh not registered', ...(treeThemes?.length ? { 'Habitat themes': treeThemes.join(', ') } : {}) } : {}) },
      ...(treeSource ? { tags: ['object', object.category, 'tree', ['v1', 'v2', 'v3', 'v4'].includes(treeSource.id) ? 'identity-verified' : 'identity-file-match'] } : {}),
      ...(treeSource && treeThemes?.length ? { compatibility: treeThemes } : {}),
      preview: meshExists ? { kind: 'object', id } : undefined, alternatePreviews: meshExists ? variants.map(([variant, value]) => ({ label: value.label, preview: { kind: 'object', id, variant } })) : undefined });
    for (const [variantId, variant] of variants) {
      items.push({ key: `object:${id}:${variantId}`, id: `${id}.${variantId}`, name: `${object.label} · ${variant.label}`, category: object.category === 'tree' ? 'vegetation' : 'objects', tags: ['object-variant', object.category], status, placement: placement(placements.variants.get(id + ':' + variantId), placements.parkedVariants.get(id + ':' + variantId)), approval: object.status ?? content.objects.meta.status, rarity: variant.rarity, runtime: `Registered variant of ${id}; geometry and physical contract stay locked to the parent object`, description: object.description, source: ['content/objects.json'], materials: sorted(Object.values(variant.materials ?? {})), requirements: [id, variantId], facts: { object: id, variant: variantId, rarity: variant.rarity ?? 'not specified',
        'Active scenes': placements.variants.get(id + ':' + variantId)?.join(', ') ?? 'none', 'Parked scenes': placements.parkedVariants.get(id + ':' + variantId)?.join(', ') ?? 'none' }, preview: meshExists ? { kind: 'object', id, variant: variantId } : undefined });
    }
  }

  for (const source of treeSources) {
    const objectId = `hybrid_tree_${source.runtimeId}`;
    if (content.objects.objects[objectId]) continue;
    const runtimePath = `assets/environment/tree-lab/tree_${source.runtimeId}.runtime.glb`;
    const encodedPath = `/${runtimePath.split('/').map(encodeURIComponent).join('/')}`;
    const prep = treePrep[source.runtimeId];
    const verified = ['v1', 'v2', 'v3', 'v4'].includes(source.id);
    items.push({ key: `object:${objectId}`, id: objectId, name: source.name, category: 'vegetation', tags: ['object', 'tree', verified ? 'identity-verified' : 'identity-file-match'], status: 'Unregistered',
      runtime: 'Runtime tree derivative is prepared; object registry binding has not landed', source: [source.file, runtimePath, `public/assets/environment/tree-lab/tree_${source.runtimeId}.prep.json`, source.reference], models: [runtimePath], reference: source.reference,
      facts: { 'Source identity': verified ? 'sha256 match' : 'source identity: file match', 'Source file': source.file, 'Source SHA-256': source.sha256, 'Source bytes': String(source.bytes), 'Runtime mesh': runtimePath,
        'Runtime bytes': prep?.bytes === undefined ? 'loading prep metadata' : String(prep?.bytes), ...(prep?.originalTriangles === undefined ? {} : { 'Source triangles': String(prep?.originalTriangles) }), 'Runtime triangles': (prep?.runtimeTriangles ?? prep?.trisAfter) === undefined ? 'loading prep metadata' : String(prep?.runtimeTriangles ?? prep?.trisAfter),
        'Metric height': (prep?.heightM ?? prep?.height) === undefined ? 'loading prep metadata' : `${prep?.heightM ?? prep?.height} m`, 'Reference image': source.reference, 'Integration status': 'object registry binding not registered' },
      preview: { kind: 'model', id: runtimePath.split('/').at(-1)!, url: encodedPath } });
  }
  items.push({ key: 'family-lineup:all', id: 'family-lineup-all', name: 'Bodies · all registered', category: 'bodies', tags: ['body-family', 'group-preview'], status: 'Provisional',
    runtime: 'Registered body families at shared metric scale', source: ['content/creatures/families.json'], requirements: Object.keys(content.families.families), preview: { kind: 'family-lineup', id: 'all' } });
  items.push({ key: 'tree-group:all', id: 'tree-group-all', name: 'Trees · all', category: 'vegetation', tags: ['tree', 'group-preview'], status: 'Provisional',
    runtime: 'Registered tree objects arranged side-by-side using their runtime representations', preview: { kind: 'tree-group', id: 'all' } });

  const paletteColors = content.palette.colors;
  for (const [id, color] of entries(paletteColors)) {
    items.push({ key: `color:${id}`, id, name: color.role ?? id.replaceAll('_', ' '), category: 'colors', tags: ['palette-color', color.group, ...(color.accent ? ['accent'] : [])], status: displayStatus(content.palette.meta.status), runtime: 'Authored palette key resolved by the shared material/color systems', description: `${color.group}: ${color.role ?? id}`, source: ['content/palette.json'], requirements: [id], facts: { group: color.group, hex: color.hex, accent: String(color.accent ?? false) }, swatches: [color.hex] });
  }
  const patterns = new Map<string, { sources: string[]; bodies: string[] }>();
  for (const [species, body] of entries(content.collection.bodies)) for (const value of body.anatomy.pattern ?? []) {
    const row = patterns.get(value) ?? { sources: [], bodies: [] };
    row.sources.push('content/collection.json'); row.bodies.push(species); patterns.set(value, row);
  }
  for (const [skinId, skin] of entries(content.collection.skins)) if (skin.presentation.pattern) {
    const row = patterns.get(skin.presentation.pattern) ?? { sources: [], bodies: [] };
    row.sources.push('content/collection.json'); row.bodies.push(...skin.bodies); patterns.set(skin.presentation.pattern, row);
  }
  for (const [id, record] of patterns) items.push({ key: `pattern:${id}`, id, name: id.replaceAll('_', ' '), category: 'patterns', tags: ['pattern'], status: 'Provisional', runtime: 'Pattern is authored as anatomy/skin metadata; no standalone pattern mesh is implied', source: sorted(record.sources), compatibility: sorted(record.bodies), requirements: [id], facts: { referencedByBodies: sorted(record.bodies).join(', ') } });

  for (const [id, material] of entries(content.materials.materials)) {
    items.push({ key: `material:${id}`, id, name: id.replaceAll('_', ' '), category: 'materials', tags: ['material', ...(material.extends ? ['inherited'] : [])], status: displayStatus(content.materials.meta.status), runtime: 'Material registry parameters; palette-resolved by src/render/materials.ts', source: ['content/materials.json'], materials: [id], requirements: [material.color, material.extends].filter((x): x is string => Boolean(x)), facts: { color: material.color ?? 'inherited', roughness: String(material.roughness ?? 'inherited'), extends: material.extends ?? '' }, swatches: material.color ? [material.color] : [] });
  }

  for (const [id, behavior] of entries(content.behavior.behaviors)) {
    items.push({ key: `behavior:${id}`, id, name: behavior.label, category: 'behaviors', tags: ['behavior', behavior.mode], status: displayStatus(content.behavior.meta.status), runtime: 'Utility behavior data interpreted by src/core/brain.ts', description: behavior.description, source: ['content/creatures/curlet.behavior.json'], requirements: sorted(behavior.steps.flatMap((step) => step.do === 'anim' ? [step.clip] : [])), facts: { mode: behavior.mode, cooldown: behavior.cooldown?.join('–') ?? '', weight: String(behavior.weight) } });
  }
  for (const [id, clip] of entries(content.animation.clips)) {
    items.push({ key: `animation:${id}`, id, name: id.replaceAll('_', ' '), category: 'animations', tags: ['animation', clip.loop ? 'loop' : 'one-shot'], status: displayStatus(content.animation.meta.status), runtime: 'Pose clip in content.animation.clips; sampled by the shared creature pose system', description: clip.description, source: ['content/creatures/curlet.anim.json'], requirements: Object.keys(clip.tracks), facts: { duration: `${clip.duration}s`, loop: String(clip.loop), tracks: String(Object.keys(clip.tracks).length) }, preview: { kind: 'animation', id } });
  }

  for (const [id, egg] of entries(content.economy.eggs)) {
    items.push({ key: `egg:${id}`, id, name: egg.label, category: 'eggs', tags: ['egg', egg.status], status: displayStatus(egg.status), rarity: undefined, runtime: 'Economy egg definition consumed by the shared hatch flow', source: ['content/economy.json', 'src/core/economy.ts'], requirements: egg.pool.map((entry) => entry.species), facts: { costDewdrops: String(egg.cost), hatchMinutes: String(egg.hatchMinutes), rarityWeights: Object.entries(egg.rarityWeights).map(([rarity, weight]) => `${rarity}:${weight}`).join(', '), pool: egg.pool.map((entry) => `${entry.species}×${entry.weight}`).join(', ') } });
  }
  for (const [id, capsule] of entries(coll.capsules)) {
    items.push({ key: `capsule:${id}`, id, name: capsule.label, category: 'capsules', tags: ['capsule', id], status: displayStatus(content.collection.meta.status), runtime: `Collection ${id} capsule; rarity-first uniform pool selection in src/core/collection.ts`, source: ['content/collection.json', 'src/core/collection.ts'], requirements: Object.entries(capsule.rarityWeights).filter(([, weight]) => weight > 0).map(([rarity]) => rarity), facts: { costDewdrops: String(capsule.cost), rarityWeights: Object.entries(capsule.rarityWeights).map(([rarity, weight]) => `${rarity}:${weight}`).join(', '), ...(capsule.note ? { note: capsule.note } : {}) } });
  }

  const effect = content.environment.vfx;
  for (const [id, value] of entries(effect)) {
    items.push({ key: `effect:${id}`, id, name: id.replaceAll('_', ' '), category: 'effects', tags: ['effect', id], status: displayStatus(content.environment.meta.status), runtime: `Environment VFX registry data; rendered only where a runtime system consumes it${id === 'water' ? ' (WaterSurface)' : ''}`, description: `Authored ${id} settings from the environment registry.`, source: ['content/environment.json'], requirements: Object.keys(value), facts: { settings: String(Object.keys(value).length), ...(id === 'water' ? { rippleCap: String(effect.water.rippleCap), contactStep: String(effect.water.contact.step), contactLand: String(effect.water.contact.land) } : {}) }, preview: id === 'water' ? { kind: 'effect', id: 'WaterSurface' } : undefined });
  }
  for (const [id, reward] of entries(coll.tileRewards)) {
    items.push({ key: `reward:tile:${id}`, id, name: reward.label, category: 'rewards', tags: ['tile-reward', reward.habitat], rarity: reward.rarity, status: displayStatus(reward.status), runtime: 'Capsule reward bound to an existing habitat and registered tile type', source: ['content/collection.json'], requirements: [reward.habitat, reward.tile], materials: Object.values(reward.materials ?? {}), facts: { kind: 'tile', habitat: reward.habitat, tile: reward.tile, materials: Object.entries(reward.materials ?? {}).map(([from, to]) => `${from}→${to}`).join(', ') } });
  }
  for (const [id, reward] of entries(coll.objectRewards)) {
    const object = content.objects.objects[reward.object];
    const variant = object?.variants[reward.variant];
    items.push({ key: `reward:object:${id}`, id, name: reward.label, category: 'rewards', tags: ['object-reward', reward.object], rarity: reward.rarity, status: variant ? displayStatus(reward.status) : 'Missing', runtime: variant ? `Capsule reward bound to ${reward.object}.${reward.variant}` : 'Capsule reward points to a missing object variant', source: ['content/collection.json', 'content/objects.json'], requirements: [reward.object, reward.variant], limitations: variant ? undefined : [`Missing object variant ${reward.object}.${reward.variant}`], facts: { kind: 'object', object: reward.object, variant: reward.variant } });
  }
  for (const id of Object.keys(inventory)) {
    const path = cleanAssetPath(id).replaceAll('\\', '/');
    if (!/\.(glb|gltf|blend|fbx|obj|stl|ply|usd|usda|usdc|usdz)$/i.test(path)) continue;
    const isDerived = /(?:\.runtime|\.fidelity)\.glb$/i.test(path);
    const basename = path.split('/').at(-1) ?? path;
    const referenced = items.some((item) => item.models?.includes(path) || item.source?.includes(path));

    const metadata = inventory[id];
    const size = typeof metadata === 'object' && metadata !== null && 'size' in metadata ? metadata.size : undefined;
    const treeSource = treeSources.find((source) => source.file === path);
    const previewable = /\.(glb|gltf)$/i.test(path);
    const encodedPath = `/${path.split('/').map(encodeURIComponent).join('/')}`;
    items.push({ key: `model:${path}`, id: path, name: basename, category: referenced ? 'models' : 'unregistered', tags: ['model', isDerived ? 'derived' : 'source', ...(referenced ? ['referenced'] : ['disk-only'])], status: referenced ? 'Provisional' : 'Unregistered', runtime: isDerived ? 'Derived model file on disk; distinct from original source geometry' : 'Source model file; metadata-only source inventory, not a runtime binding', source: [path], models: [path],       facts: { kind: isDerived ? 'derived' : 'source', referenced: String(referenced), ...(size !== undefined ? { size: `${size} bytes` } : {}),
        ...(treeSource ? { treeObject: `hybrid_tree_${treeSource.runtimeId}`, reference: treeSource.reference, sourceIdentity: ['v1', 'v2', 'v3', 'v4'].includes(treeSource.id) ? 'sha256 match' : 'source identity: file match', sourceSha256: treeSource.sha256 } : {}) },
      reference: treeSource?.reference, preview: previewable ? { kind: 'model', id: basename, url: encodedPath, ...(size !== undefined ? { sourceBytes: size } : {}) } : undefined });
  }
  const knownPaths = new Set(Object.keys(inventory).map((id) => cleanAssetPath(id).replaceAll('\\', '/')));
  const absentModelPaths = inventoryComplete ? sorted(items.flatMap((item) => [...(item.models ?? []), ...(item.source ?? [])]).filter((path) => /\.(glb|gltf)$/i.test(path) && !knownPaths.has(path))) : [];
  for (const path of absentModelPaths) {
    const basename = path.split('/').at(-1) ?? path;
    const isDerived = /(?:\.runtime|\.fidelity)\.glb$/i.test(path);
    items.push({ key: `model:${path}`, id: path, name: basename, category: 'models', tags: ['model', isDerived ? 'derived' : 'source', 'referenced', 'missing'], status: 'Missing', runtime: 'Referenced model path is not present in the complete source inventory', source: [path], models: [path], limitations: [`Referenced model file is absent: ${path}`], facts: { kind: isDerived ? 'derived' : 'source', referenced: 'true', exists: 'false' } });
  }

  for (const [index, capacity] of coll.capacities.entries()) {
      items.push({ key: `capacity:${index}`, id: String(index), name: `Land expansion tier ${index + 1}`, category: 'capacities', tags: ['land-expansion', `tier-${index + 1}`], status: 'Ready', runtime: 'Authoritative world-expansion tier: unlocks land slots only; monster capacity derives from currently placed tiles', source: ['content/collection.json', 'src/core/land.ts', 'src/core/capacity.ts'], facts: { unlockedLandSlots: String(capacity.tiles), slotsAdded: String(index === 0 ? capacity.tiles : capacity.tiles - coll.capacities[index - 1]!.tiles), cost: String(capacity.cost) } });
  }

  const count = (category: string) => items.filter((item) => item.category === category).length;
  const countStatus = (category: string, status: CollectionItem['status']) => items.filter((item) => item.category === category && item.status === status).length;
  const coverage: CoverageRow[] = [
    { label: 'Playable scenes', actual: Object.keys(scenes).length, target: Object.keys(HABITAT_SCENES).length, note: 'Loaded registered scene documents' },
    { label: 'Collection themes', actual: Object.keys(coll.habitats).length, note: 'Reward and design taxonomy' },
    { label: 'Body families', actual: items.filter((item) => item.category === 'bodies' && item.key.startsWith('body:') && item.preview).length, target: 7, note: `${items.filter((item) => item.category === 'bodies' && item.key.startsWith('body:') && item.status === 'Provisional').length} bound/provisional · ${items.filter((item) => item.category === 'bodies' && item.key.startsWith('body:') && item.status === 'Planned').length} planned` },
    { label: 'Creature variants', actual: count('creatures'), target: 60, note: `${countStatus('creatures', 'Ready')} human-approved · ${countStatus('creatures', 'Provisional')} provisional runtime GLBs` },
    { label: 'Production-ready art', actual: items.filter((item) => item.status === 'Ready' && ['models', 'vegetation', 'objects', 'creatures'].includes(item.category)).length, note: 'Repository status only; provisional assets and design definitions do not count as production-ready art' },
    { label: 'Skins', actual: items.filter((item) => item.category === 'skins' && item.preview).length, target: 60, note: `${countStatus('skins', 'Ready')} ready · ${countStatus('skins', 'Provisional')} provisional · ${countStatus('skins', 'Planned')} planned · ${countStatus('skins', 'Missing')} binding gaps` },
    { label: 'Materials', actual: count('materials'), note: `${materialIds.length} registered material definitions` },
    { label: 'Tile types', actual: tileIds.length }, { label: 'Objects', actual: objectIds.length },
    { label: 'Tile rewards', actual: Object.keys(coll.tileRewards).length }, { label: 'Object rewards', actual: Object.keys(coll.objectRewards).length },
    { label: 'Behaviors', actual: count('behaviors') }, { label: 'Animation clips', actual: count('animations') },
    { label: 'Model inventory records', actual: count('models') + count('unregistered'), note: `${items.filter((item) => ['models', 'unregistered'].includes(item.category) && item.tags.includes('source') && item.status !== 'Missing').length} source · ${items.filter((item) => ['models', 'unregistered'].includes(item.category) && item.tags.includes('derived') && item.status !== 'Missing').length} derived on disk · ${items.filter((item) => ['models', 'unregistered'].includes(item.category) && item.status === 'Missing').length} referenced files missing` },
    { label: 'Unlocked land slots at full expansion', actual: Math.max(...coll.capacities.map((capacity) => capacity.tiles)), note: 'Owned land slots across the approved expansion tiers' },
    { label: 'Maximum active monsters at full land', actual: Math.floor(Math.max(...coll.capacities.map((capacity) => capacity.tiles)) / coll.habitatCapacity.tilesPerHabitat) * coll.habitatCapacity.creaturesPerHabitat, note: 'Derived only from placed tiles under the authoritative formula; owned tiles, inventory and land purchases add none by themselves' },
  ];
  return { items, coverage };
}

export function assetBrief(item: CollectionItem): string {
  const lines = [`# ${item.name}`, '', `- **Status:** ${item.status}`, `- **Category:** ${item.category}`, `- **Runtime:** ${item.runtime}`];
  lines.push(`- **ID:** \`${item.id}\``);
  if (item.rarity) lines.push(`- **Rarity:** ${item.rarity}`);
  if (item.theme) lines.push(`- **Theme:** ${item.theme}`);
  if (item.body) lines.push(`- **Body:** ${item.body}`);
  if (item.family) lines.push(`- **Family:** ${item.family}`);
  if (item.bodyForm) lines.push(`- **Body form:** ${item.bodyForm}`);
  if (item.palette?.length) lines.push(`- **Native palette:** ${item.palette.join(', ')}`);
  if (item.anatomy?.length) lines.push(`- **Anatomical features:** ${item.anatomy.join(', ')}`);
  if (item.revision) lines.push(`- **Revision:** ${item.revision}`);
  if (item.runtimeGlb) lines.push(`- **Runtime GLB:** \`${item.runtimeGlb}\``);
  if (item.materialDefinitions?.length) lines.push(`- **Material definitions:** ${item.materialDefinitions.map((definition) => `${definition.id} (${definition.label})`).join(', ')}`);
  if (item.referenceImage) lines.push(`- **Reference image:** ${item.referenceImage}`);
  if (item.source?.length) lines.push(`- **Production paths:** ${item.source.map((path) => `\`${path}\``).join(', ')}`);
  if (item.models?.length) lines.push(`- **Model paths:** ${item.models.map((path) => `\`${path}\``).join(', ')}`);
  if (item.materials?.length) lines.push(`- **Materials:** ${item.materials.map((id) => `\`${id}\``).join(', ')}`);
  if (item.compatibility?.length) lines.push(`- **Compatibility:** ${item.compatibility.join(', ')}`);
  if (item.requirements?.length) lines.push(`- **Requirements / registered capabilities:** ${item.requirements.join(', ')}`);
  if (item.limitations?.length) lines.push(`- **Gaps:** ${item.limitations.join('; ')}`);
  lines.push('', 'Notes reflect repository bindings and runtime references only; they do not imply approval, availability, or asset generation.');
  return lines.join('\n');
}
