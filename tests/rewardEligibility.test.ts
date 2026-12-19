/** BL-0015 fail-closed paid-pool eligibility: explicit approval only; never infer from playable/bound/status. */
import { describe, expect, it } from 'vitest';
import type { Content, TilePlacementT } from '../src/core/schema.ts';
import { Ledger, newSave, rollColorStrict, type SaveState } from '../src/core/economy.ts';
import { Rng } from '../src/core/rng.ts';
import { GamePlayer, type PlayerWorldHost } from '../src/world/player.ts';
import { approvedVariantFilter, strictApprovedVariantFilter, variantPool } from '../src/core/families.ts';
import { capsuleAvailable, capsuleSaleIssues, habitatPoolOfRarity, hasApprovalEvidence, isSellableReward, rollCapsule, stylePoolOfRarity, validateCapsulePools } from '../src/core/collection.ts';
import { validateContent } from '../src/core/validate.ts';
import { loadContent } from './helpers.ts';
const c = loadContent();
function hostFor(content: Content, state: SaveState = newSave(0)) {
  const ledger = new Ledger(content.economy, state);
  const host: PlayerWorldHost = { content, ledger, agents: [], rebuildCreatures: () => {}, applyPlayerScene: (_t: TilePlacementT[], _v: Record<string, string>) => {}, setCreatureVariant: () => {}, setQuality: () => {} };
  return { host, ledger, state };
}
function approvedContent(): Content {
  const x = structuredClone(c);
  const proof = { status: 'approved' as const, registry: 'tests/rewardEligibility.test.ts synthetic human approval fixture — NEVER real content' };
  for (const id of ['forest', 'park']) { x.collection.habitats[id].status = 'playable'; x.collection.habitats[id].approval = proof; }
  for (const r of [...Object.values(x.collection.tileRewards), ...Object.values(x.collection.objectRewards)]) { r.status = 'playable'; r.approval = proof; }
  for (const s of Object.values(x.collection.skins)) if (s.binding) { s.status = 'playable'; s.approval = proof; }
  x.collection.capsules.habitat.saleEnabled = true; x.collection.capsules.style.saleEnabled = true;
  return x;
}
describe('BL-0015 paid randomness is fail-closed on explicit human approval', () => {
  it('actual catalog sells no habitat or style capsule: provisional rewards are not approved by playable/provisional status', () => {
    expect(capsuleAvailable(c, 'habitat')).toBe(false); expect(capsuleAvailable(c, 'style')).toBe(false);
    expect(capsuleSaleIssues(c, 'habitat').some((s) => s.includes('sale is not enabled'))).toBe(true);
    expect(capsuleSaleIssues(c, 'style').length).toBeGreaterThan(0);
    expect(validateCapsulePools(c).length).toBeGreaterThan(0);
    for (const r of Object.values(c.collection.tileRewards)) expect(isSellableReward(r)).toBe(false);
    for (const r of Object.values(c.collection.objectRewards)) expect(isSellableReward(r)).toBe(false);
    for (const s of Object.values(c.collection.skins)) expect(isSellableReward(s)).toBe(false);
    for (const rarity of ['common', 'uncommon', 'rare', 'epic', 'legendary']) {
      const h = habitatPoolOfRarity(c.collection, rarity, c); expect(Object.keys(h.tiles)).toEqual([]); expect(Object.keys(h.objects)).toEqual([]);
      expect(Object.keys(stylePoolOfRarity(c.collection, rarity))).toEqual([]);
    }
    expect(rollCapsule(c, 'habitat', new Rng(1))).toEqual({ ok: false, reason: 'locked' });
    expect(rollCapsule(c, 'style', new Rng(1))).toEqual({ ok: false, reason: 'locked' });
  });
  it('actual player cannot buy, roll or receive provisional capsules; no dew is spent and machines are clearly locked', () => {
    const h = hostFor(c); h.ledger.grant(5000); const p = new GamePlayer({ world: h.host, rng: new Rng(3), now: () => 1000 });
    const shop = p.view().shop; for (const kind of ['habitat', 'style'] as const) { const row = shop.find((i) => i.key === `capsule:${kind}`)!; expect(row.locked).toBe(true); expect(row.odds).toBeUndefined(); expect(row.lockedReason).toMatch(/not on sale yet.*new treasures/i); }
    const inventoryBefore = JSON.stringify(p.view().inventory);
    expect(p.buy('capsule:habitat')).toEqual({ ok: false, reason: 'locked' });
    expect(p.buy('capsule:style')).toEqual({ ok: false, reason: 'locked' });
    // The failed command stores only its receipt; no reward, starting inventory or dew movement occurs.
    expect(h.ledger.state.points).toBe(5000); expect(JSON.stringify(p.view().inventory)).toBe(inventoryBefore); expect(h.ledger.state.collection.objects).toEqual([]); expect(h.ledger.state.collection.skins).toEqual([]);
    const eggs = shop.filter((i) => i.kind === 'egg' && i.key.startsWith('egg:') && i.odds); expect(eggs.length).toBeGreaterThan(0); for (const egg of eggs) expect(egg.locked).toBe(false);
  });
  it('actual approved-variant helper remains legacy/display only, while strict predicate rejects every provisional Grubbin variant', () => {
    const grubbin = variantPool(c, 'grubbin'); expect(Object.keys(grubbin).length).toBe(8);
    expect(approvedVariantFilter(grubbin)).toBeUndefined(); // old fallback still exists for compatibility tests only
    const strict = strictApprovedVariantFilter(grubbin); for (const id of Object.keys(grubbin)) expect(strict(id)).toBe(false);
    const rng = new Rng(17); expect(rollColorStrict(grubbin, 'legendary', rng, strict)).toBeNull();
    for (const species of ['curlet', 'pipkin', 'puddlim', 'cinderpuff', 'nimbus', 'noctule']) { const pool = variantPool(c, species); const ok = strictApprovedVariantFilter(pool); for (const [id, def] of Object.entries(pool)) expect(ok(id)).toBe(def.approval === 'approved'); }
  });
  it('a ready egg from a provisional-only family never hatches unapproved art; egg stays intact and nothing is granted', () => {
    const x = structuredClone(c); x.economy.eggs.meadow_egg.pool = [{ species: 'grubbin', weight: 1 }];
    const state = newSave(0); state.onboarding = 'done'; state.incubator.eggs = [{ slot: 0, eggId: 'meadow_egg', boughtAt: 0, hatchMs: 1 }];
    const h = hostFor(x, state); const p = new GamePlayer({ world: h.host, rng: new Rng(5), now: () => 5000 });
    expect(p.view().eggs[0].ready).toBe(true);
    expect(p.hatch(0)).toEqual({ ok: false, reason: 'locked' });
    expect(h.ledger.state.creatures).toEqual([]); expect(h.ledger.state.incubator.eggs).toHaveLength(1);
  });
  it('strict colour rolls never substitute another rarity for a rolled rarity with no approved variant and consume no RNG on refusal', () => {
    const mixed = { c1: { rarity: 'common' }, u1: { rarity: 'uncommon' } }; const rng = new Rng(17), ref = new Rng(17);
    expect(rollColorStrict(mixed, 'legendary', rng, () => true)).toBeNull(); expect(rng.next()).toBe(ref.next());
    for (let seed = 0; seed < 40; seed++) expect(rollColorStrict(mixed, 'uncommon', new Rng(seed), () => true)).toBe('u1');
    expect(rollColorStrict(mixed, 'common', new Rng(3), () => false)).toBeNull();
  });
  it('a ready egg rolled at a rarity with no approved variant stays intact instead of borrowing a lower rarity approved art', () => {
    const x = structuredClone(c); const cur = x.families.families.curlet!.variants!; for (const def of Object.values(cur)) if (def.rarity !== 'common') def.approval = 'provisional';
    x.economy.eggs.meadow_egg.pool = [{ species: 'curlet', weight: 1 }]; x.economy.eggs.meadow_egg.rarityWeights = { rare: 1 };
    const state = newSave(0); state.onboarding = 'done'; state.incubator.eggs = [{ slot: 0, eggId: 'meadow_egg', boughtAt: 0, hatchMs: 1 }]; state.points = 777;
    const h = hostFor(x, state); const p = new GamePlayer({ world: h.host, rng: new Rng(5), now: () => 5000 });
    expect(p.view().eggs[0].ready).toBe(true); expect(p.hatch(0)).toEqual({ ok: false, reason: 'locked' });
    // The shop must not advertise or sell a roll it would later refuse: no odds, no charge, no new incubating egg.
    const offered = p.view().shop.find((i) => i.key === 'egg:meadow_egg'); expect(offered).toMatchObject({ locked: true, odds: undefined }); expect(offered?.lockedReason).toMatch(/not available/i);
    expect(p.buy('egg:meadow_egg')).toEqual({ ok: false, reason: 'locked' }); expect(h.ledger.state.points).toBe(777); expect(h.ledger.state.incubator.eggs).toHaveLength(1);
    expect(h.ledger.state.creatures).toEqual([]); expect(h.ledger.state.incubator.eggs).toHaveLength(1); expect(h.ledger.state.points).toBe(777); expect(h.ledger.state.incubator.eggs[0].eggId).toBe('meadow_egg');
    // Same fixture with the egg configured to roll an approved rarity succeeds as common — proving the refusal was the rarity gap, not lack of approved art altogether.
    const ok = structuredClone(x); ok.economy.eggs.meadow_egg.rarityWeights = { common: 1 }; const s2 = newSave(0); s2.onboarding = 'done'; s2.incubator.eggs = [{ slot: 0, eggId: 'meadow_egg', boughtAt: 0, hatchMs: 1 }]; const h2 = hostFor(ok, s2); const p2 = new GamePlayer({ world: h2.host, rng: new Rng(5), now: () => 5000 });
    expect(p2.hatch(0)).toEqual({ ok: true }); expect(h2.ledger.state.creatures).toHaveLength(1); expect(h2.ledger.state.creatures[0].rarity).toBe('common'); expect(Object.values(cur).some((d) => d.approval === 'approved' && d.rarity === 'common')).toBe(true);
  });
  it('legacy colour reroll is not offered, charged or substituted when a rollable rarity has no approved variant of that rarity', () => {
    const x = structuredClone(c); const cur = x.families.families.curlet!.variants!; const commonId = Object.keys(cur).find((id) => cur[id].rarity === 'common' && cur[id].approval === 'approved')!; for (const def of Object.values(cur)) if (def.rarity !== 'common') def.approval = 'provisional';
    const state = newSave(0); state.onboarding = 'done'; state.points = 1000; state.creatures = [{ id: 'c1', species: 'curlet', variant: commonId, rarity: 'common', name: 'Sprig', spawnTile: '', isNew: false, active: true, skinId: null }];
    const h = hostFor(x, state); const p = new GamePlayer({ world: h.host, rng: new Rng(9), now: () => 1000 });
    expect(p.buy('color:c1')).toEqual({ ok: false, reason: 'locked' }); expect(h.ledger.state.points).toBe(1000); expect(h.ledger.state.creatures[0].variant).toBe(commonId); expect(h.ledger.state.creatures[0].rarity).toBe('common'); expect(h.ledger.state.recolored ?? []).toEqual([]);
  });
  it('strict roll refuses an unapproved variant even when another approved variant of the same rarity exists', () => {
    const same = { a: { rarity: 'rare', approval: 'approved' }, b: { rarity: 'rare', approval: 'provisional' } }; const strict = (id: string) => (same as Record<string, { approval: string }>)[id].approval === 'approved'; for (let seed = 0; seed < 30; seed++) expect(rollColorStrict(same, 'rare', new Rng(seed), strict)).toBe('a');
  });
  it('an owned provisional-only creature cannot be rerolled for dew and has no colour offer', () => {
    const state = newSave(0); state.onboarding = 'done'; state.points = 1000; state.creatures = [{ id: 'grub-1', species: 'grubbin', variant: 'GRU-001', rarity: 'common', name: 'Sprout', spawnTile: '', isNew: false, active: true, skinId: null }];
    const h = hostFor(c, state); const p = new GamePlayer({ world: h.host, rng: new Rng(5), now: () => 1000 });
    expect(p.view().shop.some((i) => i.key === 'color:grub-1')).toBe(false);
    expect(p.buy('color:grub-1')).toEqual({ ok: false, reason: 'locked' });
    expect(h.ledger.state.points).toBe(1000); expect(h.ledger.state.creatures[0].variant).toBe('GRU-001');
  });
  it('synthetic explicit-approval fixture sells both machines and rolls only approved entries; removing one approval excludes that exact reward', () => {
    const x = approvedContent();
    expect(capsuleAvailable(x, 'habitat')).toBe(true); expect(capsuleAvailable(x, 'style')).toBe(true);
    expect(validateCapsulePools(x)).toEqual([]);
    const rng = new Rng(123); const approvedTileIds = new Set(Object.values(x.collection.tileRewards).map((r) => Object.keys(x.collection.tileRewards).find((id) => x.collection.tileRewards[id] === r)!));
    expect(approvedTileIds.size).toBe(9);
    const removed = Object.keys(x.collection.tileRewards)[0]; delete x.collection.tileRewards[removed].approval;
    expect(capsuleAvailable(x, 'habitat')).toBe(true); // every rarity still has another approved entry
    const seen = new Set<string>(); for (let i = 0; i < 300; i++) { const roll = rollCapsule(x, 'habitat', rng); expect(roll.ok).toBe(true); if (roll.ok) { expect(roll.defId).not.toBe(removed); seen.add(roll.defId); } }
    expect(seen.size).toBeGreaterThan(1);
    const full = approvedContent(); const styles = new Set<string>(); for (let i = 0; i < 300; i++) { const roll = rollCapsule(full, 'style', rng); expect(roll.ok).toBe(true); if (roll.ok) { expect(isSellableReward(full.collection.skins[roll.defId])).toBe(true); styles.add(roll.defId); } }
    expect(styles.size).toBeGreaterThan(1);
  });
  it('approved synthetic fixture: real purchase succeeds and grants only approved rewards; removing saleEnabled or approvals closes it', () => {
    const x = approvedContent(); const h = hostFor(x); h.ledger.grant(5000); const p = new GamePlayer({ world: h.host, rng: new Rng(8), now: () => 1000 });
    const starters = h.ledger.state.collection.tiles.length;
    expect(p.buy('capsule:habitat', 'op-approved-habitat')).toEqual({ ok: true });
    expect(h.ledger.state.points).toBe(5000 - x.collection.capsules.habitat.cost); expect(h.ledger.state.collection.tiles.length + h.ledger.state.collection.objects.length).toBe(starters + 1);
    expect(p.buy('capsule:style', 'op-approved-style')).toEqual({ ok: true });
    expect(h.ledger.state.points).toBe(5000 - x.collection.capsules.habitat.cost - x.collection.capsules.style.cost); expect(h.ledger.state.collection.skins).toHaveLength(1);
    const y = approvedContent(); y.collection.capsules.habitat.saleEnabled = false; expect(capsuleAvailable(y, 'habitat')).toBe(false); const hy = hostFor(y); hy.ledger.grant(1000); const py = new GamePlayer({ world: hy.host }); expect(py.buy('capsule:habitat')).toEqual({ ok: false, reason: 'locked' }); expect(hy.ledger.state.points).toBe(1000);
    const z = approvedContent(); delete z.collection.objectRewards[Object.keys(z.collection.objectRewards).pop()!].approval; expect(capsuleAvailable(z, 'habitat')).toBe(false);
  });
  it('validator rejects a capsule explicitly offered for sale while approved evidence is missing', () => {
    const bad = structuredClone(c); bad.collection.capsules.habitat.saleEnabled = true; bad.collection.capsules.style.saleEnabled = true;
    const errors = validateContent(bad).issues.filter((i) => i.severity === 'error' && i.area?.startsWith('collection.capsules'));
    expect(errors.length).toBeGreaterThanOrEqual(2); expect(errors.some((e) => /saleEnabled true/.test(e.message))).toBe(true);
    const good = approvedContent(); expect(validateContent(good).issues.filter((i) => i.severity === 'error' && i.area?.startsWith('collection.capsules'))).toEqual([]);
  });
  it('approval evidence requires non-empty registry proof, never just a status or boolean', () => {
    expect(hasApprovalEvidence({ status: 'playable' })).toBe(false);
    expect(hasApprovalEvidence({ status: 'playable', approval: { status: 'approved', registry: '   ' } })).toBe(false);
    expect(isSellableReward({ status: 'provisional', approval: { status: 'approved', registry: 'ref' } })).toBe(false);
    expect(isSellableReward({ status: 'playable', approval: { status: 'approved', registry: 'ref' } })).toBe(true);
  });
});
