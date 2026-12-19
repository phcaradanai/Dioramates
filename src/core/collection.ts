/**
 * Pure collection helpers (User's Content & Collection V1): entry eligibility and tier-first
 * capsule rolls over the canonical `Content['collection']` section (src/core/schema.ts — catalog
 * task owns the shape and validates bindings). Paid random pools are FAIL-CLOSED: a reward is eligible
 * only when it is playable AND carries explicit human approval evidence for this exact entry, its
 * container (habitat for tiles) is likewise approved, and its binding resolves. Legacy playable/
 * provisional catalog entries stay readable/owned but are never sold until approved. A capsule must
 * also explicitly opt in with `saleEnabled: true` and have an eligible entry in every weighted tier.
 */
import type { CollectionT, Content, ObjectRewardT, SkinT, TileRewardT } from './schema.ts';
import { rollRarity } from './economy.ts';
import type { Rng } from './rng.ts';

export type CatalogStatus = 'playable' | 'provisional' | 'planned';
export interface ApprovalEvidence { status?: string; registry?: string }
export interface ApprovableDef { status?: CatalogStatus; approval?: ApprovalEvidence }

/** Legacy content-availability predicate retained for owned/cosmetic compatibility (NOT a paid-pool test). */
export function isAcquirable(status: CatalogStatus): boolean {
  return status !== 'planned';
}

/** Explicit human approval evidence for this exact entry. Missing/malformed evidence fails closed. */
export function hasApprovalEvidence(def: ApprovableDef | undefined | null): boolean {
  return !!def && def.approval?.status === 'approved' && typeof def.approval.registry === 'string' && def.approval.registry.trim().length > 0;
}

/** Paid acquisition eligibility: playable + explicit approval evidence. Never inferred from status alone. */
export function isSellableReward(def: ApprovableDef | undefined | null): boolean {
  return !!def && def.status === 'playable' && hasApprovalEvidence(def);
}

/** A skin fits a creature when its body list names the creature's species (= body family) id. */
export function skinFitsCreature(skin: SkinT, species: string): boolean {
  // Existing owned looks may still be worn; this cosmetic fit check is not a sale eligibility decision.
  return isAcquirable(skin.status) && !!skin.binding && skin.bodies.includes(species);
}

/** The tier-odds table for a capsule kind, straight from content (weights sum to exactly 100). */
export function capsuleOdds(coll: CollectionT, kind: 'habitat' | 'style'): Record<string, number> {
  return coll.capsules[kind].rarityWeights;
}

/** Odds as the shop shows them: each rarity's share of the total weight. */
export function oddsPercent(weights: Record<string, number>): { rarity: string; percent: number }[] {
  const total = Object.values(weights).reduce((s, w) => s + Math.max(0, w), 0) || 1;
  return Object.entries(weights).map(([rarity, w]) => ({ rarity, percent: Math.round((Math.max(0, w) / total) * 10000) / 100 }));
}

export interface HabitatPool {
  tiles: Record<string, TileRewardT & { id: string }>;
  objects: Record<string, ObjectRewardT & { id: string }>;
}

/**
 * Habitat-capsule pool of one rarity: tile rewards whose habitat is not planned and whose tile
 * binding exists in the registry, and object rewards whose object+rarity-assigned-variant binding exists.
 */
export function habitatPoolOfRarity(coll: CollectionT, rarity: string, content: Content): HabitatPool {
  const tiles: HabitatPool['tiles'] = {};
  for (const [id, def] of Object.entries(coll.tileRewards)) {
    if (def.rarity !== rarity || !isSellableReward(def)) continue;
    const habitat = coll.habitats[def.habitat];
    if (!habitat || !isSellableReward(habitat)) continue; // both reward and habitat theme need explicit approval
    if (!content.tiles.types[def.tile]) continue; // dangling binding: not acquirable
    tiles[id] = { ...def, id };
  }
  const objects: HabitatPool['objects'] = {};
  for (const [id, def] of Object.entries(coll.objectRewards)) {
    if (def.rarity !== rarity || !isSellableReward(def)) continue;
    const obj = content.objects.objects[def.object];
    const variant = obj?.variants[def.variant];
    if (!variant?.rarity) continue; // a reward rarity cannot assign rarity to an unassigned object variant
    objects[id] = { ...def, id };
  }
  return { tiles, objects };
}

/** Style-capsule pool of one rarity: skins that are not planned and carry their binding. */
export function stylePoolOfRarity(coll: CollectionT, rarity: string): Record<string, SkinT & { id: string }> {
  const out: Record<string, SkinT & { id: string }> = {};
  for (const [id, def] of Object.entries(coll.skins)) {
    if (def.rarity !== rarity || !isSellableReward(def) || !def.binding) continue;
    out[id] = { ...def, id };
  }
  return out;
}

export type CapsuleRoll =
  | { ok: true; kind: 'tile' | 'object' | 'skin'; defId: string; label: string; rarity: string }
  | { ok: false; reason: 'unknown' | 'locked' };

/**
 * One capsule roll: tier first (the capsule's rarityWeights, summing to 100), then a uniform pick
 * within the tier's eligible entries. A rolled tier with no eligible entry is a content error
 * (`unknown`), never a silent skip to another tier — the catalog validates that every rollable
 * tier has an entry, and this refuses loudly (and without charging) if it does not.
 */
export function rollCapsule(content: Content, kind: 'habitat' | 'style', rng: Rng): CapsuleRoll {
  if (!capsuleAvailable(content, kind)) return { ok: false, reason: 'locked' };
  const coll = content.collection;
  const rarity = rollRarity(capsuleOdds(coll, kind), rng);
  if (kind === 'habitat') {
    const pool = habitatPoolOfRarity(coll, rarity, content);
    const entries = [
      ...Object.keys(pool.tiles).map((id) => ({ kind: 'tile' as const, id, def: pool.tiles[id] })),
      ...Object.keys(pool.objects).map((id) => ({ kind: 'object' as const, id, def: pool.objects[id] })),
    ];
    if (!entries.length) return { ok: false, reason: 'unknown' };
    const e = rng.pick(entries);
    return { ok: true, kind: e.kind, defId: e.id, label: e.def.label, rarity: e.def.rarity };
  }
  const pool = stylePoolOfRarity(coll, rarity);
  const ids = Object.keys(pool);
  if (!ids.length) return { ok: false, reason: 'unknown' };
  const id = rng.pick(ids);
  return { ok: true, kind: 'skin', defId: id, label: pool[id].label, rarity: pool[id].rarity };
}

function capsulePoolIssues(content: Content, kind: 'habitat' | 'style'): string[] {
  const coll = content.collection;
  const issues: string[] = [];
  const odds = capsuleOdds(coll, kind);
  for (const rarity of Object.keys(odds).filter((r) => odds[r] > 0)) {
    if (kind === 'habitat') {
      const pool = habitatPoolOfRarity(coll, rarity, content);
      if (!Object.keys(pool.tiles).length && !Object.keys(pool.objects).length)
        issues.push(`habitat capsule: rarity ${rarity} has no approved eligible tile or object reward`);
    } else if (!Object.keys(stylePoolOfRarity(coll, rarity)).length)
      issues.push(`style capsule: rarity ${rarity} has no approved eligible skin`);
  }
  return issues;
}

/** Pool completeness under the fail-closed approval policy (independent of whether sale is enabled). */
export function validateCapsulePools(content: Content): string[] {
  return [...capsulePoolIssues(content, 'habitat'), ...capsulePoolIssues(content, 'style')];
}

/** Why a capsule may not be sold right now. Empty array = explicitly enabled and every weighted tier has approved rewards. */
export function capsuleSaleIssues(content: Content, kind: 'habitat' | 'style'): string[] {
  const def = content.collection.capsules[kind];
  const issues = capsulePoolIssues(content, kind);
  if (def.saleEnabled !== true) issues.unshift(`${kind} capsule: sale is not enabled (saleEnabled !== true)`);
  return issues;
}

export function capsuleAvailable(content: Content, kind: 'habitat' | 'style'): boolean {
  return capsuleSaleIssues(content, kind).length === 0;
}

/** Dew granted for exchanging a surplus duplicate of the given rarity. */
export function dewFor(coll: CollectionT, rarity: string): number {
  return coll.exchangeDew[rarity] ?? 0;
}

/** The capacity tier, clamped into the content table (a save's tier can outlive a shorter table). */
export function capacityAt(coll: CollectionT, tier: number): CollectionT['capacities'][number] {
  return coll.capacities[Math.min(tier, coll.capacities.length - 1)];
}
