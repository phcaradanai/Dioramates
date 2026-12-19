/**
 * Scene diagnostics: where the triangles and draw calls go.
 *
 * Counted from the buffers, not measured: for every visible mesh, `triangles` = indexed or not, times the instance count
 * for an InstancedMesh. A mesh that casts a shadow is counted a second time under `shadowTriangles` (the shadow pass draws
 * it again), and a skinned/instanced mesh is one draw call either way. The numbers explain the totals that
 * `renderer.info` reports, so the first thing to look at before trimming anything.
 *
 * Pure and renderer-free (it only reads THREE objects), so a test can pin the arithmetic.
 */
import { SHADOW_ONLY_LAYER } from './layers.ts';
import * as THREE from 'three';

export interface DiagnosticsGroup {
  label: string;
  meshes: number;
  /** instances of InstancedMeshes in this group (0 when none) */
  instances: number;
  triangles: number;
  /** triangles drawn again in the shadow pass (casters only) */
  shadowTriangles: number;
  /** draw calls of the main pass (one per mesh, one per instanced mesh) */
  drawCalls: number;
}

export interface SceneDiagnostics {
  groups: DiagnosticsGroup[];
  total: { triangles: number; shadowTriangles: number; drawCalls: number; meshes: number };
}

const SHADOW_ONLY_MASK = 1 << SHADOW_ONLY_LAYER;

export function trianglesOf(geometry: THREE.BufferGeometry): number {
  const index = geometry.index;
  const count = index ? index.count : geometry.attributes.position ? geometry.attributes.position.count : 0;
  return Math.floor(count / 3);
}

function visibleInHierarchy(o: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p && p !== stopAt.parent; p = p.parent) if (!p.visible) return false;
  return true;
}

/**
 * `groups` maps each top-level object to a label; a mesh belongs to the first listed group that contains it, anything
 * else is counted under `other`. `castsShadows` is false for tiers that have shadows off.
 */
export function sceneDiagnostics(root: THREE.Object3D, groups: [THREE.Object3D, string][], castsShadows = true): SceneDiagnostics {
  const rows = new Map<string, DiagnosticsGroup>();
  const row = (label: string): DiagnosticsGroup => {
    let r = rows.get(label);
    if (!r) rows.set(label, (r = { label, meshes: 0, instances: 0, triangles: 0, shadowTriangles: 0, drawCalls: 0 }));
    return r;
  };
  for (const [, label] of groups) row(label); // keep the caller's order, even for groups that are empty right now
  const owner = new Map<THREE.Object3D, string>();
  for (const [g, label] of groups) g.traverse((o) => { if (!owner.has(o)) owner.set(o, label); });

  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    if (!visibleInHierarchy(o, root)) return;
    const instanced = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 0;
    const tris = trianglesOf(m.geometry) * (instanced || 1);
    const r = row(owner.get(o) ?? 'other');
    if (m.layers.mask === SHADOW_ONLY_MASK) { // drawn only by the sun's shadow camera: shadow cost, no main-pass cost
      if (castsShadows && m.castShadow) r.shadowTriangles += tris;
      return;
    }
    r.meshes++;
    r.instances += instanced;
    r.triangles += tris;
    r.drawCalls += Array.isArray(m.material) ? m.material.length : 1;
    if (castsShadows && m.castShadow) r.shadowTriangles += tris;
  });
  const list = [...rows.values()].filter((r) => r.meshes > 0 || groups.some(([, l]) => l === r.label));
  const total = list.reduce(
    (t, r) => ({ triangles: t.triangles + r.triangles, shadowTriangles: t.shadowTriangles + r.shadowTriangles, drawCalls: t.drawCalls + r.drawCalls, meshes: t.meshes + r.meshes }),
    { triangles: 0, shadowTriangles: 0, drawCalls: 0, meshes: 0 },
  );
  return { groups: list, total };
}
