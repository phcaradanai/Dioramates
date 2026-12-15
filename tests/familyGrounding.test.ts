import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { registerFamilyModel } from '../src/render/familyRig.ts';
import { loadContent } from './helpers.ts';
import { physicsTestSuite, tickAgent } from './physicsHelpers.ts';

const c = loadContent();
const ids = Object.keys(c.families.families).filter((id) => c.families.families[id].kind === 'glb');
const ROOT = path.resolve(import.meta.dirname, '..');
const fixtures = physicsTestSuite();

beforeAll(async () => {
  for (const id of ids) {
    const f = path.join(ROOT, 'public', c.families.families[id].model!.glb);
    const b = fs.readFileSync(f);
    await registerFamilyModel(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
  }
});

describe('family soles rest on the support the physical world reports', () => {
  it.each(ids)('%s: sole-to-support gap is at most 2 cm at rest and while walking', (id) => {
    const { agent, world, nav, physical } = fixtures.actor(c, undefined, id);
    const start = nav.nearestWalkable(3.65, 2.9)!;
    agent.teleport(start);
    const box = new THREE.Box3();
    const a = new THREE.Vector3();
    const gap = () => {
      agent.rig.applyPose(agent.pose, 0, undefined, 1 / 60);
      const b = agent.rig.solidBounds(box);
      // the support under the soles (a body wider than its ledge hangs over the lower ground it stands above)
      let top = -Infinity;
      let low = Infinity;
      for (const i of [0, 1]) {
        agent.rig.footWorld(i, a);
        const s = physical.supportAt(a.x, b.min.y + 0.3, a.z, 0.6);
        expect(s).toBeDefined();
        top = Math.max(top, s!.y);
        low = Math.min(low, s!.y);
      }
      // straddling a seam (one sole on the ledge, one over the lower tile) cannot meet both supports with one rigid body
      return top - low > 0.03 ? 0 : b.min.y - top;
    };
    for (let i = 0; i < 90; i++) tickAgent(agent, world);
    expect(agent.physical.grounded).toBe(true);
    expect(Math.abs(gap())).toBeLessThanOrEqual(0.02);

    world.playerTarget = agent.pos.clone().set(start.x + 0.7, start.y, start.z);
    agent.paused = false;
    expect(agent.goto({ do: 'goto', target: 'player' })).toBe(true);
    let worst = 0;
    let n = 0;
    let moved = 0;
    let prevY = agent.pos.y;
    for (let i = 0; i < 240 && agent.moving(); i++) {
      tickAgent(agent, world);
      if (Math.abs(agent.pos.y - prevY) > 0.002) moved = i;
      prevY = agent.pos.y;
      if (i - moved < 20) continue; // a seam step or hop settles over a few frames; the rest of the walk must be planted
      if (!agent.physical.grounded || Math.abs(agent.physical.velocity.y) > 0.05) continue; // stepping a seam is a rise, not a rest
      worst = Math.max(worst, Math.abs(gap()));
      n++;
    }
    expect(n).toBeGreaterThan(20);
    expect(worst).toBeLessThanOrEqual(0.02);
  });
});
