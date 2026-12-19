/**
 * R03 simulation fixtures.
 *  - synthetic-full-base-v1: a clearly labeled SYNTHETIC benchmark fixture built from the approved direction's counts.
 *  - actual-catalog-snapshot-2026-12-16: derived live from content/ at run time; never writes content.
 * The game runtime never imports this module.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hashValue, readJsonFile, sha256Hex } from './config.ts';
import { RARITY_KEYS, type CatalogFixture, type RarityCounts, type RarityKey } from './types.ts';

export const SYNTHETIC_FIXTURE_ID = 'synthetic-full-base-v1';
export const ACTUAL_FIXTURE_ID = 'actual-catalog-snapshot-2026-12-16';
export const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

type Dict = Record<string, unknown>;
function isObj(v: unknown): v is Dict { return typeof v === 'object' && v !== null && !Array.isArray(v); }
function obj(v: unknown, label: string): Dict {
  if (!isObj(v)) throw new Error(`${label}: expected object`);
  return v;
}
function tupleFromRecord(rec: unknown, label: string): RarityCounts {
  const o = obj(rec, label);
  const out: number[] = [];
  for (const key of RARITY_KEYS) {
    const v = o[key];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) throw new Error(`${label}.${key}: expected non-negative integer`);
    out.push(v);
  }
  return out as RarityCounts;
}
function recordFromTuple(t: RarityCounts): Record<RarityKey, number> {
  return { common: t[0], uncommon: t[1], rare: t[2], epic: t[3], legendary: t[4] };
}
function sum(t: readonly number[]): number { return t.reduce((a, b) => a + b, 0); }

export function loadSyntheticFixture(path = fileURLToPath(new URL('./fixtures/synthetic-full-base.v1.json', import.meta.url))): CatalogFixture {
  const raw = obj(readJsonFile(path), 'synthetic fixture');
  if (raw.schema !== 'dioramates.r03.synthetic-full-base-fixture' || raw.schemaVersion !== 1) throw new Error('synthetic fixture schema/version mismatch');
  if (raw.synthetic !== true) throw new Error('the full-base benchmark fixture must be explicitly marked synthetic: true');
  const creatureRaw = obj(raw.creature, 'creature');
  const habitatRaw = obj(raw.habitat, 'habitat');
  const styleRaw = obj(raw.style, 'style');
  const creatureTotals = tupleFromRecord(creatureRaw.totalByRarity, 'creature.totalByRarity');
  if (sum(creatureTotals) !== creatureRaw.nativeVariants || creatureRaw.nativeVariants !== 60) throw new Error('synthetic fixture must declare exactly 60 native variants');
  const starterRarity = creatureRaw.starterOwnedRarity;
  if (typeof starterRarity !== 'string' || !(RARITY_KEYS as readonly string[]).includes(starterRarity)) throw new Error('synthetic fixture starter rarity invalid');
  if (creatureRaw.starterOwnedCount !== 1) throw new Error('synthetic fixture expects exactly one starter-owned creature');
  const starterIdx = RARITY_KEYS.indexOf(starterRarity as RarityKey);
  if (creatureTotals[starterIdx] < 1) throw new Error('synthetic fixture starter rarity has no catalog entries');
  const tierCounts = tupleFromRecord(habitatRaw.tierCountsPerTheme, 'habitat.tierCountsPerTheme');
  if (tierCounts.join(',') !== '3,2,2,1,1') throw new Error('synthetic habitat tier composition must be 3C/2U/2R/1E/1L');
  const themesCount = habitatRaw.themes;
  const tilesPerTheme = habitatRaw.tilesPerTheme;
  if (themesCount !== 18 || tilesPerTheme !== 9) throw new Error('synthetic fixture must declare 18 themes × 9 tiles');
  if (sum(tierCounts) !== tilesPerTheme) throw new Error('synthetic habitat tier counts must sum to 9 per theme');
  if (habitatRaw.starterThemeOwned !== true || habitatRaw.starterOwnedTiles !== 9 || habitatRaw.allRewardsAreTiles !== true) throw new Error('synthetic fixture starter/all-tile declarations invalid');
  const styleTotals = tupleFromRecord(styleRaw.totalByRarity, 'style.totalByRarity');
  if (sum(styleTotals) !== styleRaw.total) throw new Error('synthetic style total mismatch');
  const goalRaw = obj(raw.goal, 'goal');
  if (goalRaw.requiresCapacityForCompletion !== true || goalRaw.requiredPlacedTiles !== 36 || goalRaw.requiredActiveCreatures !== 12) throw new Error('synthetic goal must require 36 placed tiles / 12 active creatures');
  const themes = Array.from({ length: themesCount as number }, (_, i) => ({
    id: `synthetic-theme-${String(i + 1).padStart(2, '0')}`,
    totalByRarity: [...tierCounts] as RarityCounts,
    tileByRarity: [...tierCounts] as RarityCounts,
    starterOwned: i === 0,
  }));
  const counts: Record<string, number | boolean | string> = {
    synthetic: true,
    nativeVariants: 60,
    nativeByRarity: JSON.stringify(recordFromTuple(creatureTotals)),
    themes: 18,
    tilesPerTheme: 9,
    uniqueTiles: 18 * 9,
    tierCompositionPerTheme: '3C/2U/2R/1E/1L',
    starterOwnedThemeTiles: 9,
    starterOwnedTilesPlaced: 9,
    activeTilesTarget: 36,
    activeCreaturesTarget: 12,
    collectibleHabitatItems: 18 * 9,
    habitatTileRewards: 18 * 9,
    habitatObjectRewards: 0,
    styleItems: sum(styleTotals),
    styleCountIsSyntheticAssumption: true,
  };
  if (typeof raw.id !== 'string' || typeof raw.label !== 'string' || typeof raw.notice !== 'string') throw new Error('synthetic fixture id/label/notice must be strings');
  const definition = {
    id: raw.id,
    label: raw.label,
    synthetic: true as const,
    kind: 'synthetic-full-base' as const,
    notice: raw.notice,
    creature: { totalByRarity: creatureTotals, starterOwned: { rarity: starterIdx, count: 1, label: 'starter Native variant (one catalog common owned free at start)' } },
    habitat: { themes, starterOwnedTiles: 9, selection: 'sequential-selected-theme' as const, note: 'All 17 non-starter themes are reward-bound with 3C/2U/2R/1E/1L tiles. Theme 01 is already owned as the 9 placed starter tiles and counts toward the 162 target; 153 tiles remain to collect.' },
    style: { totalByRarity: styleTotals },
    goal: { requiresCapacityForCompletion: true, requiredPlacedTiles: 36, requiredActiveCreatures: 12, completionDefinition: 'All 60 native variants, all 162 unique tiles (9 starter tiles already owned) and all 60 synthetic styles owned, plus 36 placed tiles and 12 active creatures.', coreDefinition: 'Direction-enumerated core: creatures + habitat tiles + 36 active tiles / 12 active creatures; excludes the style-wardrobe tail.' },
    counts,
  };
  return { ...definition, fingerprint: hashValue(definition) };
}

export interface ActualCatalogEvidence {
  snapshotDate: string;
  sourceHashes: Record<string, string>;
  native: {
    registered: number;
    approved: number;
    provisional: number;
    approvedByRarity: Record<RarityKey, number>;
    registeredByRarity: Record<RarityKey, number>;
    provisionalByRarity: Record<RarityKey, number>;
    approvedByFamily: Record<string, Record<RarityKey, number>>;
    approvedVariantIds: string[];
    provisionalVariantIds: string[];
  };
  skins: {
    authored: number;
    byStatus: Record<string, number>;
    currentlyAcquirableRule: string;
    currentlyAcquirable: number;
    acquirableByRarity: Record<RarityKey, number>;
    acquirable: { id: string; label: string; rarity: string; status: string }[];
  };
  rewards: {
    eligibleRule: string;
    tileRewardsTotal: number;
    tileRewardsEligible: number;
    objectRewardsTotal: number;
    objectRewardsEligible: number;
    eligibleByRarity: Record<RarityKey, number>;
    eligibleTileByRarity: Record<RarityKey, number>;
    statuses: Record<string, number>;
    allEligibleAreProvisional: boolean;
    tileRewardIds: string[];
    objectRewardIds: string[];
  };
  habitats: { authoredDefinitions: number; byStatus: Record<string, number>; logicalTileEntries: number; rewardBoundThemePools: number; note: string };
  liveEconomy: {
    source: string;
    metaVersion: number;
    metaStatus: string;
    notes: string;
    commonBasePerMinute: number;
    rarityMultipliers: Record<string, number>;
    eggCosts: Record<string, number>;
    capsuleCosts: Record<string, number>;
    styleCost: number;
    offlineEfficiency: number;
    offlineCapHours: number;
    untouchedBySimulation: true;
  };
}

export interface LoadedActualCatalog { fixture: CatalogFixture; evidence: ActualCatalogEvidence; }

function bump(rec: Record<string, number>, key: string): void { rec[key] = (rec[key] ?? 0) + 1; }

/** Build the actual-catalog fixture from the checked-in content files without modifying them. */
export function loadActualCatalog(rootDir = REPO_ROOT): LoadedActualCatalog {
  const paths = {
    families: 'content/creatures/families.json',
    collection: 'content/collection.json',
    economy: 'content/economy.json',
    creature: 'content/creatures/curlet.json',
  };
  const rawText: Record<string, string> = {};
  const sourceHashes: Record<string, string> = {};
  for (const [key, rel] of Object.entries(paths)) {
    const text = readFileSync(`${rootDir.replace(/[\\/]$/, '')}/${rel}`, 'utf8');
    rawText[key] = text;
    sourceHashes[rel] = sha256Hex(text);
  }
  const families = obj(JSON.parse(rawText.families.replace(/^\uFEFF/, '')), 'families');
  const collection = obj(JSON.parse(rawText.collection.replace(/^\uFEFF/, '')), 'collection');
  const economy = obj(JSON.parse(rawText.economy.replace(/^\uFEFF/, '')), 'economy');
  const creatureLive = obj(JSON.parse(rawText.creature.replace(/^\uFEFF/, '')), 'curlet');

  // ---- native creatures: only explicit human-approved variants are eligible for paid pools (fail closed on provisional).
  const fam = obj(families.families, 'families.families');
  const registeredByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const approvedByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const provisionalByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const approvedByFamily: Record<string, Record<RarityKey, number>> = {};
  const approvedVariantIds: string[] = [];
  const provisionalVariantIds: string[] = [];
  let registered = 0; let approved = 0; let provisional = 0;
  for (const [familyId, fraw] of Object.entries(fam)) {
    const f = obj(fraw, `families.${familyId}`);
    if (!isObj(f.variants)) continue;
    approvedByFamily[familyId] = recordFromTuple([0, 0, 0, 0, 0]);
    for (const [variantKey, vraw] of Object.entries(f.variants)) {
      const v = obj(vraw, `families.${familyId}.variants.${variantKey}`);
      if (typeof v.rarity !== 'string' || !(RARITY_KEYS as readonly string[]).includes(v.rarity)) throw new Error(`unexpected variant rarity ${String(v.rarity)}`);
      const rarity = v.rarity as RarityKey;
      registered++; registeredByRarity[rarity]++;
      const id = typeof v.id === 'string' ? v.id : variantKey;
      if (v.approval === 'approved') {
        approved++; approvedByRarity[rarity]++; approvedByFamily[familyId][rarity]++; approvedVariantIds.push(id);
      } else if (v.approval === 'provisional') {
        provisional++; provisionalByRarity[rarity]++; provisionalVariantIds.push(id);
      } else throw new Error(`variant ${id} has neither approved nor provisional approval flag`);
    }
  }
  const starterIdx = approvedByRarity.common > 0 ? 0 : -1;
  if (starterIdx !== 0) throw new Error('actual approved creature pool has no common starter; cannot model starter ownership');

  // ---- skins currently acquirable under the live legacy rule: not planned and bound.
  const skinsRaw = obj(collection.skins, 'collection.skins');
  const skinStatuses: Record<string, number> = {};
  const skinByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const acquirableSkins: { id: string; label: string; rarity: string; status: string }[] = [];
  let skinsAuthored = 0;
  for (const [id, sraw] of Object.entries(skinsRaw)) {
    const skin = obj(sraw, `skins.${id}`);
    skinsAuthored++;
    const status = String(skin.status); bump(skinStatuses, status);
    if (status !== 'planned' && skin.binding) {
      if (typeof skin.rarity !== 'string' || !(RARITY_KEYS as readonly string[]).includes(skin.rarity)) throw new Error(`skin ${id}: unexpected rarity`);
      skinByRarity[skin.rarity as RarityKey]++;
      acquirableSkins.push({ id, label: String(skin.label), rarity: skin.rarity, status });
    }
  }

  // ---- current habitat capsule rewards eligible under legacy status rules (`status !== planned`, bound tile/object).
  const rewardByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const rewardTileByRarity: Record<RarityKey, number> = recordFromTuple([0, 0, 0, 0, 0]);
  const rewardStatuses: Record<string, number> = {};
  const tileRewardIds: string[] = [];
  const objectRewardIds: string[] = [];
  const habitatsRaw = obj(collection.habitats, 'collection.habitats');
  const habitatStatuses: Record<string, number> = {};
  let logicalTileEntries = 0;
  for (const [id, hraw] of Object.entries(habitatsRaw)) {
    const h = obj(hraw, `habitats.${id}`);
    bump(habitatStatuses, String(h.status));
    if (Array.isArray(h.tiles)) logicalTileEntries += h.tiles.length;
  }
  const tileRewards = obj(collection.tileRewards, 'collection.tileRewards');
  let tileRewardsEligible = 0;
  for (const [id, rraw] of Object.entries(tileRewards)) {
    const r = obj(rraw, `tileRewards.${id}`);
    const status = String(r.status); bump(rewardStatuses, status);
    const habitat = isObj(habitatsRaw[String(r.habitat)]) ? obj(habitatsRaw[String(r.habitat)], `habitat ${String(r.habitat)}`) : null;
    if (status !== 'planned' && habitat && habitat.status !== 'planned') {
      if (typeof r.rarity !== 'string' || !(RARITY_KEYS as readonly string[]).includes(r.rarity)) throw new Error(`tile reward ${id}: unexpected rarity`);
      rewardByRarity[r.rarity as RarityKey]++; rewardTileByRarity[r.rarity as RarityKey]++;
      tileRewardsEligible++; tileRewardIds.push(id);
    }
  }
  const objectRewards = obj(collection.objectRewards, 'collection.objectRewards');
  let objectRewardsEligible = 0;
  for (const [id, rraw] of Object.entries(objectRewards)) {
    const r = obj(rraw, `objectRewards.${id}`);
    const status = String(r.status); bump(rewardStatuses, status);
    if (status !== 'planned') {
      if (typeof r.rarity !== 'string' || !(RARITY_KEYS as readonly string[]).includes(r.rarity)) throw new Error(`object reward ${id}: unexpected rarity`);
      rewardByRarity[r.rarity as RarityKey]++;
      objectRewardsEligible++; objectRewardIds.push(id);
    }
  }
  const allEligibleAreProvisional = [...tileRewardIds, ...objectRewardIds].every((id) => {
    const fromTile = tileRewards[id];
    const fromObject = objectRewards[id];
    const status = isObj(fromTile) ? fromTile.status : isObj(fromObject) ? fromObject.status : undefined;
    return status === 'provisional';
  });

  const totalByRarity: RarityCounts = [approvedByRarity.common, approvedByRarity.uncommon, approvedByRarity.rare, approvedByRarity.epic, approvedByRarity.legendary];
  const styleTotals: RarityCounts = [skinByRarity.common, skinByRarity.uncommon, skinByRarity.rare, skinByRarity.epic, skinByRarity.legendary];
  const totalThemeCounts: RarityCounts = [rewardByRarity.common, rewardByRarity.uncommon, rewardByRarity.rare, rewardByRarity.epic, rewardByRarity.legendary];
  const tileThemeCounts: RarityCounts = [rewardTileByRarity.common, rewardTileByRarity.uncommon, rewardTileByRarity.rare, rewardTileByRarity.epic, rewardTileByRarity.legendary];
  for (let r = 0; r < 5; r++) if (tileThemeCounts[r] > totalThemeCounts[r]) throw new Error('tile reward counts exceed total habitat reward counts');
  const habitatCount = sum(totalThemeCounts);
  const styleCount = sum(styleTotals);
  if (habitatCount <= 0 || styleCount <= 0) throw new Error('actual snapshot has an empty habitat or style pool');

  const counts: Record<string, number | boolean | string> = {
    synthetic: false,
    nativeRegistered: registered,
    nativeApproved: approved,
    nativeProvisional: provisional,
    nativeApprovedByRarity: JSON.stringify(approvedByRarity),
    authoredThemes: Object.keys(habitatsRaw).length,
    authoredLogicalTileEntries: logicalTileEntries,
    habitatDefinitionsPlayable: habitatStatuses.playable ?? 0,
    habitatDefinitionsProvisional: habitatStatuses.provisional ?? 0,
    habitatDefinitionsPlanned: habitatStatuses.planned ?? 0,
    approvedCreatureTargets: sum(totalByRarity),
    eligibleHabitatRewards: habitatCount,
    eligibleTileRewards: tileThemeCounts.reduce((a, b) => a + b, 0),
    eligibleObjectRewards: habitatCount - tileThemeCounts.reduce((a, b) => a + b, 0),
    rewardBoundThemePools: 0,
    allEligibleHabitatRewardsProvisional: allEligibleAreProvisional,
    stylesAuthored: skinsAuthored,
    eligibleStyles: styleCount,
    playableStyles: skinStatuses.playable ?? 0,
    provisionalStyles: skinStatuses.provisional ?? 0,
    plannedStyles: skinStatuses.planned ?? 0,
    activeTilesTarget: 36,
    activeCreaturesTarget: 12,
  };

  const definition = {
    id: ACTUAL_FIXTURE_ID,
    label: 'ACTUAL catalog snapshot read from content/ (2026-12-16): 52 human-approved native variants + currently acquirable rewards under legacy eligibility rules',
    synthetic: false,
    kind: 'actual-catalog-snapshot' as const,
    notice: 'ACTUAL content snapshot, not synthetic data: 60 registered native designs = 52 human-approved + 8 provisional Grubbin. Only the 52 approved variants enter the modeled creature pool. The 8 currently acquirable skins are 7 playable + 1 provisional; all 18 currently eligible habitat rewards are provisional and exposed only because the legacy rule is status !== planned. This fixture describes what current content would yield under candidate mechanics; it is NOT approval to sell provisional rewards (BL-0015). Actual rewards are not reward-bound per theme, so they are modeled as one compatibility pool.',
    creature: { totalByRarity, starterOwned: { rarity: 0, count: 1, label: 'approved starter common variant (original Curlet) already counted in the 52; one owned free at start' } },
    habitat: {
      themes: [{ id: 'actual-current-eligible-habitat-rewards', totalByRarity: totalThemeCounts, tileByRarity: tileThemeCounts, starterOwned: false }],
      starterOwnedTiles: 9,
      selection: 'single-compatibility-pool' as const,
      note: 'The actual collection defines 18 eligible rewards across the provisionally-playable Forest/Park tiles plus global decoration objects; it has no 18-theme × 9 reward-bound pools. For modeling only, those 18 current rewards form one pool and the per-theme habitat pity counters operate on that pool. Starter world tiles are generic placed starter tiles (9) and do not pre-own any eligible reward. Every habitat draw that resolves to a tile reward gives a placeable copy; object rewards do not.',
    },
    style: { totalByRarity: styleTotals },
    goal: { requiresCapacityForCompletion: false, requiredPlacedTiles: 36, requiredActiveCreatures: 12, completionDefinition: 'All 52 approved native variants, all 18 currently eligible habitat rewards and all 8 currently acquirable styles owned. Capacity milestones (36 placed tiles / 12 active creatures) are reported separately and are not required for actual-catalog completion.', coreDefinition: 'Creatures + habitat rewards only; styles and full capacity are reported separately for the actual snapshot.' },
    counts,
  };
  const fixture: CatalogFixture = { ...definition, fingerprint: hashValue(definition) };

  const incomeRaw = isObj(creatureLive.economy) ? obj(creatureLive.economy, 'creature.economy') : {};
  const passive = obj(economy.passive ?? {}, 'economy.passive');
  const rarRaw = obj(economy.rarities ?? {}, 'economy.rarities');
  const rarityMultipliers: Record<string, number> = {};
  for (const key of RARITY_KEYS) {
    const r = isObj(rarRaw[key]) ? obj(rarRaw[key], `economy.rarities.${key}`) : {};
    if (typeof r.pointsMultiplier === 'number') rarityMultipliers[key] = r.pointsMultiplier;
  }
  const eggCosts: Record<string, number> = {};
  if (isObj(economy.eggs)) for (const [id, e] of Object.entries(economy.eggs)) { const o = obj(e, `egg ${id}`); if (typeof o.cost === 'number') eggCosts[id] = o.cost; }
  const capsuleCosts: Record<string, number> = {};
  if (isObj(collection.capsules)) for (const [id, c] of Object.entries(collection.capsules)) { const o = obj(c, `capsule ${id}`); if (typeof o.cost === 'number') capsuleCosts[id] = o.cost; }
  const meta = isObj(economy.meta) ? economy.meta : {};
  const evidence: ActualCatalogEvidence = {
    snapshotDate: '2026-12-16',
    sourceHashes,
    native: { registered, approved, provisional, approvedByRarity, registeredByRarity, provisionalByRarity, approvedByFamily, approvedVariantIds, provisionalVariantIds },
    skins: { authored: skinsAuthored, byStatus: skinStatuses, currentlyAcquirableRule: 'status !== planned && binding present (legacy eligible rule, matches stylePoolOfRarity)', currentlyAcquirable: styleCount, acquirableByRarity: skinByRarity, acquirable: acquirableSkins },
    rewards: { eligibleRule: 'current content status !== planned and bound tile/object reward (legacy habitat capsule rule); tile also needs non-planned habitat', tileRewardsTotal: Object.keys(tileRewards).length, tileRewardsEligible, objectRewardsTotal: Object.keys(objectRewards).length, objectRewardsEligible, eligibleByRarity: rewardByRarity, eligibleTileByRarity: rewardTileByRarity, statuses: rewardStatuses, allEligibleAreProvisional, tileRewardIds, objectRewardIds },
    habitats: { authoredDefinitions: Object.keys(habitatsRaw).length, byStatus: habitatStatuses, logicalTileEntries, rewardBoundThemePools: 0, note: '18 authored definitions × 9 logical tile entries = 162 logical tiles, but only 18 eligible rewards (9 tile + 9 object) exist in tileRewards/objectRewards and none are theme-bound full pools. No claim of playable full-base themes.' },
    liveEconomy: { source: 'content/economy.json + content/collection.json capsules', metaVersion: typeof meta.version === 'number' ? meta.version : Number(meta.version), metaStatus: String(meta.status), notes: String(meta.notes), commonBasePerMinute: typeof incomeRaw.basePointsPerMinute === 'number' ? incomeRaw.basePointsPerMinute : NaN, rarityMultipliers, eggCosts, capsuleCosts, styleCost: capsuleCosts.style ?? NaN, offlineEfficiency: typeof passive.offlineEfficiency === 'number' ? passive.offlineEfficiency : NaN, offlineCapHours: typeof passive.offlineCapHours === 'number' ? passive.offlineCapHours : NaN, untouchedBySimulation: true },
  };
  return { fixture, evidence };
}

export function loadFixtureById(id: string, rootDir = REPO_ROOT): CatalogFixture {
  if (id === SYNTHETIC_FIXTURE_ID) return loadSyntheticFixture();
  if (id === ACTUAL_FIXTURE_ID) return loadActualCatalog(rootDir).fixture;
  throw new Error(`Unknown fixture id: ${id}`);
}
