/**
 * R03 simulation configuration: validation, canonical hashing and sensitivity overrides.
 * The candidate JSON is intentionally separate from content/economy.json and never loaded by the game runtime.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { RARITY_KEYS, type CandidateConfig, type OptionalKind, type OptionalMenuId, type StrategyConfig, type StrategyFile } from './types.ts';

export const CANDIDATE_SCHEMA = 'dioramates.r03.generous-direction-candidate';
export const STRATEGY_SCHEMA = 'dioramates.r03.play-strategies';

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function fail(path: string, message: string): never {
  throw new Error(`Invalid simulation config at ${path}: ${message}`);
}

function objectAt(v: unknown, path: string): Record<string, unknown> {
  if (!isPlainObject(v)) fail(path, 'expected an object');
  return v;
}

function arrayAt(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, 'expected an array');
  return v;
}

function stringAt(v: unknown, path: string, nonEmpty = false): string {
  if (typeof v !== 'string') fail(path, 'expected a string');
  if (nonEmpty && !v.trim()) fail(path, 'expected a non-empty string');
  return v;
}

function boolAt(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') fail(path, 'expected a boolean');
  return v;
}

function numberAt(v: unknown, path: string, opts: { min?: number; max?: number; integer?: boolean } = {}): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'expected a finite number');
  if (opts.integer && !Number.isInteger(v)) fail(path, 'expected an integer');
  if (opts.min !== undefined && v < opts.min) fail(path, `must be >= ${opts.min}`);
  if (opts.max !== undefined && v > opts.max) fail(path, `must be <= ${opts.max}`);
  return v;
}

function checkRarityRecord(obj: Record<string, unknown>, path: string, opts: { integer?: boolean; min?: number; max?: number; sum?: number } = {}): void {
  for (const key of RARITY_KEYS) {
    if (!(key in obj)) fail(`${path}.${key}`, 'missing rarity key');
    numberAt(obj[key], `${path}.${key}`, opts);
  }
  const extra = Object.keys(obj).filter((k) => !(RARITY_KEYS as readonly string[]).includes(k));
  if (extra.length) fail(path, `unknown rarity keys: ${extra.join(', ')}`);
  if (opts.sum !== undefined) {
    const total = RARITY_KEYS.reduce((s, k) => s + (obj[k] as number), 0);
    if (Math.abs(total - opts.sum) > 1e-9) fail(path, `weights must sum to ${opts.sum}, got ${total}`);
  }
}

function checkPermutation(v: unknown, path: string, expected: readonly string[]): void {
  const arr = arrayAt(v, path).map((x, i) => stringAt(x, `${path}[${i}]`));
  if (arr.length !== expected.length || new Set(arr).size !== arr.length || expected.some((e) => !arr.includes(e))) {
    fail(path, `expected a permutation of ${expected.join('/')}`);
  }
}

export function validateCandidateConfig(raw: unknown): CandidateConfig {
  const root = objectAt(raw, 'candidate');
  if (root.schema !== CANDIDATE_SCHEMA) fail('schema', `expected ${CANDIDATE_SCHEMA}`);
  if (root.schemaVersion !== 1) fail('schemaVersion', 'only schemaVersion 1 is supported');
  stringAt(root.configVersion, 'configVersion', true);
  stringAt(root.status, 'status', true);
  stringAt(root.title, 'title', true);
  const modelRules = root.modelRules === undefined ? 'legacy-v2' : stringAt(root.modelRules, 'modelRules');
  if (modelRules !== 'legacy-v2' && modelRules !== 'runtime-parity-c18') fail('modelRules', 'expected legacy-v2 or runtime-parity-c18');
  const parity = modelRules === 'runtime-parity-c18';
  for (const [i, p] of arrayAt(root.provenance, 'provenance').entries()) {
    const o = objectAt(p, `provenance[${i}]`);
    stringAt(o.source, `provenance[${i}].source`, true);
    stringAt(o.value, `provenance[${i}].value`, true);
  }
  const currencies = objectAt(root.currencies, 'currencies');
  for (const [k, v] of Object.entries(currencies)) stringAt(v, `currencies.${k}`, true);

  const income = objectAt(root.income, 'income');
  numberAt(income.commonPerHour, 'income.commonPerHour', { min: 0 });
  const mults = objectAt(income.rarityMultipliers, 'income.rarityMultipliers');
  checkRarityRecord(mults, 'income.rarityMultipliers', { min: 0 });
  const shares = objectAt(income.shares, 'income.shares');
  const passive = numberAt(shares.passive, 'income.shares.passive', { min: 0, max: 1 });
  const activity = numberAt(shares.activity, 'income.shares.activity', { min: 0, max: 1 });
  const harmony = numberAt(shares.harmony, 'income.shares.harmony', { min: 0, max: 1 });
  const lucky = numberAt(shares.lucky, 'income.shares.lucky', { min: 0, max: 1 });
  if (Math.abs(passive + activity + harmony + lucky - 1) > 1e-9) fail('income.shares', 'passive+activity+harmony+lucky must equal 1 (shares are components of the reference, never added on top)');
  const luckyEvents = objectAt(income.luckyEvents, 'income.luckyEvents');
  const mode = stringAt(luckyEvents.mode, 'income.luckyEvents.mode');
  if (mode !== 'stochastic-mean-preserving' && mode !== 'deterministic') fail('income.luckyEvents.mode', 'unsupported lucky event mode');
  const chance = numberAt(luckyEvents.chancePerAwakeHour, 'income.luckyEvents.chancePerAwakeHour', { min: 0, max: 1 });
  const payout = numberAt(luckyEvents.payoutMultipleOfHourlyRate, 'income.luckyEvents.payoutMultipleOfHourlyRate', { min: 0 });
  stringAt(luckyEvents.note, 'income.luckyEvents.note', true);
  if (mode === 'stochastic-mean-preserving') {
    if (lucky > 0 && chance <= 0) fail('income.luckyEvents.chancePerAwakeHour', 'must be > 0 when the lucky share is positive');
    if (Math.abs(chance * payout - lucky) > 1e-9) fail('income.luckyEvents', 'stochastic luck must be mean-preserving: chancePerAwakeHour * payoutMultipleOfHourlyRate must equal shares.lucky');
  }
  numberAt(income.offlineEfficiency, 'income.offlineEfficiency', { min: 0, max: 1 });
  if (income.offlineCapHours !== null) numberAt(income.offlineCapHours, 'income.offlineCapHours', { min: 0 });
  stringAt(income.note, 'income.note', true);

  const machines = objectAt(root.machines, 'machines');
  for (const key of ['creature', 'habitat', 'style'] as const) {
    const m = objectAt(machines[key], `machines.${key}`);
    stringAt(m.label, `machines.${key}.label`, true);
    numberAt(m.cost, `machines.${key}.cost`, { min: 0 });
    checkRarityRecord(objectAt(m.rarityWeights, `machines.${key}.rarityWeights`), `machines.${key}.rarityWeights`, { min: 0, sum: 100 });
    if (key === 'style') {
      if (m.pity !== null) fail('machines.style.pity', 'style capsule has no approved trial pity; expected null');
    } else {
      const pity = objectAt(m.pity, `machines.${key}.pity`);
      if (key === 'creature') {
        const epicPlus = numberAt(pity.epicPlus, 'machines.creature.pity.epicPlus', { integer: true, min: 1 });
        const legendary = numberAt(pity.legendary, 'machines.creature.pity.legendary', { integer: true, min: 1 });
        if (legendary < epicPlus) fail('machines.creature.pity', 'legendary pity must not be shorter than epic+ pity');
      } else {
        const rarePlus = numberAt(pity.rarePlus, 'machines.habitat.pity.rarePlus', { integer: true, min: 1 });
        const epicPlus = numberAt(pity.epicPlus, 'machines.habitat.pity.epicPlus', { integer: true, min: 1 });
        const legendary = numberAt(pity.legendary, 'machines.habitat.pity.legendary', { integer: true, min: 1 });
        if (!(rarePlus <= epicPlus && epicPlus <= legendary)) fail('machines.habitat.pity', 'expected rare+ <= epic+ <= legendary thresholds');
      }
    }
  }

  const selection = objectAt(root.selection, 'selection');
  stringAt(selection.policy, 'selection.policy', true);
  stringAt(selection.note, 'selection.note', true);
  if (root.starterTickets !== undefined) {
    if (!parity) fail('starterTickets', 'only the runtime-parity-c18 profile models trial starter tickets');
    const tickets = objectAt(root.starterTickets, 'starterTickets');
    for (const [key, value] of Object.entries(tickets)) {
      if (key !== 'creature' && key !== 'habitat' && key !== 'style') fail(`starterTickets.${key}`, 'unknown machine');
      numberAt(value, `starterTickets.${key}`, { integer: true, min: 0 });
    }
  }

  const duplicates = objectAt(root.duplicates, 'duplicates');
  checkRarityRecord(objectAt(duplicates.stardustReturn, 'duplicates.stardustReturn'), 'duplicates.stardustReturn', { min: 0 });
  checkRarityRecord(objectAt(duplicates.exchangeCost, 'duplicates.exchangeCost'), 'duplicates.exchangeCost', { min: 0 });
  const exchange = objectAt(duplicates.exchange, 'duplicates.exchange');
  boolAt(exchange.enabled, 'duplicates.exchange.enabled');
  checkPermutation(exchange.rarityPriority, 'duplicates.exchange.rarityPriority', RARITY_KEYS);
  checkPermutation(exchange.machinePriority, 'duplicates.exchange.machinePriority', ['creature', 'habitat', 'style']);
  stringAt(exchange.note, 'duplicates.exchange.note', true);
  if (parity) {
    const spare = objectAt(duplicates.sparePolicies, 'duplicates.sparePolicies');
    const creatureSpare = stringAt(spare.creature, 'duplicates.sparePolicies.creature');
    if (creatureSpare !== 'exchange-pre-hatch' && creatureSpare !== 'hatch') fail('duplicates.sparePolicies.creature', 'expected exchange-pre-hatch or hatch');
    const habitatSpare = stringAt(spare.habitat, 'duplicates.sparePolicies.habitat');
    if (habitatSpare !== 'place-first-then-recycle' && habitatSpare !== 'recycle-immediately') fail('duplicates.sparePolicies.habitat', 'expected place-first-then-recycle or recycle-immediately');
    if (stringAt(spare.style, 'duplicates.sparePolicies.style') !== 'automatic-recycle') fail('duplicates.sparePolicies.style', 'style duplicates are always recycled automatically by the runtime');
  } else if (duplicates.sparePolicies !== undefined) {
    fail('duplicates.sparePolicies', 'only the runtime-parity-c18 profile accepts spare policies');
  }
  if (root.rules !== undefined) {
    const rules = objectAt(root.rules, 'rules');
    const pity = stringAt(rules.pity, 'rules.pity');
    if (pity !== 'runtime-guarantee-floor' && pity !== 'legacy-natural-then-floor') fail('rules.pity', 'expected runtime-guarantee-floor or legacy-natural-then-floor');
    if (!parity) fail('rules', 'rules are only supported with modelRules runtime-parity-c18');
  }

  const expansion = objectAt(root.expansion, 'expansion');
  boolAt(expansion.modelAssumption, 'expansion.modelAssumption');
  stringAt(expansion.label, 'expansion.label', true);
  const starter = objectAt(expansion.starter, 'expansion.starter');
  numberAt(starter.placedTiles, 'expansion.starter.placedTiles', { integer: true, min: 1 });
  numberAt(starter.activeCreatureSlots, 'expansion.starter.activeCreatureSlots', { integer: true, min: 1 });
  numberAt(expansion.tilesPerPlot, 'expansion.tilesPerPlot', { integer: true, min: 1 });
  numberAt(expansion.slotsSupportedPerCompletedPlot, 'expansion.slotsSupportedPerCompletedPlot', { integer: true, min: 1 });
  numberAt(expansion.costScale, 'expansion.costScale', { min: 0 });
  const expansionMode = expansion.mode === undefined ? 'bundled-tiers' : stringAt(expansion.mode, 'expansion.mode');
  if (expansionMode !== 'bundled-tiers' && expansionMode !== 'runtime-slots') fail('expansion.mode', 'expected bundled-tiers or runtime-slots');
  if (parity && expansionMode !== 'runtime-slots') fail('expansion.mode', 'runtime-parity-c18 requires the runtime-slots schedule');
  if (expansionMode === 'runtime-slots') {
    if (!parity) fail('expansion.mode', 'runtime-slots is only supported with modelRules runtime-parity-c18');
    if (expansion.tiers !== undefined) fail('expansion.tiers', 'runtime-slots expansion does not use bundled tiers');
    const starterSlots = numberAt(expansion.starterSlots, 'expansion.starterSlots', { integer: true, min: 1 });
    if (starterSlots !== starter.activeCreatureSlots) fail('expansion.starterSlots', 'must equal expansion.starter.activeCreatureSlots');
    const edition = objectAt(expansion.edition, 'expansion.edition');
    stringAt(edition.id, 'expansion.edition.id', true);
    const maxPlots = numberAt(edition.maxPlots, 'expansion.edition.maxPlots', { integer: true, min: 1 });
    const maxTiles = numberAt(edition.maxTiles, 'expansion.edition.maxTiles', { integer: true, min: 1 });
    const activeCap = numberAt(edition.activeCap, 'expansion.edition.activeCap', { integer: true, min: 1 });
    const tilesPerPlot = expansion.tilesPerPlot as number;
    const slotsPerPlot = expansion.slotsSupportedPerCompletedPlot as number;
    if (maxTiles !== maxPlots * tilesPerPlot) fail('expansion.edition.maxTiles', 'must equal maxPlots * tilesPerPlot');
    if (activeCap !== maxPlots * slotsPerPlot) fail('expansion.edition.activeCap', 'must equal maxPlots * slotsSupportedPerCompletedPlot');
    if ((starter.placedTiles as number) > maxTiles) fail('expansion.starter.placedTiles', 'cannot exceed edition.maxTiles');
    const slotPrices = arrayAt(expansion.slotPrices, 'expansion.slotPrices');
    if (slotPrices.length !== activeCap - starterSlots) fail('expansion.slotPrices', `expected ${activeCap - starterSlots} prices (one per further entitlement up to the edition cap)`);
    for (const [i, price] of slotPrices.entries()) numberAt(price, `expansion.slotPrices[${i}]`, { integer: true, min: 0 });
  } else {
    if (expansion.starterSlots !== undefined || expansion.slotPrices !== undefined || expansion.edition !== undefined) fail('expansion', 'bundled-tiers expansion does not accept slotPrices/edition/starterSlots');
    const tiers = arrayAt(expansion.tiers, 'expansion.tiers');
    if (tiers.length !== 3) fail('expansion.tiers', 'the candidate model expects three expansion tiers (second/third/fourth plot packages)');
    const ids = new Set<string>();
    let prevTiles = -1;
    let prevSlots = -1;
    for (const [i, t] of tiers.entries()) {
      const tier = objectAt(t, `expansion.tiers[${i}]`);
      const id = stringAt(tier.id, `expansion.tiers[${i}].id`, true);
      if (ids.has(id)) fail(`expansion.tiers[${i}].id`, 'duplicate tier id');
      ids.add(id);
      stringAt(tier.label, `expansion.tiers[${i}].label`, true);
      numberAt(tier.cost, `expansion.tiers[${i}].cost`, { integer: true, min: 0 });
      const tileCapacity = numberAt(tier.tileCapacity, `expansion.tiers[${i}].tileCapacity`, { integer: true, min: 1 });
      const slots = numberAt(tier.purchasedActiveSlots, `expansion.tiers[${i}].purchasedActiveSlots`, { integer: true, min: 1 });
      if (tileCapacity <= prevTiles) fail(`expansion.tiers[${i}].tileCapacity`, 'tile capacities must strictly increase');
      if (slots <= prevSlots) fail(`expansion.tiers[${i}].purchasedActiveSlots`, 'purchased slot counts must strictly increase');
      prevTiles = tileCapacity;
      prevSlots = slots;
    }
  }
  for (const k of ['purchasePolicy', 'placementPolicy'] as const) stringAt(expansion[k], `expansion.${k}`, true);

  const optionalSpending = objectAt(root.optionalSpending, 'optionalSpending');
  boolAt(optionalSpending.modelAssumption, 'optionalSpending.modelAssumption');
  stringAt(optionalSpending.label, 'optionalSpending.label', true);
  const itemIds = new Set<string>();
  for (const [i, it] of arrayAt(optionalSpending.items, 'optionalSpending.items').entries()) {
    const item = objectAt(it, `optionalSpending.items[${i}]`);
    const id = stringAt(item.id, `optionalSpending.items[${i}].id`, true);
    if (itemIds.has(id)) fail(`optionalSpending.items[${i}].id`, 'duplicate item id');
    itemIds.add(id);
    const kind = stringAt(item.kind, `optionalSpending.items[${i}].kind`);
    if (kind !== 'creative' && kind !== 'experience') fail(`optionalSpending.items[${i}].kind`, 'expected creative or experience');
    stringAt(item.label, `optionalSpending.items[${i}].label`, true);
    numberAt(item.cost, `optionalSpending.items[${i}].cost`, { min: 0 });
    stringAt(item.provenance, `optionalSpending.items[${i}].provenance`, true);
  }
  const menus = objectAt(optionalSpending.menus, 'optionalSpending.menus');
  for (const menuId of ['creative', 'experiences', 'mixed'] as const) {
    const list = arrayAt(menus[menuId], `optionalSpending.menus.${menuId}`);
    if (!list.length) fail(`optionalSpending.menus.${menuId}`, 'menu must not be empty');
    for (const [i, id] of list.entries()) {
      const key = stringAt(id, `optionalSpending.menus.${menuId}[${i}]`);
      if (!itemIds.has(key)) fail(`optionalSpending.menus.${menuId}[${i}]`, `unknown item ${key}`);
    }
  }
  return raw as CandidateConfig;
}

export function validateStrategyFile(raw: unknown): StrategyFile {
  const root = objectAt(raw, 'strategies');
  if (root.schema !== STRATEGY_SCHEMA) fail('strategies.schema', `expected ${STRATEGY_SCHEMA}`);
  if (root.schemaVersion !== 1) fail('strategies.schemaVersion', 'only schemaVersion 1 is supported');
  stringAt(root.version, 'strategies.version', true);
  stringAt(root.status, 'strategies.status', true);
  stringAt(root.note, 'strategies.note', true);
  const list = arrayAt(root.strategies, 'strategies.strategies');
  if (!list.length) fail('strategies.strategies', 'at least one strategy is required');
  const ids = new Set<string>();
  for (const [i, s] of list.entries()) {
    const st = objectAt(s, `strategies[${i}]`);
    const id = stringAt(st.id, `strategies[${i}].id`, true);
    if (ids.has(id)) fail(`strategies[${i}].id`, 'duplicate strategy id');
    ids.add(id);
    stringAt(st.label, `strategies[${i}].label`, true);
    stringAt(st.description, `strategies[${i}].description`, true);
    if (st.expansionPolicy !== 'asap') fail(`strategies[${i}].expansionPolicy`, 'only asap is implemented by this candidate harness');
    const pullPolicy = stringAt(st.pullPolicy, `strategies[${i}].pullPolicy`);
    if (pullPolicy !== 'creature-first' && pullPolicy !== 'interleaved') fail(`strategies[${i}].pullPolicy`, 'expected creature-first or interleaved');
    const optionalShare = numberAt(st.optionalShare, `strategies[${i}].optionalShare`, { min: 0, max: 1 });
    const savingsShare = numberAt(st.savingsShare, `strategies[${i}].savingsShare`, { min: 0, max: 1 });
    if (optionalShare + savingsShare > 1 + 1e-9) fail(`strategies[${i}]`, 'optionalShare + savingsShare must not exceed 1');
    const menu = stringAt(st.optionalMenu, `strategies[${i}].optionalMenu`);
    if (!['none', 'creative', 'experiences', 'mixed'].includes(menu)) fail(`strategies[${i}].optionalMenu`, 'unsupported optional menu');
    if (optionalShare > 0 && menu === 'none') fail(`strategies[${i}]`, 'a positive optionalShare needs a menu');
    if (optionalShare === 0 && menu !== 'none') fail(`strategies[${i}]`, 'optionalMenu must be none when optionalShare is zero');
    boolAt(st.stardustExchange, `strategies[${i}].stardustExchange`);
  }
  return raw as StrategyFile;
}

export function readJsonFile(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
}

export function loadCandidateFile(path: string): CandidateConfig {
  return validateCandidateConfig(readJsonFile(path));
}

export function loadStrategyFile(path: string): StrategyFile {
  return validateStrategyFile(readJsonFile(path));
}

/** Key-sorted JSON for stable content hashes. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function hashValue(value: unknown): string {
  return sha256Hex(canonicalJson(value));
}

/** Return a deep-cloned override applied onto a candidate config; unknown keys are rejected so typos cannot silently do nothing. */
export function applyOverride<T>(base: T, override: unknown, path = 'candidate'): T {
  if (override === undefined) return structuredClone(base);
  if (!isPlainObject(base)) {
    if (isPlainObject(override)) fail(path, 'cannot merge an object into a non-object base value');
    return structuredClone(override) as T;
  }
  if (!isPlainObject(override)) fail(path, 'override for an object must be an object');
  const out: Record<string, unknown> = structuredClone(base) as Record<string, unknown>;
  for (const [key, value] of Object.entries(override)) {
    if (!Object.prototype.hasOwnProperty.call(base, key)) fail(`${path}.${key}`, 'override targets an unknown config key');
    out[key] = applyOverride((base as Record<string, unknown>)[key], value, `${path}.${key}`);
  }
  return out as T;
}

export function resolveCandidate(base: CandidateConfig, override?: unknown): CandidateConfig {
  return validateCandidateConfig(applyOverride(base, override));
}

export function getStrategy(file: StrategyFile, id: string): StrategyConfig {
  const found = file.strategies.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown strategy id: ${id}`);
  return found;
}
