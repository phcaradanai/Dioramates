/**
 * Lighting rig + time-of-day (Bible 07). All values come from environment.timeKeys and are
 * interpolated smoothly; the sun/moon azimuth stays in the camera's front-left quadrant so forms
 * always read with a lit left face, a soft shadow side and a cast shadow to the back-right.
 */
import * as THREE from 'three';
import type { Content, TimeKeyT } from '../core/schema.ts';
import { lerp, smoothstep } from '../core/rng.ts';
import type { MaterialLibrary } from './materials.ts';

export interface LightState {
  hour: number;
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

export class LightRig {
  readonly sun = new THREE.DirectionalLight(0xffffff, 2.5);
  readonly fill = new THREE.DirectionalLight(0xffffff, 0.4);
  readonly hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  readonly group = new THREE.Group();
  readonly center = new THREE.Vector3();
  private extent = 6;
  private shadowBase = 6;
  state!: LightState;

  constructor() {
    this.group.name = 'lights';
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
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
  }

  apply(state: LightState, content: Content, lib: MaterialLibrary, scene: THREE.Scene, renderer: THREE.WebGLRenderer): void {
    this.state = state;
    this.sun.color.copy(state.sunColor);
    this.sun.intensity = state.sunIntensity;
    this.sun.shadow.intensity = state.shadowIntensity;
    this.sun.position.copy(state.sunDir).multiplyScalar(16).add(this.center);
    this.sun.target.position.copy(this.center);
    this.hemi.color.copy(state.hemiSky);
    this.hemi.groundColor.copy(state.hemiGround);
    this.hemi.intensity = state.hemiIntensity;
    const f = content.environment.fill;
    this.fill.color.copy(lib.color(f.color));
    this.fill.intensity = f.intensity * (1 - state.night * 0.5);
    scene.environmentIntensity = state.envIntensity;
    // turn the studio so its key softbox sits where the sun is: the soft highlight follows the shadow
    if (content.environment.studio.enabled) scene.environmentRotation.y = Math.atan2(state.sunDir.x, state.sunDir.z);
    renderer.toneMappingExposure = state.exposure;
    lib.setNight(state.night);
  }
}
