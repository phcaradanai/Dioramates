# ADR 0007: Needs-driven utility AI with step scripts

Status: accepted (technical); personality tuning is provisional (artistic)
Date: 2026-12-10

## Context

The creature must decide, move, interact and rest on its own, be interesting when idle, show occasional unexpected
charm and never look mechanical. The system must be reusable for more species and tunable without code.

## Decision

- `src/core/brain.ts` is **pure logic**: it talks to the world only through a `BrainHost` interface, so the runtime
  agent implements it and tests mock it.
- Three **needs** (energy, curiosity, joy) change per second according to the current mode (active, rest, sleep, play)
  and to night.
- Each **behaviour** is data: a score (base plus need and day/night terms), optional gates, a weight, a cooldown and a
  **step script** (go to a POI by tag, face, animate, wait, emote, adjust needs, chance, pick, special).
- The next behaviour is chosen by **softmax** over the scores with a temperature, a repeat penalty and cooldowns,
  followed by a randomised idle gap. Low temperature is predictable; high is erratic.
- **Reactions** (poke, tickle, pet, call) are separate scripts with a priority and a cooldown, optionally with a
  sleeping variant.
- A behaviour whose destination cannot be reached aborts and the brain moves on.

## Consequences

- Personality is data: it can be edited in the Studio and exercised with Force, the score table and the brain log.
- A headless soak test runs hours of simulated time in seconds and reports aborts, rhythm and anything off-grid.
- Rare charm is a low weight and a long cooldown rather than a schedule, so it cannot fire in sync.
- Behaviours depend on POI tags; the validator warns when a tag has no reachable POI in the scene.
