/**
 * Lighting rig + time-of-day (Bible 07). All values come from environment.timeKeys and are
 * interpolated smoothly. The orbital model supplies direction and daylight visibility.
 */
import { SHADOW_ONLY_LAYER } from './layers.ts';
import * as THREE from 'three';
import type { Content, SceneAtmosphereT, SolarConfigT, TimeKeyT } from '../core/schema.ts';
import { lerp, smoothstep } from '../core/rng.ts';
import type { CelestialState } from '../core/solar.ts';
import type { MaterialLibrary } from './materials.ts';

export interface LightState {
  hour: number;
  solar?: CelestialState;
  label: string;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  shadowIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  envIntensity: number;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  exposure: number;
  night: number;
}

const DEG = Math.PI / 180;

/** Compass azimuth (0 = north/−Z, 90 = east/+X) + elevation → unit vector pointing TO the light. */
export function dirFromAzEl(azDeg: number, elDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const az = azDeg * DEG, el = elDeg * DEG;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

function lerpAngleDeg(a: number, b: number, t: number): number {
  let d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}

export function sampleTime(keys: TimeKeyT[], hour: number, lib: MaterialLibrary): LightState {
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].hour <= h) i++;
  const k0 = keys[i], k1 = keys[i + 1];
  const t = smoothstep(0, 1, (h - k0.hour) / Math.max(1e-6, k1.hour - k0.hour));
  const col = (a: string, b: string) => lib.color(a).lerp(lib.color(b), t);
  const az = lerpAngleDeg(k0.sunAzimuth, k1.sunAzimuth, t);
  const el = lerp(k0.sunElevation, k1.sunElevation, t);
  return {
    hour: h,
    label: t < 0.5 ? k0.label : k1.label,
    sunDir: dirFromAzEl(az, Math.max(4, el)),
    sunColor: col(k0.sunColor, k1.sunColor),
    sunIntensity: lerp(k0.sunIntensity, k1.sunIntensity, t),
    shadowIntensity: lerp(k0.shadowIntensity, k1.shadowIntensity, t),
    hemiSky: col(k0.hemiSky, k1.hemiSky),
    hemiGround: col(k0.hemiGround, k1.hemiGround),
    hemiIntensity: lerp(k0.hemiIntensity, k1.hemiIntensity, t),
    envIntensity: lerp(k0.envIntensity, k1.envIntensity, t),
    skyTop: col(k0.skyTop, k1.skyTop),
    skyBottom: col(k0.skyBottom, k1.skyBottom),
    exposure: lerp(k0.exposure, k1.exposure, t),
    night: lerp(k0.night, k1.night, t),
  };
}

/**
 * Combine the material and sky colour keys with the one authoritative celestial state (ADR 0075): the sun's light
 * from the keys, the moon's from its own config graded by its height (lavender/indigo low, silver high) and scaled
 * by the habitat's optional moon profile. Each body's light fades to zero at the horizon, which is where the single
 * directional light changes hands, so the hand-over has no step.
 */
export function applySolarState(light: LightState, solar: CelestialState, config: SolarConfigT, nightKey: TimeKeyT, lib: MaterialLibrary, moonProfile?: SceneAtmosphereT['moon']): void {
  light.solar = solar;
  const moon = solar.moon;
  const high = smoothstep(0, 0.7, moon.direction.y);
  moon.color.copy(lib.color(moonProfile?.horizonColor ?? config.moon.horizonColor))
    .lerp(lib.color(moonProfile?.color ?? config.moon.color), high);
  moon.intensity = config.moon.intensity * moon.visibility * (moonProfile?.intensity ?? 1) * solar.cloudAttenuation;
  solar.intensity = light.sunIntensity * solar.daylight * solar.cloudAttenuation;
  solar.scattering = solar.active === 'moon' ? moon.intensity : solar.intensity;
  light.hour = solar.hour;
  light.sunDir = solar.direction;
  light.sunColor = solar.color.copy(light.sunColor);
  light.sunIntensity = solar.intensity;
  const orbitalNight = 1 - solar.twilight;
  const remainingNight = Math.max(0, orbitalNight - light.night);
  light.night = orbitalNight;
  light.skyTop.lerp(lib.color(nightKey.skyTop), remainingNight);
  light.skyBottom.lerp(lib.color(nightKey.skyBottom), remainingNight);
  light.hemiSky.lerp(lib.color(nightKey.hemiSky), remainingNight);
  light.hemiGround.lerp(lib.color(nightKey.hemiGround), remainingNight);
  light.envIntensity = lerp(light.envIntensity, nightKey.envIntensity, remainingNight);
}

/**
 * Yaw of the image-based studio so its key softbox sits on the side of the active body. The sun and moon are
 * opposite, so jumping to "the active one" would turn the studio half a turn at sunset in one frame; instead it
 * sweeps from the sun's side to the moon's across civil twilight (sun from 0° to twilightElevation below the
 * horizon), when the image light is dimmest, and back across dawn. Continuous at every hour.
 */
export function studioYaw(solar: CelestialState, config: SolarConfigT): number {
  const sun = solar.direction;
  const toMoon = smoothstep(0, -config.twilightElevation, -solar.elevation);
  return Math.atan2(sun.x, sun.z) + Math.PI * toMoon;
}

/**
 * Elevation the studio key softbox is baked at for this sun. The key is authored at a fixed elevation; when the sun
 * stands higher, the key alone climbs after it by `solar.studioKeyFollow` (the fill, rim and dome stay where they
 * are authored). Quantised to `solar.studioKeyStep` degrees so the environment map is re-baked rarely.
 */
export function studioKeyElevation(sunDir: THREE.Vector3, content: Content): number {
  const studio = content.environment.studio;
  const key = studio.lights.find((l) => l.id === 'key') ?? studio.lights[0];
  const authored = key?.elevationDeg ?? 0;
  const solar = content.environment.solar;
  if (!solar || !solar.studioKeyFollow) return authored;
  const sunElevation = Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)) / DEG;
  const target = authored + Math.max(0, sunElevation - authored) * solar.studioKeyFollow;
  return Math.min(89, authored + Math.round((target - authored) / solar.studioKeyStep) * solar.studioKeyStep);
}

export class LightRig {
  readonly sun = new THREE.DirectionalLight(0xffffff, 2.5);
  readonly fill = new THREE.DirectionalLight(0xffffff, 0.4);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly group = new THREE.Group();
  readonly center = new THREE.Vector3();
  private extent = 6;
  private readonly keyDir = new THREE.Vector3();
  private readonly cachedShadowDir = new THREE.Vector3();
  private shadowTime = -Infinity;
  private lastCasterTime = -Infinity;
  private shadowBase = 6;
  state!: LightState;

  constructor() {
    this.group.name = 'lights';
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.layers.enable(SHADOW_ONLY_LAYER); // lighter shadow-only casters (see visual.ts) are drawn by this camera alone
    this.group.add(this.sun, this.sun.target, this.fill, this.fill.target, this.hemi);
  }

  configure(content: Content, center: THREE.Vector3, radius: number, shadows: { enabled: boolean; mapSize: number }): void {
    const sh = content.environment.shadows;
    this.shadowBase = sh.extent * 0.5;
    this.center.copy(center);
    this.extent = Math.max(sh.extent * 0.5, radius + 0.6);
    const cam = this.sun.shadow.camera;
    cam.left = -this.extent;
    cam.right = this.extent;
    cam.top = this.extent;
    cam.bottom = -this.extent;
    cam.near = 0.5;
    cam.far = 40;
    cam.updateProjectionMatrix();
    this.sun.shadow.bias = sh.bias;
    this.sun.shadow.normalBias = sh.normalBias;
    this.sun.shadow.radius = sh.radius;
    this.sun.castShadow = shadows.enabled;
    this.sun.shadow.needsUpdate = true;
    if (this.sun.shadow.mapSize.x !== shadows.mapSize) {
      this.sun.shadow.mapSize.set(shadows.mapSize, shadows.mapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    const f = content.environment.fill;
    this.fill.position.copy(dirFromAzEl(f.azimuth, f.elevation)).multiplyScalar(15).add(center);
    this.fill.target.position.copy(center);
  }

  /**
   * Adaptive local shadow focus (Bible 16 §6.5): keep the same shadow map/tier but centre its orthographic extent
   * on the view the player is actually looking at, so a 6×6 world gets crisp habitat/close-up shadows instead of one
   * low-resolution 36-tile shadow map. World overview disables casters in the adaptive runtime instead.
   */
  setShadowFocus(center: THREE.Vector3, radius: number): void {
    this.center.set(center.x, center.y, center.z);
    this.extent = Math.max(this.shadowBase, radius + 0.6);
    const cam = this.sun.shadow.camera;
    cam.left = -this.extent;
    cam.right = this.extent;
    cam.top = this.extent;
    cam.bottom = -this.extent;
    cam.near = 0.5;
    cam.far = 40;
    cam.updateProjectionMatrix();
    this.sun.shadow.needsUpdate = true;
    this.sun.position.copy(this.keyDir).multiplyScalar(16).add(this.center);
    this.sun.target.position.copy(this.center);
  }

  /**
   * The directional shadow camera looks along the light with an up vector. Only with the sun within a fraction of a
   * degree of the zenith is the default +Y up parallel to the view (lookAt degenerates); use north there. The
   * artistic arc never reaches it, so the shadow map's axes never flip during a normal day.
   */
  /** World → the body that owns the directional light now (the sun by day, the moon by night). */
  get keyDirection(): THREE.Vector3 {
    return this.keyDir;
  }

  private orientShadowCamera(): void {
    const up = this.sun.shadow.camera.up;
    if (Math.abs(this.keyDir.y) > 0.9999) up.set(0, 0, -1); // within ~0.8° of the zenith only
    else up.set(0, 1, 0);
  }

  prepareShadow(now: number, casterTime: number, config: SolarConfigT | undefined): void {
    const shadow = this.sun.shadow;
    shadow.autoUpdate = !config;
    if (!config || !this.sun.castShadow) return;
    const moved = this.cachedShadowDir.dot(this.keyDir) < Math.cos(config.shadowChangeDegrees * DEG);
    const castersAdvanced = casterTime !== this.lastCasterTime;
    if (!shadow.needsUpdate && !moved && (!castersAdvanced || now - this.shadowTime < config.shadowIntervalMs)) return;
    shadow.needsUpdate = true;
    this.cachedShadowDir.copy(this.keyDir);
    this.shadowTime = now;
    this.lastCasterTime = casterTime;
  }

  apply(state: LightState, content: Content, lib: MaterialLibrary, scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    this.state = state;
    // One directional light and one shadow map, owned by whichever body is above the horizon (CelestialState.active).
    const solar = state.solar;
    const moon = solar?.active === 'moon' ? solar.moon : undefined;
    this.keyDir.copy(moon?.direction ?? state.sunDir);
    this.sun.color.copy(moon?.color ?? state.sunColor);
    this.sun.intensity = moon ? moon.intensity : state.sunIntensity;
    this.sun.shadow.intensity = moon ? state.shadowIntensity * moon.visibility : state.shadowIntensity;
    this.sun.position.copy(this.keyDir).multiplyScalar(16).add(this.center);
    this.sun.target.position.copy(this.center);
    this.hemi.color.copy(state.hemiSky);
    this.hemi.groundColor.copy(state.hemiGround);
    this.hemi.intensity = state.hemiIntensity;
    const f = content.environment.fill;
    this.fill.color.copy(lib.color(f.color));
    this.fill.intensity = f.intensity * (1 - state.night * 0.5);
    scene.environmentIntensity = state.envIntensity;
    // turn the studio so its key softbox sits on the active body's side: the soft highlight follows the shadow
    // (its elevation follows a high sun or moon by re-baking the key alone; see studioKeyElevation)
    const config = content.environment.solar;
    if (content.environment.studio.enabled) {
      scene.environmentRotation.y = solar && config ? studioYaw(solar, config) : Math.atan2(state.sunDir.x, state.sunDir.z);
    }
    if (solar) solar.ambient = state.hemiIntensity;
    this.orientShadowCamera();
    renderer.toneMappingExposure = state.exposure;
    lib.setNight(state.night);
  }
}
