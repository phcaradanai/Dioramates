/**
 * Stylised pond water (Bible 06/07 + P03 / WP2). One surface per pond, built on MeshStandardMaterial so it still receives
 * scene lighting, shadows and cloud shade. Layers, all read from `vfx.water` / `vfx.floating`:
 *
 *  - ambient motion: domain-warped noise normals (not a scrolling texture); glassier at zero wind
 *  - wind waves: crests travelling with `uWind`, strength from the shared WindField (`pbWindSample`), broken into
 *    cat's-paw patches; calm = nearly glassy, gust = visible chop
 *  - ring ripples: world-anchored events in a per-pond buffer (`RippleBuffer`), from real raindrop impacts (`rainHit`,
 *    the precipitation field's true contact points), landings, steps at the bank, splashes; the CPU and GLSL ring
 *    shape are the same formula (`ringProfile`)
 *  - shoreline: the foam line swashes in and out, thicker and with a second wash line in wind
 *  - floating debris: leaves/petals that landed (or blew on) float, bob, drift downwind, fade - ONE instanced draw call
 *
 * Trigger / owner / cap / cleanup per effect: see `WaterSurface.update`. The eco tier shrinks the ring cap (rain impact
 * count follows the caller's particle budget); debris keeps moving but is capped by `vfx.floating.cap`.
 */
import * as THREE from 'three';
import { Rng, hashString } from '../core/rng.ts';
import {
  DebrisPool,
  RING_FULL,
  RippleBuffer,
  pondSdf,
  type DebrisKind,
  type PondRect,
} from '../core/waterLayers.ts';
import { RIPPLE_SLOTS, type Floating, type WaterLayers } from '../core/waterSchema.ts';
import { leafGeo } from './geometry.ts';
import type { WorldUniforms } from './materials.ts';
import { WIND_CHUNK, WIND_UNIFORMS } from './windChunk.ts';

const wetTmp = new THREE.Color();
/** Soak a palette colour: desaturate toward its own grey, then darken (`vfx.floating.wetShade`). Never mutates the input. */
function wetTone(c: THREE.Color, shade: number): THREE.Color {
  const g = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return c.clone().lerp(wetTmp.setScalar(g), shade * 0.5).multiplyScalar(1 - shade * 0.45);
}

export interface WaterParams {
  shallow: THREE.Color;
  deep: THREE.Color;
  foam: THREE.Color;
  opacity: number;
  /** Surface microroughness; global water defaults to 0.18. A habitat's atmosphere profile may lower it for glassier reflections. */
  roughness?: number;
  /** IBL reflection strength of the standard material; global default 0.9. */
  envMapIntensity?: number;
  /** Warm canopy/sky sheen colour layered over the IBL reflection by the Fresnel-weighted term. */
  reflection?: THREE.Color;
  /** 0..1 strength of the stylized reflection sheen; 0 for scenes without an atmosphere profile. */
  reflectionStrength?: number;
  waveSpeed: number;
  waveScale: number;
  rippleStrength: number;
  layers: WaterLayers;
  floating: Floating;
  /** palette colours for floating leaves / petals (`floating.leafColors` / `petalColors`, resolved) */
  leafColors: THREE.Color[];
  petalColors: THREE.Color[];
  /** optional world-space current vector [vx, vz] (m/s) for flowing streams */
  flow?: [number, number];
  /** optional open-edge mask [n, e, s, w] (1 = connects seamlessly to adjacent water tile) */
  openEdges?: [number, number, number, number];
  /** optional extra world-space rectangles (e.g. pond inlet neck) for containment checks */
  extraRects?: readonly { x0: number; z0: number; x1: number; z1: number }[];
}

/** What `update` needs from the world each frame. */
export interface WaterEnv {
  /** rain intensity 0..1. Kept for the world's env literal: rain rings now come from real impacts (`rainHit`), so this is not read. */
  rain: number;
  /** the wind vector falling leaves use (m/s) and the 0..1 gust envelope */
  windX: number;
  windZ: number;
  gust: number;
  /** 0..1 how much the season litters the water (autumn / spring blossom) */
  litter: number;
  /** quality tier scale 0..1 (eco shrinks the ring cap; rain impacts thin with the caller's particle budget) */
  quality?: number;
  /**
   * 0..1 chance a rain drop at x,z is stopped by a canopy / roof before the pond. Kept for the world's env literal:
   * real impacts already respect shelter (a drop under a canopy never reaches the pond), so this is not read.
   */
  shelter?: (x: number, z: number) => number;
}

const f = (n: number) => n.toFixed(5);
const MIN_RINGS = 6;
const PETAL_SCALE: readonly [number, number, number] = [0.85, 1, 0.6];

const e3 = new THREE.Euler();
const q4 = new THREE.Quaternion();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const m4 = new THREE.Matrix4();

export class WaterSurface {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshStandardMaterial;
  /** world-space rect of the open water: centre xz + half extents */
  readonly rect: PondRect;
  readonly ripples: RippleBuffer;
  readonly debris: DebrisPool;
  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly rippleVecs = Array.from({ length: RIPPLE_SLOTS }, () => new THREE.Vector4(0, 0, -1e4, 0));
  private readonly tintRng: Rng;
  private readonly rainCfg = { rainRippleCapPerFrame: 1, rainRippleReserve: 0 };
  /** rain rings started this frame; reset in `update`, capped at `rainRippleCapPerFrame` */
  private rainFrame = 0;
  private layers: WaterLayers;
  private floating: Floating;
  private leafColors: THREE.Color[] = [];
  private petalColors: THREE.Color[] = [];
  private quality = 1;
  private synced = -1;
  private readonly debrisEnv = { windX: 0, windZ: 0, gust: 0 };
  private readonly inside: [number, number] = [0, 0];
  private flowX = 0;
  private flowZ = 0;
  private readonly extraRects: readonly { x0: number; z0: number; x1: number; z1: number }[];

  constructor(geometry: THREE.BufferGeometry, rect: PondRect, params: WaterParams, world: WorldUniforms) {
    this.rect = rect;
    this.extraRects = params.extraRects ?? [];
    this.flowX = params.flow?.[0] ?? 0;
    this.flowZ = params.flow?.[1] ?? 0;
    this.layers = params.layers;
    this.floating = params.floating;
    const seed = hashString(`pond:${rect.cx.toFixed(3)}:${rect.cz.toFixed(3)}`);
    this.ripples = new RippleBuffer(rect, params.layers);
    this.debris = new DebrisPool(rect, params.floating, seed ^ 0x5bd1);
    this.tintRng = new Rng(seed ^ 0x9e37);
    const oe = params.openEdges ?? [0, 0, 0, 0];
    this.uniforms = {
      uShallow: { value: params.shallow.clone() },
      uDeep: { value: params.deep.clone() },
      uFoam: { value: params.foam.clone() },
      uRect: { value: new THREE.Vector4(rect.cx, rect.cz, rect.hx, rect.hz) },
      uRadius: { value: rect.radius },
      uWave: { value: new THREE.Vector3(params.waveSpeed, params.waveScale, params.rippleStrength) },
      uFlow: { value: new THREE.Vector2(this.flowX, this.flowZ) },
      uOpenEdges: { value: new THREE.Vector4(oe[0], oe[1], oe[2], oe[3]) },
      uRipples: { value: this.rippleVecs },
      uRippleLife: { value: new THREE.Vector2() },
      uRing: { value: new THREE.Vector4() },
      uWW: { value: new THREE.Vector4() },
      uWW2: { value: new THREE.Vector4() },
      uReflect: { value: (params.reflection ?? new THREE.Color(1, 0.7, 0.45)).clone() },
      uReflectStrength: { value: params.reflectionStrength ?? 0 },
    };
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0,
      transparent: true,
      opacity: params.opacity,
      depthWrite: false,
      envMapIntensity: 0.9,
    });
    mat.name = 'water';
    const u = this.uniforms;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u, {
        uTime: world.uTime,
        uClouds: world.uClouds,
        uWind: world.uWind,
        uWindField: world.uWindField,
        uWindTurb: world.uWindTurb,
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${COMMON}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOR}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
        .replace('#include <opaque_fragment>', `outgoingLight *= wCloud(vWaterWorld);
// Stylized reflection sheen (H03 atmosphere): Fresnel-weighted warm canopy/sky glow riding the ripple normals,
// layered over the material's IBL reflection. No extra render pass, no screen-space blur; strength 0 disables it.
float wFres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
float wCanopy = 0.68 + 0.32 * sin(vWaterWorld.x * 6.5 + uTime * 0.55) * sin(vWaterWorld.z * 5.5 - uTime * 0.4);
outgoingLight += uReflect * uReflectStrength * (0.28 + 0.72 * wFres) * wCanopy;
#include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'pb-water-v4';
    this.material = mat;
    this.mesh = new THREE.Mesh(geometry, mat);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
    this.mesh.name = 'water';

    // one instanced mesh for every floating piece: a single extra draw call per pond
    const leaf = leafGeo(0.03, 0.005, 0.058);
    leaf.deleteAttribute('color');
    leaf.deleteAttribute('sway');
    const debrisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide });
    debrisMat.name = 'water-debris';
    this.debrisMesh = new THREE.InstancedMesh(leaf, debrisMat, this.debris.slots);
    this.debrisMesh.name = 'water:debris';
    this.debrisMesh.count = 0;
    this.debrisMesh.visible = false;
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.receiveShadow = true;
    this.debrisMesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.add(this.debrisMesh);

    this.setParams(params);
  }

  setParams(p: WaterParams): void {
    (this.uniforms.uShallow.value as THREE.Color).copy(p.shallow);
    (this.uniforms.uDeep.value as THREE.Color).copy(p.deep);
    (this.uniforms.uFoam.value as THREE.Color).copy(p.foam);
    (this.uniforms.uWave.value as THREE.Vector3).set(p.waveSpeed, p.waveScale, p.rippleStrength);
    (this.uniforms.uReflect.value as THREE.Color).copy(p.reflection ?? new THREE.Color(1, 0.7, 0.45));
    this.uniforms.uReflectStrength.value = p.reflectionStrength ?? 0;
    this.material.roughness = p.roughness ?? 0.18;
    this.material.envMapIntensity = p.envMapIntensity ?? 0.9;
    this.material.opacity = p.opacity;
    this.layers = p.layers;
    this.floating = p.floating;
    // a floating piece is soaked: darker and flatter than the dry airborne palette (`floating.wetShade`)
    this.leafColors = p.leafColors.map((c) => wetTone(c, p.floating.wetShade));
    this.petalColors = p.petalColors.map((c) => wetTone(c, p.floating.wetShade));
    const L = p.layers;
    (this.uniforms.uRippleLife.value as THREE.Vector2).set(L.rippleLife[0], L.rippleLife[1]);
    (this.uniforms.uRing.value as THREE.Vector4).set(L.ringSpeed[0], L.ringSpeed[1], L.ringWidth[0], L.ringWidth[1]);
    (this.uniforms.uWW.value as THREE.Vector4).set(L.windWaves.amp, L.windWaves.calm, L.windWaves.windToAmp, L.windWaves.windRef);
    (this.uniforms.uWW2.value as THREE.Vector4).set(L.windWaves.choppiness, L.shore.swash, L.shore.swashWind, 0);
    this.ripples.setConfig(L);
    this.debris.setConfig(p.floating);
    this.applyQuality();
  }

  /** Eco tier: 1 = full, lower shrinks the live ring cap (rain impacts thin with the caller's particle budget). */
  setQuality(scale: number): void {
    const q = Math.max(0.1, Math.min(1, scale));
    if (q === this.quality) return;
    this.quality = q;
    this.applyQuality();
  }

  private applyQuality(): void {
    const L = this.layers;
    const limit = Math.max(MIN_RINGS, Math.round(L.rippleCap * this.quality));
    this.ripples.setLimit(Math.min(limit, RIPPLE_SLOTS));
    this.rainCfg.rainRippleCapPerFrame = L.rainRippleCapPerFrame;
    this.rainCfg.rainRippleReserve = Math.min(L.rainRippleReserve, Math.max(0, this.ripples.limit - 2));
    (this.uniforms.uWW2.value as THREE.Vector4).w = this.ripples.limit;
  }

  /**
   * Start a ring at world x,z (strength ~0.1 raindrop .. 1 splash). Rejected outside THIS pond's open water. Strong rings
   * recycle the weakest live one when the buffer is full. Returns whether a ring started.
   */
  ripple(x: number, z: number, strength: number, time: number): boolean {
    return this.ripples.push(x, z, strength, time) >= 0;
  }

  /**
   * A real raindrop struck the open water at x,z — the precipitation field's true impact point, so shelter under a canopy
   * or roof is inherent. Strength is `contact.rain` with a deterministic per-position jitter; at most `rainRippleCapPerFrame`
   * start per frame and rain never evicts creature rings (`rainRippleReserve`). Returns whether a ring started.
   */
  rainHit(x: number, z: number, time: number): boolean {
    const cfg = this.rainCfg;
    if (this.rainFrame >= cfg.rainRippleCapPerFrame) return false;
    // deterministic jitter from the impact point: no RNG state, the same drop always makes the same ring
    const jitter = 0.75 + 0.5 * Math.abs((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1);
    if (this.ripples.push(x, z, this.layers.contact.rain * jitter, time, false, cfg.rainRippleReserve) < 0) return false;
    this.rainFrame++;
    return true;
  }

  /**
   * A foot or landing next to the pond (on the bank, outside the open water but within `bankReach`) rings the nearest water,
   * weaker with distance. Inside the open water the caller's own `ripple` handles it, so this does nothing there.
   * Trigger: surface contact `step` / `land`; `rest` does not ring. Duration: one ring life. Cap: the ring buffer.
   */
  contact(x: number, z: number, intensity: number, time: number, kind: string): boolean {
    if (kind === 'rest' || kind === 'bump') return false;
    const reach = this.layers.bankReach;
    const n = this.inside;
    const d = pondSdf(this.rect, x, z, n);
    if (d <= 0 || d > reach) return false;
    const C = this.layers.contact;
    const near = 1 - 0.5 * (d / reach);
    const power = intensity * near * (kind === 'land' ? C.land : C.step);
    return this.ripples.push(x - n[0] * (d + C.inset), z - n[1] * (d + C.inset), power, time) >= 0;
  }

  /**
   * A falling leaf or petal reached the water at x,z: the pond keeps it as floating debris (the caller removes its own
   * particle when this returns true). The landing ring is the caller's (`vfx.leaves.landRipple`).
   */
  land(kind: string, x: number, z: number, _time: number): boolean {
    const k: DebrisKind = kind === 'petal' ? 1 : 0;
    return this.debris.land(k, x, z, this.tintFor(k), false);
  }

  private readonly tintForKind = (kind: DebrisKind): number => this.tintFor(kind);

  private tintFor(kind: DebrisKind): number {
    const nl = this.leafColors.length, np = this.petalColors.length;
    if (kind === 1 && np > 0) return nl + Math.floor(this.tintRng.next() * np);
    return nl > 0 ? Math.floor(this.tintRng.next() * nl) : 0;
  }

  /**
   * Per frame. Resets the per-frame rain-impact budget, steps the drifting debris (cap `vfx.floating.cap`, one draw
   * call) and uploads the ring uniforms (only when a ring changed). Rain rings themselves arrive between frames as
   * real impacts (`rainHit`, from the precipitation field), not from a statistical spawner.
   */
  update(dt: number, time: number, env: WaterEnv): void {
    this.setQuality(env.quality ?? 1);
    this.rainFrame = 0;
    if (this.ripples.version !== this.synced) this.syncRipples();

    const de = this.debrisEnv;
    de.windX = env.windX + this.flowX * 0.25;
    de.windZ = env.windZ + this.flowZ * 0.25;
    de.gust = env.gust;
    const pool = this.debris;
    pool.feed(dt, env.litter, de, this.tintForKind);
    pool.step(Math.min(dt, 0.1), time, de, this.ripples);
    this.writeDebris();
  }

  private syncRipples(): void {
    const b = this.ripples;
    for (let i = 0; i < RIPPLE_SLOTS; i++) this.rippleVecs[i].set(b.x[i], b.z[i], b.t0[i], b.power[i]);
    this.synced = b.version;
  }

  private writeDebris(): void {
    const pool = this.debris, mesh = this.debrisMesh;
    const n = pool.count;
    mesh.count = n;
    mesh.visible = n > 0;
    if (n === 0) return;
    // the tile group is only translated: instance positions are local to the water mesh's parent
    const parent = this.mesh.parent;
    let ox = 0, oy = 0, oz = 0;
    if (parent) {
      parent.updateWorldMatrix(true, false);
      const e = parent.matrixWorld.elements;
      ox = e[12];
      oy = e[13];
      oz = e[14];
    }
    const nl = this.leafColors.length;
    const color = mesh.instanceColor;
    for (let i = 0; i < n; i++) {
      const sc = pool.scale[i] * Math.max(0.0001, pool.shown(i));
      const petal = pool.kind[i] === 1;
      q4.setFromEuler(e3.set(pool.tiltX[i], pool.yaw[i], pool.tiltZ[i], 'YXZ'));
      p3.set(pool.x[i] - ox, pool.y[i] - oy, pool.z[i] - oz);
      if (petal) s3.set(sc * PETAL_SCALE[0], sc * PETAL_SCALE[1], sc * PETAL_SCALE[2]);
      else s3.setScalar(sc);
      mesh.setMatrixAt(i, m4.compose(p3, q4, s3));
      if (color) {
        const t = pool.tint[i];
        const c = t < nl ? this.leafColors[t] : this.petalColors[t - nl] ?? this.leafColors[0];
        if (c) c.toArray(color.array, i * 3);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (color) color.needsUpdate = true;
  }

  contains(x: number, z: number, margin = 0): boolean {
    const r = this.rect;
    if (Math.abs(x - r.cx) <= r.hx + margin && Math.abs(z - r.cz) <= r.hz + margin) return true;
    for (const e of this.extraRects) {
      if (x >= e.x0 - margin && x <= e.x1 + margin && z >= e.z0 - margin && z <= e.z1 + margin) return true;
    }
    return false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();
    this.debrisMesh.dispose();
  }
}

// ───────────────────────────────────────────────────────────── GLSL

const COMMON = /* glsl */ `
varying vec3 vWaterWorld;
uniform float uTime;
${WIND_UNIFORMS}
uniform vec3 uShallow, uDeep, uFoam;
uniform vec3 uReflect;
uniform float uReflectStrength;
uniform vec4 uRect;
uniform float uRadius;
uniform vec3 uWave;
uniform vec2 uFlow;
uniform vec4 uOpenEdges;
uniform vec4 uRipples[${RIPPLE_SLOTS}];
uniform vec2 uRippleLife;
uniform vec4 uRing;  // ring speed (min, max m/s) and crest half width (min, max m)
uniform vec4 uWW;   // wind waves: amp, calm, windToAmp, windRef
uniform vec4 uWW2;  // choppiness, swash, swashWind, live rings
uniform vec4 uClouds[4];
${WIND_CHUNK}
float wSdRect(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y); }
// ambient height: two noise octaves read through a slowly moving domain warp, so the pattern shears and breathes instead of sliding
float wAmbient(vec2 p) {
  float t = uTime * uWave.x;
  vec2 q = p + (vec2(wNoise(p * 2.3 + vec2(t * 0.17, -t * 0.13)), wNoise(p * 2.3 + vec2(7.3 - t * 0.11, 3.1 + t * 0.15))) - 0.5) * 0.22;
  return wNoise(q * 3.1 * uWave.y + vec2(t * 0.35, t * 0.22)) * 0.6 + wNoise(q * 6.3 * uWave.y - vec2(t * 0.27, t * 0.41)) * 0.4;
}
// wind waves as slopes: three crest trains fanned around the wind direction, phases broken by noise so no train reads as a stripe pattern
vec2 wWaves(vec2 p, vec2 dir, float chop) {
  vec2 s = vec2(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    float ang = (fk - 1.0) * 0.38 + 0.12 * sin(uTime * 0.21 + fk * 2.1);
    vec2 d = vec2(dir.x * cos(ang) - dir.y * sin(ang), dir.x * sin(ang) + dir.y * cos(ang));
    float kw = 38.0 + fk * 21.0;
    float ph = dot(p, d) * kw - uTime * (2.6 + fk * 1.1) + 3.0 * wNoise(p * 3.7 + vec2(fk * 5.0, uTime * 0.05));
    float c = cos(ph) + chop * 0.35 * cos(2.0 * ph + 1.3);
    s += d * c * (1.0 - fk * 0.27);
  }
  return s * 0.45;
}
// one ring: xy = height gradient, z = crest brightness. Same shape as ringProfile() in core/waterLayers.ts
vec3 wRing(vec2 p, vec4 r) {
  float age = uTime - r.z;
  float pn = clamp(r.w / ${f(RING_FULL)}, 0.0, 1.0);
  float life = mix(uRippleLife.x, uRippleLife.y, pn);
  if (r.w <= 0.0 || age < 0.0 || age >= life) return vec3(0.0);
  vec2 dv = p - r.xy;
  float d = length(dv) + 1e-4;
  float spd = mix(uRing.x, uRing.y, pn);
  float w = mix(uRing.z, uRing.w, pn);
  float k = 1.0 - age / life;
  float strong = smoothstep(0.3, 1.0, pn);
  float fade = pow(k, mix(2.0, 1.15, strong)) * smoothstep(0.0, 0.14, age) * inversesqrt(1.0 + age * spd * mix(4.0, 1.4, strong));
  float rad = age * spd;
  float x = (d - rad) / w;
  float x2 = (d - rad * 0.6) / (w * 1.4);
  float sec = smoothstep(0.15, 0.5, pn) * 0.45;
  float e1 = exp(-x * x), e2 = exp(-x2 * x2);
  float slope = r.w * fade * ((1.0 - 2.0 * x * x) * e1 + sec * (1.0 - 2.0 * x2 * x2) * e2);
  // crest brightness: squared gaussians keep the bright line thin; small drops get a boosted amplitude so they stay legible
  return vec3(dv / d * slope, min(r.w * 2.2, 1.0) * fade * (e1 * e1 + sec * e2 * e2));
}
float wCloud(vec3 wp) { float s = 1.0; for (int i = 0; i < 4; i++) { vec4 c = uClouds[i];
  if (c.w > 0.0) { float d = distance(wp.xz, c.xy) / c.z; s *= 1.0 - c.w * (1.0 - smoothstep(0.25, 1.0, d)); } } return s; }
`;

/** Runs in main() right after <color_fragment>: colour, foam and the whole surface slope (used again by NORMAL). */
const COLOR = /* glsl */ `
vec2 wp = vWaterWorld.xz;
vec2 wrel = wp - uRect.xy;
// Open water edges (streams / inlets): push the corresponding SDF side outward so foam and shallow-edge bands disappear across seamless w-w joins.
vec2 wOpenMin = vec2(uOpenEdges.w, uOpenEdges.x);
vec2 wOpenMax = vec2(uOpenEdges.y, uOpenEdges.z);
vec2 wBoxMin = -uRect.zw - wOpenMin * 1.2;
vec2 wBoxMax = uRect.zw + wOpenMax * 1.2;
vec2 wBoxC = (wBoxMin + wBoxMax) * 0.5;
vec2 wBoxH = (wBoxMax - wBoxMin) * 0.5;
float sd = wSdRect(wrel - wBoxC, wBoxH, uRadius);
float depthT = smoothstep(-0.02, -0.42, sd);
vec3 wcol = mix(uShallow, uDeep, depthT);
float wFlowMag = length(uFlow);
vec2 wpFlow = wp - uFlow * uTime * 0.55;
// soft caustic-like brightening in the shallows + gentle current ribbons when flowing
wcol += uShallow * 0.12 * (1.0 - depthT) * wNoise(wpFlow * 9.0 + uTime * 0.3);
if (wFlowMag > 0.001) {
  vec2 fDir = uFlow / wFlowMag;
  vec2 fSide = vec2(-fDir.y, fDir.x);
  float uAlong = dot(wp, fDir) * 3.8 - uTime * (1.8 * wFlowMag);
  float uAcross = dot(wp, fSide) * 9.5;
  float streak = wNoise(vec2(uAcross, uAlong)) * 0.65 + wNoise(vec2(uAcross * 1.9 + 3.1, uAlong * 1.6)) * 0.35;
  float ribbon = smoothstep(0.62, 0.88, streak) * smoothstep(0.0, -0.14, sd);
  wcol = mix(wcol, uFoam, ribbon * 0.32);
}

// local wind from the shared field: base breeze + this spot's gust, normalised by windRef
vec2 wdir = uWind.xy;
vec4 wsm = pbWindSample(wp);
float wlevel = max(0.0, (uWind.z * (1.0 + wsm.w * uWindField.z) + uWind.w * wsm.z) / uWW.w);
float wlv = clamp(wlevel, 0.0, 1.5);
// cat's-paw patches: cells stretched across the wind that drift downwind
float wpn = wNoise(vec2(dot(wpFlow, wdir) * 1.3 - uTime * 0.28, dot(wpFlow, vec2(-wdir.y, wdir.x)) * 3.4) + 4.0);
float wpatch = smoothstep(0.28, 0.78, wpn);
float wamp = uWW.x * (uWW.y + uWW.z * wlevel * (0.45 + 0.9 * wpatch));

// surface slope: ambient + wind waves + rings
float we = 0.012;
float wh0 = wAmbient(wpFlow);
vec2 wSlope = vec2(wAmbient(wpFlow + vec2(we, 0.0)) - wh0, wAmbient(wpFlow + vec2(0.0, we)) - wh0) / we * 0.012 * 0.6 * (0.5 + 0.5 * clamp(wlevel, 0.0, 1.0) + min(wFlowMag, 1.0) * 0.45);
wSlope += wWaves(wpFlow, wdir, uWW2.x) * wamp * 0.1;
float wcrest = 0.0;
for (int i = 0; i < ${RIPPLE_SLOTS}; i++) {
  if (float(i) >= uWW2.w) break;
  vec3 rg = wRing(wp, uRipples[i]);
  wSlope += rg.xy * 1.5 * uWave.z;
  wcrest += rg.z;
}

// shoreline: the foam line swashes in and out, widens in wind, and a thin second wash trails behind it
float wshore = 0.6 * sin(uTime * 1.3 + wp.x * 7.0 + wp.y * 5.0) + 0.4 * sin(uTime * 2.3 - wp.x * 4.0 + wp.y * 9.0 + 1.7);
float wswash = (uWW2.y + uWW2.z * wlv) * wshore;
float foamW = 0.035 + 0.012 * sin(uTime * 1.3 + wp.x * 7.0 + wp.y * 5.0) + 0.016 * wlv;
float foam = 1.0 - smoothstep(foamW * 0.4, foamW, abs(sd + 0.03 + wswash));
float wash2 = (1.0 - smoothstep(0.004, 0.012 + 0.006 * wlv, abs(sd + 0.088 + wswash * 1.8))) * (0.18 + 0.4 * wlv);
foam = clamp((foam + wash2) * (0.55 + 0.45 * wNoise(wp * 14.0 + vec2(uTime * 0.5, 0.0))) * (0.85 + 0.3 * wlv), 0.0, 1.0);

// rings brighten into foam-white along the crest; wind roughness shades the patches
wcol = mix(wcol, uFoam, clamp(foam * 0.85 + min(wcrest, 1.0) * 0.85 * uWave.z, 0.0, 1.0));
wcol = mix(wcol, wcol * vec3(0.84, 0.9, 0.97), wpatch * wlv * 0.55 * (1.0 - foam));
diffuseColor.rgb = wcol;
diffuseColor.a *= mix(0.82, 1.0, depthT) + foam * 0.2;
`;

const NORMAL = /* glsl */ `
{
  float wl = length(wSlope);
  vec2 s = wl > 0.9 ? wSlope * (0.9 / wl) : wSlope;
  // (rings carry most of the slope: 1.5 x their height gradient, clamped here)
  vec3 nW = normalize(vec3(-s.x, 1.0, -s.y));
  normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
}
`;
