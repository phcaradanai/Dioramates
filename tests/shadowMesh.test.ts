/** The lighter shadow derivative: same model for the sun's shadow, drawn by the shadow camera only, accounted as shadow cost. */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sceneDiagnostics } from '../src/render/diagnostics.ts';
import { SHADOW_ONLY_LAYER } from '../src/render/layers.ts';
import { loadContent } from './helpers.ts';

describe('shadowMesh content', () => {
  const content = loadContent();
  const withShadow = Object.entries(content.objects.objects).map(([id, o]) => ({ ...o, id })).filter((o) => o.visual?.shadowMesh);
  it('is set for the heavy fidelity trees and points at an existing, different, lighter file', () => {
    expect(withShadow.map((o) => o.id).sort()).toEqual(['hybrid_tree_v1', 'hybrid_tree_v2', 'hybrid_tree_v3', 'hybrid_tree_v4']);
    for (const o of withShadow) {
      const v = o.visual!;
      expect(v.shadowMesh).not.toBe(v.mesh);
      const lighter = path.join('public', v.shadowMesh!); const heavy = path.join('public', v.mesh);
      expect(fs.existsSync(lighter)).toBe(true);
      expect(fs.statSync(lighter).size).toBeLessThan(fs.statSync(heavy).size / 3);
      expect(v.representation).toBe('mesh'); // the derivative only replaces the shadow caster of the source-faithful mesh
    }
  });
});

describe('diagnostics for shadow-only casters', () => {
  it('counts them as shadow triangles, never as main-pass meshes or draw calls', () => {
    const root = new THREE.Group();
    const props = new THREE.Group();
    const heavy = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 3000 }, (_, i) => new THREE.Vector3(i, 0, 0))));
    const light = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 300 }, (_, i) => new THREE.Vector3(i, 0, 0))));
    heavy.castShadow = false;
    light.castShadow = true; light.layers.set(SHADOW_ONLY_LAYER);
    props.add(heavy, light); root.add(props);
    const d = sceneDiagnostics(root, [[props, 'props']]);
    const row = d.groups.find((g) => g.label === 'props')!;
    expect(row.meshes).toBe(1);
    expect(row.drawCalls).toBe(1);
    expect(row.triangles).toBe(1000);
    expect(row.shadowTriangles).toBe(100);
  });
});
