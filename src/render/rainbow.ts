/**
 * The rainbow after a shower (ADR 0064): one half-ring standing behind the island, facing the camera, its feet sunk
 * behind the far edge so the island sits in front of it. Seven soft spectral bands from red (outside) to violet
 * (inside), faded at both feet and along its edges. Normal alpha blending: on the transparent desktop window it is a
 * soft, see-through rainbow; it writes no depth, and the island and tree draw over it.
 */
import * as THREE from 'three';

export class Rainbow {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.RingGeometry(0.86, 1, 96, 1, 0, Math.PI);
    this.material = new THREE.ShaderMaterial({
      uniforms: { uAmount: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vP;
        void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uAmount; varying vec2 vP;
        vec3 spectrum(float x) { // x: 0 inner (violet) .. 1 outer (red): a hue ramp, softened toward pastel
          float h = (1.0 - x) * 0.76;
          vec3 c = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
          return mix(c, vec3(1.0), 0.22);
        }
        void main() {
          float r = length(vP);
          float x = clamp((r - 0.86) / 0.14, 0.0, 1.0);
          float edge = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.8, x);
          float feet = smoothstep(0.0, 0.42, vP.y / r);
          float a = uAmount * edge * feet;
          if (a < 0.002) discard;
          gl_FragColor = vec4(spectrum(x), a);
        }`,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = 'rainbow';
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Stand it behind the island as seen from the camera; `amount` 0..1 is its visibility × authored opacity. */
  update(amount: number, bounds: THREE.Box3, camera: THREE.Camera, radius: number): void {
    this.material.uniforms.uAmount.value = amount;
    this.mesh.visible = amount > 0.002;
    if (!this.mesh.visible) return;
    const c = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    const away = new THREE.Vector3(c.x - camera.position.x, 0, c.z - camera.position.z);
    if (away.lengthSq() < 1e-6) away.set(0, 0, -1);
    away.normalize();
    const back = Math.hypot(size.x, size.z) * 0.5;
    this.mesh.position.set(c.x + away.x * back, bounds.min.y + size.y * 0.05, c.z + away.z * back);
    this.mesh.rotation.set(0, Math.atan2(-away.x, -away.z), 0);
    this.mesh.scale.setScalar(radius);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
