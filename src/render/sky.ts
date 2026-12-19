/**
 * Backdrop (screen-space gradient or transparent), night stars, drifting puffy clouds and the soft
 * moving cloud shadows that the world shader applies to every lit surface.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { Rng, noise1 } from '../core/rng.ts';
import { mergeAll, sphereGeo } from './geometry.ts';
import { setAoRole } from './ao.ts';
import type { MaterialLibrary, WorldUniforms } from './materials.ts';
import type { LightState } from './lighting.ts';

export type BackdropMode = 'sky' | 'gradient' | 'transparent';

export class Sky {
  readonly group = new THREE.Group();
  readonly backdrop: THREE.Mesh;
  private backdropMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  private clouds: { mesh: THREE.Mesh; angle: number; radius: number; y: number; speed: number; seed: number }[] = [];
  private shadowSeeds: { x: number; z: number; r: number; phase: number }[] = [];
  mode: BackdropMode = 'sky';
  private fixedTop = new THREE.Color();
  private fixedBottom = new THREE.Color();

  constructor() {
    this.group.name = 'sky';
    this.backdropMat = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: new THREE.Color() }, uBottom: { value: new THREE.Color() } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop; uniform vec3 uBottom; varying vec2 vUv;
        void main() {
          float t = smoothstep(0.0, 1.0, vUv.y);
          vec3 c = mix(uBottom, uTop, t);
          float v = distance(vUv, vec2(0.5, 0.42));
          c *= 1.0 - 0.18 * smoothstep(0.35, 0.95, v);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
      depthWrite: false,
      depthTest: false,
    });
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.backdropMat);
    this.backdrop.frustumCulled = false;
    this.backdrop.renderOrder = -1000;
    this.backdrop.name = 'backdrop';
    setAoRole(this.backdrop, 'skip'); // a clip-space quad: as AO geometry it would be a 2 m wall at the world origin
    this.group.add(this.backdrop);

    const rng = new Rng(99);
    const n = 260;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const az = rng.range(0, Math.PI * 2), el = rng.range(0.12, 1.4);
      pos.set([Math.cos(az) * Math.cos(el) * 40, Math.sin(el) * 40, Math.sin(az) * Math.cos(el) * 40], i * 3);
      seed[i] = rng.next();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.starMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed; uniform float uTime; uniform float uScale; varying float vA;
        void main() {
          vA = 0.55 + 0.45 * sin(uTime * (0.6 + seed * 1.7) + seed * 40.0);
          gl_PointSize = (1.2 + seed * 2.2) * uScale;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uNight; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vA * uNight;
          gl_FragColor = vec4(vec3(1.0, 0.97, 0.88), a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -999;
    this.group.add(this.stars);
  }

  build(content: Content, lib: MaterialLibrary, center: THREE.Vector3, count: number): void {
    for (const c of this.clouds) {
      this.group.remove(c.mesh);
      c.mesh.geometry.dispose();
    }
    this.clouds = [];
    const cfg = content.environment.vfx.clouds;
    const rng = new Rng(content.scene.seed * 31 + 5);
    for (let i = 0; i < count; i++) {
      const puffs: THREE.BufferGeometry[] = [];
      const nPuffs = rng.int(4, 6);
      for (let k = 0; k < nPuffs; k++) {
        const r = rng.range(0.28, 0.5) * cfg.scale;
        const g = sphereGeo(r, r * 0.82, r, { flat: 0.55, lumps: 0.04, seed: i * 10 + k }, [16, 12]);
        g.translate((k - (nPuffs - 1) / 2) * 0.36 * cfg.scale + rng.range(-0.08, 0.08), rng.range(0, 0.12) * cfg.scale, rng.range(-0.18, 0.18) * cfg.scale);
        puffs.push(g);
      }
      const mesh = new THREE.Mesh(mergeAll(puffs), lib.get('cloud'));
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.name = 'cloud';
      this.group.add(mesh);
      this.clouds.push({ mesh, angle: rng.range(-2.4, -0.7), radius: rng.range(5.2, 7), y: cfg.height * rng.range(0.94, 1.06), speed: rng.range(0.6, 1.3), seed: rng.next() * 100 });
    }
    this.shadowSeeds = [0, 1, 2, 3].map((i) => ({ x: rng.range(-1, 1), z: rng.range(-1, 1), r: rng.range(1.1, 1.8) * cfg.scale, phase: i * 0.27 + rng.next() * 0.2 }));
    this.cloudCenter.copy(center);
  }

  private cloudCenter = new THREE.Vector3();

  setMode(mode: BackdropMode, content: Content, lib: MaterialLibrary, backdropKey: string): void {
    this.mode = mode;
    this.backdrop.visible = mode !== 'transparent';
    const b = content.environment.backdrops[backdropKey];
    if (b?.top) this.fixedTop.copy(lib.color(b.top));
    if (b?.bottom) this.fixedBottom.copy(lib.color(b.bottom));
    for (const c of this.clouds) c.mesh.visible = mode === 'sky';
    this.stars.visible = mode !== 'transparent';
  }

  update(time: number, light: LightState, content: Content, uniforms: WorldUniforms, viewportHeight: number): void {
    const u = this.backdropMat.uniforms;
    if (this.mode === 'sky') {
      (u.uTop.value as THREE.Color).copy(light.skyTop);
      (u.uBottom.value as THREE.Color).copy(light.skyBottom);
    } else {
      (u.uTop.value as THREE.Color).copy(this.fixedTop);
      (u.uBottom.value as THREE.Color).copy(this.fixedBottom);
    }
    this.starMat.uniforms.uTime.value = time;
    this.starMat.uniforms.uNight.value = this.mode === 'sky' ? light.night : light.night * 0.6;
    this.starMat.uniforms.uScale.value = Math.max(0.6, viewportHeight / 700);

    const cfg = content.environment.vfx.clouds;
    const wind = content.environment.wind;
    const wd = (wind.directionDeg * Math.PI) / 180;
    const dx = Math.sin(wd), dz = -Math.cos(wd);
    for (const c of this.clouds) {
      const a = c.angle + time * cfg.speed * 0.02 * c.speed;
      c.mesh.position.set(this.cloudCenter.x + Math.cos(a) * c.radius, c.y + noise1(time * 0.05 + c.seed, 3) * 0.15, this.cloudCenter.z + Math.sin(a) * c.radius);
      c.mesh.rotation.y = -a;
    }
    // cloud shadows sweep across the diorama along the wind, wrapping around a square of side `area`
    const half = cfg.area / 2;
    const day = 1 - light.night;
    for (let i = 0; i < 4; i++) {
      const s = this.shadowSeeds[i];
      const v = uniforms.uClouds.value[i];
      if (!s || i >= this.clouds.length + 1) {
        v.w = 0;
        continue;
      }
      const travel = time * cfg.speed * wind.speed + s.phase * cfg.area;
      const along = ((travel % cfg.area) + cfg.area) % cfg.area - half;
      const across = s.x * half * 0.6;
      v.set(this.cloudCenter.x + dx * along - dz * across, this.cloudCenter.z + dz * along + dx * across, s.r, (content.scene.atmosphere?.light?.cloudShadow?.opacity ?? cfg.shadowOpacity) * day * Math.min(1, light.sunDir.y * 2.5));
    }
  }

  dispose(): void {
    for (const c of this.clouds) c.mesh.geometry.dispose();
    this.backdrop.geometry.dispose();
    this.backdropMat.dispose();
    this.stars.geometry.dispose();
    this.starMat.dispose();
  }
}
