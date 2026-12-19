/**
 * Content localization: every player-facing content definition carries a stable key, the English catalogs are verbatim
 * copies of the authored strings, and a future creature/habitat can be added with data + catalogs only (no engine change).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSection } from '../src/core/content.ts';
import { loadTrialProfile } from '../src/core/trialProfile.ts';
import { validateContentLocalization } from '../src/i18n/content-validation.ts';
import * as keys from '../src/i18n/content-keys.ts';
import { creatureVariantKey, creatureVariantSlug, friendshipLevelId, keySlug, likingKey } from '../src/i18n/content-keys.ts';
import { say, sayMessage, creatureVariantName, likingPhrase } from '../src/i18n/content.ts';
import { t, type TranslationKey } from '../src/i18n/index.ts';
import { fresh, loadContent } from './helpers.ts';

const ROOT = process.cwd();
const EN_DIR = path.join(ROOT, 'locales', 'en-US');

function readCatalogs(): Record<string, Record<string, string>> {
  const messages: Record<string, Record<string, string>> = {};
  for (const file of fs.readdirSync(EN_DIR).filter((f) => f.endsWith('.json'))) Object.assign((messages['en-US'] ??= {}), JSON.parse(fs.readFileSync(path.join(EN_DIR, file), 'utf8')));
  return messages;
}

const messages = readCatalogs();
const c = loadContent();
const profile = loadTrialProfile();

function validate(content: unknown, msg: Record<string, Record<string, string>> = messages) {
  return validateContentLocalization({ content: content as any, profile, messages: msg, locales: ['en-US'] });
}
const codes = (r: { errors: { code: string; key?: string }[] }) => r.errors.map((e) => e.code);

describe('content localization metadata + catalogs', () => {
  it('validates the shipped content against the en-US catalogs: every required key is present and copied verbatim', () => {
    const r = validateContentLocalization({ root: ROOT, locales: ['en-US'], messages });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.references).toBe(888); // static domain keys reduced by five after retiring permanent monster-slot offers/capacity-full variants and adding capacity.guidance
  });

  it('populates explicit stable keys for every player-facing family, look, habitat, tile, reward, rarity, egg, capsule, tile and object', () => {
    expect(Object.keys(c.families.families)).toHaveLength(7);
    const native = Object.values(c.families.families).flatMap((f) => Object.values(f.variants ?? {}));
    expect(native).toHaveLength(60);
    for (const [species, fam] of Object.entries(c.families.families)) {
      expect(fam.nameKey).toBe(`creature.${species}.name`);
      expect(fam.descriptionKey).toBe(`creature.${species}.description`);
      expect(t(fam.nameKey as TranslationKey)).toBe(fam.label);
      expect(t(fam.descriptionKey as TranslationKey)).toBe(species === 'curlet' ? c.creature.concept : c.collection.bodies[species]!.concept);
      for (const v of Object.values(fam.variants ?? {})) {
        expect(v.nameKey).toBe(`creature.${species}.variant.${v.slug}.name`);
        expect(t(v.nameKey as TranslationKey)).toBe(v.label);
      }
    }
    // Legacy Curlet colour-story looks: keyed by their colour id (the value legacy saves store).
    expect(Object.keys(c.creature.variants)).toHaveLength(8);
    for (const [id, v] of Object.entries(c.creature.variants)) {
      expect(v.nameKey).toBe(`creature.curlet.variant.${id}.name`);
      expect(t(v.nameKey as TranslationKey)).toBe(v.label);
    }
    // 18 habitats × 9 authored tiles: both names and descriptions, plus every tile type label.
    expect(Object.keys(c.collection.habitats)).toHaveLength(18);
    let tiles = 0;
    for (const [hid, h] of Object.entries(c.collection.habitats)) {
      expect(h.nameKey).toBe(keys.habitatNameKey(hid));
      expect(t(h.nameKey as TranslationKey)).toBe(h.label);
      for (const tile of h.tiles) {
        expect(tile.nameKey).toBe(keys.habitatTileNameKey(hid, tile.id));
        expect(tile.descriptionKey).toBe(keys.habitatTileDescriptionKey(hid, tile.id));
        expect(t(tile.nameKey as TranslationKey)).toBe(tile.label);
        expect(t(tile.descriptionKey as TranslationKey)).toBe(tile.description);
        tiles++;
      }
    }
    expect(tiles).toBe(162);
    for (const [type, def] of Object.entries(c.tiles.types)) {
      expect(def.nameKey).toBe(keys.tileTypeNameKey(type));
      expect(t(def.nameKey as TranslationKey)).toBe(def.label);
    }
    for (const [id, skin] of Object.entries(c.collection.skins)) { expect(skin.nameKey).toBe(keys.skinNameKey(id)); expect(t(skin.nameKey as TranslationKey)).toBe(skin.label); }
    expect(Object.keys(c.collection.skins)).toHaveLength(60);
    for (const [id, tr] of Object.entries(c.collection.tileRewards)) { expect(tr.nameKey).toBe(keys.tileRewardNameKey(id)); expect(t(tr.nameKey as TranslationKey)).toBe(tr.label); }
    expect(Object.keys(c.collection.tileRewards)).toHaveLength(9);
    for (const [id, or] of Object.entries(c.collection.objectRewards)) { expect(or.nameKey).toBe(keys.decorRewardNameKey(id)); expect(t(or.nameKey as TranslationKey)).toBe(or.label); }
    expect(Object.keys(c.collection.objectRewards)).toHaveLength(9);
    for (const [kind, cap] of Object.entries(c.collection.capsules)) { expect(cap.nameKey).toBe(keys.capsuleNameKey(kind)); expect(t(cap.nameKey as TranslationKey)).toBe(cap.label); }
    for (const [id, r] of Object.entries(c.economy.rarities)) { expect(r.nameKey).toBe(keys.rarityNameKey(id)); expect(t(r.nameKey as TranslationKey)).toBe(r.label); }
    for (const [id, e] of Object.entries(c.economy.eggs)) { expect(e.nameKey).toBe(keys.eggNameKey(id)); expect(t(e.nameKey as TranslationKey)).toBe(e.label); }
    for (const u of c.economy.tileUnlocks) { expect(u.nameKey).toBe(keys.tileUnlockNameKey(u.id)); expect(t(u.nameKey as TranslationKey)).toBe(u.label); }
  });

  it('keys player-addressable objects (restylable looks, capsule decor, paid variants) and all their variant names', () => {
    const addressable = new Set<string>([
      ...Object.values(c.collection.objectRewards).map((r) => r.object),
      ...c.economy.objectVariants.map((r) => r.object),
      'tree_round', 'bush_round', 'rock_cluster', 'mushroom_cluster', 'flower_patch',
    ]);
    expect([...addressable].sort()).toHaveLength(11);
    let variantKeys = 0;
    for (const id of addressable) {
      const def = c.objects.objects[id]!;
      expect(def.nameKey, id).toBe(`object.${id}.name`);
      expect(t(def.nameKey as TranslationKey)).toBe(def.label);
      for (const [vid, v] of Object.entries(def.variants)) {
        expect(v.nameKey, `${id}/${vid}`).toBe(`object.${id}.variant.${vid}.name`);
        expect(t(v.nameKey as TranslationKey)).toBe(v.label);
        variantKeys++;
      }
    }
    expect(variantKeys).toBe(20);
    // Art-only single-variant objects are not forced to carry player-facing keys; one that is shown must.
    expect(c.objects.objects.koi_pond_life!.nameKey).toBeUndefined();
    for (const v of c.economy.objectVariants) expect(t(keys.shopObjectLabelKey(v.object, v.variant) as TranslationKey)).toBe(`${c.objects.objects[v.object]!.label} — ${c.objects.objects[v.object]!.variants[v.variant]!.label}`);
  });

  it('schema validates key shape and requires keys on families/economy; the mandatory localization gate requires them everywhere', () => {
    // Required in the zod schema (no historical review-queue candidate carries an unkeyed families/economy snapshot):
    const missingVariantKey = fresh();
    delete (missingVariantKey.families.families.pipkin!.variants!['PIP-002'] as { nameKey?: string }).nameKey;
    expect(parseSection('families', missingVariantKey.families).ok).toBe(false);
    const missingFamilyKey = fresh();
    delete (missingFamilyKey.families.families.pipkin as { nameKey?: string }).nameKey;
    expect(parseSection('families', missingFamilyKey.families).ok).toBe(false);
    const missingEggKey = fresh();
    delete (missingEggKey.economy.eggs.meadow_egg as { nameKey?: string }).nameKey;
    expect(parseSection('economy', missingEggKey.economy).ok).toBe(false);
    // A present key must always be a well-formed dotted key, wherever it lives.
    for (const [section, mutate] of [
      ['objects', (c: ReturnType<typeof fresh>) => { (c.objects.objects.tree_round as { nameKey?: string }).nameKey = 'not a key'; }],
      ['collection', (c: ReturnType<typeof fresh>) => { (c.collection.skins['morning-peach'] as { nameKey?: string }).nameKey = 'Bad Key'; }],
      ['tiles', (c: ReturnType<typeof fresh>) => { (c.tiles.types.meadow as { nameKey?: string }).nameKey = 'tile.Meadow'; }],
      ['creature', (c: ReturnType<typeof fresh>) => { (c.creature.variants.peach as { nameKey?: string }).nameKey = 'x'; }],
    ] as const) {
      const c = fresh();
      mutate(c);
      expect(parseSection(section as Parameters<typeof parseSection>[0], (c as unknown as Record<string, unknown>)[section]).ok, section).toBe(false);
    }
    // Backward compatibility: older review-queue candidates predate these fields, so the collection/tile-type/Curlet-colour
    // fields stay optional in zod (tests/creature.test.ts parses every historical candidate). The keys are still REQUIRED:
    // `validateContentLocalization` — run by `npm run i18n:check` inside `npm run check` — rejects the working content when
    // any player-facing definition omits its key, so new content cannot ship unlocalized.
    const missingDuringMigration = fresh();
    delete (missingDuringMigration.collection.habitats.forest!.tiles[0] as { descriptionKey?: string }).descriptionKey;
    delete (missingDuringMigration.collection.skins['morning-peach'] as { nameKey?: string }).nameKey;
    delete (missingDuringMigration.tiles.types.meadow as { nameKey?: string }).nameKey;
    delete (missingDuringMigration.creature.variants.peach as { nameKey?: string }).nameKey;
    expect(parseSection('collection', missingDuringMigration.collection).ok).toBe(true); // old-candidate tolerance only
    const gate = validate(missingDuringMigration);
    expect(gate.ok).toBe(false);
    expect(gate.errors.map((e) => e.key)).toEqual(expect.arrayContaining([
      'habitat.forest.tile.forest_clearing.description', 'skin.morning-peach.name', 'tile.meadow.name', 'creature.curlet.variant.peach.name',
    ]));
    expect(gate.errors.every((e) => e.code === 'content-metadata-missing')).toBe(true);
  });

  it('adding a new native variant or a whole new habitat is data + catalogs only: the validator passes without engine edits', () => {
    const next = fresh();
    const extra: Record<string, string> = {};
    // New native variant in an existing family (data + catalog string).
    const template = next.families.families.pipkin!.variants!['PIP-002']!;
    next.families.families.pipkin!.variants!['PIP-010'] = { ...template, id: 'PIP-010', slug: 'sprout', label: 'Sprout', nameKey: 'creature.pipkin.variant.sprout.name' };
    extra['creature.pipkin.variant.sprout.name'] = 'Sprout';
    // New habitat cloned from Forest: 9 authored tiles, its theme name, its wish pool and its blueprint line.
    const forest = next.collection.habitats.forest!;
    const newId = 'meadow-annex';
    const tiles = forest.tiles.map((tile) => {
      const id = `${newId}_${tile.id}`;
      extra[keys.habitatTileNameKey(newId, id)] = tile.label;
      extra[keys.habitatTileDescriptionKey(newId, id)] = tile.description;
      return { ...tile, id, nameKey: keys.habitatTileNameKey(newId, id), descriptionKey: keys.habitatTileDescriptionKey(newId, id) };
    });
    next.collection.habitats[newId] = { ...forest, label: 'Meadow Annex', nameKey: keys.habitatNameKey(newId), status: 'provisional', tiles };
    extra[keys.habitatNameKey(newId)] = 'Meadow Annex';
    extra[keys.wishPoolNameKey(newId)] = 'Meadow Annex';
    extra[keys.journalBlueprintMessageKey(newId)] = 'Meadow Annex blueprint discovered — all {tiles} of its tiles are in your collection.';
    const withExtra = { 'en-US': { ...messages['en-US']!, ...extra } };
    expect(validate(next, withExtra).errors).toEqual([]);
    // Without the catalog strings the same data fails: keys are required, not optional decoration.
    const missing = validate(next, messages);
    expect(missing.ok).toBe(false);
    expect(codes(missing)).toContain('content-key-missing');
    expect(missing.errors.some((e) => e.key === 'creature.pipkin.variant.sprout.name')).toBe(true);
    expect(missing.errors.some((e) => e.key === 'habitat.meadow-annex.tile.meadow-annex_forest_clearing.name')).toBe(true);
    expect(missing.errors.some((e) => e.key === 'journal.message.blueprint.meadow-annex')).toBe(true);
  });

  it('reports missing metadata, wrong key conventions, catalog drift, missing keys and unkeyed player-addressable objects', () => {
    // 1. a player-facing definition without its key field
    const noMeta = fresh();
    delete (noMeta.families.families.curlet!.variants!['CUR-001'] as { nameKey?: string }).nameKey;
    const r1 = validate(noMeta);
    expect(r1.ok).toBe(false);
    expect(r1.errors).toContainEqual(expect.objectContaining({ code: 'content-metadata-missing', key: 'creature.curlet.variant.original-curlet.name' }));
    // 2. a key that does not follow the convention
    const wrongMeta = fresh();
    (wrongMeta.collection.habitats.forest as { nameKey?: string }).nameKey = 'creature.forest.name';
    const r2 = validate(wrongMeta);
    expect(r2.errors).toContainEqual(expect.objectContaining({ code: 'content-metadata-mismatch', key: 'creature.forest.name' }));
    // 3. the authored English label changed but the catalog still has the old text
    const renamed = fresh();
    renamed.collection.skins['morning-peach']!.label = 'Morning Peachy';
    const r3 = validate(renamed);
    expect(r3.errors).toContainEqual(expect.objectContaining({ code: 'content-source-drift', key: 'skin.morning-peach.name' }));
    // 4. a catalog string is missing in the only locale
    const missingKey = { 'en-US': { ...messages['en-US']! } };
    delete missingKey['en-US']['dialogue.moment.pet.first'];
    delete missingKey['en-US']['wish.machine.creature.name'];
    delete missingKey['en-US']['shop.capacity.description'];
    delete missingKey['en-US']['tile.meadow.name'];
    const r4 = validate(c, missingKey as any);
    expect(r4.errors.map((e) => e.key)).toEqual(expect.arrayContaining(['dialogue.moment.pet.first', 'wish.machine.creature.name', 'shop.capacity.description', 'tile.meadow.name']));
    // 5. a player-addressable object without its key (an art-only prop turned into a capsule reward)
    const unkeyed = fresh();
    unkeyed.collection.objectRewards['koi_reward'] = { label: 'Koi Pond', nameKey: 'decor_reward.koi_reward.name', rarity: 'epic', object: 'koi_pond_life', variant: 'classic', status: 'provisional' };
    const r5 = validate(unkeyed);
    expect(r5.errors).toContainEqual(expect.objectContaining({ code: 'content-metadata-missing', key: 'object.koi_pond_life.name' }));
    expect(r5.errors).toContainEqual(expect.objectContaining({ code: 'content-metadata-missing', key: 'object.koi_pond_life.variant.classic.name' }));
    // 6. a new variant on a restylable built-in decoration: its name must be keyed + catalogued too
    const newVariant = fresh();
    newVariant.objects.objects.tree_round!.variants.winter = { label: 'Winter Frost' };
    const r6 = validate(newVariant);
    expect(r6.errors).toContainEqual(expect.objectContaining({ code: 'content-metadata-missing', key: 'object.tree_round.variant.winter.name' }));
    // 7. an empty catalog string does not count as present
    const empty = { 'en-US': { ...messages['en-US']!, 'creature.curlet.name': '   ' } };
    expect(codes(validate(c, empty))).toContain('content-key-missing');
  });
});

describe('content key + label helpers', () => {
  it('maps roster variant ids to slug-keyed catalogs and keeps legacy colour ids', () => {
    expect(creatureVariantSlug(c.families, 'curlet', 'CUR-001')).toBe('original-curlet');
    expect(creatureVariantSlug(c.families, 'pipkin', 'PIP-002')).toBe('coco');
    expect(creatureVariantKey(c.families, 'pipkin', 'PIP-002')).toBe('creature.pipkin.variant.coco.name');
    expect(creatureVariantKey(c.families, 'curlet', 'peach')).toBe('creature.curlet.variant.peach.name'); // legacy colour id has no native slug
    expect(creatureVariantName('curlet', 'original-curlet')).toBe('Original Curlet');
    expect(creatureVariantName('curlet', 'peach')).toBe('Peach Cream');
    expect(creatureVariantName('pipkin', 'coco')).toBe('Coco');
  });

  it('builds the documented key families for likes, friendship levels and static keys', () => {
    expect(keySlug('watching butterflies')).toBe('watching-butterflies');
    expect(likingKey('watching butterflies')).toBe('dialogue.liking.watching-butterflies');
    expect(likingKey('watching-butterflies')).toBe('dialogue.liking.watching-butterflies');
    expect(friendshipLevelId('New friends')).toBe('new-friends');
    expect(friendshipLevelId('Good friends')).toBe('good-friends');
    expect(friendshipLevelId('Inseparable')).toBe('inseparable');
    expect(keys.momentLineKey('pet', 'again')).toBe('dialogue.moment.pet.again');
    expect(keys.personalityKey('curlet', 'quirk', 2)).toBe('dialogue.personality.curlet.quirk.2');
    expect(keys.achievementTitleKey('first_hello')).toBe('achievement.first_hello.title');
  });

  it('localizes through the shared service and falls back to the view text only when a key is truly absent', () => {
    expect(t('creature.curlet.name')).toBe('Curlet');
    expect(t('habitat.forest.tile.forest_clearing.name')).toBe('Open Clearing');
    expect(t('object.tree_round.variant.autumn.name')).toBe('Autumn Maple');
    expect(likingPhrase('sniffing flowers')).toBe('sniffing flowers');
    expect(say('creature.pipkin.name', {}, 'fallback')).toBe('Pipkin');
    expect(say('creature.no-such-creature.name', {}, 'A tiny stranger')).toBe('A tiny stranger');
    expect(sayMessage({ key: 'achievement.first_hello.entry' })).toBe('First hello — A creature hatched in your garden.');
    expect(sayMessage(undefined, 'legacy text')).toBe('legacy text');
  });
});
