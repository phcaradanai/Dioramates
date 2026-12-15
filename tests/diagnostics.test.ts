/**
 * Scene diagnostics (src/render/diagnostics.ts): the triangle and draw-call attribution the Studio's Performance panel shows.
 * It is arithmetic over buffers, so the tests pin the arithmetic: indexed/non-indexed, instances, shadow casters, visibility.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { sceneDiagnostics, trianglesOf } from '../src/render/diagnostics.ts';

const box = () => new THREE.BoxGeometry(1, 1, 1); // 6 faces x 2 = 12 triangles, indexed
const mat = () => new THREE.MeshBasicMaterial();

function scene() {
  const root = new THREE.Scene();
  const terrain = new THREE.Group();
  const scatter = new THREE.Group();
  root.add(terrain, scatter);
  const cap = new THREE.Mesh(box(), mat());
  cap.castShadow = true;
  terrain.add(cap);
  const grass = new THREE.InstancedMesh(box(), mat(), 10);
  scatter.add(grass);
  return { root, terrain, scatter, cap, grass };
}

describe('trianglesOf', () => {
  it('counts indexed and non-indexed geometry the same way', () => {
    expect(trianglesOf(box())).toBe(12);
    expect(trianglesOf(box().toNonIndexed())).toBe(12);
    expect(trianglesOf(new THREE.BufferGeometry())).toBe(0);
  });
});

describe('sceneDiagnostics', () => {
  const groups = (s: ReturnType<typeof scene>): [THREE.Object3D, string][] => [[s.terrain, 'terrain'], [s.scatter, 'scatter']];

  it('multiplies an instanced mesh by its instance count and counts it as one draw call', () => {
    const s = scene();
    const d = sceneDiagnostics(s.root, groups(s));
    const scatter = d.groups.find((g) => g.label === 'scatter')!;
    expect(scatter.triangles).toBe(120);
    expect(scatter.instances).toBe(10);
    expect(scatter.drawCalls).toBe(1);
    expect(scatter.shadowTriangles).toBe(0); // grass does not cast
  });

  it('counts a shadow caster a second time under the shadow pass, and not at all when shadows are off', () => {
    const s = scene();
    expect(sceneDiagnostics(s.root, groups(s)).groups.find((g) => g.label === 'terrain')!.shadowTriangles).toBe(12);
    expect(sceneDiagnostics(s.root, groups(s), false).total.shadowTriangles).toBe(0);
  });

  it('leaves out anything hidden, including a mesh under a hidden group', () => {
    const s = scene();
    s.cap.visible = false;
    expect(sceneDiagnostics(s.root, groups(s)).groups.find((g) => g.label === 'terrain')!.triangles).toBe(0);
    s.cap.visible = true;
    s.scatter.visible = false;
    expect(sceneDiagnostics(s.root, groups(s)).groups.find((g) => g.label === 'scatter')!.triangles).toBe(0);
  });

  it('counts one draw call per material of a multi-material mesh, and files strays under "other"', () => {
    const s = scene();
    const multi = new THREE.Mesh(box(), [mat(), mat(), mat()]);
    s.root.add(multi); // not inside any named group
    const d = sceneDiagnostics(s.root, groups(s));
    const other = d.groups.find((g) => g.label === 'other')!;
    expect(other.drawCalls).toBe(3);
    expect(other.triangles).toBe(12);
  });

  it('keeps the caller\'s group order, shows an empty group, and totals add up', () => {
    const s = scene();
    s.root.add(new THREE.Group());
    const empty = new THREE.Group();
    s.root.add(empty);
    const d = sceneDiagnostics(s.root, [...groups(s), [empty, 'fx']]);
    expect(d.groups.map((g) => g.label)).toEqual(['terrain', 'scatter', 'fx']);
    expect(d.total.triangles).toBe(d.groups.reduce((t, g) => t + g.triangles, 0));
    expect(d.total.triangles).toBe(12 + 120);
    expect(d.total.meshes).toBe(2);
  });
});
