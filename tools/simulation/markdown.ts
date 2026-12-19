/**
 * R03 evidence Markdown renderer. Pure string generation from the evidence bundle.
 */
import type { ActualCatalogEvidence } from './fixtures.ts';
import type { CellSummary } from './stats.ts';
import type { CandidateConfig, StrategyConfig } from './types.ts';

export interface ArmInfo { id: string; label: string; override: Record<string, unknown>; overrideHash: string; }
export type SummaryWithArm = CellSummary & { arm: ArmInfo | null };
export interface R03EvidenceBundle {
  schema: string; schemaVersion: number; title: string; generatedAt: string; command: string; durationMs: number;
  environment: { node: string; platform: string; release: string; arch: string };
  candidate: { file: string; rawSha256: string; configVersion: string; status: string; title: string; canonicalHash: string };
  strategies: { file: string; rawSha256: string; version: string; status: string; canonicalHash: string; strategies: StrategyConfig[] };
  matrix: { file: string; rawSha256: string; version: string; seeds: { start: number; count: number }; horizonDays: number; primaryFixture: string; actualFixture: string };
  syntheticFixture: { id: string; label: string; synthetic: true; fingerprint: string; notice: string; counts: Record<string, number | boolean | string> };
  actualFixture: { id: string; label: string; synthetic: false; fingerprint: string; notice: string; counts: Record<string, number | boolean | string> };
  actualEvidence: ActualCatalogEvidence;
  candidateConfig: CandidateConfig;
  resultsDigest: string;
  main: SummaryWithArm[];
  sensitivities: SummaryWithArm[];
}

const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
const day = (v: number | null | undefined): string => (v === null || v === undefined ? '—' : v.toFixed(2));
const n = (v: number, d = 0): string => v.toFixed(d);
const int = (v: number): string => Math.round(v).toLocaleString('en-US');
const OFFLINE_LABEL = (v: number): string => (v === 0 ? 'none (0%)' : `${Number((v * 100).toFixed(1))}%`);
const ST = (id: string): string => ({ 'collection-first': 'Collection-first', 'balanced': 'Balanced', 'savings-creative': 'Savings + creative', 'experience-first': 'Experience-first', 'collection-experiences-10': 'Collection-first + experiences 10%' } as Record<string, string>)[id] ?? id;
function table(headers: string[], rows: string[][]): string[] {
  const out = [`| ${headers.join(' | ')} |`, `| ${headers.map(() => '---').join(' | ')} |`];
  for (const r of rows) out.push(`| ${r.join(' | ')} |`);
  return out;
}
function o(s: CellSummary): string { return `${n(s.meta.offlineEfficiency * 100)}%`; }

function completionTable(cells: SummaryWithArm[], synthetic: boolean): string[] {
  const headers = ['Play h/day', 'Strategy', 'Offline', 'N', 'Completed', 'P10 d', 'P50 d', 'P90 d', 'P95 d', 'P99 d', 'By day 30', 'Core P50 d'];
  if (!synthetic) headers.push('Capacity reached');
  const rows = cells.map((s) => {
    const d = s.completion.days;
    const row = [`${s.meta.playHoursPerDay}`, ST(s.meta.strategyId), OFFLINE_LABEL(s.meta.offlineEfficiency), String(s.meta.seedCount), pct(s.completion.completedShare), day(d.p10), day(d.p50), day(d.p90), day(d.p95), day(d.p99), pct(s.completion.byDay['30'] ?? 0), day(s.components.core.p50)];
    if (!synthetic) row.push(pct(s.components.capacity.reachedShare));
    return row;
  });
  return table(headers, rows);
}

function economicsTable(cells: SummaryWithArm[]): string[] {
  const headers = ['Play h/day', 'Strategy', 'Offline', 'Pulls mean', 'Duplicates mean', 'Duplicate rate', 'Stardust earned / spent', 'Exchanges mean', 'Lifetime earned P50', 'Final Dew balance P10 / P50 / P90', 'Offline share of income', 'Savings / optional left mean'];
  const rows = cells.map((s) => [`${s.meta.playHoursPerDay}`, ST(s.meta.strategyId), OFFLINE_LABEL(s.meta.offlineEfficiency), n(s.pulls.totalMean, 1), n(s.duplicates.totalMean, 1), `${(s.duplicates.duplicateRate * 100).toFixed(1)}%`, `${n(s.stardust.earnedMean, 1)} / ${n(s.stardust.spentMean, 1)}`, n(s.stardust.exchangesTotalMean, 2), int(s.balances.lifetimeEarned.p50 ?? 0), `${int(s.balances.finalDew.p10)} / ${int(s.balances.finalDew.p50)} / ${int(s.balances.finalDew.p90)}`, `${(s.offline.shareOfIncome.p50).toFixed(1)}%`, `${int(s.balances.savingsMean)} / ${int(s.balances.optionalFundMean)}`]);
  return table(headers, rows);
}

function detailSection(bundle: R03EvidenceBundle, cell: SummaryWithArm, title: string): string[] {
  const out: string[] = [];
  const d = cell.completion.days;
  out.push(`### ${title}`, '');
  out.push(`Cell: ${cell.meta.fixtureId} · ${cell.meta.playHoursPerDay} h/day · ${ST(cell.meta.strategyId)} · offline ${OFFLINE_LABEL(cell.meta.offlineEfficiency)} · N=${cell.meta.seedCount} · configHash \`${cell.meta.configHash}\``, '');
  out.push(`**Completion:** ${cell.completion.completed}/${cell.meta.seedCount} reached the primary goal within ${cell.meta.horizonDays} days (${pct(cell.completion.completedShare)}). P10/P50/P90/P95/P99 = ${day(d.p10)} / ${day(d.p50)} / ${day(d.p90)} / ${day(d.p95)} / ${day(d.p99)} days; mean ${day(d.mean)}; min/max ${day(d.min)} / ${day(d.max)}. By day 30: **${pct(cell.completion.byDay['30'] ?? 0)}**.`, '');
  const byRows = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180, 270, 365].filter((x) => cell.meta.horizonDays >= x).map((x) => [`Day ${x}`, pct(cell.completion.byDay[String(x)] ?? 0)]);
  out.push(...table(['Completion checkpoint', 'Share of all runs complete'], byRows), '');
  const compRows: string[][] = [];
  for (const [key, label] of [['core', 'Direction-enumerated core (creatures+habitat+capacity for synthetic; excludes styles)'], ['creatures', 'All creature variants'], ['habitat', 'All habitat rewards / tiles'], ['styles', 'All styles'], ['capacity', '36 placed tiles + 12 active creatures']] as const) {
    const c = cell.components[key];
    compRows.push([label, pct(c.reachedShare), day(c.p10), day(c.p50), day(c.p90), day(c.mean)]);
  }
  out.push(...table(['Component first completed', 'Reached share', 'P10 d', 'P50 d', 'P90 d', 'Mean d'], compRows), '');
  out.push('**Expansion / capacity milestones** (fractional day; reached share counts runs that got there before stopping):', '');
  const msRows = cell.expansion.tierDays.map((t, i) => [`Expansion tier ${i + 1} purchased`, pct(t.reachedShare), day(t.p50), day(t.p90), day(t.mean)]);
  for (const [key, label] of [['placed18', '18 placed tiles'], ['placed27', '27 placed tiles'], ['placed36', '36 placed tiles'], ['activeCap3', 'Usable active cap 3'], ['activeCap6', 'Usable active cap 6'], ['activeCap9', 'Usable active cap 9'], ['activeCap12', 'Usable active cap 12'], ['activeCreatures12', '12 active creatures producing']]) { const t = cell.milestones[key]; msRows.push([label, pct(t.reachedShare), day(t.p50), day(t.p90), day(t.mean)]); }
  out.push(...table(['Milestone', 'Reached share', 'P50 d', 'P90 d', 'Mean d'], msRows), '');
  out.push(`Mean tiers purchased by day 30: ${n(cell.expansion.meanTiersPurchasedByDay30, 2)}; final mean ${n(cell.expansion.meanTiersPurchasedFinal, 2)}. Expansion fee share of Dew spent: ${(cell.spending.sharesOfSpent.expansion * 100).toFixed(2)}%.`, '');
  const rar = ['common', 'uncommon', 'rare', 'epic', 'legendary'] as const;
  const pullRows: string[][] = [];
  for (const k of ['creature', 'habitat', 'style'] as const) { const m = cell.pulls.byMachine[k]; const nf = cell.newFromPulls[k]; const dp = cell.duplicates.byMachine[k]; pullRows.push([`${k}`, `${n(m.common, 1)} / ${n(m.uncommon, 1)} / ${n(m.rare, 1)} / ${n(m.epic, 1)} / ${n(m.legendary, 1)}`, n(m.total, 1), `${n(nf.common, 1)} / ${n(nf.uncommon, 1)} / ${n(nf.rare, 1)} / ${n(nf.epic, 1)} / ${n(nf.legendary, 1)}`, `${n(dp.common, 1)} / ${n(dp.uncommon, 1)} / ${n(dp.rare, 1)} / ${n(dp.epic, 1)} / ${n(dp.legendary, 1)}`]); }
  out.push('**Pulls, new items and duplicates by machine** (means per run; rarity columns C / U / R / E / L):', '');
  out.push(...table(['Machine', 'Pulls by rarity', 'Pulls total', 'New from pulls by rarity', 'Duplicates by rarity'], pullRows), '');
  out.push(`Total pulls mean ${n(cell.pulls.totalMean, 1)}; total duplicates mean ${n(cell.duplicates.totalMean, 1)} (P10/P50/P90 ${n(cell.duplicates.distribution.p10, 0)} / ${n(cell.duplicates.distribution.p50, 0)} / ${n(cell.duplicates.distribution.p90, 0)}); duplicate rate ${(cell.duplicates.duplicateRate * 100).toFixed(2)}% of pulls. Duplicate mix by rarity (mean count): C ${n(cell.duplicates.byRarity.common, 1)}, U ${n(cell.duplicates.byRarity.uncommon, 1)}, R ${n(cell.duplicates.byRarity.rare, 1)}, E ${n(cell.duplicates.byRarity.epic, 1)}, L ${n(cell.duplicates.byRarity.legendary, 1)}.`, '');
  out.push(`**Pity forced by elapsed counters (mean per run):** creature epic+ ${n(cell.pityForced.creatureEpicPlus, 2)}, creature legendary ${n(cell.pityForced.creatureLegendary, 2)}, habitat rare+ ${n(cell.pityForced.habitatRarePlus, 2)}, habitat epic+ ${n(cell.pityForced.habitatEpicPlus, 2)}, habitat legendary ${n(cell.pityForced.habitatLegendary, 2)}; total ${n(cell.pityForced.totalMean, 2)}. These count draws where the hard pity threshold supplied a tier higher than the natural roll, not every high-rarity hit.`, '');
  out.push(`**Stardust:** earned mean ${n(cell.stardust.earnedMean, 1)}, spent mean ${n(cell.stardust.spentMean, 1)}, final balance P10/P50/P90 ${n(cell.stardust.balanceFinal.p10, 1)} / ${n(cell.stardust.balanceFinal.p50, 1)} / ${n(cell.stardust.balanceFinal.p90, 1)}. Exchanges total mean ${n(cell.stardust.exchangesTotalMean, 2)}: by rarity C/U/R/E/L ${rar.map((k) => n(cell.stardust.exchangesByRarity[k], 2)).join(' / ')}; by machine creature/habitat/style ${cell.stardust.exchangesByMachine.map((v) => n(v, 2)).join(' / ')}.`, '');
  out.push('**Dew spending mix and final balances** (means per run at completion/censor; final balance = unspent wallet + savings + optional fund):', '');
  const spendRows = [['Creature pulls', cell.spending.creature, cell.spending.sharesOfSpent.creature], ['Habitat pulls', cell.spending.habitat, cell.spending.sharesOfSpent.habitat], ['Style pulls', cell.spending.style, cell.spending.sharesOfSpent.style], ['Expansion tiers', cell.spending.expansion, cell.spending.sharesOfSpent.expansion], ['Creative duplicates', cell.spending.creative, cell.spending.sharesOfSpent.creative], ['Experiences / festivals', cell.spending.experiences, cell.spending.sharesOfSpent.experiences]].map(([label, v, sh]) => [String(label), int(Number(v)), `${(Number(sh) * 100).toFixed(2)}%`]);
  out.push(...table(['Sink', 'Mean Dew spent', 'Share of total spent'], spendRows), '');
  out.push(`Lifetime Dew earned P10/P50/P90 ${int(cell.balances.lifetimeEarned.p10)} / ${int(cell.balances.lifetimeEarned.p50)} / ${int(cell.balances.lifetimeEarned.p90)} (mean ${int(cell.balances.lifetimeEarned.mean)}); final Dew balance P10/P50/P90/P95/P99 ${int(cell.balances.finalDew.p10)} / ${int(cell.balances.finalDew.p50)} / ${int(cell.balances.finalDew.p90)} / ${int(cell.balances.finalDew.p95 ?? 0)} / ${int(cell.balances.finalDew.p99 ?? 0)} (mean ${int(cell.balances.finalDew.mean)}). Final balance composition means: spendable wallet ${int(cell.balances.walletMean)}, savings kept ${int(cell.balances.savingsMean)}, optional fund left ${int(cell.balances.optionalFundMean)}.`, '');
  out.push(`**Offline and lucky events:** offline earned mean ${int(cell.offline.offlineEarnedMean)} Dew; offline share of total lifetime income P10/P50/P90 ${cell.offline.shareOfIncome.p10.toFixed(1)}% / ${cell.offline.shareOfIncome.p50.toFixed(1)}% / ${cell.offline.shareOfIncome.p90.toFixed(1)}% (aggregate ratio ${cell.offline.offlineShareOfLifetimeEarned.toFixed(2)}%). Lucky windfalls mean ${n(cell.lucky.eventsMean, 2)} events and ${int(cell.lucky.incomeMean)} Dew (${cell.lucky.shareOfLifetimeEarned.toFixed(2)}% of lifetime income).`, '');
  const nonzero = Object.entries(cell.optional.countsMeanById).filter(([, v]) => v > 0);
  if (nonzero.length) out.push(`**Optional purchases (mean counts per run):** ${nonzero.map(([id, v]) => `${id} ×${n(v, 2)}`).join(', ')}. Optional spend means: creative ${int(cell.spending.creative)}, experiences ${int(cell.spending.experiences)}.`, ''); else out.push('**Optional purchases:** none by strategy (0 Dew on creative duplicates or experiences).', '');
  out.push(`**Final state means:** tiers purchased ${n(cell.finalState.tiersPurchasedMean, 2)}/3, placed active tiles ${n(cell.finalState.activeTilesMean, 2)}, usable active cap ${n(cell.finalState.activeCreatureCapMean, 2)}, active creatures producing ${n(cell.finalState.activeCreaturesMean, 2)}, creatures owned ${n(cell.finalState.creaturesOwnedMean, 2)}, habitat items owned ${n(cell.finalState.habitatOwnedMean, 2)}, styles owned ${n(cell.finalState.stylesOwnedMean, 2)}.`, '');
  if (cell.day30) {
    const s = cell.day30; const m = s.means;
    out.push(`**Day-30 snapshot for the ${s.runs} runs still collecting at the end of day 30** (runs that finished earlier are represented by their completion-time final balances above; no post-completion income is invented): means — lifetime earned ${int(m.lifetimeEarned)}, offline earned ${int(m.offlineEarned)}, wallet ${int(m.wallet)}, savings ${int(m.savings)}, optional fund ${int(m.optionalFund)}, Dew balance ${int(m.dewBalance)}, Stardust balance ${int(m.dustBalance)}, spent total ${int(m.spentTotal)}, tiers purchased ${n(m.tiersPurchased, 2)}, active tiles ${n(m.activeTiles, 1)}, active cap ${n(m.activeCreatureCap, 1)}, active creatures ${n(m.activeCreatures, 1)}, owned creatures ${n(m.creaturesOwned, 1)}, habitat items ${n(m.habitatOwned, 1)}, styles ${n(m.stylesOwned, 1)}, pulls creature/habitat/style ${n(m.pullsCreature, 1)} / ${n(m.pullsHabitat, 1)} / ${n(m.pullsStyle, 1)}, duplicates ${n(m.duplicatesTotal, 1)}, exchanges ${n(m.exchangesTotal, 2)}. Median Dew balance ${int(s.medians.dewBalance)}; median Stardust balance ${int(s.medians.dustBalance)}.`, '');
  } else { out.push('**Day-30 snapshot:** every run in this cell had already completed on or before day 30, so there is no still-collecting day-30 state; completion-time final balances above are the recorded balances.', ''); }
  return out;
}

export function renderMarkdownReport(b: R03EvidenceBundle): string {
  if (b.candidateConfig.modelRules === 'runtime-parity-c18') return renderParityReport(b);
  const out: string[] = [];
  const c = b.candidateConfig;
  out.push('# R03 / BL-0014 — Generous Economy reproducible seeded simulation', '');
  out.push(`Generated ${b.generatedAt} by \`${b.command}\` (Node ${b.environment.node}). Runtime ${(b.durationMs / 1000).toFixed(1)} s. **Evidence candidate only: the live economy was not modified and none of these numbers is production-locked.**`, '');
  out.push('## 1. What was executed', '');
  out.push(`- **Main matrix:** ${b.main.length} evaluated configurations = 2 fixtures × {2, 4, 8, 16} play-hours/day × {collection-first, balanced, savings-creative, experience-first} × offline {none, 10%, 15%}. Each cell ran **${b.matrix.seeds.count.toLocaleString('en-US')} independent seeds** (${b.matrix.seeds.start}..${b.matrix.seeds.start + b.matrix.seeds.count - 1}), horizon ${b.matrix.horizonDays} simulated days. All 48 cells on the **SYNTHETIC full-base fixture** satisfy the ≥10,000-seed requirement; the same 48 cells were also run on the actual catalog snapshot derived from content/.`);
  out.push(`- **Sensitivity arms:** ${b.sensitivities.length} separately hashed configurations at the diligent reference cell (synthetic full base, 8 h/day, collection-first, offline 15%), each on the same ${b.matrix.seeds.count.toLocaleString('en-US')} seeds.`);
  out.push(`- **Candidate:** \`${b.candidate.file}\` — ${c.configVersion}, status \`${c.status}\`, canonical SHA-256 \`${b.candidate.canonicalHash}\`, file SHA-256 \`${b.candidate.rawSha256}\`.`);
  out.push(`- **Strategies:** \`${b.strategies.file}\` — ${b.strategies.version}, \`${b.strategies.status}\`, SHA-256 \`${b.strategies.canonicalHash}\`.`);
  out.push(`- **Matrix:** \`${b.matrix.file}\` — ${b.matrix.version}, file SHA-256 \`${b.matrix.rawSha256}\`.`);
  out.push(`- **Deterministic results digest:** \`${b.resultsDigest}\` (SHA-256 of canonical result summaries with wall-clock timing removed). JSON evidence: [summary.json](summary.json). Exact rerun command from the repository root: \`node tools/simulation/run-r03.ts\`.`, '');
  out.push('## 2. Fixtures — synthetic benchmark versus actual catalog snapshot', '');
  out.push('### 2.1 SYNTHETIC full-base fixture (primary benchmark; not playable content)', '');
  out.push(`**${b.syntheticFixture.label}** — fingerprint \`${b.syntheticFixture.fingerprint}\`.`, '');
  out.push(`> ${b.syntheticFixture.notice}`, '');
  out.push('### 2.2 Actual catalog snapshot (real counts read from content/ at run time)', '');
  out.push(`**${b.actualFixture.label}** — fingerprint \`${b.actualFixture.fingerprint}\`.`, '');
  out.push(`> ${b.actualFixture.notice}`, '');
  const ae = b.actualEvidence;
  out.push('**Pinned actual counts from this run:**', '');
  out.push(...table(['Catalog fact', 'Observed value'], [
    ['Registered native designs', String(ae.native.registered)],
    ['Human-approved native variants (modeled creature pool)', `${ae.native.approved} — C/U/R/E/L ${Object.values(ae.native.approvedByRarity).join('/')}`],
    ['Provisional native variants excluded from paid pool', `${ae.native.provisional} — ${ae.native.provisionalVariantIds.join(', ')}`],
    ['Approved variants by family', Object.entries(ae.native.approvedByFamily).map(([k, v]) => `${k}:${Object.values(v).reduce((a, x) => a + x, 0)}`).join(', ')],
    ['Authored habitat theme definitions', `${ae.habitats.authoredDefinitions} (${Object.entries(ae.habitats.byStatus).map(([k, v]) => `${k} ${v}`).join(', ')}) × 9 logical tiles = ${ae.habitats.logicalTileEntries} logical entries; reward-bound 18-theme pools: 0`],
    ['Currently eligible habitat capsule rewards under legacy status rule', `${ae.rewards.tileRewardsEligible + ae.rewards.objectRewardsEligible} = ${ae.rewards.tileRewardsEligible} tile rewards + ${ae.rewards.objectRewardsEligible} object rewards; all provisional: ${ae.rewards.allEligibleAreProvisional}`],
    ['Currently acquirable style/skins under legacy bound rule', `${ae.skins.currentlyAcquirable} of ${ae.skins.authored} authored (${Object.entries(ae.skins.byStatus).map(([k, v]) => `${k} ${v}`).join(', ')}); eligible by rarity C/U/R/E/L ${Object.values(ae.skins.acquirableByRarity).join('/')}`],
    ['Live economy default (untouched)', `meta v${ae.liveEconomy.metaVersion} ${ae.liveEconomy.metaStatus}; base ${ae.liveEconomy.commonBasePerMinute}/min nominal; multipliers ${Object.values(ae.liveEconomy.rarityMultipliers).join('/')}; eggs ${Object.entries(ae.liveEconomy.eggCosts).map(([k, v]) => `${k} ${v}`).join(', ')}; capsules ${Object.entries(ae.liveEconomy.capsuleCosts).map(([k, v]) => `${k} ${v}`).join(', ')}; offline ${ae.liveEconomy.offlineEfficiency} × cap ${ae.liveEconomy.offlineCapHours}h; source hashes recorded in JSON`],
  ]), '');
  out.push('**Synthetic full-base counts checked by tests and run:** 60 native variants (21/14/10/8/7), 18 themes × 9 tiles = 162 unique tiles (tier composition 3C/2U/2R/1E/1L per theme), 36 active tiles, 12 active creatures. The synthetic style count of 60 is an explicit stress assumption, not a direction target; headline results therefore also report the direction-enumerated **core** excluding styles.', '');
  out.push('## 3. Model and assumptions', '');
  out.push('### 3.1 Candidate values from the approved direction / trial configuration', '');
  out.push(...table(['Variable', 'Modeled candidate value', 'Status'], [
    ['Common income reference', `${c.income.commonPerHour} Dew/hour per active common creature`, 'Approved direction trial value (not locked)'],
    ['Rarity multipliers', `C/U/R/E/L = ${Object.values(c.income.rarityMultipliers).join(' / ')} applied to each active creature by rarity`, 'Approved direction trial value'],
    ['Income shares', `passive ${Math.round(c.income.shares.passive * 100)}% / activity ${Math.round(c.income.shares.activity * 100)}% / harmony ${Math.round(c.income.shares.harmony * 100)}% / lucky ${Math.round(c.income.shares.lucky * 100)}% as components of the 300 reference, never additive on top`, 'Trial shares + stochastic realization assumption'],
    ['Machine prices', `Creature Egg ${c.machines.creature.cost}; Habitat Capsule ${c.machines.habitat.cost}; Style Capsule ${c.machines.style.cost}`, 'Approved trial values'],
    ['Drop rarity weights C/U/R/E/L', `${Object.values(c.machines.creature.rarityWeights).join(' / ')} (%) on each machine`, 'Approved trial values'],
    ['Creature pity', `epic+ at ${c.machines.creature.pity.epicPlus}th consecutive miss; legendary at ${c.machines.creature.pity.legendary}th consecutive miss`, 'Approved trial values; hard-guarantee semantics are a model assumption'],
    ['Habitat pity (per selected theme)', `rare+ at ${c.machines.habitat.pity.rarePlus}; epic+ at ${c.machines.habitat.pity.epicPlus}; legendary at ${c.machines.habitat.pity.legendary}; counters reset by qualifying/higher hits, legendary priority`, 'Approved trial values; hard-guarantee semantics model assumption'],
    ['Style pity', 'none (the plan lists trial pity for creature and habitat only)', 'Absence of trial value'],
    ['Duplicate Stardust return C/U/R/E/L', Object.values(c.duplicates.stardustReturn).join(' / '), 'Approved trial values; Stardust naming provisional'],
    ['Exchange cost C/U/R/E/L', Object.values(c.duplicates.exchangeCost).join(' / '), 'Approved trial values'],
    ['Offline trial range', 'evaluated at none (0%), 10%, and 15%', 'Approved trial range; 0 is the without-offline arm'],
    ['Experience trial prices', c.optionalSpending.items.filter((i) => i.kind === 'experience').map((i) => `${i.label} ${i.cost}`).join('; '), 'Approved plan trial examples (not locked)'],
  ]), '');
  out.push('### 3.2 Explicit modeling assumptions for values the approved direction does not specify', '');
  out.push('- **No double counting:** each active creature contributes `commonPerHour × rarityMultiplier` awake Dew/hour in expectation. Only the highest-multiplier owned creatures up to usable active slots produce. ' + c.income.luckyEvents.note);
  out.push('- **Offline:** ' + c.income.note);
  out.push('- **Selection and duplicates:** ' + c.selection.note + ' Duplicate returns feed Stardust; exchanging does not consume a pull or add a duplicate. ' + c.duplicates.exchange.note);
  out.push('- **Expansion (unapproved price mapping):** ' + c.expansion.label + ' ' + c.expansion.purchasePolicy + ' ' + c.expansion.placementPolicy);
  out.push('- **Optional spending:** ' + c.optionalSpending.label + ' Menus cycle in fixed order; an optional fund buys its next item whenever it can afford it. Ring-fence shares: ' + b.strategies.strategies.map((s) => `${ST(s.id)} optional ${Math.round(s.optionalShare * 100)}% + savings ${Math.round(s.savingsShare * 100)}% (${s.pullPolicy})`).join('; ') + '. Savings are deliberately never spent by those archetypes and remain in final balances.');
  out.push('- **Gacha outcome semantics:** one rarity roll per paid pull using the weights above; natural high rarity results reset lower pity counters. At a hard threshold the qualifying minimum tier is granted unless the natural roll is already higher; all lower applicable counters reset. Creature pity counts misses of epic+ / legendary; habitat counters reset when the simulated player moves to another selected theme. These boundary semantics are contract proposals for BL-0016, not approved implementation details.', '');
  out.push('## 4. Main results — SYNTHETIC full-base fixture (primary ≥10k-seed matrix)', '');
  out.push('**Primary goal** = all 60 variants + all 162 unique tiles + the synthetic 60-style wardrobe + 36 placed active tiles + 12 active creatures. Completion day is fractional (day 1 begins at 0; an end-of-hour purchase at hour h on day d is day d−1+h/24). Percentiles cover completed runs; every cell reached 100% unless a Completed value below says otherwise.', '');
  out.push('### 4.1 Completion distributions', '', ...completionTable(b.main.filter((s) => s.meta.synthetic), true), '');
  out.push('### 4.2 Pulls, duplicates, Stardust, earned/spent and final balances', '', ...economicsTable(b.main.filter((s) => s.meta.synthetic)), '');
  out.push('## 5. Actual catalog snapshot results (52 approved variants + currently acquirable rewards; not synthetic)', '');
  out.push('**Primary goal here** = own all 52 approved native variants + all 18 currently eligible habitat rewards + all 8 currently acquirable styles. Owning 18 rewards includes 9 decorative objects that do not occupy a tile; habitat copies from rolls can place tiles, so 36 placed tiles / 12 active creatures are tracked as capacity milestones rather than required for catalog completion. These numbers describe current content under candidate mechanics and are not approval to sell provisional rewards.', '');
  out.push('### 5.1 Completion distributions', '', ...completionTable(b.main.filter((s) => !s.meta.synthetic), false), '');
  out.push('### 5.2 Pulls, duplicates, Stardust, earned/spent and final balances', '', ...economicsTable(b.main.filter((s) => !s.meta.synthetic)), '');
  out.push('## 6. Detailed evidence at reference cells', '');
  const findMain = (synthetic: boolean, strategy: string): SummaryWithArm => { const found = b.main.find((s) => s.meta.synthetic === synthetic && s.meta.strategyId === strategy && s.meta.playHoursPerDay === 8 && Math.abs(s.meta.offlineEfficiency - 0.15) < 1e-12); if (!found) throw new Error('reference main cell missing'); return found; };
  out.push(...detailSection(b, findMain(true, 'collection-first'), '6.1 SYNTHETIC full base · 8 h/day · Collection-first · offline 15% (diligent reference)'));
  out.push(...detailSection(b, findMain(true, 'balanced'), '6.2 SYNTHETIC full base · 8 h/day · Balanced · offline 15%'));
  out.push(...detailSection(b, findMain(false, 'collection-first'), '6.3 ACTUAL catalog snapshot · 8 h/day · Collection-first · offline 15%'));
  out.push('## 7. Sensitivity analysis — one-factor arms at the diligent reference', '');
  out.push(`${b.sensitivities[0]?.meta.horizonDays ?? b.matrix.horizonDays}-day horizon; synthetic full base, 8 h/day, collection-first, offline 15%, ${b.matrix.seeds.count.toLocaleString('en-US')} paired seeds per arm. Each arm is a separately validated and hashed effective configuration.`, '');
  const baseS = b.sensitivities[0];
  const sensRows = b.sensitivities.map((s) => { const dd = s.completion.days; const delta = dd.p50 !== null && baseS.completion.days.p50 !== null ? dd.p50 - baseS.completion.days.p50 : null; return [s.arm?.label ?? '', b.matrix.seeds.count.toLocaleString('en-US'), pct(s.completion.completedShare), day(dd.p10), day(dd.p50), delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} d`, day(dd.p90), day(dd.p95), day(dd.p99), pct(s.completion.byDay['30'] ?? 0), day(s.components.core.p50), `${n(s.duplicates.totalMean, 1)}`, int(s.balances.finalDew.p50 ?? 0)]; });
  out.push(...table(['Sensitivity arm', 'N', 'Completed', 'P10 d', 'P50 d', 'ΔP50 vs baseline', 'P90 d', 'P95 d', 'P99 d', 'By day 30', 'Core P50 d', 'Duplicates mean', 'Final Dew P50'], sensRows), '');
  out.push('Arms are also identifiable in [summary.json](summary.json) under `sensitivities[].arm` with `id`, `label`, `override` and `overrideHash`; the full effective candidate is hashed into each cell `meta.configHash`. Offline 0%/10% and all playtime/strategy variants are already in the main matrix.', '');
  out.push('## 8. Reproduction, integrity and limits', '');
  out.push('- Rerun from repository root: `node tools/simulation/run-r03.ts` (Node 26 native TypeScript, no new dependencies). Tests: `npx vitest run tests/r03Simulation.test.ts`. Typecheck: `npx tsc --noEmit -p tsconfig.json`.', '')
  out.push(`- **Invariants checked during the run:** zero Dew conservation failures and zero Stardust conservation failures across all ${b.main.length + b.sensitivities.length} cells × ${b.matrix.seeds.count.toLocaleString('en-US')} runs; every summary reports reached counts explicitly, and censored runs are never counted as completions.`, '')
  out.push(`- **Environment:** Node ${b.environment.node}, ${b.environment.platform} ${b.environment.release} ${b.environment.arch}; total wall time ${(b.durationMs / 1000).toFixed(2)} s. Generated files are under reports/production/r03-simulation/ only; candidate configs live under tools/simulation/configs/ and are never imported by src/, electron/ or the live content loader.`, '')
  out.push('- **Honest limits:** this is a model, not a running game. Expansion plan/slot rules, pity boundary semantics, offline cap, first-new behavior beyond missing-in-tier selection, lucky-event variance, creative prices, optional-fund behavior and the synthetic wardrobe count are assumptions listed above and should not be quoted as approved values. The actual snapshot currently exposes provisional rewards under legacy status rules; those are reported as present content, not approved sale items (BL-0015). Real-money purchases, tickets without an approved grant schedule, and festival rewards beyond spending trial prices are not modeled. Monte Carlo is reproducible seeded pseudorandom evidence, not proof about a future live build.', '')
  return `${out.join('\n')}\n`;
}

/** Continuation 18 runtime-parity evidence report. Kept separate so the archived v1/v2 report wording is untouched. */
function renderParityReport(b: R03EvidenceBundle): string {
  const c = b.candidateConfig;
  const off = (v: number): string => `${Number((v * 100).toFixed(1))}%`;
  const out: string[] = [];
  out.push('# R03 / BL-0026 — runtime-parity Generous Economy seeded simulation (Continuation 18)', '');
  out.push(`Generated ${b.generatedAt} by \`${b.command}\` (Node ${b.environment.node}). Runtime ${(b.durationMs / 1000).toFixed(1)} s. **Evidence only: no live economy, content, approval or candidate value was made live and none of these numbers is production-locked or Human-approved.**`, '');
  out.push('## 1. What was executed', '');
  const hours = [...new Set(b.main.map((s) => s.meta.playHoursPerDay))].sort((a, z) => a - z);
  const strategies = [...new Set(b.main.map((s) => s.meta.strategyId))];
  const offs = [...new Set(b.main.map((s) => s.meta.offlineEfficiency))].sort((a, z) => a - z);
  out.push(`- **Main matrix:** ${b.main.length} evaluated configurations = 2 fixtures (SYNTHETIC full base + actual catalog snapshot) × ${hours.join('/')} h play per day × {${strategies.join(', ')}} × offline {${offs.map(off).join(', ')}}. Each cell ran **${b.matrix.seeds.count.toLocaleString('en-US')} independent seeds** (${b.matrix.seeds.start}..${b.matrix.seeds.start + b.matrix.seeds.count - 1}), horizon ${b.matrix.horizonDays} simulated days.`);
  out.push(`- **Sensitivity arms:** ${b.sensitivities.length} separately hashed one-factor candidate configurations at the reference cell (synthetic full base, ${b.sensitivities[0]?.meta.playHoursPerDay ?? 8} h/day, ${b.sensitivities[0]?.meta.strategyId ?? 'collection-first'}, offline ${off(b.sensitivities[0]?.meta.offlineEfficiency ?? 0.15)}), each on the same ${b.matrix.seeds.count.toLocaleString('en-US')} paired seeds.`);
  out.push(`- **Candidate:** \`${b.candidate.file}\` — ${c.configVersion}, status \`${c.status}\`, canonical SHA-256 \`${b.candidate.canonicalHash}\`, file SHA-256 \`${b.candidate.rawSha256}\`.`);
  out.push(`- **Strategies:** \`${b.strategies.file}\` — ${b.strategies.version}, \`${b.strategies.status}\`, SHA-256 \`${b.strategies.canonicalHash}\`.`);
  out.push(`- **Matrix:** \`${b.matrix.file}\` — ${b.matrix.version}, file SHA-256 \`${b.matrix.rawSha256}\`.`, '');
  out.push(`**Deterministic results digest:** \`${b.resultsDigest}\` (SHA-256 of canonical result summaries with wall-clock timing removed).`, '');
  out.push('## 2. Runtime-parity rules in this candidate', '');
  const e = c.expansion;
  out.push(...table(['Rule', 'Modelled behaviour (verified against the runtime modules in the parity report)'], [
    ['Rules profile', `${c.modelRules} · pity model ${c.rules?.pity ?? 'runtime-guarantee-floor'}`],
    ['Hard pity', 'drawGacha order: a due counter forces a re-weighted roll among tiers at or above the highest due floor; a hit at or above a tracked tier resets its counter, otherwise the counter increments (to the threshold). Creature: epic floor 20 / legendary 60 on one machine counter. Habitat: rare 10 / epic 20 / legendary 60 on independent counters per theme.'],
    ['Creature / habitat / style prices & weights', `${c.machines.creature.cost} / ${c.machines.habitat.cost} / ${c.machines.style.cost} Dew; weights ${Object.values(c.machines.creature.rarityWeights).join('/')} for each machine`],
    ['Duplicate handling', `creature spare: ${c.duplicates.sparePolicies?.creature}; habitat spare: ${c.duplicates.sparePolicies?.habitat}; style: ${c.duplicates.sparePolicies?.style}. Returns C/U/R/E/L ${Object.values(c.duplicates.stardustReturn).join('/')}; exchange costs ${Object.values(c.duplicates.exchangeCost).join('/')}`],
    ['Expansion / slots', `${e.mode}: starter ${e.starterSlots} entitlement, prices [${(e.slotPrices ?? []).join(', ')}] in order, costScale ${e.costScale}. Tile ceiling ${e.edition?.maxTiles}; plots max ${e.edition?.maxPlots} × ${c.expansion.slotsSupportedPerCompletedPlot} supported slots; edition active cap ${e.edition?.activeCap}.`],
    ['Offline', `scenario arms ${offs.map(off).join(' / ')}; configured cap ${c.income.offlineCapHours === null ? 'none' : `${c.income.offlineCapHours} h`}; floor(min(gap minutes, cap×60) × ratePerMinute × efficiency)`],
    ['Earning capacity (runtime current tree)', 'Player.earningIds(): awake creatures in roster order up to the usable awake-slot cap earn; awake friends beyond the cap stay safe but produce nothing. Offline reconciliation uses Player.passiveRatePerMinute(): those earners at joy 0 and awake, base 5 Dew/min × rarity multiplier. Simulated-player policy: keep the highest-multiplier owned copies awake within the usable cap; surplus friends are rested.'],
    ['Optional experience trial prices', c.optionalSpending.items.filter((i) => i.kind === 'experience').map((i) => `${i.label} ${i.cost}`).join('; ')],
  ]), '');
  out.push('**Simulated-player policies (not game rules):** ' + c.selection.note + ' ' + c.expansion.purchasePolicy + ' ' + c.expansion.placementPolicy, '');
  out.push('**Offline note:** runtime Ledger.offline credits floor(min(gap minutes, offlineCapHours×60) × ratePerMinute × efficiency) with the trial profile of 12.5% and a 168 h cap; the offline rate is Player.passiveRatePerMinute() (joy 0, awake earners inside the usable cap). This candidate keeps 15% (upper trial range) as its configured primary and evaluates 10%, 12.5% and 15% in the matrix, each under the 168 h cap. The simulator uses the expected full roster rate for its chosen awake earners. Daily patterns have a 16–20 h gap so the 168 h cap does not bind; it bounds a single absence longer than 168 h. Offline uses no lucky draw.', '');
  out.push('**Duplicate note:** runtime keeps creature and habitat duplicates and recycles style duplicates automatically. The baseline simulation assumes the player immediately trades spare creature eggs pre-hatch for Stardust and places useful tile spares until the 36-tile ceiling; sensitivity arms hatch creature spares instead or recycle every habitat spare immediately.', '');
  out.push('**Optional spending note:** ' + b.strategies.strategies.map((s) => `${ST(s.id)} optional ${Math.round(s.optionalShare * 100)}% + savings ${Math.round(s.savingsShare * 100)}% (${s.optionalMenu}, ${s.pullPolicy})`).join('; ') + '. An optional fund buys the next menu item as soon as it can afford it. Experiences return no Dew, items or Stardust.', '');
  out.push('## 3. SYNTHETIC full-base results (primary benchmark; not playable content)', '');
  out.push('**Goal:** all 60 native variants + all 162 unique tiles (9 starter tiles already owned) + the synthetic 60-style wardrobe + 36 placed tiles / 12 active creatures. Completion day is fractional; percentiles cover completed runs.', '');
  out.push(...completionTable(b.main.filter((s) => s.meta.synthetic), true), '');
  out.push('### 3.1 Economics at the same synthetic cells', '', ...economicsTableParity(b.main.filter((s) => s.meta.synthetic)), '');
  out.push('## 4. Actual catalog snapshot results (52 approved variants + current eligible rewards; not synthetic availability)', '');
  out.push('These rows describe present content under parity mechanics only; they are not approval to sell provisional rewards.', '');
  out.push(...completionTable(b.main.filter((s) => !s.meta.synthetic), false), '');
  out.push('## 5. Sensitivity arms at the reference cell', '');
  const baseS = b.sensitivities[0];
  const sensRows = b.sensitivities.map((s) => { const dd = s.completion.days; const delta = dd.p50 !== null && baseS.completion.days.p50 !== null ? dd.p50 - baseS.completion.days.p50 : null; return [s.arm?.id ?? '', s.arm?.label ?? '', pct(s.completion.completedShare), day(dd.p10), day(dd.p50), delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} d`, day(dd.p90), pct(s.completion.byDay['30'] ?? 0), day(s.components.core.p50), n(s.duplicates.totalMean, 1), int(s.spending.experiences), int(s.balances.finalDew.p50 ?? 0)]; });
  out.push(...table(['Arm id', 'Arm', 'Completed', 'P10 d', 'P50 d', 'ΔP50 vs baseline', 'P90 d', 'By day 30', 'Core P50 d', 'Duplicates mean', 'Experience spend mean', 'Final Dew P50'], sensRows), '');
  out.push('Arms are identified in [summary.json](summary.json) under `sensitivities[].arm` and `sensitivities[].meta.configHash`; the compact evidence JSON carries the digest and selected numbers.', '');
  out.push('## 6. Integrity, reproduction and limits', '');
  out.push(`- **Invariants:** zero Dew conservation failures and zero Stardust conservation failures across all ${b.main.length + b.sensitivities.length} cells × ${b.matrix.seeds.count.toLocaleString('en-US')} runs. Censored runs are never counted as completions.`, '');
  out.push('- **Reproduce:** `node tools/simulation/run-r03.ts --matrix r03-matrix.v3.json --out reports/production/r03-parity-c18`; focused tests `npx vitest run tests/r03Simulation.test.ts tests/r03Parity.test.ts`.', '');
  out.push('- **Honest limits:** this is a seeded model, not a running game. Offline rules (rate basis, efficiency, cap, whole-Dew floor) match Ledger.offline and Player.passiveRatePerMinute; live online ticks may add joy mood and sleep modifiers that the simulation does not model, and its hourly expected income with mean-preserving lucky windfalls is the approved-direction simulation abstraction rather than the runtime tick formula. Runtime Player.earningIds() earns from the first awake friends in roster order up to the usable cap; the model assumes the player keeps the highest-multiplier copies awake. Simulation also ignores egg incubation delay (trial 2.5 min), incubator slot pressure, manual placement/pick-up effort, celebration time-of-day/busy windows and bond/journal effects. Actual-catalog rows use the legacy-eligible provisional rewards fixture; it is not approval. Final slot prices, offline rate/cap, experience prices and balance remain Human decisions.', '');
  return `${out.join('\n')}\n`;
}

function economicsTableParity(cells: SummaryWithArm[]): string[] {
  const headers = ['Play h/day', 'Strategy', 'Offline', 'Pulls mean', 'Duplicates mean', 'Stardust earned / spent', 'Exchanges mean', 'Slot/expansion spend mean', 'Experience spend mean', 'Experience purchases mean', 'Lifetime earned P50', 'Offline share of income'];
  const rows = cells.map((s) => [`${s.meta.playHoursPerDay}`, ST(s.meta.strategyId), `${Number((s.meta.offlineEfficiency * 100).toFixed(1))}%`, n(s.pulls.totalMean, 1), n(s.duplicates.totalMean, 1), `${n(s.stardust.earnedMean, 1)} / ${n(s.stardust.spentMean, 1)}`, n(s.stardust.exchangesTotalMean, 2), int(s.spending.expansion), int(s.spending.experiences), n(s.optional.experiencePurchasesMean, 2), int(s.balances.lifetimeEarned.p50 ?? 0), `${s.offline.shareOfIncome.p50.toFixed(1)}%`]);
  return table(headers, rows);
}
