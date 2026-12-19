/**
 * Curlet rig (Bible 05/06). Everything is generated from content/creatures/curlet.json:
 *   root (ground, yaw) → hop (lift, spin) → pivot (squash from the base, lean/roll/twist)
 *     → body, belly, face features (placed on the analytic body surface), tail, fiddlehead curl + bud
 * The body, feet and tail can be upgraded by Blender-authored sculpts (assets/creature/curlet-hero.glb):
 * they load asynchronously and must match this definition's body numbers exactly (the GLB carries them in
 * `extras`), otherwise the rig stays fully procedural. The surface features still use the analytic surface,
 * which the sculpts never deviate from by more than a few millimetres in the face zone.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CreatureDefT } from '../core/schema.ts';
import type { Pose } from '../core/anim.ts';
import { proceduralCurletDesignScale } from '../core/creatureDesign.ts';
import type { CreatureMaterials } from './materials.ts';
import { bakeAO, bladeGeo, ensureColor, mergeAll, setSway, sphereGeo, torusGeo } from './geometry.ts';
import { setAoRole } from './ao.ts';
import { COAT_PATTERN_GLSL, COAT_PATTERN_ID, type CoatPattern } from './coatPattern.ts';
import type { CreatureRig } from './creatureRig.ts';
/** Hero sculpt asset (the only binary content asset); vite rewrites this to a hashed asset URL on build. */
const heroUrl = new URL('../../assets/creature/curlet-hero.glb', import.meta.url).href;

const DEG = Math.PI / 180;

interface EyeRig {
  side: number;
  holder: THREE.Group;
  open: THREE.Mesh;
  happy: THREE.Mesh;
  sleep: THREE.Mesh;
  highlight: THREE.Mesh;
  highlight2: THREE.Mesh | null;
}

function prep(g: THREE.BufferGeometry): THREE.BufferGeometry {
  ensureColor(g);
  setSway(g, 0);
  return g;
}

// ───────────────────────────────────────────── hero sculpts (async, optional)

/** The curlet-hero GLB's `extras.pocketbiomes` block: the body numbers the sculpts were authored against. */
export interface HeroAssetMeta {
  kind: string;
  species: string;
  version: number;
  body: { width: number; height: number; depth: number; pear: number; flatBottom: number };
}

/** The three hero geometries, in rig space, with the same conventions as the parts they replace. */
export interface HeroAsset {
  meta: HeroAssetMeta;
  body: THREE.BufferGeometry;
  foot: THREE.BufferGeometry;
  tail: THREE.BufferGeometry;
}

// ───────────────────────────────────────────── creature weather injection (P03 WP5)

/**
 * Chained in AFTER the shared world patch on the per-rig coat-material clones. Runs inside main(), so the
 * variables stay in scope for `CR_COAT_ROUGHNESS` further down. Wet darkening is porosity-weighted (Lagarde),
 * the snow cap follows the up-facing normal weighted toward the head, and a face band keeps expressions readable.
 */
export const CR_COAT_COLOR = /* glsl */ `#include <color_fragment>
float crWet = clamp( uCreatureWx.x, 0.0, 1.0 );
float crSnow = clamp( uCreatureWx.y, 0.0, 1.0 );
float crHf = clamp( ( vCrLocal.y - PB_CR_BODY_MIN ) * PB_CR_BODY_INV, 0.0, 1.0 );
float crGrain = fract( sin( dot( floor( vCrLocal * 33.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
float crPad = uCreatureWxLook.z;
float crFace = smoothstep( PB_CR_FACE_Y0 - crPad, PB_CR_FACE_Y0 - crPad + 0.05, vCrLocal.y )
  * ( 1.0 - smoothstep( PB_CR_FACE_Y1 + crPad - 0.05, PB_CR_FACE_Y1 + crPad, vCrLocal.y ) )
  * smoothstep( PB_CR_FACE_Z0, PB_CR_FACE_Z0 + 0.09, vCrLocal.z ) * uCreatureWx.z;
// Snow becomes opaque on the highest upward surfaces first, then spreads as the load grows.
// Load is perceived on a compressive curve so a light dusting (0.05..0.2) already shows as a cap on the crown, back and tail top;
// the line then sweeps down the flanks as the load grows. Only upward faces ever catch: the underside stays coat-coloured.
float crCatch = smoothstep( 0.15, 0.72, vCrNor.y ) * ( 0.5 + 0.5 * crHf );
float crLoad = pow( crSnow, 0.62 );
float crSnowLine = mix( 1.2, -0.05, crCatch ) + ( crGrain - 0.5 ) * 0.2;
float crCap = smoothstep( crSnowLine - 0.1, crSnowLine + 0.16, crLoad ) * smoothstep( 0.02, 0.1, crSnow ) * ( 1.0 - crFace );
// lit crown is clean white; the tilted flank cools toward blue, never glints (matte)
vec3 crSnowCol = uSnowTint * mix( vec3( 0.8, 0.9, 1.0 ), vec3( 1.04 ), smoothstep( 0.5, 0.95, vCrNor.y ) ) * ( 0.94 + 0.08 * crGrain );
diffuseColor.rgb *= 1.0 - 0.62 * crWet * ( 0.2 + 0.8 * uCreatureWxLook.x );
diffuseColor.rgb = mix( diffuseColor.rgb, crSnowCol, crCap );`;

/** A soaked coat reads as sheen, never plastic: roughness dips toward the gloss floor, the snow cap mattes it back up. */
export const CR_COAT_ROUGHNESS = /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix( roughnessFactor, uCreatureWxLook.y, 0.8 * crWet );
roughnessFactor = mix( roughnessFactor, 0.88, crCap );`;

function isHeroMeta(v: unknown): v is HeroAssetMeta {
  return typeof v === 'object' && v !== null && 'kind' in v && v.kind === 'creature-hero' && 'body' in v;
}

let heroAssetPromise: Promise<HeroAsset | null> | null = null;

/** Load and cache the hero GLB once. Any failure resolves null: the analytic rig is the contract. */
function loadHeroAsset(): Promise<HeroAsset | null> {
    heroAssetPromise ??= new Promise<HeroAsset | null>((resolve) => {
      try {
        new GLTFLoader().load(
          heroUrl,
          (gltf) => {
            const meta: unknown = gltf.userData.pocketbiomes;
            const geo: Partial<Record<'body' | 'foot' | 'tail', THREE.BufferGeometry>> = {};
            gltf.scene.updateMatrixWorld(true);
            gltf.scene.traverse((o) => {
              const m = o as THREE.Mesh;
              const name = m.name;
              if (m.isMesh && (name === 'body' || name === 'foot' || name === 'tail')) geo[name] = m.geometry.clone().applyMatrix4(m.matrixWorld);
            });
            resolve(isHeroMeta(meta) && geo.body && geo.foot && geo.tail ? { meta, body: geo.body, foot: geo.foot, tail: geo.tail } : null);
          },
          undefined,
          () => resolve(null),
        );
      } catch {
        resolve(null);
      }
    });
  return heroAssetPromise;
}

/** The sculpts are only valid for the exact body numbers they were authored against. */
function heroMatches(def: CreatureDefT, a: HeroAsset | null): a is HeroAsset {
  if (!a) return false;
  const b = def.body, m = a.meta.body;
  const eq = (x: number, y: number) => Math.abs(x - y) < 1e-4;
  return eq(b.width, m.width) && eq(b.height, m.height) && eq(b.depth, m.depth) && eq(b.pear, m.pear) && eq(b.flatBottom, m.flatBottom);
}

/** Clone a hero geometry into a rig part: standard attributes in, glTF-only attributes out, AO baked. */
function heroPart(g: THREE.BufferGeometry, ao: number, downFacing: number): THREE.BufferGeometry {
  const c = prep(g.clone());
  c.deleteAttribute('uv');
  c.deleteAttribute('tangent');
  if (ao > 0) bakeAO(c, ao, downFacing);
  return c;
}

export class CurletRig implements CreatureRig {
  readonly root = new THREE.Group();
  readonly hop = new THREE.Group();
  readonly pivot = new THREE.Group();
  readonly pickables: THREE.Mesh[] = [];
  def: CreatureDefT;
  mats: CreatureMaterials;
  height = 0.72;
  private rx = 0.4;
  private ry = 0.4;
  private rz = 0.37;
  private yOffset = 0;
  private built: THREE.Object3D[] = [];
  private eyes: EyeRig[] = [];
  private cheeks: THREE.Mesh[] = [];
  private mouthSmile!: THREE.Mesh;
  private mouthOpen!: THREE.Mesh;
  private tailPivot = new THREE.Group();
  private feet: THREE.Mesh[] = [];
  private curlMesh!: THREE.Mesh;
  private curlPos!: Float32Array;
  private curlNor!: Float32Array;
  private bud!: THREE.Mesh;
  /** the leaf on the stem (null when the species has none) */
  private leaf: THREE.Mesh | null = null;
  private bodyMesh!: THREE.Mesh;
  private tailMesh!: THREE.Mesh;
  /** the hero sculpts once loaded and matched; geometry is cloned from it on every rebuild */
  private hero: HeroAsset | null = null;
  private disposed = false;
  /** Night glow quad (billboarded in its vertex shader). Public so tests and the artifact probe can force it on. */
  halo!: THREE.Mesh;
  readonly budLight = new THREE.PointLight(0xffe48c, 0, 2.2, 2);
  private blob: THREE.Mesh;
  readonly haloMat: THREE.ShaderMaterial;
  private curlBase = new THREE.Vector3();
  /** world-space position of the bud (for fireflies, emotes) */
  readonly budWorld = new THREE.Vector3();
  /** body height in world units (the rig's own `height` is in rig space, before `def.scale`) */
  get worldHeight(): number {
    return this.height * this.root.scale.y;
  }
  readonly headWorld = new THREE.Vector3();
  /** belly patch mesh of the current build (a coat clone rides on it), null when the species has none */
  private bellyMesh: THREE.Mesh | null = null;
  /** Coat weather state shared by this rig's cloned coat materials: (wet 0..1, snow 0..1, face mask 0..1, seconds). */
  private readonly wx = { value: new THREE.Vector4() };
  /** Coat look constants: (porosity 0..1, roughness floor when wet, face-band padding in metres, unused). */
  private readonly wxLook = { value: new THREE.Vector4() };
  /** Per-rig clones of the shared coat materials (body, belly, feet, tail): they carry the weather injection. */
  private coatClones: THREE.Material[] = [];
  private pattern?: CoatPattern;

  /** How big the soft contact shadow is against its authored size (environment.vfx.contactShadow.footScale). */
  private footScale(): number {
    return (this.blob.material as THREE.Material).userData.footScale ?? 1;
  }

  private readonly designCore?: number;

  constructor(def: CreatureDefT, mats: CreatureMaterials, blobMaterial: THREE.Material, pattern?: CoatPattern, designCore?: number) {
    this.designCore = designCore;
    this.def = def;
    this.mats = mats;
    this.pattern = pattern;
    this.root.name = 'creature';
    this.root.userData = { kind: 'creature' };
    this.root.add(this.hop);
    this.hop.add(this.pivot);
    this.pivot.rotation.order = 'YXZ';
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), blobMaterial);
    this.blob.position.y = 0.008;
    this.blob.renderOrder = 1;
    this.root.add(this.blob);
    this.haloMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 }, uSize: { value: 0.5 } },
      vertexShader: /* glsl */ `uniform float uSize; varying vec2 vP;
        void main() { vP = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * uSize; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uOpacity; varying vec2 vP;
        void main() { float d = length(vP); float a = pow(max(0.0, 1.0 - d), 2.2) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.root.add(this.budLight);
    this.build();
    // the hero sculpts are an asynchronous upgrade: when they arrive (and match this definition's
    // numbers) the affected meshes swap geometry in place, so pickables and rig structure never change
    loadHeroAsset().then((a) => {
      if (this.disposed || !heroMatches(this.def, a)) return;
      this.hero = a;
      this.applyHero();
    });
  }

  // ───────────────────────────────────────────── body profile (analytic surface)

  private bodyShape(): { flat: number; pear: number } {
    return { flat: this.def.body.flatBottom, pear: this.def.body.pear };
  }

  /** world y (rig space) of unit latitude u */
  private yOfU(u: number): number {
    const { flat } = this.bodyShape();
    const cut = -1 + flat;
    const yu = flat > 0 && u < cut ? cut + (u - cut) * 0.18 : u;
    return yu * this.ry + this.yOffset;
  }

  private radialOfU(u: number): number {
    return Math.sqrt(Math.max(0, 1 - u * u)) * (1 + this.bodyShape().pear * -u * 0.5);
  }

  private uOfY(y: number): number {
    let lo = -1, hi = 1;
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if (this.yOfU(mid) < y) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Point + outward normal on the body surface at a height fraction and yaw (0 = facing +Z). */
  surface(frac: number, yawDeg: number, pos = new THREE.Vector3(), nor = new THREE.Vector3()): { pos: THREE.Vector3; nor: THREE.Vector3 } {
    const y = frac * this.height;
    const u = this.uOfY(y);
    const r = this.radialOfU(u);
    const a = yawDeg * DEG;
    pos.set(Math.sin(a) * r * this.rx, y, Math.cos(a) * r * this.rz);
    const du = 0.01;
    const dr = (this.radialOfU(u + du) - this.radialOfU(u - du)) / (this.yOfU(u + du) - this.yOfU(u - du));
    const hx = Math.sin(a) / this.rx, hz = Math.cos(a) / this.rz;
    const hl = Math.hypot(hx, hz);
    const rr = Math.hypot(Math.sin(a) * this.rx, Math.cos(a) * this.rz);
    nor.set(hx / hl, -dr * rr, hz / hl).normalize();
    return { pos, nor };
  }

  // scratch objects for the per-frame paths (applyPose, orient, updateCurl): nothing is allocated while it runs
  private readonly sP = new THREE.Vector3();
  private readonly sN = new THREE.Vector3();
  private readonly sEye = new THREE.Vector3();
  private readonly sM = new THREE.Matrix4();
  private readonly sUp = new THREE.Vector3(0, 1, 0);

  private orient(obj: THREE.Object3D, pos: THREE.Vector3, nor: THREE.Vector3, push = 0): void {
    obj.position.copy(pos).addScaledVector(nor, push);
    this.sM.lookAt(this.sEye.copy(pos).add(nor), pos, this.sUp);
    obj.quaternion.setFromRotationMatrix(this.sM);
  }

  // ───────────────────────────────────────────── build

  build(): void {
    for (const o of this.built) {
      o.parent?.remove(o);
      o.traverse((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.dispose());
    }
    this.built = [];
    this.pickables.length = 0;
    this.eyes = [];
    this.cheeks = [];
    this.feet = [];
    this.leaf = null;
    this.bellyMesh = null;
    const d = this.def;
    const keep = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D = this.pivot): T => {
      parent.add(o);
      this.built.push(o);
      return o;
    };

    // body
    this.rx = d.body.width / 2;
    this.rz = d.body.depth / 2;
    const flat = d.body.flatBottom;
    this.ry = d.body.height / (2 - 0.82 * flat);
    this.yOffset = (1 - 0.82 * flat) * this.ry;
    this.height = d.body.height;
    this.root.scale.setScalar(d.scale * (this.designCore === undefined ? 1 : proceduralCurletDesignScale(d, this.designCore)));
    const bodyGeo = prep(sphereGeo(this.rx, this.ry, this.rz, { pear: d.body.pear, flat }, d.body.segments));
    bodyGeo.translate(0, this.yOffset, 0);
    bakeAO(bodyGeo, 0.22, 0.35);
    const body = keep(new THREE.Mesh(bodyGeo, this.mats.body));
    this.bodyMesh = body;
    body.castShadow = true;
    body.receiveShadow = true;
    body.name = 'body';
    this.pickables.push(body);

    // belly patch
    if (d.belly.enabled) {
      const s = this.surface(d.belly.y + d.belly.size[1] / this.height * 0.5, 0);
      const g = prep(sphereGeo(d.belly.size[0] / 2, d.belly.size[1] / 2, d.belly.size[2] / 2, {}, [28, 16]));
      const belly = keep(new THREE.Mesh(g, this.mats.belly));
      this.orient(belly, s.pos, s.nor, -d.belly.size[2] * 0.32);
      belly.receiveShadow = true;
      belly.name = 'belly';
      this.bellyMesh = belly;
    }

    // eyes
    const f = d.face;
    const ew = f.eyeSize[0] * 0.6, eh = f.eyeSize[1] * 0.6;
    for (const side of [-1, 1]) {
      const holder = keep(new THREE.Group());
      holder.name = side < 0 ? 'eye-right' : 'eye-left';
      const open = new THREE.Mesh(prep(sphereGeo(1, 1, 1, {}, [18, 12])), this.mats.eye);
      open.scale.set(ew, eh, 0.018);
      const arcR = ew * 1.05;
      const happy = new THREE.Mesh(prep(torusGeo(arcR, 0.0105, 180)), this.mats.eye);
      happy.position.y = -arcR * 0.35;
      const sleep = new THREE.Mesh(prep(torusGeo(arcR, 0.0105, 180)), this.mats.eye);
      sleep.rotation.z = Math.PI;
      sleep.position.y = arcR * 0.45;
      const highlight = new THREE.Mesh(prep(sphereGeo(f.highlight, f.highlight, f.highlight * 0.5, {}, [10, 8])), this.mats.highlight);
      highlight.position.set(ew * 0.32 * -side * -1, eh * 0.4, 0.016);
      holder.add(open, happy, sleep, highlight);
      // a smaller second catch-light on the opposite lower side makes the eye read as wet and alive at any size
      let highlight2: THREE.Mesh | null = null;
      if (f.highlight2 > 0) {
        highlight2 = new THREE.Mesh(prep(sphereGeo(f.highlight2, f.highlight2, f.highlight2 * 0.5, {}, [8, 6])), this.mats.highlight);
        highlight2.position.set(-ew * 0.34 * side, -eh * 0.4, 0.016);
        holder.add(highlight2);
      }
      this.eyes.push({ side, holder, open, happy, sleep, highlight, highlight2 });
    }

    // cheeks
    for (const side of [-1, 1]) {
      const g = prep(sphereGeo(f.cheekSize[0] / 2, f.cheekSize[1] / 2, 0.012, {}, [18, 10]));
      const cheek = keep(new THREE.Mesh(g, this.mats.cheek));
      cheek.name = side < 0 ? 'cheek-right' : 'cheek-left';
      const s = this.surface(f.cheekLine, side * f.cheekSpacingDeg);
      this.orient(cheek, s.pos, s.nor, -0.002);
      this.cheeks.push(cheek);
    }

    // mouth: smile arc + open mouth
    const mouthHolder = keep(new THREE.Group());
    mouthHolder.name = 'mouth';
    const ms = this.surface(f.mouthLine, 0);
    this.orient(mouthHolder, ms.pos, ms.nor, 0.002);
    this.mouthSmile = new THREE.Mesh(prep(torusGeo(f.mouthSize, 0.0085, 180)), this.mats.eye);
    this.mouthSmile.rotation.z = Math.PI;
    this.mouthOpen = new THREE.Mesh(prep(sphereGeo(1, 1, 1, {}, [16, 10])), this.mats.mouth);
    this.mouthOpen.position.y = -f.mouthSize * 0.55;
    mouthHolder.add(this.mouthSmile, this.mouthOpen);

    // tail (cotton puff on a pivot so it can wag)
    const ts = this.surface(d.tail.height / this.height, 180);
    this.tailPivot = keep(new THREE.Group());
    this.tailPivot.position.copy(ts.pos);
    const tail = new THREE.Mesh(prep(sphereGeo(d.tail.radius, d.tail.radius * 0.92, d.tail.radius, { lumps: 0.09, seed: 17 }, [18, 12])), this.mats.belly);
    this.tailMesh = tail;
    tail.name = 'tail';
    tail.position.copy(ts.nor).multiplyScalar(d.tail.radius * 0.6);
    tail.castShadow = true;
    this.tailPivot.add(tail);
    this.pickables.push(tail);

    // feet (grounded on root)
    for (const side of [-1, 1]) {
      const g = prep(sphereGeo(d.feet.size[0] / 2, d.feet.size[1] / 2, d.feet.size[2] / 2, { flat: 0.35 }, [18, 10]));
      bakeAO(g, 0.3, 0.3);
      const foot = keep(new THREE.Mesh(g, this.mats.feet), this.root);
      foot.name = side < 0 ? 'foot-right' : 'foot-left';
      foot.position.set(side * d.feet.spacing, d.feet.size[1] * 0.3, d.feet.forward);
      foot.castShadow = true;
      this.feet.push(foot);
      this.pickables.push(foot);
    }

    // curl (dynamic tube) + bud
    const N = d.curl.rings, R = d.curl.radial;
    const geo = new THREE.BufferGeometry();
    this.curlPos = new Float32Array(N * (R + 1) * 3);
    this.curlNor = new Float32Array(N * (R + 1) * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.curlPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.curlNor, 3).setUsage(THREE.DynamicDrawUsage));
    const col = new Float32Array(N * (R + 1) * 3);
    for (let i = 0; i < N; i++) {
      const ao = 0.72 + 0.28 * Math.min(1, i / (N * 0.3));
      for (let j = 0; j <= R; j++) col.set([ao, ao, ao], (i * (R + 1) + j) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(N * (R + 1) * 2), 2));
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++)
      for (let j = 0; j < R; j++) {
        const a = i * (R + 1) + j, b = a + R + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    geo.setIndex(idx);
    this.curlMesh = keep(new THREE.Mesh(geo, this.mats.curl));
    this.curlMesh.castShadow = true;
    this.curlMesh.frustumCulled = false;
    this.curlMesh.name = 'curl';
    this.pickables.push(this.curlMesh);
    const cs = this.surface(0.985, 0);
    this.curlBase.copy(cs.pos).add(new THREE.Vector3(0, -0.01, -0.03));
    const br = d.curl.budRadius;
    const budGeo = prep(mergeAll([prep(sphereGeo(br, br * 1.15, br, {}, [18, 12]))]));
    this.bud = keep(new THREE.Mesh(budGeo, this.mats.bud));
    this.bud.castShadow = true;
    this.bud.name = 'bud';
    this.pickables.push(this.bud);
    // the leaf on the stem (positioned and posed in updateCurl, so it rides the stem's bend and sway)
    if (d.leaf.enabled) {
      const L = d.leaf;
      this.leaf = keep(new THREE.Mesh(prep(bladeGeo(L.length, L.width, L.thickness, L.fold, L.bend)), this.mats.curl));
      this.leaf.castShadow = true;
      this.leaf.frustumCulled = false;
      this.leaf.name = 'leaf';
      this.pickables.push(this.leaf);
    }
    this.halo = keep(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.haloMat));
    this.halo.renderOrder = 5;
    this.halo.frustumCulled = false;
    // Hidden until applyPose says it glows (a rig that was never posed must not leak a quad), and never an AO occluder:
    // its vertex shader billboards it, so the AO G-buffer would otherwise see a 2 m wall through the body.
    this.halo.visible = false;
    setAoRole(this.halo, 'skip');

    this.blob.scale.set(this.rx * 1.25 * this.footScale(), 1, this.rz * 1.25 * this.footScale());
    this.haloMat.uniforms.uColor.value.copy(this.mats.bud.color);
    this.budLight.color.copy(this.mats.bud.color);
    this.updateCurl(d.curl.rest, 0, 0);
    this.patchCoats();
    if (this.hero) this.applyHero(); // a rebuild (new materials, new def) must not fall back to the blobs
  }

  /** Swap the hero sculpts into the built meshes. Geometry only: names, materials, pickables and placement are untouched. */
  private applyHero(): void {
    const a = this.hero;
    if (!a || !this.bodyMesh || !this.tailMesh) return;
    this.bodyMesh.geometry.dispose();
    this.bodyMesh.geometry = heroPart(a.body, 0.22, 0.35);
    this.tailMesh.geometry.dispose();
    this.tailMesh.geometry = heroPart(a.tail, 0, 0);
    for (const foot of this.feet) {
      foot.geometry.dispose();
      foot.geometry = heroPart(a.foot, 0.3, 0.3);
    }
  }

  setMaterials(m: CreatureMaterials): void {
    this.mats = m;
    this.build();
  }

  setDef(def: CreatureDefT, m: CreatureMaterials, pattern?: CoatPattern): void {
    this.def = def;
    this.hero = heroMatches(def, this.hero) ? this.hero : null; // a hand-edited def loses its sculpt eligibility
    this.mats = m;
    this.pattern = pattern;
    this.build();
  }

  /** Test seam: install (or clear) hero geometry without loading the GLB; same match rule as the real load. */
  injectHeroMeshesForTest(a: HeroAsset | null): void {
    this.hero = heroMatches(this.def, a) ? a : null;
    this.build();
  }

  // ───────────────────────────────────────────── curl

  private tmp = {
    p: [] as THREE.Vector3[],
    t: [] as THREE.Vector3[],
    n: new THREE.Vector3(),
    b: new THREE.Vector3(),
    q: new THREE.Quaternion(),
    v: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    ax: new THREE.Vector3(),
    ay: new THREE.Vector3(),
    m: new THREE.Matrix4(),
    fwd: new THREE.Vector3(),
    side: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
  };

  updateCurl(amount: number, bendDeg: number, swayDeg: number, leafDeg?: number): void {
    const c = this.def.curl;
    const N = c.rings, R = c.radial, L = c.length;
    const { p, t } = this.tmp;
    while (p.length < N) p.push(new THREE.Vector3());
    while (t.length < N) t.push(new THREE.Vector3());
    const yaw = c.planeYawDeg * DEG;
    const fwd = this.tmp.fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    const side = this.tmp.side.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = this.tmp.up;
    const total = amount * c.turns * Math.PI * 2;
    const ds = L / (N - 1);
    p[0].copy(this.curlBase);
    let lateral = 0;
    for (let i = 1; i < N; i++) {
      const s = (i - 0.5) / (N - 1);
      const theta = (c.leanDeg + bendDeg) * DEG + total * Math.pow(s, 2.4);
      lateral = c.helix * 2 * s;
      p[i].copy(p[i - 1]).addScaledVector(fwd, Math.sin(theta) * ds).addScaledVector(up, Math.cos(theta) * ds).addScaledVector(side, lateral * ds);
    }
    // side sway rotates the whole stem around the forward axis at its base
    if (swayDeg) {
      const q = this.tmp.q.setFromAxisAngle(fwd, swayDeg * DEG);
      for (let i = 1; i < N; i++) p[i].sub(this.curlBase).applyQuaternion(q).add(this.curlBase);
    }
    for (let i = 0; i < N; i++) {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(N - 1, i + 1)];
      t[i].subVectors(b, a).normalize();
    }
    // parallel-transport frames
    const n = this.tmp.n.copy(side).addScaledVector(t[0], -side.dot(t[0])).normalize();
    const bvec = this.tmp.b;
    for (let i = 0; i < N; i++) {
      if (i > 0) {
        const q = this.tmp.q.setFromUnitVectors(t[i - 1], t[i]);
        n.applyQuaternion(q).addScaledVector(t[i], -n.dot(t[i])).normalize();
      }
      bvec.crossVectors(t[i], n).normalize();
      const s = i / (N - 1);
      const r = THREE.MathUtils.lerp(c.baseRadius, c.tipRadius, s) * (1 + 0.25 * (1 - s) ** 3);
      for (let j = 0; j <= R; j++) {
        const ang = (j / R) * Math.PI * 2;
        const cx = Math.cos(ang), sx = Math.sin(ang);
        const k = (i * (R + 1) + j) * 3;
        const nx = n.x * cx + bvec.x * sx, ny = n.y * cx + bvec.y * sx, nz = n.z * cx + bvec.z * sx;
        this.curlNor[k] = nx;
        this.curlNor[k + 1] = ny;
        this.curlNor[k + 2] = nz;
        this.curlPos[k] = p[i].x + nx * r;
        this.curlPos[k + 1] = p[i].y + ny * r;
        this.curlPos[k + 2] = p[i].z + nz * r;
      }
    }
    const g = this.curlMesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.normal.needsUpdate = true;
    // the leaf grows out of the stem at a fixed fraction, so it follows every bend and sway of the stem
    if (this.leaf) {
      const L = this.def.leaf;
      const k = Math.max(1, Math.min(N - 2, Math.round(L.along * (N - 1))));
      const tk = t[k];
      const { dir, ax, ay, v, m } = this.tmp;
      // outward direction: the curl's lean direction turned `aroundDeg` about the stem
      const lean = ax.copy(fwd).addScaledVector(tk, -fwd.dot(tk)).normalize();
      const across = ay.crossVectors(tk, lean).normalize();
      const around = L.aroundDeg * DEG;
      const out = v.copy(lean).multiplyScalar(Math.cos(around)).addScaledVector(across, Math.sin(around)).normalize();
      const lift = (leafDeg ?? L.liftDeg) * DEG;
      dir.copy(out).multiplyScalar(Math.cos(lift)).addScaledVector(tk, Math.sin(lift)).normalize();
      ay.copy(tk).addScaledVector(dir, -tk.dot(dir)).normalize();
      ax.crossVectors(ay, dir).normalize();
      if (L.rollDeg) {
        const r = L.rollDeg * DEG, cr = Math.cos(r), sr = Math.sin(r);
        const x0 = ax.x, x1 = ax.y, x2 = ax.z;
        ax.set(x0 * cr + ay.x * sr, x1 * cr + ay.y * sr, x2 * cr + ay.z * sr);
        ay.crossVectors(dir, ax).normalize();
      }
      const stemR = THREE.MathUtils.lerp(c.baseRadius, c.tipRadius, k / (N - 1));
      this.leaf.position.copy(p[k]).addScaledVector(out, stemR * 0.7);
      this.leaf.quaternion.setFromRotationMatrix(m.makeBasis(ax, ay, dir));
    }
    // bud sits on the tip, oriented along the tangent
    const tip = p[N - 1], tt = t[N - 1];
    this.bud.position.copy(tip).addScaledVector(tt, c.budRadius * 0.55);
    this.bud.quaternion.setFromUnitVectors(up, tt);
    this.halo.position.copy(this.bud.position);
  }

  // ───────────────────────────────────────────── pose

  /**
   * Shows a pose. `reach` is where each foot is along the walking direction relative to its home (the gait: a
   * planted foot stays where it was put while the body travels over it); omitted, the feet stay at home.
   */
  applyPose(p: Pose, night: number, reach?: readonly number[]): void {
    const d = this.def;
    this.hop.position.y = Math.max(-0.06, p.lift);
    this.hop.rotation.y = (p.spin ?? 0) * Math.PI * 2;
    const sq = p.squash;
    this.pivot.scale.set(1 + sq * 0.55, 1 - sq, 1 + sq * 0.55);
    this.pivot.rotation.set(p.lean * DEG, p.twist * DEG, p.roll * DEG);

    // eyes
    const f = d.face;
    const ew = f.eyeSize[0] * 0.6, eh = f.eyeSize[1] * 0.6;
    const openBase = p.eyeOpen * (1 - p.eyeSleep) * (1 - p.eyeHappy);
    const tmpP = this.sP, tmpN = this.sN;
    for (const e of this.eyes) {
      const isRight = e.side < 0;
      let open = openBase;
      let sleepArc = p.eyeSleep;
      if (isRight && p.peek > 0) {
        open = Math.max(open, p.peek * 1.05);
        sleepArc *= 1 - p.peek;
      }
      const s = this.surface(f.eyeLine + p.lookY * 0.045, e.side * f.eyeSpacingDeg + p.lookX * 10, tmpP, tmpN);
      this.orient(e.holder, s.pos, s.nor, 0.004);
      e.open.visible = open > 0.08;
      e.open.scale.set(ew, eh * Math.max(0.08, Math.min(1.3, open)), 0.018);
      e.highlight.visible = open > 0.5;
      e.highlight.position.y = eh * 0.38 * Math.min(1, open);
      if (e.highlight2) {
        e.highlight2.visible = open > 0.6;
        e.highlight2.position.y = -eh * 0.4 * Math.min(1, open);
      }
      const happy = p.eyeHappy * (isRight ? 1 - p.peek : 1);
      e.happy.visible = happy > 0.05;
      e.happy.scale.setScalar(Math.max(0.01, happy));
      const closed = Math.max(sleepArc, !e.open.visible && happy < 0.05 ? 1 : 0);
      e.sleep.visible = closed > 0.05;
      e.sleep.scale.setScalar(Math.max(0.01, closed));
    }
    // cheeks + mouth
    const blush = 0.75 + p.cheekGlow * 0.5;
    for (const c of this.cheeks) c.scale.set(blush, blush, 1);
    this.mats.cheek.emissive.copy(this.mats.cheek.color);
    this.mats.cheek.emissiveIntensity = p.cheekGlow * 0.18;
    const smile = THREE.MathUtils.clamp(p.mouthSmile, -1, 1);
    this.mouthSmile.scale.set(1 + p.mouthOpen * 0.25, Math.abs(smile) < 0.08 ? 0.08 : smile, 1);
    this.mouthOpen.visible = p.mouthOpen > 0.04;
    this.mouthOpen.scale.set(f.mouthSize * (0.75 + p.mouthOpen * 0.35), f.mouthSize * p.mouthOpen * 1.3, 0.012);

    // curl, tail, feet
    this.updateCurl(p.curl, p.curlBend, p.curlSway, p.leaf);
    this.tailPivot.rotation.set(0, p.tailWag * 0.55, p.tailWag * 0.25);
    const lift = Math.max(0, p.lift);
    const footK = 1 / this.root.scale.z;
    for (let i = 0; i < this.feet.length; i++) {
      const step = i === 0 ? p.footL : p.footR;
      const foot = this.feet[i];
      foot.position.y = d.feet.size[1] * 0.3 + step * 0.05 + lift * 0.85;
      foot.position.z = d.feet.forward + step * 0.035 + (reach?.[i] ?? 0) * footK; // reach is in world units; the root is scaled
      foot.rotation.x = -step * 0.35;
    }
    // night glow
    const glow = night + p.budGlow * 0.7;
    this.mats.bud.emissiveIntensity = 0.12 + glow * 1.4;
    this.haloMat.uniforms.uOpacity.value = Math.min(1, night * 0.55 + p.budGlow * 0.35);
    this.haloMat.uniforms.uSize.value = 0.32 + p.budGlow * 0.08;
    this.halo.visible = this.haloMat.uniforms.uOpacity.value > 0.01;
    // The light stays in the scene at intensity 0 by day. Toggling `visible` changes the number of lights in the scene,
    // which changes every lit material's shader key: the first dusk of a session recompiled the whole scene
    // (measured 527 ms in one frame, 19 -> 36 programs). A point light at 0 costs a few ALU ops per fragment instead.
    this.budLight.intensity = (night * 0.9 + p.budGlow * 0.5) * 1.1;
    this.bud.updateWorldMatrix(true, false);
    this.bud.getWorldPosition(this.budWorld);
    this.root.worldToLocal(this.budLight.position.copy(this.budWorld));
    this.budLight.position.y += 0.05;
    this.headWorld.set(0, this.height * 1.25 + this.hop.position.y, 0);
    this.root.localToWorld(this.headWorld);
    // contact shadow shrinks while airborne
    const bs = 1 - Math.min(0.6, lift * 1.6);
    this.blob.scale.set(this.rx * 1.25 * bs * this.footScale(), 1, this.rz * 1.25 * bs * this.footScale());
  }

  /** Where a foot is in the world right now (diagnostics and the motion strip: the planted-foot check reads this). */
  /**
   * World-space bounds (m) of everything solid in the current pose: every visible mesh except the contact blob and the
   * night halo, measured vertex by vertex so the animated curl counts. Call after `applyPose`. This is the number the
   * World Scale Standard limits (standards.scale.creature.maxHeight), permanent features included.
   */
  solidBounds(out: THREE.Box3 = new THREE.Box3()): THREE.Box3 {
    out.makeEmpty();
    this.root.updateMatrixWorld(true);
    const v = this.sP;
    this.root.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o === this.blob || o === this.halo) return;
      const pos = m.geometry.getAttribute('position');
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) out.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
    });
    return out;
  }

  footWorld(i: number, out: THREE.Vector3): THREE.Vector3 {
    const foot = this.feet[i];
    if (!foot) return out.set(0, 0, 0);
    foot.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(foot.matrixWorld);
  }

  // ───────────────────────────────────────────── creature weather (P03 WP5)

  /** Upward-facing vertices of the body and tail meshes, rebuilt whenever a mesh's geometry is swapped (hero sculpt, rebuild). */
  private snowSites: { mesh: THREE.Mesh; geo: THREE.BufferGeometry; idx: Uint32Array }[] = [];
  private readonly snowV = new THREE.Vector3();

  /**
   * A point on the moving coat where snow rests: an upward-facing vertex of the body or tail mesh (the head cap, back,
   * ears and tail top), taken through the mesh's current world matrix so it follows the squash, hop and shake pose.
   * `u` and `w` are two 0..1 randoms: `u` picks the vertex, `w` the lower or higher of two candidates (the higher wins
   * most of the time, so powder leaves the cap and the back rather than the flank). Returns false when the rig has no sites.
   */
  snowPoint(u: number, w: number, out: THREE.Vector3): boolean {
    const meshes = [this.bodyMesh, this.tailMesh];
    for (let m = 0; m < meshes.length; m++) {
      const mesh = meshes[m];
      if (!mesh) continue;
      const site = this.snowSites[m];
      if (site && site.geo === mesh.geometry) continue;
      const nor = mesh.geometry.getAttribute('normal');
      const pos = mesh.geometry.getAttribute('position');
      const list: number[] = [];
      if (nor && pos) for (let i = 0; i < nor.count; i++) if (nor.getY(i) > 0.45) list.push(i);
      this.snowSites[m] = { mesh, geo: mesh.geometry, idx: Uint32Array.from(list) };
    }
    const body = this.snowSites[0], tail = this.snowSites[1];
    const bn = body?.idx.length ?? 0, tn = tail?.idx.length ?? 0;
    if (bn + tn === 0) return false;
    // 85% of the powder comes off the body (cap and back), the rest off the tail
    const site = tn > 0 && (bn === 0 || w > 0.85) ? tail : body;
    const list = site.idx;
    const n = list.length;
    const a = list[Math.min(n - 1, Math.floor(u * n))];
    const b = list[Math.min(n - 1, Math.floor(((u * 7.31) % 1) * n))];
    const posAttr = site.geo.getAttribute('position');
    const v = this.snowV;
    // the higher of two candidates (rig-space height is the mesh-local y for the body and tail alike)
    const pick = posAttr.getY(a) >= posAttr.getY(b) ? a : b;
    v.fromBufferAttribute(posAttr, pick);
    site.mesh.updateWorldMatrix(true, false);
    out.copy(v).applyMatrix4(site.mesh.matrixWorld);
    return true;
  }

  /** Write the coat's weather state (0..1 wet, 0..1 snow, 0..1 face-mask strength, seconds clock). */
  setWeather(wet: number, snow: number, face: number, time: number): void {
    this.wx.value.set(wet, snow, face, time);
  }

  /** Write the coat's look constants (porosity, roughness floor when wet, face-band padding in metres). */
  setWeatherLook(porosity: number, glossFloor: number, facePad: number): void {
    this.wxLook.value.set(porosity, glossFloor, facePad, 0);
  }

  /**
   * Clone the coat materials (body, belly, feet, tail) onto their meshes and inject the creature-weather shading on
   * top of the shared world patch. The library materials stay untouched — they are shared by every rig; each clone
   * keeps the base `onBeforeCompile` (called first) and adds per-creature uniforms plus a mesh-local → rig-space
   * transform, so the snow line and the face mask land in the same coordinates on every mesh. Body and face constants
   * are baked into the GLSL and into the program cache key, so all rigs of one definition share a single program.
   */
  private patchCoats(): void {
    for (const m of this.coatClones) m.dispose();
    this.coatClones = [];
    const body = this.bodyMesh;
    if (!body) return;
    const f = this.def.face;
    body.geometry.computeBoundingBox();
    const bb = body.geometry.boundingBox!;
    const bodyMin = bb.min.y;
    const bodyInv = 1 / Math.max(1e-4, bb.max.y - bb.min.y);
    const faceY0 = f.mouthLine * this.height;
    const faceY1 = f.eyeLine * this.height + f.eyeSize[1] * 0.6 + 0.02;
    const faceZ0 = this.surface(f.eyeLine, 0).pos.z * 0.45;
    const consts =
      `const float PB_CR_BODY_MIN = ${bodyMin.toFixed(4)};\n` +
      `const float PB_CR_BODY_INV = ${bodyInv.toFixed(4)};\n` +
      `const float PB_CR_FACE_Y0 = ${faceY0.toFixed(4)};\n` +
      `const float PB_CR_FACE_Y1 = ${faceY1.toFixed(4)};\n` +
      `const float PB_CR_FACE_Z0 = ${faceZ0.toFixed(4)};\n`;
    const key = `pb-world-v9-crwx:${bodyMin.toFixed(4)}|${bodyInv.toFixed(4)}|${faceY0.toFixed(4)}|${faceY1.toFixed(4)}|${faceZ0.toFixed(4)}`;
    const coats: THREE.Mesh[] = [body, ...this.feet, this.tailMesh];
    if (this.bellyMesh) coats.push(this.bellyMesh);
    const scratchM = new THREE.Matrix4();
    // the tail is a child of the tail pivot: its rig-space home is pivot position + local offset
    const tailOfs = this.tailMesh.position.clone().add(this.tailPivot.position);
    for (const mesh of coats) {
      const src = mesh.material as THREE.MeshStandardMaterial;
      const base = src.onBeforeCompile;
      const clone = src.clone();
      const rot = new THREE.Matrix3().setFromMatrix4(scratchM.makeRotationFromQuaternion(mesh.quaternion));
      const ofs = mesh === body ? new THREE.Vector3() : mesh === this.tailMesh ? tailOfs : mesh.position.clone();
      const pattern = mesh === body && this.pattern ? COAT_PATTERN_ID[this.pattern] : 0;
      clone.onBeforeCompile = (shader, renderer) => {
        base.call(src, shader, renderer);
        shader.uniforms.uCreatureWx = this.wx;
        shader.uniforms.uCreatureWxLook = this.wxLook;
        shader.uniforms.uCrRot = { value: rot };
        shader.uniforms.uCrOfs = { value: ofs };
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
      clone.customProgramCacheKey = () => pattern ? `${key}:pattern` : key;
      mesh.material = clone;
      this.coatClones.push(clone);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const o of this.built) o.traverse((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.dispose());
    for (const m of this.coatClones) m.dispose();
    this.coatClones = [];
    this.blob.geometry.dispose();
    this.haloMat.dispose();
    this.root.removeFromParent();
  }
}
