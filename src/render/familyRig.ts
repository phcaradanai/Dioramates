/**
 * FamilyRig: one rig for every frozen GLB body family (Bible 05; pipkin, puddlim, cinderpuff, nimbus, noctule, grubbin),
 * driven by content/creatures/families.json. Same shape as the CurletRig (see creatureRig.ts):
 *   root (ground, yaw) → hop (lift, spin) → pivot (squash from the ground, lean/roll/twist)
 *     → body, face features (eyes, cheeks, mouth scale about their own centre), appendages (ears, horns, wings, tail, nose:
 *       damped springs about their socket); the feet hang on root and follow the gait.
 * Every mesh keeps its rig-space geometry (the GLB's world transform is baked once into a shared template); a part that moves sits in a
 * holder group at its pivot with the mesh offset by −pivot, so mesh-local coordinates equal rig space at rest.
 */
import * as THREE from 'three';
import { eyeShape } from '../core/expression.ts';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Content, CreatureDefT, FamilyDefT, FamilyPartDefT } from '../core/schema.ts';
import type { Pose } from '../core/anim.ts';
import { PREVIEW_STATES, familyDef, previewPose, type PreviewPose, type PreviewState } from '../core/families.ts';
import type { CreatureMaterials } from './materials.ts';
import { bakeAO, ensureColor, setSway } from './geometry.ts';
import { setAoRole } from './ao.ts';
import { COAT_PATTERN_GLSL, COAT_PATTERN_ID, type CoatPattern } from './coatPattern.ts';
import { CR_COAT_COLOR, CR_COAT_ROUGHNESS } from './creature.ts';
import type { CreatureRig } from './creatureRig.ts';
import { standardizeFace } from './creatureFaceDesign.ts';

export { PREVIEW_STATES };
export type { PreviewPose, PreviewState };

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;

// ───────────────────────────────────────────── templates (parsed once per family, shared by every rig)

interface RawMesh {
  name: string;
  /** name of the group the mesh sits in (e.g. pipkin_ear_l for pipkin_ear_l_1), '' when it hangs on the model root */
  parent: string;
  geometry: THREE.BufferGeometry;
  color: THREE.Color;
  materialName: string;
}

interface Template {
  id: string;
  meshes: RawMesh[];
  sockets: Map<string, THREE.Vector3>;
  box: THREE.Box3;
  /** geometries with vertex AO baked, per (mesh, strength, downFacing); shared and never disposed by a rig */
  baked: Map<string, THREE.BufferGeometry>;
}

/** Sockets are found by 'socket_head_top' and 'head-top' alike */
const socketKey = (name: string): string => name.replace(/^socket_/, '').replace(/-/g, '_');

/** Pose lift (animation units) the walk bob reaches without the feet leaving the ground */
const FOOT_BOB = 0.03;

const templates = new Map<string, Template>();
const pending = new Map<string, Promise<void>>();
const loader = new GLTFLoader();

/** Parse a family's runtime GLB bytes into its shared template (the browser fetches them; Node tests read the file). */
export async function registerFamilyModel(id: string, bytes: ArrayBuffer): Promise<void> {
  const { scene } = await loader.parseAsync(bytes, '');
  scene.updateMatrixWorld(true);
  const meshes: RawMesh[] = [];
  const sockets = new Map<string, THREE.Vector3>();
  scene.traverse((node) => {
    if (node.name.startsWith('socket_')) sockets.set(socketKey(node.name), node.getWorldPosition(new THREE.Vector3()));
    const m = node as THREE.Mesh;
    if (!m.isMesh) return;
    if (Array.isArray(m.material)) throw new Error(`${id}: use one material per mesh`);
    const src = m.geometry;
    const g = new THREE.BufferGeometry();
    if (src.index) g.setIndex(src.index.clone());
    const n = src.attributes.position.count;
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) {
      const a = src.getAttribute(name === 'color' ? 'color' : name);
      if (!a) continue;
      const out = new Float32Array(n * size);
      for (let i = 0; i < n; i++) {
        out[i * size] = a.getX(i);
        out[i * size + 1] = a.getY(i);
        if (size > 2) out[i * size + 2] = a.getZ(i);
      }
      g.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.applyMatrix4(m.matrixWorld);
    g.computeBoundingBox();
    const p = m.parent;
    const mat = m.material as THREE.MeshStandardMaterial;
    meshes.push({ name: m.name, parent: p && p.name && !p.name.endsWith('_root') && p.type !== 'Scene' ? p.name : '', geometry: g, color: mat.color.clone(), materialName: mat.name });
  });
  if (!meshes.length) throw new Error(`${id}: the model has no meshes`);
  const box = new THREE.Box3();
  for (const m of meshes) box.union(m.geometry.boundingBox!);
  templates.set(id, { id, meshes, sockets, box, baked: new Map() });
}

/** Fetch and parse every glb family's runtime model that is not loaded yet (the browser). Resolves when all are ready. */
export function preloadFamilyModels(content: Pick<Content, 'families'>): Promise<void> {
  const loads: Promise<void>[] = [];
  for (const [id, f] of Object.entries(content.families.families)) if (f.kind === 'glb' && f.model) loads.push(loadFamily(id, f.model.glb));
  return Promise.all(loads).then(() => undefined);
}

function loadFamily(id: string, glb: string): Promise<void> {
  if (templates.has(id)) return Promise.resolve();
  let p = pending.get(id);
  if (!p) {
    p = fetch(`/${glb}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${glb}: HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then((b) => registerFamilyModel(id, b))
      .finally(() => pending.delete(id));
    pending.set(id, p);
  }
  return p;
}

/** Is the family's model parsed and ready to build from? */
export function familyModelLoaded(id: string): boolean {
  return templates.has(id);
}

function bakedGeometry(t: Template, m: RawMesh, ao?: readonly [number, number]): THREE.BufferGeometry {
  const key = `${m.name}|${ao ? `${ao[0]}|${ao[1]}` : '-'}`;
  let g = t.baked.get(key);
  if (!g) {
    g = m.geometry.clone();
    ensureColor(g);
    setSway(g, 0);
    if (ao && ao[0] > 0) bakeAO(g, ao[0], ao[1]);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    t.baked.set(key, g);
  }
  return g;
}

// ───────────────────────────────────────────── rig

interface Holder {
  holder: THREE.Group;
  meshes: THREE.Mesh[];
  /** rest position of the holder (the pivot) in rig space */
  rest: THREE.Vector3;
}

interface FootRig extends Holder {
  gait: number;
}

interface EyeRig extends Holder {
  side: number;
  closedDesign?: boolean;
}

interface PartRig extends Holder {
  def: FamilyPartDefT;
  side: number;
  phase: number;
  /** pitch, yaw, roll springs (degrees) */
  x: [number, number, number];
  v: [number, number, number];
}

const ZERO_MAT3 = new THREE.Matrix3();

export class FamilyRig implements CreatureRig {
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
  /** Resolves when the model is parsed and the rig is built (applyPose before that is a no-op) */
  ready: Promise<void>;
  readonly species: string;

  private content: Content;
  private fam: FamilyDefT;
  private pattern?: CoatPattern;
  private tpl: Template | null = null;
  private built: THREE.Object3D[] = [];
  private clones: THREE.Material[] = [];
  private body: THREE.Mesh | null = null;
  private eyes: EyeRig[] = [];
  private cheeks: Holder[] = [];
  private mouth: Holder | null = null;
  private feet: FootRig[] = [];
  private parts: PartRig[] = [];
  private blob: THREE.Mesh;
  private blobR = new THREE.Vector2(0.3, 0.3);
  private headTop = new THREE.Vector3();
  private cheekMat: THREE.MeshStandardMaterial | null = null;
  private disposed = false;
  private clock = 0;
  private lastLift = NaN;
  private readonly wx = { value: new THREE.Vector4() };
  private readonly wxLook = { value: new THREE.Vector4() };
  private readonly v3 = new THREE.Vector3();
  private readonly design: boolean;
  private snowSites: { mesh: THREE.Mesh; idx: Uint32Array }[] = [];

  constructor(species: string, content: Content, mats: CreatureMaterials, blobMaterial: THREE.Material, pattern?: CoatPattern, design = true) {
    this.design = design;
    this.species = species;
    this.content = content;
    this.fam = familyDef(content, species);
    this.def = content.creature;
    this.mats = mats;
    this.pattern = pattern;
    this.root.name = 'creature';
    this.root.userData = { kind: 'creature', species };
    this.root.add(this.hop);
    this.hop.add(this.pivot);
    this.pivot.rotation.order = 'YXZ';
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), blobMaterial);
    this.blob.position.y = 0.008;
    this.blob.renderOrder = 1;
    this.root.add(this.blob);
    this.haloMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 }, uSize: { value: 0.5 } },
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
    const f = this.fam;
    if (!f.model) throw new Error(`family ${species} has no model`);
    this.ready = (templates.has(species) ? Promise.resolve() : loadFamily(species, f.model.glb)).then(() => {
      if (!this.disposed) this.build();
    });
    if (templates.has(species)) this.build();
  }

  /** Standing height in rig units = metres (the family root is never scaled) */
  get height(): number {
    return this.tpl ? this.tpl.box.max.y : this.fam.collider.height;
  }
  get worldHeight(): number {
    return this.height * this.root.scale.y;
  }

  // ───────────────────────────────────────────── build

  private find(t: Template, node: string): RawMesh[] {
    return t.meshes.filter((m) => m.name === node || m.parent === node);
  }

  private boxOf(ms: RawMesh[]): THREE.Box3 {
    const b = new THREE.Box3();
    for (const m of ms) b.union(m.geometry.boundingBox!);
    return b;
  }

  private teardown(): void {
    for (const o of this.built) o.removeFromParent();
    this.built = [];
    for (const m of this.clones) m.dispose();
    this.clones = [];
    this.pickables.length = 0;
    this.eyes = [];
    this.cheeks = [];
    this.mouth = null;
    this.feet = [];
    this.parts = [];
    this.snowSites = [];
    this.body = null;
    this.cheekMat = null;
    this.coatCache.clear();
  }

  private build(): void {
    const t = templates.get(this.species);
    if (!t) return;
    this.teardown();
    this.tpl = t;
    this.fam = familyDef(this.content, this.species);
    const f = this.fam;
    const used = new Set<RawMesh>();
    const take = (node: string): RawMesh[] => {
      const ms = this.find(t, node).filter((m) => !used.has(m));
      if (!ms.length) throw new Error(`family ${this.species}: the model has no node "${node}"`);
      for (const m of ms) used.add(m);
      return ms;
    };
    const mkMesh = (m: RawMesh, mat: THREE.Material, ao?: readonly [number, number]): THREE.Mesh => {
      const mesh = new THREE.Mesh(bakedGeometry(t, m, ao), mat);
      mesh.name = m.name;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    };
    const mount = (ms: RawMesh[], parent: THREE.Object3D, mat: (m: RawMesh) => THREE.Material, ao?: readonly [number, number], pivot?: THREE.Vector3): Holder => {
      const rest = pivot ? pivot.clone() : this.boxOf(ms).getCenter(new THREE.Vector3());
      const holder = new THREE.Group();
      holder.name = ms[0].parent || ms[0].name;
      holder.position.copy(rest);
      const meshes = ms.map((m) => {
        const mesh = mkMesh(m, mat(m), ao);
        mesh.position.copy(rest).negate();
        holder.add(mesh);
        return mesh;
      });
      parent.add(holder);
      this.built.push(holder);
      return { holder, meshes, rest };
    };

    const coatKind = new Map<RawMesh, string>();
    const coat = (m: RawMesh): THREE.Material => this.coatMaterial(m, coatKind.get(m) ?? 'coat');

    // body
    const bodyMs = take(f.meshes!.body);
    for (const m of bodyMs) coatKind.set(m, 'body');
    const body = mount(bodyMs, this.pivot, coat, f.ao?.body, new THREE.Vector3());
    this.body = body.meshes[0];
    this.pickables.push(...body.meshes);
    // feet (on root)
    for (const fd of f.meshes!.feet) {
      const ms = take(fd.node);
      for (const m of ms) coatKind.set(m, 'feet');
      const h = mount(ms, this.root, coat, f.ao?.feet);
      this.feet.push({ ...h, gait: fd.gait });
    }
    // face
    const face = f.face!;
    const inkMat = (): THREE.Material => this.mats.eye;
    const eyeHolders = face.eyes.map((n) => mount(take(n), this.pivot, inkMat));
    for (const h of eyeHolders) this.eyes.push({ ...h, side: Math.sign(h.rest.x) || 1 });
    if (face.mouth) this.mouth = mount(take(face.mouth), this.pivot, inkMat);
    const cheek = this.cheekMaterial();
    for (const n of face.cheeks) this.cheeks.push(mount(take(n), this.pivot, () => cheek));
    // appendages
    for (const p of f.parts) {
      const pivot = t.sockets.get(socketKey(p.pivot));
      if (!pivot) throw new Error(`family ${this.species}: the model has no socket "${p.pivot}"`);
      const ms = take(p.node);
      for (const m of ms) coatKind.set(m, 'coat');
      const h = mount(ms, this.pivot, coat, undefined, pivot);
      this.parts.push({ ...h, def: p, side: Math.sign(pivot.x) || 1, phase: this.parts.length * 0.9, x: [0, 0, 0], v: [0, 0, 0] });
      this.pickables.push(...h.meshes);
    }
    // anything the content does not name stays as a static part of the body so no geometry goes missing
    for (const m of t.meshes) {
      if (used.has(m)) continue;
      const h = mount([m], this.pivot, coat, undefined, new THREE.Vector3());
      this.pickables.push(...h.meshes);
    }
    if (this.design) {
      // Work in the detached pivot's authored metre coordinates.
      this.pivot.removeFromParent();
      this.pivot.position.set(0, 0, 0);
      this.pivot.rotation.set(0, 0, 0);
      this.pivot.scale.setScalar(1);
      standardizeFace(this.pivot, f, this.content.families.design.face);
      this.eyes = []; this.cheeks = []; this.mouth = null;
      const groups = this.pivot.children.filter((n) => n.userData.designRole);
      let blush: THREE.MeshStandardMaterial | undefined;
      for (const group of groups) {
        const role = group.userData.designRole;
        const wrapper = new THREE.Group();
        wrapper.position.copy(group.position);
        group.position.set(0, 0, 0);
        wrapper.add(group); this.pivot.add(wrapper); this.built.push(wrapper);
        const meshes: THREE.Mesh[] = [];
        group.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (!mesh.isMesh) return;
          meshes.push(mesh);
          if (mesh.userData.designMaterial === 'eye') mesh.material = this.mats.eye;
          if (mesh.userData.designMaterial === 'cheek') {
            if (!blush) {
              blush = this.mats.cheek.clone(); blush.vertexColors = true;
              blush.transparent = true; blush.depthWrite = false; this.clones.push(blush);
            }
            mesh.material = blush;
          }
        });
        const h = { holder: wrapper, meshes, rest: wrapper.position.clone() };
        if (role === 'eye') this.eyes.push({ ...h, side: group.userData.designSide, closedDesign: group.userData.closedDesign });
        else if (role === 'mouth') this.mouth = h;
        else if (role === 'cheek') this.cheeks.push(h);
      }
      this.hop.add(this.pivot);
    }
    const sp = t.sockets.get('head_top');
    this.headTop.copy(sp ?? new THREE.Vector3(0, t.box.max.y, 0));
    const bb = this.boxOf([...bodyMs, ...f.meshes!.feet.flatMap((fd) => this.find(t, fd.node))]);
    const c = bb.getCenter(new THREE.Vector3());
    this.blob.position.set(c.x, 0.008, c.z);
    this.blobR.set((bb.max.x - bb.min.x) / 2, (bb.max.z - bb.min.z) / 2);
    this.patchCoats(t, f);
    this.applyPose({}, 0);
  }

  private cheekMaterial(): THREE.Material {
    const src = this.mats.cheek;
    const base = src.onBeforeCompile;
    const clone = src.clone();
    clone.onBeforeCompile = (shader, renderer) => base.call(src, shader, renderer);
    clone.customProgramCacheKey = () => src.customProgramCacheKey();
    const rm = this.tpl!.meshes.find((m) => this.fam.face!.cheeks.includes(m.name));
    if (rm) clone.color.copy(rm.color);
    this.cheekMat = clone;
    this.clones.push(clone);
    return clone;
  }

  private coatCache = new Map<string, THREE.MeshStandardMaterial>();

  /** A per-rig clone of the role template (body or feet) in the GLB's colour; the weather shading is injected in patchCoats. */
  private coatMaterial(m: RawMesh, kind: string): THREE.Material {
    const key = `${kind}|${m.materialName}`;
    let mat = this.coatCache.get(key);
    if (!mat) {
      mat = (kind === 'feet' ? this.mats.feet : this.mats.body).clone();
      mat.color.copy(m.color);
      mat.userData.coatKind = kind;
      this.coatCache.set(key, mat);
      this.clones.push(mat);
    }
    return mat;
  }

  private patchCoats(t: Template, f: FamilyDefT): void {
    const bodyMs = this.find(t, f.meshes!.body);
    const bb = this.boxOf(bodyMs);
    const face = f.face!;
    const faceMs = [...face.eyes, ...face.cheeks, ...(face.mouth ? [face.mouth] : [])].flatMap((n) => this.find(t, n));
    const fb = this.boxOf(faceMs);
    const eyeB = this.boxOf(face.eyes.flatMap((n) => this.find(t, n)));
    const faceZ = t.sockets.get('face_center')?.z ?? bb.max.z * 0.8;
    const bodyMin = bb.min.y;
    const bodyInv = 1 / Math.max(1e-4, bb.max.y - bb.min.y);
    const faceY0 = fb.min.y - 0.01;
    const faceY1 = eyeB.max.y + 0.02;
    const faceZ0 = faceZ * 0.45;
    const consts =
      `const float PB_CR_BODY_MIN = ${bodyMin.toFixed(4)};\n` +
      `const float PB_CR_BODY_INV = ${bodyInv.toFixed(4)};\n` +
      `const float PB_CR_FACE_Y0 = ${faceY0.toFixed(4)};\n` +
      `const float PB_CR_FACE_Y1 = ${faceY1.toFixed(4)};\n` +
      `const float PB_CR_FACE_Z0 = ${faceZ0.toFixed(4)};\n`;
    const key = `pb-world-v9-crwx:${bodyMin.toFixed(4)}|${bodyInv.toFixed(4)}|${faceY0.toFixed(4)}|${faceY1.toFixed(4)}|${faceZ0.toFixed(4)}`;
    const rot = { value: ZERO_MAT3 };
    const ofs = { value: new THREE.Vector3() };
    for (const [ck, clone] of this.coatCache) {
      const kind = ck.split('|')[0];
      const src = (kind === 'feet' ? this.mats.feet : this.mats.body) as THREE.MeshStandardMaterial;
      const base = src.onBeforeCompile;
      const pattern = kind === 'body' && this.pattern ? COAT_PATTERN_ID[this.pattern] : 0;
      clone.onBeforeCompile = (shader, renderer) => {
        base.call(src, shader, renderer);
        shader.uniforms.uCreatureWx = this.wx;
        shader.uniforms.uCreatureWxLook = this.wxLook;
        shader.uniforms.uCrRot = rot;
        shader.uniforms.uCrOfs = ofs;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCrLocal;\nvarying vec3 vCrNor;\nuniform mat3 uCrRot;\nuniform vec3 uCrOfs;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrLocal = uCrRot * transformed + uCrOfs;')
          .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvCrNor = uCrRot * objectNormal;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCrLocal;\nvarying vec3 vCrNor;\nuniform vec4 uCreatureWx;\nuniform vec4 uCreatureWxLook;\n' + consts + (pattern ? COAT_PATTERN_GLSL : ''))
          .replace('#include <color_fragment>', CR_COAT_COLOR)
          .replace('#include <roughnessmap_fragment>', CR_COAT_ROUGHNESS);
        if (pattern) {
          shader.uniforms.uCoatPattern = { value: pattern };
          shader.uniforms.uCoatPatternTint = { value: this.mats.eye.color };
          shader.fragmentShader = shader.fragmentShader.replace(
            'float crGrain',
            'diffuseColor.rgb = mix(diffuseColor.rgb, uCoatPatternTint, 0.56 * pbCoatMotif(vCrLocal, crHf));\nfloat crGrain',
          );
        }
      };
      clone.customProgramCacheKey = () => (pattern ? `${key}:pattern` : key);
    }
  }

  setDef(def: CreatureDefT, mats: CreatureMaterials, pattern?: CoatPattern): void {
    this.def = def;
    this.mats = mats;
    this.pattern = pattern;
    if (this.tpl) this.build();
  }

  // ───────────────────────────────────────────── pose

  /** A deterministic pose and gait reach for a preview state at time t (s); see previewPose in src/core/families.ts */
  previewState(name: PreviewState, t: number): PreviewPose {
    return previewPose(this.content, this.species, name, t);
  }

  applyPose(p: Pose, night: number, reach?: readonly number[], dt = 1 / 60): void {
    void night;
    if (!this.tpl || !this.body) return;
    const f = this.fam;
    const g = (k: string, d = 0): number => p[k] ?? d;
    const K = this.def.scale * f.speed.hop;
    const lift = Math.max(0, g('lift'));
    this.hop.position.y = Math.max(-0.06 * this.def.scale, g('lift') * K);
    this.hop.rotation.y = g('spin') * Math.PI * 2;
    const sq = clamp(g('squash'), f.squash!.min, f.squash!.max);
    const gp = f.gait!;
    const diff = g('footL') - g('footR');
    const stretch = 1 + gp.stretchPerStep * diff;
    const wide = 1 + sq * f.squash!.volume;
    this.pivot.scale.set(wide / stretch, 1 - sq, wide * stretch);
    const lm = f.leanMax!;
    const lean = clamp(g('lean'), -lm, lm);
    this.pivot.rotation.set(lean * DEG, clamp(g('twist'), -lm, lm) * DEG, clamp(g('roll') + gp.rollPerStep * diff, -lm, lm) * DEG);

    // eyes
    const face = f.face!;
    const openBase = g('eyeOpen', 1) * (1 - g('eyeSleep')) * (1 - g('eyeHappy'));
    const peek = g('peek');
    for (const e of this.eyes) {
      if (e.closedDesign) {
        e.holder.position.copy(e.rest);
        continue;
      }
      let open = openBase;
      if (e.side < 0 && peek > 0) open = Math.max(open, peek * 1.05);
      const happy = g('eyeHappy') * (e.side < 0 ? 1 - peek : 1);
      e.holder.scale.set(1 + happy * 0.12, Math.max(face.blinkMin, Math.min(1.3, open)), 1);
      e.holder.rotation.z = eyeShape(p, e.side < 0 ? -1 : 1, { blinkMin: face.blinkMin }).tilt;
      e.holder.position.set(e.rest.x + g('lookX') * face.look, e.rest.y + g('lookY') * face.look * 0.6, e.rest.z);
    }
    const blush = 0.75 + g('cheekGlow', 0.35) * 0.5;
    for (const c of this.cheeks) c.holder.scale.set(blush, blush, blush);
    if (this.cheekMat) {
      this.cheekMat.emissive.copy(this.cheekMat.color);
      this.cheekMat.emissiveIntensity = g('cheekGlow', 0.35) * face.cheekGain;
    }
    if (this.mouth) {
      const mo = clamp(g('mouthOpen'), 0, 1);
      this.mouth.holder.scale.set(1 + mo * 0.15, clamp(1 + (clamp(g('mouthSmile', 0.4), -1, 1) - 0.4) * 0.5 + mo * face.mouthGain, 0.35, 3), 1);
    }

    // feet
    const footK = 1 / this.root.scale.z;
    // The walk bob lifts the body only: soles stay within 2 cm of the ground. Feet follow only a real hop (lift above the bob).
    const footLift = Math.max(0, lift - FOOT_BOB) * K * 0.85;
    for (const ft of this.feet) {
      const step = ft.gait === 0 ? g('footL') : g('footR');
      ft.holder.position.set(ft.rest.x, ft.rest.y + step * gp.stepHeight + footLift, ft.rest.z + step * gp.stepForward + (reach?.[ft.gait] ?? 0) * gp.stride * footK);
      ft.holder.rotation.x = -step * 0.35;
    }

    // appendages: damped springs about their sockets
    this.stepParts(p, lean, lift, clamp(dt, 1e-4, 1 / 30));

    // anchors
    this.pivot.updateWorldMatrix(true, false);
    this.pivot.localToWorld(this.budWorld.copy(this.headTop));
    this.headWorld.set(0, this.height * 1.25 + this.hop.position.y, 0);
    this.root.localToWorld(this.headWorld);
    const bs = 1 - Math.min(0.6, lift * 1.6);
    const fs = (this.blob.material as THREE.Material).userData.footScale ?? 1;
    this.blob.scale.set(this.blobR.x * 1.25 * bs * fs, 1, this.blobR.y * 1.25 * bs * fs);
  }

  private stepParts(p: Pose, lean: number, lift: number, dt: number): void {
    if (!this.parts.length) return;
    this.clock += dt;
    const liftVel = Number.isNaN(this.lastLift) ? 0 : clamp((lift - this.lastLift) / dt, -6, 6);
    this.lastLift = lift;
    const wag = p.tailWag ?? 0;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (const s of this.parts) {
      const d = s.def;
      const sway = d.swayDeg * Math.sin(Math.PI * 2 * d.swayHz * this.clock + s.phase);
      const yawKind = d.kind === 'tail' || d.kind === 'nose';
      const target = [
        clamp(liftVel * d.velPitch + d.leanPitch * lean, -d.maxDeg, d.maxDeg),
        clamp(wag * d.wagYaw + (yawKind ? sway : 0), -d.maxDeg, d.maxDeg),
        clamp(s.side * d.velRoll * liftVel + (yawKind ? 0 : s.side * sway), -d.maxDeg, d.maxDeg),
      ];
      const w = Math.PI * 2 * d.hz;
      for (let a = 0; a < 3; a++) {
        for (let i = 0; i < sub; i++) {
          s.v[a] += (w * w * (target[a] - s.x[a]) - 2 * d.zeta * w * s.v[a]) * h;
          s.x[a] += s.v[a] * h;
        }
        s.x[a] = clamp(s.x[a], -d.maxDeg, d.maxDeg);
      }
      s.holder.rotation.set(s.x[0] * DEG, s.x[1] * DEG, s.x[2] * DEG);
    }
  }

  footWorld(i: number, out: THREE.Vector3): THREE.Vector3 {
    const ft = this.feet.find((x) => x.gait === i);
    if (!ft) return out.set(0, 0, 0);
    ft.holder.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(ft.holder.matrixWorld);
  }

  solidBounds(out: THREE.Box3 = new THREE.Box3()): THREE.Box3 {
    out.makeEmpty();
    this.root.updateMatrixWorld(true);
    const v = this.v3;
    this.root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o === this.blob || o === this.halo) return;
      const pos = m.geometry.getAttribute('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) out.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    return out;
  }

  snowPoint(u: number, w: number, out: THREE.Vector3): boolean {
    if (!this.body) return false;
    if (!this.snowSites.length) {
      const meshes = [this.body, ...this.parts.flatMap((s) => s.meshes)];
      for (const mesh of meshes) {
        const nor = mesh.geometry.getAttribute('normal');
        const list: number[] = [];
        for (let i = 0; i < nor.count; i++) if (nor.getY(i) > 0.45) list.push(i);
        if (list.length) this.snowSites.push({ mesh, idx: Uint32Array.from(list) });
      }
    }
    if (!this.snowSites.length) return false;
    const site = this.snowSites.length > 1 && w > 0.85 ? this.snowSites[1 + Math.floor(((w - 0.85) / 0.15) * (this.snowSites.length - 1)) % (this.snowSites.length - 1)] : this.snowSites[0];
    const n = site.idx.length;
    const a = site.idx[Math.min(n - 1, Math.floor(u * n))];
    const b = site.idx[Math.min(n - 1, Math.floor(((u * 7.31) % 1) * n))];
    const pos = site.mesh.geometry.getAttribute('position');
    this.v3.fromBufferAttribute(pos, pos.getY(a) >= pos.getY(b) ? a : b);
    site.mesh.updateWorldMatrix(true, false);
    out.copy(this.v3).applyMatrix4(site.mesh.matrixWorld);
    return true;
  }

  setWeather(wet: number, snow: number, face: number, time: number): void {
    this.wx.value.set(wet, snow, face, time);
  }

  setWeatherLook(porosity: number, glossFloor: number, facePad: number): void {
    this.wxLook.value.set(porosity, glossFloor, facePad, 0);
  }

  /** Releases this rig's own materials and geometry; the shared template geometry stays for the other rigs. */
  dispose(): void {
    this.disposed = true;
    for (const m of this.clones) m.dispose();
    this.clones = [];
    this.blob.geometry.dispose();
    this.halo.geometry.dispose();
    this.haloMat.dispose();
    this.root.removeFromParent();
  }
}
