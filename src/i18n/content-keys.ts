/**
 * Pure, node-safe localization key builders for content definitions and the trial/live-service domain catalogs.
 *
 * Every player-facing string in content JSON, the trial profile and the journal/gacha/shop views resolves to one of these
 * stable keys. The English and Thai text lives in `locales/<locale>/*.json`; nothing here imports runtime state, Vite
 * globs or the i18n service, so both UI code (`src/i18n/content.ts` re-exports these) and Node tools
 * (`src/i18n/content-validation.ts`, `tools/i18n-check.ts`) share one convention.
 *
 * Key families (flat dotted keys, catalog values are the source strings):
 *   creature.<species>.name / .description / .variant.<slug>.name
 *   habitat.<id>.name / habitat.<id>.tile.<tileId>.name|.description / tile.<tileTypeId>.name
 *   skin.<id>.name / tile_reward.<defId>.name / decor_reward.<defId>.name
 *   object.<id>.name / object.<id>.variant.<variant>.name
 *   rarity.<id>.name / egg.<eggId>.name / tile_unlock.<id>.name / capsule.<kind>.name
 *   trial.label / trial.banner / wish.machine.<id>.name|.blurb / wish.pool.<habitatId>.name / wish.pool.locked
 *   dialogue.personality.<species>.<talent|summary|trait.N|like.N|quirk.N>
 *   dialogue.moment.<kind>.first|.again / dialogue.liking.<slug> / dialogue.friendship.first|.again
 *   dialogue.friendship.level.<levelId>.label
 *   event.<id>.name|.line|.toast / celebration.<id>.name|.blurb|.line
 *   achievement.<id>.title|.description|.entry
 *   journal.bond_level.<levelId>.label / journal.message.<...> / snapshot.caption.<...>
 *   shop.<...> / capacity.guidance
 */

export type PersonalityField = 'talent' | 'summary' | 'trait' | 'like' | 'quirk';
export type MomentLineKind = 'first' | 'again';
export type GardenEventField = 'name' | 'line' | 'toast';
export type CelebrationField = 'name' | 'blurb' | 'line';

/** Lowercase, hyphenated slug used for content-key segments (variant slugs, liking phrases, friendship levels). */
export function keySlug(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A shape-compatible families record (live `content.families` or plain JSON) for variant slug resolution. */
export interface FamiliesLookup {
  readonly families: Readonly<Record<string, { readonly variants?: Readonly<Record<string, { readonly slug?: string }>> }>>;
}

/**
 * Resolve the key segment for a creature look. Native variants are keyed by their stable slug (`original-curlet`), not by
 * the board id (`CUR-001`) the save/roster stores; legacy Curlet colour-story looks are keyed by their colour id (`peach`).
 */
export function creatureVariantSlug(families: FamiliesLookup, species: string, variantId: string): string {
  const native = families.families?.[species]?.variants?.[variantId];
  return native?.slug || variantId;
}

// ── content: creatures
export const creatureNameKey = (species: string): string => `creature.${species}.name`;
export const creatureDescriptionKey = (species: string): string => `creature.${species}.description`;
export const creatureVariantNameKey = (species: string, slug: string): string => `creature.${species}.variant.${slug}.name`;
/** Variant key from the value a save/view stores (native key `CUR-001` → slug `original-curlet`; legacy colour id kept). */
export const creatureVariantKey = (families: FamiliesLookup, species: string, variantId: string): string => creatureVariantNameKey(species, creatureVariantSlug(families, species, variantId));

// ── content: habitats + tiles
export const habitatNameKey = (habitatId: string): string => `habitat.${habitatId}.name`;
export const habitatTileNameKey = (habitatId: string, tileId: string): string => `habitat.${habitatId}.tile.${tileId}.name`;
export const habitatTileDescriptionKey = (habitatId: string, tileId: string): string => `habitat.${habitatId}.tile.${tileId}.description`;
export const tileTypeNameKey = (tileTypeId: string): string => `tile.${tileTypeId}.name`;

// ── content: collection
export const skinNameKey = (skinId: string): string => `skin.${skinId}.name`;
export const tileRewardNameKey = (defId: string): string => `tile_reward.${defId}.name`;
export const decorRewardNameKey = (id: string): string => `decor_reward.${id}.name`;

// ── content: world objects
export const objectNameKey = (objectId: string): string => `object.${objectId}.name`;
export const objectVariantNameKey = (objectId: string, variantId: string): string => `object.${objectId}.variant.${variantId}.name`;

// ── content: economy
export const rarityNameKey = (rarityId: string): string => `rarity.${rarityId}.name`;
export const eggNameKey = (eggId: string): string => `egg.${eggId}.name`;
export const tileUnlockNameKey = (id: string): string => `tile_unlock.${id}.name`;
export const capsuleNameKey = (kind: string): string => `capsule.${kind}.name`;

// ── trial / wishes
export const trialLabelKey = (): string => 'trial.label';
export const trialBannerKey = (): string => 'trial.banner';
export const wishMachineNameKey = (machineId: string): string => `wish.machine.${machineId}.name`;
export const wishMachineBlurbKey = (machineId: string): string => `wish.machine.${machineId}.blurb`;
export const wishMachineBlockedKey = (machineId: string, reason: 'incubator_full'): string => `wish.machine.${machineId}.blocked.${reason}`;
export const wishPoolNameKey = (poolId: string): string => `wish.pool.${poolId}.name`;
export const WISH_POOL_LOCKED_KEY = 'wish.pool.locked';

// ── dialogue / personality / journal lines
export function personalityKey(species: string, field: 'talent' | 'summary'): string;
export function personalityKey(species: string, field: 'trait' | 'like' | 'quirk', index: number): string;
export function personalityKey(species: string, field: PersonalityField, index?: number): string {
  return index === undefined ? `dialogue.personality.${species}.${field}` : `dialogue.personality.${species}.${field}.${index}`;
}
export const momentLineKey = (kind: string, which: MomentLineKind): string => `dialogue.moment.${kind}.${which}`;
/** Key for a "loves …" activity phrase; accepts the phrase itself or its slug. */
export const likingKey = (phraseOrSlug: string): string => `dialogue.liking.${keySlug(phraseOrSlug)}`;
export const friendshipLineKey = (which: MomentLineKind): string => `dialogue.friendship.${which}`;
/** Stable id for a friendship level: derived from its authored label (trial levels carry no id field). */
export const friendshipLevelId = (label: string): string => keySlug(label);
export const friendshipLevelLabelKey = (levelId: string): string => `dialogue.friendship.level.${levelId}.label`;

// ── events / celebrations / achievements
export const eventKey = (id: string, field: GardenEventField): string => `event.${id}.${field}`;
export const celebrationKey = (id: string, field: CelebrationField): string => `celebration.${id}.${field}`;
export const achievementTitleKey = (id: string): string => `achievement.${id}.title`;
export const achievementDescriptionKey = (id: string): string => `achievement.${id}.description`;
export const achievementEntryKey = (id: string): string => `achievement.${id}.entry`;

// ── journal messages / bond levels / snapshot captions (structured message refs)
export const bondLevelLabelKey = (levelId: string): string => `journal.bond_level.${levelId}.label`;
export const JOURNAL_MESSAGE_HATCH_KEY = 'journal.message.hatch';
export const journalBondLevelMessageKey = (levelId: string): string => `journal.message.bond_level.${levelId}`;
export const JOURNAL_MESSAGE_PLOT_KEY = 'journal.message.plot';
export const JOURNAL_MESSAGE_OFFLINE_KEY = 'journal.message.offline';
export const journalSnapshotMessageKey = (auto: boolean): string => `journal.message.snapshot.${auto ? 'auto' : 'manual'}`;
export const journalBlueprintMessageKey = (habitatId: string): string => `journal.message.blueprint.${habitatId}`;
export const SNAPSHOT_CAPTION_DEFAULT_KEY = 'snapshot.caption.default';
export const SNAPSHOT_CAPTION_BOND_KEY = 'snapshot.caption.bond';
export const snapshotCelebrationCaptionKey = (id: string): string => `snapshot.caption.celebration.${id}`;

// ── shop offers + capacity guidance (emitted as structured messages from player.ts)
export const SHOP_EGG_DESCRIPTION_KEY = 'shop.egg.description';
export const SHOP_EGG_LOCKED_UNAVAILABLE_KEY = 'shop.egg.locked.unavailable';
export const SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY = 'shop.egg.locked.incubator_full';
export const SHOP_INCUBATOR_LABEL_KEY = 'shop.incubator.label';
export const SHOP_INCUBATOR_DESCRIPTION_KEY = 'shop.incubator.description';
export const shopCapsuleDescriptionKey = (kind: 'habitat' | 'style'): string => `shop.capsule.${kind}.description`;
export const SHOP_CAPSULE_LOCKED_KEY = 'shop.capsule.locked';
export const SHOP_CAPACITY_LABEL_KEY = 'shop.capacity.label';
export const SHOP_CAPACITY_DESCRIPTION_KEY = 'shop.capacity.description';
export const SHOP_TILE_DESCRIPTION_KEY = 'shop.tile.description';
export const SHOP_OBJECT_DESCRIPTION_KEY = 'shop.object.description';
export const shopObjectLabelKey = (objectId: string, variantId: string): string => `shop.object.${objectId}.${variantId}.name`;
export const SHOP_COLOR_LABEL_KEY = 'shop.color.label';
export const SHOP_COLOR_DESCRIPTION_KEY = 'shop.color.description';
/** One structured guidance sentence covering every way to reach the next tile-derived capacity group. */
export const CAPACITY_GUIDANCE_KEY = 'capacity.guidance';
export type CapacityGuidanceMode = 'place' | 'collect' | 'expand' | 'expandFirst' | 'max';

/** Keys whose English text is a constant in player.ts (not copied from content or the trial profile). */
export const STATIC_DOMAIN_KEYS: readonly string[] = [
  WISH_POOL_LOCKED_KEY,
  wishMachineBlockedKey('creature', 'incubator_full'),
  SHOP_EGG_DESCRIPTION_KEY,
  SHOP_EGG_LOCKED_UNAVAILABLE_KEY,
  SHOP_EGG_LOCKED_INCUBATOR_FULL_KEY,
  SHOP_INCUBATOR_LABEL_KEY,
  SHOP_INCUBATOR_DESCRIPTION_KEY,
  shopCapsuleDescriptionKey('habitat'),
  shopCapsuleDescriptionKey('style'),
  SHOP_CAPSULE_LOCKED_KEY,
  SHOP_CAPACITY_LABEL_KEY,
  SHOP_CAPACITY_DESCRIPTION_KEY,
  SHOP_TILE_DESCRIPTION_KEY,
  SHOP_OBJECT_DESCRIPTION_KEY,
  SHOP_COLOR_LABEL_KEY,
  SHOP_COLOR_DESCRIPTION_KEY,
  CAPACITY_GUIDANCE_KEY,
];

/** Keys emitted by src/core/journal.ts for generated lines (messages built in code, not copied from data). */
export const JOURNAL_MESSAGE_KEYS: readonly string[] = [
  JOURNAL_MESSAGE_HATCH_KEY,
  journalBondLevelMessageKey('new'),
  journalBondLevelMessageKey('friend'),
  journalBondLevelMessageKey('close'),
  journalBondLevelMessageKey('best'),
  JOURNAL_MESSAGE_PLOT_KEY,
  JOURNAL_MESSAGE_OFFLINE_KEY,
  journalSnapshotMessageKey(true),
  journalSnapshotMessageKey(false),
  SNAPSHOT_CAPTION_DEFAULT_KEY,
  SNAPSHOT_CAPTION_BOND_KEY,
];
