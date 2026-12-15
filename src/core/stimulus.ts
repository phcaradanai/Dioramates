/**
 * Stimuli (Bible 05): how a thing that happens in the world becomes something the creature notices.
 *
 * A leaf or petal reaching the ground is a stimulus. A reaction with a `trigger` listens for it. Whether the
 * creature notices is a function of how close it landed, how curious the creature is, and what it is doing, so the
 * same leaf is noticed by a curious creature on a walk and ignored by a bored one in the middle of a pond game. Pure
 * and Node-testable; the agent only supplies the facts.
 */
import type { ReactionTriggerT } from './schema.ts';
import { clamp } from './rng.ts';

export interface PerceiverState {
  /** distance from the creature to where the stimulus happened (u) */
  dist: number;
  /** its curiosity need, 0..1 */
  curiosity: number;
  sleeping: boolean;
  /** what it is doing now, or null between behaviours */
  current: { kind: 'behavior' | 'reaction'; id: string } | null;
}

export type NoticeBlock = 'far' | 'asleep' | 'reacting' | 'busy';

/** Why a stimulus cannot be noticed right now, or null if it can (then `noticeChance` says how likely it is). */
export function noticeBlock(t: ReactionTriggerT, s: PerceiverState): NoticeBlock | null {
  if (s.dist > t.radius) return 'far';
  if (s.sleeping) return 'asleep';
  if (s.current) {
    if (s.current.kind === 'reaction') return 'reacting'; // one reaction at a time
    if (!t.interrupts.includes(s.current.id)) return 'busy'; // busy with something it would not put down
  }
  return null;
}

/** Probability that this stimulus is noticed right now (0 = it cannot be). */
export function noticeChance(t: ReactionTriggerT, s: PerceiverState): number {
  if (noticeBlock(t, s)) return 0;
  const curious = 1 - t.curiosity + t.curiosity * 2 * s.curiosity; // a neutral creature (0.5) leaves the chance as it is
  const near = 1 - t.falloff * (s.dist / t.radius) ** 2;
  return clamp(t.chance * curious * near, 0, 1);
}
