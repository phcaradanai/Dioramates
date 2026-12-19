import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection } from '../src/core/content.ts';
import { NavGrid } from '../src/core/nav.ts';
import { buildPhysicalLayout } from '../src/core/physical.ts';
import { resolveSlots, resolveTiles, rotateLocal } from '../src/core/tiles.ts';
import { loadContent } from './helpers.ts';

const base = loadContent();
const falls = new Set(['woodland_waterfall', 'spring_waterfall']);

function habitat(id: string) {
  const result = parseSection('scene', JSON.parse(fs.readFileSync('content/' + HABITAT_SCENES[id as keyof typeof HABITAT_SCENES].file, 'utf8')));
  if (!result.ok) throw new Error(result.error);
  const content = { ...base, scene: result.value };
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  return { content, tiles, slots };
}

describe('functional habitat orientation', () => {
  it.each(Object.keys(HABITAT_SCENES))('%s keeps falls downstream and bridges across their channels', (id) => {
    const { content, tiles, slots } = habitat(id);
    for (const slot of slots) {
      const object = content.objects.objects[slot.fill.object];
      const fall = falls.has(slot.fill.object);
      if (!fall && !object.walkableDeck) continue;
      const tile = tiles.find((t) => t.id === slot.tileId)!;
      const flow = content.tiles.types[tile.typeId].waterFlow;
      if (!flow && !fall) continue
      expect(flow, slot.tileId).toBeDefined();
      const [x, z] = rotateLocal(flow![0], flow![1], tile.placement.rot);
      const length = Math.hypot(x, z);
      expect(length, slot.tileId).toBeGreaterThan(0);
      // Both authored waterfall meshes pour along local +Z. Bridge decks span their longest axis.
      if (fall) {
        const alignment = (Math.sin(slot.yaw) * x + Math.cos(slot.yaw) * z) / length;
        expect(alignment, slot.tileId + ' waterfall direction').toBeCloseTo(1, 6);
        const side = Math.abs(x) > Math.abs(z) ? x > 0 ? 'e' : 'w' : z > 0 ? 's' : 'n';
        expect(['joined', 'fall'], slot.tileId + ' downstream connection').toContain(tile.fluid?.[side]?.state);
      } else {
        const deck = object.walkableDeck!;
        const alongX = deck.size[0] >= deck.size[2];
        const dx = alongX ? Math.cos(slot.yaw) : Math.sin(slot.yaw);
        const dz = alongX ? -Math.sin(slot.yaw) : Math.cos(slot.yaw);
        expect((dx * x + dz * z) / length, slot.tileId + ' bridge span').toBeCloseTo(0, 6);
      }
    }
  });

  it.each(Object.keys(HABITAT_SCENES))('%s keeps every entrance connected to open ground', (id) => {
    const { content, tiles, slots } = habitat(id);
    const nav = new NavGrid(content, tiles, slots, buildPhysicalLayout(content, tiles, slots));
    const reachable = new Set(nav.components()[0]);
    for (const slot of slots) {
      const entrance = content.objects.objects[slot.fill.object].placement?.entrance;
      if (!entrance) continue;
      const [ex, ez] = entrance.offset, sin = Math.sin(slot.yaw), cos = Math.cos(slot.yaw);
      const x = slot.pos[0] + (ex * cos + ez * sin) * slot.scale;
      const z = slot.pos[2] + (-ex * sin + ez * cos) * slot.scale;
      const label = slot.tileId + '.' + slot.slotId;
      for (const fraction of [0, .075, .15, .225, .3]) {
        const cell = nav.cellAt(x + sin * fraction * nav.size, z + cos * fraction * nav.size);
        expect(cell?.walkable && reachable.has(cell), label + ' entrance approach').toBe(true);
      }
      let nearestDistance = Infinity, nearestDot = 0;
      for (const cell of nav.cells.values()) {
        if (!cell.walkable || cell.code !== 'p') continue;
        const distance = Math.hypot(cell.x - x, cell.z - z);
        if (distance < nearestDistance && distance > 0) {
          nearestDistance = distance;
          nearestDot = ((cell.x - x) * sin + (cell.z - z) * cos) / distance;
        }
      }
      if (nearestDistance < nav.size * 1.25) expect(nearestDot, label + ' path approach').toBeGreaterThanOrEqual(0);
    }
  });
});
