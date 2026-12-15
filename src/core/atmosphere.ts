/**
 * Per-habitat atmosphere profiles (H03 Autumn Hollow and later seasonal habitats).
 *
 * The values live in `content/scenes/<scene>.json -> atmosphere` and overlay the shared `environment` values for one
 * world only. Nothing here mutates `content.environment`; scenes without a profile keep the exact global defaults
 * (and H01/H02/Forest save snapshots and visuals are untouched).
 */
import type { Content } from './schema.ts';

type Atmosphere = NonNullable<Content['scene']['atmosphere']>;
type Env = Content['environment']['vfx'];
export type LeavesConfig = Env['leaves'];
export type FloatingConfig = Env['floating'];

/** Shared falling-leaf field overlaid with the habitat's authored overrides. Pure: returns a new object. */
export function atmosphereLeaves(base: LeavesConfig, atmosphere: Atmosphere | undefined): LeavesConfig {
  return { ...base, ...(atmosphere?.leaves ?? {}) };
}

/** Shared floating-debris pool overlaid with the habitat's authored overrides. Pure: returns a new object. */
export function atmosphereFloating(base: FloatingConfig, atmosphere: Atmosphere | undefined): FloatingConfig {
  return { ...base, ...(atmosphere?.floating ?? {}) };
}

/** Initial world-clock hour for a scene: the habitat's authored hour when present, otherwise the shared clock start. */
export function atmosphereStartHour(globalStartHour: number, atmosphere: Atmosphere | undefined): number {
  return atmosphere?.startHour ?? globalStartHour;
}
