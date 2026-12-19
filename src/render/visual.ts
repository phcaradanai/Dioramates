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

import { SHADOW_ONLY_LAYER } from './layers.ts';
export const REPRESENTATIONS: readonly RepresentationT[] = ['mesh', 'billboard', 'multiview', 'blend', 'layered', 'auto'];

type Garden = NonNullable<Content['materials']['gardens']>[string];

// Glaze the sampled albedo before snow, wetness, cloud shade and lighting. Preserve
// painted occlusion and small highlights. Warm low-chroma wood gets the bark tone.
function glazeTree(shader: THREE.WebGLProgramParametersWithUniforms, lib: MaterialLibrary, garden: Garden): void {
  shader.uniforms.uCrown = { value: lib.color(garden.crown) };
  shader.uniforms.uBark = { value: lib.color(garden.bark) };
  shader.uniforms.uDye = { value: garden.dye };
  shader.fragmentShader = 'uniform vec3 uCrown, uBark; uniform float uDye;\n' +
    shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 ink = diffuseColor.rgb;
        float luma = dot(ink, vec3(.2126, .7152, .0722));
        float wood = smoothstep(.0, .12, ink.r - ink.b) * (1. - smoothstep(.10, .48, luma));
        vec3 paint = mix(uCrown, uBark, wood);
        float detail = luma / max(.08, dot(paint, vec3(.2126, .7152, .0722)));
        diffuseColor.rgb = mix(ink, paint * sqrt(detail), uDye * (1. - smoothstep(.72, .98, luma)));
      }`);
}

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
    for (const path of v.shadowMesh ? [v.mesh, v.shadowMesh] : [v.mesh]) {
      if (meshesByPath.has(path)) continue;
      let load = meshPending.get(path);
      if (!load) {
        load = gltf
          .loadAsync(`/${path}`)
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
            if (!meshes.length) throw new Error(`${path}: no meshes`);
            meshesByPath.set(path, meshes);
          })
          .finally(() => meshPending.delete(path));
        meshPending.set(path, load);
      }
      loads.add(load);
    }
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
  /** Multiplier on the mesh wind's lean (1 = the recipe's own motion); a habitat's breeze may make its trees swing wider */
  windGain: number;
  elevationCompensation: number;
  filter: AtlasFilter;
  anisotropy: number;
  /** Candidate (off by default, ADR 0048): draw `shadowMesh` as the display mesh too, so a very heavy tree is drawn once at its lighter derivative. */
  lighterDisplay: boolean;
}

export class VisualFactory {
  private mats = new Map<string, THREE.Material>();
  private meshMats = new Map<string, THREE.Material>();
  private proxies = new Map<string, ShadowProxy>();
  options: VisualOptions = {
    depthAware: false, reproject: false, cutaway: false, wind: false, windGain: 1, elevationCompensation: 1, filter: 'mipmap', anisotropy: 1, lighterDisplay: false,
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
  fill(def: ObjectDefT, group: THREE.Group, rep: RepresentationT, garden?: Garden): THREE.Mesh[] {
    const v = def.visual;
    if (!v) throw new Error(`visual not loaded for ${def.label}`);
    const entry = v.recipe ? visuals.get(v.recipe) : undefined;
    const out: THREE.Mesh[] = [];
    const auto = rep === 'auto';
    if (rep === 'mesh' || (auto && entry) || !entry) {
      const lightDisplay = rep === 'mesh' && this.options.lighterDisplay && !!v.shadowMesh && meshesByPath.has(v.shadowMesh);
      const meshes = meshesByPath.get(lightDisplay ? v.shadowMesh! : v.mesh);
      if (!meshes) throw new Error(`3D reference mesh not loaded for ${v.mesh}`);
      const motion = entry?.recipe ?? (garden?.motion ? {
        motion: garden.motion, bake: { height: def.height, metersPerSourceUnit: 1 },
      } : undefined);
      for (const src of meshes) {
        const material = Array.isArray(src.material)
          ? src.material.map((mat) => this.meshMaterial(mat, v.seasonal, motion, garden))
          : this.meshMaterial(src.material, v.seasonal, motion, garden);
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
      const lighter = rep === 'mesh' && v.shadowMesh && !lightDisplay ? meshesByPath.get(v.shadowMesh) : undefined;
      if (lighter) {
        // The display mesh keeps its look but stops casting; the lighter derivative (same model, same pivot) casts for it.
        for (const m of group.children) if (m.userData.visual && (m as THREE.Mesh).isMesh) (m as THREE.Mesh).castShadow = false;
        for (const src of lighter) {
          const s = new THREE.Mesh(src.geometry, src.material);
          s.position.copy(src.position);
          s.quaternion.copy(src.quaternion);
          s.scale.copy(src.scale);
          s.castShadow = true;
          s.receiveShadow = false;
          s.layers.set(SHADOW_ONLY_LAYER);
          s.userData.visual = true;
          s.userData.lod = 'shadow-caster';
          group.add(s);
        }
      }
      if (!auto || !entry) return out;
    }
    if (!entry || !v.recipe) return out;
    const recipeId = v.recipe;
    const key = `${recipeId}:${rep}:${garden?.crown ?? ''}:${garden?.bark ?? ''}:${garden?.dye ?? ''}`;
    let mat = this.mats.get(key);
    if (!mat) {
      filterColor(entry, this.options.filter, this.options.anisotropy);
      mat = createImpostorMaterial({
        glaze: garden ? shader => glazeTree(shader, this.lib, garden) : undefined,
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

  private meshMaterial(src: THREE.Material, seasonal: boolean, recipe?: Parameters<typeof extendMeshShader>[1], garden?: Garden): THREE.Material {
    const key = `${recipe?.bake.height ?? 'mesh-only'}:${src.uuid}:${seasonal}:${garden ? [garden.crown, garden.bark, garden.dye].join() : ''}`;
    let mat = this.meshMats.get(key);
    if (!mat) {
      const base = (src as THREE.MeshStandardMaterial).clone();
      base.defines = { ...base.defines };
      if (this.options.cutaway) base.defines.PB_CUTAWAY = '';
      base.defines.PB_WEATHER = ''; // crowns carry snow and wet
      if (seasonal) base.defines.PB_DECIDUOUS = '';
      const windOn = this.options.wind;
      const gain = this.options.windGain;
      patchWorldShader(base, this.lib.uniforms, shader => {
        if (windOn && recipe) extendMeshShader(shader, recipe, gain);
        if (garden) glazeTree(shader, this.lib, garden);
      });
      base.customProgramCacheKey = () => `pb-mesh-hybrid-v3-${Number(windOn && !!recipe)}-${Number(!!garden)}`;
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
