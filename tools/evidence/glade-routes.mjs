import fs from 'node:fs';
import { fresh } from '../../tests/helpers.ts';
import { resolveSlots, resolveTiles } from '../../src/core/tiles.ts';
import { buildPhysicalLayout } from '../../src/core/physical.ts';
import { NavGrid } from '../../src/core/nav.ts';
import { SceneSchema } from '../../src/core/schema.ts';

const c = fresh(), audit = {};
for (const file of fs.readdirSync('content/scenes').filter(f => f.endsWith('.json'))) {
  c.scene = SceneSchema.parse(JSON.parse(fs.readFileSync('content/scenes/'+file)));
  const { tiles } = resolveTiles(c);
  const { slots } = resolveSlots(c, tiles);
  const sizes = nav => nav.components().map(group => group.length).sort((a,b) => b-a);
  const layout = buildPhysicalLayout(c,tiles,slots);
  const base = new NavGrid(c,tiles,slots,layout);
  const result = audit[c.scene.meta.id] = { baseline: sizes(new NavGrid(c,tiles,slots)) };
  for (const [species, f] of Object.entries(c.families.families)) {
    const nav = NavGrid.forBody(c, tiles, slots, layout, base, { ...f.collider, bodyRadius:f.travel.bodyRadius });
    result[species] = { components: sizes(nav), tight: [...nav.cells.values()].filter(cell=>cell.tight).length };
  }
}
console.log(JSON.stringify(audit,null,2));
