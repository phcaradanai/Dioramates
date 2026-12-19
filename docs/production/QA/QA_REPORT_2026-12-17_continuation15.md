# QA report — Continuation 15 (playable vertical slices)

Date: 2026-12-17 · Branch `feat/continuation-15` from main `8e3f3481` (recovery ref `refs/recovery/20261217/pre-continuation-15`).
Scope: connect the existing contracts (gacha engine, progression contract) to the real game, UI, save and runtime, inside an
**isolated, explicitly labelled trial profile**. Nothing here is Human-approved balance, art or release; nothing was published.

## How the slices are isolated

`--trial=gacha` (Electron flag, honoured only with `PB_USER_DATA` = an isolated profile) or `?trial=gacha` loads
`docs/production/candidates/r06-trial-profile-v1.json` (status `trial-not-approved`). The shipping runtime (no flag) supplies no
gacha facade, no progression rules and no journal rules, so it behaves exactly as before; every e2e below proves that with a
no-flag launch. Trial-only reward art is marked at runtime with the registry string `TRIAL-FIXTURE: isolated trial profile only,
not a human approval`; it is never written to `content/` or `approved/`. Creature eggs use only the 52 real human-approved native
variants; the 8 provisional Grubbin variants stay out.

## A — Gacha (BL-0016): Wishes panel

Machines: Creature Egg, Habitat Capsule (Forest/Park theme chooser), Style Capsule. Each shows rarity odds, pity progress
(creature epic/legendary 20/60; habitat rare/epic/legendary 10/20/60 per theme), dew or ticket draw, a reveal (capsule wobble /
egg-in-incubator), duplicate handling, Stardust exchange per rarity tier and draw history. Duplicates follow the approved canon:
the machine `duplicate: 'keep'` keeps a spare tile copy or an unhatched egg; spares (and spare eggs before hatching) can be
recycled for Stardust, hatched creatures are never destroyed. A Creature Egg outcome is decided at purchase time and hatching
never re-rolls. Full incubator is refused before charging. Starter ticket seeded once per save.
Evidence: `tests/trialGacha.test.ts` 10/10; `tools/evidence/r06-gacha-e2e.mjs` real Electron, passed, 0 console/page errors;
`reports/production/r06-gacha/`.

## B — World progression (BL-0017): plots and awake spots

`src/core/plots.ts` finds completed 3×3 plots over the real board (starter + placed tiles); `progressionContract.deriveCapacity`
turns plots × 3, owned awake-spot entitlements and the edition cap into usable awake slots. Tile cap = edition `maxTiles`;
awake spots are bought separately in order at the trial price schedule (100,120,140,200,260,320,400,500,710 dew, sum equal to
the legacy tier prices). Placing the tile that finishes a plot is starred (marker + list), raises usable slots and congratulates;
finished-plot tiles cannot be lifted while that would leave awake critters without a spot (reason shown); over-capacity critters
are never put to sleep. Migration is additive and reversible: optional `collection.slots`, initialised to
`max(starterSlots, legacy tier creatures)`; the legacy `tier` field is untouched, so the same save reads fine in the shipping runtime.
Evidence: `tests/plots.test.ts` 5, `tests/progressionPlayer.test.ts` 10, plotCopy tests in `playerUiState`;
`tools/evidence/r06-progression-e2e.mjs` real Electron 20/20 checks including legacy tier-3 migration and reversibility;
`reports/production/r06-progression/`.

## D — Living world: Journal (Collection → Journal)

`src/core/journal.ts`: bonds with levels (Just met / Friends / Close friends / Best buddies), biography lines for real moments
(`world` brain behaviours/reactions → `noteMoment`, hatches, plots), a memory album with keepsakes (favourites are never evicted),
nine one-time permanent milestones, 10-minute default per-kind cooldown, daily thinning of repeat lines (first-times are never
lost). Bond never changes income, nothing accrues offline or on a long gap between ticks, no streaks. Additive optional
`journal` in the save (normalised, corrupt data never rejects the core save).
Evidence: `tests/journal.test.ts` 16/16; `tools/evidence/r06-journal-e2e.mjs` real Electron passed (hatch, real pokes, observed natural
behaviours such as a leaf and a butterfly, keepsake, relaunch persistence, shipping runtime dormant); `reports/production/r06-journal/`.

## C — Economy

The trial profile applies the R03 candidate direction to the live runtime: 5 dew/min common (300/h), rarity multipliers
1.00/1.05/1.10/1.20/1.30, offline 12.5% with a 7-day cap, slot prices and machine prices above. It lets the Product Owner play the
candidate economy end to end; it is not final balance (BL-0014/0026 remain Human-gated).

## Post-merge verification and fixes (same day)

- Re-ran the gacha, progression and journal e2e against the combined build (all three systems on at once): all passed after two fixes.
- **Toast overwrite fixed:** a journal milestone raised by placing the plot-completing tile ("The garden grows") was overwritten by the placement's
  own toast. Notes raised during a placement are now folded into one message; the progression e2e asserts it.
- **Fresh-start journey** (`tools/evidence/r06-fresh-journey-e2e.mjs`, empty isolated profile, `--trial=gacha`): welcome → free egg → hatch → name → journal
  hatch line + First hello → dew accrues → starter ticket wish → declared +2000 dew top-up (only synthetic step) → buy awake spot → Habitat Capsule →
  Journal tab → Settings Graphics preset → close/reopen with everything persisted. 18 checks pass, 0 console/page errors. Evidence `reports/production/r06-fresh-journey/`.
- **UX conflict found and fixed:** the onboarding "spend" card sent a trial player only to the Shop while a free Creature Egg ticket sat unused in Wishes.
  It now says "A free wish is waiting" and opens Wishes when a ticket is waiting; a first wish also completes onboarding. Shipping runtime (no gacha facade) is unchanged. Unit-tested.
- **Isolation of `?trial=gacha`:** in Electron the flag still requires `PB_USER_DATA`. The browser-page fallback wrote the normal `pb.desktop.save` localStorage key;
  trial pages now use a separate key (`pb.desktop.save.trial`) so trial dew/slots/Stardust cannot land in a normal browser-preview save. Settings storage stays shared (preferences only).

## Gates

`npm run check` exit 0 with 83 files / 984 tests; `npm run build` exit 0; asset manifest refreshed (tests pass). Real Electron e2e:
gacha, progression, journal all passed with 0 console/page errors. Portable exe was **not** repackaged (no packaging-specific change).

## Not done / open

- Human decisions: slot price schedule, awake-spot rules, plot identity rules and legacy conversion (BL-0017); trial prices/odds/pity,
  style machine `duplicate: keep` assumption, first-new-variant guarantee, ticket sources beyond the starter ticket (BL-0016);
  journal wording/thresholds/milestones; edition naming.
- Legacy Meadow/Gilded eggs and colour reroll still exist beside the machines in trial mode; reconcile after Human decision.
- Not delivered: dynamic events (BL-0023), companion presentation mode, snapshot/photo album, creature personality-driven behaviour variants,
  BL-0022 geometry/draw-call optimisation, accessibility axe/reader sweep of the new panels, Studio fake API parity.
- Independent review of the value-bearing paths (`slot:` purchases, `gachaExchangeEgg`, Stardust exchange, fixed-egg hatch, journal rollback on a failed hatch) has not been run; it is the next work item.
- `view()` builds plot locks with repeated `findPlots` passes (about 72 at 36 placed tiles) and the marker refresh calls it every 300 ms; not yet measured or cached (BL-0022 adjacent).
