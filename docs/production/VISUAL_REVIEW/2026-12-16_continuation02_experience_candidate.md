# Visual review — Continuation 02 player experience candidate

Date: 2026-12-16/17 (Asia/Bangkok) · Workstream A implementation by `ui-experience`; integrated and captured by lead · Status: **candidate for human review, not approved**

## Scope

Second R07 slice after the first dock/contrast/recovery polish. Work is confined to existing player UI (`src/desktop/player/{index.ts,viewModel.ts,ui.css}`) plus pure model tests; **no new art, models, textures, economy values or content approvals**. Three approved native creatures in the evidence fixture are real registered variants shown in the existing world; the interior world composition/framing is unchanged and remains BL-0021.

## V0–V5 assessment (proposed framework)

| Experience | Before (first slice capture) | After candidate | Honest level |
|---|---|---|---|
| Settings | V2 clean but a long technical scroll; status/control density high at 460 and compact | V3 cohesive: live calm status strip, Graphics / Frame rate / Window segmented tabs with roving keyboard focus, primary graphics controls above fold, explanatory prose behind on-demand folds, danger zone separated | V3 emerging; not V4 until accessibility/contrast scan and owner visual acceptance; 460 viewport still scrolls to reach Adaptive/Restore and 260×240 wraps the fourth preset chip below the first scroll fold |
| Shop | V2 functional with repeated five-rarity odds per row and awkward `N more` beside disabled price | V3: seven authored sections, one collapsed Rarity odds disclosure per odds-bearing section, opening it shows a proportion bar + named percentages, single disabled price pill with gentle `A little more dew — N to go.`, inline success feedback, full incubator rows become calm Locked pills | V3; long catalogue still scrolls; no new bespoke item illustrations |
| Habitat | V2 raw `tile:slot` codes and repeated rows | V3: Tiles / Decorations / Looks tabs with counts, authored tile groups collapsed with status summaries, expanded rows show `Column N · Row M` and real Pick up actions; built-in decoration looks grouped by authored name with friendly place names and labelled selects; warm empty Decorations state | V3; expanding Pick up/variant controls is intentionally one disclosure click; place names are humanised from slot ids until authored names exist |
| Collection | V2 functional but technical “genetic looks” wording and long list | V3 wording `Looks found · D of T`, warm owned creature cards, intentional empty-style state, no raw variant ids | V3 modest refinement; long silhouette list still scroll-heavy |
| Onboarding | V2 clear but utilitarian copy | V3 warmer welcome (`A tiny world in your corner`) and friendlier step bodies with unchanged approved CTAs | V3 candidate; no new motion/art |
| Overall game feel | charming diorama, technical surrounding UI | More cohesive cozy surface hierarchy; purchase feedback appears inline; no theme pivot/illustration system yet | **V3 cohesive emerging; V4 premium release target NOT yet claimed** |

## Rationale

- Players open Settings to change a feeling (smoother, prettier, quieter), not to read a spec sheet. The stable effective-state strip answers “what is active now?” immediately; tabs group related decisions; explanations remain one intentional click away instead of dominating every visit.
- Shop now sells what you get first; probability detail is still available and exact, but no longer interrupts every row. Removing the simultaneous price + `N more` pair reduces arithmetic load. A purchase answers in the same place the player is looking with warm inline copy.
- Habitat management mirrors the player’s mental model — my tiles, my decorations, my looks — instead of internal storage keys. Grouping makes nine owned starters a three-row summary while preserving every real action on expansion.
- Collection now sounds like collecting, not genetics. Empty states use a soft emblem and invitation rather than a bare dash.

## Actual running-game evidence (final built runtime, final UI)

`node tools/evidence/r07b-experience.mjs` → **exit 0, 26/26 checks, 22 real Electron screenshots, 0 console/page errors**. Runtime: Electron 45.7.0 dev-on-`dist/`, `--no-sandbox`, isolated Low-integrity temp profiles; seeded fixture 50 dew + three approved native variants (CUR-001 Sprig, PIP-001 Clover, PUD-001 Pebble) with real passive accrual active. Evidence: [experience-evidence.json](../../reports/production/r07b-experience/experience-evidence.json), captures [visual/](../../reports/production/r07b-experience/visual).

### Before → after

| Improvement | Before (first slice) | After continuation 02 |
|---|---|---|
| Settings information architecture | [460 Settings before](../../reports/production/r07-player-polish/visual/13-panel-settings-460.png), [340 before](../../reports/production/r07-player-polish/visual/16-settings-340x320.png), [260 before](../../reports/production/r07-player-polish/visual/19-settings-260x240.png) | [460 Graphics](../../reports/production/r07b-experience/visual/11-settings-graphics-progressive-disclosure-460.png), [on-demand explanation](../../reports/production/r07b-experience/visual/12-settings-explanation-on-demand-460.png), [Frame rate](../../reports/production/r07b-experience/visual/13-settings-framerate-tab-460.png), [Window/fresh start](../../reports/production/r07b-experience/visual/14-settings-window-and-fresh-start-460.png), [340 Graphics](../../reports/production/r07b-experience/visual/15-settings-graphics-340x320.png), [restore inline feedback](../../reports/production/r07b-experience/visual/16-settings-restore-inline-feedback-340x320.png), [260×240 minimum](../../reports/production/r07b-experience/visual/18-settings-graphics-260x240.png), [640×600 large](../../reports/production/r07b-experience/visual/19-settings-graphics-640x600.png) |
| Shop scanning and feedback | [460 Shop before](../../reports/production/r07-player-polish/visual/11-panel-shop-460.png), [340 before](../../reports/production/r07-player-polish/visual/17-shop-340x320.png) | [calm sections + shortage copy](../../reports/production/r07b-experience/visual/02-shop-calm-sections-and-shortage-copy-460.png), [Rarity odds disclosure open](../../reports/production/r07b-experience/visual/03-shop-rarity-odds-disclosure-open-460.png), [live purchase inline feedback](../../reports/production/r07b-experience/visual/04-shop-live-purchase-inline-feedback-460.png), [340 Shop](../../reports/production/r07b-experience/visual/17-shop-340x320.png) |
| Habitat management | [460 Habitat before](../../reports/production/r07-player-polish/visual/12-panel-habitat-460.png) | [grouped Tiles collapsed](../../reports/production/r07b-experience/visual/05-habitat-tiles-grouped-and-calm-460.png), [expanded with real Pick up actions](../../reports/production/r07b-experience/visual/06-habitat-tiles-expanded-real-actions-460.png), [Looks grouped by authored name](../../reports/production/r07b-experience/visual/07-habitat-looks-grouped-by-name-460.png), [expanded friendly places/selects](../../reports/production/r07b-experience/visual/08-habitat-look-expanded-friendly-places-460.png), [Decorations empty state](../../reports/production/r07b-experience/visual/09-habitat-decorations-empty-state-460.png) |
| Collection | [460 Collection before](../../reports/production/r07-player-polish/visual/10-panel-collection-460.png) | [owned cards + friendly Looks found](../../reports/production/r07b-experience/visual/10-collection-owned-and-looks-found-460.png) |
| Onboarding and living garden | [first-slice hatching/name flow](../../reports/production/r07-player-polish/visual/03-incubating-460.png) | [seeded living garden](../../reports/production/r07b-experience/visual/01-living-garden-seeded-460.png), [warmer welcome](../../reports/production/r07b-experience/visual/21-onboarding-welcome-warmer-copy.png), [first egg step](../../reports/production/r07b-experience/visual/22-onboarding-first-egg-step.png), [garden after tour](../../reports/production/r07b-experience/visual/20-garden-after-tour-460.png) |

### Interaction / motion evidence actually exercised

- Real clicks: opened each dock panel, Shop Rarity odds expand/collapse, actual Meadow Egg purchase (40 dew, real transaction, points~54→~15 due live passive accrual, egg added, inline `Meadow Egg — yours.`, rows become Locked with `The incubator is full`), expanded a real tile group to reach Pick up actions, expanded a built-in look group to labelled selects, switched all three Settings tabs, changed graphics chip and verified focus stayed on `graphicsQuality=medium`, expanded/collapsed a Why fold, scrolled to/clicked Restore Defaults and verified inline `Graphics & performance restored to Balanced.` stays inside the sheet, resized to 340×320/260×240/640×600 and back, clicked fresh onboarding CTA and reached first-egg step. No synthetic DOM injection was used for these states.
- Captured feedback includes sound hook invocation on purchase (same warm tone path as first slice) and inline visible confirmation. **No video/GIF recording was produced**; evidence is interaction assertions plus stills. Continuous motion/creature charm beyond existing world runtime is unchanged and not claimed as a new animation feature.

## Measured layout facts

| Size | Settings sheet | Status → tabs → first preset | Result |
|---|---|---|---|
| 460×430 | x46 y42 w368 h328 bottom370, above 60px dock rim | status y80–105, tabs y113–147, first chip bottom202 | pill/tabs/presets/quality/selected notes visible; Adaptive heading at bottom edge followed by scroll for its controls/Restore |
| 340×320 | x8 y42 w324 h218 bottom260 | status y72–92, tabs y97–128, first chip bottom176 | all four preset chips fit first row; explanatory notes hidden; Restore reachable by scroll with inline feedback |
| 260×240 | x8 y42 w244 h138 bottom180 | status y72–89, tabs y94–123, first chip bottom171 | no document overflow; Eco/Balanced/Beautiful visible first row, Performance wraps to the next scroll line (small scroll needed); status/tabs stay visible |
| 640×600 | x116 y64 w408 h476 bottom540 | larger tabbed sheet | uses extra room; not a mobile-style stretched sheet |

Shop at 340×320 clears pill and fits; every new screen has zero page console errors. Tab counts read Tiles 9, Decorations 0, Looks 10 in the seeded fixture. Collection read `LOOKS FOUND · 3 OF 60` (CSS uppercase of friendly `Looks found`) and exposed no raw CUR/PIP/PUD codes.

## Remaining weaknesses / debt

- **Not V4 yet.** This is a stronger V3 system, not a signature premium experience. World art/framing, creature prominence and richer reward animation remain separate/human art-gated work.
- Settings at 460 still scrolls for full Adaptive/Restore visibility; the next iteration could reduce top spacing or make the status strip/selected note more compact. At 260 the fourth preset option requires a small vertical scroll. No clipping was observed, but measured first-row visibility is not all-options-at-once visibility.
- Many chips/buttons remain about 27–34px high; comfortable 40–44px touch targets, automated axe/contrast recheck on the new tabs/disabled pills/switches, screen-reader and blind playtest not yet done. Focus retention and ARIA roles were exercised by script and are unit-covered where pure.
- Shop is calmer but still a long seven-section catalogue with legacy provisional prices/odds (BL-0014/15/16). No new item artwork/icons were added; reward juice is copy/tone and inline placement.
- Habitat collapsed groups add one disclosure click before Pick up/variant edits; place names are humanised where authored slot names do not exist. Expanding all groups can still be long.
- Version line in Window shows `Dioramates 4` (player-view save version), which may read as an app build number to a player; clearer product version labelling remains BL-0019.
- No mobile/touch device or OS high-contrast forced-colors run; only desktop DPR1 sizes.

## Human approval status

**Pending / not self-approved.** No approved snapshots, golden images, `approved/` entries, content statuses or art/balance values were changed. Product Owner should review the screenshots and decide whether this V3 direction is accepted or what V4 polish to prioritize.
