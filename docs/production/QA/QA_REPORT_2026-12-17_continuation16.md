# QA report — Continuation 16

Date: 2026-12-17 · Branch `feat/continuation-16` from main `53c8c4c2` (recovery ref `refs/recovery/20261217/pre-continuation-16`).
Everything below is inside the isolated trial profile unless it says otherwise; nothing is Human-approved, nothing was published.

## Delivered

| Slice | What the player gets | Evidence |
|---|---|---|
| Garden visits (BL-0023) | Six rare, optional happenings on live play time (soft rain, snowflakes, dew shower, golden hour, firefly night, quiet morning); small dew gift, real weather/sparkle, golden Journal line, toast, two milestones; hour-gated, never stacked on precipitation, never queued while away | `tests/gardenEvents.test.ts` 11; `tools/evidence/r06-events-e2e.mjs` real Electron passed (toast, +dew, real rain then clear, Journal rows, relaunch persistence, scheduler fires by itself); `reports/production/r06-events/` |
| Friends' favourites | "Loves sniffing flowers, napping." from real shared moments (needs repeats), plus the species personality line (Curlet only) | `tests/journal.test.ts` 18; same e2e screenshot 03 |
| Shadow-only caster (BL-0022, ADR 0047) | Forest tree no longer drawn twice: renderer triangles 3,291,654 → 1,929,046 (−41%); desktop GPU timer ≈9.6 → ≈8.1 ms; window diff 49/197,800 px | `tests/shadowMesh.test.ts` 2; `reports/production/r09-perf/` (A/B json, screenshots, diff) |
| view() cost | Plot report memoised; only finished-plot tiles probed for the pick-up lock | `tests/progressionPlayer.test.ts` timing test |
| One-command trial | `npm run desktop:trial [-- --fresh|--rich]` isolated `.trial-profile/` (gitignored) | manual launch check |

## Self-review of value paths (no subagent was used)

Read `runCommand` rollback (whole-state snapshot incl. `journal`; events buffered and dropped on rollback), `slot:` purchase (ordered, ceiling-checked, spend after validation),
`gachaExchangeEgg` (only spare/duplicate eggs, Stardust credited atomically) and the fixed-egg hatch: no defect found. Not independently reviewed by another agent.

## Final candidate

Final local candidate (continuation 16): `npm run dist` via tools/release/local-portable.mjs from branch feat/candidate-c16 (source = main 312ccc5c + docs), unsigned. release/Dioramates-0.1.0-mvp2-x64.exe **500,428,855 B SHA-256 045a6764415b12aa98592c431df69f392e15e68e1e5d8fb9ea1fd9906a26cf7a**, PE ProductName Dioramates, NotSigned; dist 253 files/574,008,543 B aggregate d09d30c2dfeddf8846a4e259908a45904da98639e6679577ef8a39375615f140 unchanged during packaging. verify-portable exit0 pass=true (packaged Electron 45.7.0, 60 fps, p95 2.1 ms, 180 calls, 1.93M tris; was 3.29M); packaged unpacked exe with --trial=gacha on an isolated profile: Wishes+plots+Journal+visits present, 0 console errors (reports/production/release/continuation16-*). NOT release-qualified: unsigned, one machine, no soak, no Human approval; no public push.

## Honest limits

- Garden-visit numbers (150 s first, 12–25 min gaps, 2–4 min gifts) are trial candidates; weather visit looks light at 0.55 intensity in a 460×430 window.
- `shadowMesh` shadows come from a decimated mesh; wind sway of the display mesh is not mirrored; re-check if the shadow map size or camera framing changes. The visible 1.48M-triangle display mesh is unchanged (ADR 0030 owner decision).
- Only Curlet has authored personality text; other species show favourites only. Writing species lore needs the owner.
- Sandbox harness note: two Python edit writes failed transiently with `OSError 22` and were retried; no file was left half-written (checked by typecheck + tests).
