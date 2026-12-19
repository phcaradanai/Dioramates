/**
 * Geometry from authored GLBs and part recipes is merged per material and shared by every placement
 * of a variant. Rendering is independent of the common placement, collider and anchor contract.
 */
import { owningHabitat } from '../core/worldLayout.ts';
import * as THREE from 'three';
import type { Content, ObjectDefT, RepresentationT } from '../core/schema.ts';
import type { ResolvedSlot } from '../core/tiles.ts';
import { bakeContactAO, buildPart, mergeAll, setSway, type GeoStandards } from './geometry.ts';
import type { MaterialLibrary } from './materials.ts';
import { modelParts } from './propModels.ts';
import { VisualFactory, visualLod } from './visual.ts';

export interface PropView {
  key: string;
  tileId: string;
  slotId: string;
  objectId: string;
  variant: string;
  def: ObjectDefT;
  slot: ResolvedSlot;
  group: THREE.Group;
  pickables: THREE.Mesh[];
  rotor?: { group: THREE.Group; speed: number };
  /** Representation actually drawn (hybrid objects only). */
  representation?: RepresentationT;
  autoMesh?: boolean;
}

interface CachedGeo {
  material: string;
  geometry: THREE.BufferGeometry;
  castShadow: boolean;
  rotates: boolean;
}

export function geoStandards(content: Content): GeoStandards {
  const g = content.standards.geometry;
  return { sphereSegments: g.sphereSegments, latheSegments: g.latheSegments, ground: g.vertexAO.ground, downFacing: g.vertexAO.downFacing, tessellation: g.tessellation };
}

export class PropFactory {
  private cache = new Map<string, CachedGeo[]>();
  private blobGeo = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
  readonly blobMaterial: THREE.ShaderMaterial;
  private content: Content;
  private lib: MaterialLibrary;
  readonly visuals: VisualFactory;
  /** Display override for every hybrid object (Studio, desktop); null = each object's own default. */
  representation: RepresentationT | null = null;

  constructor(content: Content, lib: MaterialLibrary) {
    this.content = content;
    this.lib = lib;
    this.visuals = new VisualFactory(lib);
    this.blobMaterial = createBlobMaterial(content.environment.vfx.contactShadow.opacity, content.environment.vfx.contactShadow.softness);
    this.blobMaterial.userData.footScale = content.environment.vfx.contactShadow.footScale;
  }

  setContent(content: Content): void {
    // Tree materials hold local glaze uniforms. Recreate them when Studio edits the palette.
    if (content.materials.gardens || this.content.materials.gardens) this.visuals.invalidate();
    this.content = content;
    this.clearCache();
    const u = this.blobMaterial.uniforms;
    u.uOpacity.value = content.environment.vfx.contactShadow.opacity;
    u.uSoft.value = content.environment.vfx.contactShadow.softness;
    this.blobMaterial.userData.footScale = content.environment.vfx.contactShadow.footScale;
  }

  clearCache(): void {
    for (const list of this.cache.values()) list.forEach((c) => c.geometry.dispose());
    this.cache.clear();
  }

  geometry(objectId: string, variantId: string): CachedGeo[] {
    const key = `${objectId}:${variantId}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    const def = this.content.objects.objects[objectId];
    const variant = def.variants[variantId] ?? def.variants[def.defaultVariant];
    const std = geoStandards(this.content);
    const byMat = new Map<string, { geos: THREE.BufferGeometry[]; cast: boolean }>();
    const moving: typeof byMat = new Map();
    const authored = variant?.model ?? def.model;
    if (authored) {
      const toDesign = 1 / authored.metersPerUnit;
      for (const part of modelParts(authored.path)) {
        const mat = variant?.materials?.[part.material] ?? part.material;
        if (!this.lib.has(mat)) throw new Error(`${authored.path}: unknown object material "${mat}"`);
        const geometry = part.geometry.clone().scale(toDesign, toDesign, toDesign);
        if (def.sway && authored.swayMaterials?.includes(part.material)) setSway(geometry, def.sway.amount, def.sway.speed);
        const entry = byMat.get(mat) ?? { geos: [], cast: true };
        entry.geos.push(geometry);
        byMat.set(mat, entry);
      }
    }
    const parts = variant?.model ? [] : [...(def.model ? [] : def.parts), ...(variant?.decor ?? [])];
    for (const part of parts) {
      const mat = variant?.materials?.[part.material] ?? part.material;
      const geos = buildPart(part, std, def.sway?.amount ?? 0, def.sway?.speed ?? 1);
      const batch = part.id && def.rotor?.parts.includes(part.id) ? moving : byMat;
      const entry = batch.get(mat) ?? { geos: [], cast: false };
      entry.geos.push(...geos);
      entry.cast = entry.cast || part.shadow !== false;
      batch.set(mat, entry);
    }
    const out: CachedGeo[] = [];
    for (const batch of [byMat, moving]) for (const [material, { geos, cast }] of batch) {
      const g = mergeAll(geos);
      bakeContactAO(g, 0, this.content.standards.geometry.vertexAO.ground * 0.8, 0.12);
      g.computeBoundingSphere();
      out.push({ material, geometry: g, castShadow: cast, rotates: batch === moving });
    }
    this.cache.set(key, out);
    return out;
  }

  build(slot: ResolvedSlot): PropView {
    const def = this.content.objects.objects[slot.fill.object];
    const group = new THREE.Group();
    const key = `${slot.tileId}.${slot.slotId}`;
    group.name = `prop:${key}`;
    group.position.set(...slot.pos);
    group.rotation.y = slot.yaw;
    group.scale.setScalar(slot.scale);
    group.userData = { kind: 'prop', key, tileId: slot.tileId, slotId: slot.slotId, objectId: slot.fill.object };
    const pickables: THREE.Mesh[] = [];
    let representation: RepresentationT | undefined;
    let rotor: PropView['rotor'];
    const garden = this.content.materials.gardens?.[owningHabitat(this.content, slot.tileId)];
    if (def.visual) {
      representation = this.representation ?? def.visual.representation;
      pickables.push(...this.visuals.fill(def, group, representation, garden));
    } else {
      for (const c of this.geometry(slot.fill.object, slot.variant)) {
        const mesh = new THREE.Mesh(c.geometry, this.lib.get(garden?.props[c.material] ?? c.material));
        mesh.castShadow = c.castShadow;
        mesh.receiveShadow = true;
        mesh.name = c.material;
        if (c.rotates && def.rotor) {
          if (!rotor) {
            rotor = { group: new THREE.Group(), speed: def.rotor.rate };
            rotor.group.position.set(...def.rotor.pivot);
            group.add(rotor.group);
          }
          mesh.position.copy(rotor.group.position).negate();
          rotor.group.add(mesh);
        } else group.add(mesh);
        pickables.push(mesh);
      }
    }
    // Placements can opt into pond-bed placement individually (same GLB on the dry rim and underwater); the fill flag
    // wins over the object default, exactly as resolveSlots positions it. Submerged props never touch land.
    const submerged = slot.fill.submerged ?? def.submerged ?? false;
    // with the baked ground light the contact shadow is already in the ground texture: no per-prop blob
    if (!def.onWater && !submerged && !this.content.tiles.ground.enabled) {
      const blob = new THREE.Mesh(this.blobGeo, this.blobMaterial);
      blob.scale.setScalar(def.footprint.radius * 1.9 + 0.08);
      blob.position.y = 0.006;
      blob.renderOrder = 1;
      blob.name = 'blob';
      group.add(blob);
    }
    return { key, tileId: slot.tileId, slotId: slot.slotId, objectId: slot.fill.object, variant: slot.variant, def, slot, group, pickables, representation, rotor };
  }

  /**
   * Swap how hybrid props are drawn, in place: only the display children of each prop group change. Position, yaw,
   * scale, collider, navigation, anchors and saves are not touched.
   */
  setRepresentation(rep: RepresentationT | null, views: Iterable<PropView>): void {
    this.representation = rep;
    for (const v of views) {
      if (!v.def.visual) continue;
      for (const child of [...v.group.children]) if (child.userData.visual) v.group.remove(child);
      const next = rep ?? v.def.visual.representation;
      v.pickables.splice(0, v.pickables.length, ...this.visuals.fill(v.def, v.group, next, this.content.materials.gardens?.[owningHabitat(this.content, v.tileId)]));
      v.representation = next;
      v.autoMesh = undefined;
    }
  }

  private readonly lodPos = new THREE.Vector3();

  /** Both representations are ready before enabling `auto`. Switch visibility and its shadow in the same frame. */
  updateLod(camera: THREE.PerspectiveCamera, views: Iterable<PropView>, pxHeight: number): void {
    camera.updateMatrixWorld();
    for (const v of views) {
      if (v.representation !== 'auto') continue;
      v.group.getWorldPosition(this.lodPos);
      const t = visualLod(v.def, camera, pxHeight, this.lodPos, v.group.scale.x, this.visuals.lodOverrides.get(v.objectId));
      const mesh = t >= 1 || (t > 0 && v.autoMesh === true);
      if (v.autoMesh === mesh) continue;
      v.autoMesh = mesh;
      for (const c of v.group.children) {
        const role = c.userData.lod;
        if (role === 'mesh') c.castShadow = c.visible = mesh;
        else if (role === 'sprite') c.visible = !mesh;
        else if (role === 'proxy') c.castShadow = !mesh;
      }
    }
  }

  dispose(): void {
    this.visuals.dispose();
    this.clearCache();
    this.blobGeo.dispose();
    this.blobMaterial.dispose();
  }
}

/** Soft radial contact shadow (multiplicative darkening, no texture). */
export function createBlobMaterial(opacity: number, softness: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: opacity }, uSoft: { value: softness } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity; uniform float uSoft;
      varying vec2 vP;
      void main() {
        float d = length(vP);
        float a = (1.0 - smoothstep(1.0 - uSoft, 1.0, d)) * uOpacity;
        a *= 0.6 + 0.4 * (1.0 - d);
        gl_FragColor = vec4(0.12, 0.09, 0.16, a);
      }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}
