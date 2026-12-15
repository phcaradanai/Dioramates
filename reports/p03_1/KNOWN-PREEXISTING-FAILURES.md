# Known pre-existing failure (not caused by P03 / P03.1)

`tests/hybridPhysics.test.ts` > "walks Curlet to the near and the far side of each tree ... without entering it":
`hybrid_tree_v1: expected 2.83959335598494 to be less than 0.3`. Reproduced in a clean checkout of the committed
baseline (worktree at 919be34, 527 of 528 pass). It depends on the user's hybrid tree GLBs (`assets/models_mesh`,
`public/assets/environment/tree-lab`, ~560 MB, deliberately not committed). Owner: the hybrid-grove/physics track.

## Resolved 2026-12-15 (repository consolidation)

Root cause was the test's wait condition, not the walk: a route up the raised mound hands the seam to a hop, and
`requestJump` clears the walking path while the agent is still in transit (anticipation → airborne → recovery →
resumed route). The loop stopped at `!agent.moving()` on the first hop (2 ticks, 2.84 m short). Waiting for both
`agent.moving()` and `agent.jumpPhase === 'grounded'` lets all four trees complete; each finishes within 0.05 m of
its target with no static intersection. Fixed in `tests/hybridPhysics.test.ts`; no gameplay or physics constant changed.
