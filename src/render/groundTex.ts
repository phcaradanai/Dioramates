/**
 * The baked ground light as a GPU texture (see src/core/ground.ts for what is in it and why).
 *
 * One RGBA8 DataTexture over the diorama's footprint. Ground materials flagged `groundBake` multiply their
 * colour by a texel of it (`pbGroundMul` in the world shader); nothing here runs per frame. Rebuilt when tiles,
 * props, the contact-shadow settings or the ground settings change.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { bakeGround, type GroundBake, type GroundOccluder } from '../core/ground.ts';
import type { ResolvedTile } from '../core/tiles.ts';
import type { PropView } from './props.ts';
import { bakeTerrainShore } from './terrainFinish.ts';
import type { MaterialLibrary, WorldUniforms } from './materials.ts';

/** Props that cast the shade: everything standing on the ground (not lily pads and the like). */
export function groundOccluders(content: Content, props: PropView[]): GroundOccluder[] {
  const g = content.tiles.ground;
  const cs = content.environment.vfx.contactShadow;
  const out: GroundOccluder[] = [];
  for (const p of props) {
    // onWater (floating) and pond-bed placements cast no land contact shade or canopy footprint on the ground bake.
    const submerged = p.slot.fill.submerged ?? p.def.submerged ?? false;
    if (p.def.onWater || submerged) continue;
    const s = p.slot.scale;
    out.push({ x: p.slot.pos[0], z: p.slot.pos[2], r: p.def.footprint.radius * s * g.contact.radiusScale + g.contact.pad, strength: cs.opacity, soft: cs.softness });
    const h = p.def.height * s;
    if (h >= g.canopy.minHeight && g.canopy.opacity > 0) out.push({ x: p.slot.pos[0], z: p.slot.pos[2], r: h * g.canopy.radiusPerHeight, strength: g.canopy.opacity, soft: g.canopy.softness });
  }
  return out;
}

export class GroundLight {
  private tex: THREE.DataTexture;
  private neutral: THREE.DataTexture;
  /** the last bake (diagnostics, tests) */
  last: GroundBake | null = null;
  /** how long the last bake took (ms) */
  bakeMs = 0;

  private uniforms: WorldUniforms;

  constructor(uniforms: WorldUniforms) {
    this.uniforms = uniforms;
    this.neutral = GroundLight.makeTexture(new Uint8Array([128, 128, 128, 0]), 1, 1);
    this.tex = this.neutral;
    uniforms.uGround.value = this.neutral;
  }

  private static makeTexture(data: Uint8Array, w: number, h: number): THREE.DataTexture {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.NoColorSpace; // multipliers, not colours
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }

  build(content: Content, tiles: ResolvedTile[], props: PropView[], lib: MaterialLibrary): void {
    const g = content.tiles.ground;
    if (!g.enabled || !tiles.length) {
      this.useNeutral();
      return;
    }
    const half = content.standards.tile.size / 2;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const t of tiles) {
      x0 = Math.min(x0, t.origin[0] - half);
      x1 = Math.max(x1, t.origin[0] + half);
      z0 = Math.min(z0, t.origin[2] - half);
      z1 = Math.max(z1, t.origin[2] + half);
    }
    const t0 = performance.now();
    const shade = lib.color(g.contact.color);
    const bake = bakeGround({
      rect: { x0: x0 - g.margin, z0: z0 - g.margin, x1: x1 + g.margin, z1: z1 + g.margin },
      resolution: g.resolution,
      seed: content.scene.seed,
      tint: g.tint,
      shade: [shade.r, shade.g, shade.b],
      occluders: groundOccluders(content, props),
    });
    bakeTerrainShore(bake, content, tiles);
    this.bakeMs = performance.now() - t0;
    this.last = bake;
    const old = this.tex;
    this.tex = GroundLight.makeTexture(bake.data, bake.width, bake.height);
    this.uniforms.uGround.value = this.tex;
    this.uniforms.uGroundRect.value.set(bake.rect.x0, bake.rect.z0, 1 / (bake.rect.x1 - bake.rect.x0), 1 / (bake.rect.z1 - bake.rect.z0));
    if (old !== this.neutral) old.dispose();
  }

  private useNeutral(): void {
    this.last = null;
    const old = this.tex;
    this.tex = this.neutral;
    this.uniforms.uGround.value = this.neutral;
    this.uniforms.uGroundRect.value.set(0, 0, 1, 1);
    if (old !== this.neutral) old.dispose();
  }

  dispose(): void {
    if (this.tex !== this.neutral) this.tex.dispose();
    this.neutral.dispose();
  }
}
