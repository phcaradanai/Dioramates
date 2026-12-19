/**
 * Creature portraits (V01): one real rig, posed at rest, rendered once by the shared WebGL renderer into a small
 * transparent PNG. No second renderer or GL context, no fabricated art; the same materials, the same light colours and
 * the same neutral tone map as the world, so a portrait looks like the creature on the diorama.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import type { Pose } from '../core/anim.ts';
import { createCreatureRig } from './creatureFactory.ts';
import type { CreatureMaterials } from './materials.ts';
import type { CoatPattern } from './coatPattern.ts';

export interface PortraitRequest {
  renderer: THREE.WebGLRenderer;
  content: Content;
  species: string;
  variant: string;
  skinVariant: string | null;
  /** the equipped look's coat pattern, when it has one */
  pattern?: CoatPattern;
  materials: (species: string, variant: string) => CreatureMaterials;
  blobMaterial: THREE.Material;
  environment: THREE.Texture | null;
  size: number;
  rest: Pose;
}

/** Khronos PBR Neutral, the operator three's NeutralToneMapping uses (the world renders with it). */
function neutral(c: [number, number, number]): [number, number, number] {
  const start = 0.8 - 0.04, desat = 0.15;
  const x = Math.min(c[0], c[1], c[2]);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  let r = c[0] - offset, g = c[1] - offset, b = c[2] - offset;
  const peak = Math.max(r, g, b);
  if (peak < start) return [r, g, b];
  const d = 1 - start;
  const np = 1 - (d * d) / (peak + d - start);
  const k = np / peak; r *= k; g *= k; b *= k;
  const gg = 1 - 1 / (desat * (peak - np) + 1);
  return [r + (np - r) * gg, g + (np - g) * gg, b + (np - b) * gg];
}
const oetf = (v: number): number => { const c = Math.min(1, Math.max(0, v)); return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; };

/** A posed rig, its light rig and camera, ready to draw; `draw()` renders once and `dispose()` always frees it. */
export interface PreparedPortrait {
  /** Start compiling the shaders exactly as `draw()` will use them (same render target, so same program variants). */
  compile(): Promise<void>;
  draw(): string | null;
  dispose(): void;
}

/** Build the rig/scene/camera for a portrait. Returns null when the creature has nothing to draw yet. */
export function preparePortrait(req: PortraitRequest): PreparedPortrait | null {
  const { renderer, size } = req;
  let rig: ReturnType<typeof createCreatureRig> | null = null;
  try {
    const mats = req.materials(req.species, req.skinVariant ?? req.variant);
    rig = createCreatureRig(req.species, req.content, mats, req.blobMaterial, req.pattern, req.skinVariant ? undefined : req.variant);
    rig.applyPose(req.rest, 0);
    rig.root.updateMatrixWorld(true);
    const box = rig.solidBounds(new THREE.Box3());
    if (box.isEmpty()) { rig.dispose(); return null; }
    const scene = new THREE.Scene();
    scene.environment = req.environment;
    scene.add(rig.root);
    scene.add(new THREE.HemisphereLight(0xfff4e6, 0xe9d6bd, 0.9));
    const key = new THREE.DirectionalLight(0xfff0d6, 1.6); key.position.set(1.6, 2.4, 2.2); scene.add(key);
    const center = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    const radius = Math.max(sz.x, sz.y, sz.z) * 0.62;
    const fov = 22;
    const cam = new THREE.PerspectiveCamera(fov, 1, 0.01, 50);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(fov / 2));
    // 3/4 view, a touch above the eyes, like the world camera: the face and the silhouette read together.
    cam.position.copy(center).addScaledVector(new THREE.Vector3(0.38, 0.22, 1).normalize(), dist);
    cam.lookAt(center.x, center.y + sz.y * 0.04, center.z);
    const ownedRig = rig;
    // One render target for compile and draw: three picks tone mapping / output colour space program variants from it.
    const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType, samples: 4, depthBuffer: true });
    const compile = async (): Promise<void> => {
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      let pending: Promise<unknown>;
      try { pending = renderer.compileAsync(scene, cam); } finally { renderer.setRenderTarget(prev); }
      await pending;
    };
    const draw = (): string | null => {
      const prevRT = renderer.getRenderTarget();
      const prevClear = renderer.getClearColor(new THREE.Color());
      const prevAlpha = renderer.getClearAlpha();
      try {
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, cam);
        const px = new Float32Array(size * size * 4);
        renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        const img = ctx.createImageData(size, size);
        let covered = 0;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const i = ((size - 1 - y) * size + x) * 4; // GL rows are bottom-up
            const o = (y * size + x) * 4;
            const a = px[i + 3]!;
            if (a < 0.004) { img.data[o + 3] = 0; continue; }
            if (a > 0.5) covered++;
            const lin = neutral([px[i]! / a, px[i + 1]! / a, px[i + 2]! / a]);
            img.data[o] = oetf(lin[0]) * 255; img.data[o + 1] = oetf(lin[1]) * 255; img.data[o + 2] = oetf(lin[2]) * 255;
            img.data[o + 3] = Math.min(1, a) * 255;
          }
        }
        // A creature whose sculpt or model is still loading draws as little more than its contact shadow: report "not yet"
        // (null, never cached) so the caller retries instead of freezing an empty frame.
        if (covered / (size * size) < 0.12) return null;
        ctx.putImageData(img, 0, 0);
        return canvas.toDataURL('image/png');
      } catch {
        return null;
      } finally {
        renderer.setRenderTarget(prevRT);
        renderer.setClearColor(prevClear, prevAlpha);
      }
    };
    return { compile, draw, dispose: () => { rt.dispose(); ownedRig.dispose(); } };
  } catch {
    rig?.dispose();
    return null;
  }
}

/** Synchronous portrait (evidence and tests): compiles on first use, so the first call can hitch. */
export function renderCreaturePortrait(req: PortraitRequest): string | null {
  const p = preparePortrait(req);
  if (!p) return null;
  try { return p.draw(); } finally { p.dispose(); }
}

/** Portrait without blocking the frame: shaders compile in parallel (compileAsync) before the one short draw. */
export async function renderCreaturePortraitAsync(req: PortraitRequest, beforeDraw?: () => void, afterDraw?: () => void): Promise<string | null> {
  const p = preparePortrait(req);
  if (!p) return null;
  try {
    try { await p.compile(); } catch { /* fall through: draw compiles synchronously */ }
    beforeDraw?.();
    try { return p.draw(); } finally { afterDraw?.(); }
  } finally {
    p.dispose();
  }
}
