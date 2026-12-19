import { hasGardenLighting } from './gardenFixtures.ts';
/**
 * Wind you can feel (ADR 0065, technique visible-breeze): trees and bushes swing downwind, air streaks ride each gust,
 * friends lean, squint and react. Forest Glade only; every other habitat stays as it was.
 */
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { extendMeshShader } from '../src/render/impostor.ts';
import { WindStreaks, type StreakConfig } from '../src/render/windStreaks.ts';
import { loadContent } from './helpers.ts';

const cfg: StreakConfig = { count: 6, color: new THREE.Color(1, 1, 1), opacity: 0.6, width: 0.04, length: 0.35, curl: 0.22, height: [0.5, 1.6], travel: 4, life: 2.8 };
const bounds = new THREE.Box3(new THREE.Vector3(-1, -0.5, -1), new THREE.Vector3(5, 0.8, 5));
const cam = new THREE.OrthographicCamera();
cam.position.set(8, 8, 8);
cam.lookAt(2, 0, 2);
const onIsland = (x: number, z: number) => (x >= -1 && x <= 5 && z >= -1 && z <= 5 ? 0 : undefined);

describe('air streaks', () => {
  it('none in calm air, a flurry in a gust, always born over land', () => {
    const s = new WindStreaks();
    s.configure(cfg);
    for (let t = 0; t < 10; t += 1 / 60) s.update(t, 0.1, 1, 0, bounds, cam, onIsland);
    expect(s.mesh.visible).toBe(false);
    for (let t = 10; t < 14; t += 1 / 60) s.update(t, 1, 1, 0, bounds, cam, onIsland);
    expect(s.mesh.visible).toBe(true);
    const start = s.mesh.geometry.getAttribute('aStart').array as Float32Array;
    const birth = s.mesh.geometry.getAttribute('aBirth').array as Float32Array;
    let born = 0;
    for (let i = 0; i < 6; i++) if (birth[i] > 0) { born++; expect(onIsland(start[i * 4], start[i * 4 + 2])).toBe(0); }
    expect(born).toBeGreaterThanOrEqual(3);
    s.configure(null);
    expect((s.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount).toBe(0);
    expect((s.mesh.material as THREE.ShaderMaterial).depthWrite).toBe(false);
    s.dispose();
  });
});

describe('tree wind on reference meshes in source units', () => {
  it('measures height against the real object scale, not the unit conversion, and carries the habitat gain', () => {
    const shader = { uniforms: {}, vertexShader: '#include <common>\nvarying vec3 vPbWorld;\nvPbWorld = pbWorld.xyz;' } as unknown as THREE.WebGLProgramParametersWithUniforms;
    const recipe = { motion: { trunkBend: 0.35, branchSway: 0.6, crownStart: 0.38, rootHold: 0.12, flutter: 0.5 }, bake: { height: 3.4, metersPerSourceUnit: 4 } };
    extendMeshShader(shader, recipe as never, 10);
    const u = (shader.uniforms as Record<string, { value: THREE.Vector4 }>).uMeshWind.value;
    expect(u.x).toBe(10);
    expect(u.y).toBeCloseTo(0.25);
    expect(shader.vertexShader).toContain('length(modelMatrix[0].xyz) * uMeshWind.y');
  });
});

describe('content contract', () => {
  it('the glade and gardens have a breeze', () => {
    for (const f of fs.readdirSync('content/scenes').filter((n) => n.endsWith('.json'))) {
      const s = JSON.parse(fs.readFileSync(path.join('content/scenes', f), 'utf8'));
      expect(!!s.atmosphere?.breeze, f).toBe(hasGardenLighting(f));
    }
  });
  it('friends brace against a gust (a sleeping one sleeps through it)', () => {
    const c = loadContent();
    const r = c.behavior.reactions.brace_gust;
    expect(r.trigger?.stimuli).toEqual(['gust']);
    expect(r.steps[0]).toMatchObject({ do: 'face', target: 'stimulus' });
    const b = c.scene.atmosphere?.breeze;
    expect(b?.trees?.gain).toBeGreaterThan(1);
    expect(b?.creatures?.squint).toBeLessThanOrEqual(1);
  });
});
