/** Builds the rig of a species: the procedural CurletRig for 'curlet', the shared FamilyRig over a frozen GLB for every other body family. */
import type * as THREE from 'three';
import type { Content } from '../core/schema.ts';
import type { CreatureMaterials } from './materials.ts';
import type { CoatPattern } from './coatPattern.ts';
import { CurletRig } from './creature.ts';
import { FamilyRig } from './familyRig.ts';
import { NativeVariantRig } from './variantRig.ts';
import type { CreatureRig } from './creatureRig.ts';
import { creatureDesignScale, designedCurlet } from '../core/creatureDesign.ts';

export type { CreatureRig };

export function createCreatureRig(
  species: string,
  content: Content,
  mats: CreatureMaterials,
  blobMaterial: THREE.Material,
  pattern?: CoatPattern,
  variant?: string,
  design = true,
): CreatureRig {
  const fam = content.families.families[species];
  const nativeDef = variant ? fam?.variants?.[variant] : undefined;
  let rig: CreatureRig;
  if (nativeDef) rig = new NativeVariantRig(species, nativeDef, content, mats, blobMaterial, design);
  else if (species === 'curlet') rig = new CurletRig(
    design ? designedCurlet(content) : content.creature, mats, blobMaterial, pattern,
    design ? content.families.design.coreVolumeRoot : undefined,
  );
  else {
    if (!fam || fam.kind !== 'glb') throw new Error(`unknown body family "${species}"`);
    rig = new FamilyRig(species, content, mats, blobMaterial, pattern, design);
  }
  if (design && (nativeDef || species !== 'curlet')) rig.root.scale.multiplyScalar(creatureDesignScale(content, species));
  return rig;
}
