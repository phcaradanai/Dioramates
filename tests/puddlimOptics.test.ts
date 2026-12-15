import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyJellyCoreOptics, applyJellyWaterOptics, applyPearlNacreOptics } from '../src/render/puddlimOptics.ts';
import { modelFreeze } from '../reports/art-production/puddlim-q4-approval-registry.json';

describe('Puddlim Q4 freeze integrity & optical shaders', () => {
  it('keeps all 9 human-approved models, textures, and runtime GLBs byte-identical', () => {
    for (const [path, hash] of Object.entries(modelFreeze.sha256)) {
      expect(createHash('sha256').update(readFileSync(path)).digest('hex'), path).toBe(hash);
    }
    expect(Object.keys(modelFreeze.sha256).filter((k) => k.endsWith('.blend'))).toHaveLength(9);
    expect(Object.keys(modelFreeze.sha256).filter((k) => k.endsWith('.runtime.glb'))).toHaveLength(9);
  });

  function compile(mat: THREE.MeshPhysicalMaterial) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
    const shader = { vertexShader, fragmentShader, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  }

  it('compiles Pearlescent pearl and shell nacre optics onto physical materials', () => {
    for (const kind of ['pearl', 'shell'] as const) {
      const mat = new THREE.MeshPhysicalMaterial({ iridescence: 0.5 });
      applyPearlNacreOptics(mat, kind);
      const { fragmentShader } = compile(mat);
      expect(fragmentShader).toContain('evalIridescence(');
      expect(fragmentShader).toContain('material.iridescenceThickness');
      expect(fragmentShader).toContain('getIBLRadiance(geometryViewDir');
    }
  });

  it('compiles Jellydrop watery membrane and luminous core optics cleanly', () => {
    const outer = new THREE.MeshPhysicalMaterial({ transmission: 0.8, thickness: 0.032 });
    applyJellyWaterOptics(outer);
    const outerShader = compile(outer);
    expect(outerShader.fragmentShader).toContain('jMeniscus');
    expect(outerShader.fragmentShader).toContain('jEdge');

    const core = new THREE.MeshPhysicalMaterial();
    applyJellyCoreOptics(core);
    const coreShader = compile(core);
    expect(coreShader.fragmentShader).toContain('diffuseColor.rgb * 0.08');
  });
});
