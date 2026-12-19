/**
 * Ambient life (Bible 06): butterflies, a visiting bird and fireflies. Each runs on its own timers
 * and noise phases so nothing ever loops in sync; all of them react to the creature.
 */
import * as THREE from 'three';
import { Rng, clamp, damp, dampAngle, noise1 } from '../core/rng.ts';
import { capsuleGeo, coneGeo, mergeAll, sphereGeo } from './geometry.ts';

export interface AmbientEnv {
  bounds: THREE.Box3;
  night: number;
  storm: number;
  creature: THREE.Vector3 | null;
  bud: THREE.Vector3 | null;
  flowers: THREE.Vector3[];
  perches: THREE.Vector3[];
  heightAt(x: number, z: number): number | undefined;
  onChirp?: (pos: THREE.Vector3) => void;
  onPerchShake?: (pos: THREE.Vector3) => void;
}

const plain = (geo: THREE.BufferGeometry) => {
  geo.deleteAttribute('color');
  geo.deleteAttribute('sway');
  return geo;
};

interface Butterfly {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  target: THREE.Vector3;
  state: 'fly' | 'land' | 'away';
  timer: number;
  seed: number;
  yaw: number;
}

export class Ambient {
  readonly group = new THREE.Group();
  private rng = new Rng(21);
  private butterflies: Butterfly[] = [];
  private bird: {
    root: THREE.Group;
    wings: THREE.Mesh[];
    head: THREE.Object3D;
    state: 'away' | 'arrive' | 'perch' | 'leave';
    t: number;
    from: THREE.Vector3;
    to: THREE.Vector3;
    ctrl: THREE.Vector3;
    timer: number;
    stay: number;
    perch: THREE.Vector3 | null;
  } | null = null;
  private fireflies: THREE.Points | null = null;
  private ffMat: THREE.ShaderMaterial | null = null;
  private ffHome: Float32Array = new Float32Array();
  private ffPos: Float32Array = new Float32Array();
  private ffSeed: Float32Array = new Float32Array();
  private pools: THREE.InstancedMesh | null = null;
  private poolAlpha: Float32Array = new Float32Array();
  private poolCfg = { radius: 0, strength: 0 };
  private readonly poolMatrix = new THREE.Matrix4();
  private disposables: { dispose(): void }[] = [];
  birdVisitEvery: [number, number] = [55, 140];
  birdStay: [number, number] = [8, 20];
  butterflySpeed = 0.5;
  landChance = 0.4;
  fireflySpeed = 0.22;
  budAttraction = 0.55;

  constructor() {
    this.group.name = 'ambient';
  }

  build(opts: { butterflies: number; fireflies: number; birds: number; butterflyColors: THREE.Color[]; birdColors: THREE.Color[]; fireflyColor: THREE.Color; fireflySize: number; bounds: THREE.Box3; pool?: { radius: number; strength: number; color: THREE.Color } | null }): void {
    this.clear();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4a3b52, roughness: 0.6 });
    this.disposables.push(bodyMat);
    const bodyGeo = plain(capsuleGeo(0.009, 0.045));
    bodyGeo.rotateX(Math.PI / 2);
    const wingGeo = plain(mergeAll([sphereGeo(0.05, 0.004, 0.036, {}, [12, 6]).translate(0.045, 0, -0.012), sphereGeo(0.035, 0.004, 0.026, {}, [10, 6]).translate(0.034, 0, 0.028)]));
    const wingGeoR = wingGeo.clone().scale(-1, 1, 1);
    this.disposables.push(bodyGeo, wingGeo, wingGeoR);
    const center = opts.bounds.getCenter(new THREE.Vector3());
    for (let i = 0; i < opts.butterflies; i++) {
      const c = opts.butterflyColors[i % opts.butterflyColors.length] ?? new THREE.Color(1, 1, 1);
      const wm = new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide, emissive: c, emissiveIntensity: 0.08 });
      this.disposables.push(wm);
      const root = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const wingL = new THREE.Mesh(wingGeo, wm);
      const wingR = new THREE.Mesh(wingGeoR, wm);
      wingL.castShadow = wingR.castShadow = true;
      root.add(body, wingL, wingR);
      root.name = 'butterfly';
      this.group.add(root);
      const pos = center.clone().add(new THREE.Vector3(this.rng.range(-1.5, 1.5), this.rng.range(0.5, 1), this.rng.range(-1.5, 1.5)));
      this.butterflies.push({ root, wingL, wingR, pos, vel: new THREE.Vector3(), target: pos.clone(), state: 'fly', timer: this.rng.range(1, 4), seed: this.rng.range(0, 100), yaw: 0 });
    }

    if (opts.birds > 0) {
      const [cb, cbelly, cbeak] = [opts.birdColors[0] ?? new THREE.Color(0.5, 0.6, 0.8), opts.birdColors[1] ?? new THREE.Color(1, 0.9, 0.8), opts.birdColors[2] ?? new THREE.Color(1, 0.7, 0.3)];
      const mb = new THREE.MeshStandardMaterial({ color: cb, roughness: 0.65 });
      const mbe = new THREE.MeshStandardMaterial({ color: cbelly, roughness: 0.7 });
      const mbk = new THREE.MeshStandardMaterial({ color: cbeak, roughness: 0.5 });
      const ink = new THREE.MeshStandardMaterial({ color: 0x2b2233, roughness: 0.3 });
      this.disposables.push(mb, mbe, mbk, ink);
      const root = new THREE.Group();
      const bodyG = plain(sphereGeo(0.075, 0.068, 0.085, { pear: 0.15 }, [18, 12]));
      const bellyG = plain(sphereGeo(0.06, 0.052, 0.05, {}, [14, 10]).translate(0, -0.012, 0.042));
      const headG = plain(sphereGeo(0.05, 0.048, 0.05, {}, [16, 12]));
      const beakG = plain(coneGeo(0.016, 0.04, { tip: 0.004, bevel: 0.004 }, 10).rotateX(Math.PI / 2));
      const eyeG = plain(sphereGeo(0.008, 0.01, 0.006, {}, [8, 6]));
      const tailG = plain(sphereGeo(0.035, 0.008, 0.06, {}, [10, 6]));
      const wingG = plain(sphereGeo(0.06, 0.012, 0.04, {}, [12, 8]).translate(0.04, 0, 0));
      this.disposables.push(bodyG, bellyG, headG, beakG, eyeG, tailG, wingG);
      root.add(new THREE.Mesh(bodyG, mb), new THREE.Mesh(bellyG, mbe));
      const head = new THREE.Group();
      head.position.set(0, 0.07, 0.05);
      head.add(new THREE.Mesh(headG, mb));
      const beak = new THREE.Mesh(beakG, mbk);
      beak.position.set(0, -0.005, 0.05);
      head.add(beak);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(eyeG, ink);
        eye.position.set(s * 0.03, 0.012, 0.036);
        head.add(eye);
      }
      root.add(head);
      const tail = new THREE.Mesh(tailG, mb);
      tail.position.set(0, 0.015, -0.1);
      tail.rotation.x = -0.4;
      root.add(tail);
      const wings: THREE.Mesh[] = [];
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(wingG, mb);
        w.position.set(s * 0.05, 0.02, -0.005);
        w.scale.x = s;
        root.add(w);
        wings.push(w);
      }
      root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
      root.visible = false;
      root.name = 'bird';
      this.group.add(root);
      this.bird = { root, wings, head, state: 'away', t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), ctrl: new THREE.Vector3(), timer: this.rng.range(12, 30), stay: 10, perch: null };
    }

    const n = opts.fireflies;
    if (n > 0) {
      this.ffHome = new Float32Array(n * 3);
      this.ffPos = new Float32Array(n * 3);
      this.ffSeed = new Float32Array(n);
      const b = opts.bounds;
      for (let i = 0; i < n; i++) {
        const x = this.rng.range(b.min.x + 0.3, b.max.x - 0.3), z = this.rng.range(b.min.z + 0.3, b.max.z - 0.3);
        this.ffHome.set([x, this.rng.range(0.25, 0.9), z], i * 3);
        this.ffPos.set([x, 0.5, z], i * 3);
        this.ffSeed[i] = this.rng.range(0, 100);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.ffPos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('seed', new THREE.BufferAttribute(this.ffSeed, 1));
      this.ffMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: { value: 0 }, uColor: { value: opts.fireflyColor.clone() }, uSize: { value: opts.fireflySize }, uScale: { value: 600 } },
        vertexShader: /* glsl */ `
          attribute float seed; uniform float uTime; uniform float uSize; uniform float uScale; varying float vA;
          void main() {
            float blink = 0.5 + 0.5 * sin(uTime * (0.9 + fract(seed * 7.3) * 1.4) + seed * 11.0);
            vA = 0.22 + 0.78 * smoothstep(0.1, 1.0, blink);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            // perspective: shrink with distance; orthographic (the World Camera): a fixed metric size, uSize metres across.
            // The perspective-only formula drew them ~2 px wide from the ortho camera's 72 m stand-off — invisible.
            bool ortho = projectionMatrix[2][3] == 0.0;
            float px = ortho ? uSize * projectionMatrix[1][1] * uScale * 0.5556 : uSize * uScale / -mv.z;
            gl_PointSize = px * (0.6 + 0.4 * vA);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor; uniform float uNight; varying float vA;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float core = smoothstep(0.26, 0.0, d);
            float glow = pow(max(0.0, 1.0 - d), 1.8);
            float a = (core + glow * 0.75) * vA * uNight;
            gl_FragColor = vec4(uColor * (1.0 + core * 1.5), a);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fireflies = new THREE.Points(g, this.ffMat);
      this.fireflies.frustumCulled = false;
      this.fireflies.renderOrder = 6;
      this.fireflies.name = 'fireflies';
      this.group.add(this.fireflies);
      this.disposables.push(g, this.ffMat);
      if (opts.pool && opts.pool.strength > 0) {
        // a soft warm pool of light on the ground under each firefly: one additive disc per firefly, no light, no shadow pass
        const disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
        this.poolAlpha = new Float32Array(n);
        disc.setAttribute('poolAlpha', new THREE.InstancedBufferAttribute(this.poolAlpha, 1).setUsage(THREE.DynamicDrawUsage));
        const pm = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: opts.pool.color.clone() } },
          vertexShader: /* glsl */ `
            attribute float poolAlpha; varying float vA; varying vec2 vUv;
            void main() { vA = poolAlpha; vUv = position.xz; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor; varying float vA; varying vec2 vUv;
            void main() { float d = length(vUv); float f = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(uColor * f * vA, 0.0); }`,
          transparent: true,
          depthWrite: false,
          // colour adds, alpha is left alone: the desktop window is transparent, and a pool must never make it opaque
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
        });
        this.pools = new THREE.InstancedMesh(disc, pm, n);
        this.pools.frustumCulled = false;
        this.pools.renderOrder = 5;
        this.pools.name = 'firefly-pools';
        this.poolCfg = { radius: opts.pool.radius, strength: opts.pool.strength };
        this.group.add(this.pools);
        this.disposables.push(disc, pm);
      }
    }
  }

  /** How many butterflies are currently resting on a flower (soak metrics, Studio sim panel). */
  landedButterflies(): number {
    return this.butterflies.filter((b) => b.state === 'land').length;
  }

  /** Live firefly colour/size (Studio edits) without respawning anything. */
  setFireflyLook(color: THREE.Color, size: number): void {
    if (!this.ffMat) return;
    (this.ffMat.uniforms.uColor.value as THREE.Color).copy(color);
    this.ffMat.uniforms.uSize.value = size;
  }

  /** Nearest visible butterfly (for creature curiosity). */
  nearestButterfly(x: number, z: number, maxDist: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bd = maxDist;
    for (const b of this.butterflies) {
      if (b.state === 'away') continue;
      const d = Math.hypot(b.pos.x - x, b.pos.z - z);
      if (d < bd) {
        bd = d;
        best = b.pos;
      }
    }
    return best;
  }

  update(dt: number, time: number, env: AmbientEnv, viewportHeight: number): void {
    const b = env.bounds;
    const center = b.getCenter(new THREE.Vector3());
    // ── butterflies
    for (const bf of this.butterflies) {
      bf.timer -= dt;
      const nearCreature = env.creature ? bf.pos.distanceTo(env.creature) : 99;
      const wantAway = env.night > 0.55 || env.storm > 0.42;
      if (wantAway && bf.state !== 'away') {
        bf.state = 'away';
        bf.target.set(center.x + (bf.seed % 2 ? 7 : -7), 3, center.z - 6);
      } else if (!wantAway && bf.state === 'away' && bf.pos.distanceTo(center) > 5) {
        bf.state = 'fly';
        bf.timer = 0;
      }
      if (bf.state === 'land' && (nearCreature < 0.55 || bf.timer <= 0)) {
        bf.state = 'fly';
        bf.vel.y = 0.6;
        bf.timer = 0;
      }
      if (bf.state === 'fly' && bf.timer <= 0) {
        if (env.flowers.length && this.rng.chance(this.landChance)) {
          const f = this.rng.pick(env.flowers);
          bf.target.copy(f);
          bf.timer = 9;
          (bf as Butterfly & { landing?: boolean }).landing = true;
        } else {
          bf.target.set(this.rng.range(b.min.x + 0.2, b.max.x - 0.2), this.rng.range(0.4, 1.3), this.rng.range(b.min.z + 0.2, b.max.z - 0.2));
          bf.timer = this.rng.range(2, 5);
          (bf as Butterfly & { landing?: boolean }).landing = false;
        }
      }
      let flap = 1;
      if (bf.state === 'land') {
        flap = 0.15;
        bf.pos.lerp(bf.target, 1 - Math.exp(-14 * dt));
        bf.vel.multiplyScalar(0.8);
      } else {
        const to = bf.target.clone().sub(bf.pos);
        const dist = to.length();
        if ((bf as Butterfly & { landing?: boolean }).landing && dist < 0.06) {
          bf.state = 'land';
          bf.timer = this.rng.range(3, 8);
        }
        const landing = (bf as Butterfly & { landing?: boolean }).landing && bf.state === 'fly';
        const near = landing ? clamp(dist * 4, 0.10, 1) : 1;
        const speed = this.butterflySpeed * (bf.state === 'away' ? 1.6 : near);
        to.normalize().multiplyScalar(speed);
        to.x += noise1(time * 0.9 + bf.seed, 1) * 0.35 * near;
        to.y += noise1(time * 1.3 + bf.seed, 2) * 0.3 * near;
        to.z += noise1(time * 0.8 + bf.seed, 3) * 0.35 * near;
        if (nearCreature < 0.6) to.add(bf.pos.clone().sub(env.creature!).setY(0.4).normalize().multiplyScalar(0.6));
        bf.vel.lerp(to, 1 - Math.exp(-2.5 * dt));
        bf.pos.addScaledVector(bf.vel, dt);
        const g = env.heightAt(bf.pos.x, bf.pos.z) ?? 0;
        if (bf.pos.y < g + 0.15 && bf.state !== 'land') bf.pos.y = damp(bf.pos.y, g + 0.15, 6, dt);
      }
      bf.root.position.copy(bf.pos);
      bf.root.position.y += bf.state === 'land' ? 0 : Math.sin(time * 9 + bf.seed) * 0.012;
      if (bf.vel.lengthSq() > 1e-4) bf.yaw = dampAngle(bf.yaw, Math.atan2(bf.vel.x, bf.vel.z), 6, dt);
      bf.root.rotation.y = bf.yaw;
      bf.root.rotation.z = bf.state === 'land' ? 0 : clamp(bf.vel.x * 0.28, -0.22, 0.22);
      const a = (0.25 + 0.95 * Math.abs(Math.sin(time * (bf.state === 'land' ? 2.2 : 17) + bf.seed))) * flap + (bf.state === 'land' ? 0.6 : 0);
      bf.wingL.rotation.z = a;
      bf.wingR.rotation.z = -a;
      bf.root.visible = bf.state !== 'away' || bf.pos.distanceTo(center) < 6.5;
    }

    // ── bird
    const bird = this.bird;
    if (bird) {
      bird.timer -= dt;
      const flapWings = (amt: number) => bird.wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * amt));
      if (bird.state === 'away') {
        bird.root.visible = false;
        if (bird.timer <= 0 && env.night < 0.4 && env.storm < 0.35 && env.perches.length) {
          bird.perch = this.rng.pick(env.perches).clone();
          const ang = this.rng.range(0, Math.PI * 2);
          bird.from.set(center.x + Math.cos(ang) * 8, 3.2, center.z + Math.sin(ang) * 8);
          bird.to.copy(bird.perch);
          bird.ctrl.copy(bird.from).lerp(bird.to, 0.5).add(new THREE.Vector3(0, 1.4, 0));
          bird.t = 0;
          bird.state = 'arrive';
          bird.stay = this.rng.range(this.birdStay[0], this.birdStay[1]);
          bird.root.visible = true;
        } else if (bird.timer <= 0) bird.timer = 20;
      } else if (bird.state === 'arrive' || bird.state === 'leave') {
        bird.t = Math.min(1, bird.t + dt / 3.2);
        const u = bird.state === 'arrive' ? 1 - (1 - bird.t) ** 2 : bird.t * bird.t;
        const p = quadBezier(bird.from, bird.ctrl, bird.to, u);
        const ahead = quadBezier(bird.from, bird.ctrl, bird.to, Math.min(1, u + 0.02));
        bird.root.position.copy(p);
        if (ahead.distanceToSquared(p) > 1e-6) bird.root.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z);
        flapWings(Math.sin(time * 24) * 0.9 + 0.2);
        if (bird.t >= 1) {
          if (bird.state === 'arrive') {
            bird.state = 'perch';
            bird.timer = bird.stay;
            env.onPerchShake?.(bird.perch!);
          } else {
            bird.state = 'away';
            bird.timer = this.rng.range(this.birdVisitEvery[0], this.birdVisitEvery[1]);
          }
        }
      } else if (bird.state === 'perch') {
        flapWings(0.05);
        bird.head.rotation.y = noise1(time * 0.7, 5) * 0.9;
        bird.head.rotation.x = Math.max(0, noise1(time * 1.1, 6)) * 0.6;
        bird.root.position.y = bird.to.y + Math.max(0, Math.sin(time * 2.3)) * 0.01;
        if (this.rng.chance(dt * 0.25)) env.onChirp?.(bird.root.position.clone().add(new THREE.Vector3(0, 0.12, 0)));
        const scared = env.creature && Math.hypot(env.creature.x - bird.to.x, env.creature.z - bird.to.z) < 0.7 && bird.to.y - env.creature.y < 1.2;
        if (bird.timer <= 0 || scared || env.night > 0.5) {
          bird.state = 'leave';
          bird.t = 0;
          bird.from.copy(bird.root.position);
          const ang = this.rng.range(0, Math.PI * 2);
          bird.to.set(center.x + Math.cos(ang) * 9, 3.5, center.z + Math.sin(ang) * 9);
          bird.ctrl.copy(bird.from).add(new THREE.Vector3(0, 1.2, 0));
          if (scared) env.onPerchShake?.(bird.from);
        }
      }
    }

    // ── fireflies
    if (this.fireflies && this.ffMat) {
      this.ffMat.uniforms.uTime.value = time;
      this.ffMat.uniforms.uNight.value = clamp((env.night - 0.25) / 0.6, 0, 1);
      this.ffMat.uniforms.uScale.value = viewportHeight * 0.9;
      this.fireflies.visible = env.night > 0.25;
      if (this.fireflies.visible) {
        const n = this.ffSeed.length;
        for (let i = 0; i < n; i++) {
          const s = this.ffSeed[i];
          const k = i * 3;
          let tx = this.ffHome[k] + noise1(time * this.fireflySpeed + s, 1) * 0.7;
          let ty = this.ffHome[k + 1] + noise1(time * this.fireflySpeed * 1.3 + s, 2) * 0.25;
          let tz = this.ffHome[k + 2] + noise1(time * this.fireflySpeed + s, 3) * 0.7;
          if (env.bud) {
            const d = Math.hypot(env.bud.x - tx, env.bud.z - tz);
            if (d < 1.6) {
              const pull = this.budAttraction * (1 - d / 1.6);
              const ang = time * 0.6 + s;
              tx += (env.bud.x + Math.cos(ang) * 0.22 - tx) * pull;
              ty += (env.bud.y + 0.08 + Math.sin(ang * 1.3) * 0.08 - ty) * pull;
              tz += (env.bud.z + Math.sin(ang) * 0.22 - tz) * pull;
            }
          }
          this.ffPos[k] = damp(this.ffPos[k], tx, 1.6, dt);
          this.ffPos[k + 1] = damp(this.ffPos[k + 1], ty, 1.6, dt);
          this.ffPos[k + 2] = damp(this.ffPos[k + 2], tz, 1.6, dt);
        }
        this.fireflies.geometry.attributes.position.needsUpdate = true;
      }
      if (this.pools) {
        const night = this.ffMat.uniforms.uNight.value as number;
        this.pools.visible = this.fireflies.visible;
        if (this.pools.visible) {
          const n = this.ffSeed.length, r = this.poolCfg.radius;
          for (let i = 0; i < n; i++) {
            const s = this.ffSeed[i], k = i * 3;
            const x = this.ffPos[k], y = this.ffPos[k + 1], z = this.ffPos[k + 2];
            const groundAt = env.heightAt(x, z);
            if (groundAt === undefined) { this.poolAlpha[i] = 0; continue; } // over the island's edge: nothing to light
            const ground = groundAt;
            const above = Math.max(0, y - ground);
            // the same blink as the point sprite, so the pool breathes with its firefly; a lower firefly lights a smaller, brighter pool
            const blink = 0.5 + 0.5 * Math.sin(time * (0.9 + ((s * 7.3) % 1) * 1.4) + s * 11);
            const a = 0.22 + 0.78 * Math.min(1, Math.max(0, (blink - 0.1) / 0.9));
            const near = Math.max(0, 1 - above / 1.3);
            this.poolAlpha[i] = this.poolCfg.strength * night * a * (0.35 + 0.65 * near);
            const sc = r * (0.7 + 0.5 * Math.min(1, above / 0.9));
            this.poolMatrix.makeScale(sc, 1, sc).setPosition(x, ground + 0.015, z);
            this.pools.setMatrixAt(i, this.poolMatrix);
          }
          this.pools.instanceMatrix.needsUpdate = true;
          (this.pools.geometry.attributes.poolAlpha as THREE.InstancedBufferAttribute).needsUpdate = true;
        }
      }
    }
  }

  clear(): void {
    for (const bf of this.butterflies) this.group.remove(bf.root);
    this.butterflies = [];
    if (this.bird) this.group.remove(this.bird.root);
    this.bird = null;
    if (this.fireflies) this.group.remove(this.fireflies);
    this.fireflies = null;
    this.ffMat = null;
    if (this.pools) this.group.remove(this.pools);
    this.pools = null;
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
  }
}

function quadBezier(a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 {
  const u = 1 - t;
  return new THREE.Vector3(u * u * a.x + 2 * u * t * c.x + t * t * b.x, u * u * a.y + 2 * u * t * c.y + t * t * b.y, u * u * a.z + 2 * u * t * c.z + t * t * b.z);
}
