# R04 — Fail-closed human-approval eligibility for paid rewards (BL-0015)

Date: 2026-12-17 · Owner: lead orchestrator (Workstream B/safety) · Decision: ADR 0046 · Status: technical gap closed for current content; capsule availability and reward approvals remain explicit Human decisions.

## Player outcome

The paid Shop no longer offers random rewards that lack explicit human approval. On current content:

- **Meadow Egg / Gilded Egg** remain available with their native-variant odds; hatching and paid colour rerolls use only `approval: approved` native variants. 52 approved across six families; the 8 provisional Grubbin variants are excluded. Eggs from a provisional-only family fail closed, remain intact and grant nothing. Approved creatures keep their colour reroll offers.
- **Habitat Capsule** is now a calm Locked row: `Not on sale yet — new treasures are on the way`. No price button and no odds bar are rendered because no reward is approved.
- **Style Capsule** is likewise unavailable under the same honest copy; legacy procedural/provisional looks cannot be sold as if approved.
- Owned legacy/provisional rewards already in saves are preserved and remain wearable/exchangeable where previously allowed. No save data, catalog entry, approval status or live price was overwritten/deleted. The dynamic pool is empty, not erased.

Real Electron screenshot: [01-shop-approved-rewards-only.png](../../reports/production/r04-eligibility/visual/01-shop-approved-rewards-only.png). Evidence: `reports/production/r04-eligibility/eligibility-evidence.json` **6/6 checks, exit 0, 0 console/page errors**, seeded real profile at 5,000 dew, three approved native creatures.

## Enforcement points

| Boundary | Behavior |
|---|---|
| `src/core/schema.ts` | Optional `CatalogApproval {status:'approved', registry}` on habitat/skin/tile reward/object reward; optional `saleEnabled` on capsule. Generated JSON schema refreshed. No real content entry was assigned approval. |
| `src/core/collection.ts` | `hasApprovalEvidence` requires approved + non-empty registry; `isSellableReward` requires playable + evidence. Strict `habitatPoolOfRarity`, `objectPoolOfRarity` and `stylePoolOfRarity`. `capsuleSaleIssues`/`capsuleAvailable` require explicit saleEnabled and every weighted rarity complete. `rollCapsule` returns locked before RNG when unavailable. Legacy `isAcquirable`/cosmetic fitting remain for owned compatibility only. |
| `src/core/families.ts` | New `strictApprovedVariantFilter` always returns a predicate; a provisional-only/unknown family matches nothing. Legacy `approvedVariantFilter` remains for compatibility/display tests and is no longer used by paid hatch/reroll paths. |
| `src/core/economy.ts` | New `rollColorStrict` returns null with no RNG when approved candidates are empty; never falls back to unapproved art. |
| `src/world/player.ts` | `eggAvailable` requires every weighted species to have approved variants; buy/hatch/colour roll enforce it. Capsule buy checks `capsuleAvailable` before affordability/roll/spend. Shop returns locked machines with lockedReason and no odds; omits colour offers for species without approved variants. Runtime uses approved variants only for scoped colour roll. |
| `src/core/validate.ts` | Any capsule with `saleEnabled:true` is rejected while `capsuleSaleIssues` finds missing approval evidence or incomplete weighted tiers. Existing disabled content keeps prior valid warning counts. |

## Tests

`tests/rewardEligibility.test.ts` — **9 tests pass**: actual catalog zero sellable capsule rewards and zero approved pool entries across all five rarities; actual player cannot buy capsules, no dew deducted/no grant, clear locked rows; strict predicate rejects all eight Grubbin provisional variants while legacy helper compatibility retained; ready provisional-only egg fails closed intact; provisional-only creature gets no colour offer and cannot pay to reroll; synthetic explicit-approval fixture sells both machines and rolls only marked entries, removing one approval excludes that exact reward, removing saleEnabled or one required approval closes the machine; validator rejects `saleEnabled:true` without approval evidence; malformed/blank evidence and non-playable entries rejected. Synthetic fixture clearly named and exists only in test memory—never content or production data.

## Honest limits / next

- **Commercial gap is intentional:** with current catalog, only creature eggs and deterministic shop items are purchasable; both capsule machines are unavailable. This reduces current paid variety but protects trust and prevents unapproved art delivery. Human must decide which provisional rewards to approve/replace; future approved entries need exact registry evidence and sale enablement. No final economy/capsule price or gacha rules were self-approved.
- Schema/story flags are only a local content-trust contract, not cryptographically verified registry tamper protection; repo approval guard/workflow still applies. Shell packaging/real-money commerce remains disabled/unimplemented (BL-0024).
- Full gacha completeness (pity, theme choice, Stardust, tickets, history) is BL-0016 and not claimed by this safety slice. BL-0015 is resolved for current runtime content; owner art decision remains open under BL-0021.
