/**
 * Legacy R05 trial-profile shape (candidate rules only).
 *
 * IMPORTANT (2026-12-19): this file no longer calculates monster capacity or gates land. The old "completed plot +
 * purchased awake-slot entitlement + edition cap" model is superseded by the authoritative world rules:
 *   - land slots are unlocked only by the approved world-expansion tiers in `content.collection.capacities`
 *     (`src/core/land.ts` owns the slot catalog / purchase progression);
 *   - maxActiveMonsters = floor(placedValidTiles / tilesPerCapacityGroup) * monstersPerCapacityGroup
 *     (`src/core/capacity.ts` owns the formula);
 *   - tile ownership, land ownership and monster capacity are independent.
 *
 * `ProgressionRules` / `ProgressionRuntimeConfig` remain only so the historical trial-profile document still parses
 * and so the optional journal flavor label can be shown honestly. `GamePlayer` never reads these fields for land,
 * placement, capacity, income or recall.
 */
export const PROGRESSION_SCHEMA_VERSION = 1 as const;
export type ProgressionEdition = 'demo' | 'ea';
export interface EditionRule {
  readonly maxPlots: number;
  readonly maxTiles: number;
  readonly activeCap: number;
}
export interface ProgressionRules {
  readonly schemaVersion: typeof PROGRESSION_SCHEMA_VERSION;
  readonly plotSide: number;
  readonly slotsPerPlot: number;
  readonly editions: Readonly<Record<ProgressionEdition, EditionRule>>;
}
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

/** Structural check for the legacy trial document only. It grants nothing and caps nothing at runtime. */
export function validateProgressionRules(rules: ProgressionRules): string[] {
  if (!rules || rules.schemaVersion !== PROGRESSION_SCHEMA_VERSION) return ['schemaVersion must be 1'];
  const issues: string[] = [];
  if (!count(rules.plotSide) || rules.plotSide < 1) issues.push('plotSide must be a positive integer');
  if (!count(rules.slotsPerPlot)) issues.push('slotsPerPlot must be a non-negative integer');
  for (const edition of ['demo', 'ea'] as const) {
    const r = rules.editions?.[edition];
    if (!r) { issues.push(edition + ': missing edition rule'); continue; }
    if (!count(r.maxPlots) || r.maxPlots < 1) issues.push(edition + ': maxPlots must be a positive integer');
    if (!count(r.activeCap)) issues.push(edition + ': activeCap must be a non-negative integer');
    if (!count(r.maxTiles)) issues.push(edition + ': maxTiles must be a non-negative integer');
    else if (count(rules.plotSide) && r.maxTiles !== r.maxPlots * rules.plotSide * rules.plotSide) issues.push(edition + ': maxTiles must equal maxPlots * plotSide^2');
  }
  return issues;
}

/** Legacy trial profile configuration. `starterSlots` and `slotPrices` are parsed for honesty checks but ignored by gameplay. */
export interface ProgressionRuntimeConfig {
  readonly rules: ProgressionRules;
  readonly edition: ProgressionEdition;
  readonly starterSlots: number;
  readonly slotPrices: readonly number[];
  readonly trial?: string;
}
