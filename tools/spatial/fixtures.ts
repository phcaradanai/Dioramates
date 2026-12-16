/**
 * Spatial-integrity fixtures shared by the measurement script and the tests: every registered habitat scene as its own
 * Content, and the connected 36-tile world composed from the habitats named by `environment.world.slots`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseContent, parseSection, HABITAT_SCENES } from '../../src/core/content.ts';
import { composeWorldContent, habitatsFromSlots, worldLayoutConfig } from '../../src/core/worldLayout.ts';
import type { Content } from '../../src/core/schema.ts';
import { DIRS, readAllRaw, type Channel } from '../content-io.ts';

export interface HabitatFixtures {
  base: Content;
  habitats: Record<string, Content>;
  world: Content | null;
  worldTiles: number;
}

export function loadHabitatFixtures(channel: Channel = 'working'): HabitatFixtures {
  const { content: base, issues } = parseContent(readAllRaw(channel));
  if (!base) throw new Error(`content failed to parse: ${issues.map((i) => i.message).join('; ')}`);
  const scenes: Record<string, Content['scene']> = {};
  const habitats: Record<string, Content> = {};
  for (const [id, entry] of Object.entries(HABITAT_SCENES)) {
    if (id === 'forest-glade') {
      scenes[id] = base.scene;
      habitats[id] = base;
      continue;
    }
    const file = path.join(DIRS[channel], entry.file);
    if (!fs.existsSync(file)) continue;
    const parsed = parseSection('scene', JSON.parse(fs.readFileSync(file, 'utf8')));
    if (!parsed.ok) throw new Error(`${id}: ${parsed.error}`);
    scenes[id] = parsed.value;
    habitats[id] = { ...base, scene: parsed.value };
  }
  const { atmosphereFrom } = worldLayoutConfig(base);
  const { habitats: placed } = habitatsFromSlots(base, scenes);
  if (!placed.length) return { base, habitats, world: null, worldTiles: 0 };
  const { content, composition } = composeWorldContent(base, placed, { atmosphereFrom, title: 'World Lab - connected habitats' });
  const parsed = parseSection('scene', composition.scene);
  if (!parsed.ok) throw new Error(`world: ${parsed.error}`);
  void content;
  return { base, habitats, world: { ...base, scene: parsed.value }, worldTiles: composition.totalTiles };
}
