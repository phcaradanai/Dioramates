# ADR 0046: Fail-closed human-approval gates for paid random rewards

Status: accepted (technical safety policy)
Date: 2026-12-17

## Context

The legacy collection catalog treated `status !== 'planned'` plus a binding as acquirable. Consequently the paid Habitat Capsule could roll provisional tile/object rewards and the Style Capsule could roll legacy procedural or provisional looks; the approved native-variant helper also fell back to the full pool for a family with no approved entries. Status/playability alone is not proof that exact art has human approval. BL-0015 requires paid pools to fail closed while preserving owned legacy rewards and without self-approving or deleting content.

## Decision

- Collection entries gain optional explicit `approval: { status: 'approved', registry: string }` evidence (required non-empty human approval reference). Paid rewards must be `status: 'playable'` AND carry that evidence; tile rewards also require an approved playable habitat theme. Bindings must still resolve. Missing/malformed evidence fails closed.
- Capsules gain optional `saleEnabled` (absent/false = not for sale). A capsule is available only when `saleEnabled === true` AND every weighted rarity has at least one approved eligible reward. Runtime `rollCapsule` returns `{ok:false, reason:'locked'}` before consuming a roll or currency when unavailable; direct purchase attempts are rejected locked with no dew deduction or grant.
- Native creature eggs, hatching and paid colour rerolls use the strict approved-only predicate: every weighted species in an egg pool must have an approved native variant; colour offers are omitted when none exist; provisional-only families (Grubbin today) never hatch/reroll into unapproved art and ready eggs stay intact. Legacy procedural/owned looks remain wearable/exchangeable for save compatibility; that cosmetic predicate is not acquisition authority.
- The Shop lists unavailble machines honestly as gentle Locked rows with no price button and no advertised odds. Existing approved creature eggs remain on sale. No provisional catalog entry was marked approved, deleted, or converted; no sales value changed.
- `validateContent` rejects any capsule with `saleEnabled:true` while sale issues exist (including missing approval evidence or incomplete weighted tiers). `npm run schemas` regenerated collection schema.

## Consequences

- On current content both Habitat Capsule and Style Capsule are unavailable in the paid Shop until the Product Owner approves exact rewards and explicitly enables sale. This is intentional trust protection, not a regression. Owner must decide which rewards are approved or replaced.
- Future approvals use the registry evidence field and status updates through human approval workflow; agents never set these values. Legacy saves keep every owned reward.
- Pricing/pity/Stardust design (BL-0016) is not authorized by this safety change; it remains separate approved direction work pending economy decisions.
