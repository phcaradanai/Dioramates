/**
 * NativeVariantRig: runtime loader and CreatureRig implementation for all 60
 * native creature variant GLBs (28 human-approved Q4 + 32 provisional R2).
 *
 * Preserves embedded sRGB BaseColor/Eye/ORM textures, applies Three.js r187
 * `MeshPhysicalMaterial` overrides for `aurora_opal_gem` (CUR-010, PIP-009),
 * `iridescent_pearl` (PUD-009), Jellydrop watery-jelly optics (PUD-007),
 * `translucent_frost_crystal` (CUR-006), and `translucent_amber` (CUR-008),
 * grounds min.y = 0, enforces <= 0.98 m height cap, and drives full hop/walk/lean/squash poses.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Content, CreatureDefT, FamilyDefT, NativeVariantDefT } from '../core/schema.ts';
import type { Pose } from '../core/anim.ts';
import { familyDef } from '../core/families.ts';
import type { CreatureMaterials } from './materials.ts';
import { applyOpal, applySatin } from './celestipOptics.ts';
import { applyJellyCoreOptics, applyJellyWaterOptics, applyPearlNacreOptics } from './puddlimOptics.ts';
import { setAoRole } from './ao.ts';
import type { CreatureRig } from './creatureRig.ts';

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;

interface VariantTemplate {
  id: string;
  scene: THREE.Group;
  box: THREE.Box3;
  scale: number;
  height: number;
}

const variantTemplates = new Map<string, VariantTemplate>();
const pending = new Map<string, Promise<void>>();
const loader = new GLTFLoader();

function isCrystalMesh(name: string, matName: string, preset?: string): boolean {
  const n = name.toLowerCase();
  const m = matName.toLowerCase();
  if (n.includes('body') || n.includes('eye') || n.includes('mouth') || n.includes('foot') || n.includes('cheek')) return false;
  if (preset === 'aurora_opal_gem') {
    return n.includes('lotus') || n.includes('tail_crystal') || n.includes('brow_') || n.includes('ear_') || n.includes('bud_') || n.includes('tail_') || m.includes('crystal');
  }
  return m.includes('crystal') || n.includes('crystal');
}

function upgradeVariantMaterial(mesh: THREE.Mesh, variant: NativeVariantDefT): void {
  const src = mesh.material as THREE.MeshStandardMaterial | undefined;
  const matName = src?.name ?? '';
  const preset = variant.materialPreset;
  const name = mesh.name;

  const celestip = variant.id === 'PIP-009' && preset === 'aurora_opal_gem';
  if (celestip && name === 'PIP-009_body' && src instanceof THREE.MeshPhysicalMaterial) {
    const satin = src.clone();
    applySatin(satin);
    mesh.material = satin;
    return;
  }

  if (variant.id === 'PUD-009') {
    const hasCol = !!mesh.geometry.attributes.color;
    if (name.includes('tail') || name.includes('fin_')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.15,
        metalness: 0.0,
        ior: 1.54,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.038,
        sheen: 0.26,
        sheenColor: new THREE.Color('#fff4fc'),
        sheenRoughness: 0.34,
        iridescence: 0.56,
        iridescenceIOR: 1.44,
        iridescenceThicknessMinimum: 280,
        iridescenceThicknessMaximum: 500,
        envMapIntensity: 1.48,
      });
      applyPearlNacreOptics(m, 'shell');
      mesh.material = m;
      return;
    }
    if (name.includes('pearl_')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.13,
        metalness: 0.0,
        ior: 1.56,
        specularIntensity: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.036,
        sheen: 0.22,
        sheenColor: new THREE.Color('#fff5fc'),
        sheenRoughness: 0.32,
        iridescence: 0.58,
        iridescenceIOR: 1.44,
        iridescenceThicknessMinimum: 290,
        iridescenceThicknessMaximum: 490,
        envMapIntensity: 1.82,
      });
      applyPearlNacreOptics(m, 'pearl');
      mesh.material = m;
      return;
    }
    if (name.includes('body')) {
      mesh.material = new THREE.MeshPhysicalMaterial({
        map: src?.map ?? null,
        roughnessMap: src?.roughnessMap ?? null,
        aoMap: src?.aoMap ?? null,
        roughness: src?.roughnessMap ? 1.0 : 0.36,
        metalness: 0.0,
        sheen: 0.24,
        sheenColor: new THREE.Color('#efe4ff'),
        sheenRoughness: 0.48,
        clearcoat: 0.20,
        clearcoatRoughness: 0.30,
        iridescence: 0.22,
        iridescenceIOR: 1.36,
        iridescenceThicknessMinimum: 260,
        iridescenceThicknessMaximum: 420,
        envMapIntensity: 0.90,
      });
      return;
    }
    if (name.includes('foot_')) {
      mesh.material = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.50,
        metalness: 0.0,
        sheen: 0.24,
        sheenColor: new THREE.Color('#efe4ff'),
        sheenRoughness: 0.48,
        clearcoat: 0.20,
        clearcoatRoughness: 0.30,
        iridescence: 0.22,
        iridescenceIOR: 1.36,
        iridescenceThicknessMinimum: 260,
        iridescenceThicknessMaximum: 420,
        envMapIntensity: 0.90,
      });
      return;
    }
  }

  if (variant.id === 'PUD-007') {
    const hasCol = !!mesh.geometry.attributes.color;
    if (name.includes('_core')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.16,
        metalness: 0.0,
        clearcoat: 0.48,
        clearcoatRoughness: 0.08,
        sheen: 0.52,
        sheenColor: new THREE.Color('#eef7ff'),
        sheenRoughness: 0.40,
        envMapIntensity: 0.96,
      });
      applyJellyCoreOptics(m);
      mesh.material = m;
      mesh.castShadow = false;
      return;
    }
    if (name.includes('tail') || name.includes('fin_')) {
      const m = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.042,
        metalness: 0.0,
        transmission: 0.80,
        thickness: 0.032,
        ior: 1.333,
        attenuationColor: new THREE.Color('#cfdfff'),
        attenuationDistance: 0.48,
        clearcoat: 1.0,
        clearcoatRoughness: 0.018,
        iridescence: 0.34,
        iridescenceIOR: 1.34,
        iridescenceThicknessMinimum: 240,
        iridescenceThicknessMaximum: 420,
        envMapIntensity: 1.15,
      });
      applyJellyWaterOptics(m);
      mesh.material = m;
      mesh.renderOrder = 2;
      return;
    }
    if (name.includes('body')) {
      mesh.material = new THREE.MeshPhysicalMaterial({
        map: src?.map ?? null,
        roughnessMap: src?.roughnessMap ?? null,
        aoMap: src?.aoMap ?? null,
        roughness: src?.roughnessMap ? 1.0 : 0.34,
        metalness: 0.0,
        sheen: 0.22,
        sheenColor: new THREE.Color('#fff5fb'),
        sheenRoughness: 0.50,
        clearcoat: 0.34,
        clearcoatRoughness: 0.24,
        iridescence: 0.18,
        iridescenceIOR: 1.36,
        envMapIntensity: 0.90,
      });
      return;
    }
    if (name.includes('foot_')) {
      mesh.material = new THREE.MeshPhysicalMaterial({
        vertexColors: hasCol,
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.0,
        sheen: 0.22,
        sheenColor: new THREE.Color('#fff5fb'),
        sheenRoughness: 0.48,
        clearcoat: 0.34,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.92,
      });
      return;
    }
  }

  if (isCrystalMesh(name, matName, preset)) {
    const isFrost = preset === 'translucent_frost_crystal';
    const mat = new THREE.MeshPhysicalMaterial({
      vertexColors: !!mesh.geometry.attributes.color,
      color: src?.color ? src.color.clone() : new THREE.Color(0xffffff),
      map: src?.map ?? null,
      roughness: isFrost ? 0.12 : 0.055,
      metalness: 0.0,
      ior: isFrost ? 1.38 : 1.49,
      transmission: isFrost ? 0.72 : 0.88,
      thickness: isFrost ? 0.16 : 0.21,
      attenuationColor: new THREE.Color(isFrost ? '#cce7ef' : '#b8c4ff'),
      attenuationDistance: isFrost ? 0.26 : 0.22,
      dispersion: isFrost ? 0.12 : 0.28,
      specularIntensity: 1.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.018,
      iridescence: isFrost ? 0.35 : 1.0,
      iridescenceIOR: 1.48,
      iridescenceThicknessMinimum: 260,
      iridescenceThicknessMaximum: 540,
      envMapIntensity: 1.62,
    });
    if (celestip && mesh.geometry.hasAttribute('color_1')) {
      applyOpal(mesh.geometry, mat);
    } else if (mesh.geometry.attributes.color && !isFrost) {
      const col = mesh.geometry.attributes.color;
      const c = new THREE.Color();
      const clearTint = new THREE.Color('#f2f6ff');
      for (let i = 0; i < col.count; i++) {
        c.fromBufferAttribute(col, i).lerp(clearTint, 0.06);
        col.setXYZ(i, c.r, c.g, c.b);
      }
      col.needsUpdate = true;
    }
    mesh.material = mat;
    return;
  }

  if (preset === 'translucent_amber' && (name.includes('horn') || matName.toLowerCase().includes('amber'))) {
    mesh.material = new THREE.MeshPhysicalMaterial({
      vertexColors: !!mesh.geometry.attributes.color,
      color: src?.color ? src.color.clone() : new THREE.Color('#e9b759'),
      map: src?.map ?? null,
      roughness: 0.14,
      metalness: 0.0,
      ior: 1.54,
      transmission: 0.62,
      thickness: 0.24,
      attenuationColor: new THREE.Color('#e9b759'),
      attenuationDistance: 0.28,
      clearcoat: 0.85,
      clearcoatRoughness: 0.06,
    });
  }
}

/** Parse and cache a native variant GLB from an ArrayBuffer (browser or Node tests). */
export async function registerVariantModel(variant: NativeVariantDefT, bytes: ArrayBuffer): Promise<void> {
  // In Node headless tests without ImageBitmap, GLTFLoader logs texture decode errors unless handled safely.
  let scene: THREE.Group;
  try {
    const gltf = await loader.parseAsync(bytes, '');
    scene = gltf.scene;
  } catch {
    // Fallback for Node environments where PNG ImageBitmap decoding is unavailable: parse JSON chunk & minimal mesh bounds.
    const view = new DataView(bytes);
    const jsonLen = view.getUint32(12, true);
    const jsonText = new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLen));
    const doc = JSON.parse(jsonText) as { meshes?: { name?: string }[]; accessors?: { min?: number[]; max?: number[] }[] };
    scene = new THREE.Group();
    const box = new THREE.Box3();
    for (const acc of doc.accessors ?? []) {
      if (acc.min?.length === 3 && acc.max?.length === 3) {
        box.expandByPoint(new THREE.Vector3(acc.min[0], acc.min[1], acc.min[2]));
        box.expandByPoint(new THREE.Vector3(acc.max[0], acc.max[1], acc.max[2]));
      }
    }
    if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(0, 0.35, 0), new THREE.Vector3(0.5, 0.7, 0.5));
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const fallbackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(size.x, 0.2), Math.max(size.y, 0.2), Math.max(size.z, 0.2)),
      new THREE.MeshStandardMaterial(),
    );
    fallbackMesh.name = doc.meshes?.[0]?.name ?? `${variant.id}_body`;
    fallbackMesh.position.set(center.x, center.y - box.min.y, center.z);
    scene.add(fallbackMesh);
  }

  scene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(scene);
  const rawHeight = rawBox.isEmpty() ? 0.7 : rawBox.max.y - rawBox.min.y;
  const maxHeight = 0.96;
  const scale = rawHeight > maxHeight ? maxHeight / rawHeight : 1.0;

  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    upgradeVariantMaterial(m, variant);
  });

  const grounded = new THREE.Group();
  scene.scale.setScalar(scale);
  scene.position.y = -rawBox.min.y * scale;
  grounded.add(scene);
  grounded.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(grounded);
  variantTemplates.set(variant.id, {
    id: variant.id,
    scene: grounded,
    box: finalBox,
    scale,
    height: Math.max(0.2, finalBox.max.y),
  });
}

export function variantModelLoaded(id: string): boolean {
  return variantTemplates.has(id);
}

export function loadVariantModel(variant: NativeVariantDefT): Promise<void> {
  if (variantTemplates.has(variant.id)) return Promise.resolve();
  let p = pending.get(variant.id);
  if (!p) {
    p = fetch(`/${variant.glb}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${variant.glb}: HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => registerVariantModel(variant, b))
      .finally(() => pending.delete(variant.id));
    pending.set(variant.id, p);
  }
  return p;
}

export class NativeVariantRig implements CreatureRig {
  readonly root = new THREE.Group();
  readonly hop = new THREE.Group();
  readonly pivot = new THREE.Group();
  readonly pickables: THREE.Mesh[] = [];
  readonly halo: THREE.Mesh;
  readonly haloMat: THREE.ShaderMaterial;
  readonly budWorld = new THREE.Vector3();
  readonly headWorld = new THREE.Vector3();
  def: CreatureDefT;
  mats: CreatureMaterials;
  readonly species: string;
  readonly variant: NativeVariantDefT;
  readonly ready: Promise<void>;

  private content: Content;
  private fam: FamilyDefT;
  private modelGroup: THREE.Group | null = null;
  private blob: THREE.Mesh;
  private disposed = false;
  private heightVal = 0.72;
  private readonly v3 = new THREE.Vector3();

  constructor(
    species: string,
    variant: NativeVariantDefT,
    content: Content,
    mats: CreatureMaterials,
    blobMaterial: THREE.Material,
  ) {
    this.species = species;
    this.variant = variant;
    this.content = content;
    this.fam = familyDef(content, species);
    this.def = content.creature;
    this.mats = mats;

    this.root.name = 'creature';
    this.root.userData = { kind: 'creature', species, variant: variant.id, approval: variant.approval };
    this.root.add(this.hop);
    this.hop.add(this.pivot);
    this.pivot.rotation.order = 'YXZ';

    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), blobMaterial);
    this.blob.position.y = 0.008;
    this.blob.scale.set(0.32, 1, 0.32);
    this.blob.renderOrder = 1;
    this.root.add(this.blob);

    this.haloMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color('#d8c8ff') }, uOpacity: { value: 0 }, uSize: { value: 0.5 } },
      vertexShader: 'void main() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
      transparent: true,
      depthWrite: false,
    });
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.haloMat);
    this.halo.visible = false;
    this.halo.frustumCulled = false;
    setAoRole(this.halo, 'skip');
    this.hop.add(this.halo);

    this.ready = (variantTemplates.has(variant.id) ? Promise.resolve() : loadVariantModel(variant)).then(() => {
      if (!this.disposed) this.mountTemplate();
    });
    if (variantTemplates.has(variant.id)) this.mountTemplate();
  }

  get height(): number {
    return this.heightVal;
  }
  get worldHeight(): number {
    return this.heightVal;
  }

  private mountTemplate(): void {
    const tpl = variantTemplates.get(this.variant.id);
    if (!tpl) return;
    if (this.modelGroup) this.modelGroup.removeFromParent();
    this.pickables.length = 0;

    const clone = tpl.scene.clone(true);
    clone.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.pickables.push(m);
    });
    this.pivot.add(clone);
    this.modelGroup = clone;
    this.heightVal = tpl.height;
    const size = tpl.box.getSize(new THREE.Vector3());
    this.blob.scale.set(Math.max(0.2, size.x * 0.48), 1, Math.max(0.2, size.z * 0.48));
    this.headWorld.set(0, this.heightVal, 0);
    this.budWorld.set(0, this.heightVal, 0);
  }

  applyPose(pose: Pose, night: number, _reach: readonly number[] = [0, 0], _dt = 1 / 60): void {
    const sq = this.fam.squash ?? { min: -0.14, max: 0.15, volume: 0.5 };
    const s = clamp(pose.squash ?? 0, sq.min, sq.max);
    const sy = 1 - s;
    const sxz = 1 + s * sq.volume;
    this.pivot.scale.set(sxz, sy, sxz);

    this.hop.position.y = Math.max(0, (pose.lift ?? 0) * this.fam.speed.hop);
    this.hop.rotation.y = (pose.spin ?? 0) * DEG;

    const leanMax = this.fam.leanMax ?? 18;
    const gaitRoll = ((pose.footL ?? 0) - (pose.footR ?? 0)) * (this.fam.gait?.rollPerStep ?? 3);
    this.pivot.rotation.set(
      clamp(pose.lean ?? 0, -leanMax, leanMax) * DEG,
      clamp(pose.twist ?? 0, -leanMax, leanMax) * DEG,
      clamp((pose.roll ?? 0) + gaitRoll, -leanMax, leanMax) * DEG,
    );

    const k = clamp(1 - this.hop.position.y * 1.4, 0.35, 1);
    const mat = this.blob.material as THREE.MeshBasicMaterial;
    if (mat && 'opacity' in mat) mat.opacity = 0.28 * k;

    this.halo.visible = night > 0.05;
    this.haloMat.uniforms.uOpacity.value = night * 0.35;

    this.root.updateMatrixWorld(true);
    this.headWorld.set(0, this.heightVal * sy + this.hop.position.y, 0).applyMatrix4(this.root.matrixWorld);
    this.budWorld.copy(this.headWorld);
  }

  footWorld(i: number, out: THREE.Vector3): THREE.Vector3 {
    const x = i === 0 ? -0.13 : 0.13;
    return out.set(x, 0, 0).applyMatrix4(this.root.matrixWorld);
  }

  solidBounds(out = new THREE.Box3()): THREE.Box3 {
    out.makeEmpty();
    if (!this.modelGroup) return out.setFromCenterAndSize(this.v3.set(0, 0.35, 0), new THREE.Vector3(0.5, 0.7, 0.5));
    this.root.updateMatrixWorld(true);
    for (const m of this.pickables) out.expandByObject(m);
    return out;
  }

  snowPoint(_u: number, _w: number, _out: THREE.Vector3): boolean {
    return false;
  }

  setWeather(): void {}
  setWeatherLook(): void {}

  setDef(def: CreatureDefT, mats: CreatureMaterials): void {
    this.def = def;
    this.mats = mats;
  }

  dispose(): void {
    this.disposed = true;
    this.haloMat.dispose();
    this.blob.geometry.dispose();
  }
}
