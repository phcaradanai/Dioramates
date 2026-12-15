/**
 * Ambient occlusion that only sees real, solid geometry (Technique `ao-gbuffer-filter`).
 *
 * WHY THIS EXISTS. three's GTAOPass builds its depth + normal G-buffer by re-rendering the whole scene with
 * `scene.overrideMaterial = MeshNormalMaterial` and hides only Points and Lines first. Every other visible Mesh
 * is therefore drawn as an opaque solid *with its original vertex positions*. For meshes whose vertex shader
 * does something other than plain projection that is wrong:
 *   - the night halo is a 2×2 quad that the vertex shader turns into a camera-facing, `uSize`-scaled glow
 *     → in the G-buffer it became a solid 2 m × 2 m wall standing through the creature's body;
 *   - the sky backdrop is a clip-space quad → a 2 m wall at the world origin;
 *   - transparent glows, contact-shadow blobs and Studio overlays are not occluders at all.
 * AO then shaded the final frame as if those walls existed: a visible, straight-edged, glass-like rectangle
 * intersecting the creature (seen in the Studio's high tier, never in the desktop window, which has no AO pass).
 *
 * THE RULE. A mesh may enter the AO G-buffer only if it is a solid occluder: opaque, depth-writing and using a
 * standard (non-Shader) material. `userData.ao = 'skip' | 'caster'` overrides the rule in either direction.
 * Use `PbGTAOPass` instead of `GTAOPass`; `tests/ao.test.ts` fails if the stock pass is constructed anywhere else.
 */
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

export type AoRole = 'caster' | 'skip';

/** Mark an object as never part of the AO G-buffer (billboards, glows, overlays) or as always part of it. */
export function setAoRole(o: THREE.Object3D, role: AoRole): void {
  o.userData.ao = role;
}

function materialsOf(o: THREE.Mesh): THREE.Material[] {
  return Array.isArray(o.material) ? o.material : [o.material];
}

/** Why a mesh is kept out of the G-buffer, or null when it is a solid occluder. Pure: used by the pass, the audit and the tests. */
export function aoSkipReason(o: THREE.Object3D): string | null {
  const flag = o.userData?.ao as AoRole | undefined;
  if (flag === 'skip') return 'flagged userData.ao = skip';
  if (flag === 'caster') return null;
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh) return null;
  for (const m of materialsOf(mesh)) {
    if ((m as THREE.ShaderMaterial).isShaderMaterial) return 'custom vertex shader (billboard / clip-space quad)';
    if (m.transparent) return 'transparent (not an occluder)';
    if (m.depthWrite === false) return 'does not write depth (not an occluder)';
  }
  return null;
}

/** GTAOPass whose normal/depth pre-pass draws solid occluders only. */
export class PbGTAOPass extends GTAOPass {
  private pbHidden: THREE.Object3D[] = [];

  constructor(...args: ConstructorParameters<typeof GTAOPass>) {
    super(...args);
    // three keeps this hook private; if an upgrade renames it the fix would silently stop working, so fail loudly.
    const proto = GTAOPass.prototype as unknown as Record<string, unknown>;
    if (typeof proto._overrideVisibility !== 'function' || typeof proto._restoreVisibility !== 'function') {
      throw new Error('three GTAOPass internals changed: update src/render/ao.ts');
    }
  }

  /** Called by GTAOPass.render() right before the override-material G-buffer render. */
  _overrideVisibility(): void {
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const line2 = (o as { isLine2?: boolean }).isLine2;
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || line2 || aoSkipReason(o)) {
        o.visible = false;
        this.pbHidden.push(o);
      }
    });
  }

  _restoreVisibility(): void {
    for (const o of this.pbHidden) o.visible = true;
    this.pbHidden.length = 0;
  }
}

/** Diagnostics: which visible meshes the AO pass keeps out of its G-buffer, with the reason. */
export function aoAudit(scene: THREE.Object3D): { solid: number; skipped: { name: string; why: string }[] } {
  let solid = 0;
  const skipped: { name: string; why: string }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !visibleInHierarchy(o)) return;
    const why = aoSkipReason(o);
    if (why) skipped.push({ name: o.name || m.geometry?.type || 'mesh', why });
    else solid++;
  });
  return { solid, skipped };
}

function visibleInHierarchy(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

export const AO_OUTPUT = GTAOPass.OUTPUT;
