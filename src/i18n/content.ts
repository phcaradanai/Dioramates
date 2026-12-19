/**
 * UI-facing content localization helpers (browser/renderer). Re-exports the pure key builders from `content-keys.ts` and
 * adds small typed wrappers around the shared `t()` service so views, toasts and journal messages resolve through the
 * same stable keys as the catalogs. Node tools must import `content-validation.ts` / `content-keys.ts` instead — this
 * module reaches the Vite-bundled i18n service and cannot run under plain Node.
 *
 * Every helper accepts the existing English view text as `fallback`: if a key is missing from both the active locale and
 * the English source catalog (e.g. a content edit before its catalog landed), `say()` returns that fallback instead of
 * the engine's generic safe sentence. Validated keys never need it.
 */
import { SAFE_FALLBACKS, type MessageParams } from './core.ts';
import { getLocale, t, type TranslationKey } from './index.ts';
import {
  achievementDescriptionKey, achievementTitleKey, bondLevelLabelKey, celebrationKey, creatureVariantNameKey, eventKey, friendshipLevelLabelKey, likingKey,
  momentLineKey, SNAPSHOT_CAPTION_BOND_KEY, SNAPSHOT_CAPTION_DEFAULT_KEY, snapshotCelebrationCaptionKey, type CelebrationField, type GardenEventField,
  type MomentLineKind,
} from './content-keys.ts';

export * from './content-keys.ts';

/** Structured localization reference persisted/emitted beside legacy English text (`{key, params}`). */
export interface LocalizedMessage {
  key: string;
  params?: Record<string, string | number | readonly string[]>;
}

const SAFE_TEXTS = new Set(Object.values(SAFE_FALLBACKS));

/**
 * Join raw names with the active locale's own grammar. Used for structured list params (e.g. celebration `{names}`)
 * instead of pre-joining with English "and". English keeps the exact legacy `joinNames()` shape (`Pip, Fern and Moss`);
 * Thai uses `กับ` for a pair and `และ` before the last name for larger gatherings. Other locales use `Intl.ListFormat`.
 * Names are passed through verbatim — a player's Thai or mixed-script pet name is never translated or altered.
 */
export function joinLocalizedNames(names: readonly string[], locale: string = getLocale()): string {
  const list = names.map((name) => String(name));
  if (!list.length) return '';
  const tag = String(locale || 'en-US').toLowerCase();
  if (tag.startsWith('th')) {
    if (list.length === 1) return list[0]!;
    if (list.length === 2) return `${list[0]} กับ ${list[1]}`;
    return `${list.slice(0, -1).join(', ')} และ ${list[list.length - 1]}`;
  }
  if (tag.startsWith('en')) {
    if (list.length === 1) return list[0]!;
    return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  }
  try {
    return new Intl.ListFormat(tag, { style: 'long', type: 'conjunction' }).format(list);
  } catch {
    return list.join(', ');
  }
}

/** Turn structured message params into engine `t()` params, joining array values in the active locale. */
export function localizeMessageParams(params: LocalizedMessage['params'], locale: string = getLocale()): MessageParams {
  const out: MessageParams = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (Array.isArray(value)) out[key] = joinLocalizedNames(value as readonly string[], locale);
    else if (typeof value === 'number' || typeof value === 'string') out[key] = value;
  }
  return out;
}

/**
 * Translate a dynamic key through the shared service. Missing keys (both the active locale and the English source) fall
 * back to `fallback` when supplied, never to the raw key or the generic safe sentence.
 */
export function say(key: string, params: MessageParams = {}, fallback?: string): string {
  const text = t(key as TranslationKey, params);
  if (fallback !== undefined && SAFE_TEXTS.has(text)) return fallback;
  return text;
}

/** Render a structured `{key, params}` message (journal entries, events, toasts) with the same fallback rule. */
export function sayMessage(message: LocalizedMessage | null | undefined, fallback?: string): string {
  if (!message || typeof message.key !== 'string' || !message.key) return fallback ?? '';
  return say(message.key, localizeMessageParams(message.params), fallback);
}

/** Celebration ids whose generated snapshot captions exist in the catalogs (the trial profile's seven gatherings). */
const KNOWN_CELEBRATION_IDS: ReadonlySet<string> = new Set(['picnic', 'garden_party', 'birthday', 'blossom', 'lantern', 'stargazing', 'grand_festival']);

/**
 * Recognize the three captions older saves generated before structured captions existed:
 *   "A moment in the garden" · "A bond grew: <name>" · "A celebration: <id>"
 * New snapshots carry `captionMessage` directly; this is only the legacy fallback. Anything else — including every
 * caption a player typed — returns undefined so the stored caption is shown exactly as written.
 */
export function legacySnapshotCaptionMessage(caption: string | null | undefined): LocalizedMessage | undefined {
  const text = String(caption ?? '');
  if (text === 'A moment in the garden') return { key: SNAPSHOT_CAPTION_DEFAULT_KEY };
  const bond = /^A bond grew: (.+)$/.exec(text);
  if (bond?.[1]) return { key: SNAPSHOT_CAPTION_BOND_KEY, params: { name: bond[1] } };
  const party = /^A celebration: ([a-z][a-z0-9_]*)$/.exec(text);
  if (party?.[1] && KNOWN_CELEBRATION_IDS.has(party[1])) return { key: snapshotCelebrationCaptionKey(party[1]) };
  return undefined;
}

// ── content lookups with English fallback ──────────────────────────────────────────────────────────────────────────
export const creatureName = (species: string, fallback?: string): string => say(`creature.${species}.name`, {}, fallback);
export const creatureDescription = (species: string, fallback?: string): string => say(`creature.${species}.description`, {}, fallback);
export const creatureVariantName = (species: string, slugOrColourId: string, fallback?: string): string => say(creatureVariantNameKey(species, slugOrColourId), {}, fallback);
export const habitatName = (habitatId: string, fallback?: string): string => say(`habitat.${habitatId}.name`, {}, fallback);
export const habitatTileName = (habitatId: string, tileId: string, fallback?: string): string => say(`habitat.${habitatId}.tile.${tileId}.name`, {}, fallback);
export const habitatTileDescription = (habitatId: string, tileId: string, fallback?: string): string => say(`habitat.${habitatId}.tile.${tileId}.description`, {}, fallback);
export const tileTypeName = (tileTypeId: string, fallback?: string): string => say(`tile.${tileTypeId}.name`, {}, fallback);
export const rarityName = (rarityId: string, fallback?: string): string => say(`rarity.${rarityId}.name`, {}, fallback);
export const eggName = (eggId: string, fallback?: string): string => say(`egg.${eggId}.name`, {}, fallback);
export const capsuleName = (kind: string, fallback?: string): string => say(`capsule.${kind}.name`, {}, fallback);
export const tileUnlockName = (id: string, fallback?: string): string => say(`tile_unlock.${id}.name`, {}, fallback);
export const skinName = (skinId: string, fallback?: string): string => say(`skin.${skinId}.name`, {}, fallback);
export const tileRewardName = (defId: string, fallback?: string): string => say(`tile_reward.${defId}.name`, {}, fallback);
export const decorRewardName = (id: string, fallback?: string): string => say(`decor_reward.${id}.name`, {}, fallback);
export const objectName = (objectId: string, fallback?: string): string => say(`object.${objectId}.name`, {}, fallback);
export const objectVariantName = (objectId: string, variantId: string, fallback?: string): string => say(`object.${objectId}.variant.${variantId}.name`, {}, fallback);

// ── wishes / trial
export const trialLabel = (fallback?: string): string => say('trial.label', {}, fallback);
export const trialBanner = (fallback?: string): string => say('trial.banner', {}, fallback);
export const wishMachineName = (machineId: string, fallback?: string): string => say(`wish.machine.${machineId}.name`, {}, fallback);
export const wishMachineBlurb = (machineId: string, fallback?: string): string => say(`wish.machine.${machineId}.blurb`, {}, fallback);
export const wishPoolName = (poolId: string, fallback?: string): string => say(`wish.pool.${poolId}.name`, {}, fallback);

// ── domain lines
export const momentLine = (kind: string, which: MomentLineKind, params: MessageParams = {}, fallback?: string): string => say(momentLineKey(kind, which), params, fallback);
export const likingPhrase = (phraseOrSlug: string, fallback?: string): string => say(likingKey(phraseOrSlug), {}, fallback);
export const friendshipLine = (which: MomentLineKind, params: MessageParams = {}, fallback?: string): string => say(`dialogue.friendship.${which}`, params, fallback);
export const friendshipLevelLabel = (levelIdOrLabel: string, fallback?: string): string => say(friendshipLevelLabelKey(levelIdOrLabel), {}, fallback);
export const bondLevelLabel = (levelId: string, fallback?: string): string => say(bondLevelLabelKey(levelId), {}, fallback);
export const gardenEventLabel = (id: string, field: GardenEventField, fallback?: string): string => say(eventKey(id, field), {}, fallback);
export const celebrationLabel = (id: string, field: CelebrationField, fallback?: string): string => say(celebrationKey(id, field), {}, fallback);
export const achievementTitle = (id: string, fallback?: string): string => say(achievementTitleKey(id), {}, fallback);
export const achievementDescription = (id: string, fallback?: string): string => say(achievementDescriptionKey(id), {}, fallback);
