/**
 * Settling to face the viewer (Milestone 02, "readable at desktop-corner size").
 *
 * A resting creature that happens to stand with its back to the camera is a brown dome with a stick on it. The
 * face is the character, so when it pauses it sometimes turns to show it, the way a pet turns to see who is
 * there. Pure and deterministic: the agent supplies the camera direction and the shared seeded `Rng`.
 */
import type { CreatureDefT } from './schema.ts';
import { wrapAngle, type Rng } from './rng.ts';

export type FacingDef = CreatureDefT['motion']['facing'];

const RAD = Math.PI / 180;

/**
 * The yaw an idle creature settles to, or `null` when it should stay as it is (feature off, declined by
 * `chance`, or already facing roughly that way). `toCamera` is the yaw that points straight at the lens. The
 * creature settles a little off that line, either side, because a three-quarter view shows the face and the
 * silhouette together while a dead-on stare reads flat.
 */
export function settleYaw(f: FacingDef, yaw: number, toCamera: number, rng: Rng): number | null {
  if (!f.enabled) return null;
  // draw in a fixed order so the stream stays deterministic whether or not it declines
  const roll = rng.next();
  const off = rng.range(f.offsetDeg[0], f.offsetDeg[1]) * RAD * (rng.next() < 0.5 ? -1 : 1);
  if (roll >= f.chance) return null;
  const target = wrapAngle(toCamera + off);
  return Math.abs(wrapAngle(target - yaw)) < f.minTurnDeg * RAD ? null : target;
}

/** How far (rad, 0..π) a creature is turned away from looking at the camera: 0 = face on, π = back to the lens. */
export function awayFromCamera(yaw: number, toCamera: number): number {
  return Math.abs(wrapAngle(toCamera - yaw));
}
