/**
 * Context-aware dialogue foundation: selection is pure and language-independent; selected lines are
 * rendered from Thai/English catalogs with named parameters. Covers weather/mood/personality/
 * season/habitat/relationship/time-of-day conditions, multiple weighted variants, deterministic
 * rolls and future authoring validation without wiring any new living-creature gameplay.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  DIALOGUE_CONDITIONS, dialogueVariantMatches, eligibleDialogue, selectDialogue, validateDialogueVariants, type DialogueVariant,
} from '../src/core/dialogue.ts';
import { getLocale, setLocale, t, type TranslationKey } from '../src/i18n/index.ts';

const EN = 'en-US';
const TH = 'th-TH';
afterEach(() => setLocale(EN));

/** Example future lines mapped onto existing dialogue catalog keys (real key families; no new shipped gameplay). */
const VARIANTS: DialogueVariant[] = [
  { id: 'rain-happy', key: 'dialogue.moment.greet_camera.first', when: { weather: 'rain', mood: 'happy' }, weight: 2 },
  { id: 'rain-curlet-puddlim', key: 'dialogue.moment.pet.first', when: { weather: ['rain', 'storm'], personality: ['curlet', 'puddlim'] }, weight: 1 },
  { id: 'autumn-curlet', key: 'dialogue.moment.play_in_leaves.first', when: { season: 'autumn', personality: 'curlet', habitat: 'autumn-hollow' } },
  { id: 'shy-noctule', key: 'dialogue.moment.rest_in_shade.first', when: { personality: 'noctule', relationship: 'new' } },
  { id: 'dusk-any', key: 'dialogue.moment.greet_camera.again', when: { timeOfDay: 'dusk' } },
  { id: 'always', key: 'dialogue.moment.poke.first' },
];

function renderSelected(variant: DialogueVariant | null, name: string): string {
  expect(variant).not.toBeNull();
  return t(variant!.key as TranslationKey, { name });
}

describe('language-independent dynamic dialogue selection', () => {
  it('supports every declared condition dimension and multi-value matching', () => {
    expect(DIALOGUE_CONDITIONS).toEqual(['weather', 'season', 'mood', 'personality', 'habitat', 'relationship', 'timeOfDay']);
    expect(eligibleDialogue(VARIANTS, { weather: 'rain', mood: 'happy' }).map((v) => v.id)).toEqual(['rain-happy', 'always']);
    expect(eligibleDialogue(VARIANTS, { weather: 'storm', personality: 'puddlim' }).map((v) => v.id)).toEqual(['rain-curlet-puddlim', 'always']);
    expect(eligibleDialogue(VARIANTS, { season: 'autumn', personality: 'curlet', habitat: 'autumn-hollow' }).map((v) => v.id)).toEqual(['autumn-curlet', 'always']);
    expect(eligibleDialogue(VARIANTS, { personality: 'noctule', relationship: 'new' }).map((v) => v.id)).toEqual(['shy-noctule', 'always']);
    expect(eligibleDialogue(VARIANTS, { timeOfDay: 'dusk' }).map((v) => v.id)).toEqual(['dusk-any', 'always']);
    expect(eligibleDialogue(VARIANTS, {}).map((v) => v.id)).toEqual(['always']);
  });

  it('treats conditions as case/space-insensitive facts and fail-closed when a required context value is absent', () => {
    expect(dialogueVariantMatches(VARIANTS[0]!, { weather: ' Rain ', mood: 'HAPPY' })).toBe(true);
    expect(dialogueVariantMatches(VARIANTS[0]!, { weather: 'rain' })).toBe(false);
    expect(dialogueVariantMatches(VARIANTS[2]!, { season: 'autumn', personality: 'curlet' })).toBe(false);
    expect(eligibleDialogue(VARIANTS, { weather: 'snow' }).map((v) => v.id)).toEqual(['always']);
    // Unknown/extra context fields are ignored, not an error.
    expect(eligibleDialogue(VARIANTS, { weather: 'rain', mood: 'happy', unknown: 'x' } as unknown as Record<string, string>).map((v) => v.id)).toEqual(['rain-happy', 'always']);
  });

  it('selects weighted variants deterministically from a caller roll in [0,1)', () => {
    const ctx = { weather: 'rain', mood: 'happy' };
    // Pool for this context: rain-happy (2) + always (1) = total 3 → boundaries at 2/3.
    expect(selectDialogue(VARIANTS, ctx, 0)?.id).toBe('rain-happy');
    expect(selectDialogue(VARIANTS, ctx, 0.3)?.id).toBe('rain-happy');
    expect(selectDialogue(VARIANTS, ctx, 0.66)?.id).toBe('rain-happy');
    expect(selectDialogue(VARIANTS, ctx, 0.67)?.id).toBe('always');
    expect(selectDialogue(VARIANTS, ctx, 0.999)?.id).toBe('always');
    expect(selectDialogue(VARIANTS, ctx, 0.67)?.id).toBe(selectDialogue(VARIANTS, ctx, 0.67)?.id);
    expect(selectDialogue(VARIANTS, ctx, 2)?.id).toBe('always'); // clamped to 1? raw>=1 uses 0.999999999 → last eligible
    expect(selectDialogue(VARIANTS, ctx, -3)?.id).toBe('rain-happy');
    expect(selectDialogue(VARIANTS, { weather: 'snow' }, 0.5)?.id).toBe('always');
    expect(selectDialogue([], ctx, 0.5)).toBeNull();
    expect(selectDialogue([{ id: 'zero', key: 'dialogue.moment.poke.first', weight: 0 }], ctx, 0.5)).toBeNull();
  });

  it('chooses the same variant ids regardless of active language; only the rendered line changes', () => {
    const ctx = { weather: 'rain', mood: 'happy' };
    const rolls = [0, 0.2, 0.66, 0.67, 0.99];
    setLocale(EN);
    const enIds = rolls.map((roll) => selectDialogue(VARIANTS, ctx, roll)?.id);
    const enLines = rolls.map((roll) => renderSelected(selectDialogue(VARIANTS, ctx, roll), 'Sprig'));
    setLocale(TH);
    expect(getLocale()).toBe(TH);
    const thIds = rolls.map((roll) => selectDialogue(VARIANTS, ctx, roll)?.id);
    const thLines = rolls.map((roll) => renderSelected(selectDialogue(VARIANTS, ctx, roll), 'Sprig'));
    expect(thIds).toEqual(enIds);
    expect(enLines[0]).toBe('Sprig waved at you.');
    expect(enLines[3]).toBe('Sprig gave you a curious look when you said hello.');
    expect(thLines[0]).not.toBe(enLines[0]);
    expect(thLines[3]).not.toBe(enLines[3]);
    // Thai real catalog lines keep the interpolated player/creature name, use Thai script and carry no raw keys.
    for (const line of thLines) {
      expect(line).toContain('Sprig');
      expect(line).toMatch(/[\u0E00-\u0E7F]/);
      expect(line).not.toContain('dialogue.');
    }
    // Dynamic names are data: a Thai pet name passes through unchanged in both languages.
    expect(renderSelected(VARIANTS[0]!, 'เจ้าตัวน้อย')).toContain('เจ้าตัวน้อย');
    setLocale(EN);
    expect(renderSelected(VARIANTS[0]!, 'เจ้าตัวน้อย')).toContain('เจ้าตัวน้อย');
  });

  it('renders personality-based and seasonal lines from their catalogs for all seven families', () => {
    setLocale(TH);
    for (const species of ['curlet', 'pipkin', 'puddlim', 'cinderpuff', 'nimbus', 'noctule', 'grubbin']) {
      const summary = t(`dialogue.personality.${species}.summary` as TranslationKey);
      expect(summary, species).not.toContain('dialogue.');
      expect(summary, species).toMatch(/[\u0E00-\u0E7F]/);
    }
    setLocale(EN);
    expect(t('dialogue.personality.curlet.talent' as TranslationKey)).toMatch(/[A-Za-z]/);
    expect(t('dialogue.personality.curlet.summary' as TranslationKey)).toMatch(/Curious|dreamy|clumsy/i);
  });
});

describe('future dialogue authoring validation', () => {
  it('accepts well-formed variant lists and fails closed with readable errors', () => {
    expect(validateDialogueVariants(VARIANTS)).toEqual([]);
    expect(validateDialogueVariants([{ id: 'a', key: 'dialogue.moment.poke.first', when: { weather: 'rain', mood: ['happy', 'calm'] }, weight: 1 }])).toEqual([]);
    const bad = validateDialogueVariants([
      { id: '', key: 'not a key' },
      { id: 'bad-key', key: 'not a key' },
      { id: 'dup', key: 'dialogue.moment.poke.first', weight: -1, when: { weather: 'rain', impossible: 'x' } as unknown as DialogueVariant['when'] },
      { id: 'dup', key: 'dialogue.moment.pet.first', when: { mood: [] } },
    ] as DialogueVariant[]);
    expect(bad.some((e) => /without an id/.test(e))).toBe(true);
    expect(bad.some((e) => /invalid catalog key/.test(e))).toBe(true);
    expect(bad.some((e) => /duplicate variant id/.test(e))).toBe(true);
    expect(bad.some((e) => /weight must be/.test(e))).toBe(true);
    expect(bad.some((e) => /unknown condition 'impossible'/.test(e))).toBe(true);
    expect(bad.some((e) => /condition 'mood' allows no values/.test(e))).toBe(true);
  });

  it('the core selector contains no player-facing English sentences (it only handles keys/ids/conditions)', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { ROOT } = await import('../tools/i18n-extract.ts');
    const source = fs.readFileSync(path.join(ROOT, 'src', 'core', 'dialogue.ts'), 'utf8');
    // Only catalog keys, comments and validation diagnostics; selected lines always come from t(key, params).
    expect(source).toContain('dialogue.climate.rain.wonder');
    expect(source).not.toMatch(/gave you a curious look|waved at you|leaned in for the first pat/);
  });
});
