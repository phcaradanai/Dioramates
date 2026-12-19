# Game Bible reconciliation (Continuation 18, 2026-12-17)

Canon: `docs/Dioramates_Staged_Plan_REVIEW_v0.1/dioramates_review_pack/02_GAMEPLAY_CANON.md` and `03_ECONOMY_COMMERCE.md`, plus the owner corrections of the Continuation 17 and 18 directives. Value-bearing trial rules live only in the isolated trial profile (`--trial=gacha`, `docs/production/candidates/r06-trial-profile-v1.json`); the shipping runtime keeps its legacy behaviour and exposes no machines, trial journal or trial prices. Evidence: `tests/bibleReconciliation.test.ts`, `tests/bibleReconciliation18.test.ts`, real-Electron `tools/evidence/r06-*-e2e.mjs`, `r10-living-e2e.mjs`, `r12-continuation18-e2e.mjs`. Decision record: ADR 0049.

| Rule | State | Where |
|---|---|---|
| Starting creature slot entitlement is **1** | Implemented (trial) | `progression.starterSlots`, `Player` migration |
| A completed starting plot supports max **3** slots, bought separately | Implemented (trial) | `slotPrices` (slot 2..12), `progressionContract` |
| Style ownership permanent and shared across compatible creatures | Implemented | `equipSkinNow`, `wornBy` |
| Duplicate Style → Stardust automatically | Implemented | style machine `duplicate: recycle`, `grantReward` |
| Habitat duplicates keep or exchange | Implemented (earlier) | gacha policy `keep` + exchange |
| Duplicate revealed creature eggs keep or exchange before hatching | Implemented (earlier) | `exchangeEgg` |
| Hatched creatures never recycled | Implemented | `exchangeNow` always `locked` |
| First-new-variant protection within the rolled rarity | Implemented | `pickVariantFirstNew`, gacha `newFirst` |
| First onboarding egg guaranteed new (Common Curlet) | Implemented | `economy.onboarding.firstCreature` |
| Demo 2 plots/18 tiles/4 active; EA 4 plots/36 tiles/12 active | Implemented | `progression.rules.editions` |
| Preserve legacy purchases through migration; reversible capacity reconciliation | Implemented | `slots` migration (purchased tiers only), "Let X rest" settle flow, no creature lost |
| **Capacity is a ceiling on awake earners**: surplus awake friends stay owned, visible and animated but produce no dew and deepen no bond/gift/celebration bond until inside usable slots or chosen awake | Implemented (trial + generic Player rule; Continuation 18 directive) | `earningIds`, `passiveRatePerMinute`, `PocketWorld.ledger.tick`, `gardenTick`, `journalTick`, `noteMoment`, `noteFriendMeeting`, `celebrationGuests` |
| **Habitat blueprint discovery** when every unique tile of the theme is owned | Implemented (trial; once, idempotent, persisted, Journal + toast + milestones). Full nine-tile theme requires all nine bound reward definitions: the working content binds 6 Forest + 3 Park rewards today (18 authored themes × 9 logical tiles is the full-base target); the rule requires all nine when defined | `blueprintThemes`, `applyBlueprintDiscovery`, `Player.checkBlueprints`, Journal blueprints section |
| **Actual rendered-scene snapshot memories** (manual always; auto opt-in only on real rendered moments; bounded, protected favourites/manual, lazy thumbnails; removing image keeps text) | Implemented (trial) | `PocketWorld.captureSceneSnapshot` (live canvas → opaque JPEG ≤560 px ≤150 kB), `SnapshotRecord`, `addSnapshot`, `removeSnapshot`, `takeSnapshot`, Settings → Automatic snapshots, Journal album UI |
| **Honest offline textual memories** from the simulated reconciliation only (real span, dew granted, earning friends only; never a fake image) | Implemented (trial) | `applyOffline`, `Player.noteOffline`, `main.ts catchUp` writes balance + memory durably together |
| **Desktop Companion presentation preset** on the same WorldState/Player/save (close follow camera on one earning friend, calm chrome name card, Full garden return) | Implemented (trial UI + generic Player/world presentation option) | `SaveState.presentation`, `Player.setPresentation` via `setSetting`, `PocketWorld.setPresentation`, overlay `.pb-companion` |
| **Durable celebration timing and recovery** (persisted `activeCelebration`, busy across reload, once-only effect resume, self-clears on time, rollback/refusal never leaves busy or plays effect) | Implemented (trial) | `SaveState.activeCelebration`, `normalizeActiveCelebration`, `celebrate`, `celebrateTick` |
| **Persistent bounded friendship state** (pair records persisted, maxPairs 256 trial / hard 512, deterministic pruning, bonds ≤512, counters ≤8192) | Implemented (trial) | `applyFriendMeeting`, `pruneFriendPairs`, `boundJournalState`, `normalizeJournalState` |
| **Duplicate achievement-ID validation** (duplicate/unsafe achievement IDs, duplicate levels, non-ascending levels, unknown bond levels rejected; profile throws, Player fails closed) | Implemented | `validateJournalRules`, `loadTrialProfile`, `GamePlayer` constructor |
| **Safe retirement and migration of legacy gacha / colour reroll** (trial shop no new legacy egg/capsule/colour offers or purchases; owned incubating eggs still hatch, creatures/colours/`recolored`/Stardust/receipts preserved; shipping keeps legacy behaviour) | Implemented (trial) | `profile.legacy`, `legacyAcquisitionRetired`, `GamePlayerOptions.retireLegacy`, `buyNow`, shop view, `eggAvailable`, `colorRerollAvailable` |
| **Studio / desktop interface parity** for trial features | Implemented (`createFakeApi(content,{trial:true})` runs the real `GamePlayer` over an in-memory trial save; `?trial=gacha` preview) | `src/desktop/player/fakeTrialApi.ts`, `fakeApi.ts`, `playerApiFor` |
| Personalities for all seven body forms, individual taste | Candidates | `personalities` in the trial profile, `src/core/personality.ts` |
| Friendships between friends, Journal lines, companions | Candidates | `journal.friendship`, `applyFriendMeeting` |
| Player-hosted celebrations (optional Experience Economy), existing assets only | Candidates (7 trial prices) | `celebrations`, `src/core/celebrations.ts` |
| Generous Economy ~30-day full-base completion | Evidence, runtime-parity model v3 | [R03_PARITY_CONTINUATION18.md](SIMULATION/R03_PARITY_CONTINUATION18.md) (see remaining decisions) |

## Discrepancies still open (all in `BACKLOG.md`)

- BL-0027: blueprint discovery is implemented and tested, including the nine-unique-tile rule on a test theme with nine bound rewards. The working content binds only 6 Forest and 3 Park reward definitions, so a full nine-tile theme cannot be completed in the trial yet; binding the remaining tiles is a content/art-approval dependency. Blueprint rewards/art and whether a blueprint grants anything beyond discovery remain Human decisions.
- BL-0028: snapshot album, honest offline text memories and the Companion preset are implemented in the trial; auto snapshots are opt-in only. Human scope/privacy/art review of the presentation and wording remains pending; nothing is uploaded.
- BL-0029: resolved for the trial per the Continuation 18 directive — the earning cap is the approved capacity ceiling; surplus awake friends never generate income or bonds. Final live policy confirmation remains part of balance approval.
- BL-0030: celebrations use existing effects only; richer festival props/lights/music need owner assets, and the seven trial prices and durations are unvalidated trial examples (R03 now models optional experience spending as a provisional archetype).
- BL-0031: legacy Meadow/Gilded eggs, capsule sales and colour reroll are retired in the trial profile with owned value preserved; Studio preview with `?trial=gacha` mirrors the trial Player. Activating any of this in the shipping runtime still requires a Human-approved live catalog, prices and wording.
- BL-0032: personality, friendship, celebration, visit, memory, blueprint and Companion wording is agent-written candidate text awaiting owner review.
- BL-0026: runtime-parity simulator v3 delivered; final expansion fees, offline efficiency/cap, experience prices and player-policy assumptions remain Human decisions (see R03_PARITY_CONTINUATION18.md).
