/**
 * Effects (Bible 06): pooled instanced particles and rounded 3D emotes.
 * No sprites or textures — every particle and emote is a tiny soft mesh in the same style as the world.
 */
import * as THREE from 'three';
import { Rng, clamp, noise1 } from '../core/rng.ts';
import { MAX_LITTER_POOL } from '../core/envSchema.ts';
import { makeWindSample, type WindSample } from '../core/wind.ts';
import { leafGeo, mergeAll, sphereGeo, torusGeo, capsuleGeo, coneGeo } from './geometry.ts';

export type ParticleKind = 'leaf' | 'petal' | 'splash' | 'dust' | 'sparkle' | 'flake' | 'clump';

interface Pool {
  kind: ParticleKind;
  mesh: THREE.InstancedMesh;
  /** Slots the pool was built with. */
  max: number;
  /** Most particles allowed alive at once (content); `emit` refuses past it. */
  cap: number;
  n: number;
  p: Float32Array;
  v: Float32Array;
  r: Float32Array;
  w: Float32Array;
  age: Float32Array;
  life: Float32Array;
  size: Float32Array;
  ground: Float32Array;
  seed: Float32Array;
  deposit: Float32Array;
}

export interface FxEnv {
  heightAt(x: number, z: number): number | undefined;
  wind: THREE.Vector3; // x,z dir * strength, y = gust 0..1
  /** The wind at a position (src/core/wind.ts): leaves and petals read the field they fall through instead of the scene average. */
  sampleWind?(x: number, z: number, out: WindSample): void;
  onSplashLand?: (x: number, z: number) => void;
  /** True transfers a particle's visible representation to the persistent ground field. */
  onLand?: (kind: 'leaf' | 'petal', x: number, y: number, z: number, deposit?: number) => boolean | void;
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const s3 = new THREE.Vector3();
const p3 = new THREE.Vector3();
const instanceColor = new THREE.Color();

export class Particles {
  readonly group = new THREE.Group();
  private pools = new Map<ParticleKind, Pool>();
  private rng = new Rng(3);
  scale = 1;
  fallSpeed = 0.35;
  flutter = 1;
  leafLife = 12;
  groundLife = 6;
  /** Petals: their own fall, flutter and life (`vfx.petals`); leaves use the fields above. */
  petalFall = 0.21;
  petalFlutter = 1.3;
  petalLife = 12;
  /** How fast (1/s) a leaf takes up the local wind, how much slip spins it, the upward speed of a full gust, how much a gust adds to the drift (× drift). */
  drag = 2.4;
  tumble = 1;
  updraft = 0.55;
  gustCarry = 6;
  private readonly wind = makeWindSample();

  constructor() {
    this.group.name = 'particles';
    const mat = (rough = 0.7, emissive = 0) => {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: rough, side: THREE.DoubleSide });
      if (emissive) {
        m.emissive.set(0xffffff);
        m.emissiveIntensity = emissive;
      }
      return m;
    };
    const leaf = leafGeo(0.03, 0.005, 0.058);
    const petal = sphereGeo(0.022, 0.005, 0.018, {}, [10, 6]);
    // splash droplet: ~2-4 px at the 36 px/m desktop scale once the caller's size (0.35..1.35) scales it
    const drop = sphereGeo(0.075, 0.09, 0.075, {}, [8, 6]);
    const dust = sphereGeo(0.035, 0.03, 0.035, { lumps: 0.1, seed: 2 }, [10, 8]);
    const spark = new THREE.OctahedronGeometry(0.02, 0);
    this.add('leaf', leaf, mat(0.75), MAX_LITTER_POOL, 90);
    this.add('petal', petal, mat(0.6), MAX_LITTER_POOL, 110);
    this.add('splash', drop, (() => { const m = mat(0.2); m.transparent = true; m.opacity = 0.85; return m; })(), 60);
    this.add('dust', dust, mat(1), 40);
    this.add('sparkle', spark, mat(0.4, 0.9), 50);
    this.add('flake', dust.clone(), mat(1), 96);
    // snow clump: a lump that slides off the coat and falls under gravity (~0.055 m radius = ~3.5 px at 32 px/m before the caller's size)
    this.add('clump', sphereGeo(0.055, 0.04, 0.05, { lumps: 0.22, seed: 5 }, [10, 8]), mat(1), 32);
  }

  /** Most leaves and petals alive at once (`vfx.leaves.cap`, `vfx.petals.cap`); the pools themselves are built once. */
  setCaps(leaf: number, petal: number): void {
    this.pools.get('leaf')!.cap = Math.min(leaf, MAX_LITTER_POOL);
    this.pools.get('petal')!.cap = Math.min(petal, MAX_LITTER_POOL);
  }

  /**
   * Visual scale of the leaf and petal pools (`vfx.leaves.size`, `vfx.petals.size`): diorama legibility at the
   * 460x430 desktop presentation. Purely visual — the falling/kick physics and the per-instance kick multiplier
   * are untouched, so only the drawn size changes.
   */
  setLitterScales(leaf: number, petal: number): void {
    this.pools.get('leaf')!.mesh.scale.setScalar(leaf);
    this.pools.get('petal')!.mesh.scale.setScalar(petal);
  }

  /** Live and allowed particles of one kind. */
  usage(kind: ParticleKind): { n: number; cap: number } {
    const p = this.pools.get(kind)!;
    return { n: p.n, cap: p.cap };
  }

  private add(kind: ParticleKind, geo: THREE.BufferGeometry, mat: THREE.Material, max: number, cap = max) {
    geo.deleteAttribute('color');
    geo.deleteAttribute('sway');
    const mesh = new THREE.InstancedMesh(geo, mat, max);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = kind === 'leaf' || kind === 'petal';
    mesh.name = `fx:${kind}`;
    mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.group.add(mesh);
    const f = (k: number) => new Float32Array(max * k);
    this.pools.set(kind, { kind, mesh, max, cap, n: 0, p: f(3), v: f(3), r: f(3), w: f(3), age: f(1), life: f(1), size: f(1), ground: f(1), seed: f(1), deposit: f(1) });
  }

  emit(kind: ParticleKind, pos: THREE.Vector3, color: THREE.Color, opts: { vel?: THREE.Vector3; spread?: number; life?: number; size?: number; deposit?: number } = {}): boolean {
    const pool = this.pools.get(kind)!;
    if (pool.n >= pool.cap) return false;
    const i = pool.n++;
    const rng = this.rng;
    const sp = opts.spread ?? 0;
    const j = i * 3;
    pool.p[j] = pos.x + rng.range(-sp, sp);
    pool.p[j + 1] = pos.y;
    pool.p[j + 2] = pos.z + rng.range(-sp, sp);
    pool.v[j] = opts.vel?.x ?? 0;
    pool.v[j + 1] = opts.vel?.y ?? 0;
    pool.v[j + 2] = opts.vel?.z ?? 0;
    pool.r.set([rng.range(0, 6), rng.range(0, 6), rng.range(0, 6)], j);
    pool.w.set([rng.range(-3, 3), rng.range(-2, 2), rng.range(-3, 3)], j);
    pool.age[i] = 0;
    pool.life[i] = opts.life ?? (kind === 'leaf' ? this.leafLife : kind === 'petal' ? this.petalLife : kind === 'dust' ? 0.9 : kind === 'sparkle' ? 0.9 : kind === 'flake' ? 1.4 : kind === 'clump' ? 1.1 : 3);
    pool.size[i] = (opts.size ?? 1) * rng.range(0.8, 1.2);
    pool.ground[i] = -1;
    pool.seed[i] = rng.range(0, 100);
    pool.deposit[i] = opts.deposit ?? -1;
    pool.mesh.setColorAt(i, color);
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
    return true;
  }

  burst(kind: ParticleKind, pos: THREE.Vector3, colors: THREE.Color[], count: number, opts: { speed?: number; up?: number; spread?: number; life?: number; size?: number } = {}): void {
    const n = Math.max(1, Math.round(count * this.scale));
    for (let k = 0; k < n; k++) {
      const a = this.rng.range(0, Math.PI * 2);
      const sp = (opts.speed ?? 0.5) * this.rng.range(0.4, 1);
      this.emit(kind, pos, colors[k % colors.length], {
        vel: new THREE.Vector3(Math.cos(a) * sp, (opts.up ?? 0) * this.rng.range(0.7, 1.2), Math.sin(a) * sp),
        spread: opts.spread ?? 0.05,
        life: opts.life,
        size: opts.size,
      });
    }
  }

  private kill(pool: Pool, i: number) {
    const last = --pool.n;
    if (i === last) return;
    for (const arr of [pool.p, pool.v, pool.r, pool.w]) arr.copyWithin(i * 3, last * 3, last * 3 + 3);
    for (const arr of [pool.age, pool.life, pool.size, pool.ground, pool.seed, pool.deposit]) arr[i] = arr[last];
    pool.mesh.getColorAt(last, instanceColor);
    pool.mesh.setColorAt(i, instanceColor);
    if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number, time: number, env: FxEnv): void {
    for (const pool of this.pools.values()) {
      for (let i = pool.n - 1; i >= 0; i--) {
        pool.age[i] += dt;
        if (pool.age[i] >= pool.life[i]) {
          this.kill(pool, i);
          continue;
        }
        const k = i * 3;
        const P = pool.p, V = pool.v, R = pool.r, W = pool.w;
        let scale = pool.size[i];
        if (pool.kind === 'leaf' || pool.kind === 'petal') {
          if (pool.ground[i] < 0) {
            const sd = pool.seed[i];
            const petal = pool.kind === 'petal';
            const flutter = petal ? this.petalFlutter : this.flutter;
            // The air a leaf falls through: its drift, and the gust front passing over it (lifts it, speeds it up, spins it)
            const ws = this.wind;
            if (env.sampleWind) env.sampleWind(P[k], P[k + 2], ws);
            else { ws.x = env.wind.x; ws.z = env.wind.z; ws.gust = env.wind.y; ws.turb = 0; }
            const carry = 1 + this.gustCarry * ws.gust;
            // slip: how far the leaf lags the air; it takes the air up at `drag` per second, so a kick fades and a gust drags it along
            const slipX = ws.x * carry - V[k], slipZ = ws.z * carry - V[k + 2];
            const slip = Math.min(2, Math.hypot(slipX, slipZ) * 2);
            const take = Math.min(1, this.drag * dt);
            V[k] += slipX * take;
            V[k + 2] += slipZ * take;
            const swing = 0.22 * flutter * (1 + this.tumble * slip);
            P[k] += (V[k] + Math.sin(R[k] + sd) * swing) * dt;
            P[k + 2] += (V[k + 2] + Math.cos(R[k + 2] + sd) * swing) * dt;
            const fall = (petal ? this.petalFall : this.fallSpeed) * (0.75 + 0.5 * (0.5 + 0.5 * Math.sin(time * 3.1 + sd)));
            const rise = ws.gust * this.updraft * (0.55 + 0.45 * Math.sin(time * 2.3 + sd * 1.7) + 0.4 * ws.turb);
            V[k + 1] += (rise - fall - V[k + 1]) * Math.min(1, 3 * dt);
            P[k + 1] += V[k + 1] * dt;
            const spin = flutter * (1 + this.tumble * slip * 1.5);
            R[k] += W[k] * dt * spin;
            R[k + 1] += W[k + 1] * dt;
            R[k + 2] += W[k + 2] * dt * spin;
            const h = env.heightAt(P[k], P[k + 2]);
            if (h !== undefined && P[k + 1] <= h + 0.008) {
              P[k + 1] = h + 0.006;
              pool.ground[i] = pool.age[i];
              R[k] = Math.PI / 2 * (pool.kind === 'leaf' ? 0 : 1);
              R[k + 2] = 0;
              pool.life[i] = pool.age[i] + this.groundLife * (0.6 + 0.8 * noise1(pool.seed[i], 1) ** 2);
              if (env.onLand?.(pool.kind, P[k], h, P[k + 2], pool.deposit[i] < 0 ? undefined : pool.deposit[i])) {
                this.kill(pool, i);
                continue;
              }
            } else if (P[k + 1] < -2) pool.life[i] = 0;
          } else {
            const left = pool.life[i] - pool.age[i];
            scale *= clamp(left / 1.2, 0, 1);
          }
        } else if (pool.kind === 'splash') {
          V[k + 1] -= 6.5 * dt;
          P[k] += V[k] * dt;
          P[k + 1] += V[k + 1] * dt;
          P[k + 2] += V[k + 2] * dt;
          if (V[k + 1] < 0 && P[k + 1] < pool.ground[i] + 0.001 && pool.ground[i] !== -1) {
            env.onSplashLand?.(P[k], P[k + 2]);
            pool.life[i] = 0;
          }
          if (pool.ground[i] === -1) pool.ground[i] = P[k + 1] - 0.02;
          scale *= 0.7 + 0.3 * Math.min(1, pool.age[i] * 6);
        } else if (pool.kind === 'dust') {
          P[k] += V[k] * dt;
          P[k + 1] += (0.12 + V[k + 1]) * dt;
          P[k + 2] += V[k + 2] * dt;
          V[k] *= 1 - 3 * dt;
          V[k + 2] *= 1 - 3 * dt;
          const u = pool.age[i] / pool.life[i];
          scale *= (0.5 + u * 1.2) * (1 - u) * 1.6;
        } else if (pool.kind === 'flake') {
          // snow shaken off a crown: a soft powder cloud that drifts with the wind, sinks, spreads and thins out
          const air = this.wind;
          if (env.sampleWind) env.sampleWind(P[k], P[k + 2], air);
          else { air.x = env.wind.x; air.z = env.wind.z; air.gust = env.wind.y; }
          V[k] += (air.x * 2 - V[k]) * Math.min(1, 2.2 * dt);
          V[k + 2] += (air.z * 2 - V[k + 2]) * Math.min(1, 2.2 * dt);
          V[k + 1] += (-0.55 - V[k + 1]) * Math.min(1, 1.6 * dt);
          P[k] += V[k] * dt;
          P[k + 1] += V[k + 1] * dt;
          P[k + 2] += V[k + 2] * dt;
          const h = env.heightAt(P[k], P[k + 2]);
          if (h !== undefined && P[k + 1] < h + 0.01) { P[k + 1] = h + 0.01; V[k + 1] = 0; pool.life[i] = Math.min(pool.life[i], pool.age[i] + 0.35); }
          const u = pool.age[i] / pool.life[i];
          scale *= (0.5 + 0.9 * Math.min(1, u * 3)) * (1 - u * u) * 2.3;
        } else if (pool.kind === 'clump') {
          // a lump of snow: falls under gravity, tumbles, and on the ground flattens into a puddle of snow and fades
          if (pool.ground[i] < 0) {
            V[k + 1] -= 7 * dt;
            V[k] *= 1 - 0.8 * dt;
            V[k + 2] *= 1 - 0.8 * dt;
            P[k] += V[k] * dt;
            P[k + 1] += V[k + 1] * dt;
            P[k + 2] += V[k + 2] * dt;
            R[k] += W[k] * dt;
            R[k + 2] += W[k + 2] * dt;
            const h = env.heightAt(P[k], P[k + 2]);
            if (h !== undefined && P[k + 1] <= h + 0.02 && V[k + 1] < 0) {
              P[k + 1] = h + 0.015;
              pool.ground[i] = pool.age[i];
              pool.life[i] = pool.age[i] + 0.7;
            } else if (P[k + 1] < -2) pool.life[i] = 0;
          } else {
            const t = clamp((pool.age[i] - pool.ground[i]) / 0.7, 0, 1);
            scale *= 1 - t * t;
          }
        } else if (pool.kind === 'sparkle') {
          P[k + 1] += 0.25 * dt;
          P[k] += V[k] * dt;
          P[k + 2] += V[k + 2] * dt;
          R[k + 1] += 4 * dt;
          const u = pool.age[i] / pool.life[i];
          scale *= Math.sin(u * Math.PI) * (0.7 + 0.3 * Math.sin(time * 20 + pool.seed[i]));
        }
        p3.set(P[k], P[k + 1], P[k + 2]);
        q.setFromEuler(e.set(R[k], R[k + 1], R[k + 2]));
        s3.setScalar(Math.max(0.0001, scale));
        pool.mesh.setMatrixAt(i, m4.compose(p3, q, s3));
      }
      pool.mesh.count = pool.n;
      pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  count(): number {
    let n = 0;
    for (const p of this.pools.values()) n += p.n;
    return n;
  }

  clear(): void {
    for (const p of this.pools.values()) {
      p.n = 0;
      p.mesh.count = 0;
    }
  }

  dispose(): void {
    for (const p of this.pools.values()) {
      p.mesh.geometry.dispose();
      (p.mesh.material as THREE.Material).dispose();
      p.mesh.dispose();
    }
  }
}

// ───────────────────────────────────────────────────────────── emotes

function heartGeo(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.35);
  s.bezierCurveTo(-0.15, -0.2, -0.5, 0.0, -0.5, 0.25);
  s.bezierCurveTo(-0.5, 0.5, -0.2, 0.6, 0, 0.38);
  s.bezierCurveTo(0.2, 0.6, 0.5, 0.5, 0.5, 0.25);
  s.bezierCurveTo(0.5, 0.0, 0.15, -0.2, 0, -0.35);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 4, curveSegments: 12 });
  g.center();
  g.scale(size, size, size);
  g.deleteAttribute('uv');
  return g;
}

function starGeo(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.22 : 0.5;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 3 });
  g.center();
  g.scale(size, size, size);
  g.deleteAttribute('uv');
  return g;
}

function zGeo(size: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.4, 0.4);
  s.lineTo(0.4, 0.4);
  s.lineTo(0.4, 0.22);
  s.lineTo(-0.08, -0.22);
  s.lineTo(0.4, -0.22);
  s.lineTo(0.4, -0.4);
  s.lineTo(-0.4, -0.4);
  s.lineTo(-0.4, -0.22);
  s.lineTo(0.08, 0.22);
  s.lineTo(-0.4, 0.22);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 3 });
  g.center();
  g.scale(size, size, size);
  g.deleteAttribute('uv');
  return g;
}

export interface EmotePalette {
  heart: THREE.Color;
  ink: THREE.Color;
  glow: THREE.Color;
  sky: THREE.Color;
  mint: THREE.Color;
  moon: THREE.Color;
  water: THREE.Color;
}

interface Emote {
  kind: string;
  group: THREE.Group;
  age: number;
  life: number;
  anchor: () => THREE.Vector3;
  side: number;
}

export class Emotes {
  readonly group = new THREE.Group();
  private geos: Record<string, THREE.BufferGeometry> = {};
  private mats: Record<string, THREE.MeshStandardMaterial> = {};
  private live: Emote[] = [];
  scale = 1;
  rise = 0.35;
  life = 1.8;
  private rng = new Rng(11);

  constructor(pal: EmotePalette) {
    this.group.name = 'emotes';
    const g = this.geos;
    g.heart = heartGeo(0.15);
    g.star = starGeo(0.15);
    g.z = zGeo(0.1);
    g.bang = mergeAll([capsuleGeo(0.024, 0.075).translate(0, 0.045, 0), sphereGeo(0.027, 0.027, 0.027, {}, [12, 8]).translate(0, -0.06, 0)]);
    g.question = mergeAll([
      torusGeo(0.04, 0.019, 230).rotateZ(-0.6).translate(0, 0.04, 0),
      capsuleGeo(0.019, 0.02).translate(0.0, -0.02, 0),
      sphereGeo(0.024, 0.024, 0.024, {}, [12, 8]).translate(0, -0.075, 0),
    ]);
    g.note = mergeAll([
      sphereGeo(0.035, 0.027, 0.03, {}, [12, 8]).rotateZ(0.4).translate(-0.02, -0.05, 0),
      capsuleGeo(0.009, 0.1).translate(0.012, 0.01, 0),
      capsuleGeo(0.009, 0.04).rotateZ(-1.0).translate(0.03, 0.06, 0),
    ]);
    g.bubble = sphereGeo(0.05, 0.05, 0.05, {}, [16, 12]);
    g.drop = mergeAll([sphereGeo(0.04, 0.04, 0.04, {}, [14, 10]), coneGeo(0.032, 0.06, { tip: 0.006, bevel: 0.006 }, 14).translate(0, 0.012, 0)]);
    for (const k of Object.keys(g)) {
      g[k].deleteAttribute('color');
      g[k].deleteAttribute('sway');
    }
    const mk = (c: THREE.Color, emissive = 0.3, opacity = 1) => {
      const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, emissive: c, emissiveIntensity: emissive });
      if (opacity < 1) {
        m.transparent = true;
        m.opacity = opacity;
      }
      return m;
    };
    this.mats = {
      heart: mk(pal.heart, 0.35),
      glow: mk(pal.glow, 0.45),
      sky: mk(pal.sky, 0.35),
      mint: mk(pal.mint, 0.35),
      moon: mk(pal.moon, 0.5),
      water: mk(pal.water, 0.3, 0.7),
    };
  }

  setPalette(pal: EmotePalette): void {
    const set = (k: string, c: THREE.Color) => {
      this.mats[k].color.copy(c);
      this.mats[k].emissive.copy(c);
    };
    set('heart', pal.heart);
    set('glow', pal.glow);
    set('sky', pal.sky);
    set('mint', pal.mint);
    set('moon', pal.moon);
    set('water', pal.water);
  }

  private build(kind: string): THREE.Group {
    const grp = new THREE.Group();
    const add = (geo: string, mat: string, x = 0, y = 0, sc = 1) => {
      const mesh = new THREE.Mesh(this.geos[geo], this.mats[mat]);
      mesh.position.set(x, y, 0);
      mesh.scale.setScalar(sc);
      grp.add(mesh);
      return mesh;
    };
    switch (kind) {
      case 'heart': add('heart', 'heart'); break;
      case 'exclaim': add('bang', 'glow'); break;
      case 'question': add('question', 'sky'); break;
      case 'note': add('note', 'glow'); add('note', 'glow', 0.09, 0.05, 0.7); break; // warm on green grass: a mint note vanished into the meadow
      case 'star': add('star', 'glow'); break;
      case 'sparkle': add('star', 'glow', 0, 0, 0.55); add('star', 'glow', 0.08, 0.07, 0.35); add('star', 'glow', -0.07, 0.09, 0.3); break;
      case 'zzz': add('z', 'moon', 0, 0, 0.7); add('z', 'moon', 0.07, 0.08, 0.85); add('z', 'moon', 0.15, 0.18, 1); break;
      case 'dizzy': for (let i = 0; i < 3; i++) add('star', 'glow', 0, 0, 0.42).userData.orbit = i; break;
      case 'bubble': add('bubble', 'water'); break;
      case 'dew': add('drop', 'water', 0, 0, 0.9); break;
      default: add('star', 'glow', 0, 0, 0.6);
    }
    grp.name = `emote:${kind}`;
    return grp;
  }

  spawn(kind: string, anchor: () => THREE.Vector3): void {
    // one emote of a kind per anchor at a time keeps it calm
    if (this.live.some((l) => l.kind === kind && l.age < 0.6)) return;
    const group = this.build(kind);
    this.group.add(group);
    const life = kind === 'zzz' ? this.life * 1.5 : kind === 'dizzy' ? 2.2 : kind === 'dew' ? 1.4 : this.life;
    this.live.push({ kind, group, age: 0, life, anchor, side: this.rng.chance(0.5) ? 1 : -1 });
  }

  update(dt: number, camera: THREE.Camera): void {
    const camQ = camera.quaternion;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const em = this.live[i];
      em.age += dt;
      const u = em.age / em.life;
      if (u >= 1) {
        this.group.remove(em.group);
        this.live.splice(i, 1);
        continue;
      }
      const a = em.anchor();
      const pop = u < 0.15 ? backOut(u / 0.15) : u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1;
      const sc = Math.max(0.001, pop * this.scale);
      em.group.scale.setScalar(sc);
      em.group.quaternion.copy(camQ);
      const rise = em.kind === 'dew' ? this.rise * 1.8 : this.rise;
      em.group.position.set(a.x + em.side * 0.12, a.y + rise * u + 0.05, a.z);
      em.group.rotateZ(Math.sin(em.age * 5) * 0.12);
      if (em.kind === 'dizzy') {
        em.group.children.forEach((c) => {
          const k = (c.userData.orbit as number) ?? 0;
          const ang = em.age * 5 + (k * Math.PI * 2) / 3;
          c.position.set(Math.cos(ang) * 0.12, Math.sin(ang) * 0.04, Math.sin(ang) * 0.12);
        });
      }
    }
  }

  count(): number {
    return this.live.length;
  }

  clear(): void {
    for (const em of this.live) this.group.remove(em.group);
    this.live = [];
  }

  dispose(): void {
    this.clear();
    Object.values(this.geos).forEach((g) => g.dispose());
    Object.values(this.mats).forEach((m) => m.dispose());
  }
}

function backOut(t: number): number {
  const c1 = 1.9, c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}
