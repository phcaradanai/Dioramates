# ADR 0016: Motion has weight, as pure functions driven by content

Status: accepted
Date: 2026-12-11

## Context

Milestone 01 walked on sine loops: the feet slid across the ground (measured: a planted foot moved 110 % of the
body's own step), starts and stops were instantaneous, and breathing was a metronome.

## Decision

- **Planted feet.** `src/core/gait.ts` gives each foot a stateless reach from the walk phase and the real speed. In
  stance it slides back under the body at exactly the body's speed; in swing it comes forward. The reach is converted
  into the scaled root's units. The walk starts mid-step (`gait.startPhase`).
- **Body inertia.** Springs in the animator turn acceleration into lean (into a start, rocking back on a brake) and
  compression (braking, a hop's landing); a separate faster spring crouches before a start. The agent holds the start for
  `inertia.anticipation.time`.
- **Irregular breathing and posture** on their own random stream, so the blink and glance sequences are unchanged.
- **Everything is a number in `curlet.anim.json` → `procedural`** (Studio: Animation workspace), with defaults that mean
  "off", so older animation sections parse and an effect can be switched off for a before/after comparison.
- No skeleton, no IK solver, no external animation library (ADR 0006 stands): the foot reach is closed-form.

## Consequences

- Measured (real foot meshes, real agent): planted-foot drift 110 % -> 11 % of the body's step; the walk starts 0.18 s
  after it is asked for.
- `tests/motion.test.ts` pins the foot lock (constant speed, speeding up, slowing down, no pops), the springs, the
  breath statistics and that random input stays finite and inside channel limits.
- Known limits: below 0.4 x walking speed a planted foot can creep up to 0.01 u per frame; turning on the spot does not
  step the feet; there is no explicit "feet together" settle after a stop.
