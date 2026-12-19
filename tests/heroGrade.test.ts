import { describe, expect, it } from 'vitest';
import { MaterialLibrary, createWorldUniforms } from '../src/render/materials.ts';
import { loadContent } from './helpers.ts';

// V01 (ADR 0054): the soft day grade mutes the habitat but never the companions. Creature materials are flagged
// "hero" and compile their own program variant; clones made by the GLB family rigs inherit the flag.
const c = loadContent();
const lib = new MaterialLibrary(c, createWorldUniforms());

describe('hero (creature) materials skip the day grade', () => {
  it('every species and variant material is flagged and compiles a separate program key', () => {
    for (const [species, fam] of Object.entries(c.families.families)) {
      for (const variant of Object.keys(fam.variants ?? {})) {
        const set = lib.creature(species, variant);
        for (const m of [set.body, set.belly, set.feet]) {
          expect(m.userData.pbHero, `${species}/${variant}/${m.name}`).toBe(true);
          expect(m.customProgramCacheKey()).toMatch(/-hero$/);
          expect(m.clone().userData.pbHero, `clone of ${m.name}`).toBe(true);
        }
      }
    }
  });

  it('world materials are not flagged, so they keep the graded program', () => {
    const grass = lib.get(Object.keys(c.materials.materials)[0]!);
    expect(grass.userData.pbHero).toBeUndefined();
    expect(grass.customProgramCacheKey()).not.toMatch(/-hero$/);
  });
});
