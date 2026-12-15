/**
 * Tree motion: wind response for the supplied tree models (Tree Motion Lab, provisional).
 *
 * One wind simulation (`WindSim`, pure maths, deterministic) drives four interchangeable techniques:
 *   A  height-only vertex shader      (no data in the file beyond the mesh)
 *   B  `_WIND`-weighted vertex shader (trunk bend / branch weight / foliage flutter / phase baked per vertex)
 *   C  skeletal rig: root + trunk chain + branch and tip bones, spring-driven on the CPU
 *   D  hybrid: trunk + branch bones, foliage flutter in the shader
 * `displace()` is the CPU twin of the shader chunk; it is used for anchors and the strain metrics.
 * No Blender at runtime: everything here reads the exported GLB (+ `_WIND`, skin) and `tree_vN.motion.json`.
 */
import * as THREE from 'three';

export type MotionMode = 'A' | 'B' | 'C' | 'D';
export const MOTION_MODES: Record<MotionMode, string> = {
  A: 'Height deformation',
  B: 'Weighted wind',
  C: 'Skeletal rig',
  D: 'Hybrid (rig + shader)',
};

export interface WindParams {
  /** direction the wind blows towards, degrees in the xz plane (0 = +x, 90 = +z) */
  direction: number;
  /** 0..1.5 */
  intensity: number;
  /** tempo multiplier of the gust rhythm and natural frequencies */
  frequency: number;
  /** 0 loose .. 1 rigid */
  trunkStiffness: number;
  /** 0 stiff .. 1 floppy */
  branchFlexibility: number;
  /** foliage flutter and tip lean, 0..1.5 */
  foliageResponse: number;
  /** 0 ringing .. 1 heavily damped */
  damping: number;
  /** 0 steady .. 1 strongly gusty */
  gustVariation: number;
}

export const PARAM_SPECS: { key: keyof WindParams; label: string; min: number; max: number; step: number; hint: string }[] = [
  { key: 'direction', label: 'Wind direction °', min: 0, max: 360, step: 1, hint: 'Direction the wind blows towards (0 = +x, 90 = +z)' },
  { key: 'intensity', label: 'Intensity', min: 0, max: 1.5, step: 0.01, hint: 'Wind strength' },
  { key: 'frequency', label: 'Frequency', min: 0.2, max: 2, step: 0.01, hint: 'Tempo of gusts and sway' },
  { key: 'trunkStiffness', label: 'Trunk stiffness', min: 0, max: 1, step: 0.01, hint: 'Upper-trunk lean; the roots never move' },
  { key: 'branchFlexibility', label: 'Branch flexibility', min: 0, max: 1, step: 0.01, hint: 'Sway of limbs by length' },
  { key: 'foliageResponse', label: 'Foliage response', min: 0, max: 1.5, step: 0.01, hint: 'Leaf flutter and tip lean' },
  { key: 'damping', label: 'Damping', min: 0, max: 1, step: 0.01, hint: 'How fast swings die out after a gust' },
  { key: 'gustVariation', label: 'Gust variation', min: 0, max: 1, step: 0.01, hint: 'Irregularity of the wind' },
];

export const PRESETS: Record<string, { label: string; params: WindParams }> = {
  stillAir: { label: 'Still Air', params: { direction: 40, intensity: 0, frequency: 1, trunkStiffness: 0.7, branchFlexibility: 0.5, foliageResponse: 0.2, damping: 0.4, gustVariation: 0 } },
  calmWind: { label: 'Calm Wind', params: { direction: 40, intensity: 0.22, frequency: 0.8, trunkStiffness: 0.7, branchFlexibility: 0.5, foliageResponse: 0.6, damping: 0.4, gustVariation: 0.2 } },
  gentleBreeze: { label: 'Gentle Breeze', params: { direction: 40, intensity: 0.5, frequency: 1, trunkStiffness: 0.6, branchFlexibility: 0.55, foliageResponse: 0.8, damping: 0.35, gustVariation: 0.4 } },
  strongGust: { label: 'Strong Gust', params: { direction: 40, intensity: 1.05, frequency: 1.25, trunkStiffness: 0.5, branchFlexibility: 0.7, foliageResponse: 1.1, damping: 0.3, gustVariation: 0.85 } },
};

/** Where a user can reshape the deformation regions (fractions of tree height). */
export interface Regions {
  /** below this the trunk and roots do not move */
  rootHold: number;
  /** curve of the trunk lean (1 = linear, 2 = quadratic ...) */
  bendPower: number;
}
export const DEFAULT_REGIONS: Regions = { rootHold: 0.12, bendPower: 1.6 };

export interface BoneOverride {
  /** multiplies the bone's natural frequency (stiffer = higher) */
  stiffness?: number;
  /** multiplies the bone's swing amplitude */
  flexibility?: number;
  /** rotation centre offset from the bone head, metres (tree space) */
  pivot?: [number, number, number];
  disabled?: boolean;
}

export interface Anchor {
  id: string;
  kind: 'leaf-fall' | 'petal-fall' | 'rain-drip' | 'snow-accumulation' | 'insect-perch' | 'creature-shelter' | string;
  /** rest position, tree space, metres */
  position: [number, number, number];
  /** bone the anchor is bound to */
  bone: string;
  radius: number;
  /** `_WIND` sample at the anchor (used by the shader techniques) */
  wind: [number, number, number, number];
}

export interface MotionSettings {
  version: 1;
  tree: string;
  status: 'provisional';
  mode: MotionMode;
  preset: string;
  params: WindParams | null;
  regions: Regions | null;
  bones: Record<string, BoneOverride>;
  anchors: Anchor[];
}

export interface BoneDef { name: string; parent: number; head: [number, number, number]; tail: [number, number, number]; tier: 'root' | 'trunk' | 'branch' | 'tip' }
export interface PrepInfo {
  id: string; trisBefore: number; trisAfter: number; vertsAfter: number; texSize: number;
  bounds: { min: number[]; max: number[] }; scaleApplied: number; height: number; trunkAxis: [number, number];
  bones: BoneDef[]; pivot: string;
}

export function isMode(v: unknown): v is MotionMode { return v === 'A' || v === 'B' || v === 'C' || v === 'D'; }

/** Validates and normalises a motion settings file; throws with the first problem. */
export function parseMotionSettings(raw: unknown): MotionSettings {
  const o = raw as Partial<MotionSettings> | null;
  if (!o || typeof o !== 'object') throw new Error('motion settings: not an object');
  if (o.version !== 1) throw new Error('motion settings: version must be 1');
  if (typeof o.tree !== 'string') throw new Error('motion settings: tree missing');
  if (!isMode(o.mode)) throw new Error('motion settings: mode must be A, B, C or D');
  if (o.params) for (const s of PARAM_SPECS) {
    const v = (o.params as unknown as Record<string, unknown>)[s.key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < s.min || v > s.max) throw new Error(`motion settings: params.${s.key} out of range`);
  }
  if (o.regions && !(o.regions.rootHold >= 0 && o.regions.rootHold < 0.6 && o.regions.bendPower >= 0.5 && o.regions.bendPower <= 4)) throw new Error('motion settings: regions out of range');
  for (const [k, b] of Object.entries(o.bones ?? {})) {
    if (b.pivot && (b.pivot.length !== 3 || b.pivot.some((x) => !Number.isFinite(x) || Math.abs(x) > 3))) throw new Error(`motion settings: bones.${k}.pivot invalid`);
    for (const f of ['stiffness', 'flexibility'] as const) if (b[f] !== undefined && !(b[f]! >= 0.1 && b[f]! <= 4)) throw new Error(`motion settings: bones.${k}.${f} out of range`);
  }
  for (const a of o.anchors ?? []) if (!a.id || a.position?.length !== 3 || !a.bone) throw new Error('motion settings: anchor invalid');
  return { ...o, status: 'provisional', preset: o.preset ?? 'gentleBreeze', params: o.params ?? null, regions: o.regions ?? null, bones: o.bones ?? {}, anchors: o.anchors ?? [] } as MotionSettings;
}

// ───────────────────────────── wind simulation ─────────────────────────────

const TAU = Math.PI * 2;
const sstep = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Damped spring with a tunable natural frequency, driven by a displacement target (sub-stepped: stable at any dt). */
export class Spring2 {
  x = 0; z = 0; vx = 0; vz = 0; ax = 0; az = 0;
  step(dt: number, tx: number, tz: number, hz: number, zeta: number, extX = 0, extZ = 0): void {
    const w = TAU * hz;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.ax = w * w * (tx - this.x) - 2 * zeta * w * this.vx + extX;
      this.az = w * w * (tz - this.z) - 2 * zeta * w * this.vz + extZ;
      this.vx += this.ax * h; this.vz += this.az * h;
      this.x += this.vx * h; this.z += this.vz * h;
    }
  }
}

export interface WindState {
  /** trunk lean at the top of the tree, tree space, metres (x, z) */
  trunk: [number, number];
  /** two copies of the branch sway, 0.3 s apart; the shader blends them by per-vertex phase */
  branchA: [number, number];
  branchB: [number, number];
  /** tip lean (follow-through) */
  lean: [number, number];
  flutterAmp: number;
  flutterT: number;
  /** wind strength now, 0..~2 */
  strength: number;
  force: number;
}

/**
 * Deterministic wind + three lagged springs (trunk, branch, foliage). `seed` gives each tree its own phase, so a
 * grove never moves in lockstep. `yaw` rotates the world wind into the tree's own frame.
 */
export class WindSim {
  t = 0;
  /** time the simulation starts from (per-tree phase) */
  t0 = 0;
  readonly state: WindState = { trunk: [0, 0], branchA: [0, 0], branchB: [0, 0], lean: [0, 0], flutterAmp: 0, flutterT: 0, strength: 0, force: 0 };
  private readonly trunk = new Spring2();
  private readonly branch = new Spring2();
  private readonly foliage = new Spring2();
  private readonly hist: number[] = [];
  private readonly ph: number[];
  /** direction of the wind in the tree frame (unit) of the last step */
  dir: [number, number] = [1, 0];
  readonly seed: number;
  constructor(seed: number) {
    this.seed = seed;
    const r = (k: number) => { const s = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
    this.ph = [0, 1, 2, 3, 4, 5].map((k) => r(k) * TAU);
    this.t0 = r(9) * 20;
    this.t = this.t0;
  }
  reset(): void {
    this.t = this.t0;
    for (const s of [this.trunk, this.branch, this.foliage]) { s.x = s.z = s.vx = s.vz = s.ax = s.az = 0; }
    this.hist.length = 0;
  }
  /** wind strength + gust at time t (pure) */
  strengthAt(t: number, p: WindParams): number {
    const f = p.frequency, ph = this.ph;
    const base = 0.55 + 0.3 * Math.sin(TAU * 0.21 * f * t + ph[0]) + 0.15 * Math.sin(TAU * 0.53 * f * t + ph[1]);
    const g = Math.sin(TAU * 0.11 * f * t + ph[2]) * Math.sin(TAU * 0.067 * f * t + ph[3]);
    const gust = Math.pow(Math.max(0, g), 2) * 2.2 * p.gustVariation;
    return p.intensity * (base * (1 - 0.35 * p.gustVariation) + gust);
  }
  step(dt: number, p: WindParams, yaw = 0): WindState {
    dt = Math.min(dt, 1 / 20);
    this.t += dt;
    const s = this.strengthAt(this.t, p);
    const wob = (12 * Math.PI / 180) * p.gustVariation * Math.sin(TAU * 0.09 * p.frequency * this.t + this.ph[4]);
    const ang = (p.direction * Math.PI) / 180 + wob - yaw;
    const dx = Math.cos(ang), dz = Math.sin(ang);
    this.dir = [dx, dz];
    const F = s * s; // drag ~ v²
    const zeta = 0.1 + 0.9 * p.damping;
    const trunkAmp = 0.42 * (1 - 0.72 * p.trunkStiffness) * F;
    const branchAmp = 0.3 * (0.25 + p.branchFlexibility) * F;
    const leanAmp = 0.07 * p.foliageResponse * F;
    this.trunk.step(dt, dx * trunkAmp, dz * trunkAmp, 0.5 * p.frequency * (0.7 + 0.8 * p.trunkStiffness), zeta);
    this.branch.step(dt, dx * branchAmp, dz * branchAmp, 1.1 * p.frequency * (1.35 - 0.7 * p.branchFlexibility), zeta * 0.9);
    this.foliage.step(dt, dx * leanAmp, dz * leanAmp, 2.2 * p.frequency, zeta * 0.8);
    // lagged copy of the branch spring for the per-vertex phase blend
    this.hist.push(this.branch.x, this.branch.z);
    const lagN = Math.max(1, Math.round(0.3 / Math.max(dt, 1e-3)));
    while (this.hist.length > (lagN + 1) * 2) this.hist.splice(0, 2);
    const st = this.state;
    st.trunk[0] = this.trunk.x; st.trunk[1] = this.trunk.z;
    st.branchA[0] = this.branch.x; st.branchA[1] = this.branch.z;
    st.branchB[0] = this.hist[0] ?? 0; st.branchB[1] = this.hist[1] ?? 0;
    st.lean[0] = this.foliage.x; st.lean[1] = this.foliage.z;
    st.flutterAmp = p.foliageResponse * (0.12 + 0.88 * Math.min(1.3, F));
    st.flutterT += dt * 1.3 * p.frequency * (1 + 0.8 * s);
    st.strength = s; st.force = F;
    return st;
  }
}

// ───────────────────────────── shader chunk + CPU twin ─────────────────────────────

const MODE_ID: Record<MotionMode, number> = { A: 0, B: 1, C: 3, D: 2 };

export interface MotionUniforms {
  [k: string]: { value: unknown };
  uTM_H: { value: number };
  uTM_Hold: { value: number };
  uTM_Pow: { value: number };
  uTM_Mode: { value: number };
  uTM_Trunk: { value: THREE.Vector2 };
  uTM_BrA: { value: THREE.Vector2 };
  uTM_BrB: { value: THREE.Vector2 };
  uTM_Lean: { value: THREE.Vector2 };
  uTM_FAmp: { value: number };
  uTM_FT: { value: number };
}

export const FLUTTER_METRES = 0.035;

const VERT_DECL = /* glsl */ `
attribute vec4 aWind;
uniform float uTM_H; uniform float uTM_Hold; uniform float uTM_Pow; uniform int uTM_Mode;
uniform vec2 uTM_Trunk; uniform vec2 uTM_BrA; uniform vec2 uTM_BrB; uniform vec2 uTM_Lean;
uniform float uTM_FAmp; uniform float uTM_FT;
`;
const VERT_BODY = /* glsl */ `
vec3 transformed = vec3( position );
if ( uTM_Mode < 3 ) {
  float tmHn = clamp( position.y / uTM_H, 0.0, 1.0 );
  float tmBend = pow( smoothstep( uTM_Hold, 1.0, tmHn ), uTM_Pow );
  vec2 tmD = vec2( 0.0 );
  if ( uTM_Mode == 0 ) tmD = uTM_Trunk * tmBend;
  else if ( uTM_Mode == 1 ) tmD = uTM_Trunk * tmBend + mix( uTM_BrA, uTM_BrB, aWind.w ) * aWind.y + uTM_Lean * aWind.z;
  else tmD = uTM_Lean * aWind.z;
  transformed.xz += tmD;
  transformed.y -= dot( tmD, tmD ) / ( 2.0 * max( position.y, 0.3 ) );
  if ( uTM_Mode == 1 || uTM_Mode == 2 ) {
    float tmF = uTM_FAmp * aWind.z * ${FLUTTER_METRES.toFixed(4)};
    float tmT = uTM_FT * 6.2831853;
    transformed += tmF * vec3(
      sin( tmT + aWind.w * 17.0 + position.x * 3.1 ),
      0.6 * sin( tmT * 1.3 + aWind.w * 13.0 + position.y * 2.3 ),
      sin( tmT * 0.9 + aWind.w * 11.0 + position.z * 2.7 ) );
  }
}
`;

export function patchMaterial(mat: THREE.Material, u: MotionUniforms, mode: MotionMode): void {
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_DECL}`)
      .replace('#include <begin_vertex>', VERT_BODY);
  };
  mat.customProgramCacheKey = () => 'treemotion-v1';
  mat.needsUpdate = true;
  u.uTM_Mode.value = MODE_ID[mode];
}

export function makeUniforms(height: number, regions: Regions): MotionUniforms {
  return {
    uTM_H: { value: height }, uTM_Hold: { value: regions.rootHold }, uTM_Pow: { value: regions.bendPower }, uTM_Mode: { value: 3 },
    uTM_Trunk: { value: new THREE.Vector2() }, uTM_BrA: { value: new THREE.Vector2() }, uTM_BrB: { value: new THREE.Vector2() }, uTM_Lean: { value: new THREE.Vector2() },
    uTM_FAmp: { value: 0 }, uTM_FT: { value: 0 },
  };
}

/** CPU twin of the vertex shader for modes A, B and the foliage part of D. `out` receives the displaced position. */
export function displace(mode: 'A' | 'B' | 'D', p: ArrayLike<number>, w: ArrayLike<number>, st: WindState, height: number, r: Regions, out: THREE.Vector3): THREE.Vector3 {
  const hn = Math.min(1, Math.max(0, p[1] / height));
  const bend = Math.pow(sstep(r.rootHold, 1, hn), r.bendPower);
  let dx = 0, dz = 0;
  if (mode === 'A') { dx = st.trunk[0] * bend; dz = st.trunk[1] * bend; }
  else if (mode === 'B') {
    const ph = w[3];
    dx = st.trunk[0] * bend + (st.branchA[0] + (st.branchB[0] - st.branchA[0]) * ph) * w[1] + st.lean[0] * w[2];
    dz = st.trunk[1] * bend + (st.branchA[1] + (st.branchB[1] - st.branchA[1]) * ph) * w[1] + st.lean[1] * w[2];
  } else { dx = st.lean[0] * w[2]; dz = st.lean[1] * w[2]; }
  out.set(p[0] + dx, p[1] - (dx * dx + dz * dz) / (2 * Math.max(p[1], 0.3)), p[2] + dz);
  if (mode !== 'A') {
    const f = st.flutterAmp * w[2] * FLUTTER_METRES, T = st.flutterT * TAU, ph = w[3];
    out.x += f * Math.sin(T + ph * 17 + p[0] * 3.1);
    out.y += f * 0.6 * Math.sin(T * 1.3 + ph * 13 + p[1] * 2.3);
    out.z += f * Math.sin(T * 0.9 + ph * 11 + p[2] * 2.7);
  }
  return out;
}

// ───────────────────────────── the tree instance ─────────────────────────────

const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

interface BoneRt {
  def: BoneDef;
  node: THREE.Bone;
  rest: THREE.Vector3;
  spring: Spring2;
  /** rest vector head→tail and its length */
  r: THREE.Vector3;
  len: number;
  parent: number;
}

export interface TreeMotionOptions {
  object: THREE.Object3D; // the loaded gltf scene (contains the SkinnedMesh)
  info: PrepInfo;
  settings: MotionSettings;
  seed: number;
}

/**
 * One animated tree. `update(dt)` advances wind + bones + uniforms.
 * Switching `mode` swaps the SkinnedMesh (C, D) for a plain Mesh sharing the same geometry (A, B).
 */
export class TreeMotion {
  readonly sim: WindSim;
  readonly root = new THREE.Group();
  params: WindParams;
  regions: Regions;
  mode: MotionMode;
  paused = false;
  /** simulation time multiplier, 1 = real time */
  timeScale = 1;
  readonly uniforms: MotionUniforms;
  readonly skinned: THREE.SkinnedMesh;
  readonly plain: THREE.Mesh;
  readonly bonesRt: BoneRt[] = [];
  readonly boneByName = new Map<string, BoneRt>();
  readonly info: PrepInfo;
  settings: MotionSettings;
  yaw = 0;
  private readonly material: THREE.Material;
  /** flat vertex-colour material (same deformation) for the weight views */
  readonly debugMaterial: THREE.MeshBasicMaterial;
  private readonly wind: THREE.BufferAttribute;
  private readonly posRest: Float32Array;

  constructor(o: TreeMotionOptions) {
    this.info = o.info;
    this.settings = o.settings;
    this.sim = new WindSim(o.seed);
    this.params = { ...(o.settings.params ?? PRESETS[o.settings.preset]?.params ?? PRESETS.gentleBreeze.params) };
    this.regions = { ...(o.settings.regions ?? DEFAULT_REGIONS) };
    this.mode = o.settings.mode;
    let found: THREE.SkinnedMesh | null = null;
    o.object.traverse((n) => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) found = n as THREE.SkinnedMesh; });
    if (!found) throw new Error('runtime tree GLB has no SkinnedMesh');
    const sk: THREE.SkinnedMesh = found;
    this.skinned = sk;
    const geo = sk.geometry;
    const wa = geo.getAttribute('_wind') ?? geo.getAttribute('aWind');
    if (!wa) throw new Error('runtime tree GLB has no _WIND attribute');
    geo.setAttribute('aWind', wa);
    this.wind = wa as THREE.BufferAttribute;
    this.posRest = geo.getAttribute('position').array as Float32Array;
    this.uniforms = makeUniforms(o.info.height, this.regions);
    this.material = (sk.material as THREE.Material).clone();
    patchMaterial(this.material, this.uniforms, this.mode);
    sk.material = this.material;
    this.debugMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
    patchMaterial(this.debugMaterial, this.uniforms, this.mode);
    if (!geo.getAttribute('color')) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count * 3).fill(0.5), 3));
    sk.frustumCulled = false;
    this.plain = new THREE.Mesh(geo, this.material);
    this.plain.frustumCulled = false;
    const nodes = new Map<string, THREE.Bone>();
    o.object.traverse((n) => { if ((n as THREE.Bone).isBone) nodes.set(n.name, n as THREE.Bone); });
    o.info.bones.forEach((def, i) => {
      const node = nodes.get(def.name);
      if (!node) throw new Error(`rig bone ${def.name} missing in GLB`);
      const r = new THREE.Vector3(def.tail[0] - def.head[0], def.tail[1] - def.head[1], def.tail[2] - def.head[2]);
      const rt: BoneRt = { def, node, rest: node.position.clone(), spring: new Spring2(), r, len: r.length(), parent: def.parent };
      this.bonesRt[i] = rt;
      this.boneByName.set(def.name, rt);
    });
    this.root.add(o.object);
    this.setMode(this.mode);
  }

  setMode(mode: MotionMode): void {
    this.mode = mode;
    this.uniforms.uTM_Mode.value = MODE_ID[mode];
    const useSkin = mode === 'C' || mode === 'D';
    const parent = this.skinned.parent!;
    if (useSkin) {
      this.plain.removeFromParent();
      this.skinned.visible = true;
    } else {
      this.skinned.visible = false;
      if (!this.plain.parent) parent.add(this.plain);
      this.resetBones();
    }
  }

  resetBones(): void {
    for (const b of this.bonesRt) { b.node.position.copy(b.rest); b.node.quaternion.identity(); b.spring.x = b.spring.z = b.spring.vx = b.spring.vz = b.spring.ax = b.spring.az = 0; }
  }

  reset(): void {
    this.sim.reset();
    this.sim.state.flutterT = 0;
    this.resetBones();
    this.applyUniforms();
  }

  /** Deterministic scrub: replay from t=0 at a fixed 60 Hz step up to `seconds` (sim time since start). */
  seek(seconds: number): void {
    this.reset();
    const n = Math.round(seconds * 60);
    for (let i = 0; i < n; i++) this.update(1 / 60, true);
    this.applyUniforms();
  }

  /** seconds of simulated time since the last reset */
  get elapsed(): number { return this.sim.t - this.sim.t0; }

  setParams(p: Partial<WindParams>): void { Object.assign(this.params, p); }
  setRegions(r: Partial<Regions>): void { Object.assign(this.regions, r); this.uniforms.uTM_Hold.value = this.regions.rootHold; this.uniforms.uTM_Pow.value = this.regions.bendPower; }

  /** advance by dt seconds (honours pause + timeScale); `force` steps while paused (scrubbing, benchmarks). */
  update(dt: number, force = false): void {
    if (this.paused && !force) return;
    if (!force) dt *= this.timeScale;
    if (dt <= 0) return;
    const st = this.sim.step(dt, this.params, this.yaw);
    if (this.mode === 'C' || this.mode === 'D') this.stepBones(dt);
    this.applyUniforms();
    void st;
  }

  private applyUniforms(): void {
    const st = this.sim.state, u = this.uniforms;
    u.uTM_Trunk.value.set(st.trunk[0], st.trunk[1]);
    u.uTM_BrA.value.set(st.branchA[0], st.branchA[1]);
    u.uTM_BrB.value.set(st.branchB[0], st.branchB[1]);
    u.uTM_Lean.value.set(st.lean[0], st.lean[1]);
    u.uTM_FAmp.value = st.flutterAmp;
    u.uTM_FT.value = st.flutterT;
  }

  private stepBones(dt: number): void {
    const p = this.params, [dx, dz] = this.sim.dir, F = this.sim.state.force;
    const zeta = 0.1 + 0.9 * p.damping;
    const H = this.info.height;
    const trunk = this.bonesRt.filter((b) => b.def.tier === 'trunk');
    const wt = [0, 0.3, 0.6, 1, 1.4];
    let lever = 0;
    trunk.forEach((b, k) => { lever += wt[k] * Math.max(0.2, H - b.def.head[1]); });
    const th0 = 0.42 * (1 - 0.72 * p.trunkStiffness) * F / Math.max(0.5, lever);
    for (const b of this.bonesRt) {
      if (b.def.tier === 'root') continue;
      const ov = this.settings.bones[b.def.name] ?? {};
      let amp: number, hz: number;
      if (b.def.tier === 'trunk') {
        amp = th0 * wt[trunk.indexOf(b)] * b.len; hz = 0.5 * p.frequency * (0.7 + 0.8 * p.trunkStiffness);
      } else if (b.def.tier === 'branch') {
        amp = 0.3 * (0.25 + p.branchFlexibility) * F * (b.len / 1.2); hz = 1.1 * p.frequency * (1.35 - 0.7 * p.branchFlexibility);
      } else {
        amp = this.mode === 'D' ? 0 : 0.11 * p.foliageResponse * F * (b.len / 0.8); hz = 2.2 * p.frequency;
      }
      amp *= ov.disabled ? 0 : (ov.flexibility ?? 1);
      hz *= ov.stiffness ?? 1;
      const par = b.parent >= 0 ? this.bonesRt[b.parent] : null;
      // inertial follow-through: the child lags the parent's acceleration
      const kc = b.def.tier === 'trunk' ? 0.06 : 0.1;
      b.spring.step(dt, dx * amp, dz * amp, hz, zeta, par ? -kc * par.spring.ax : 0, par ? -kc * par.spring.az : 0);
      // rotation vector w = (r × d) / |r|²  moves the bone tip by d (perpendicular to r)
      _v.set(b.spring.x, 0, b.spring.z);
      _w.copy(b.r).cross(_v).multiplyScalar(1 / Math.max(1e-4, b.len * b.len));
      const ang = _w.length();
      if (ang > 1e-7) _q.setFromAxisAngle(_w.multiplyScalar(1 / ang), Math.min(ang, 0.9)); else _q.identity();
      b.node.quaternion.copy(_q);
      const pv = ov.pivot;
      if (pv && ang > 1e-7) {
        _v.set(pv[0], pv[1], pv[2]);
        _w.copy(_v).applyQuaternion(_q);
        b.node.position.copy(b.rest).add(_v.sub(_w));
      } else b.node.position.copy(b.rest);
    }
  }

  /** Position of an anchor right now in the tree group's space, following the active technique. */
  anchorPosition(a: Anchor, out: THREE.Vector3): THREE.Vector3 {
    if (this.mode === 'C' || this.mode === 'D') {
      const b = this.boneByName.get(a.bone);
      if (b) {
        this.skinned.updateMatrixWorld(true);
        const h = b.def.head;
        out.set(a.position[0] - h[0], a.position[1] - h[1], a.position[2] - h[2]);
        b.node.localToWorld(out);
        this.root.worldToLocal(out);
        if (this.mode === 'D') {
          displace('D', a.position, a.wind, this.sim.state, this.info.height, this.regions, _w);
          out.x += _w.x - a.position[0]; out.y += _w.y - a.position[1]; out.z += _w.z - a.position[2];
        }
        return out;
      }
    }
    return displace(this.mode === 'A' ? 'A' : 'B', a.position, a.wind, this.sim.state, this.info.height, this.regions, out);
  }

  /** show the shaded (original look) material or the weight-colour material on both meshes */
  setDebug(on: boolean): void {
    const m = on ? this.debugMaterial : this.material;
    this.skinned.material = m;
    this.plain.material = m;
  }

  dispose(): void {
    this.material.dispose();
    this.debugMaterial.dispose();
  }

  /** current CPU-side vertex position (technique-aware) for metrics; skinned modes use three's own skinning */
  vertexPosition(i: number, out: THREE.Vector3): THREE.Vector3 {
    const rest = this.posRest, w = this.wind;
    if (this.mode === 'C' || this.mode === 'D') {
      this.skinned.getVertexPosition(i, out);
      if (this.mode === 'D') {
        const pr = [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]];
        displace('D', pr, [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], this.sim.state, this.info.height, this.regions, _w);
        out.x += _w.x - pr[0]; out.y += _w.y - pr[1]; out.z += _w.z - pr[2];
      }
      return out;
    }
    return displace(this.mode, [rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]], [w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], this.sim.state, this.info.height, this.regions, out);
  }
}

/** Strain over a fixed sample of mesh edges: worst absolute length change (cm) and 99th-percentile relative change (%). */
export function edgeStrain(tm: TreeMotion, edges: Uint32Array, restLen: Float32Array): { maxDeltaCm: number; p99Pct: number } {
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const rel: number[] = [];
  let maxD = 0;
  for (let e = 0; e < restLen.length; e++) {
    tm.vertexPosition(edges[e * 2], a); tm.vertexPosition(edges[e * 2 + 1], b);
    const d = Math.abs(a.distanceTo(b) - restLen[e]);
    maxD = Math.max(maxD, d);
    rel.push(d / Math.max(restLen[e], 0.01));
  }
  rel.sort((x, y) => x - y);
  return { maxDeltaCm: maxD * 100, p99Pct: (rel[Math.floor(rel.length * 0.99)] ?? 0) * 100 };
}
