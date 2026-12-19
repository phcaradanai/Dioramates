import * as THREE from 'three';
import { Rng, smoothstep } from '../core/rng.ts';
import type { AtmosphericSunlightT, Content, GraphicsQualityT } from '../core/schema.ts';
import type { WorldHabitatRuntime } from '../world/worldChunks.ts';
import type { LightState } from './lighting.ts';
import { CLOUD_SHADE_GLSL, type WorldUniforms } from './materials.ts';
import { compositeFragment, fullscreenVertex, marchFragment, moteFragment, moteVertex, sunVisibility, volumeVertex } from './sunScatteringShaders.ts';

const MODES = { final: 0, rays: 1, particles: 2, ground: 3, shadow: 4, occlusion: 5, off: 6 };
type Profile = AtmosphericSunlightT['profiles'][string];

export interface AtmosphereDebug {
  mode?: keyof typeof MODES;
  intensity?: number;
  density?: number;
  softness?: number;
  length?: number;
  steps?: number;
  resolution?: number;
  sunDirection?: readonly [number, number, number];
  cloudCoverage?: number;
  groundIntensity?: number;
  particleDensity?: number;
  particleThreshold?: number;
}

interface Volume {
  profile: Profile;
  bounds: THREE.Box3;
  march: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> | null;
  tint: THREE.Color;
  /** Linear daytime mote tint, and the cool tint rays and motes take while the moon owns the light. */
  particleTint: THREE.Color;
  moonTint: THREE.Color;
}

const addLight = {
  transparent: true,
  depthWrite: false,
  depthTest: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
} as const;

function visibilityShader(source: string): string {
  return source.replace('/* VISIBILITY */', sunVisibility).replace('/* CLOUDS */', CLOUD_SHADE_GLSL);
}

/**
 * The world-space sampling volume for one habitat. It covers the habitat footprint and runs from just below the
 * terrain to above the tallest measured object (the tree canopy) plus `canopyClearance`, never lower than the
 * authored profile height. Shafts therefore begin above the canopy and can be followed down to the ground.
 */
export function scatteringBounds(habitat: THREE.Box3, baseDepth: number, minHeight: number, cfg: AtmosphericSunlightT): THREE.Box3 {
  const bounds = habitat.clone();
  const floor = bounds.min.y + baseDepth;
  const canopy = habitat.max.y + cfg.canopyClearance;
  bounds.expandByScalar(cfg.edge);
  bounds.min.y = floor - cfg.edge * 0.25;
  bounds.max.y = Math.max(floor + minHeight, canopy);
  return bounds;
}

/** Distance along the view ray needed to cross the whole volume height, never below the authored minimum. */
export function marchLength(bounds: THREE.Box3, minimum: number, viewDir: THREE.Vector3): number {
  const height = bounds.max.y - bounds.min.y;
  return Math.max(minimum, height / Math.max(0.2, Math.abs(viewDir.y)));
}

/**
 * Altitude and weather shape the visibility of the same sun or moon as the lighting rig. The moon uses the same
 * altitude curve as the sun along its own height, at `moonlight` x the habitat's day strength x its far smaller
 * intensity: night shafts are the day's architecture, an order of magnitude fainter, never recoloured day rays.
 */
export function atmosphereStrength(light: LightState, precipitation: number, profile: Profile, cfg: AtmosphericSunlightT, moonRays = 1): number {
  const weather = 1 - smoothstep(0, cfg.weatherCutoff, precipitation);
  const altitude = (y: number) => THREE.MathUtils.lerp(1, cfg.middayStrength, smoothstep(0.24, 0.82, y));
  const solar = light.solar;
  if (solar?.active === 'moon') {
    const ratio = profile.moonlight ?? profile.strength * cfg.moonlight;
    return ratio * moonRays * altitude(solar.moon.direction.y) * solar.moon.intensity * weather;
  }
  if (solar?.active === 'none') return 0;
  const night = solar ? 0 : smoothstep(0, cfg.daylightFade, light.night);
  const horizon = smoothstep(0, 0.18, light.sunDir.y);
  const day = profile.strength * (1 - night) * altitude(light.sunDir.y);
  const moon = solar ? 0 : (profile.moonlight ?? 0) * smoothstep(0.7, 1, light.night);
  return (day + moon) * (solar?.scattering ?? light.sunIntensity) * weather * horizon;
}

/** One camera-depth-limited volume pass using the existing directional PCF map, plus an alpha-safe resolve. */
export class SunScattering {
  debug: AtmosphereDebug | null = null;
  private config: AtmosphericSunlightT | undefined;
  private light: LightState | undefined;
  private precipitation = 0;
  private connected = false;
  /** The habitat moon profile's ray multiplier (scene.atmosphere.moon.rays). */
  private moonRays = 1;
  /** Strongest volume intensity of the last frame before the visibility floor (developer readback). */
  peakStrength = 0;
  /** Whether the last frame drew the pass at all (false below the visibility floor, at night with faint moonlight). */
  drew = false;
  private readonly view = new THREE.Camera();
  private readonly scattering = new THREE.Scene();
  private readonly particles = new THREE.Scene();
  private readonly output = new THREE.Scene();
  private readonly quad = new THREE.PlaneGeometry(2, 2);
  private readonly volumes: Volume[] = [];
  private readonly size = new THREE.Vector2();
  private readonly frustum = new THREE.Frustum();
  private readonly viewProjection = new THREE.Matrix4();
  private readonly corner = new THREE.Vector3();
  private readonly clearColor = new THREE.Color();
  private beauty: THREE.WebGLRenderTarget | null = null;
  private scatter: THREE.WebGLRenderTarget | null = null;
  private readonly uniforms = {
    uWorldFromClip: { value: new THREE.Matrix4() },
    uViewDir: { value: new THREE.Vector3() },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uSunShadow: { value: null as THREE.DepthTexture | null },
    uBeauty: { value: null as THREE.Texture | null },
    uDepth: { value: null as THREE.DepthTexture | null },
    uScatter: { value: null as THREE.Texture | null },
    uScatterSize: { value: new THREE.Vector2() },
    uBias: { value: 0 },
    uSoftness: { value: 0 },
    uDepthRange: { value: 0 },
    uDepthTolerance: { value: 0 },
    uEdge: { value: 0 },
    uSteps: { value: 0 },
    uMode: { value: 0 },
    uTime: { value: 0 },
    uCover: { value: 0 },
    uWind: { value: new THREE.Vector2() },
    uPointScale: { value: 0 },
    uThreshold: { value: 0 },
    uMoteSize: { value: 0 },
    uMoteDensity: { value: 0 },
  };
  private readonly composite = new THREE.ShaderMaterial({
    uniforms: this.uniforms,
    vertexShader: fullscreenVertex,
    fragmentShader: compositeFragment,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  constructor() {
    const display = new THREE.Mesh(this.quad, this.composite);
    display.frustumCulled = false;
    this.output.add(display);
  }

  build(content: Content, habitats: readonly WorldHabitatRuntime[], clouds: WorldUniforms['uClouds']): void {
    this.clearVolumes();
    this.config = content.environment.atmosphericSunlight;
    this.connected = habitats.length > 1;
    this.moonRays = content.scene.atmosphere?.moon?.rays ?? 1;
    const cfg = this.config;
    if (!cfg) return;
    const wind = content.environment.wind;
    const direction = THREE.MathUtils.degToRad(wind.directionDeg);
    this.uniforms.uWind.value.set(Math.sin(direction), -Math.cos(direction)).multiplyScalar(wind.speed * cfg.windDrift);
    this.uniforms.uMoteSize.value = cfg.particleSize;
    const rng = new Rng(content.scene.seed);
    for (const habitat of habitats) {
      const profile = cfg.profiles[habitat.sceneId];
      if (!profile || (profile.strength === 0 && !profile.moonlight)) continue;
      const bounds = scatteringBounds(habitat.bounds, content.standards.tile.baseDepth, profile.height, cfg);
      const color = new THREE.Color(profile.tint);
      const uniforms = {
        ...this.uniforms,
        uClouds: clouds,
        uBoundsMin: { value: bounds.min },
        uBoundsMax: { value: bounds.max },
        uClip: { value: new THREE.Vector4() },
        uDensity: { value: profile.density },
        uLength: { value: profile.length },
        uFade: { value: new THREE.Vector2(cfg.groundFade, cfg.topFade) },
        uIntensity: { value: 0 },
        uTint: { value: new THREE.Color() },
      };
      const march = new THREE.Mesh(this.quad, new THREE.ShaderMaterial({
        uniforms,
        vertexShader: volumeVertex,
        fragmentShader: visibilityShader(marchFragment),
        toneMapped: false,
        ...addLight,
      }));
      march.frustumCulled = false;
      this.scattering.add(march);

      let points: Volume['points'] = null;
      if (profile.particles > 0) {
        const positions = new Float32Array(profile.particles * 3);
        const drift = new Float32Array(profile.particles * 4);
        for (let i = 0; i < profile.particles; i++) {
          positions.set([rng.next(), rng.next(), rng.next()], i * 3);
          drift.set([rng.next(), rng.range(0.55, 1.4), rng.range(0.45, 1), (i + 0.5) / profile.particles], i * 4);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('drift', new THREE.BufferAttribute(drift, 4));
        points = new THREE.Points(geometry, new THREE.ShaderMaterial({
          uniforms: { ...uniforms, uMoteTint: { value: new THREE.Color(profile.particleTint).convertLinearToSRGB() } },
          vertexShader: visibilityShader(moteVertex),
          fragmentShader: moteFragment,
          toneMapped: false,
          ...addLight,
        }));
        points.frustumCulled = false;
        this.particles.add(points);
      }
      this.volumes.push({
        profile, bounds, march, points, tint: color,
        particleTint: new THREE.Color(profile.particleTint), moonTint: new THREE.Color(profile.moonTint ?? cfg.moonTint),
      });
    }
  }

  update(light: LightState, precipitation: number, time: number): void {
    this.light = light;
    this.precipitation = precipitation;
    this.uniforms.uTime.value = time;
  }

  /** Run only when the adaptive direct-lighting path supplies a valid PCF shadow texture. */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.OrthographicCamera, sun: THREE.DirectionalLight, quality: GraphicsQualityT | 'legacy'): boolean {
    const cfg = this.config;
    const light = this.light;
    const debug = this.debug;
    const mode = MODES[debug?.mode ?? 'final'];
    if (!cfg || !light || mode === MODES.off || !sun.castShadow || !renderer.shadowMap.enabled || renderer.shadowMap.type !== THREE.PCFShadowMap) return false;
    const budget = cfg.tiers[quality === 'legacy' ? 'medium' : quality];
    if ((!budget.steps && !debug?.steps) || !this.volumes.length) return false;

    camera.updateMatrixWorld();
    this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.viewProjection);
    const lunar = light.solar?.active === 'moon';
    const keyColor = lunar ? light.solar!.moon.color : light.sunColor;
    let visible = 0;
    let motes = 0;
    this.peakStrength = 0;
    this.drew = false;
    // developer views of the field itself bypass the visibility floor so faint moon shafts can still be inspected
    const inspecting = mode !== MODES.final && mode !== MODES.off;
    const particleDensity = THREE.MathUtils.clamp(debug?.particleDensity ?? budget.particles, 0, 1);
    for (const volume of this.volumes) {
      const strength = atmosphereStrength(light, this.precipitation, volume.profile, cfg, this.moonRays);
      const uniforms = volume.march.material.uniforms;
      const intensity = strength * Math.max(0, debug?.intensity ?? 1);
      this.peakStrength = Math.max(this.peakStrength, intensity);
      uniforms.uIntensity.value = inspecting || intensity >= cfg.minStrength ? intensity : 0;
      uniforms.uDensity.value = debug?.density ?? volume.profile.density;
      uniforms.uLength.value = debug?.length ?? marchLength(volume.bounds, volume.profile.length, this.viewDir(camera));
      // night shafts and motes take a cool moon tint instead of the warm daytime one (then x the moon's colour)
      uniforms.uTint.value.copy(lunar ? volume.moonTint : volume.tint).multiply(keyColor).convertLinearToSRGB();
      volume.points?.material.uniforms.uMoteTint.value.copy(lunar ? volume.moonTint : volume.particleTint).convertLinearToSRGB();
      const active = this.frustum.intersectsBox(volume.bounds) && (uniforms.uIntensity.value > 0 || mode >= MODES.ground);
      volume.march.visible = active && mode !== MODES.particles;
      if (active) {
        visible++;
        this.projectBounds(volume.bounds, uniforms.uClip.value);
      }
      if (volume.points) {
        volume.points.visible = active && particleDensity > 0 && (mode === MODES.final || mode === MODES.particles);
        if (volume.points.visible) motes++;
      }
    }
    if (!visible || (mode === MODES.particles && !motes)) return false;
    this.drew = true;

    renderer.getDrawingBufferSize(this.size);
    const { x: width, y: height } = this.size;
    const resolution = this.connected ? Math.min(budget.resolution, cfg.connectedLimit.resolution) : budget.resolution;
    const steps = this.connected ? Math.min(budget.steps, cfg.connectedLimit.steps) : budget.steps;
    const scale = THREE.MathUtils.clamp(debug?.resolution ?? resolution, 0.125, 1);
    const rw = Math.max(1, Math.round(width * scale));
    const rh = Math.max(1, Math.round(height * scale));
    this.prepareTargets(renderer, width, height, rw, rh, budget.samples);
    const beauty = this.beauty!;
    const scatter = this.scatter!;
    const u = this.uniforms;
    u.uWorldFromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    camera.getWorldDirection(u.uViewDir.value);
    u.uDepthRange.value = camera.far - camera.near;
    u.uDepthTolerance.value = cfg.depthTolerance;
    u.uEdge.value = cfg.edge;
    u.uSteps.value = Math.round(THREE.MathUtils.clamp(debug?.steps ?? steps, 1, 32));
    u.uMode.value = mode;
    u.uCover.value = THREE.MathUtils.clamp(debug?.cloudCoverage ?? 0, 0, 1);
    u.uThreshold.value = THREE.MathUtils.clamp(debug?.particleThreshold ?? cfg.particleThreshold, 0, 0.69);
    u.uPointScale.value = camera.projectionMatrix.elements[5] * rh * 0.5;
    u.uMoteDensity.value = particleDensity;

    const previousTarget = renderer.getRenderTarget();
    renderer.getClearColor(this.clearColor);
    const previousAlpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    try {
      renderer.setRenderTarget(beauty);
      renderer.render(scene, camera);
      const depth = sun.shadow.map?.depthTexture;
      if (!depth || depth.compareFunction === null) return false;
      u.uSunShadow.value = depth;
      u.uShadowMatrix.value.copy(sun.shadow.matrix);
      u.uBias.value = sun.shadow.bias;
      // Convert metres into the directional map's X coordinate.
      const m = sun.shadow.matrix.elements;
      u.uSoftness.value = (debug?.softness ?? cfg.softness) * Math.hypot(m[0], m[4], m[8]);

      renderer.setRenderTarget(scatter);
      renderer.setClearColor(0, 0);
      renderer.clear(true, false, false);
      renderer.autoClear = false;
      if (mode !== MODES.particles) renderer.render(this.scattering, this.view);
      if (motes) renderer.render(this.particles, camera);
      renderer.setRenderTarget(previousTarget);
      renderer.render(this.output, this.view);
      return true;
    } finally {
      renderer.setRenderTarget(previousTarget);
      renderer.setClearColor(this.clearColor, previousAlpha);
      renderer.autoClear = autoClear;
    }
  }

  private readonly cameraDir = new THREE.Vector3();
  private viewDir(camera: THREE.Camera): THREE.Vector3 {
    return camera.getWorldDirection(this.cameraDir);
  }

  /** The shadow matrix the last atmosphere pass sampled with (its world-space sun direction). */
  get sampledShadowMatrix(): THREE.Matrix4 {
    return this.uniforms.uShadowMatrix.value;
  }

  /** World-space sampling volumes, for the developer solar debug view. */
  get volumeBounds(): readonly THREE.Box3[] {
    return this.volumes.map((v) => v.bounds);
  }

  /** Limit fragment work to the orthographic projection of this local atmosphere. */
  private projectBounds({ min, max }: THREE.Box3, clip: THREE.Vector4): void {
    clip.set(1, 1, -1, -1);
    for (let i = 0; i < 8; i++) {
      const p = this.corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
      p.applyMatrix4(this.viewProjection);
      clip.x = Math.min(clip.x, p.x);
      clip.y = Math.min(clip.y, p.y);
      clip.z = Math.max(clip.z, p.x);
      clip.w = Math.max(clip.w, p.y);
    }
    clip.clampScalar(-1, 1);
  }

  private prepareTargets(renderer: THREE.WebGLRenderer, width: number, height: number, rw: number, rh: number, samples: number): void {
    if (!this.beauty) {
      // r187's WebGL display-output target contract. Keep the normal per-material tone mapping and
      // sRGB encoding, including materials that opt out. RGBA8 stores those encoded values directly.
      this.beauty = Object.assign(new THREE.WebGLRenderTarget(width, height, {
        colorSpace: THREE.SRGBColorSpace,
        internalFormat: 'RGBA8',
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthTexture: new THREE.DepthTexture(width, height, THREE.UnsignedIntType),
      }), { isXRRenderTarget: true });
    }
    const count = Math.min(renderer.capabilities.maxSamples, samples);
    if (this.beauty.samples !== count) {
      this.beauty.dispose();
      this.beauty.samples = count;
    }
    this.beauty.setSize(width, height);
    this.scatter ??= new THREE.WebGLRenderTarget(rw, rh, {
      type: renderer.extensions.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: false,
    });
    this.scatter.setSize(rw, rh);
    this.uniforms.uBeauty.value = this.beauty.texture;
    this.uniforms.uDepth.value = this.beauty.depthTexture;
    this.uniforms.uScatter.value = this.scatter.texture;
    this.uniforms.uScatterSize.value.set(rw, rh);
  }

  private clearVolumes(): void {
    for (const { march, points } of this.volumes) {
      march.removeFromParent();
      march.material.dispose();
      points?.removeFromParent();
      points?.geometry.dispose();
      points?.material.dispose();
    }
    this.volumes.length = 0;
  }

  releaseTargets(): void {
    this.beauty?.dispose();
    this.scatter?.dispose();
    this.beauty = null;
    this.scatter = null;
    this.uniforms.uBeauty.value = null;
    this.uniforms.uDepth.value = null;
    this.uniforms.uScatter.value = null;
    this.uniforms.uSunShadow.value = null;
  }

  dispose(): void {
    this.clearVolumes();
    this.releaseTargets();
    this.composite.dispose();
    this.quad.dispose();
  }
}
