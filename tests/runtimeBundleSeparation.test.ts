/** C21: Studio mood/reference boards stay opt-in authoring assets; the runtime alias target must never carry them. */
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as studioBoards from '../src/studio/collection/referenceAssets.ts';
import * as runtimeBoards from '../src/studio/collection/referenceAssets.runtime.ts';
describe('Studio reference-board separation contract', () => {
  it('the Studio module exposes both original reference-board sets while the runtime module is deliberately empty', () => {
    const trees = Object.keys(studioBoards.treeReferenceAssets); const creatures = Object.keys(studioBoards.creatureReferenceAssets);
    const files = (dir: string, recursive = false) => readdirSync(`assets/references/${dir}`, { recursive, encoding: 'utf8' })
      .filter((file) => file.endsWith('.png'))
      .map((file) => `../../../assets/references/${dir}/${file.replaceAll('\\', '/')}`)
      .sort();
    expect(trees.sort()).toEqual(files('trees'));
    expect(creatures.sort()).toEqual(files('mons', true));
    expect(trees.length).toBeGreaterThan(0);
    expect(creatures.length).toBeGreaterThan(0);
    expect(Object.keys(runtimeBoards.treeReferenceAssets)).toEqual([]); expect(Object.keys(runtimeBoards.creatureReferenceAssets)).toEqual([]);
    expect(Object.isFrozen(runtimeBoards.treeReferenceAssets)).toBe(true); expect(Object.isFrozen(runtimeBoards.creatureReferenceAssets)).toBe(true);
  });
});
