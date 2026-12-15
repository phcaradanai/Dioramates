/**
 * Miniature-studio image-based light (Bible 07, Technique Library: lighting-shadows-ao).
 *
 * Replaces three's RoomEnvironment, whose hard-edged emissive boxes print rectangular highlights on glossy
 * surfaces. This one is a soft photographer's studio: a gradient dome (cool top, warm horizon, bounce-coloured floor)
 * and a few softboxes whose edges fall off smoothly (`softFalloff`), so a rounded vinyl surface gets one broad, soft
 * highlight instead of a window. Everything comes from `environment.studio`; the key softbox sits at azimuth 0 and the
 * whole map is rotated to the sun's azimuth each frame (LightRig.apply), so the highlight follows the shadow.
 */
import * as THREE from 'three';
import type { EnvironmentDefT } from '../core/schema.ts';

export type StudioDef = EnvironmentDefT['studio'];

/** 1 at the centre, 0 at and beyond the edge; `softness` 0 = a hard-edged disc, 1 = a Gaussian-like glow. Pure. */
export function softFalloff(r: number, softness: number): number {
  const x = Math.min(1, Math.max(0, r));
  if (x >= 1) return 0;
  const s = Math.min(1, Math.max(0, softness));
  // blend between a flat disc with a short rolled-off rim and a smooth bell
  const bell = Math.exp(-4.5 * x * x) * (1 - x * x);
  const flat = 1 - Math.pow(x, 8);
  return flat * (1 - s) + bell * s;
}

/** Direction (unit) for an azimuth measured from +Z toward +X, and an elevation above the horizon. Pure. */
export function studioDir(azimuthDeg: number, elevationDeg: number, out = new THREE.Vector3()): THREE.Vector3 {
  const az = (azimuthDeg * Math.PI) / 180, el = (elevationDeg * Math.PI) / 180;
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

function falloffTexture(softness: number, size = 64): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2;
      const k = (y * size + x) * 4;
      data[k] = data[k + 1] = data[k + 2] = 255;
      data[k + 3] = Math.round(softFalloff(r, softness) * 255);
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.needsUpdate = true;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** The scene PMREMGenerator turns into the environment map. Radiance above 1 is intended (HDR softboxes). */
export function studioEnvScene(def: StudioDef): THREE.Scene {
  const scene = new THREE.Scene();
  const sky = def.sky;
  const top = new THREE.Color(sky.top).multiplyScalar(sky.topIntensity);
  const mid = new THREE.Color(sky.horizon).multiplyScalar(sky.horizonIntensity);
  const low = new THREE.Color(sky.ground).multiplyScalar(sky.groundIntensity);

  const domeGeo = new THREE.SphereGeometry(30, 32, 18);
  const pos = domeGeo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 30;
    if (y >= 0) c.copy(mid).lerp(top, THREE.MathUtils.smoothstep(Math.pow(y, 0.8), 0, 1));
    else c.copy(mid).lerp(low, THREE.MathUtils.smoothstep(-y, 0, 0.5));
    col.set([c.r, c.g, c.b], i * 3);
  }
  domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false }));
  dome.name = 'studio-dome';
  scene.add(dome);

  for (const l of def.lights) {
    const mat = new THREE.MeshBasicMaterial({
      map: falloffTexture(l.softness),
      color: new THREE.Color(l.color).multiplyScalar(l.intensity),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const box = new THREE.Mesh(new THREE.PlaneGeometry(l.size, l.size), mat);
    box.name = `studio-light:${l.id}`;
    box.position.copy(studioDir(l.azimuthDeg, l.elevationDeg)).multiplyScalar(10);
    box.lookAt(0, 0, 0);
    scene.add(box);
  }
  return scene;
}

/** Bake the studio into a PMREM environment texture. The caller owns (and disposes) the result. */
export function buildStudioEnvMap(renderer: THREE.WebGLRenderer, def: StudioDef): THREE.Texture {
  const scene = studioEnvScene(def);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, def.blur).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
  });
  return tex;
}
