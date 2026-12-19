# V01 motion probe (real Electron, 6 friends, 60 s, 640x600)

Before (main behaviour, measured on this branch with the fix stashed): walk/idle clip changes per friend 112-718
(total 2,925 in 60 s), direction reversals 1-92 per friend (total 233), one 25.6 m/s position spike. Cause (reproduced
in `tests/crowdBounce.test.ts`): two kinematic character capsules in contact made each other stall every second physics
tick, so `speed` flickered 0.65 / 0.0 and the animation flipped between walk and idle.

After: clip changes per friend 9-26 (total 157), reversals total 0, closest pair 0.279 m.
Changes: characters ignore each other's kinematic capsule (`SOLID_ONLY` in `characterPhysics.ts`); friends spring apart
by a soft bounce (`src/core/crowd.ts`, `creature.motion.crowd` in content); the walk clip holds through a 0.18 s slow tick.
Tool: `tools/evidence/v01-motion-probe.mjs`. Not approved; Human review pending.
