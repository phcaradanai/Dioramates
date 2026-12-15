# ADR 0033: Creature Egg rolls approved native variants only; the registry is the single source

Status: accepted (technical; no artwork approval is implied by this decision)

## Context

`content/creatures/families.json` now holds 60 native variant definitions: 52 human-approved (Curlet CUR-001…010,
Pipkin PIP-001…009, Puddlim PUD-001…009, Cinderpuff CIN-001…008, Nimbus NIM-001…008, Noctule NOC-001…008) and
8 provisional (Grubbin GRU-001…008). When this decision was first recorded only Curlet and Pipkin (19 variants)
were approved; the later approvals extended the same registry instead of adding another pool. The Creature Egg
used to depend on separate per-family colour pools, so approving a variant did not reliably make it rollable and
provisional art could leak into an approved family's pool. The registry is already the single description of
each variant's id, rarity, approval and runtime GLB.

## Decision

- `families.json` is the single source for Creature Egg eligibility. Egg content declares the egg, its species
  weights and its rarity weights only; no second list of variant ids is maintained.
- Hatch uses the shared pure path `rollEgg → variantPool(content, species) → rollColor`. `variantPool` reads the
  registry variants; `approvedVariantFilter` hides any variant whose `approval` is not `approved` when that
  family has at least one approved variant.
- A family with zero approved variants keeps its full provisional pool until its first approval lands, so the
  egg stays playable for families whose art is not approved yet.
- The save keeps the hatched variant id; unknown or legacy ids fall back as before. Approval is still a human
  action recorded in `approved/approvals.jsonl`; this ADR does not approve anything.

## Consequences

Approving a variant makes it immediately rollable without touching egg content; rejecting or reverting one
removes it from rollable eligibility. Legendary variants of approved families stay reachable when their family
has approvals. Grubbin is the only family still without an approved variant (8 provisional); its egg continues
to hatch provisional art until its first human approval lands. The sampled evidence is recorded in
`reports/art-production/creature-integration/egg-hatch-sample.json`; that fallback disappears when Grubbin is
approved. Candidate Grubbin/Q4-audit/Q5 revisions live on their review branches and are not registered here
until the owner approves exact hashes.
