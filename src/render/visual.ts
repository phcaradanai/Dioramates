/**
 * Visual representations of an object (Bible 15). The object's identity, placement, collider, footprint, anchors and
 * saves live in content/objects.json and the world; a `visual` only chooses how the prop group is drawn. Swapping the
 * representation replaces the display children of the prop group in place and touches nothing else.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Content, ObjectDefT, RepresentationT } from '../core/schema.ts';
import { createImpostorMaterial, createImpostorMesh, createShadowProxy, extendMeshShader, lodAmount, type ImpostorMode, type ImpostorRecipe, type LodSettings, type ShadowProxy } from './impostor.ts';
import type { MaterialLibrary } from './materials.ts';
import { patchWorldShader } from './materials.ts';

export const REPRESENTATIONS: readonly RepresentationT[] = ['mesh', 'billboard', 'multiview', 'blend', 'layered', 'auto'];

interface LoadedVisual {
  recipe: ImpostorRecipe;
  color: THREE.Texture;
  nd: THREE.Texture;
}

const visuals = new Map<string, LoadedVisual>();
const meshesByPath = new Map<string, THREE.Mesh[]>();
const pending = new Map<string, Promise<void>>();
const meshPending = new Map<string, Promise<void>>();
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export const ATLAS_FILTERS = ['nearest', 'linear', 'mipmap'] as const;
type AtlasFilter = (typeof ATLAS_FILTERS)[number];

async function atlas(url: string, srgb: boolean, cache: RequestCache): Promise<THREE.Texture> {
  const r = await fetch(url, { cache });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  // ND's alpha is data, not transparency. The colour PNG already contains linear-premultiplied RGB encoded as sRGB.
  // Keep both untouched through browser decode and flip here: WebGL ignores unpack flip for ImageBitmap.
  const image = await createImageBitmap(await r.blob(), {
    colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'flipY',
  });
  const t = new THREE.Texture(image);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = srgb ? THREE.LinearFilter : THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

function filterColor(entry: LoadedVisual, filter: AtlasFilter, anisotropy: number): void {
  const t = entry.color;
  const mip = filter === 'mipmap' && !!entry.recipe.bake.premultipliedColor && (entry.recipe.bake.padding ?? 0) >= 4;
  const mag = filter === 'nearest' ? THREE.NearestFilter : THREE.LinearFilter;
  const min = mip ? THREE.LinearMipmapLinearFilter : mag;
  const af = mip ? anisotropy : 1;
  if (t.minFilter === min && t.magFilter === mag && t.anisotropy === af) return;
  t.generateMipmaps = mip;
  t.minFilter = min;
  t.magFilter = mag;
  t.anisotropy = af;
  t.needsUpdate = true;
}

export function visualRecipePaths(objects: Content['objects']): string[] {
  const out = new Set<string>();
  for (const o of Object.values(objects.objects)) if (o.visual?.recipe) out.add(o.visual.recipe);
  return [...out];
}

async function loadVisual(path: string, cache: RequestCache): Promise<LoadedVisual> {
  const dir = path.slice(0, path.lastIndexOf('/'));
  const r = await fetch(`/${path}`, { cache });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  const recipe: ImpostorRecipe = await r.json();
  const [color, nd] = await Promise.all([
    atlas(`/${dir}/${recipe.bake.files.color}`, true, cache),
    atlas(`/${dir}/${recipe.bake.files.nd}`, false, cache),
  ]);
  return { recipe, color, nd };
}

/** Replace one just-baked atlas. Release the previous textures after the live view has switched to the new ones. */
export async function reloadVisual(path: string): Promise<() => void> {
  const next = await loadVisual(path, 'reload');
  const old = visuals.get(path);
  visuals.set(path, next);
  return () => {
    if (!old) return;
    for (const t of [old.color, old.nd]) {
      t.dispose();
      (t.image as ImageBitmap).close();
    }
  };
}

/** Recipe and atlases of every hybrid object. */
export function preloadVisuals(objects: Content['objects']): Promise<void> | undefined {
  const loads: Promise<void>[] = [];
  for (const path of visualRecipePaths(objects)) {
    if (visuals.has(path)) continue;
    let load = pending.get(path);
    if (!load) {
      load = loadVisual(path, 'default')
        .then((entry) => { visuals.set(path, entry); })
        .finally(() => pending.delete(path));
      pending.set(path, load);
    }
    loads.push(load);
  }
  if (loads.length) return Promise.all(loads).then(() => undefined);
}

/** Load only the requested textured references; resolves when they can be shown. */
export function preloadVisualMeshes(defs: Iterable<ObjectDefT>): Promise<void> | undefined {
  const loads = new Set<Promise<void>>();
  for (const def of defs) {
    const v = def.visual;
    if (!v) continue;
    if (meshesByPath.has(v.mesh)) continue;
    let load = meshPending.get(v.mesh);
    if (!load) {
      load = gltf
        .loadAsync(`/${v.mesh}`)
        .then(({ scene }) => {
          scene.updateMatrixWorld(true);
          const meshes: THREE.Mesh[] = [];
          scene.traverse((n) => {
            if (!(n instanceof THREE.Mesh)) return;
            const m = new THREE.Mesh(n.geometry, n.material);
            n.matrixWorld.decompose(m.position, m.quaternion, m.scale);
            m.name = n.name;
            meshes.push(m);
          });
          if (!meshes.length) throw new Error(`${v.mesh}: no meshes`);
          meshesByPath.set(v.mesh, meshes);
        })
        .finally(() => meshPending.delete(v.mesh));
      meshPending.set(v.mesh, load);
    }
    loads.add(load);
  }
  if (loads.size) return Promise.all(loads).then(() => undefined);
}

/** Hand-over amount of one object for the current camera: 0 = sprite, 1 = mesh. */
export function visualLod(def: ObjectDefT, camera: THREE.PerspectiveCamera, pxHeight: number, pos: THREE.Vector3, scale: number, override?: LodSettings): number {
  const v = def.visual;
  if (!v?.recipe) return 1;
  const recipe = visuals.get(v.recipe)?.recipe;
  if (!recipe) return 0;
  const e = camera.matrixWorld.elements;
  const dx = e[12] - pos.x, dy = e[13] - pos.y - recipe.bake.height * scale * 0.5, dz = e[14] - pos.z;
  const z = dx * e[8] + dy * e[9] + dz * e[10]; // forward distance to the centre of the capture
  const dist = Math.hypot(dx, dy, dz);
  return lodAmount(recipe, override ?? v.lod, camera.projectionMatrix.elements[5], pxHeight, z, dy / Math.max(dist, 1e-3), scale);
}

/** Authored attachment anchors of a loaded visual recipe (leaf-fall, petal-fall, rain-drip, snow-accumulation …),
 * rest positions in the object's own metres. Read-only: callers must not mutate. */
export function visualAnchors(def: ObjectDefT): ImpostorRecipe['anchors'] | undefined {
  return def.visual?.recipe ? visuals.get(def.visual.recipe)?.recipe.anchors : undefined;
}

/** Loaded recipe and its atlases (colour RGBA, normal+depth), for the Studio inspector. */
export function visualAtlases(def: ObjectDefT): { recipe: ImpostorRecipe; color: THREE.Texture; nd: THREE.Texture } | undefined {
  return def.visual?.recipe ? visuals.get(def.visual.recipe) : undefined;
}

/** Estimated GPU bytes per atlas pair if both are uploaded (RGBA8, including colour mipmaps when enabled). */
export function visualStats(): { id: string; atlasBytes: number }[] {
  return [...visuals.entries()].map(([id, v]) => {
    const image = v.color.image as ImageBitmap;
    return { id, atlasBytes: Math.ceil(image.width * image.height * 4 * (v.color.generateMipmaps ? 7 / 3 : 2)) };
  });
}

export interface VisualOptions {
  depthAware: boolean;
  reproject: boolean;
  cutaway: boolean;
  wind: boolean;
  elevationCompensation: number;
  filter: AtlasFilter;
  anisotropy: number;
}

export class VisualFactory {
  private mats = new Map<string, THREE.Material>();
  private meshMats = new Map<string, THREE.Material>();
  private proxies = new Map<string, ShadowProxy>();
  options: VisualOptions = {
    depthAware: false, reproject: false, cutaway: false, wind: false, elevationCompensation: 1, filter: 'mipmap', anisotropy: 1,
  };
  readonly lodOverrides = new Map<string, LodSettings>();
  private lib: MaterialLibrary;

  constructor(lib: MaterialLibrary) {
    this.lib = lib;
  }

  /** Material options changed: rebuild lazily on the next fill. */
  invalidate(): void {
    for (const m of this.mats.values()) m.dispose();
    this.mats.clear();
    for (const m of this.meshMats.values()) m.dispose();
    this.meshMats.clear();
  }

  /** Fill `group` with the display children of `def` in `rep`; returns the pickable meshes. Collision is untouched. */
  fill(def: ObjectDefT, group: THREE.Group, rep: RepresentationT): THREE.Mesh[] {
    const v = def.visual;
    if (!v) throw new Error(`visual not loaded for ${def.label}`);
    const entry = v.recipe ? visuals.get(v.recipe) : undefined;
    const out: THREE.Mesh[] = [];
    const auto = rep === 'auto';
    if (rep === 'mesh' || (auto && entry) || !entry) {
      const meshes = meshesByPath.get(v.mesh);
      if (!meshes) throw new Error(`3D reference mesh not loaded for ${v.mesh}`);
      for (const src of meshes) {
        const material = Array.isArray(src.material)
          ? src.material.map((mat) => this.meshMaterial(mat, v.seasonal, entry?.recipe))
          : this.meshMaterial(src.material, v.seasonal, entry?.recipe);
        const m = new THREE.Mesh(src.geometry, material);
        m.position.copy(src.position);
        m.quaternion.copy(src.quaternion);
        m.scale.copy(src.scale);
        m.castShadow = m.visible = !auto || !entry;
        m.receiveShadow = true;
        m.userData.visual = true;
        if (auto) m.userData.lod = 'mesh';
        else out.push(m);
        group.add(m);
      }
      if (!auto || !entry) return out;
    }
    if (!entry || !v.recipe) return out;
    const recipeId = v.recipe;
    const key = `${recipeId}:${rep}`;
    let mat = this.mats.get(key);
    if (!mat) {
      filterColor(entry, this.options.filter, this.options.anisotropy);
      mat = createImpostorMaterial({
        mode: (auto ? 'multiview' : rep) as ImpostorMode,
        recipe: entry.recipe,
        color: entry.color,
        nd: entry.nd,
        uniforms: this.lib.uniforms,
        seasonal: v.seasonal,
        wind: this.options.wind,
        depthAware: this.options.depthAware,
        cutaway: this.options.cutaway,
        reproject: this.options.reproject,
        elevationCompensation: this.options.elevationCompensation,
      });
      this.mats.set(key, mat);
    }
    const quad = createImpostorMesh(mat);
    quad.userData.visual = true;
    quad.userData.lod = 'sprite';
    group.add(quad);
    let proxy = this.proxies.get(recipeId);
    if (!proxy) {
      proxy = createShadowProxy(entry.recipe);
      this.proxies.set(recipeId, proxy);
    }
    // meshes are shared; Object3D parents are not, so each prop gets its own proxy meshes over the shared geometry
    for (const src of proxy.meshes) {
      const m = new THREE.Mesh(src.geometry, src.material);
      m.position.copy(src.position);
      m.scale.copy(src.scale);
      m.castShadow = true;
      m.userData.visual = true;
      m.userData.lod = 'proxy';
      group.add(m);
      out.push(m);
    }
    return out;
  }

  private meshMaterial(src: THREE.Material, seasonal: boolean, recipe?: ImpostorRecipe): THREE.Material {
    const key = `${recipe?.id ?? 'mesh-only'}:${src.uuid}:${seasonal}`;
    let mat = this.meshMats.get(key);
    if (!mat) {
      const base = (src as THREE.MeshStandardMaterial).clone();
      base.defines = { ...base.defines };
      if (this.options.cutaway) base.defines.PB_CUTAWAY = '';
      base.defines.PB_WEATHER = ''; // crowns carry snow and wet
      if (seasonal) base.defines.PB_DECIDUOUS = '';
      const windOn = this.options.wind;
      patchWorldShader(base, this.lib.uniforms, windOn && recipe ? (shader) => extendMeshShader(shader, recipe) : undefined);
      base.customProgramCacheKey = () => `pb-mesh-hybrid-v2-${Number(windOn)}`;
      mat = base;
      this.meshMats.set(key, mat);
    }
    return mat;
  }

  dispose(): void {
    this.invalidate();
    for (const p of this.proxies.values()) p.meshes.forEach((m) => m.geometry.dispose());
    this.proxies.clear();
  }
}
