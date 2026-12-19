import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HABITAT_SCENES, parseSection } from '../src/core/content.ts';
import { resolveSlots, resolveTiles } from '../src/core/tiles.ts';
import { loadContent } from './helpers.ts';

interface ReviewedChange {
  tile: string;
  slot: string;
  object: string;
  after: { rot: number; offset: number[] };
}

const review = JSON.parse(fs.readFileSync('reports/production/habitat-facades/selection.json', 'utf8')) as {
  habitats: Record<string, { changes: ReviewedChange[] }>;
};
const latest = JSON.parse(fs.readFileSync('reports/production/tile-ownership/changes.json', 'utf8')) as
  { scene: string; tile: string; slot: string; object: string; after: { rot: number; offset: number[] } }[];
const content = loadContent();
const camera = content.environment.camera.presets[content.environment.camera.default];
const cameraYaw = camera.yaw * Math.PI / 180;
const changes = Object.entries(review.habitats).flatMap(([id, habitat]) => habitat.changes.map((change) => ({ id, ...change })));

describe('reviewed shelter facades', () => {
  it.each(changes)('$id $tile.$slot keeps its reviewed entrance visible', ({ id, tile, slot, object, after }) => {
    const scene = parseSection('scene', JSON.parse(fs.readFileSync('content/' + HABITAT_SCENES[id as keyof typeof HABITAT_SCENES].file, 'utf8')));
    if (!scene.ok) throw new Error(scene.error);
    const habitat = { ...content, scene: scene.value };
    const { tiles } = resolveTiles(habitat);
    const { slots } = resolveSlots(habitat, tiles);
    const placed = slots.find((entry) => entry.tileId === tile && entry.slotId === slot);
    const current = latest.find((entry) => entry.scene === id && entry.tile === tile && entry.slot === slot && entry.object === object)?.after ?? after;
    expect(placed?.fill.object).toBe(object);
    expect(placed?.fill.rot).toBe(current.rot);
    expect(placed?.fill.offset).toEqual(current.offset);
    expect(content.objects.objects[object].placement?.entrance).toBeDefined();
    expect(Math.cos(placed!.yaw - cameraYaw)).toBeGreaterThan(0);
  });
});
