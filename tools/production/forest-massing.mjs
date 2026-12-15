// Emit editable Blender blockouts from the same tile cells and prop envelopes the game uses.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Object3D, Vector3 } from 'three';
import { activateComposition } from '../../src/core/compositions.ts';
import { parseContent } from '../../src/core/content.ts';
import { cellCenterLocal, resolveSlots, resolveTiles, waterRect } from '../../src/core/tiles.ts';
import { MaterialLibrary, createWorldUniforms } from '../../src/render/materials.ts';
import { PropFactory } from '../../src/render/props.ts';
import { readAllRaw } from '../content-io.ts';
import { blenderExecutable } from './blender.mjs';

const { content, issues } = parseContent(readAllRaw());
assert.ok(content?.scene.compositions, JSON.stringify(issues));
const std = content.standards.tile;
const out = resolve('reports/tmp/m05/massing');
const materials = new MaterialLibrary(content, createWorldUniforms());
const props = new PropFactory(content, materials);
const color = (material) => materials.color(materials.resolveDef(material).color).toArray();
const waterColor = materials.color(content.environment.vfx.water.shallow).toArray();
const pathColor = color(content.tiles.path.materials[0]);
const layouts = [];
const center = new Vector3(), size = new Vector3();
const { width, height } = content.desktop.window;
for (const [id, layout] of Object.entries(content.scene.compositions.layouts)) {
  activateComposition(content.scene, id);
  const { tiles } = resolveTiles(content);
  const { slots } = resolveSlots(content, tiles);
  const masses = [];
  for (const t of tiles) {
    const [x, y, z] = t.origin;
    masses.push({ name: t.id, shape: 'box', at: [x, (y - std.baseDepth) / 2, z], size: [std.size - std.gap, y + std.baseDepth, std.size - std.gap], color: color(content.tiles.types[t.typeId].cap) });
    const water = waterRect(t.cells);
    if (water) {
      const [x0, z0] = cellCenterLocal(water.c0, water.r0, content.standards);
      const [x1, z1] = cellCenterLocal(water.c1, water.r1, content.standards);
      const cell = std.size / std.cellsPerSide;
      masses.push({ name: 'Pond opening', shape: 'oval', at: [x + (x0 + x1) / 2, y + 0.01, z + (z0 + z1) / 2], size: [x1 - x0 + cell, 0.04, z1 - z0 + cell], color: waterColor });
    }
    t.cells.forEach((row, r) => [...row].forEach((type, c) => {
      if (type !== 'p') return;
      const [dx, dz] = cellCenterLocal(c, r, content.standards);
      const side = std.size / std.cellsPerSide * 0.8;
      masses.push({ name: 'Path rhythm', shape: 'box', at: [x + dx, y + 0.01, z + dz], size: [side, 0.022, side], color: pathColor });
    }));
  }
  for (const s of slots) {
    const name = s.fill.object;
    for (const { material, geometry } of props.geometry(name, s.variant)) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      box.getSize(size).multiplyScalar(s.scale);
      if (Math.min(size.x, size.y, size.z) < 1e-5) continue;
      box.getCenter(center).multiplyScalar(s.scale).applyAxisAngle(Object3D.DEFAULT_UP, s.yaw);
      const wood = material.includes('bark') || material.includes('wood');
      masses.push({ name: `${s.tileId}.${s.slotId} ${name} ${material}`, shape: wood ? 'box' : 'oval', at: s.pos.map((v, i) => v + center.getComponent(i)), size: size.toArray(), yaw: s.yaw, color: color(material) });
    }
  }
  layouts.push({ id, label: layout.label, masses });
}
props.dispose();
mkdirSync(out, { recursive: true });
const input = join(out, 'massing.json');
const camera = content.environment.camera;
writeFileSync(input, JSON.stringify({ layouts, view: camera.presets[camera.default], width, height }));
const result = spawnSync(blenderExecutable(), ['-b', '-t', '4', '--disable-autoexec', '--python-exit-code', '1', '--python', resolve('tools/production/forest-massing.py'), '--', input], { stdio: 'inherit', windowsHide: true });
if (result.error) throw result.error;
assert.equal(result.status, 0, 'Blender massing render failed');
