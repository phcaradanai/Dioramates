/**
 * Gait (Bible 06): where the feet go while the creature walks.
 *
 * The walk clip decides WHEN each foot lifts (footL / footR); this decides WHERE it is along the walking
 * direction, so a planted foot stays planted on the ground while the body travels over it, instead of skating
 * along with the body.
 *
 * It is stateless: a pure function of the walk-cycle phase, the ground speed and the cycle period.
 *   stance: the foot slides backward under the body at exactly the body's speed (so its world position holds);
 *   swing:  it travels forward, eased in and out, to where it will land.
 * The reach is a = speed × period × stanceShare / 2, half the distance the body covers while one foot is
 * down, centred on the foot's home. The lock therefore holds at every speed and shrinks to nothing at rest.
 */

export interface GaitDef {
  enabled: boolean;
  /** Per foot: the part of the walk cycle [start, end) it is in the air, as fractions of the cycle */
  swing: readonly (readonly [number, number])[];
  /** Furthest a foot may travel from its home, either way (u) */
  maxReach: number;
  /** Where in the cycle a walk starts from rest (see the schema) */
  startPhase: number;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Half the stance travel (u): how far ahead of its home a foot lands, and how far behind it lifts. */
export function gaitReach(def: GaitDef, speed: number, period: number): number {
  if (!def.enabled || speed <= 0 || period <= 0) return 0;
  const win = def.swing[0] ?? [0, 0.5];
  const stanceShare = 1 - Math.min(0.95, Math.max(0.05, win[1] - win[0]));
  return Math.min(def.maxReach, (speed * period * stanceShare) / 2);
}

/**
 * The foot's offset from home along the walking direction (u; + = ahead of the body's home position).
 * `phase` is the walk-cycle phase 0..1, `win` this foot's swing window, `reach` from gaitReach().
 */
export function footReach(phase: number, win: readonly [number, number], reach: number): number {
  if (reach === 0) return 0;
  const p = ((phase % 1) + 1) % 1;
  const [s, e] = win;
  const span = Math.max(1e-3, e - s);
  if (p >= s && p < e) return -reach + 2 * reach * smooth((p - s) / span);
  // stance: from +reach (just landed) down to -reach (about to lift), linearly with time
  const sinceLanding = p >= e ? p - e : p + (1 - e);
  return reach - (2 * reach * sinceLanding) / Math.max(1e-3, 1 - span);
}

/** True while this foot is in the air at this walk-cycle phase. */
export function inSwing(phase: number, win: readonly [number, number]): boolean {
  const p = ((phase % 1) + 1) % 1;
  return p >= win[0] && p < win[1];
}
