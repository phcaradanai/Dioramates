# ADR 0017: Causes lead to effects through stimuli and triggered reactions

Status: accepted
Date: 2026-12-11

## Context

Milestone 01 had ambient life (falling leaves, ripples, butterflies) and a creature that picked behaviours from its
needs, but the two did not meet: a leaf could land on the creature's head and nothing happened.

## Decision

- A thing that happens in the world is reported once as a **stimulus** (today: a leaf or a petal reaching the ground,
  with where and which kind).
- A **reaction may carry a `trigger`** (`stimuli`, `radius`, `chance`, `curiosity`, `falloff`, `interrupts`) in
  `curlet.behavior.json`. `src/core/stimulus.ts` (pure) turns distance, curiosity and what the creature is doing into a
  probability, and names the reason when the answer is no. A sleeping creature never notices; only behaviours listed in
  `interrupts` are put down; one reaction at a time; the reaction's own cooldown applies.
- Reactions stay ordinary step scripts. Two new step targets, `face stimulus` and `goto stimulus`, aim at the last
  stimulus the creature noticed.
- **The creature's actions have effects too**: `sip` and `splash` events ring the pond; a leaf that lands on water
  rings it (`environment.vfx.leaves.landRipple`).
- No new scheduler, no per-frame polling of the world by the creature: the world pushes events, the creature decides.

## Consequences

- Everything that makes it feel causal is tunable content, and the soak report counts leaves landed, near the creature,
  noticed, walked over, why each miss happened, and sips and ripples.
- Adding a stimulus is a new entry in `STIMULI`, a call to `perceive`, and content; adding a reaction needs no code.
- A leaf cannot land *on* the creature (no collision between particles and creatures); the creature notices the leaf
  that lands near it.
