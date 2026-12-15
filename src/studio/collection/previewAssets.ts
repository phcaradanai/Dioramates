import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { restPose, sampleClip } from '../../core/anim.ts';
import type { Content, ObjectDefT } from '../../core/schema.ts';
import { previewPose } from '../../core/families.ts';
import { resolveSlots, resolveTiles, waterRect, type ResolvedSlot } from '../../core/tiles.ts';
import { ringLife } from '../../core/waterLayers.ts';
import { CurletRig } from '../../render/creature.ts';
import { createCreatureRig } from '../../render/creatureFactory.ts';
import { FamilyRig, preloadFamilyModels, PREVIEW_STATES, type PreviewState } from '../../render/familyRig.ts';
import { NativeVariantRig } from '../../render/variantRig.ts';
import { GroundLight } from '../../render/groundTex.ts';
import { createWorldUniforms, MaterialLibrary, type WorldUniforms } from '../../render/materials.ts';
import { preloadPropModels } from '../../render/propModels.ts';
import { PropFactory } from '../../render/props.ts';
import { buildSeams, buildTile, disposeTile } from '../../render/terrain.ts';
import { preloadVisualMeshes, visualAtlases } from '../../render/visual.ts';
import treeSources from '../../../tools/trees/sources.json';
import type { PreviewSpec } from './catalog.ts';

export interface PreviewTrack {
  label: string;
  duration: number;
  loop: boolean;
  sample(time: number): void;
}

export interface PreviewPart {
  id: string;
  label: string;
  objects: THREE.Object3D[];
  view?: 'Front' | 'Rear';
}

export interface PreviewAsset {
  root: THREE.Object3D;
  label: string;
  note?: string;
  bounds(out: THREE.Box3): void;
  tracks?: PreviewTrack[];
  initialTrack?: number;
  autoPlay?: boolean;
  variants?: { id: string; label: string }[];
  variant?: string;
  parts?: PreviewPart[];
  watchGeometry?(change: () => void): () => void;
  habitat?: {
    tiles: { id: string; label: string; facts: string }[];
    setView(tile: string, exploded: boolean): void;
  };
  dispose(): void;
}

const creatureParts: { id: string; label: string; names?: string[]; view?: PreviewPart['view'] }[] = [
  { id: 'body', label: 'Body' },
  { id: 'eyes', label: 'Eyes', names: ['eye-left', 'eye-right'], view: 'Front' },
  { id: 'cheeks', label: 'Cheeks', names: ['cheek-left', 'cheek-right'], view: 'Front' },
  { id: 'mouth', label: 'Mouth', view: 'Front' },
  { id: 'curl', label: 'Curl' },
  { id: 'bud', label: 'Bud' },
  { id: 'leaf', label: 'Leaf' },
  { id: 'belly', label: 'Belly', view: 'Front' },
  { id: 'tail', label: 'Tail', view: 'Rear' },
  { id: 'feet', label: 'Feet', names: ['foot-left', 'foot-right'], view: 'Front' },
  { id: 'foot-left', label: 'Left foot', view: 'Front' },
  { id: 'foot-right', label: 'Right foot', view: 'Front' },
];

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const localBox = new THREE.Box3();

/** Bounds of visible render layers only (not hidden tiles, blobs, or impostor quads). */
export function visibleBounds(root: THREE.Object3D, out: THREE.Box3): void {
  out.makeEmpty();
  root.updateWorldMatrix(true, true);
  root.traverseVisible((node) => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) || node.name === 'blob' || node.userData.lod === 'sprite') return;
    let box: THREE.Box3 | null;
    if (node instanceof THREE.InstancedMesh) {
      if (node.count === 0) return;
      if (!node.boundingBox) node.computeBoundingBox();
      box = node.boundingBox;
    } else if (node instanceof THREE.SkinnedMesh) {
      node.computeBoundingBox();
      box = node.boundingBox;
    } else {
      const position = node.geometry.getAttribute('position');
      if (!node.geometry.boundingBox || (position instanceof THREE.BufferAttribute && position.usage === THREE.DynamicDrawUsage)) node.geometry.computeBoundingBox();
      box = node.geometry.boundingBox;
    }
    if (box && !box.isEmpty()) out.union(localBox.copy(box).applyMatrix4(node.matrixWorld));
  });
}

interface Resources {
  library: MaterialLibrary;
  uniforms: WorldUniforms;
  owned: (() => void)[];
  factory(): PropFactory;
  dispose(): void;
}

function createResources(content: Content): Resources {
  const uniforms = createWorldUniforms();
  uniforms.uWind.value.z = uniforms.uWind.value.w = 0;
  const library = new MaterialLibrary(content, uniforms);
  const ground = new GroundLight(uniforms);
  let factory: PropFactory | undefined;
  const owned: (() => void)[] = [];
  return {
    library, uniforms, owned,
    factory: () => factory ??= new PropFactory(content, library),
    dispose() {
      for (const release of owned) release();
      factory?.dispose();
      library.dispose();
      ground.dispose();
      for (const texture of [uniforms.uBend, uniforms.uFoliageSnow, uniforms.uSurface]) texture.value.dispose();
    },
  };
}

async function prepareProps(content: Content, slots: ResolvedSlot[], thumbnail: boolean): Promise<void> {
  const objects: Record<string, ObjectDefT> = {};
  for (const slot of slots) {
    const id = slot.fill.object, def = content.objects.objects[id];
    const selected = objects[id] ??= { ...def, variants: {} };
    selected.variants[slot.variant] = def.variants[slot.variant];
  }
  // Give the shared loader only the selected assets. No placed scene means it will not preload reference meshes.
  await Promise.all([
    preloadPropModels({ ...content, objects: { ...content.objects, objects }, scene: { ...content.scene, tiles: [] } }),
    thumbnail ? undefined : preloadVisualMeshes(Object.values(objects)),
  ]);
}

function buildProp(resources: Resources, slot: ResolvedSlot, thumbnail: boolean, impostors: Map<THREE.Object3D, THREE.Box3>) {
  const factory = resources.factory();
  factory.representation = thumbnail ? 'multiview' : 'mesh';
  const prop = factory.build(slot);
  if (thumbnail && prop.def.visual?.recipe) {
    for (const child of prop.group.children) if (child.userData.lod === 'proxy') child.visible = false;
    const bake = visualAtlases(prop.def)?.recipe.bake;
    if (bake) {
      // The billboard quad is expanded in the vertex shader, so box the baked source, not PlaneGeometry.
      const radius = bake.orthoMeters * 0.5;
      impostors.set(prop.group, new THREE.Box3(new THREE.Vector3(-radius, 0, -radius), new THREE.Vector3(radius, bake.height, radius)));
    }
  }
  return prop.group;
}

function subjectBounds(root: THREE.Object3D, impostors: Map<THREE.Object3D, THREE.Box3>, out: THREE.Box3) {
  visibleBounds(root, out);
  if (impostors.size) root.traverseVisible((node) => {
    const bounds = impostors.get(node);
    if (bounds) out.union(localBox.copy(bounds).applyMatrix4(node.matrixWorld));
  });
}

function buildCreature(content: Content, resources: Resources, spec: PreviewSpec): PreviewAsset | null {
  const def = content.creature;
  if (spec.kind === 'creature' && spec.id !== def.meta.id) return null;
  const skin = spec.skin ? content.collection.skins[spec.skin] : undefined;
  if (spec.skin && (!skin?.binding || skin.binding.species !== def.species)) return null;
  const variant = spec.variant ?? skin?.binding?.variant ?? def.defaultVariant;
  if (!def.variants[variant] || (skin?.binding && variant !== skin.binding.variant)) return null;
  if (spec.kind === 'animation' && !content.animation.clips[spec.id]) return null;
  const rig = new CurletRig(def, resources.library.creature(def.species, variant), resources.factory().blobMaterial, skin?.presentation.pattern);
  resources.owned.push(() => rig.dispose());
  const clips = content.animation.clips;
  const ids = Object.keys(clips);
  const rest = restPose(content.animation);
  const pose = { ...rest };
  const tracks = ids.map((key): PreviewTrack => {
    const clip = clips[key];
    return { label: key, duration: clip.duration, loop: clip.loop, sample(time) {
      Object.assign(pose, rest);
      sampleClip(clip, time, pose);
      rig.applyPose(pose, 0);
    } };
  });
  const initialTrack = Math.max(0, ids.indexOf(spec.kind === 'animation' ? spec.id : 'idle'));
  tracks[initialTrack]?.sample(0);
  const parts: PreviewPart[] = [];
  for (const { id, label, names, view } of creatureParts) {
    const objects = (names ?? [id]).map((name) => rig.root.getObjectByName(name)).filter((object) => object !== undefined);
    if (objects.length) parts.push({ id, label, objects, view });
  }
  return {
    root: rig.root, label: spec.kind === 'animation' ? spec.id : (skin?.label ?? def.meta.title),
    note: 'Authored rig clips in place; no procedural gait, contact events, or world simulation.',
    bounds: (out) => { rig.solidBounds(out); }, tracks, initialTrack, autoPlay: spec.kind === 'animation',
    variants: spec.kind === 'creature' && !skin ? Object.entries(def.variants).map(([id, entry]) => ({ id, label: entry.label })) : undefined,
    variant, parts,
    watchGeometry(change) {
      // The rig updates the same body node when its compatible sculpt finishes loading.
      const geometry = rig.pickables[0].geometry;
      geometry.addEventListener('dispose', change);
      return () => geometry.removeEventListener('dispose', change);
    },
    dispose: resources.dispose,
  };
}

async function buildVariantPreview(content: Content, resources: Resources, spec: PreviewSpec, signal: AbortSignal): Promise<PreviewAsset | null> {
  const family = content.families.families[spec.id];
  const variant = spec.variant ? family?.variants?.[spec.variant] : undefined;
  if (!family || !variant) return null;
  const blobMaterial = resources.factory().blobMaterial;
  const rig = createCreatureRig(spec.id, content, resources.library.creature(spec.id, variant.id), blobMaterial, undefined, variant.id);
  if (!(rig instanceof NativeVariantRig)) return null;
  resources.owned.push(() => rig.dispose());
  await rig.ready;
  signal.throwIfAborted();
  // The runtime rig's blob shadow and night halo are not part of the GLB; inspection shows the model alone.
  rig.root.traverse((node) => {
    if (node instanceof THREE.Mesh && node.material === blobMaterial) node.visible = false;
  });
  rig.halo.visible = false;
  const rest = restPose(content.animation);
  const pose = { ...rest };
  const stateByClip = new Map<string, string[]>();
  for (const [state, clip] of Object.entries(family.preview ?? {})) {
    if (!content.animation.clips[clip]) continue;
    const states = stateByClip.get(clip) ?? [];
    states.push(state);
    stateByClip.set(clip, states);
  }
  const tracks = [...stateByClip].map(([clipId, states]): PreviewTrack => {
    const clip = content.animation.clips[clipId];
    return { label: states.join(' / '), duration: clip.duration, loop: true, sample(time) {
      Object.assign(pose, rest);
      sampleClip(clip, time, pose);
      rig.applyPose(pose, 0);
    } };
  });
  tracks[0]?.sample(0);
  return {
    root: rig.root, label: `${family.label} · ${variant.label}`,
    note: `${variant.approval === 'approved' ? 'Human-approved' : 'Provisional'} runtime GLB (${variant.glb}); clips from the family preview map in content/creatures/families.json.`,
    bounds: (out) => { rig.solidBounds(out); }, tracks, initialTrack: 0, autoPlay: false,
    variants: Object.entries(family.variants ?? {}).map(([id, entry]) => ({ id, label: entry.label })), variant: variant.id,
    dispose: resources.dispose,
  };
}

async function buildFamilyPreview(content: Content, resources: Resources, spec: PreviewSpec, signal: AbortSignal): Promise<PreviewAsset | null> {
  const ids = spec.kind === 'family-lineup' ? Object.keys(content.families.families) : [spec.id];
  if (ids.some((id) => !content.families.families[id])) return null;
  await preloadFamilyModels(content);
  signal.throwIfAborted();
  const rigs = ids.map((id) => {
    const mats = resources.library.creature(id, content.creature.defaultVariant);
    return { id, rig: createCreatureRig(id, content, mats, resources.factory().blobMaterial) };
  });
  const lineup = spec.kind === 'family-lineup';
  const spacing = lineup ? 1.05 : 0;
  rigs.forEach(({ rig }, index) => { rig.root.position.x = (index - (rigs.length - 1) / 2) * spacing; });
  const markers: THREE.Mesh[] = [];
  const markerGeo = new THREE.SphereGeometry(0.018, 8, 6);
  const markerMat = new THREE.MeshBasicMaterial({ color: 0x40d9ff, depthTest: false, depthWrite: false });
  resources.owned.push(() => { markerGeo.dispose(); markerMat.dispose(); for (const marker of markers) marker.geometry = markerGeo; });
  for (const { id, rig } of rigs) {
    const family = content.families.families[id];
    if (family.kind !== 'glb' || !family.model) continue;
    try {
      const response = await fetch(`/${family.model.prep}`, { signal });
      if (!response.ok) continue;
      const prep = await response.json() as { sockets?: Record<string, [number, number, number]> };
      const expectedSockets = new Set(family.sockets.map((socket) => socket.replace(/^socket_/, '')));
      for (const [name, pos] of Object.entries(prep.sockets ?? {})) {
        const socketId = name.replace(/^socket_/, '');
        if (!expectedSockets.has(socketId)) continue;
        const marker = new THREE.Mesh(markerGeo, markerMat);
        marker.name = `marker_${id}_${name}`;
        marker.position.set(pos[0], pos[1], pos[2]);
        marker.renderOrder = 10;
        rig.root.add(marker);
        markers.push(marker);
      }
    } catch {
      // Preview remains useful when prep metadata is unavailable; the runtime model is still bound.
    }
  }
  const prev = new Map<string, number>();
  const states = PREVIEW_STATES as readonly PreviewState[];
  const tracks = states.map((state) => ({ label: state, duration: 2, loop: true, sample(time: number) {
    for (const { id, rig } of rigs) {
      const t = prev.get(id) ?? time;
      const pose = rig instanceof FamilyRig ? rig.previewState(state, time) : previewPose(content, id, state, time);
      rig.applyPose(pose.pose, 0, pose.reach, Math.max(0, time - t));
      prev.set(id, time);
    }
  } }));
  tracks[0]?.sample(0);
  resources.owned.push(() => rigs.forEach(({ rig }) => rig.dispose()));
  const root = new THREE.Group();
  for (const { rig } of rigs) root.add(rig.root);
  return {
    root, label: lineup ? 'Bodies · all seven' : content.families.families[spec.id].label,
    note: `${lineup ? 'Seven registered families' : 'Runtime family model'} · cyan markers show manifest attachment sockets.`,
    tracks, initialTrack: 0, autoPlay: false,
    bounds: (out) => visibleBounds(root, out),
    dispose: resources.dispose,
  };
}

async function buildTerrain(content: Content, resources: Resources, spec: PreviewSpec, thumbnail: boolean, signal: AbortSignal): Promise<PreviewAsset | null> {
  const habitat = spec.kind === 'habitat';
  const effect = spec.kind === 'effect';
  if (habitat && (spec.id !== 'forest' || content.scene.meta.id !== 'forest-glade')) return null;
  if (effect && spec.id !== 'WaterSurface') return null;
  const type = effect ? Object.keys(content.tiles.types).find((key) => waterRect(content.tiles.types[key].cells)) : spec.id;
  if (!habitat && (!type || !content.tiles.types[type])) return null;
  const scene = habitat ? content.scene : { ...content.scene, tiles: [{ id: type!, type: type!, x: 0, z: 0, rot: 0, level: 0, slots: {} }] };
  const { tiles, issues: tileIssues } = resolveTiles({ ...content, scene });
  if (!tiles.length) return null;
  const { slots, issues: slotIssues } = resolveSlots(content, tiles);
  if (tileIssues.length || slotIssues.length) throw new Error([...tileIssues, ...slotIssues].join('; '));
  if (slots.length) await prepareProps(content, slots, thumbnail);
  signal.throwIfAborted();
  const root = new THREE.Group();
  const impostors = new Map<THREE.Object3D, THREE.Box3>();
  const entries = tiles.map((tile) => {
    const wrapper = new THREE.Group();
    const view = buildTile(tile, content, resources.library, { uniforms: resources.uniforms });
    resources.owned.push(() => disposeTile(view));
    wrapper.add(view.group);
    root.add(wrapper);
    const props: string[] = [];
    for (const slot of slots) {
      if (slot.tileId !== tile.id) continue;
      wrapper.add(buildProp(resources, slot, thumbnail, impostors));
      props.push(`${slot.slotId}: ${slot.fill.object} (${slot.variant})`);
    }
    // Water's shoreline is specified in world coordinates. Its geometry already follows the
    // wrapper; keep the existing shader's shoreline uniform aligned in the exploded view.
    const water = view.water;
    let shoreline: THREE.Vector4 | undefined;
    function updateShoreline() {
      if (water && shoreline) {
        shoreline.x = water.rect.cx + wrapper.position.x;
        shoreline.y = water.rect.cz + wrapper.position.z;
      }
    }
    if (habitat && water) {
      const compile = water.material.onBeforeCompile;
      water.material.onBeforeCompile = function (shader, renderer) {
        compile.call(this, shader, renderer);
        shoreline = shader.uniforms.uRect.value as THREE.Vector4;
        updateShoreline();
      };
    }
    const { x, z, rot, level } = tile.placement;
    const label = content.tiles.types[tile.typeId].label;
    const facts = `Tile ${tile.id} · ${tile.typeId} · grid (${x}, ${z}) · level ${level} · ${rot * 90}° CW · N ${tile.edges.n} / E ${tile.edges.e} / S ${tile.edges.s} / W ${tile.edges.w}${props.length ? ` · ${props.join(', ')}` : ''}`;
    return { id: tile.id, label, facts, tile, wrapper, water, updateShoreline };
  });
  const seams = habitat ? buildSeams(tiles, content, resources.library) : null;
  if (seams) {
    root.add(seams);
    resources.owned.push(() => seams.geometry.dispose());
  }
  const result: PreviewAsset = {
    root, label: habitat ? scene.label : effect ? 'Water Surface' : entries[0].label,
    note: habitat ? `${tiles.length} placed tiles · ${slots.length} placed props · ${content.standards.tile.size} units per tile. Exploded mode adds viewing gaps only.` : entries[0].facts,
    bounds: (out) => subjectBounds(root, impostors, out), dispose: resources.dispose,
  };
  if (habitat) {
    const cx = (Math.min(...tiles.map((t) => t.origin[0])) + Math.max(...tiles.map((t) => t.origin[0]))) / 2;
    const cz = (Math.min(...tiles.map((t) => t.origin[2])) + Math.max(...tiles.map((t) => t.origin[2]))) / 2;
    result.habitat = { tiles: entries, setView(id, exploded) {
      const spread = !id && exploded ? 0.16 : 0;
      for (const { tile, wrapper, updateShoreline } of entries) {
        wrapper.visible = !id || tile.id === id;
        wrapper.position.set((tile.origin[0] - cx) * spread, 0, (tile.origin[2] - cz) * spread);
        updateShoreline();
      }
      if (seams) seams.visible = !id && !exploded;
    } };
  }
  const water = effect ? entries[0].water : undefined;
  if (water) {
    const { cx, cz } = water.rect;
    const params = content.environment.vfx.water;
    const calm = { rain: 0, windX: 0, windZ: 0, gust: 0, litter: 0 };
    let last = Infinity;
    result.note = 'Runtime WaterSurface on the registered pond tile; a step-strength ring is triggered without weather or physics.';
    result.autoPlay = true;
    result.tracks = [{ label: 'Contact ripple', duration: ringLife(params.contact.step, params.rippleLife), loop: true, sample(time) {
      if (time < last) {
        water.ripples.clear();
        water.ripple(cx, cz, params.contact.step, 0);
      }
      resources.uniforms.uTime.value = time;
      water.update(0, time, calm);
      last = time;
    } }];
  }
  return result;
}

async function buildObject(content: Content, resources: Resources, spec: PreviewSpec, thumbnail: boolean, signal: AbortSignal): Promise<PreviewAsset | null> {
  const def = content.objects.objects[spec.id];
  if (!def) return null;
  const variant = spec.variant ?? def.defaultVariant;
  if (!def.variants[variant]) return null;
  const slot = { tileId: 'preview', slotId: 'object', fill: { object: spec.id }, pos: [0, 0, 0], yaw: 0, scale: def.scale ?? 1, variant } satisfies ResolvedSlot;
  await prepareProps(content, [slot], thumbnail);
  signal.throwIfAborted();
  const impostors = new Map<THREE.Object3D, THREE.Box3>();
  const root = buildProp(resources, slot, thumbnail, impostors);
  return { root, label: def.label, variants: Object.entries(def.variants).map(([id, entry]) => ({ id, label: entry.label })), variant,
    bounds: (out) => subjectBounds(root, impostors, out), dispose: resources.dispose };
}

function releaseGltf(gltf: GLTF) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  const skeletons = new Set<THREE.Skeleton>(), textures = new Set<THREE.Texture>(), bitmaps = new Set<ImageBitmap>();
  for (const scene of gltf.scenes) scene.traverse((node) => {
    if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
    if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
      geometries.add(node.geometry);
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) materials.add(mat);
    }
  });
  for (const mat of materials) {
    for (const value of Object.values(mat)) if (value instanceof THREE.Texture) textures.add(value);
    mat.dispose();
  }
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) bitmaps.add(texture.image);
    texture.dispose();
  }
  for (const bitmap of bitmaps) bitmap.close();
  for (const geometry of geometries) geometry.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

function treeDerivative(content: Content, path: string): string | undefined {
  return Object.keys(content.objects.objects).find((id) => {
    const visual = content.objects.objects[id].visual;
    if (!visual) return false;
    const mesh = `/${visual.mesh}`;
    return mesh === path || mesh.replace(/\.fidelity\.glb$/, '.runtime.glb') === path;
  });
}

async function buildTreeGroup(content: Content, thumbnail: boolean, signal: AbortSignal): Promise<PreviewAsset | null> {
  if (thumbnail) return null;
  const loaded: GLTF[] = [];
  const root = new THREE.Group();
  const labels: THREE.Texture[] = [];
  const owned: (() => void)[] = [];
  let shadowTexture: THREE.CanvasTexture | undefined;
  try {
    const trees = await Promise.all(treeSources.map(async (source) => {
      const path = `assets/environment/tree-lab/tree_${source.runtimeId}.runtime.glb`;
      const url = `/${path.split('/').map(encodeURIComponent).join('/')}`;
      const response = await fetch(new URL(url, document.baseURI), { signal });
      if (!response.ok) throw new Error(`Tree runtime mesh unavailable (${response.status}): ${source.runtimeId}`);
      const gltf = await loader.parseAsync(await response.arrayBuffer(), new URL('.', response.url || new URL(url, document.baseURI).href).href);
      if (signal.aborted) { releaseGltf(gltf); signal.throwIfAborted(); }
      loaded.push(gltf);
      const model = new THREE.Group();
      model.scale.setScalar(1 / content.standards.scale.metersPerUnit);
      model.add(gltf.scene);
      visibleBounds(model, localBox);
      if (localBox.isEmpty()) throw new Error(`Tree runtime mesh has no visible geometry: ${source.runtimeId}`);
      return { source, model, bounds: localBox.clone(), height: localBox.max.y - localBox.min.y };
    }));
    const largestWidth = Math.max(...trees.map(({ bounds }) => Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z)));
    const spacing = Math.max(1.3, largestWidth + 0.65);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const context = shadowCanvas.getContext('2d')!;
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 62);
    gradient.addColorStop(0, 'rgba(15,18,14,0.28)');
    gradient.addColorStop(0.55, 'rgba(15,18,14,0.12)');
    gradient.addColorStop(1, 'rgba(15,18,14,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    shadowTexture.colorSpace = THREE.SRGBColorSpace;
    trees.forEach(({ source, model, bounds, height }, index) => {
      const columns = Math.ceil(trees.length / 2);
      const x = ((index % columns) - (columns - 1) / 2) * spacing;
      const z = (Math.floor(index / columns) - 0.5) * spacing;
      model.position.set(x - (bounds.min.x + bounds.max.x) / 2, -bounds.min.y, z - (bounds.min.z + bounds.max.z) / 2);
      root.add(model);
      const radius = Math.max(bounds.max.x - bounds.min.x, bounds.max.z - bounds.min.z, 0.6) * 0.7;
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      owned.push(() => { shadow.geometry.dispose(); shadow.material.dispose(); });
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(x, 0.003, z);
      root.add(shadow);
      const labelCanvas = document.createElement('canvas');
      labelCanvas.width = 384; labelCanvas.height = 96;
      const labelContext = labelCanvas.getContext('2d')!;
      labelContext.font = '600 40px system-ui, sans-serif';
      labelContext.textAlign = 'center';
      labelContext.fillStyle = '#24272c';
      labelContext.fillText(source.name, 192, 58);
      const texture = new THREE.CanvasTexture(labelCanvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      labels.push(texture);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
      owned.push(() => sprite.material.dispose());
      sprite.scale.set(0.9, 0.225, 1);
      sprite.position.set(x, Math.max(height, bounds.max.y - bounds.min.y) + 0.25, z);
      root.add(sprite);
    });
    return { root, label: 'Trees · all', note: 'Fifteen runtime derivatives at the authored metric scale; source GLBs are not loaded.',
      bounds: (out) => visibleBounds(root, out), dispose() {
        for (const gltf of loaded) releaseGltf(gltf);
        for (const dispose of owned) dispose();
        for (const texture of labels) texture.dispose();
        shadowTexture?.dispose();
        root.clear();
      } };
  } catch (error) {
    for (const gltf of loaded) releaseGltf(gltf);
    for (const dispose of owned) dispose();
    for (const texture of labels) texture.dispose();
    shadowTexture?.dispose();
    root.clear();
    throw error;
  }
}

async function buildModel(content: Content, spec: PreviewSpec, thumbnail: boolean, signal: AbortSignal): Promise<PreviewAsset | null> {
  if (!spec.url) return null;
  const url = new URL(spec.url, document.baseURI);
  if (thumbnail) {
    // Gallery requests never fetch arbitrary GLBs. Only a registered, same-tree bake can substitute for a model card.
    const derivative = url.origin === location.origin && treeDerivative(content, url.pathname);
    return derivative ? loadPreviewAsset(content, { kind: 'object', id: derivative }, true, signal) : null;
  }
  const response = await fetch(url.href, { signal });
  if (!response.ok) throw new Error(`Model unavailable (${response.status}).`);
  const gltf = await loader.parseAsync(await response.arrayBuffer(), new URL('.', response.url || url.href).href);
  if (signal.aborted) {
    releaseGltf(gltf);
    signal.throwIfAborted();
  }
  const root = new THREE.Group();
  root.scale.setScalar(1 / content.standards.scale.metersPerUnit);
  root.add(gltf.scene);
  const mixer = gltf.animations.length ? new THREE.AnimationMixer(gltf.scene) : undefined;
  let active: THREE.AnimationAction | undefined;
  return {
    root, label: spec.id, bounds: (out) => visibleBounds(root, out),
    note: 'Uses the glTF scene’s authored units (nominal metres by specification); source scale may not be calibrated to the diorama.',
    tracks: mixer && gltf.animations.map((clip, index) => ({
      label: clip.name || `Clip ${index + 1}`, duration: clip.duration, loop: true,
      sample(time) {
        const action = mixer.clipAction(clip);
        if (action !== active) {
          active?.stop();
          active = action.reset().play();
        }
        action.time = time;
        mixer.update(0);
      },
    })),
    dispose() {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(gltf.scene);
      releaseGltf(gltf);
    },
  };
}

export async function loadPreviewAsset(content: Content, spec: PreviewSpec, thumbnail: boolean, signal: AbortSignal): Promise<PreviewAsset | null> {
  signal.throwIfAborted();
  if (spec.kind === 'model') return buildModel(content, spec, thumbnail, signal);
  if (spec.kind === 'tree-group') return buildTreeGroup(content, thumbnail, signal);
  if (spec.kind === 'variant') {
    const resources = createResources(content);
    let asset: PreviewAsset | null = null;
    try {
      asset = await buildVariantPreview(content, resources, spec, signal);
      signal.throwIfAborted();
      return asset;
    } finally {
      if (!asset) resources.dispose();
    }
  }
  if (spec.kind === 'family' || spec.kind === 'family-lineup') {
    const resources = createResources(content);
    let asset: PreviewAsset | null = null;
    try {
      asset = await buildFamilyPreview(content, resources, spec, signal);
      signal.throwIfAborted();
      return asset;
    } finally {
      if (!asset) resources.dispose();
    }
  }
  const resources = createResources(content);
  let asset: PreviewAsset | null = null;
  try {
    if (spec.kind === 'creature' || spec.kind === 'animation') asset = buildCreature(content, resources, spec);
    else if (spec.kind === 'object') asset = await buildObject(content, resources, spec, thumbnail, signal);
    else asset = await buildTerrain(content, resources, spec, thumbnail, signal);
    if (signal.aborted) {
      asset = null;
      signal.throwIfAborted();
    }
    return asset;
  } finally {
    if (!asset) resources.dispose();
  }
}
