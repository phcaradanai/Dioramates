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

/**
 * How much dawn mist there is at a clock hour (0..1): it gathers from hours[0], is thickest at hours[1] and has burnt off
 * by hours[2], with smooth ease in and out. Pure, so the timing is testable (ADR 0063).
 */
export function mistAmount(hour: number, hours: readonly [number, number, number]): number {
  const [start, peak, end] = hours;
  if (!(start < peak && peak < end)) return 0;
  const s = (x: number) => x * x * (3 - 2 * x);
  if (hour <= start || hour >= end) return 0;
  return hour <= peak ? s((hour - start) / (peak - start)) : s(1 - (hour - peak) / (end - peak));
}
