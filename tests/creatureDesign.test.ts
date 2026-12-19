import { describe, expect, it } from 'vitest';
import { coreVolumeRoot, creatureDesignScale, designedCurlet, proceduralCurletDesignScale } from '../src/core/creatureDesign.ts';
import { familyMotion } from '../src/core/families.ts';
import { loadContent } from './helpers.ts';
import * as THREE from 'three';
import { createCreatureRig } from '../src/render/creatureFactory.ts';
import { createWorldUniforms, MaterialLibrary } from '../src/render/materials.ts';

const c = loadContent();

describe('shared creature design', () => {
  it('normalizes every core while retaining the authored collider proportions', () => {
    for (const [id, family] of Object.entries(c.families.families)) {
      const scale = creatureDesignScale(c, id);
      expect(coreVolumeRoot(family.design.core) * scale, id).toBeCloseTo(c.families.design.coreVolumeRoot);
      const motion = familyMotion(c, id);
      expect(motion.radius, id).toBeCloseTo(family.collider.radius * scale);
      expect(motion.height, id).toBeCloseTo(family.collider.height * scale);
      expect(motion.height, id).toBeLessThanOrEqual(c.standards.scale.creature.maxHeight);
    }
  });

  it('keeps the procedural fallback on the same face proportions', () => {
    const d = designedCurlet(c);
    const s = c.families.design.face;
    expect(d.face.eyeSize[0] * 1.2 / d.body.width).toBeCloseTo(s.eyeWidth);
    expect(d.face.eyeSize[1] * 1.2 / d.body.height).toBeCloseTo(s.eyeHeight);
    expect(d.face.mouthSize * 2 / d.body.width).toBeCloseTo(s.mouthWidth);
    expect(d.face.eyeLine).toBe(c.families.families.curlet.design.eyeLine);
    const proceduralCore = [d.body.width, d.body.height, d.body.depth].map((n) => n * d.scale);
    expect(coreVolumeRoot(proceduralCore) * proceduralCurletDesignScale(d, c.families.design.coreVolumeRoot)).toBeCloseTo(c.families.design.coreVolumeRoot);
  });

  it('allows room below the Grubbin snout', () => {
    expect(c.families.families.grubbin.design.mouthDrop).toBeGreaterThan(c.families.design.face.mouthDrop);
  });

  it('retains procedural scale when the rig is rebuilt', () => {
    const lib = new MaterialLibrary(c, createWorldUniforms());
    const mats = lib.creature('curlet', c.creature.defaultVariant);
    const blob = new THREE.MeshBasicMaterial();
    const rig = createCreatureRig('curlet', c, mats, blob);
    const scale = rig.root.scale.y;
    rig.setDef(designedCurlet(c), mats);
    expect(rig.root.scale.y).toBeCloseTo(scale);
    rig.dispose(); blob.dispose(); lib.dispose();
  });
});
