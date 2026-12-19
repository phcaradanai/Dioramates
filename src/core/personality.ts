/**
 * Creature personalities (continuation 17): the CANDIDATE identity text for every body form, and the small individual
 * taste each friend gets from their id. Pure and deterministic. Text and numbers are trial candidates for Human review
 * (they live in the isolated trial profile); nothing here changes approved art, economy or the shipping runtime.
 */
export interface PersonalityCandidate {
  /** The established identity word (E12 summary): Gardener, Explorer, Water Lover, Comforter, Dreamer, Night Wanderer, Treasure Finder. */
  talent: string;
  summary: string;
  traits: string[];
  likes: string[];
  quirks: string[];
  /** Behaviour id → how much more (or less) this body form leans toward it. 1 = unchanged. */
  bias: Record<string, number>;
}
export type PersonalityRules = Record<string, PersonalityCandidate>;

const STRUCTURAL = new Set(['wander', 'night_sleep', 'idle_sit']);

/** How strongly each friend's two personal favourites are boosted on top of the species lean. */
export const INDIVIDUAL_BOOST = 1.3;

export function validatePersonalities(rules: PersonalityRules, behaviorIds: readonly string[]): string[] {
  const known = new Set(behaviorIds);
  const errors: string[] = [];
  for (const [species, p] of Object.entries(rules)) {
    if (!p.talent.trim() || !p.summary.trim()) errors.push(`${species}: talent and summary are required`);
    if (!p.quirks.length) errors.push(`${species}: at least one quirk`);
    for (const [id, k] of Object.entries(p.bias)) {
      if (!known.has(id)) errors.push(`${species}: unknown behaviour '${id}'`);
      if (!(k >= 0.5 && k <= 2)) errors.push(`${species}: bias ${id}=${k} outside 0.5..2`);
    }
  }
  return errors;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** The behaviour weights for one friend: the species lean, plus two behaviours their id makes personal favourites. */
export function individualBias(p: PersonalityCandidate | undefined, creatureId: string, behaviorIds: readonly string[]): Record<string, number> {
  if (!p) return {};
  const out: Record<string, number> = { ...p.bias };
  // Personal favourites come from the things a friend can happily do (never plain wandering or the night's sleep).
  const pool = behaviorIds.filter((id) => !STRUCTURAL.has(id) && (p.bias[id] ?? 1) >= 1).slice().sort();
  if (pool.length >= 2) {
    const a = hash(creatureId) % pool.length;
    let b = hash(creatureId + '#') % (pool.length - 1);
    if (b >= a) b++;
    for (const i of [a, b]) out[pool[i]] = (out[pool[i]] ?? 1) * INDIVIDUAL_BOOST;
  }
  return out;
}

/** The one quirk this friend shows on their card (stable per id). */
export function quirkOf(p: PersonalityCandidate | undefined, creatureId: string): string | undefined {
  if (!p?.quirks.length) return undefined;
  return p.quirks[hash(creatureId + '~') % p.quirks.length];
}
