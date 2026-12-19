# Authoritative World Expansion, Tile Placement & Monster Capacity — QA evidence

Date: 2026-12-19 (+07) · Task branch `fix/authoritative-world-capacity` · ADR 0076 · BL-0073–BL-0076 · Bible 08 authoritative section.

## 1. Verdict

**Technical correction implemented and verified on the built Electron desktop runtime.** Automated regression suite, localization gates, build and actual English/Thai Electron gameplay/UI checks pass. **Not a human art/Thai approval and not installer/release qualification**; those open items are recorded in BL-0075 and the backlog.

The binding Product Owner rule supersedes all older plot/slot/edition/purchased-capacity interpretations:

```ts
maxActiveMonsters = Math.floor(placedTileCount / 9) * 3
```

Only valid tiles **currently placed in unlocked land slots** count. Land ownership, tile inventory and Gacha ownership, active deployment and monster capacity are separate systems.

## 2. Audit performed before implementation

Inspected the current Game Bible (`bible/README.md`, chapters 01, 08, 16, relevant ADRs/decision register), the gameplay canon/ecosystem planning summary and R05 brief, localization glossary/standard and catalogs, content `collection.json`/`economy.json`, and the real implementations:

- world expansion/land/economy: `src/core/economy.ts`, `src/core/collection.ts`, `src/core/schema.ts`, `src/core/validate.ts`, `src/core/worldLayout.ts`, `src/core/land.ts` (new);
- capacity/monster deployment: `src/core/capacity.ts`, `src/world/player.ts` (`setActive`, hatch, Gacha creature grants, `reconcileCapacity`, income `earningIds`/`passiveRatePerMinute`), `src/world/world.ts` (`rebuildCreatures`, `applyPlayerScene`, passive tick), `src/desktop/player/fakeApi.ts`/`fakeTrialApi.ts`;
- tile inventory/placement: `TileInstance`, `placementCells`, `placeTile`, `pickUpTile`, `playerPlacements`, `gridTiles`, `mergeScene`, `acceptsPlayerScene`, existing object release and transaction receipts;
- Gacha/rewards: `grantGachaEntry`/`grantReward` and trial profile gacha config; tile rewards are unplaced inventory instances;
- save/recovery: `electron/save-store.cjs`, `save-schema.cjs`, `save-migrations.cjs`, `save-backup.cjs`, `src/core/economy.ts` `newSave`/`parseSave`/`ensureCollection`, `src/desktop/main.ts` boot snapshot/commit path;
- UI/i18n: `src/desktop/player/index.ts`, `viewModel.ts`, `src/core/playerApi.ts`, `src/i18n/content-keys.ts`, `content-validation.ts`, en-US/th-TH catalogs.

Conflicts found and corrected: old docs said complete 3×3 plots plus purchased awake spots/edition caps gate capacity; legacy shipping purchase raised creature allowance with no tiles; the trial allowed 36 placement tiles without land purchase and started with one awake spot; P0 still used `min(purchased, plots)` and refused removal that would lower capacity; no atomic replacement or recall warning; UI showed only plot/awake-spot copy on trial; Studio/Bible tables exposed purchased creature counts. Planning docs/localization glossary now carry explicit supersession notes; historical records were not silently erased.

### Skills actually loaded and used

Reading was direct from project files on 2026-12-19; usage is recorded in `content/skills.json` and the generated `bible/13-hybrid-pipeline-and-skills.md#skill-uses` block (`npm run skills:verify` passes):

| Skill | Actual use and evidence |
|---|---|
| `gamedev-game-testing` | Deterministic state/loop tests and breaking-failure coverage in `tests/authoritativeWorld.test.ts` (19 scenario tests), rewritten `tests/progressionContract.test.ts`, updated `tests/playerUiFake.test.ts`, `tests/bibleReconciliation*.test.ts`. Tests cover real state transitions, failure/rollback, save round-trip and the mandatory regression matrix. |
| `test-playable-web-games` | `tools/evidence/world-capacity-e2e.mjs` drives the built Electron UI/Player on isolated Low-integrity profiles; `world-capacity-thai-capture.mjs` switches the real Settings language control and captures Thai UI. Reports below. |
| `gamedev-verification` | Evidence-before-claims: inspected actual Electron state/screenshots/disk save rather than trusting build success; this report separates verified facts from NOT VERIFIED/human gates. |
| `iterate-until-verified` | Repeated implementation → gate → inspect failure → revise loop: fixed old tests encoding superseded rules; corrected evidence harness timing/expectation issues and re-ran until final Electron 36/36 + Thai 5/5 and repo gates passed. |

`pocket-biomes-techniques` was read while locating project skills but no technique record was changed because this is gameplay/state/UI correction, not a rendering/material/technique implementation. No third-party scripts were installed or run.

## 3. What changed (technical summary)

- **`src/core/capacity.ts`**: single authoritative formula (`maxActiveMonsters`, `capacityProgress`, `restOverflow`); no purchased/entitlement/edition/plot term. Defaults 9/3 are overridden by content `collection.habitatCapacity`.
- **`src/core/land.ts`** (new): content-derived ordered land-slot catalog + expansion tiers. A 6×6 world with 9-tile group yields the approved origins [0,0]→[3,0]→[0,3]→[3,3] in row-major block order; starter 3×3 first. Costs 350/800/1600 remain unchanged. Future grid/tier data extends slots and offers without habitat-count hardcode.
- **`src/world/player.ts`**: land purchase (`capacity:n`/`land:n`) changes only the purchased land tier; `slot:n` retired and never charged; inventory-only tile grants; place only into empty adjacent unlocked land with host validity; `replaceTile`/`replaceTileAt` atomic same-slot swap (tile → inventory, decorations released, old tile returned; host/commit failure restores both; no capacity dip/recall/fee); `pickUpTile`/`removeTile` keep connectivity/physical gate but allow capacity-lowering removal, return tile, immediately recall overflow; `removalImpact` preview; boot land reconciliation (priority to approved starters at origins, invalid/colliding legacy placements to inventory) then capacity reconciliation (roster-order recall); `capacityView` exposes distinct counters and localized guidance.
- **Save persistence**: unchanged envelope/schema/migrations (v5 envelope / payload v4); `collection.tier` means purchased land tier and is preserved/clamped; obsolete `collection.slots` kept in old saves but never consulted for capacity; backup via existing `snapshotSave` before writing a boot repair.
- **UI/i18n**: Habitat world-status card (six metrics + ICU guidance), Expand Land buttons in Habitat/Shop, full-land alert dialog (Expand Land / Replace Tile / Cancel), replacement target chooser, inventory Replace tile action, mandatory removal warning with before/after capacity and recall count, updated Collection/shop/toast copy, removed plot/awake-spot/star/slot-offer copy. English + Thai catalogs complete in `locales/*`; typed keys regenerated.
- **Docs/config**: Bible 08 authoritative section + land-expansion generated table, Bible 16 clarification, ADR 0076, Decision Register, planning canon/R05 supersession banners, glossary/standard notes, Backlog BL-0017/0045/0046 updated and BL-0073–0076 recorded, Studio catalog/Bible generator land-only facts. `bible-gen` emitted the corrected table; `npm run bible:sync` updated generated blocks.

## 4. Automated regression result

`npm run check` (exit 0): typecheck; content validate **0 errors / 72 warnings** (pre-existing spatial/provisional warnings and skill-use notices; no new content errors); format check; schemas check; Bible check; skills verify (65 registered); i18n check; Vitest **121 files / 1,482 tests passed**. `npm run build` exit 0.

`npm run i18n:check`: PASS — source en-US; 1,763 keys in 27 namespaces; required en-US + th-TH; **en-US 1,763/1,763 100%**, **th-TH 1,763/1,763 100%**, 20 English plural / 11 select messages, 3 Thai plural / 11 select; 601 literal keys, 1,162 ID/content-driven keys, 735 metadata refs (721 unique), **0 unused, 0 hardcoded UI hits**. Automated parity is not native human Thai approval.

`tests/authoritativeWorld.test.ts` (19 scenario tests) pins:
- mandatory matrix [unlocked, owned, placed → capacity] 9/9/9→3, 9/25/9→3, 12/25/9→3, 12/25/12→3, 18/25/17→3, 18/25/18→6, 27/50/26→6, 27/50/27→9; formula partial groups 0–8→0, 9–17→3, 18–26→6, 27–35→9, 36–44→12, 45–53→15, 54–62→18, continues to 90→30;
- starting player owns 9 unlocked/9 occupied starter slots, max 3; wake capped at 3; no `slot:` offers;
- actual trial Habitat Gacha draws at a full world add inventory tiles only — land tier/slots, placed count, active monsters and capacity unchanged;
- land purchase exact 350 Dew, unlocks 18 land slots only, no auto-placement/capacity/wake; out-of-order/owned/retired-slot transactions do not charge;
- direct placement into locked land or occupied land rejected without mutation; only empty unlocked adjacent slots offered;
- atomic replacement: same slot, occupied 18→18, old tile returns to inventory with identity/rarity, replacement ownership, no recall, no fee, one scene application; rejects self/unknown/placed replacement and host rejection; commit-hook failure restores both tiles; mixed themes/rarities count equally;
- remove eighteenth tile: 18→17 placed, capacity 6→3, active 6→3, recall three in roster order with progression/equipment kept, land remains 18 unlocked, tile returned unchanged; restore tile returns capacity to 6 without repurchase and recalled monsters wake;
- remove ninth tile: 9→8 placed capacity 3→0, all three recalled, income 0, restore + wake restores income; purchased land persists across removal;
- 17→18 and 26→27 thresholds in running Player; passive rate equals sum of active earning monsters and updates on recall/restore;
- legacy boot: 7 awake on 9 tiles → 3 awake/4 resting, nobody removed, idempotent reload; legacy tiers 1/2/3/99 map to preserved land 18/27/36/36 while obsolete 12 slots ignored; invalid legacy placements outside land/colliding return to inventory (starters at authored origins take priority), assets/rarity kept, overflow recalled, currency kept, second boot performs no repair;
- full purchase→Gacha→replace→remove→restore→restart round trip via `parseSave` preserves capacity counters, placed/unplaced identities, raw tile instances, creatures/progression/equipment and purchased tier.

Other updated tests: `progressionContract.test.ts` (superseded R05 document structural only; runtime formula authoritative), `collection-library.test.ts`, `player.test.ts`, `playerUiState.test.ts` (world status rows/guidance/expand label), `playerUiFake.test.ts`, `journalMessages.test.ts`, `contentLocalization.test.ts` (static domain reference count), `bibleReconciliation*.test.ts`, `r03Parity.test.ts` (historical simulator warning; runtime parity loop uses tile-only formula + approved land tiers). Superseded `tests/capacityP0.test.ts` and `tests/progressionPlayer.test.ts` were retired and replaced by the new coverage.

## 5. Actual gameplay evidence — built Electron

Report: [`reports/production/world-capacity/evidence.json`](../../../reports/production/world-capacity/evidence.json) — **passed true, 36/36 checks, 14 screenshots, 0 renderer console/page errors**, at 2026-12-19T07:02:48Z. Harness: [`tools/evidence/world-capacity-e2e.mjs`](../../../tools/evidence/world-capacity-e2e.mjs). Runtime: Electron built `dist/` desktop runtime from isolated Low-integrity temporary `PB_USER_DATA` profiles, `--no-sandbox` required for that staged dev profile, trial profile `--trial=gacha` for gacha acceptance. No real player profile was read or changed.

Fixture: fresh isolated new-save with rich trial Dew, six owned resting monsters and twelve extra owned unplaced Forest Pool copies (stand-ins for tiles obtained from earlier Gacha/events). The game itself seeded the nine approved starter tiles. Trial gameplay clicks drive Collection Wake, Habitat Replace/Place/Pick up dialogs, real spots and Shop/Habitat Expand Land; Gacha draws use the real Player `gacha.draw('habitat','forest')` transaction (wishes UI opened for history screenshot). In the final run 4 draws granted new tile instances, including `ti_2` Forest Clearing (common, meadow).

| Acceptance step | Observed actual result |
|---:|---|
| 1 | Fresh trial start: land tier 0, **9 unlocked / 9 occupied / 0 empty**, 9 approved starter cells, owned inventory copies available, active 0/0, **max active monsters 3**. Habitat World status showed Unlocked 9, Occupied 9, Empty 0, Available inventory tiles 12, Active monsters 0/3, Next monster capacity 6 and tile-derived guidance. |
| 2 | Woke three owned resting monsters through real Collection cards/buttons: **active 3/3, earning 3**, world agents 3, positive passive income. |
| 3 | Actual Habitat Gacha draws while world full: gained new owned tiles only. Owned tiles increased, available inventory increased; **unlocked land stayed 9, tier 0, occupied stayed 9, active stayed 3/3, max stayed 3**; no auto-placement/unlock. |
| 4 | Opened Replace Tile chooser for a Gacha tile. Chose a same-type authored starter. Old tile returned to inventory (`placed:null`, rarity preserved); Gacha tile occupied identical cell/level; owned instance count unchanged; occupied 9, max 3, active 3 unchanged; no recall; no land fee (points did not decrease). |
| 5 | Clicked Place on an inventory tile with world full: alert offered **Expand Land · 350 dew / Replace a tile / Cancel**. Chose Expand Land. Tier 1 purchased; **unlocked 18, occupied still 9, empty 9**, placed list still 9, owned count unchanged; max remained 3, active remained 3; real placement spots opened. Net whole-Dew delta in the UI snapshot was 349 because 350 was charged and 1 Dew passive income accrued during the click (exact-charge test in unit suite; two-decimal points not shown in snapshot). |
| 6 | Filled eight additional slots by clicking real unlocked adjacent placement spots. At **17 placed / 18 unlocked / 1 empty**, available inventory tiles 6 (visible in UI), Active monsters 3/3, Next monster capacity 6; UI guidance exactly **“Place 1 more tile to increase monster capacity to 6.”** Capacity remained 3. |
| 7 | Placed eighteenth tile: **18 occupied / 18 unlocked**, max active monsters rose **3→6**, active remained 3, earning 3, next capacity 9. Owned land tier stayed 1. |
| 8 | Woke three more through Collection UI: **active 6, max 6, earning 6**, world agents 6; rate/passive matched six monsters and was strictly greater than the earlier three-monster rate. |
| 9 | Clicked Pick up on a placed tile at 18/18. Warning dialog stated capacity lowers **6→3**, 3 active monsters return to collection and stop earning dew, recalled monsters keep all progress and purchased land stays unlocked. **Cancel left everything unchanged** (18 placed, max 6, active 6, agents 6). Reopened and confirmed: **17 occupied / 18 unlocked / 1 empty**, land tier still 1, capacity **6→3**, active/earning **6→3**, agents **6→3**, exactly `monster-4,monster-5,monster-6` recalled; roster still 6 with identity/name/rarity/skin/progression fields retained; recalled earning false/rate 0; rate fell from 30 to 15 and equaled passive rate; toast reported the recall and inventory return; tile returned to inventory with `placed:null`. UI showed Active 3/3, Next 6 and “Place 1 more tile…” again. |
| 10 | Placed the removed tile back by real UI spots with no land repurchase (tier stayed 1; points did not decrease for placement). Capacity automatically returned **to 6 at 18/18** while active was still 3; then woke recalled monsters through Collection UI to **active/earning 6/6, agents 6**, income matched passive rate. |
| 11 | Graceful quit persisted schema v5 `dioramates.save` save: land tier 1, all owned tile instances (fixture + Gacha = 23 owned at this final run; 18 placed/5 available inventory), six monsters kept, six active, currency 197,987. Relaunch repaired nothing (both boot repair markers null), restored **18 unlocked / 18 occupied / 0 empty / active 6/max 6 / next 9**, land tier 1. Every placed slot, inventory instance, raw tile definition/rarity, every monster identity/rarity/variant/active/earning/progression/equipment field matched pre-quit exactly. Balance was not reset/reduced (197,987→197,988 with passive accrual). |
| 12 | Shipping non-trial runtime boot over invalid legacy save: purchased **tier 3 preserved → 36 unlocked**, 9 valid placed starter tiles, 27 empty, capacity derived only from placed tiles = 3; all 11 owned tile instances kept; invalid outside-land and duplicate-slot placements returned to inventory with rarity kept; starter at authored origin retained; 7 awake monsters → **3 awake + 4 resting** in deterministic roster order, progression/name/rarity/skin kept; agents 3; one recoverable backup `save.pre-capacity-repair-*.json` preserved the pre-repair state (all 7 awake, both invalid placements present, tier 3) before the reconciled v5 save was written. |

Screenshots inspected by the agent (real Electron, Standard 640×600): start world status, Gacha history, Replace chooser/result, full-land choice dialog, 17/18 status with guidance, removal warning, post-removal recall, restored six-monster state, after-restart world status, shipping legacy reconciliation. See [`visual/`](../../../reports/production/world-capacity/visual/) and the `shots` list in `evidence.json`.

### Thai live-language visual check (technical, not native approval)

[`reports/production/world-capacity/thai-visual.json`](../../../reports/production/world-capacity/thai-visual.json) — **passed true, 5/5 checks, 0 console/page errors**, harness `tools/evidence/world-capacity-thai-capture.mjs`. Real Settings → Language switch changed `htmlLang` to `th-TH` reactively with bundled Thai font available (`document.fonts.check`, face `Dioramates Thai` loaded) and Thai dock labels. Habitat World status showed all six Thai labels/values and full Thai guidance; the full-land dialog showed Thai title/body and actions `ขยายที่ดิน · 350 หยาดน้ำค้าง / แทนที่แผ่นพื้น / ยกเลิก`. DOM overflow checks found zero horizontally overflowing elements in status card/dialog; screenshots `th-01-world-status-standard-640x600.png` and `th-02-full-land-choice-standard-640x600.png` were opened and visually inspected — Thai marks render, labels wrap cleanly, no clipping/tofu observed at this size. Human native Thai linguistic review and broader size/DPI visual acceptance remain required (BL-0075).

## 6. Not verified / unresolved (also in BACKLOG.md)

- **BL-0074** — Old pre-release evidence harnesses/artifacts that encode superseded mechanics (`tools/evidence/p0-capacity-e2e.mjs`, old trial progression e2e scripts, R03/R05 simulation configs/docs) were not rewritten wholesale; `r03Parity` runtime assertions were corrected and old state helpers remain labeled historical research only. They must not be cited as current capacity/land evidence. Retire/update them in a dedicated QA-tooling pass before release use.
- **BL-0075** — Human native Thai linguistic review and human visual acceptance of new world-status/dialog/warning/toast/Shop copy and layouts (English + Thai, all presets/DPI/localization states) are pending. Agent-authored Thai is provisional. No `approved/` snapshot or human approval was fabricated.
- **BL-0076** — Historical pre-release trial saves that spent Dew on the retired `slot:n` awake-spot trial offers keep their currency/creature progression as saved; those obsolete entitlements are ignored for capacity and not refunded/converted. This is an isolated candidate profile, not a shipped economy. If any such saves are ever promoted to players, Product Owner must decide an explicit versioned non-duplicating conversion/compensation policy before release.
- **Release QA** — This correction was verified on the built dev Electron runtime with isolated temp profiles. Production installer rebuild/install/upgrade/uninstall/recovery/signing tests were not rerun for this branch; existing release blockers (BL-0056–BL-0060 etc.) remain. No push/tag/publish/sign/approval/merge was performed.
