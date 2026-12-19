/**
 * Node-safe content localization validation. No Vite globs, no UI imports, no zod: it reads the authored content and the
 * trial profile from disk (or accepts them as plain objects) and checks that every player-facing definition carries its
 * stable localization key, that the key matches the convention, and that every locale's catalogs carry the string.
 *
 * It is the reusable validator behind `tools/i18n-check.ts` (`validateContentLocalization({ root, locales, messages })`)
 * and the focused `tests/contentLocalization.test.ts`. `tools/i18n-check.ts` calls it through its dynamic content hook.
 *
 * Guarantees:
 *  - a new family, native variant, habitat, authored tile, skin, tile reward, decoration reward, rarity, egg, tile unlock,
 *    capsule, tile type, player-addressable object or its variants cannot silently ship without keys + catalog entries;
 *  - the English catalogs stay verbatim copies of the authored labels/descriptions/lines (drift is an error);
 *  - the journal/shop/wish/dialogue/event/achievement keys emitted from code exist in every locale.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  CAPACITY_GUIDANCE_KEY, JOURNAL_MESSAGE_KEYS, SNAPSHOT_CAPTION_BOND_KEY, SNAPSHOT_CAPTION_DEFAULT_KEY, STATIC_DOMAIN_KEYS, WISH_POOL_LOCKED_KEY,
  achievementDescriptionKey, achievementEntryKey, achievementTitleKey, bondLevelLabelKey, capsuleNameKey, celebrationKey, creatureDescriptionKey,
  creatureNameKey, creatureVariantNameKey, decorRewardNameKey, eggNameKey, eventKey, friendshipLevelId, friendshipLevelLabelKey, friendshipLineKey,
  habitatNameKey, habitatTileDescriptionKey, habitatTileNameKey, journalBlueprintMessageKey, journalBondLevelMessageKey, journalSnapshotMessageKey,
  keySlug, likingKey, momentLineKey, objectNameKey, objectVariantNameKey, personalityKey, rarityNameKey, shopCapsuleDescriptionKey, shopObjectLabelKey,
  skinNameKey, snapshotCelebrationCaptionKey, tileRewardNameKey, tileTypeNameKey, tileUnlockNameKey, trialBannerKey, trialLabelKey, wishMachineBlurbKey,
  wishMachineBlockedKey, wishMachineNameKey, wishPoolNameKey,
} from './content-keys.ts';

const KEY_RE = /^[a-z][A-Za-z0-9_]*(?:\.[a-z0-9][A-Za-z0-9_-]*)+$/;
const SOURCE_LOCALE = 'en-US';

export interface ContentLocalizationError {
  code: string;
  path?: string;
  key?: string;
  message: string;
}

export interface ContentLocalizationResult {
  ok: boolean;
  errors: ContentLocalizationError[];
  /** Number of distinct localization key claims validated (metadata keys + keys required by data/rules). */
  references: number;
  findings: [];
}

/** Plain-data content sections the validator inspects (the same shapes as `content/*.json`). */
export interface LocalizableContent {
  readonly collection?: any;
  readonly families?: any;
  readonly curlet?: any;
  /** Alias for `curlet`: the full Content object exposes the Curlet sheet as `creature`. */
  readonly creature?: any;
  readonly economy?: any;
  readonly tiles?: any;
  readonly objects?: any;
}

/** `root` reads content + trial profile from disk; `content`/`profile` may be supplied instead. */
export interface ContentLocalizationInput {
  root?: string;
  content?: LocalizableContent;
  profile?: any;
  /** locale id → flat catalog (key → message). */
  messages?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  locales?: readonly string[];
  findings?: (finding: { severity: 'error' | 'warning'; code: string; key?: string; message: string }) => void;
}

const isRecord = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

function readJson(root: string, rel: string): any {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch {
    return undefined;
  }
}

const TRIAL_PROFILE_PATH = 'docs/production/candidates/r06-trial-profile-v1.json';

class Collector {
  readonly errors: ContentLocalizationError[] = [];
  private readonly claims = new Map<string, { path: string; en?: string }>();
  private readonly messages: Readonly<Record<string, Readonly<Record<string, string>>>>;
  private readonly locales: readonly string[];

  constructor(messages: Readonly<Record<string, Readonly<Record<string, string>>>>, locales: readonly string[]) {
    this.messages = messages;
    this.locales = locales;
  }

  private err(code: string, pathName: string | undefined, key: string | undefined, message: string): void {
    this.errors.push({ code, ...(pathName ? { path: pathName } : {}), ...(key ? { key } : {}), message });
  }

  /** Require `key` in every locale; when `expectedEn` is given the English catalog must equal the authored source string. */
  require(key: string, pathName: string, expectedEn?: string): void {
    if (!KEY_RE.test(key)) {
      this.err('content-invalid-key', pathName, key, `"${key}" is not a lowercase dotted localization key`);
      return;
    }
    const prev = this.claims.get(key);
    if (prev) {
      if (prev.en !== undefined && expectedEn !== undefined && prev.en !== expectedEn) {
        this.err('catalog-value-conflict', pathName, key, `key "${key}" is claimed twice with different English sources (${prev.path} vs ${pathName})`);
      }
      if (expectedEn !== undefined && prev.en === undefined) prev.en = expectedEn;
    } else {
      this.claims.set(key, { path: pathName, ...(expectedEn !== undefined ? { en: expectedEn } : {}) });
    }
    for (const locale of this.locales) {
      const value = this.messages[locale]?.[key];
      if (typeof value !== 'string' || !value.trim()) this.err('content-key-missing', pathName, key, `${locale} catalog is missing "${key}"`);
    }
    if (expectedEn !== undefined) {
      const en = this.messages[SOURCE_LOCALE]?.[key];
      if (typeof en === 'string' && en !== expectedEn) {
        this.err('content-source-drift', pathName, key, `en-US "${key}" must equal the authored source string (catalog: ${JSON.stringify(en.slice(0, 80))}; source: ${JSON.stringify(expectedEn.slice(0, 80))})`);
      }
    }
  }

  /** A content definition's explicit key field must exist and name the conventional key. */
  metadata(holder: any, field: string, expectedKey: string, pathName: string, expectedEn?: string): void {
    const found = holder?.[field];
    if (typeof found !== 'string' || !found) {
      this.err('content-metadata-missing', pathName, expectedKey, `missing ${field}; expected "${expectedKey}"`);
    } else if (found !== expectedKey) {
      this.err('content-metadata-mismatch', pathName, found, `${field} is "${found}", expected "${expectedKey}"`);
    }
    this.require(expectedKey, pathName, expectedEn);
  }

  get references(): number {
    return this.claims.size;
  }
}

/**
 * Validate content metadata + catalog coverage for every locale.
 * Accepts `{ root, locales, messages }` (the hook `tools/i18n-check.ts` calls) or pre-loaded `content`/`profile`.
 */
export function validateContentLocalization(input: ContentLocalizationInput): ContentLocalizationResult {
  const root = input.root ?? process.cwd();
  const load = (rel: string): any => readJson(root, rel);
  const content: LocalizableContent = input.content ?? {
    collection: load('content/collection.json'),
    families: load('content/creatures/families.json'),
    curlet: load('content/creatures/curlet.json'),
    economy: load('content/economy.json'),
    tiles: load('content/tiles.json'),
    objects: load('content/objects.json'),
  };
  const profile = input.profile ?? load(TRIAL_PROFILE_PATH);
  const messages = input.messages ?? {};
  const locales = input.locales && input.locales.length ? [...input.locales] : Object.keys(messages);
  const c = new Collector(messages, locales);
  const fail = (message: string, pathName?: string, key?: string): void => { c.errors.push({ code: 'content-data-missing', ...(pathName ? { path: pathName } : {}), ...(key ? { key } : {}), message }); };

  const { collection, families, economy, tiles, objects } = content;
  const curlet = content.curlet ?? content.creature;

  // ── creatures: body forms + native variants + legacy Curlet colour-story looks
  const famList = families?.families;
  if (!isRecord(famList)) fail('content/creatures/families.json: families is missing');
  else {
    for (const [species, fam] of Object.entries(famList) as [string, any][]) {
      const p = `families.${species}`;
      const description = species === 'curlet' ? curlet?.concept : collection?.bodies?.[species]?.concept;
      if (typeof description !== 'string') fail(`${p}: no authored description (curlet.concept or collection.bodies.${species}.concept)`, p);
      c.metadata(fam, 'nameKey', creatureNameKey(species), `${p}.nameKey`, fam?.label);
      c.metadata(fam, 'descriptionKey', creatureDescriptionKey(species), `${p}.descriptionKey`, description);
      const seenSlugs = new Set<string>();
      for (const [variantId, v] of Object.entries(fam?.variants ?? {}) as [string, any][]) {
        const slug = typeof v?.slug === 'string' && v.slug ? v.slug : '';
        if (!slug) { fail(`${p}.variants.${variantId}: missing slug; cannot derive its localization key`, `${p}.variants.${variantId}`); continue; }
        if (seenSlugs.has(slug)) fail(`${p}.variants.${variantId}: duplicate variant slug "${slug}"`, `${p}.variants.${variantId}`, creatureVariantNameKey(species, slug));
        seenSlugs.add(slug);
        c.metadata(v, 'nameKey', creatureVariantNameKey(species, slug), `${p}.variants.${variantId}.nameKey`, v.label);
      }
    }
  }
  const colourVariants = curlet?.variants;
  if (!isRecord(colourVariants)) fail('content/creatures/curlet.json: variants is missing');
  else {
    for (const [colourId, v] of Object.entries(colourVariants) as [string, any][]) {
      c.metadata(v, 'nameKey', creatureVariantNameKey('curlet', colourId), `creature.curlet.variants.${colourId}.nameKey`, v?.label);
    }
  }
  const bodies = collection?.bodies;
  if (!isRecord(bodies)) fail('content/collection.json: bodies is missing');
  else {
    for (const [species, body] of Object.entries(bodies) as [string, any][]) {
      c.metadata(body, 'nameKey', creatureNameKey(species), `collection.bodies.${species}.nameKey`, body?.label);
      // Curlet's player-facing concept is the rich creature-sheet description (content/creatures/curlet.json `concept`);
      // the other six body forms describe themselves through their collection concept sentence.
      const description = species === 'curlet' ? curlet?.concept : body?.concept;
      c.metadata(body, 'descriptionKey', creatureDescriptionKey(species), `collection.bodies.${species}.descriptionKey`, description);
    }
  }

  // ── habitats: theme names + every authored tile name/description
  const habitats = collection?.habitats;
  if (!isRecord(habitats)) fail('content/collection.json: habitats is missing');
  else {
    for (const [habitatId, h] of Object.entries(habitats) as [string, any][]) {
      const p = `collection.habitats.${habitatId}`;
      c.metadata(h, 'nameKey', habitatNameKey(habitatId), `${p}.nameKey`, h?.label);
      if (!Array.isArray(h?.tiles)) { fail(`${p}.tiles: missing authored tiles`, p); continue; }
      const seenTiles = new Set<string>();
      for (const tile of h.tiles as any[]) {
        const tileId = typeof tile?.id === 'string' ? tile.id : '';
        if (!tileId) { fail(`${p}.tiles: a tile has no id`, p); continue; }
        if (seenTiles.has(tileId)) fail(`${p}.tiles.${tileId}: duplicate authored tile id`, `${p}.tiles.${tileId}`, habitatTileNameKey(habitatId, tileId));
        seenTiles.add(tileId);
        c.metadata(tile, 'nameKey', habitatTileNameKey(habitatId, tileId), `${p}.tiles.${tileId}.nameKey`, tile.label);
        c.metadata(tile, 'descriptionKey', habitatTileDescriptionKey(habitatId, tileId), `${p}.tiles.${tileId}.descriptionKey`, tile.description);
      }
    }
  }

  // ── collection: skins, capsule tile/decor rewards, capsules
  for (const [skinId, s] of Object.entries(collection?.skins ?? {}) as [string, any][]) c.metadata(s, 'nameKey', skinNameKey(skinId), `collection.skins.${skinId}.nameKey`, s?.label);
  for (const [defId, t] of Object.entries(collection?.tileRewards ?? {}) as [string, any][]) c.metadata(t, 'nameKey', tileRewardNameKey(defId), `collection.tileRewards.${defId}.nameKey`, t?.label);
  for (const [defId, o] of Object.entries(collection?.objectRewards ?? {}) as [string, any][]) c.metadata(o, 'nameKey', decorRewardNameKey(defId), `collection.objectRewards.${defId}.nameKey`, o?.label);
  for (const [kind, cap] of Object.entries(collection?.capsules ?? {}) as [string, any][]) c.metadata(cap, 'nameKey', capsuleNameKey(kind), `collection.capsules.${kind}.nameKey`, cap?.label);

  // ── economy: rarities, eggs, tile unlocks
  for (const [rarity, r] of Object.entries(economy?.rarities ?? {}) as [string, any][]) c.metadata(r, 'nameKey', rarityNameKey(rarity), `economy.rarities.${rarity}.nameKey`, r?.label);
  for (const [eggId, e] of Object.entries(economy?.eggs ?? {}) as [string, any][]) c.metadata(e, 'nameKey', eggNameKey(eggId), `economy.eggs.${eggId}.nameKey`, e?.label);
  for (const u of (economy?.tileUnlocks ?? []) as any[]) {
    if (typeof u?.id !== 'string' || !u.id) { fail('economy.tileUnlocks: an unlock has no id', 'economy.tileUnlocks'); continue; }
    c.metadata(u, 'nameKey', tileUnlockNameKey(u.id), `economy.tileUnlocks.${u.id}.nameKey`, u.label);
  }

  // ── tile types: labels are player-visible for starter and placed tiles
  for (const [typeId, t] of Object.entries(tiles?.types ?? {}) as [string, any][]) c.metadata(t, 'nameKey', tileTypeNameKey(typeId), `tiles.types.${typeId}.nameKey`, t?.label);

  // ── objects: every variant/name key that exists is validated; player-addressable objects MUST carry them
  const objectDefs = objects?.objects;
  const playerObjects = new Set<string>();
  if (!isRecord(objectDefs)) fail('content/objects.json: objects is missing');
  else {
    for (const [objectId, def] of Object.entries(objectDefs) as [string, any][]) {
      const variantIds = Object.keys(def?.variants ?? {});
      const addressable = variantIds.length >= 2 || Object.values(collection?.objectRewards ?? {}).some((r: any) => r?.object === objectId) || (economy?.objectVariants ?? []).some((r: any) => r?.object === objectId);
      if (addressable) playerObjects.add(objectId);
      if (addressable || typeof def?.nameKey === 'string') c.metadata(def, 'nameKey', objectNameKey(objectId), `objects.${objectId}.nameKey`, def?.label);
      for (const [variantId, v] of Object.entries(def?.variants ?? {}) as [string, any][]) {
        if (addressable || typeof v?.nameKey === 'string') c.metadata(v, 'nameKey', objectVariantNameKey(objectId, variantId), `objects.${objectId}.variants.${variantId}.nameKey`, v?.label);
      }
    }
    // Reward / paid-variant references must resolve to a real object + variant, otherwise the player-addressable set is incomplete.
    for (const [defId, r] of Object.entries(collection?.objectRewards ?? {}) as [string, any][]) {
      const def = objectDefs[r?.object];
      if (!def) { fail(`collection.objectRewards.${defId}: object "${r?.object}" does not exist`, `collection.objectRewards.${defId}`); continue; }
      if (!def.variants?.[r.variant]) fail(`collection.objectRewards.${defId}: variant "${r?.variant}" does not exist on "${r?.object}"`, `collection.objectRewards.${defId}`);
    }
    for (const v of (economy?.objectVariants ?? []) as any[]) {
      const def = objectDefs[v?.object];
      if (!def) { fail(`economy.objectVariants: object "${v?.object}" does not exist`, 'economy.objectVariants'); continue; }
      if (!def.variants?.[v.variant]) fail(`economy.objectVariants: variant "${v?.variant}" does not exist on "${v?.object}"`, 'economy.objectVariants');
    }
  }

  // ── trial / live-service service domain (trial profile today)
  if (isRecord(profile)) {
    c.require(trialLabelKey(), 'profile.label', profile.label);
    c.require(trialBannerKey(), 'profile.banner', profile.banner);
    for (const [machineId, m] of Object.entries(profile?.gacha?.machines ?? {}) as [string, any][]) {
      c.require(wishMachineNameKey(machineId), `profile.gacha.machines.${machineId}.label`, m?.label);
      c.require(wishMachineBlurbKey(machineId), `profile.gacha.machines.${machineId}.blurb`, m?.blurb);
    }
    c.require(WISH_POOL_LOCKED_KEY, 'player.wish.pool.locked');
    if (isRecord(habitats)) {
      for (const [habitatId, h] of Object.entries(habitats) as [string, any][]) c.require(wishPoolNameKey(habitatId), `wish.pool.${habitatId} (habitat label)`, h?.label);
    }
    if (profile?.gacha?.machines?.creature) c.require(wishMachineBlockedKey('creature', 'incubator_full'), 'player.wish.machine.creature.blocked');

    const levels = profile?.journal?.levels;
    if (Array.isArray(levels)) {
      for (const l of levels as any[]) {
        c.require(bondLevelLabelKey(l?.id), `profile.journal.levels.${l?.id}.label`, l?.label);
        c.require(journalBondLevelMessageKey(l?.id), `profile.journal.levels.${l?.id} entry sentence`);
      }
    }
    for (const [kind, rule] of Object.entries(profile?.journal?.moments ?? {}) as [string, any][]) {
      c.require(momentLineKey(kind, 'first'), `profile.journal.moments.${kind}.first`, rule?.first);
      if (rule?.again) c.require(momentLineKey(kind, 'again'), `profile.journal.moments.${kind}.again`, rule.again);
      if (rule?.liking) c.require(likingKey(rule.liking), `profile.journal.moments.${kind}.liking`, rule.liking);
    }
    const friendship = profile?.journal?.friendship;
    if (isRecord(friendship)) {
      c.require(friendshipLineKey('first'), 'profile.journal.friendship.first', friendship.first);
      c.require(friendshipLineKey('again'), 'profile.journal.friendship.again', friendship.again);
      const seenLevelIds = new Set<string>();
      for (const l of Array.isArray(friendship.levels) ? friendship.levels : []) {
        const id = friendshipLevelId(String(l?.label ?? ''));
        if (!id) { fail('profile.journal.friendship.levels: a level has no usable label', 'profile.journal.friendship.levels'); continue; }
        if (seenLevelIds.has(id)) fail(`profile.journal.friendship.levels: duplicate derived level id "${id}"`, 'profile.journal.friendship.levels', friendshipLevelLabelKey(id));
        seenLevelIds.add(id);
        c.require(friendshipLevelLabelKey(id), `profile.journal.friendship.levels.${id}.label`, l.label);
      }
    }
    for (const a of Array.isArray(profile?.journal?.achievements) ? profile.journal.achievements : []) {
      const id = a?.id;
      if (typeof id !== 'string' || !id) { fail('profile.journal.achievements: an achievement has no id', 'profile.journal.achievements'); continue; }
      c.require(achievementTitleKey(id), `profile.journal.achievements.${id}.label`, a.label);
      c.require(achievementDescriptionKey(id), `profile.journal.achievements.${id}.description`, a.description);
      c.require(achievementEntryKey(id), `profile.journal.achievements.${id}.entry`, `${a.label} — ${a.description}`);
    }
    for (const e of Array.isArray(profile?.events?.events) ? profile.events.events : []) {
      const id = e?.id;
      if (typeof id !== 'string' || !id) { fail('profile.events.events: an event has no id', 'profile.events.events'); continue; }
      c.require(eventKey(id, 'name'), `profile.events.${id}.label`, e.label);
      c.require(eventKey(id, 'line'), `profile.events.${id}.line`, e.line);
      c.require(eventKey(id, 'toast'), `profile.events.${id}.toast`, e.toast);
    }
    for (const ce of Array.isArray(profile?.celebrations?.celebrations) ? profile.celebrations.celebrations : []) {
      const id = ce?.id;
      if (typeof id !== 'string' || !id) { fail('profile.celebrations.celebrations: a celebration has no id', 'profile.celebrations.celebrations'); continue; }
      c.require(celebrationKey(id, 'name'), `profile.celebrations.${id}.label`, ce.label);
      c.require(celebrationKey(id, 'blurb'), `profile.celebrations.${id}.blurb`, ce.blurb);
      c.require(celebrationKey(id, 'line'), `profile.celebrations.${id}.line`, ce.line);
      c.require(snapshotCelebrationCaptionKey(id), `profile.celebrations.${id} auto caption`, `A celebration: ${id}`);
    }
    for (const [species, p] of Object.entries(profile?.personalities ?? {}) as [string, any][]) {
      c.require(personalityKey(species, 'talent'), `profile.personalities.${species}.talent`, p?.talent);
      c.require(personalityKey(species, 'summary'), `profile.personalities.${species}.summary`, p?.summary);
      (Array.isArray(p?.traits) ? p.traits : []).forEach((line: string, i: number) => c.require(personalityKey(species, 'trait', i), `profile.personalities.${species}.traits[${i}]`, line));
      (Array.isArray(p?.likes) ? p.likes : []).forEach((line: string, i: number) => c.require(personalityKey(species, 'like', i), `profile.personalities.${species}.likes[${i}]`, line));
      (Array.isArray(p?.quirks) ? p.quirks : []).forEach((line: string, i: number) => c.require(personalityKey(species, 'quirk', i), `profile.personalities.${species}.quirks[${i}]`, line));
    }
    // Blueprint lines exist for every habitat that can actually unlock a blueprint (non-planned themes with authored tiles).
    if (isRecord(habitats)) {
      for (const [habitatId, h] of Object.entries(habitats) as [string, any][]) {
        if (h?.status === 'planned' || !Array.isArray(h?.tiles) || !h.tiles.length) continue;
        c.require(journalBlueprintMessageKey(habitatId), `journal.blueprint.${habitatId}`, `${h.label} blueprint discovered — all {tiles} of its tiles are in your collection.`);
      }
    }
  } else {
    fail(`${TRIAL_PROFILE_PATH}: trial profile missing; cannot validate wish/dialogue/achievement/event catalogs`, TRIAL_PROFILE_PATH);
  }

  // ── keys emitted from code (journal messages, snapshot captions, shop offers, capacity guidance)
  const STATIC_PATHS: Record<string, string> = {
    [WISH_POOL_LOCKED_KEY]: 'player.wish.pool.locked',
    [wishMachineBlockedKey('creature', 'incubator_full')]: 'player.wish.machine.creature.blocked',
    'shop.egg.description': 'player.shop.egg.description',
    'shop.egg.locked.unavailable': 'player.shop.egg.locked.unavailable',
    'shop.egg.locked.incubator_full': 'player.shop.egg.locked.incubator_full',
    'shop.incubator.label': 'player.shop.incubator.label',
    'shop.incubator.description': 'player.shop.incubator.description',
    'shop.capsule.habitat.description': 'player.shop.capsule.habitat.description',
    'shop.capsule.style.description': 'player.shop.capsule.style.description',
    'shop.capsule.locked': 'player.shop.capsule.locked',
    'shop.capacity.label': 'player.shop.capacity.label',
    'shop.capacity.description': 'player.shop.capacity.description',
    'shop.tile.description': 'player.shop.tile.description',
    'shop.object.description': 'player.shop.object.description',
    'shop.color.label': 'player.shop.color.label',
    'shop.color.description': 'player.shop.color.description',
    [CAPACITY_GUIDANCE_KEY]: 'player.capacity.guidance',
  };
  for (const key of STATIC_DOMAIN_KEYS) c.require(key, STATIC_PATHS[key] ?? 'player.static');
  const JOURNAL_PATHS: Record<string, string> = {
    'journal.message.hatch': 'journal.hatch',
    'journal.message.plot': 'journal.plot',
    'journal.message.offline': 'journal.offline',
    'journal.message.snapshot.auto': 'journal.snapshot.auto',
    'journal.message.snapshot.manual': 'journal.snapshot.manual',
    [SNAPSHOT_CAPTION_DEFAULT_KEY]: 'snapshot.caption.default',
    [SNAPSHOT_CAPTION_BOND_KEY]: 'snapshot.caption.bond',
  };
  for (const key of JOURNAL_MESSAGE_KEYS) c.require(key, JOURNAL_PATHS[key] ?? 'journal.message');
  // Offer labels derived from authored content: paid/legacy object variants compose "<object label> — <variant label>".
  if (isRecord(objectDefs) && Array.isArray(economy?.objectVariants)) {
    for (const v of economy.objectVariants as any[]) {
      const def = objectDefs[v?.object];
      const variant = def?.variants?.[v?.variant];
      if (!def || !variant) continue; // reported above
      c.require(shopObjectLabelKey(v.object, v.variant), `economy.objectVariants.${v.object}.${v.variant}`, `${def.label} — ${variant.label}`);
    }
  }

  const ok = c.errors.length === 0;
  if (input.findings) for (const e of c.errors) input.findings({ severity: 'error', code: e.code, ...(e.key ? { key: e.key } : {}), message: `${e.path ? `${e.path}: ` : ''}${e.message}` });
  return { ok, errors: c.errors, references: c.references, findings: [] };
}

/** Alias kept for tooling that prefers an explicit file-based name. Accepts the same `{ root, locales, messages }` input. */
export const validateContentLocalizationFiles = validateContentLocalization;
