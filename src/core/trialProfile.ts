/**
 * R06 trial profile — the isolated, explicitly labelled development configuration that lets the real game runtime play
 * the complete gacha loop (draw, pity, tickets, duplicates, Stardust, history) with candidate numbers.
 *
 * It is NEVER the shipping configuration: nothing here is Human-approved balance, and it is activated only by the
 * `--trial=gacha` launch flag / `?trial=gacha` page parameter (isolated profile). The production adapter
 * (`buildGachaCatalog` with mode 'production') uses only entries carrying real approval evidence and a Human-approved price,
 * so with today's content (price unapproved) it fails closed and sells nothing.
 */
import type { GardenEventRules } from './gardenEvents.ts';
import type { PersonalityRules } from './personality.ts';
import type { CelebrationRules } from './celebrations.ts';
import { z } from 'zod';
import profileJson from '../../docs/production/candidates/r06-trial-profile-v1.json';
import type { Content } from './schema.ts';
import type { ProgressionRuntimeConfig } from './progressionContract.ts';
import { validateJournalRules, type JournalRules } from './journal.ts';
import {
  GACHA_SCHEMA_VERSION, type GachaCatalog, type GachaEntry, type GachaPolicy, type GachaPoolCatalog,
} from './gacha.ts';

const Weights = z.record(z.string(), z.number().min(0));
const TrialMachine = z.object({
  label: z.string().min(1),
  blurb: z.string().min(1),
  kind: z.enum(['creature', 'habitat', 'style']),
  dewCost: z.number().min(0).nullable(),
  weights: Weights,
  pity: z.record(z.string(), z.number().int().min(1)).optional(),
  newFirst: z.boolean().optional(),
  counterScope: z.enum(['machine', 'theme']),
  duplicate: z.enum(['recycle', 'keep']).optional(),
});
export const TrialProfileSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  status: z.literal('trial-not-approved'),
  label: z.string().min(1),
  banner: z.string().min(1),
  approval: z.string(),
  income: z.object({
    basePointsPerMinute: z.number().positive(),
    rarityMultipliers: z.record(z.string(), z.number().positive()),
    offlineEfficiency: z.number().min(0).max(1),
    offlineCapHours: z.number().positive(),
    note: z.string().optional(),
  }),
  gacha: z.object({
    historyLimit: z.number().int().min(1),
    eggHatchMinutes: z.number().positive(),
    /** 'optional' makes every owned trial egg hatch-ready immediately; holding an egg unhatched is always the player's choice. */
    eggIncubation: z.enum(['timed', 'optional']).optional(),
    starterTickets: z.record(z.string(), z.number().int().min(0)),
    stardust: z.object({ duplicateReturns: z.record(z.string(), z.number().int().min(0)), exchangeCosts: z.record(z.string(), z.number().int().min(1)) }),
    machines: z.record(z.string(), TrialMachine),
  }),
  /** Hostable celebrations (candidate prices, from the approved trial examples). */
  celebrations: z.object({ celebrations: z.array(z.object({
    id: z.string().min(1), label: z.string().min(1), blurb: z.string().min(1), dewCost: z.number().int().min(0), seconds: z.number().min(5), bondPoints: z.number().min(0),
    hours: z.tuple([z.number().min(0).max(24), z.number().min(0).max(24)]).optional(), line: z.string().min(1),
    effect: z.object({ emotes: z.array(z.string().min(1)).min(1), petals: z.number().int().min(0), sparkles: z.number().int().min(0), gather: z.boolean(), gatherSpacing: z.number().positive().optional() }),
  })) }),
  /** Personality CANDIDATES per body form (continuation 17): identity text and behaviour lean, pending Human approval. */
  personalities: z.record(z.string(), z.object({
    talent: z.string().min(1), summary: z.string().min(1), traits: z.array(z.string().min(1)), likes: z.array(z.string().min(1)),
    quirks: z.array(z.string().min(1)).min(1), bias: z.record(z.string(), z.number().min(0.5).max(2)),
  })),
  /** Bonds, biography and milestones (R06). Same isolation: trial wording and thresholds, not final design. */
  journal: z.object({
    levels: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), at: z.number().min(0) })).min(1),
    defaultCooldownSeconds: z.number().min(0),
    repeatCounts: z.array(z.number().int().min(2)),
    dailyMomentCap: z.number().int().min(1),
    entryLimit: z.number().int().min(10),
    hatchPoints: z.number().min(0),
    activeMinutesPerPoint: z.number().min(0),
    moments: z.record(z.string(), z.object({ points: z.number().min(0), first: z.string().min(1), again: z.string().optional(), liking: z.string().min(1).optional(), cooldownSeconds: z.number().min(0).optional() })),
    friendship: z.object({
      points: z.number().min(0), rangeMeters: z.number().positive(), dwellSeconds: z.number().positive(), cooldownSeconds: z.number().min(0), lineCooldownSeconds: z.number().min(0).optional(), first: z.string().min(1), again: z.string().min(1),
      levels: z.array(z.object({ label: z.string().min(1), at: z.number().int().min(1) })).min(1),
      maxPairs: z.number().int().min(1).max(512).optional(),
    }).optional(),
    album: z.object({ manualLimit: z.number().int().min(1), autoLimit: z.number().int().min(1), maxImageChars: z.number().int().min(1024) }).optional(),
    achievements: z.array(z.object({
      id: z.string().min(1), label: z.string().min(1), description: z.string().min(1),
      when: z.union([z.object({ counter: z.string().min(1), atLeast: z.number().min(1) }), z.object({ bondLevel: z.string().min(1), creatures: z.number().int().min(1) })]),
    })),
  }),
  /** Garden visits (R06): rare optional happenings. Same isolation: not live, not approved. */
  events: z.object({
    firstAfterSeconds: z.number().min(0),
    gapSeconds: z.tuple([z.number().min(1), z.number().min(1)]),
    retrySeconds: z.number().min(1),
    minGift: z.number().min(0),
    events: z.array(z.object({
      id: z.string().min(1), label: z.string().min(1), line: z.string().min(1), toast: z.string().min(1),
      weight: z.number().positive(), hours: z.tuple([z.number().min(0).max(24), z.number().min(0).max(24)]).optional(), dryOnly: z.boolean().optional(),
      effect: z.object({
        weather: z.object({ mode: z.enum(['rain', 'snow']), intensity: z.number().min(0).max(1), seconds: z.number().min(5) }).optional(),
        dewBurst: z.number().int().min(1).max(12).optional(),
      }).optional(),
      giftMinutes: z.number().min(0),
    })).min(1),
  }),
  /** Plot/slot progression trial (R05). Same isolation: not live, not approved. */
  progression: z.object({
    edition: z.enum(['demo', 'ea']),
    rules: z.object({
      schemaVersion: z.literal(1),
      plotSide: z.number().int().min(1),
      slotsPerPlot: z.number().int().min(0),
      editions: z.object({
        demo: z.object({ maxPlots: z.number().int().min(1), maxTiles: z.number().int().min(0), activeCap: z.number().int().min(0) }),
        ea: z.object({ maxPlots: z.number().int().min(1), maxTiles: z.number().int().min(0), activeCap: z.number().int().min(0) }),
      }),
    }),
    starterSlots: z.number().int().min(0),
    slotPrices: z.array(z.number().int().min(0)),
  }),
  /** Legacy acquisition systems safely retired in this profile: no new sales/rerolls, owned eggs/creatures preserved. */
  legacy: z.object({
    eggs: z.literal('retired'),
    colorReroll: z.literal('retired'),
    capsules: z.literal('retired'),
    hatchOwnedEggs: z.literal('preserved'),
  }).optional(),
});
export type TrialProfile = z.infer<typeof TrialProfileSchema>;

/** Presentation + trial extras the Player/UI need beside the engine's pure policy and catalog. */
export interface GachaPresentation {
  /** Present only for a trial profile: the player-visible honesty label. */
  trial?: { label: string; banner: string };
  machines: Record<string, { label: string; blurb: string }>;
  poolLabels: Record<string, Record<string, string>>;
  starterTickets: Record<string, number>;
  eggHatchMinutes: number;
  /** Absent legacy configs keep timed shipping incubation. Candidate trial configs choose 'optional' (no mandatory waiting). */
  eggIncubation?: 'timed' | 'optional';
}
export interface GachaRuntimeConfig { policy: GachaPolicy; catalog: GachaCatalog; presentation: GachaPresentation }

export function loadTrialProfile(raw: unknown = profileJson): TrialProfile {
  const parsed = TrialProfileSchema.parse(raw);
  // Duplicate achievement ids make one-time milestones ambiguous: the whole trial profile fails closed.
  const errors = validateJournalRules(parsed.journal);
  if (errors.length) throw new Error(`invalid trial profile journal rules: ${errors.join('; ')}`);
  return parsed;
}

/** Legacy eggs, colour rerolls and capsule sales are retired only when the profile explicitly says so. */
export function legacyAcquisitionRetired(profile: TrialProfile): boolean {
  return profile.legacy?.eggs === 'retired' && profile.legacy?.colorReroll === 'retired' && profile.legacy?.capsules === 'retired';
}

/** A deep copy of the content with the trial income numbers applied (the live content is never touched). */
export function applyTrialIncome(content: Content, profile: TrialProfile): Content {
  const c = structuredClone(content);
  c.creature.economy.basePointsPerMinute = profile.income.basePointsPerMinute;
  for (const [rarity, mult] of Object.entries(profile.income.rarityMultipliers)) {
    if (c.economy.rarities[rarity]) c.economy.rarities[rarity].pointsMultiplier = mult;
  }
  c.economy.passive.offlineEfficiency = profile.income.offlineEfficiency;
  c.economy.passive.offlineCapHours = profile.income.offlineCapHours;
  return c;
}

export function buildTrialProgression(profile: TrialProfile): ProgressionRuntimeConfig {
  const p = profile.progression;
  return { rules: p.rules, edition: p.edition, starterSlots: p.starterSlots, slotPrices: p.slotPrices, trial: profile.label };
}

export function buildTrialCelebrations(profile: TrialProfile): CelebrationRules {
  return profile.celebrations;
}

export function buildTrialPersonalities(profile: TrialProfile): PersonalityRules {
  return profile.personalities;
}

export function buildTrialEvents(profile: TrialProfile): GardenEventRules {
  return profile.events;
}

export function buildTrialJournal(profile: TrialProfile): JournalRules {
  return profile.journal;
}

export const APPROVAL_REGISTRY = 'approved/approvals.jsonl';
export const TRIAL_REGISTRY = 'TRIAL-FIXTURE: isolated trial profile only, not a human approval';

export function buildGachaPolicy(profile: TrialProfile, content: Content): GachaPolicy {
  const rarities = Object.entries(content.economy.rarities).sort((a, b) => a[1].order - b[1].order).map(([id]) => id);
  const machines: Record<string, GachaPolicy['machines'][string]> = {};
  for (const [id, m] of Object.entries(profile.gacha.machines)) {
    machines[id] = {
      kind: m.kind, dewCost: m.dewCost, weights: m.weights, ...(m.pity ? { pity: m.pity } : {}),
      ...(m.newFirst !== undefined ? { newFirst: m.newFirst } : {}), counterScope: m.counterScope, ...(m.duplicate ? { duplicate: m.duplicate } : {}),
    };
  }
  return { schemaVersion: GACHA_SCHEMA_VERSION, rarities, stardust: profile.gacha.stardust, historyLimit: profile.gacha.historyLimit, machines };
}

export type CatalogMode = 'production' | 'trial';

/**
 * Resolve the catalog from live content. Production mode: an entry is rollable only with explicit approval evidence,
 * and a capsule pool only when `saleEnabled`. Trial mode: non-planned art without evidence is marked with the
 * TRIAL-FIXTURE registry so the whole loop is playable; creature variants still come only from their real approval flag.
 */
export function buildGachaCatalog(content: Content, mode: CatalogMode): GachaCatalog {
  const coll = content.collection;
  const trial = mode === 'trial';
  const approvedEntry = (id: string, rarity: string, evidence: { status?: string; registry?: string } | undefined, playable: boolean, grant: GachaEntry['grant']): GachaEntry => {
    if (evidence?.status === 'approved' && evidence.registry?.trim()) return { id, rarity, approval: { status: 'approved', registry: evidence.registry }, grant };
    if (trial && playable) return { id, rarity, approval: { status: 'approved', registry: TRIAL_REGISTRY }, grant };
    return { id, rarity, approval: { status: 'provisional' }, grant };
  };
  // Creature Egg: every registered native variant; only human-approved ones are rollable (real approval flag, no trial widening).
  const creatureEntries: GachaEntry[] = [];
  for (const [species, fam] of Object.entries(content.families.families)) {
    for (const [variant, def] of Object.entries(fam.variants ?? {})) {
      creatureEntries.push({
        id: `${species}:${variant}`, rarity: def.rarity,
        approval: def.approval === 'approved' ? { status: 'approved', registry: APPROVAL_REGISTRY } : { status: 'provisional' },
        grant: { kind: 'creature', species, variant },
      });
    }
  }
  const objectEntries = (poolId: string): GachaEntry[] => Object.entries(coll.objectRewards).map(([defId, d]) =>
    approvedEntry(`${poolId}/${defId}`, d.rarity, d.approval, d.status !== 'planned', { kind: 'object', defId }));
  const habitatPools: Record<string, GachaPoolCatalog> = {};
  const themes = new Set(Object.values(coll.tileRewards).map((t) => t.habitat));
  for (const theme of themes) {
    const tiles = Object.entries(coll.tileRewards).filter(([, d]) => d.habitat === theme)
      .map(([defId, d]) => approvedEntry(`${theme}/${defId}`, d.rarity, d.approval, d.status !== 'planned', { kind: 'tile', defId }));
    habitatPools[theme] = { onSale: trial || coll.capsules.habitat.saleEnabled === true, entries: [...tiles, ...objectEntries(theme)] };
  }
  const skinEntries = Object.entries(coll.skins).map(([defId, d]) => approvedEntry(defId, d.rarity, d.approval, d.status !== 'planned', { kind: 'skin', defId }));
  return {
    schemaVersion: GACHA_SCHEMA_VERSION,
    machines: {
      creature: { pools: { default: { onSale: true, entries: creatureEntries } } },
      habitat: { pools: habitatPools },
      style: { pools: { default: { onSale: trial || coll.capsules.style.saleEnabled === true, entries: skinEntries } } },
    },
  };
}

/**
 * The trial runtime configuration: trial prices/odds/pity, a catalog resolved from the real content, and presentation text.
 * Machines that cannot be sold (no complete approved pool) are simply unavailable; the Player validates grantability.
 */
export function buildTrialGachaConfig(content: Content, profile: TrialProfile = loadTrialProfile()): GachaRuntimeConfig {
  const policy = buildGachaPolicy(profile, content);
  const catalog = buildGachaCatalog(content, 'trial');
  const machines = Object.fromEntries(Object.entries(profile.gacha.machines).map(([id, m]) => [id, { label: m.label, blurb: m.blurb }]));
  const poolLabels: Record<string, Record<string, string>> = { habitat: {} };
  for (const poolId of Object.keys(catalog.machines.habitat?.pools ?? {})) poolLabels.habitat[poolId] = content.collection.habitats[poolId]?.label ?? poolId;
  return {
    policy, catalog,
    presentation: { trial: { label: profile.label, banner: profile.banner }, machines, poolLabels, starterTickets: profile.gacha.starterTickets, eggHatchMinutes: profile.gacha.eggHatchMinutes, eggIncubation: profile.gacha.eggIncubation ?? 'timed' },
  };
}
