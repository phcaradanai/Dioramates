/**
 * Wind you can see (technique `visible-breeze`, ADR 0065): a few soft, thin air streaks that ride a gust across the
 * island. Each streak is a ribbon trail whose head travels downwind, does one lazy loop-the-loop on the way and thins
 * away at both ends. One instanced draw for all of them; the path is computed in the vertex shader from a handful of
 * per-streak numbers, so the CPU only respawns a streak when its life ends (and only while a gust is blowing).
 *
 * Normal alpha blending (soft and see-through on the transparent desktop window), no depth write; the island and the
 * creatures draw over it where they are in front.
 */
import * as THREE from 'three';

const SEG = 36;

export interface StreakConfig {
  count: number;
  color: THREE.Color;
  opacity: number;
  /** ribbon width at its widest (m) */
  width: number;
  /** trail length as a fraction of the whole path */
  length: number;
  /** loop radius (m) */
  curl: number;
  /** height over the ground [min, max] (m) */
  height: [number, number];
  /** path length (m) */
  travel: number;
  /** seconds a streak lives */
  life: number;
}

export class WindStreaks {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly start: THREE.InstancedBufferAttribute;
  private readonly birth: THREE.InstancedBufferAttribute;
  private cfg: StreakConfig | null = null;
  private count = 0;
  private seed = 1;
  private readonly view = new THREE.Vector3();

  constructor(max = 16) {
    const g = new THREE.InstancedBufferGeometry();
    const u = new Float32Array((SEG + 1) * 2);
    const side = new Float32Array((SEG + 1) * 2);
    const index: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      u[i * 2] = u[i * 2 + 1] = i / SEG;
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      if (i < SEG) { const a = i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 2 * 3), 3));
    g.setAttribute('aU', new THREE.BufferAttribute(u, 1));
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    g.setIndex(index);
    this.start = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); // xyz start, w = seed
    this.birth = new THREE.InstancedBufferAttribute(new Float32Array(max).fill(-1e4), 1);
    g.setAttribute('aStart', this.start);
    g.setAttribute('aBirth', this.birth);
    g.instanceCount = 0;
    this.geometry = g;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDir: { value: new THREE.Vector2(1, 0) },
        uView: { value: new THREE.Vector3(0, -1, 0) },
        uColor: { value: new THREE.Color(1, 1, 1) },
        uShape: { value: new THREE.Vector4(0.03, 0.35, 0.25, 3) }, // width, length, curl, travel
        uLife: { value: new THREE.Vector2(2.6, 0.6) }, // life, opacity
      },
      vertexShader: /* glsl */ `
        attribute float aU; attribute float aSide; attribute vec4 aStart; attribute float aBirth;
        uniform float uTime; uniform vec2 uDir; uniform vec3 uView; uniform vec4 uShape; uniform vec2 uLife;
        varying float vA;
        vec3 path(float s, float seed) {
          vec3 d = vec3(uDir.x, 0.0, uDir.y);
          vec3 side = vec3(-uDir.y, 0.0, uDir.x);
          vec3 p = d * s * uShape.w;
          p += side * sin(s * 3.6 + seed * 6.28) * 0.12 * uShape.w * 0.25;
          p.y += sin(s * 5.1 + seed * 3.1) * 0.06;
          // one lazy loop-the-loop in the vertical plane of travel, a little after the middle
          float q = clamp((s - 0.42 - seed * 0.12) / 0.22, 0.0, 1.0);
          float th = q * q * (3.0 - 2.0 * q) * 6.2831853;
          p += uShape.z * (d * sin(th) + vec3(0.0, 1.0 - cos(th), 0.0));
          return p;
        }
        void main() {
          float age = (uTime - aBirth) / uLife.x;
          float seed = aStart.w;
          float head = age * (1.0 + uShape.y);
          float s = clamp(head - aU * uShape.y, 0.0, 1.0);
          vec3 p = aStart.xyz + path(s, seed);
          vec3 t = path(min(s + 0.01, 1.0), seed) - path(max(s - 0.01, 0.0), seed);
          vec3 w = normalize(cross(normalize(t + vec3(1e-5, 0.0, 0.0)), uView));
          float taper = sin(3.14159265 * aU) * (1.0 - 0.5 * aU);
          p += w * aSide * uShape.x * taper;
          // fade in and out over the life, and the trail never shows past its own start or end
          float alive = step(0.0, age) * step(age, 1.0);
          vA = uLife.y * alive * smoothstep(0.0, 0.18, age) * smoothstep(1.0, 0.7, age) * taper
             * step(0.0001, head - aU * uShape.y) * step(head - aU * uShape.y, 1.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vA;
        void main() { if (vA < 0.003) discard; gl_FragColor = vec4(uColor, vA); }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'wind-streaks';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  configure(cfg: StreakConfig | null): void {
    this.cfg = cfg;
    this.count = cfg ? Math.min(cfg.count, this.birth.count) : 0;
    this.geometry.instanceCount = this.count;
    this.mesh.visible = false;
    this.birth.array.fill(-1e4);
    this.birth.needsUpdate = true;
    if (!cfg) return;
    const u = this.material.uniforms;
    u.uColor.value.copy(cfg.color);
    u.uShape.value.set(cfg.width, cfg.length, cfg.curl, cfg.travel);
    u.uLife.value.set(cfg.life, cfg.opacity);
  }

  /**
   * `gust` 0..1 is the scene's gust envelope: streaks are only born while it blows, one at a time, so a gust brings a
   * small flurry and calm air brings none. `ground(x, z)` gives the land height (undefined off the island).
   */
  update(time: number, gust: number, dirX: number, dirZ: number, bounds: THREE.Box3, camera: THREE.Camera, ground: (x: number, z: number) => number | undefined): void {
    const cfg = this.cfg;
    if (!cfg || !this.count) { this.mesh.visible = false; return; }
    const u = this.material.uniforms;
    u.uTime.value = time;
    const len = Math.hypot(dirX, dirZ) || 1;
    const dx = dirX / len, dz = dirZ / len;
    u.uDir.value.set(dx, dz);
    camera.getWorldDirection(this.view);
    u.uView.value.copy(this.view);
    let alive = false;
    const st = this.start.array as Float32Array;
    const bi = this.birth.array as Float32Array;
    for (let i = 0; i < this.count; i++) {
      const age = time - bi[i];
      if (age < cfg.life) { alive = true; continue; }
      // a new streak: only in a gust, and staggered so they don't all start together
      if (gust < 0.25 || this.rand() > gust * 0.02) continue;
      const cx = (bounds.min.x + bounds.max.x) / 2, cz = (bounds.min.z + bounds.max.z) / 2;
      const hx = (bounds.max.x - bounds.min.x) / 2, hz = (bounds.max.z - bounds.min.z) / 2;
      // start upwind of the middle, spread across the wind
      let sx = 0, sz = 0, gy: number | undefined;
      for (let k = 0; k < 4 && gy === undefined; k++) {
        const across = (this.rand() - 0.5) * 1.4;
        const back = cfg.travel * (0.35 + this.rand() * 0.25);
        sx = cx - dx * back - dz * across * hx;
        sz = cz - dz * back + dx * across * hz;
        gy = ground(sx, sz) ?? ground(cx - dz * across * hx * 0.5, cz + dx * across * hz * 0.5);
      }
      if (gy === undefined) continue;
      st[i * 4] = sx;
      st[i * 4 + 1] = gy + cfg.height[0] + this.rand() * (cfg.height[1] - cfg.height[0]);
      st[i * 4 + 2] = sz;
      st[i * 4 + 3] = this.rand();
      bi[i] = time;
      this.start.needsUpdate = true;
      this.birth.needsUpdate = true;
      alive = true;
    }
    this.mesh.visible = alive;
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
