/**
 * Garden visits (pure): small, rare, optional happenings in the living world — a soft rain, a dew shower, a golden sunset.
 * They are never chores or timers the player must meet: nothing expires, nothing is missed, a visit only adds a warm
 * line to the journal, a little weather or sparkle in the diorama, and a small dew gift. Scheduling counts live play
 * time only (the host feeds capped ticks), so being away never queues events. Rules come from the host (the trial profile
 * today, never final balance); the engine itself holds no numbers.
 */
export interface GardenEventEffect {
  /** Weather played for a while through the shared Weather preview slot. */
  readonly weather?: { readonly mode: 'rain' | 'snow'; readonly intensity: number; readonly seconds: number };
  /** Sparkling dew popups over the awake creatures. */
  readonly dewBurst?: number;
}
export interface GardenEventRule {
  readonly id: string;
  readonly label: string;
  /** Warm journal line. */
  readonly line: string;
  /** One-line toast shown when it happens. */
  readonly toast: string;
  readonly weight: number;
  /** Local-clock hour window [from, to); wraps midnight when from > to. */
  readonly hours?: readonly [number, number];
  /** Only while no precipitation is falling (weather events never stack on weather). */
  readonly dryOnly?: boolean;
  readonly effect?: GardenEventEffect;
  /** Gift, in minutes of the current dew income. */
  readonly giftMinutes: number;
}
export interface GardenEventRules {
  /** Seconds of live play before the first visit, then the random gap range between visits. */
  readonly firstAfterSeconds: number;
  readonly gapSeconds: readonly [number, number];
  /** Retry delay when nothing fits the moment (wrong hour, still raining). */
  readonly retrySeconds: number;
  readonly minGift: number;
  readonly events: readonly GardenEventRule[];
}
export interface GardenContext { readonly hour: number; readonly precipitating: boolean }

export function validateGardenRules(r: GardenEventRules): string[] {
  const errs: string[] = [];
  if (!(r.firstAfterSeconds >= 0)) errs.push('firstAfterSeconds');
  if (!(r.gapSeconds[0] >= 1 && r.gapSeconds[1] >= r.gapSeconds[0])) errs.push('gapSeconds');
  if (!(r.retrySeconds >= 1)) errs.push('retrySeconds');
  if (!r.events.length) errs.push('events');
  const seen = new Set<string>();
  for (const e of r.events) {
    if (!e.id || seen.has(e.id) || e.id === '__proto__' || e.id === 'constructor' || e.id === 'prototype') errs.push('id ' + e.id);
    seen.add(e.id);
    if (!(e.weight > 0) || !(e.giftMinutes >= 0)) errs.push('weights ' + e.id);
    if (e.hours && (e.hours[0] < 0 || e.hours[0] > 24 || e.hours[1] < 0 || e.hours[1] > 24)) errs.push('hours ' + e.id);
  }
  return errs;
}

export function inHours(hours: readonly [number, number] | undefined, hour: number): boolean {
  if (!hours) return true;
  const [a, b] = hours;
  return a <= b ? hour >= a && hour < b : hour >= a || hour < b;
}

/** Eligible events for the moment, weighted; kinds not yet seen are twice as likely so a new player meets the variety first. */
export function eligibleEvents(rules: GardenEventRules, ctx: GardenContext, seenCounts: Readonly<Record<string, number>>): { rule: GardenEventRule; weight: number }[] {
  return rules.events
    .filter((e) => inHours(e.hours, ctx.hour) && !(e.dryOnly && ctx.precipitating) && !(e.effect?.weather && ctx.precipitating))
    .map((rule) => ({ rule, weight: rule.weight * (Object.hasOwn(seenCounts, rule.id) && seenCounts[rule.id] > 0 ? 1 : 2) }));
}

export function pickEvent(rules: GardenEventRules, ctx: GardenContext, seenCounts: Readonly<Record<string, number>>, roll: number): GardenEventRule | null {
  const pool = eligibleEvents(rules, ctx, seenCounts);
  const total = pool.reduce((s, p) => s + p.weight, 0);
  if (!pool.length || total <= 0) return null;
  let at = Math.min(0.999999, Math.max(0, roll)) * total;
  for (const p of pool) { at -= p.weight; if (at < 0) return p.rule; }
  return pool[pool.length - 1].rule;
}

/** Seconds until the next visit attempt. */
export const nextGapSeconds = (rules: GardenEventRules, roll: number): number =>
  rules.gapSeconds[0] + Math.min(1, Math.max(0, roll)) * (rules.gapSeconds[1] - rules.gapSeconds[0]);

export const giftDew = (rules: GardenEventRules, rule: GardenEventRule, ratePerMinute: number): number =>
  rule.giftMinutes <= 0 ? 0 : Math.max(rules.minGift, Math.round(rule.giftMinutes * Math.max(0, ratePerMinute)));
