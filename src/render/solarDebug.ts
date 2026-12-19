/**
 * Developer-only celestial verification (Bible 07, the shared sun and moon orbit). Never part of normal play: the group and the side camera
 * exist only while `PocketWorld.setSolarDebug` is on (Studio / QA console). Every reported direction is read back from
 * the live object that uses it (the light's world transform, the shadow camera, the shadow matrix the atmosphere pass
 * last sampled), never recomputed from the solar state, so a disagreement between systems shows up as an angle.
 */
import * as THREE from 'three';

const DEG = 180 / Math.PI;
type V3 = [number, number, number];
const v3 = (v: THREE.Vector3): V3 => [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
const angle = (a: THREE.Vector3, b: THREE.Vector3) => +(a.angleTo(b) * DEG).toFixed(3);

export interface SolarDebugOptions {
  /** Render from a horizontal camera south of the habitat looking north (east on the right). */
  sideView?: boolean;
  /** Draw the shared orbit, the sun and moon markers, the incoming-light arrow and the atmosphere volumes. */
  marker?: boolean;
}

export interface SolarDebugReport {
  hour: number;
  azimuth: number;
  elevation: number;
  /** World → sun, the authoritative CelestialState value. */
  sunDirection: V3;
  /** World → moon: the same orbit, exactly opposite. */
  moonDirection: V3;
  moonAzimuth: number;
  moonElevation: number;
  /** Degrees between the moon and the point opposite the sun (0 = exactly opposite). */
  oppositionError: number;
  /** Body that owns the directional light, its shadow and the scattering pass. */
  activeSource: 'sun' | 'moon' | 'none';
  /** World → the active body. */
  activeDirection: V3;
  /** Active body → world, the direction its light travels. */
  incomingDirection: V3;
  /** The shared directional light as rendered: intensity and linear colour. */
  lightIntensity: number;
  lightColor: V3;
  sunIntensity: number;
  moonIntensity: number;
  /** Strongest volume intensity the atmosphere pass computed last frame, before its visibility floor. */
  scatteringIntensity: number;
  /** Whether the pass drew at all last frame (false while every volume sits below the visibility floor). */
  scatteringDrawn: boolean;
  /** Image-based studio yaw (degrees): follows the active body's side, sweeping across twilight. */
  studioYaw: number;
  lightPosition: V3;
  lightTarget: V3;
  /** Toward the sun, read back from the directional light's world position minus its target. */
  lightDirection: V3;
  /** Toward the sun, read back from the shadow camera's world forward (negated). */
  shadowCameraDirection: V3;
  /** Toward the sun, recovered from the shadow matrix last given to the atmosphere pass (its own world direction). */
  atmosphereDirection: V3 | null;
  /** Where a ground shadow points (horizontal, away from the active body) and its length per metre of caster height. */
  shadowGroundDirection: V3;
  shadowLengthPerMetre: number;
  /** Degrees between the active body's authoritative direction and each consumer. */
  disagreement: { light: number; shadowCamera: number; atmosphere: number | null };
  volumes: { min: V3; max: V3 }[];
}

/** The world-space direction toward the light encoded by a directional shadow matrix (the ray along which uv is fixed). */
export function directionFromShadowMatrix(matrix: THREE.Matrix4, out = new THREE.Vector3()): THREE.Vector3 {
  const e = matrix.elements; // column-major
  const row0 = new THREE.Vector3(e[0], e[4], e[8]);
  const row1 = new THREE.Vector3(e[1], e[5], e[9]);
  const row2 = new THREE.Vector3(e[2], e[6], e[10]);
  out.crossVectors(row0, row1).normalize();
  // Shadow depth grows away from the light, so the direction toward the light lowers depth.
  if (out.dot(row2) > 0) out.negate();
  return out;
}

export class SolarDebug {
  readonly group = new THREE.Group();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  options: SolarDebugOptions = {};
  private readonly arc: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly horizon: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly marker = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 12), new THREE.MeshBasicMaterial({ color: 0xffd24a, toneMapped: false }));
  private readonly moonMarker = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 12), new THREE.MeshBasicMaterial({ color: 0xc8d4ff, toneMapped: false }));
  private readonly arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1, 0xff7a1a, 0.45, 0.24);
  private readonly boxes = new THREE.Group();
  private readonly center = new THREE.Vector3();
  private radius = 4;

  constructor() {
    this.group.name = 'solar-debug (developer only)';
    const line = (loop: boolean, color: number) => {
      const geometry = new THREE.BufferGeometry();
      const material = new THREE.LineBasicMaterial({ color, toneMapped: false, depthTest: false });
      return loop ? new THREE.LineLoop(geometry, material) : new THREE.Line(geometry, material);
    };
    this.arc = line(true, 0xffc23a) as THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    this.horizon = line(true, 0x6aa0ff) as THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
    this.marker.renderOrder = this.moonMarker.renderOrder = this.arc.renderOrder = this.horizon.renderOrder = 10;
    (this.marker.material as THREE.MeshBasicMaterial).depthTest = false;
    (this.moonMarker.material as THREE.MeshBasicMaterial).depthTest = false;
    this.group.add(this.arc, this.horizon, this.marker, this.moonMarker, this.arrow, this.boxes);
    this.group.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  }

  /** Rebuild the shared orbit (24 h of the sun's path, which the moon also follows half a day apart) and the volumes. */
  build(center: THREE.Vector3, radius: number, sample: (hour: number) => THREE.Vector3, volumes: readonly THREE.Box3[]): void {
    this.center.copy(center);
    this.radius = Math.max(3.5, radius * 1.35);
    const pts: THREE.Vector3[] = [];
    // the whole loop: above the horizon it carries the sun by day and the moon by night
    for (let i = 0; i < 288; i++) pts.push(sample(i / 12).clone().multiplyScalar(this.radius).add(center));
    this.arc.geometry.setFromPoints(pts);
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      ring.push(new THREE.Vector3(Math.cos(a) * this.radius, 0, Math.sin(a) * this.radius).add(center));
    }
    this.horizon.geometry.setFromPoints(ring);
    for (const child of [...this.boxes.children]) {
      child.removeFromParent();
      (child as THREE.Box3Helper).geometry.dispose();
      ((child as THREE.Box3Helper).material as THREE.Material).dispose();
    }
    for (const box of volumes) this.boxes.add(new THREE.Box3Helper(box.clone(), 0x58e0c0));
    // Side view: south of the habitat looking north, so east (+X) is on the right and the arc reads left to right.
    const span = this.radius * 1.25;
    Object.assign(this.camera, { left: -span, right: span, top: span * 1.15, bottom: -span * 1.15 });
    this.camera.position.set(center.x, center.y + 0.001, center.z + this.radius * 4);
    this.camera.lookAt(center);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  /** Aspect follows the canvas. */
  setAspect(aspect: number): void {
    const half = (this.camera.top - this.camera.bottom) * aspect / 2;
    this.camera.left = -half;
    this.camera.right = half;
    this.camera.updateProjectionMatrix();
  }

  /** Both markers always show (below the horizon too, so opposition stays visible); the arrow is the active light. */
  update(sunDirection: THREE.Vector3, moonDirection: THREE.Vector3, activeDirection: THREE.Vector3 | null): void {
    this.marker.position.copy(sunDirection).multiplyScalar(this.radius).add(this.center);
    this.moonMarker.position.copy(moonDirection).multiplyScalar(this.radius).add(this.center);
    const length = this.radius * 0.8;
    this.arrow.visible = !!activeDirection;
    if (!activeDirection) return;
    this.arrow.position.copy(activeDirection).multiplyScalar(this.radius * 0.95).add(this.center);
    this.arrow.setDirection(activeDirection.clone().negate());
    this.arrow.setLength(length, 0.45, 0.24);
    this.arrow.setColor(activeDirection === moonDirection ? 0x8fb0ff : 0xff7a1a);
  }

  report(input: {
    hour: number; azimuth: number; elevation: number; sunDirection: THREE.Vector3;
    moonDirection: THREE.Vector3; moonAzimuth: number; moonElevation: number; active: 'sun' | 'moon' | 'none';
    sunIntensity: number; moonIntensity: number; scatteringIntensity: number; scatteringDrawn: boolean; studioYaw: number;
    light: THREE.DirectionalLight; atmosphereMatrix: THREE.Matrix4 | null; volumes: readonly THREE.Box3[];
  }): SolarDebugReport {
    const { light } = input;
    light.updateMatrixWorld(true);
    light.target.updateMatrixWorld(true);
    const position = new THREE.Vector3().setFromMatrixPosition(light.matrixWorld);
    const target = new THREE.Vector3().setFromMatrixPosition(light.target.matrixWorld);
    const lightDir = position.clone().sub(target).normalize();
    const shadowCamera = light.shadow.camera;
    shadowCamera.updateMatrixWorld(true);
    const shadowDir = shadowCamera.getWorldDirection(new THREE.Vector3()).negate();
    const atmosphere = input.atmosphereMatrix && input.atmosphereMatrix.determinant() !== 0
      ? directionFromShadowMatrix(input.atmosphereMatrix) : null;
    const sun = input.sunDirection.clone().normalize();
    const moon = input.moonDirection.clone().normalize();
    const active = (input.active === 'moon' ? moon : sun).clone();
    const incoming = active.clone().negate();
    const ground = new THREE.Vector3(incoming.x, 0, incoming.z);
    const flat = ground.length();
    if (flat > 1e-6) ground.divideScalar(flat);
    return {
      hour: +input.hour.toFixed(3),
      azimuth: +input.azimuth.toFixed(2),
      elevation: +input.elevation.toFixed(2),
      sunDirection: v3(sun),
      moonDirection: v3(moon),
      moonAzimuth: +input.moonAzimuth.toFixed(2),
      moonElevation: +input.moonElevation.toFixed(2),
      oppositionError: angle(moon, sun.clone().negate()),
      activeSource: input.active,
      activeDirection: v3(active),
      incomingDirection: v3(incoming),
      lightIntensity: +light.intensity.toFixed(4),
      lightColor: [+light.color.r.toFixed(4), +light.color.g.toFixed(4), +light.color.b.toFixed(4)],
      sunIntensity: +input.sunIntensity.toFixed(4),
      moonIntensity: +input.moonIntensity.toFixed(4),
      scatteringIntensity: +input.scatteringIntensity.toFixed(5),
      scatteringDrawn: input.scatteringDrawn,
      studioYaw: +((input.studioYaw * DEG) % 360).toFixed(2),
      lightPosition: v3(position),
      lightTarget: v3(target),
      lightDirection: v3(lightDir),
      shadowCameraDirection: v3(shadowDir),
      atmosphereDirection: atmosphere ? v3(atmosphere) : null,
      shadowGroundDirection: v3(ground),
      shadowLengthPerMetre: active.y > 0.001 ? +(flat / active.y).toFixed(4) : Infinity,
      disagreement: { light: angle(active, lightDir), shadowCamera: angle(active, shadowDir), atmosphere: atmosphere ? angle(active, atmosphere) : null },
      volumes: input.volumes.map((b) => ({ min: v3(b.min), max: v3(b.max) })),
    };
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
