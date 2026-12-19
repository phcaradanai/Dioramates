/**
 * Context-aware dialogue selection foundation (pure, language-independent): conditions, weights, deterministic picks.
 * The selector only chooses a variant whose `key` points at a real catalog line; it owns no English text and is not
 * wired into living-creature behaviour (the journal moments/personality lines remain today's real dialogue).
 */
import { describe, expect, it } from 'vitest';
import {
  DIALOGUE_CONDITIONS, dialogueVariantMatches, eligibleDialogue, selectDialogue, validateDialogueVariants, type DialogueVariant,
} from '../src/core/dialogue.ts';
import { SAFE_FALLBACKS } from '../src/i18n/core.ts';
import { t, type TranslationKey } from '../src/i18n/index.ts';

/** Authored catalog lines used as context variants; each key already exists in locales/en-US/dialogue.json. */
const VARIANTS: DialogueVariant[] = [
  { id: 'greet-any', key: 'dialogue.moment.greet_camera.first', weight: 1 },
  { id: 'greet-morning', key: 'dialogue.moment.call.first', when: { timeOfDay: 'morning' }, weight: 2 },
  { id: 'greet-rain-cozy', key: 'dialogue.moment.shelter_from_rain.first', when: { weather: 'rain', personality: ['curlet', 'puddlim'] }, weight: 2 },
  { id: 'greet-rain-any', key: 'dialogue.moment.splash_puddle.first', when: { weather: 'rain' }, weight: 1 },
  { id: 'greet-snow', key: 'dialogue.moment.notice_snow.first', when: { weather: 'snow' }, weight: 3 },
  { id: 'greet-night', key: 'dialogue.moment.stargaze.first', when: { timeOfDay: 'night', relationship: ['friend', 'close', 'best'] }, weight: 2 },
  { id: 'greet-garden-spring', key: 'dialogue.moment.play_in_leaves.first', when: { season: 'autumn', habitat: 'forest', mood: 'playful' }, weight: 1 },
  { id: 'never-matches', key: 'dialogue.moment.hiccups.first', when: { weather: 'thunderstorm' }, weight: 100 },
];

describe('dialogue context selection (language-independent)', () => {
  it('the shipped example variants are valid, refer to real catalog keys and are not wired to any text', () => {
    expect(validateDialogueVariants(VARIANTS)).toEqual([]);
    const safe = new Set(Object.values(SAFE_FALLBACKS));
    for (const v of VARIANTS) expect(safe.has(t(v.key as TranslationKey)), v.key).toBe(false);
    expect(DIALOGUE_CONDITIONS).toEqual(['weather', 'season', 'mood', 'personality', 'habitat', 'relationship', 'timeOfDay']);
  });

  it('matches only when every listed condition agrees (case-insensitive, any-of lists, missing context never matches)', () => {
    const cozy = VARIANTS[2]!;
    expect(dialogueVariantMatches(cozy, { weather: 'Rain', personality: 'Curlet' })).toBe(true);
    expect(dialogueVariantMatches(cozy, { weather: 'rain', personality: 'Puddlim' })).toBe(true);
    expect(dialogueVariantMatches(cozy, { weather: 'rain', personality: 'Noctule' })).toBe(false);
    expect(dialogueVariantMatches(cozy, { weather: 'rain' })).toBe(false); // required personality missing
    expect(dialogueVariantMatches(cozy, {})).toBe(false);
    expect(dialogueVariantMatches(VARIANTS[0]!, {})).toBe(true); // unconditional greeting always fits
    const night = VARIANTS[5]!;
    expect(dialogueVariantMatches(night, { timeOfDay: 'night', relationship: 'friend' })).toBe(true);
    expect(dialogueVariantMatches(night, { timeOfDay: 'night', relationship: 'new' })).toBe(false);
    expect(dialogueVariantMatches(night, { timeOfDay: 'dusk', relationship: 'friend' })).toBe(false);
    // A condition the context cannot supply never matches; unknown context fields are simply ignored.
    expect(dialogueVariantMatches(VARIANTS[1]!, { mood: 'happy' })).toBe(false);
    expect(dialogueVariantMatches(VARIANTS[1]!, { timeOfDay: 'morning', mood: 'happy', weather: 'clear' })).toBe(true);
  });

  it('keeps only eligible variants, in authored order, and never selects the impossible one', () => {
    expect(eligibleDialogue(VARIANTS, {}).map((v) => v.id)).toEqual(['greet-any']);
    expect(eligibleDialogue(VARIANTS, { weather: 'rain', personality: 'curlet' }).map((v) => v.id)).toEqual(['greet-any', 'greet-rain-cozy', 'greet-rain-any']);
    expect(eligibleDialogue(VARIANTS, { weather: 'snow' }).map((v) => v.id)).toEqual(['greet-any', 'greet-snow']);
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999, 1]) expect(selectDialogue(VARIANTS, { weather: 'snow' }, roll)?.id).not.toBe('never-matches');
    expect(selectDialogue(VARIANTS, { weather: 'thunderstorm' }, 0)?.id).toBe('greet-any');
    expect(selectDialogue([], {}, 0.5)).toBeNull();
  });

  it('picks by relative weight with a deterministic roll in [0, 1]: weights 1/2/3 map to fixed thirds', () => {
    const weighted: DialogueVariant[] = [
      { id: 'a', key: 'dialogue.moment.pet.first', weight: 1 },
      { id: 'b', key: 'dialogue.moment.call.first', weight: 2 },
      { id: 'c', key: 'dialogue.moment.stargaze.first', weight: 3 },
    ];
    expect(weighted.map((v) => selectDialogue(weighted, {}, 0)?.id)).toEqual(['a', 'a', 'a']);
    expect(selectDialogue(weighted, {}, 0.1)?.id).toBe('a'); // 0.6
    expect(selectDialogue(weighted, {}, 0.2)?.id).toBe('b'); // 1.2 → after a (1.0) lands in b
    expect(selectDialogue(weighted, {}, 0.49)?.id).toBe('b'); // 2.94
    expect(selectDialogue(weighted, {}, 0.5)?.id).toBe('c'); // 3.0 → after a+b (3.0) lands in c
    expect(selectDialogue(weighted, {}, 0.99)?.id).toBe('c');
    expect(selectDialogue(weighted, {}, 1)?.id).toBe('c'); // clamped to the last eligible
    expect(selectDialogue(weighted, {}, 7)?.id).toBe('c');
    expect(selectDialogue(weighted, {}, -3)?.id).toBe('a');
    expect(selectDialogue(weighted, {}, Number.NaN)?.id).toBe('a');
    // Determinism: same context + roll always chooses the same variant, in any authored order.
    for (let i = 0; i < 40; i++) {
      const roll = i / 40;
      expect(selectDialogue(weighted, {}, roll)?.id).toBe(selectDialogue(weighted, {}, roll)?.id);
    }
    // Sweeping the roll covers every eligible variant (no dead weights).
    expect(new Set(Array.from({ length: 100 }, (_, i) => selectDialogue(weighted, {}, i / 100)?.id))).toEqual(new Set(['a', 'b', 'c']));
  });

  it('treats an omitted weight as the documented default 1 and ignores explicit zero/negative weights', () => {
    const mixed: DialogueVariant[] = [
      { id: 'unweighted', key: 'dialogue.moment.pet.first' },
      { id: 'heavy', key: 'dialogue.moment.call.first', weight: 2 },
      { id: 'disabled', key: 'dialogue.moment.nap.first', weight: 0 },
      { id: 'invalid', key: 'dialogue.moment.hiccups.first', weight: -3 },
    ];
    // Pool = unweighted (1, default) + heavy (2) = total 3 → first third belongs to the omitted-weight variant.
    expect(selectDialogue(mixed, {}, 0)?.id).toBe('unweighted');
    expect(selectDialogue(mixed, {}, 0.32)?.id).toBe('unweighted');
    expect(selectDialogue(mixed, {}, 0.34)?.id).toBe('heavy');
    expect(selectDialogue(mixed, {}, 0.99)?.id).toBe('heavy');
    expect(new Set(Array.from({ length: 60 }, (_, i) => selectDialogue(mixed, {}, i / 60)?.id))).toEqual(new Set(['unweighted', 'heavy']));
    // A list of only disabled/invalid weights selects nothing (fail closed) instead of silently promoting a variant.
    expect(selectDialogue(mixed.slice(2), {}, 0.5)).toBeNull();
    // Omitted weights alone split evenly.
    const plain: DialogueVariant[] = [
      { id: 'p1', key: 'dialogue.moment.pet.first' },
      { id: 'p2', key: 'dialogue.moment.call.first' },
    ];
    expect(selectDialogue(plain, {}, 0)?.id).toBe('p1');
    expect(selectDialogue(plain, {}, 0.49)?.id).toBe('p1');
    expect(selectDialogue(plain, {}, 0.5)?.id).toBe('p2');
    expect(selectDialogue(plain, {}, 1)?.id).toBe('p2');
  });

  it('is context-aware for the design examples: rain comforts a Curlet, a Puddlim plays, night suits a friend', () => {
    const pick = (ctx: Record<string, string>, roll: number) => selectDialogue(VARIANTS, ctx, roll)?.id;
    expect(new Set(Array.from({ length: 20 }, (_, i) => pick({ weather: 'rain', personality: 'curlet' }, i / 20)))).toEqual(new Set(['greet-any', 'greet-rain-cozy', 'greet-rain-any']));
    expect(new Set(Array.from({ length: 20 }, (_, i) => pick({ weather: 'rain', personality: 'puddlim' }, i / 20)))).toEqual(new Set(['greet-any', 'greet-rain-cozy', 'greet-rain-any']));
    expect(new Set(Array.from({ length: 20 }, (_, i) => pick({ weather: 'rain', personality: 'noctule' }, i / 20)))).toEqual(new Set(['greet-any', 'greet-rain-any']));
    expect(new Set(Array.from({ length: 20 }, (_, i) => pick({ timeOfDay: 'night', relationship: 'close' }, i / 20)))).toEqual(new Set(['greet-any', 'greet-night']));
    expect(pick({ timeOfDay: 'night', relationship: 'new' }, 0.9)).toBe('greet-any');
    expect(pick({ season: 'autumn', habitat: 'forest', mood: 'playful' }, 0)).toBe('greet-any'); // weight 1 of total 2
    expect(new Set(Array.from({ length: 20 }, (_, i) => pick({ season: 'autumn', habitat: 'forest', mood: 'playful' }, i / 20)))).toEqual(new Set(['greet-any', 'greet-garden-spring']));
    expect(pick({ season: 'spring', habitat: 'forest', mood: 'playful' }, 1)).toBe('greet-any');
  });

  it('validateDialogueVariants fails closed on duplicate ids, bad keys, bad weights and unknown/empty conditions', () => {
    expect(validateDialogueVariants([
      { id: 'dup', key: 'dialogue.moment.pet.first' },
      { id: 'dup', key: 'dialogue.moment.call.first' },
      { id: 'bad-key', key: 'Not A Key' },
      { id: 'zero', key: 'dialogue.moment.nap.first', weight: 0 },
      { id: 'neg', key: 'dialogue.moment.nap.first', weight: -2 },
      { id: 'nan', key: 'dialogue.moment.nap.first', weight: Number.NaN },
      { id: 'cond', key: 'dialogue.moment.nap.first', when: { astrology: 'leo' } as never },
      { id: 'empty', key: 'dialogue.moment.nap.first', when: { weather: [] } },
    ])).toEqual(expect.arrayContaining([
      "duplicate variant id 'dup'", "variant 'bad-key' has an invalid catalog key", "variant 'zero' weight must be a finite number > 0", "variant 'neg' weight must be a finite number > 0",
      "variant 'nan' weight must be a finite number > 0", "variant 'cond' uses unknown condition 'astrology'", "variant 'empty' condition 'weather' allows no values",
    ]));
  });
});
