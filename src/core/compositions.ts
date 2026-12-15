import type { SceneT } from './schema.ts';

/** Swap only the placement buffer. Creature identity, weather, seed and progression stay shared. */
export function activateComposition(scene: SceneT, id: string): void {
  const bank = scene.compositions;
  if (!bank || id === bank.active || !Object.hasOwn(bank.layouts, id)) return;
  const next = bank.layouts[id];
  if (!next.tiles) return;
  bank.layouts[bank.active].tiles = scene.tiles;
  scene.tiles = next.tiles;
  delete next.tiles;
  bank.active = id;
}
