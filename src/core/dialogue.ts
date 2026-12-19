/**
 * Context-aware dialogue selection foundation (pure, language-independent).
 *
 * This is the seam for future multi-variant, context-aware creature lines (greetings, weather/season reactions, mood and
 * relationship flavour). It deliberately owns **no English text**: a variant names a stable catalog key
 * (`dialogue.*`) plus optional conditions and a weight; the caller passes the current context and a deterministic roll
 * in [0, 1). The selected variant's key is rendered with `t(key, params)`, so adding a language or a line is a catalog
 * change only. Nothing here touches the world, RNG, saves or behaviour: today's real dialogue remains the journal moment
 * and personality lines in `locales/<locale>/dialogue.json` (e.g. the greeting `dialogue.moment.greet_camera.first`);
 * wiring this selector into living-creature behaviour is a separate, explicit product step.
 *
 * Key convention for context variants:
 *   dialogue.climate.<phenomenon>.<mood>     e.g. dialogue.climate.rain.wonder
 *   dialogue.greeting.<timeOfDay|weather>    e.g. dialogue.greeting.morning
 *   dialogue.season.<season>.<species>       e.g. dialogue.season.autumn.curlet
 * Any catalog key works (`variant.key` is just a `dialogue.*` key); the catalog validator/reviewer keeps the family
 * coherent. Example variants (not shipped, not wired):
 *   { id: 'rain-wonder', key: 'dialogue.climate.rain.wonder', when: { weather: 'rain', personality: ['curlet', 'puddlim'] }, weight: 2 }
 *   { id: 'evening-calm', key: 'dialogue.climate.clear.dusk', when: { weather: 'clear', timeOfDay: 'dusk' }, weight: 1 }
 */

export const DIALOGUE_CONDITIONS = ['weather', 'season', 'mood', 'personality', 'habitat', 'relationship', 'timeOfDay'] as const;
export type DialogueCondition = (typeof DIALOGUE_CONDITIONS)[number];

/** The moment's facts a variant may test. Every field is optional; a required condition with no context value never matches. */
export type DialogueContext = Partial<Record<DialogueCondition, string>>;

/** One allowed value, or any of several (e.g. `personality: ['curlet', 'puddlim']`). */
export type DialogueMatch = string | readonly string[];
export type DialogueWhen = Partial<Record<DialogueCondition, DialogueMatch>>;

export interface DialogueVariant {
  /** Stable id for tests, analytics and content review; unique within a variant list. */
  readonly id: string;
  /** Stable catalog key holding the localized line (`dialogue.*`). */
  readonly key: string;
  /** All listed conditions must match; omitted conditions are unconstrained. */
  readonly when?: DialogueWhen;
  /** Relative weight among eligible variants (default 1, must be a finite number > 0). */
  readonly weight?: number;
}

const CONDITION_SET: ReadonlySet<string> = new Set(DIALOGUE_CONDITIONS);
const KEY_RE = /^[a-z][A-Za-z0-9_]*(?:\.[a-z0-9][A-Za-z0-9_-]*)+$/;

function normalise(value: string): string {
  return String(value ?? '').trim().toLowerCase();
}

/** Does one variant's `when` accept the given context? An empty context only matches unconditional variants. */
export function dialogueVariantMatches(variant: DialogueVariant, context: DialogueContext = {}): boolean {
  const when = variant.when;
  if (!when) return true;
  for (const [condition, match] of Object.entries(when)) {
    if (!CONDITION_SET.has(condition) || match === undefined) return false;
    const actual = context[condition as DialogueCondition];
    if (typeof actual !== 'string' || !normalise(actual)) return false;
    const allowed = (Array.isArray(match) ? match : [match as string]).map(normalise).filter(Boolean);
    if (!allowed.includes(normalise(actual))) return false;
  }
  return true;
}

/** Eligible variants in authored order (stable tie-break for deterministic selection). */
export function eligibleDialogue(variants: readonly DialogueVariant[], context: DialogueContext = {}): DialogueVariant[] {
  return variants.filter((v) => !!v && typeof v.key === 'string' && dialogueVariantMatches(v, context));
}

/**
 * Pick one eligible variant with a deterministic weighted roll in [0, 1). Returns null when nothing fits.
 * The roll is clamped and only consumes the caller's value; the same inputs always choose the same variant.
 */
export function selectDialogue(variants: readonly DialogueVariant[], context: DialogueContext = {}, roll = 0): DialogueVariant | null {
  // Missing weight means the documented default 1; an explicit non-positive or non-finite weight stays 0 (fail closed).
  const pool = eligibleDialogue(variants, context).map((variant) => ({
    variant,
    weight: variant.weight === undefined ? 1 : typeof variant.weight === 'number' && Number.isFinite(variant.weight) && variant.weight > 0 ? variant.weight : 0,
  }));
  const total = pool.reduce((sum, p) => sum + p.weight, 0);
  if (!(total > 0)) return null;
  const raw = typeof roll === 'number' && Number.isFinite(roll) ? Math.min(1, Math.max(0, roll)) : 0;
  // roll = 1 lands on the last eligible variant; the tiny nudge keeps an exact boundary inside the pool.
  let at = (raw >= 1 ? 0.999999999 : raw) * total;
  for (const p of pool) {
    if (p.weight <= 0) continue;
    at -= p.weight;
    if (at < 0) return p.variant;
  }
  for (let i = pool.length - 1; i >= 0; i--) if (pool[i].weight > 0) return pool[i].variant;
  return null;
}

/** Sanity check for authored variant lists (duplicate ids, invalid keys, bad weights/conditions). Fail-closed: returns errors, never throws. */
export function validateDialogueVariants(variants: readonly DialogueVariant[]): string[] {
  const errors: string[] = [];
  if (!Array.isArray(variants)) return ['variants must be an array'];
  const ids = new Set<string>();
  for (const v of variants) {
    const id = typeof v?.id === 'string' ? v.id : '';
    if (!id) { errors.push('variant without an id'); continue; }
    if (ids.has(id)) errors.push(`duplicate variant id '${id}'`);
    ids.add(id);
    if (typeof v.key !== 'string' || !KEY_RE.test(v.key)) errors.push(`variant '${id}' has an invalid catalog key`);
    if (v.weight !== undefined && !(typeof v.weight === 'number' && Number.isFinite(v.weight) && v.weight > 0)) errors.push(`variant '${id}' weight must be a finite number > 0`);
    if (v.when) {
      for (const [condition, match] of Object.entries(v.when)) {
        if (!CONDITION_SET.has(condition)) { errors.push(`variant '${id}' uses unknown condition '${condition}'`); continue; }
        const values = (Array.isArray(match) ? match : [match as string]).map(normalise).filter(Boolean);
        if (!values.length) errors.push(`variant '${id}' condition '${condition}' allows no values`);
      }
    }
  }
  return errors;
}
