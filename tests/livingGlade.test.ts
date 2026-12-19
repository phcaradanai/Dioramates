import { describe, expect, it } from 'vitest';
import { NavGrid } from '../src/core/nav.ts';
import { fresh } from './helpers.ts';
import { physicsTestSuite } from './physicsHelpers.ts';

const fixture = physicsTestSuite();
const content = fresh();

describe('Living Glade route envelopes', () => {
  it('has seven independently tuned travel profiles', () => {
    const profiles = Object.values(content.families.families).map(f => f.travel);
    expect(profiles.every(Boolean)).toBe(true);
    expect(new Set(profiles.map(p => JSON.stringify(p))).size).toBe(7);
  });

  for (const [species, family] of Object.entries(content.families.families)) {
    it(species + ' clears the measured sakura and stops at its wall under direct drive', () => {
      const { tiles, slots, layout, physical } = fixture.scene(content);
      const shape = { ...family.collider, bodyRadius: family.travel!.bodyRadius };
      const nav = NavGrid.forBody(content, tiles, slots, layout, new NavGrid(content, tiles, slots, layout), shape);
      expect(nav.components()).toHaveLength(1);
      const tree = layout.colliders.find(c => c.id === 'meadow_west.c');
      if (!tree || tree.shape !== 'cylinder') throw new Error('missing sakura trunk');
      const [x, , z] = tree.center;
      for (const cell of nav.cells.values()) {
        if (cell.walkable && Math.hypot(cell.x - x, cell.z - z) < tree.radius + shape.bodyRadius)
          throw new Error('unsafe route cell ' + cell.key);
      }
      const start = nav.nearestWalkable(x, z + tree.radius + shape.radius + .4, 1)!;
      const actor = physical.createCharacter(start.x, start.y, start.z, shape);
      const angle = Math.atan2(x - start.x, z - start.z);
      let hit = false;
      try {
        for (let i = 0; i < 100; i++) {
          actor.advance(.012 * Math.sin(angle), .012 * Math.cos(angle));
          physical.step();
          if (actor.wall && physical.describe(actor.wall.collider).colliderId === tree.id) hit = true;
          expect(actor.intersectsStatic()).toBe(false);
          expect(Math.hypot(actor.feet.x - x, actor.feet.z - z)).toBeGreaterThan(tree.radius);
        }
        expect(hit).toBe(true);
      } finally {
        actor.dispose();
      }
    });
  }
});
