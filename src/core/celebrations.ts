/**
 * Player-hosted celebrations (pure): the optional Experience Economy. The player spends dew on a small gathering for the
 * friends who are awake — a picnic, a blossom walk, a lantern evening. It is never a chore, never required for anyone's
 * well-being, never a profit loop (nothing pays dew back) and has no timers that expire: it only makes a memory (a Journal
 * line, a little closer bond for everyone who came) and a moment in the diorama built from existing effects.
 * Rules come from the host (the isolated trial profile today); the engine holds no prices.
 */
import { inHours } from './gardenEvents.ts';

export interface CelebrationEffect {
  /** Emotes cycled over the guests, in order. */
  readonly emotes: readonly string[];
  readonly petals: number;
  readonly sparkles: number;
  /** Guests walk to a spot together and linger there. */
  readonly gather: boolean;
  /** Metres of ring circumference per guest, so a big roster spreads out instead of stacking up (minimum ring radius 0.55 m). */
  readonly gatherSpacing?: number;
}
export interface CelebrationRule {
  readonly id: string;
  readonly label: string;
  readonly blurb: string;
  readonly dewCost: number;
  /** How long the gathering lasts (seconds of live play). */
  readonly seconds: number;
  /** Extra bond points each guest earns. */
  readonly bondPoints: number;
  /** Local-clock hour window [from, to); the gathering waits for the right time of day. */
  readonly hours?: readonly [number, number];
  /** Journal line; `{names}` is the guests. */
  readonly line: string;
  readonly effect: CelebrationEffect;
}
export interface CelebrationRules { readonly celebrations: readonly CelebrationRule[] }

export type CelebrationBlock = 'poor' | 'nobody' | 'busy' | 'hour';

export function validateCelebrationRules(r: CelebrationRules): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();
  for (const c of r.celebrations) {
    if (!c.id || seen.has(c.id) || c.id === '__proto__' || c.id === 'constructor' || c.id === 'prototype') errs.push('id ' + c.id);
    seen.add(c.id);
    if (!(c.dewCost >= 0) || !(c.seconds >= 5) || !(c.bondPoints >= 0)) errs.push('numbers ' + c.id);
    if (!c.line.includes('{names}')) errs.push('line needs {names} ' + c.id);
    if (!c.effect.emotes.length) errs.push('emotes ' + c.id);
  }
  if (!r.celebrations.length) errs.push('celebrations');
  return errs;
}

/** Why a celebration cannot start right now (null = it can). */
export function celebrationBlock(c: CelebrationRule, ctx: { hour: number; guests: number; dew: number; running: boolean }): CelebrationBlock | null {
  if (ctx.running) return 'busy';
  if (ctx.guests < 1) return 'nobody';
  if (c.hours && !inHours(c.hours, ctx.hour)) return 'hour';
  if (ctx.dew < c.dewCost) return 'poor';
  return null;
}

export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? 'Someone';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
