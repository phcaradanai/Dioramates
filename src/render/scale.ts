/**
 * Measures the built creature in metres (World Scale Standard, ADR 0022): the real rig, posed by the real clips, with
 * every permanent feature (curl, bud, leaf, feet, tail) counted. Node-safe (no WebGL), so the validator CLI and the
 * tests use the same numbers as the Studio's Scale Reference Mode.
 */
import * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import { restPose, sampleClip, type Pose } from '../core/anim.ts';
import type { CreatureMeasure } from '../core/scale.ts';
import { CurletRig } from './creature.ts';
import { MaterialLibrary, createWorldUniforms } from './materials.ts';
import { createBlobMaterial } from './props.ts';

export function measureCreature(c: Content, opts: { samples?: number; species?: string; variant?: string } = {}): CreatureMeasure {
  const samples = Math.max(4, opts.samples ?? 24);
  const lib = new MaterialLibrary(c, createWorldUniforms());
  const blobMat = createBlobMaterial(0.3, 0.5);
  const rig = new CurletRig(c.creature, lib.creature(opts.species ?? c.creature.species, opts.variant ?? c.creature.defaultVariant), blobMat);
  const box = new THREE.Box3();
  const rest = restPose(c.animation);
  const mpu = c.standards.scale.metersPerUnit;

  const bounds = (pose: Pose): THREE.Box3 => {
    rig.applyPose(pose, 0);
    return rig.solidBounds(box);
  };
  const rb = bounds(rest);
  const restHeight = rb.max.y * mpu;
  const width = (rb.max.x - rb.min.x) * mpu;
  const depth = (rb.max.z - rb.min.z) * mpu;

  const byClip: Record<string, number> = {};
  const pose: Pose = {};
  for (const [name, clip] of Object.entries(c.animation.clips)) {
    let top = 0;
    for (let i = 0; i <= samples; i++) {
      Object.assign(pose, rest);
      sampleClip(clip, (clip.duration * i) / samples, pose);
      top = Math.max(top, bounds(pose).max.y * mpu);
    }
    byClip[name] = top;
  }
  let height = restHeight, tallestClip = 'rest pose';
  for (const name of c.standards.scale.creature.restClips) {
    if (byClip[name] !== undefined && byClip[name] > height) { height = byClip[name]; tallestClip = name; }
  }
  let peak = height, peakClip = tallestClip;
  for (const [name, h] of Object.entries(byClip)) if (h > peak) { peak = h; peakClip = name; }

  rig.dispose();
  blobMat.dispose();
  return { height, tallestClip, rest: restHeight, width, depth, byClip, peak, peakClip };
}

/**
 * The calibration human (standards.scale.human, ADR 0022): a plain 175 cm mannequin standing on the origin, built to
 * the standard's height and shoulder width, so every size in the world can be judged against a person. Geometry only
 * (the Studio's Scale Reference Mode gives it a material and puts it in the scene); never part of the game.
 */
export function buildHuman(spec: Content['standards']['scale']['human'], material: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.name = 'human-reference';
  const H = spec.height, W = spec.shoulderWidth;
  const add = (geo: THREE.BufferGeometry, x: number, y: number, z: number, name: string): THREE.Mesh => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.name = name;
    g.add(m);
    return m;
  };
  const headR = 0.056 * H;
  const armR = 0.024 * H;
  const legR = 0.044 * H;
  const footH = 0.04 * H;
  const hipY = 0.52 * H;
  const shoulderY = 0.84 * H;
  // head: its top is exactly the standing height, its centre is a hand's width above the eyes
  add(new THREE.SphereGeometry(headR, 24, 16), 0, H - headR, 0, 'head');
  add(new THREE.CylinderGeometry(0.022 * H, 0.025 * H, 0.06 * H, 12), 0, shoulderY + 0.01 * H, 0, 'neck');
  // torso: a capsule as wide as the shoulders minus the arms
  const torsoW = W - 2 * armR * 1.4;
  const torsoLen = shoulderY - hipY - torsoW * 0.5;
  const torso = add(new THREE.CapsuleGeometry(torsoW * 0.5, Math.max(0.01, torsoLen), 6, 16), 0, hipY + torsoLen / 2 + torsoW * 0.5 - 0.02 * H, 0, 'torso');
  torso.scale.z = 0.62; // chest depth
  for (const side of [-1, 1]) {
    const armLen = 0.32 * H;
    add(new THREE.CapsuleGeometry(armR, armLen, 4, 10), side * (W / 2 - armR), shoulderY - 0.02 * H - armLen / 2 - armR, 0, side < 0 ? 'arm-l' : 'arm-r');
    const legLen = hipY - footH - legR;
    add(new THREE.CapsuleGeometry(legR, legLen, 4, 12), side * 0.052 * H, footH + legR + legLen / 2, 0, side < 0 ? 'leg-l' : 'leg-r');
    add(new THREE.BoxGeometry(0.056 * H, footH, 0.15 * H), side * 0.052 * H, footH / 2, 0.035 * H, side < 0 ? 'foot-l' : 'foot-r');
  }
  g.userData = { height: H, shoulderWidth: W, eyeHeight: spec.eyeHeight };
  return g;
}
