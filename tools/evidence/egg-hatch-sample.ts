/**
 * Creature Egg hatch sample: 200 seeded rolls through the same pure functions the player's
 * hatch() uses (src/world/player.ts): rollEgg → variantPool(families.json) →
 * rollColor(..., approvedVariantFilter). Read-only w.r.t. content.
 *
 * Run: npx tsx tools/evidence/egg-hatch-sample.ts
 * Writes reports/art-production/creature-integration/egg-hatch-sample.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { rollEgg, rollColor } from '../../src/core/economy.ts';
import { approvedVariantFilter, variantPool } from '../../src/core/families.ts';
import { Rng } from '../../src/core/rng.ts';
import { parseContent } from '../../src/core/content.ts';
import { CONTENT_FILES } from '../../src/core/content.ts';
import type { SectionKey } from '../../src/core/schema.ts';

const raw: Partial<Record<SectionKey, unknown>> = {};
for (const [key, file] of Object.entries(CONTENT_FILES)) {
  raw[key as SectionKey] = JSON.parse(readFileSync(new URL(`../../content/${file}`, import.meta.url), 'utf8'));
}
const parsed = parseContent(raw);
if (!parsed.content) throw new Error(`content invalid: ${parsed.issues.map((i) => i.message).join('; ')}`);
const content = parsed.content;

const seed = 'egg-hatch-sample-2026-12-14';
const rng = new Rng(seed);
const eggId = 'meadow_egg';
const ROLLS = 200;
const rolls: {
  index: number;
  species: string;
  rolledRarity: string;
  variant: string;
  variantRarity: string;
  native: boolean;
  approval: string | null;
}[] = [];

for (let i = 0; i < ROLLS; i++) {
  const rolled = rollEgg(content.economy, eggId, rng);
  if (!rolled) throw new Error(`egg ${eggId} did not roll`);
  const variants = variantPool(content, rolled.species);
  const variant = rollColor(variants, rolled.rarity, rng, approvedVariantFilter(variants));
  const entry = variants[variant];
  const native = !!content.families.families[rolled.species]?.variants?.[variant];
  rolls.push({
    index: i + 1,
    species: rolled.species,
    rolledRarity: rolled.rarity,
    variant,
    variantRarity: entry?.rarity ?? rolled.rarity,
    native,
    approval: native ? (content.families.families[rolled.species].variants![variant].approval ?? 'unset') : null,
  });
}

const count = <T>(items: T[], key: (item: T) => string) => {
  const out: Record<string, number> = {};
  for (const item of items) out[key(item)] = (out[key(item)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};
const nativeRolls = rolls.filter((r) => r.native);
const familyHasApprovals = new Set(Object.entries(content.families.families).filter(([, family]) => Object.values(family.variants ?? {}).some((v) => v.approval === 'approved')).map(([id]) => id));
const provisionalNative = nativeRolls.filter((r) => r.approval !== 'approved');
const approvalViolations = provisionalNative.filter((r) => familyHasApprovals.has(r.species));
const fallbackProvisional = provisionalNative.filter((r) => !familyHasApprovals.has(r.species));
const approvedIds = new Set(
  Object.values(content.families.families).flatMap((family) =>
    Object.entries(family.variants ?? {}).filter(([, v]) => v.approval === 'approved').map(([id]) => id),
  ),
);
const unknownNative = nativeRolls.filter((r) => !approvedIds.has(r.variant));
const legacyRolls = rolls.filter((r) => !r.native);

const sample = {
  generatedAt: new Date().toISOString(),
  eggId,
  seed,
  rolls: ROLLS,
  source: 'shared pure roll path: rollEgg → variantPool(content.families) → rollColor(..., approvedVariantFilter)',
  summary: {
    species: count(rolls, (r) => r.species),
    rolledRarity: count(rolls, (r) => r.rolledRarity),
    variantRarity: count(rolls, (r) => r.variantRarity),
    nativeHatches: nativeRolls.length,
    nativeIds: count(nativeRolls, (r) => r.variant),
    provisionalNativeHatches: provisionalNative.length,
    approvalViolations: approvalViolations.length,
    fallbackProvisional: fallbackProvisional.length,
    fallbackSpecies: [...new Set(fallbackProvisional.map((r) => r.species))],
    nativeNotApproved: unknownNative.length,
    legacyHatches: legacyRolls.length,
    legacyIds: count(legacyRolls, (r) => r.variant),
    speciesWithoutApprovedVariants: legacyRolls.length
      ? [...new Set(legacyRolls.map((r) => r.species))]
      : [],
    approvedSetSize: approvedIds.size,
  },
  assertion: {
    nativeHatchesAreApprovedWhereFamilyHasApprovals: approvalViolations.length === 0,
    approvedSixFamilies: approvedIds.size === 52,
  },
  rollsDetail: rolls,
};
writeFileSync(new URL('../../reports/art-production/creature-integration/egg-hatch-sample.json', import.meta.url), JSON.stringify(sample, null, 2) + '\n');
console.log(JSON.stringify(sample.summary, null, 2));
console.log('assert', sample.assertion);
if (!sample.assertion.nativeHatchesAreApprovedWhereFamilyHasApprovals || !sample.assertion.approvedSixFamilies || legacyRolls.some((r) => approvedIds.has(r.variant))) {
  process.exitCode = 1;
}
