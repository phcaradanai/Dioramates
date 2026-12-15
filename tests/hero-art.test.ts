import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cylinderGeo, leafGeo, normalizeAttributes, sphereGeo } from '../src/render/geometry.ts';
import { CurletRig, type HeroAsset, type HeroAssetMeta } from '../src/render/creature.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial, PropFactory } from '../src/render/props.ts';
import { restPose } from '../src/core/anim.ts';
import { loadContent, loadPropModels } from './helpers.ts';

beforeAll(() => loadPropModels(loadContent()));

const HERO_GLB = path.resolve('assets/creature/curlet-hero.glb');

interface GltfAccessor { componentType: number; count: number; bufferView: number; byteOffset?: number }
interface GltfJson {
  extras: { pocketbiomes: HeroAssetMeta };
  meshes: { name: string; primitives: { attributes: { POSITION: number } }[] }[];
  accessors: GltfAccessor[];
  bufferViews: { byteOffset?: number }[];
}

/** Minimal GLB reader: 12-byte header, space-padded JSON chunk, BIN chunk, float32 POSITION accessors. */
function readGlb(file: string): { json: GltfJson; positions: (meshIndex: number) => THREE.Vector3[] } {
  const buf = fs.readFileSync(file);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  let off = 12;
  let json: GltfJson | null = null;
  let binStart = 0;
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true);
    const type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8')) as GltfJson;
    else if (type === 0x004e4942) binStart = off + 8;
    off += 8 + len;
  }
  if (!json) throw new Error('no JSON chunk');
  const fixed = json;
  const positions = (meshIndex: number): THREE.Vector3[] => {
    const acc = fixed.accessors[fixed.meshes[meshIndex].primitives[0].attributes.POSITION];
    const view = fixed.bufferViews[acc.bufferView];
    const out: THREE.Vector3[] = [];
    for (let i = 0; i < acc.count; i++) {
      const o = binStart + (view.byteOffset ?? 0) + (acc.byteOffset ?? 0) + i * 12;
      out.push(new THREE.Vector3(dv.getFloat32(o, true), dv.getFloat32(o + 4, true), dv.getFloat32(o + 8, true)));
    }
    return out;
  };
  return { json: fixed, positions };
}

function rigOf() {
  const c = loadContent();
  const lib = new MaterialLibrary(c, createWorldUniforms());
  const rig = new CurletRig(c.creature, lib.creature(c.creature.species, c.creature.defaultVariant), createBlobMaterial(0.3, 0.5));
  rig.applyPose(restPose(c.animation), 0);
  return { c, rig };
}

describe('the hero GLB contract (the actual export, parsed raw)', () => {
  const { c } = rigOf();
  const { json, positions } = readGlb(HERO_GLB);
  const meta: Record<string, number> = json.extras.pocketbiomes.body;

  it('declares itself a curlet creature-hero carrying the exact body numbers of the definition', () => {
    expect(json.extras.pocketbiomes.kind).toBe('creature-hero');
    expect(json.extras.pocketbiomes.species).toBe('curlet');
    const b = c.creature.body;
    const bodyNumbers: Record<string, number> = { width: b.width, height: b.height, depth: b.depth, pear: b.pear, flatBottom: b.flatBottom };
    for (const [key, value] of Object.entries(bodyNumbers)) expect(meta[key]).toBeCloseTo(value, 6);
  });

  it('has body, foot and tail meshes in rig space with a grounded flat-bottom body', () => {
    expect(json.meshes.map((m) => m.name)).toEqual(['body', 'foot', 'tail']);
    const body = positions(0);
    expect(Math.min(...body.map((p) => p.y))).toBeGreaterThanOrEqual(-0.002);
    expect(Math.max(...body.map((p) => p.y))).toBeCloseTo(c.creature.body.height, 2); // crown overshoot is capped at ~4 mm
  });

  it('stays within a few millimetres of the analytic surface in the face zone (feature placement safety)', () => {
    const b = c.creature.body;
    const rx = b.width / 2, rz = b.depth / 2;
    const ry = b.height / (2 - 0.82 * b.flatBottom);
    const yOff = (1 - 0.82 * b.flatBottom) * ry;
    const cut = -1 + b.flatBottom;
    const yOfU = (u: number) => (b.flatBottom > 0 && u < cut ? cut + (u - cut) * 0.18 : u) * ry + yOff;
    const radialOfU = (u: number) => Math.sqrt(Math.max(0, 1 - u * u)) * (1 + b.pear * -u * 0.5);
    let worst = 0;
    for (const p of positions(0)) {
      if (p.y > 0.955 * b.height) continue; // apex cap: judged as crown overshoot above
      const yaw = Math.atan2(p.x / rx, p.z / rz); // undo the ellipse distortion of the construction
      let lo = -1, hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (yOfU(mid) < p.y) lo = mid;
        else hi = mid;
      }
      const r = radialOfU((lo + hi) / 2);
      const dev = Math.hypot(p.x - Math.sin(yaw) * r * rx, p.z - Math.cos(yaw) * r * rz);
      if (Math.abs((yaw * 180) / Math.PI) < 80 && p.y / b.height > 0.06 && p.y / b.height < 0.92) worst = Math.max(worst, dev);
    }
    expect(worst).toBeLessThanOrEqual(0.008);
  });
});

describe('hero swap in the rig (procedural fallback stays the contract)', () => {
  it('swaps only body, foot and tail geometry; names, pickables and standard attributes survive', () => {
    const { c, rig } = rigOf();
    const before = rig.pickables.map((m) => m.name);
    const bodyBefore = (rig.root.getObjectByName('body') as THREE.Mesh).geometry;
    const b = c.creature.body;
    const hero: HeroAsset = {
      meta: { kind: 'creature-hero', species: 'curlet', version: 1, body: { width: b.width, height: b.height, depth: b.depth, pear: b.pear, flatBottom: b.flatBottom } },
      body: sphereGeo(b.width / 2, b.height / 2, b.depth / 2, { pear: b.pear, flatBottom: b.flatBottom }),
      foot: sphereGeo(0.085, 0.05, 0.11, { flat: 0.35 }),
      tail: sphereGeo(0.1, 0.092, 0.118),
    };
    rig.injectHeroMeshesForTest(hero);
    expect(rig.pickables.map((m) => m.name)).toEqual(before); // push order: body, tail, feet, curl, bud, leaf
    expect(rig.pickables[0].geometry).not.toBe(bodyBefore);
    for (const [name, mesh] of [['body', rig.pickables[0]], ['tail', rig.pickables[1]], ['footL', rig.pickables[2]], ['footR', rig.pickables[3]]] as const) {
      expect(mesh.geometry.getAttribute('sway'), `${name} sway`).toBeTruthy();
      expect(mesh.geometry.getAttribute('color'), `${name} color`).toBeTruthy();
      expect(mesh.geometry.getAttribute('uv'), `${name} uv`).toBeFalsy();
    }
    // hero geometries are per-rig clones: disposing one rig must not empty another
    const rig2 = rigOf().rig;
    rig2.injectHeroMeshesForTest(hero);
    rig2.dispose();
    expect((rig.root.getObjectByName('body') as THREE.Mesh).geometry.getAttribute('position').count).toBeGreaterThan(0);
  });

  it('rejects a hero whose body numbers no longer match the definition (the fallback rule)', () => {
    const { c, rig } = rigOf();
    const b = c.creature.body;
    const drifted = { ...b, height: b.height + 0.01 };
    const procedural = sphereGeo(b.width / 2, b.height / (2 - 0.82 * b.flatBottom), b.depth / 2, { pear: b.pear, flat: b.flatBottom }, b.segments);
    rig.injectHeroMeshesForTest({ meta: { kind: 'creature-hero', species: 'curlet', version: 1, body: { width: drifted.width, height: drifted.height, depth: drifted.depth, pear: drifted.pear, flatBottom: drifted.flatBottom } }, body: sphereGeo(1, 1, 1), foot: sphereGeo(1, 1, 1), tail: sphereGeo(1, 1, 1) });
    const body = rig.root.getObjectByName('body') as THREE.Mesh;
    expect((body.geometry.getAttribute('position') as THREE.BufferAttribute).count).toBe((procedural.getAttribute('position') as THREE.BufferAttribute).count);
  });
});

describe('the new blade shapes (maple lobes, sakura petals) and bent branches', () => {
  it('maple blade: three lobe swells with deep sinuses between them, flat in thickness', () => {
    const g = normalizeAttributes(leafGeo(0.14, 0.008, 0.16, [24, 16], { lobes: 5 }));
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y - g.boundingBox!.min.y).toBeLessThan(0.012); // a flat blade
    const pos = g.attributes.position as THREE.BufferAttribute;
    const widthAt = (z: number) => {
      let w = 0;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getZ(i) - z) < 0.01) w = Math.max(w, Math.abs(pos.getX(i)));
      return w;
    };
    const lobe = widthAt(0.06), sinus = widthAt(0.024), base = widthAt(-0.075);
    expect(lobe).toBeGreaterThan(sinus * 1.35); // lobes swell well past the sinuses
    expect(sinus).toBeGreaterThan(base * 1.2); // sinuses stay fuller than the stalk base
  });

  it('petal blade: rounded outline with a cleft carved back into the tip, finite normals', () => {
    const g = leafGeo(0.06, 0.005, 0.07, [20, 14], { petal: 1 });
    const pos = g.attributes.position as THREE.BufferAttribute;
    const nor = g.attributes.normal as THREE.BufferAttribute;
    let tipEdge = -Infinity, tipCentre = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (Math.abs(pos.getX(i)) > 0.015) tipEdge = Math.max(tipEdge, z);
      else tipCentre = Math.max(tipCentre, z);
    }
    expect(tipEdge - tipCentre).toBeGreaterThan(0.0015); // the notch exists: tip centre sits behind the rim
    for (let i = 0; i < nor.count; i++) expect(Number.isFinite(nor.getX(i) + nor.getY(i) + nor.getZ(i))).toBe(true);
  });

  it('cylinders bend toward +X as they rise, keeping the root anchored and normals unit', () => {
    const bent = cylinderGeo(0.05, 0.5, 0.03, { bevel: 0.02, bend: 0.15 }, 16);
    const pos = bent.attributes.position as THREE.BufferAttribute;
    const nor = bent.attributes.normal as THREE.BufferAttribute;
    let rootX = 0, tipX = 0;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) < 0.05) rootX = Math.max(rootX, pos.getX(i));
      if (pos.getY(i) > 0.45) tipX = Math.max(tipX, pos.getX(i));
      expect(nor.getX(i) ** 2 + nor.getY(i) ** 2 + nor.getZ(i) ** 2).toBeCloseTo(1, 3);
    }
    expect(tipX - rootX).toBeGreaterThan(0.1); // the sweep, not just the radius
  });
});

describe('the three tree_round variants', () => {
  it('are visually distinct and stay inside the declared height and canopy bounds', () => {
    const c = loadContent();
    const f = new PropFactory(c, new MaterialLibrary(c, createWorldUniforms()));
    const def = c.objects.objects.tree_round;
    const seen = new Map<string, { verts: number; mats: string }>();
    for (const v of ['green', 'autumn', 'sakura']) {
      const parts = f.geometry('tree_round', v);
      let verts = 0;
      const box = new THREE.Box3();
      for (const part of parts) {
        verts += part.geometry.getAttribute('position').count;
        part.geometry.computeBoundingBox();
        box.union(part.geometry.boundingBox!);
      }
      seen.set(v, { verts, mats: parts.map((p) => p.material).join(',') });
      expect(verts).toBeGreaterThan(0);
      expect(box.max.y).toBeLessThanOrEqual(def.height + 0.05); // nothing grows past the perch
      expect(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)))
        .toBeLessThanOrEqual(1.05); // the canopy keeps its footprint
    }
    expect(new Set([...seen.values()].map((s) => s.verts)).size).toBe(3); // every variant is its own geometry
    expect(new Set([...seen.values()].map((s) => s.mats)).size).toBe(3); // and its own material mix
  });
});
