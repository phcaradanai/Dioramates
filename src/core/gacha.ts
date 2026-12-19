/**
 * R04 gacha contract — pure, deterministic, versioned policy engine (not wired to live content yet).
 *
 * A future Player/Ledger adapter supplies:
 *   • policy: trial or Human-approved machine numbers; this module owns no live prices or drop rates.
 *   • catalog: the approved entries resolved from versioned content, grouped into named pools/themes.
 *   • owned: the set of stable reward ids already owned by the player.
 * This reducer rolls only after status/pool/tender checks pass. It never mutates its inputs. Dew is returned
 * as a signed delta for the caller to commit with the returned state and granted reward in one save.
 */
import { Rng } from './rng.ts';

export const GACHA_SCHEMA_VERSION = 1 as const;

export interface GachaApproval {
  status: 'approved' | 'provisional' | 'draft' | 'rejected';
  /** Human approval registry/file reference. Required and non-blank for sale eligibility. */
  registry?: string;
}

/** How Player materializes a chosen reward. Supplied only by a trusted configured adapter, never by a roll. */
export type GachaGrant =
  | { kind: 'creature'; species: string; variant: string }
  | { kind: 'tile' | 'object' | 'skin'; defId: string };

/** One reward as exposed to this engine. The production adapter must resolve these from live content. */
export interface GachaEntry {
  id: string;
  rarity: string;
  approval?: GachaApproval;
  grant?: GachaGrant;
}

export interface GachaPoolCatalog {
  /** Explicit Human/commercial gate; a complete pool is still not for sale while this is not true. */
  onSale: boolean;
  entries: readonly GachaEntry[];
}

export interface GachaMachineCatalog {
  /** Pools are themes for habitat capsules; ordinary machines use a single 'default' pool. */
  pools: Readonly<Record<string, GachaPoolCatalog>>;
}

export interface GachaCatalog {
  schemaVersion: typeof GACHA_SCHEMA_VERSION;
  machines: Readonly<Record<string, GachaMachineCatalog>>;
}

export interface GachaMachinePolicy {
  kind: 'creature' | 'habitat' | 'style';
  /** Null/omitted = price not approved yet; the machine fails closed until a finite non-negative price exists. */
  dewCost?: number | null;
  /** Rarity weights. Positive weight tiers must each contain an approved reward in the chosen pool. */
  weights: Readonly<Record<string, number>>;
  /** e.g. epic:20, legendary:60. Counts successful draws since that tier-or-higher. */
  pity?: Readonly<Record<string, number>>;
  /** Prefer an unowned approved entry inside the rolled rarity whenever one exists. */
  newFirst?: boolean;
  /** 'theme' keeps independent counters per pool; 'machine' shares counters across all pools. */
  counterScope: 'machine' | 'theme';
  /**
   * What a duplicate roll does. 'recycle' (default) converts it to Stardust inside the draw. 'keep' hands the caller the
   * duplicate to keep (a placeable tile copy, a spare costume, an unhatched egg) and returns no Stardust at draw time;
   * the player may recycle that spare later for the same duplicate return.
   */
  duplicate?: 'recycle' | 'keep';
}

export interface GachaPolicy {
  schemaVersion: typeof GACHA_SCHEMA_VERSION;
  /** Rarity order low→high. Higher ranks reset lower tracked pity counters. */
  rarities: readonly string[];
  stardust: {
    /** Stardust returned automatically when a rolled reward is already owned. */
    duplicateReturns: Readonly<Record<string, number>>;
    /** Stardust price for choosing a reward of that rarity (grant happens in the caller's transaction). */
    exchangeCosts: Readonly<Record<string, number>>;
  };
  historyLimit: number;
  machines: Readonly<Record<string, GachaMachinePolicy>>;
}

export interface GachaDrawRecord {
  seq: number;
  at: number;
  machineId: string;
  poolId: string;
  rarity: string;
  rewardId: string;
  duplicate: boolean;
  stardustReturned: number;
  ticketUsed: boolean;
  /** Zero when a ticket paid; negative dew charged otherwise. Apply atomically with this state. */
  dewDelta: number;
  /** Highest forced floor applied on this draw, or null when the ordinary weighted roll decided rarity. */
  guarantee: string | null;
  /** True when a duplicate was kept for the player (machine policy `duplicate: 'keep'`) instead of converted to Stardust. */
  kept?: boolean;
}

/** Additive state intended for a future SaveState version; absent fields normalize to empty defaults. */
export interface GachaState {
  schemaVersion: typeof GACHA_SCHEMA_VERSION;
  stardust: number;
  tickets: Readonly<Record<string, number>>;
  /** Counter key is machineId, or machineId:poolId for theme-scoped machines. */
  counters: Readonly<Record<string, Readonly<Record<string, number>>>>;
  history: readonly GachaDrawRecord[];
  nextSeq: number;
}

export interface GachaDrawRequest {
  machineId: string;
  poolId?: string;
  /** Use one machine ticket instead of dew. Defaults to false. */
  useTicket?: boolean;
  /** Caller's current Dew balance, read before committing the returned dewDelta. */
  dewBalance?: number;
  at: number;
}

export type GachaDenial =
  | 'invalid-policy'
  | 'invalid-catalog'
  | 'unknown-machine'
  | 'unknown-pool'
  | 'unavailable'
  | 'insufficient-tickets'
  | 'insufficient-dew'
  | 'no-approved-rewards';

export type GachaDrawResult =
  | { ok: true; state: GachaState; record: GachaDrawRecord; dewDelta: number }
  | { ok: false; reason: GachaDenial };

export function newGachaState(): GachaState {
  return { schemaVersion: GACHA_SCHEMA_VERSION, stardust: 0, tickets: {}, counters: {}, history: [], nextSeq: 0 };
}

const isFiniteNonNegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const isSafeCount = (n: unknown): n is number => isFiniteNonNegative(n) && Number.isSafeInteger(n);
const rankMap = (policy: Pick<GachaPolicy, 'rarities'>): Map<string, number> => new Map(policy.rarities.map((r, i) => [r, i]));
const lookup = <T>(record: Readonly<Record<string, T>> | null | undefined, key: string): T | undefined =>
  record && Object.hasOwn(record, key) ? record[key] : undefined;
const isSafeKey = (key: string): boolean => key.length > 0 && !(key in Object.prototype);

/** Configuration errors keep a machine closed; an empty list means the policy is structurally rollable once priced. */
export function validateGachaPolicy(policy: GachaPolicy): string[] {
  const issues: string[] = [];
  if (!policy || policy.schemaVersion !== GACHA_SCHEMA_VERSION) return ['schemaVersion must be 1'];
  if (!policy.rarities.length) issues.push('rarities must not be empty');
  if (new Set(policy.rarities).size !== policy.rarities.length) issues.push('rarities must be unique');
  if (!isSafeCount(policy.historyLimit) || policy.historyLimit < 1) issues.push('historyLimit must be a positive integer');
  for (const rarity of policy.rarities) {
    if (!isSafeCount(policy.stardust.duplicateReturns[rarity])) issues.push('duplicate return missing/invalid for ' + rarity);
    if (!isSafeCount(policy.stardust.exchangeCosts[rarity]) || policy.stardust.exchangeCosts[rarity] < 1)
      issues.push('exchange cost missing/invalid for ' + rarity);
  }
  for (const [machineId, machine] of Object.entries(policy.machines)) {
    if (machine.dewCost !== null && machine.dewCost !== undefined && !isFiniteNonNegative(machine.dewCost)) issues.push(machineId + ': dewCost invalid');
    const weights = Object.entries(machine.weights).filter(([, weight]) => weight > 0);
    if (!weights.length) issues.push(machineId + ': no positive rarity weights');
    for (const [rarity, weight] of Object.entries(machine.weights)) {
      if (!policy.rarities.includes(rarity)) issues.push(machineId + ': unknown rarity weight ' + rarity);
      if (!isFiniteNonNegative(weight)) issues.push(machineId + ': invalid weight for ' + rarity);
    }
    for (const [rarity, threshold] of Object.entries(machine.pity ?? {})) {
      if (!policy.rarities.includes(rarity)) issues.push(machineId + ': unknown pity tier ' + rarity);
      if (!isSafeCount(threshold) || threshold < 1) issues.push(machineId + ': pity threshold must be a positive integer for ' + rarity);
      if (!(machine.weights[rarity] > 0)) issues.push(machineId + ': pity tier needs positive weight ' + rarity);
    }
    if (machine.counterScope !== 'machine' && machine.counterScope !== 'theme') issues.push(machineId + ': invalid counterScope');
    if (machine.duplicate !== undefined && machine.duplicate !== 'recycle' && machine.duplicate !== 'keep') issues.push(machineId + ': invalid duplicate mode');
  }
  return issues;
}

/** Per-pool sale issues. Approval is per exact entry; a blank registry, draft/provisional status or missing tier closes the pool. */
export function gachaSaleIssues(policy: GachaPolicy, catalog: GachaCatalog, machineId: string, poolId = 'default'): string[] {
  const issues: string[] = [];
  const machine = lookup(policy.machines, machineId);
  const pool = lookup(lookup(catalog?.machines, machineId)?.pools, poolId);
  if (!machine) return ['unknown machine ' + machineId];
  if (!pool) return ['unknown pool ' + machineId + ':' + poolId];
  if (machine.dewCost === null || machine.dewCost === undefined) issues.push(machineId + ': price not approved');
  if (pool.onSale !== true) issues.push(machineId + '/' + poolId + ': not on sale');
  const ranks = rankMap(policy);
  for (const [rarity, weight] of Object.entries(machine.weights)) {
    if (!(weight > 0)) continue;
    const eligible = pool.entries.some((e) => e.rarity === rarity && e.approval?.status === 'approved' && typeof e.approval.registry === 'string' && e.approval.registry.trim().length > 0);
    if (!eligible) issues.push(machineId + '/' + poolId + ': no approved rewards for ' + rarity);
  }
  for (const entry of pool.entries) {
    if (!entry.id || !ranks.has(entry.rarity)) issues.push(machineId + '/' + poolId + ': entry ' + String(entry.id) + ' has unknown rarity');
  }
  return issues;
}

export function validateGachaCatalog(policy: GachaPolicy, catalog: GachaCatalog): string[] {
  if (!catalog || catalog.schemaVersion !== GACHA_SCHEMA_VERSION) return ['catalog schemaVersion must be 1'];
  const issues: string[] = [];
  for (const [machineId, machine] of Object.entries(policy.machines)) {
    const pools = lookup(catalog.machines, machineId)?.pools;
    if (!pools || !Object.keys(pools).length) { issues.push(machineId + ': catalog has no pools'); continue; }
    for (const poolId of Object.keys(pools)) issues.push(...gachaSaleIssues(policy, catalog, machineId, poolId));
    for (const [poolId, pool] of Object.entries(pools)) {
      for (const entry of pool.entries) {
        if (entry.approval?.status === 'approved' && !(typeof entry.approval.registry === 'string' && entry.approval.registry.trim())) issues.push(machineId + '/' + poolId + ': blank approval registry for ' + entry.id);
      }
    }
  }
  for (const [machineId, machine] of Object.entries(catalog.machines ?? {})) {
    if (!lookup(policy.machines, machineId)) issues.push('catalog has unknown machine ' + machineId);

  }
  return issues;
}

function counterKey(machineId: string, machine: GachaMachinePolicy, poolId: string): string {
  return machine.counterScope === 'theme' ? machineId + ':' + poolId : machineId;
}

/** Restore JSON state defensively: invalid/missing fields become empty defaults and counters never go negative. */
export function normalizeGachaState(raw: unknown, historyLimit = 100): GachaState {
  const obj = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const ticketsIn = obj.tickets && typeof obj.tickets === 'object' ? obj.tickets as Record<string, unknown> : {};
  const tickets: Record<string, number> = {};
  for (const [k, v] of Object.entries(ticketsIn)) if (isSafeKey(k) && isSafeCount(v)) tickets[k] = v;
  const counters: Record<string, Record<string, number>> = {};
  const countersIn = obj.counters && typeof obj.counters === 'object' ? obj.counters as Record<string, unknown> : {};
  for (const [k, v] of Object.entries(countersIn)) {
    if (!isSafeKey(k) || !v || typeof v !== 'object') continue;
    const row: Record<string, number> = {};
    for (const [tier, n] of Object.entries(v as Record<string, unknown>)) if (isSafeKey(tier) && isSafeCount(n)) row[tier] = n;
    counters[k] = row;
  }
  const validRecord = (r: unknown): r is GachaDrawRecord => {
    if (!r || typeof r !== 'object') return false;
    const x = r as Record<string, unknown>;
    return isSafeCount(x.seq) && x.seq >= 1 && isFiniteNonNegative(x.at) && typeof x.machineId === 'string' && isSafeKey(x.machineId)
      && typeof x.poolId === 'string' && isSafeKey(x.poolId) && typeof x.rarity === 'string' && typeof x.rewardId === 'string'
      && typeof x.duplicate === 'boolean' && isSafeCount(x.stardustReturned) && typeof x.ticketUsed === 'boolean'
      && typeof x.dewDelta === 'number' && Number.isFinite(x.dewDelta) && (x.guarantee === null || typeof x.guarantee === 'string');
  };
  const cap = isSafeCount(historyLimit) && historyLimit >= 1 ? historyLimit : 100;
  const history = Array.isArray(obj.history) ? obj.history.filter(validRecord).slice(-cap).map((r) => ({
    seq: r.seq, at: r.at, machineId: r.machineId, poolId: r.poolId, rarity: r.rarity, rewardId: r.rewardId,
    duplicate: r.duplicate, stardustReturned: r.stardustReturned, ticketUsed: r.ticketUsed, dewDelta: r.dewDelta, guarantee: r.guarantee,
    ...((r as { kept?: unknown }).kept === true ? { kept: true as const } : {}),
  })) : [];
  const highestSeq = history.reduce((n, r) => Math.max(n, r.seq), 0);
  return {
    schemaVersion: GACHA_SCHEMA_VERSION,
    stardust: isFiniteNonNegative(obj.stardust) ? Math.floor(obj.stardust) : 0,
    tickets,
    counters,
    history,
    nextSeq: Math.max(isSafeCount(obj.nextSeq) ? obj.nextSeq : 0, highestSeq),
  };
}

export interface GachaDisclosure {
  /** Base rarity odds before pity, summing to 100. UI should pair these with closeIn and newFirst. */
  basePercent: Record<string, number>;
  /** Guarantee thresholds by rarity. */
  pity: Record<string, number>;
  /** At most how many more draws until that guarantee (>=1). */
  closeIn: Record<string, number>;
  newFirst: boolean;
}

/** Odds/pity disclosure derived from the same policy and counters the reducer uses. */
export function gachaDisclosure(policy: GachaPolicy, state: GachaState, machineId: string, poolId = 'default'): GachaDisclosure | null {
  const machine = lookup(policy.machines, machineId);
  if (!machine) return null;
  const total = Object.entries(machine.weights).reduce((n, [r, w]) => n + (policy.rarities.includes(r) && isFiniteNonNegative(w) ? w : 0), 0);
  if (!(total > 0)) return null;
  const basePercent: Record<string, number> = {};
  for (const rarity of policy.rarities) if (machine.weights[rarity] > 0) basePercent[rarity] = (machine.weights[rarity] / total) * 100;
  const counters = lookup(normalizeGachaState(state).counters, counterKey(machineId, machine, poolId)) ?? {};
  const pity: Record<string, number> = {};
  const closeIn: Record<string, number> = {};
  for (const [rarity, threshold] of Object.entries(machine.pity ?? {})) {
    const since = isSafeCount(counters[rarity]) ? counters[rarity] : 0;
    pity[rarity] = threshold;
    closeIn[rarity] = Math.max(1, threshold - since);
  }
  return { basePercent, pity, closeIn, newFirst: machine.newFirst === true };
}

/**
 * Roll one paid draw. Denials return no state and consume no RNG. On success the returned state already
 * includes ticket consumption, Stardust return, updated pity and appended history; dewDelta is for the caller
 * to commit with the reward grant. Two RNG calls at most: rarity, then entry.
 */
export function drawGacha(policy: GachaPolicy, catalog: GachaCatalog, state: GachaState, owned: ReadonlySet<string>, request: GachaDrawRequest, rng: Rng): GachaDrawResult {
  if (validateGachaPolicy(policy).length) return { ok: false, reason: 'invalid-policy' };
  if (!catalog || catalog.schemaVersion !== GACHA_SCHEMA_VERSION) return { ok: false, reason: 'invalid-catalog' };
  const machine = lookup(policy.machines, request.machineId);
  if (!machine) return { ok: false, reason: 'unknown-machine' };
  const poolId = request.poolId ?? 'default';
  const pool = lookup(lookup(catalog.machines, request.machineId)?.pools, poolId);
  if (!pool) return { ok: false, reason: 'unknown-pool' };
  const saleIssues = gachaSaleIssues(policy, catalog, request.machineId, poolId);
  if (saleIssues.length) {
    const closed = machine.dewCost === null || machine.dewCost === undefined || pool.onSale !== true || saleIssues.some((s) => s.includes('not on sale') || s.includes('price not approved'));
    return { ok: false, reason: closed ? 'unavailable' : 'no-approved-rewards' };
  }
  const price = machine.dewCost as number;
  if (!isFiniteNonNegative(price)) return { ok: false, reason: 'invalid-policy' };
  if (!isFiniteNonNegative(request.at)) return { ok: false, reason: 'invalid-policy' };
  const safeState = normalizeGachaState(state, policy.historyLimit);
  const useTicket = request.useTicket === true;
  const currentTickets = isSafeCount(safeState.tickets[request.machineId]) ? safeState.tickets[request.machineId] : 0;
  if (useTicket) {
    if (currentTickets < 1) return { ok: false, reason: 'insufficient-tickets' };
  } else if (!isFiniteNonNegative(request.dewBalance) || (request.dewBalance as number) < price) {
    return { ok: false, reason: 'insufficient-dew' };
  }

  const ranks = rankMap(policy);
  const key = counterKey(request.machineId, machine, poolId);
  const previous = safeState.counters[key] ?? {};
  const since: Record<string, number> = {};
  for (const rarity of Object.keys(machine.pity ?? {})) since[rarity] = isSafeCount(previous[rarity]) ? previous[rarity] : 0;

  // A counter at threshold-1 makes this draw due. If several are due, the highest rarity wins.
  let forcedRank = -1;
  let guarantee: string | null = null;
  for (const [rarity, threshold] of Object.entries(machine.pity ?? {})) {
    if (since[rarity] + 1 >= threshold) {
      const r = ranks.get(rarity) as number;
      if (r > forcedRank) { forcedRank = r; guarantee = rarity; }
    }
  }
  const offered = policy.rarities
    .map((rarity, rank) => ({ rarity, rank, weight: machine.weights[rarity] ?? 0 }))
    .filter((x) => x.weight > 0 && x.rank >= forcedRank);
  if (!offered.length) return { ok: false, reason: 'no-approved-rewards' };
  const pickedRarity = rng.weighted(offered, (x) => x.weight);
  if (!pickedRarity) return { ok: false, reason: 'no-approved-rewards' };
  const rarity = pickedRarity.rarity;
  const eligible = pool.entries.filter((e) => e.rarity === rarity && e.approval?.status === 'approved' && typeof e.approval.registry === 'string' && e.approval.registry.trim().length > 0);
  if (!eligible.length) return { ok: false, reason: 'no-approved-rewards' };
  const missing = eligible.filter((e) => !owned.has(e.id));
  const candidates = machine.newFirst && missing.length ? missing : eligible;
  const chosen = rng.pick(candidates);
  if (!chosen) return { ok: false, reason: 'no-approved-rewards' };

  const rarityRank = ranks.get(rarity) as number;
  const nextSince: Record<string, number> = {};
  for (const [tier, threshold] of Object.entries(machine.pity ?? {})) {
    const tierRank = ranks.get(tier) as number;
    nextSince[tier] = rarityRank >= tierRank ? 0 : Math.min(since[tier] + 1, threshold);
  }
  const duplicate = owned.has(chosen.id);
  const kept = duplicate && machine.duplicate === 'keep';
  const returned = duplicate && !kept ? policy.stardust.duplicateReturns[rarity] : 0;
  const dewDelta = useTicket ? 0 : -price;
  const nextSeq = safeState.nextSeq + 1;
  const record: GachaDrawRecord = {
    seq: nextSeq,
    at: request.at,
    machineId: request.machineId,
    poolId,
    rarity,
    rewardId: chosen.id,
    duplicate,
    stardustReturned: returned,
    ticketUsed: useTicket,
    dewDelta,
    guarantee,
    ...(kept ? { kept: true as const } : {}),
  };
  const tickets = { ...safeState.tickets };
  if (useTicket) {
    if (currentTickets === 1) delete tickets[request.machineId];
    else tickets[request.machineId] = currentTickets - 1;
  }
  const history = [...safeState.history, record].slice(-policy.historyLimit);
  const nextState: GachaState = {
    schemaVersion: GACHA_SCHEMA_VERSION,
    stardust: safeState.stardust + returned,
    tickets,
    counters: { ...safeState.counters, [key]: nextSince },
    history,
    nextSeq,
  };
  return { ok: true, state: nextState, record, dewDelta };
}

/** Seed/award tickets through an explicit pure helper; callers persist the returned state atomically. */
export function grantGachoTickets(state: GachaState, machineId: string, count: number): GachaState {
  if (!machineId || !isSafeCount(count) || count < 0) return state;
  const safeState = normalizeGachaState(state, Number.MAX_SAFE_INTEGER);
  const current = lookup(safeState.tickets, machineId) ?? 0;
  const next = current + count;
  if (!Number.isSafeInteger(next)) return state;
  return { ...safeState, tickets: { ...safeState.tickets, [machineId]: next } };
}

/**
 * Spend Stardust to choose a reward of the given rarity. This reducer only settles the wallet: the caller must
 * grant the chosen approved reward and commit both changes with the same transaction receipt. Denial is immutable.
 */
export function exchangeStardust(policy: GachaPolicy, state: GachaState, rarity: string): { ok: true; state: GachaState; cost: number } | { ok: false; reason: 'invalid-policy' | 'unknown-rarity' | 'insufficient-stardust'; state?: undefined; cost?: undefined } {
  if (validateGachaPolicy(policy).length) return { ok: false, reason: 'invalid-policy' };
  if (!policy.rarities.includes(rarity)) return { ok: false, reason: 'unknown-rarity' };
  const cost = policy.stardust.exchangeCosts[rarity];
  const safeState = normalizeGachaState(state, Number.MAX_SAFE_INTEGER);
  if (safeState.stardust < cost) return { ok: false, reason: 'insufficient-stardust' };
  return { ok: true, state: { ...safeState, stardust: safeState.stardust - cost }, cost };
}

/** Stardust a spare copy returns when the player recycles it (same table as an automatic duplicate return). */
export function spareStardust(policy: GachaPolicy, rarity: string): number {
  const n = lookup(policy.stardust?.duplicateReturns, rarity);
  return isSafeCount(n) ? n : 0;
}

/** Credit Stardust to a wallet (e.g. a recycled spare). Pure; invalid amounts leave the state unchanged. */
export function creditStardust(state: GachaState, amount: number): GachaState {
  if (!isSafeCount(amount) || amount < 1) return state;
  const safe = normalizeGachaState(state, Number.MAX_SAFE_INTEGER);
  const next = safe.stardust + amount;
  return Number.isSafeInteger(next) ? { ...safe, stardust: next } : state;
}
