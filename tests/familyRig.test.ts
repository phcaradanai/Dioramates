import fs from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { restPose } from '../src/core/anim.ts';
import { PREVIEW_STATES, familyDef, familyIssues, familyMotion, familyPrepIssues, previewPose, type FamilyPrep } from '../src/core/families.ts';
import { CurletRig } from '../src/render/creature.ts';
import { createCreatureRig } from '../src/render/creatureFactory.ts';
import { FamilyRig, registerFamilyModel } from '../src/render/familyRig.ts';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { createBlobMaterial } from '../src/render/props.ts';
import { loadContent } from './helpers.ts';

const c = loadContent();
const ids = Object.keys(c.families.families).filter((id) => c.families.families[id].kind === 'glb');
const ROOT = path.resolve(import.meta.dirname, '..');
const lib = new MaterialLibrary(c, createWorldUniforms());
const blob = createBlobMaterial(0.3, 0.5);

/** The runtime GLB when Slice A has written it, else the frozen source it is derived from. */
function modelBytes(id: string): ArrayBuffer {
  const runtime = path.join(ROOT, 'public', c.families.families[id].model!.glb);
  const file = fs.existsSync(runtime) ? runtime : path.join(ROOT, `assets/creature/${id}/${id}-source.glb`);
  const b = fs.readFileSync(file);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}

const rigOf = (id: string) => createCreatureRig(id, c, lib.creature(id, c.creature.defaultVariant), blob) as FamilyRig;

beforeAll(async () => {
  for (const id of ids) await registerFamilyModel(id, modelBytes(id));
});

describe('families.json', () => {
  it('covers curlet and the six families, and its content checks are clean', () => {
    expect(Object.keys(c.families.families).sort()).toEqual(['cinderpuff', 'curlet', 'grubbin', 'nimbus', 'noctule', 'pipkin', 'puddlim']);
    expect(familyIssues(c).filter((i) => i.severity === 'error')).toEqual([]);
  });

  it('agrees with every prep report that exists', () => {
    for (const id of ids) {
      const file = path.join(ROOT, 'public', c.families.families[id].model!.prep);
      if (!fs.existsSync(file)) continue;
      expect(familyPrepIssues(c, id, JSON.parse(fs.readFileSync(file, 'utf8')) as FamilyPrep), id).toEqual([]);
    }
  });

  it('scales the shared motion numbers by the species', () => {
    const m = c.creature.motion;
    expect(familyMotion(c, 'curlet').walkSpeed).toBeCloseTo(m.walkSpeed);
    expect(familyMotion(c, 'grubbin').walkSpeed).toBeCloseTo(m.walkSpeed * c.families.families.grubbin.speed.walk);
    expect(familyMotion(c, 'nonexistent')).toEqual(familyMotion(c, 'curlet'));
  });
});

describe('createCreatureRig', () => {
  it('returns the CurletRig for curlet and a FamilyRig for every other family', () => {
    expect(createCreatureRig('curlet', c, lib.creature('curlet', c.creature.defaultVariant), blob)).toBeInstanceOf(CurletRig);
    for (const id of ids) expect(rigOf(id), id).toBeInstanceOf(FamilyRig);
  });
});

describe.each(ids)('FamilyRig %s', (id) => {
  const f = c.families.families[id];

  it('finds every mesh, socket and part the content names in the model', () => {
    const rig = rigOf(id);
    const names = new Set<string>();
    rig.root.traverse((o) => names.add(o.name));
    expect(rig.pickables.length).toBeGreaterThan(0);
    for (const n of [f.meshes!.body, ...f.meshes!.feet.map((x) => x.node), ...f.face!.eyes, ...f.parts.map((p) => p.node)]) {
      expect([...names].some((x) => x === n || x.startsWith(n + '_')), n).toBe(true);
    }
  });

  it('stands on the ground at rest within the creature height cap, with the capsule covering it', () => {
    const rig = rigOf(id);
    rig.applyPose(restPose(c.animation), 0);
    const b = rig.solidBounds();
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.min.y).toBeLessThan(0.01);
    const motion = familyMotion(c, id);
    expect(b.max.y).toBeLessThanOrEqual(motion.height + 0.01);
    expect(b.max.y).toBeLessThanOrEqual(c.standards.scale.creature.maxHeight * c.standards.scale.metersPerUnit);
    expect(rig.worldHeight).toBeCloseTo(motion.height, 1);
  });

  it('keeps its feet on the ground through idle, walk and sleep, and lifts them in a hop', () => {
    const rig = rigOf(id);
    for (const state of ['idle', 'walk', 'sleep'] as const) {
      for (let t = 0; t < 2; t += 0.25) {
        const { pose, reach } = rig.previewState(state, t);
        rig.applyPose(pose, 0, reach, 1 / 30);
        const b = rig.solidBounds();
        expect(b.min.y, `${state} t=${t}`).toBeGreaterThan(-0.08);
      }
    }
    const { pose } = rig.previewState('hop', 0.3);
    rig.applyPose(pose, 0);
    expect(rig.hop.position.y).toBeGreaterThan(0);
  });

  it('keeps the squash inside its limits and the body volume within 12% in every preview state', () => {
    const rig = rigOf(id);
    for (const state of PREVIEW_STATES) {
      for (let t = 0; t < 3; t += 0.2) {
        const { pose, reach } = rig.previewState(state, t);
        rig.applyPose(pose, 0, reach, 1 / 30);
        const s = rig.pivot.scale;
        expect(Number.isFinite(s.x * s.y * s.z), `${state} finite`).toBe(true);
        expect(s.y).toBeGreaterThanOrEqual(1 - f.squash!.max - 1e-6);
        expect(s.y).toBeLessThanOrEqual(1 - f.squash!.min + 1e-6);
        expect(Math.abs(s.x * s.y * s.z - 1), `${state} volume`).toBeLessThan(0.12 + Math.abs(f.gait!.stretchPerStep) * 0.2);
      }
    }
  });

  it('does not dispose the shared template geometry when a rig goes away', () => {
    const a = rigOf(id);
    const geo = a.pickables[0].geometry;
    let disposed = false;
    geo.addEventListener('dispose', () => (disposed = true));
    a.dispose();
    expect(disposed).toBe(false);
    expect(rigOf(id).pickables[0].geometry).toBe(geo);
  });

  it('springs the appendages: they move when the body lifts and settle when it rests', () => {
    const rig = rigOf(id);
    if (!f.parts.length) return;
    const rot = () => rig.root.getObjectByName(f.parts[0].node)?.rotation ?? new THREE.Euler();
    const rest = restPose(c.animation);
    rig.applyPose(rest, 0);
    for (let i = 0; i < 60; i++) rig.applyPose({ ...rest, lift: 0.02 * i }, 0, undefined, 1 / 60);
    const moving = Math.abs(rot().x) + Math.abs(rot().y) + Math.abs(rot().z);
    for (let i = 0; i < 240; i++) rig.applyPose(rest, 0, undefined, 1 / 60);
    const settled = Math.abs(rot().x) + Math.abs(rot().y) + Math.abs(rot().z);
    expect(moving).toBeGreaterThan(settled);
    expect(settled).toBeLessThan(0.08 + f.parts[0].swayDeg * DEG_ROUND);
  });
});

const DEG_ROUND = (Math.PI / 180) * 1.2;

describe('previewPose', () => {
  it('is deterministic, finite and inside every channel range for all seven states and families', () => {
    for (const id of Object.keys(c.families.families)) {
      for (const state of PREVIEW_STATES) {
        for (const t of [0, 0.37, 1.1, 2.9]) {
          const a = previewPose(c, id, state, t);
          expect(previewPose(c, id, state, t)).toEqual(a);
          for (const [k, v] of Object.entries(a.pose)) {
            expect(Number.isFinite(v), `${id}.${state}.${k}`).toBe(true);
            const ch = c.animation.channels[k];
            if (ch) expect(v).toBeGreaterThanOrEqual(ch.min - 1e-6), expect(v).toBeLessThanOrEqual(ch.max + 1e-6);
          }
          expect(a.reach.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('plants the feet while walking: reach alternates feet within the gait limit, and only the walk reaches', () => {
    const swings = [0.05, 0.3, 0.55, 0.8].map((t) => previewPose(c, 'pipkin', 'walk', t * c.animation.clips.walk.duration).reach);
    expect(Math.max(...swings.flat().map(Math.abs))).toBeLessThanOrEqual(c.animation.procedural.gait.maxReach + 1e-9);
    expect(Math.max(...swings.flat().map(Math.abs))).toBeGreaterThan(0);
    expect(previewPose(c, 'pipkin', 'idle', 0.4).reach).toEqual([0, 0]);
    expect(familyDef(c, 'pipkin').preview?.walk).toBe('walk');
  });
});
