import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { parseSection } from '../src/core/content.ts';
import { restPose } from '../src/core/anim.ts';
import { CurletRig } from '../src/render/creature.ts';
import { bladeGeo } from '../src/render/geometry.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { softFalloff, studioDir, studioEnvScene } from '../src/render/studioEnv.ts';
import { DIRS } from '../tools/content-io.ts';
import { fresh, loadContent } from './helpers.ts';

function rigOf(c = loadContent()) {
  const lib = new MaterialLibrary(c, createWorldUniforms());
  const rig = new CurletRig(c.creature, lib.creature(c.creature.species, c.creature.defaultVariant), createBlobMaterial(0.3, 0.5));
  rig.applyPose(restPose(c.animation), 0);
  rig.root.updateMatrixWorld(true);
  return rig;
}
const leafOf = (rig: CurletRig) => rig.root.getObjectByName('leaf') as THREE.Mesh | undefined;

describe('bladeGeo (the stem leaf)', () => {
  const g = bladeGeo(0.4, 0.2, 0.05, 0.3, 0.2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;

  it('grows from the origin along +Z, as long and as wide as asked', () => {
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    expect(bb.min.z).toBeCloseTo(0, 5);
    expect(bb.max.z).toBeCloseTo(0.4, 5);
    expect(bb.max.x - bb.min.x).toBeLessThanOrEqual(0.2 + 1e-6);
    expect(bb.max.x - bb.min.x).toBeGreaterThan(0.15);
  });

  it('has finite, unit, outward-facing smooth normals (no seam, no inverted faces)', () => {
    const NR = 12; // ring size of bladeGeo's default grid: vertices are stored ring by ring
    expect(pos.count % NR).toBe(0);
    let checked = 0;
    for (let ring = 0; ring < pos.count / NR; ring++) {
      const centre = new THREE.Vector3();
      for (let j = 0; j < NR; j++) centre.add(new THREE.Vector3().fromBufferAttribute(pos, ring * NR + j));
      centre.divideScalar(NR);
      for (let j = 0; j < NR; j++) {
        const i = ring * NR + j;
        const n = new THREE.Vector3().fromBufferAttribute(nor, i);
        expect(Number.isFinite(n.x + n.y + n.z), `normal ${i}`).toBe(true);
        const out = new THREE.Vector3().fromBufferAttribute(pos, i).sub(centre);
        if (out.length() < 0.004 || n.lengthSq() < 1e-12) continue; // the collapsed ends have no area
        expect(n.length()).toBeCloseTo(1, 4);
        expect(n.dot(out.normalize()), `vertex ${i} faces inward`).toBeGreaterThan(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('the creature rig after the Milestone 02 redesign', () => {
  it('has a leaf that rides the stem: it stays on the stem when the curl bends and sways', () => {
    const rig = rigOf();
    const leaf = leafOf(rig)!;
    expect(leaf).toBeDefined();
    const curl = rig.root.getObjectByName('curl') as THREE.Mesh;
    const stem = (curl.geometry.attributes.position as THREE.BufferAttribute);
    const nearestStem = () => {
      let best = Infinity;
      const p = new THREE.Vector3();
      const base = leaf.position;
      for (let i = 0; i < stem.count; i++) best = Math.min(best, p.fromBufferAttribute(stem, i).distanceTo(base));
      return best;
    };
    const c = loadContent();
    expect(nearestStem()).toBeLessThan(c.creature.curl.baseRadius * 1.6);
    const before = leaf.position.clone();
    rig.updateCurl(0.8, 25, 20, 22);
    expect(leaf.position.distanceTo(before)).toBeGreaterThan(1e-4); // it moved with the stem
    expect(nearestStem()).toBeLessThan(c.creature.curl.baseRadius * 1.6); // and is still attached
  });

  it('lifts the leaf with the pose channel and droops it when asked', () => {
    const rig = rigOf();
    const leaf = leafOf(rig)!;
    const tip = (deg: number) => {
      rig.updateCurl(0.8, 0, 0, deg);
      rig.root.updateMatrixWorld(true);
      return new THREE.Vector3(0, 0, 0.3).applyMatrix4(leaf.matrixWorld).y;
    };
    expect(tip(60)).toBeGreaterThan(tip(-20));
  });

  it('omits the leaf when the species does not define one', () => {
    const c = fresh();
    c.creature.leaf.enabled = false;
    expect(leafOf(rigOf(c))).toBeUndefined();
  });

  it('keeps every face feature on the body surface (eyes, cheeks, mouth stay glued to the mesh)', () => {
    const rig = rigOf();
    const body = rig.root.getObjectByName('body') as THREE.Mesh;
    const verts = body.geometry.attributes.position as THREE.BufferAttribute;
    const f = loadContent().creature.face;
    const nearest = (p: THREE.Vector3) => {
      let best = Infinity;
      const v = new THREE.Vector3();
      for (let i = 0; i < verts.count; i++) best = Math.min(best, v.fromBufferAttribute(verts, i).distanceTo(p));
      return best;
    };
    const tol = 0.06; // the grid spacing of the 44x30 body mesh
    for (const [frac, yaw] of [[f.eyeLine, f.eyeSpacingDeg], [f.eyeLine, -f.eyeSpacingDeg], [f.cheekLine, f.cheekSpacingDeg], [f.mouthLine, 0]] as const) {
      expect(nearest(rig.surface(frac, yaw).pos), `frac ${frac} yaw ${yaw}`).toBeLessThan(tol);
    }
  });

  it('keeps the feet outside the body footprint so they read from the front', () => {
    const c = loadContent();
    // the foot's front edge pokes beyond the belly's bottom ring
    expect(c.creature.feet.forward + c.creature.feet.size[2] / 2).toBeGreaterThan(c.creature.body.depth * 0.3);
  });
});

describe('studio environment (soft miniature-studio light)', () => {
  it('softFalloff is 1 at the centre, 0 at the edge and never increases outward', () => {
    for (const s of [0, 0.35, 0.7, 1]) {
      expect(softFalloff(0, s)).toBeCloseTo(1, 6);
      expect(softFalloff(1, s)).toBe(0);
      expect(softFalloff(1.7, s)).toBe(0);
      let prev = 1;
      for (let r = 0; r <= 1; r += 0.02) {
        const v = softFalloff(r, s);
        expect(v, `softness ${s} r ${r}`).toBeLessThanOrEqual(prev + 1e-9);
        prev = v;
      }
    }
  });

  it('a softer box fades earlier than a hard one (no hard rectangular edge)', () => {
    expect(softFalloff(0.6, 1)).toBeLessThan(softFalloff(0.6, 0));
    // the hard disc is still nearly full just inside its rim; the soft one has long since faded
    expect(softFalloff(0.9, 0)).toBeGreaterThan(softFalloff(0.9, 1) * 2);
  });

  it('places each softbox on the dome in the direction the content says, facing the centre', () => {
    const studio = loadContent().environment.studio;
    const scene = studioEnvScene(studio);
    for (const l of studio.lights) {
      const box = scene.getObjectByName(`studio-light:${l.id}`)!;
      expect(box, l.id).toBeDefined();
      const want = studioDir(l.azimuthDeg, l.elevationDeg);
      expect(box.position.clone().normalize().distanceTo(want)).toBeLessThan(1e-6);
      const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(box.quaternion);
      expect(facing.dot(box.position.clone().normalize()), `${l.id} faces the centre`).toBeLessThan(-0.999);
    }
    expect(scene.getObjectByName('studio-dome')).toBeDefined();
  });

  it('is a studio, not a room: no box has a hard edge and the key is the brightest softbox', () => {
    const { lights } = loadContent().environment.studio;
    expect(lights.every((l) => l.softness >= 0.5)).toBe(true);
    const key = lights.find((l) => l.id === 'key')!;
    for (const l of lights) expect(l.intensity).toBeLessThanOrEqual(key.intensity);
  });
});

describe('older candidates keep parsing (schema additions are optional or defaulted)', () => {
  it('parses every section of every candidate in the review queue', () => {
    const dirs = fs.existsSync(DIRS.candidates) ? fs.readdirSync(DIRS.candidates) : [];
    for (const d of dirs) {
      const file = path.join(DIRS.candidates, d, 'candidate.json');
      if (!fs.existsSync(file)) continue;
      const cand = JSON.parse(fs.readFileSync(file, 'utf8')) as { sections: Record<string, unknown> };
      for (const [key, value] of Object.entries(cand.sections)) {
        const r = parseSection(key as Parameters<typeof parseSection>[0], value);
        expect(r.ok, `${d} · ${key}: ${r.ok ? '' : r.error}`).toBe(true);
      }
    }
  });

  it('gives a creature or animation saved before M02 a disabled leaf and a default spring', () => {
    const c = fresh();
    const old = structuredClone(c.creature) as Record<string, unknown>;
    delete old.leaf;
    const parsedCreature = parseSection('creature', old);
    expect(parsedCreature.ok && parsedCreature.value.leaf.enabled).toBe(false);
    const oldAnim = structuredClone(c.animation) as { procedural: Record<string, unknown> };
    delete oldAnim.procedural.leafSpring;
    const parsedAnim = parseSection('animation', oldAnim);
    expect(parsedAnim.ok && parsedAnim.value.procedural.leafSpring.stiffness).toBeGreaterThan(0);
  });
});
