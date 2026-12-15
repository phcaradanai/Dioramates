import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyOpal, applySatin } from '../src/render/celestipOptics.ts';
import { modelFreeze } from '../reports/art-production/pipkin-q4-approval-registry.json';

describe('Pipkin Q4 optical review', () => {
  it('keeps the human-approved models and textures byte-identical', () => {
    for (const [path, hash] of Object.entries(modelFreeze.sha256)) {
      expect(createHash('sha256').update(readFileSync(path)).digest('hex'), path).toBe(hash);
    }
    expect(Object.keys(modelFreeze.sha256).filter(k => k.endsWith('.blend'))).toHaveLength(9);
  });

  function compile(mat: THREE.MeshPhysicalMaterial) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
    const shader = { vertexShader, fragmentShader, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  }

  it('preserves the input buffers and attaches the exit calculation to the physical transmission pass', () => {
    const g = new THREE.OctahedronGeometry();
    const original = g.getAttribute('position').array.slice();
    const mat = new THREE.MeshPhysicalMaterial();
    applyOpal(g, mat);
    const shader = compile(mat);
    expect(g.getAttribute('position').array).toEqual(original);
    expect(shader.vertexShader).toContain('opalTint = color_1.rgb');
    expect(shader.fragmentShader).toContain('material.thickness = max(0.001, depth)');
    expect(shader.fragmentShader).toContain('getIBLVolumeRefraction(');
    expect(shader.fragmentShader).toContain('getIBLRadiance(-reflected');
    expect(shader.uniforms.opalCuts.value).toHaveLength(28);
    expect(shader.fragmentShader).toContain('transformDirectionByInverseViewMatrix(geometryViewDir');
  });

  it('keeps the original body maps and uses the paint for reflection only', () => {
    const map = new THREE.Texture(), roughnessMap = new THREE.Texture();
    const mat = new THREE.MeshPhysicalMaterial({ map, roughnessMap });
    applySatin(mat);
    const { fragmentShader } = compile(mat);
    expect(mat.map).toBe(map);
    expect(mat.roughnessMap).toBe(roughnessMap);
    expect(fragmentShader).toContain('float pearl = max(gold,petal)');
    expect(fragmentShader).toContain('softbox * nacre');
  });
});
