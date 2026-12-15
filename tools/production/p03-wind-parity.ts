/**
 * P03 wind parity probe. Page-side module: renders `pbWindSample` (GLSL) into a float render target over an xz grid, reads
 * it back once, and compares every texel with the CPU `WindField.sample`. Evidence tool only, never part of the runtime.
 *
 *   const m = await import('/tools/production/p03-wind-parity.ts'); const r = m.windParity(window.pb.world);
 *
 * Returns { max error per channel, overall max, samples, pass } with tolerance 1e-3 (LEAD-PLAN A / parity probe).
 */
import * as THREE from 'three';
import { makeWindSample } from '../../src/core/wind.ts';
import type { WindField } from '../../src/core/wind.ts';
import { WIND_CHUNK, WIND_UNIFORMS } from '../../src/render/windChunk.ts';

interface ProbeWorld {
  readonly renderer: THREE.WebGLRenderer;
  readonly wind: WindField;
}

export interface WindParityResult {
  samples: number;
  maxError: { driftX: number; driftZ: number; gust: number; turb: number };
  max: number;
  tolerance: number;
  pass: boolean;
}

export function windParity(world: ProbeWorld, grid = 64, x0 = -4, z0 = -4, span = 12, tolerance = 1e-3): WindParityResult {
  const { renderer, wind } = world;
  const v = wind.values;
  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector4(v.dirX, v.dirZ, v.base, v.gustAmp) },
    uWindField: { value: new THREE.Vector4(v.invLambda, v.frontPhase, v.turbAmp, v.turbFreq) },
    uWindTurb: { value: new THREE.Vector4(v.turbPhase1, v.turbPhase2, v.envelope, v.edge) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime;
      ${WIND_UNIFORMS}
      ${WIND_CHUNK}
      void main() {
        vec2 xz = vec2(${x0.toFixed(6)}, ${z0.toFixed(6)}) + (gl_FragCoord.xy - 0.5) * ${(span / (grid - 1)).toFixed(8)};
        gl_FragColor = pbWindSample(xz);
      }`,
  });
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(tri, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const cam = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(grid, grid, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.NearestFilter;
  const prev = renderer.getRenderTarget();
  const out = new Float32Array(grid * grid * 4);
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  renderer.readRenderTargetPixels(rt, 0, 0, grid, grid, out);
  renderer.setRenderTarget(prev);

  const s = makeWindSample();
  const err = { driftX: 0, driftZ: 0, gust: 0, turb: 0 };
  const step = span / (grid - 1);
  for (let j = 0; j < grid; j++) {
    for (let i = 0; i < grid; i++) {
      wind.sample(x0 + i * step, z0 + j * step, s);
      const k = (j * grid + i) * 4;
      err.driftX = Math.max(err.driftX, Math.abs(out[k] - s.x));
      err.driftZ = Math.max(err.driftZ, Math.abs(out[k + 1] - s.z));
      err.gust = Math.max(err.gust, Math.abs(out[k + 2] - s.gust));
      err.turb = Math.max(err.turb, Math.abs(out[k + 3] - s.turb));
    }
  }
  rt.dispose();
  tri.dispose();
  material.dispose();
  const max = Math.max(err.driftX, err.driftZ, err.gust, err.turb);
  return { samples: grid * grid, maxError: err, max, tolerance, pass: max <= tolerance };
}
