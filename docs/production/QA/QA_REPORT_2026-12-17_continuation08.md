# QA — Continuation 08 (2026-12-17)

Verdict: **normal-window primary Settings/dock targets raised to40px while keeping Adaptive On/Off fully visible at460×430; taller windows restore deeper prose. Real Electron29/29 checks pass. Still a V4 candidate, not certified; gacha Player wiring not advanced this round.**

## Changes measured

- ui.css normal desktop widths≥380px: dock buttons, Settings tabs, preset/quality/adaptive option buttons and primary `.pb-buy` buttons min-height40px (was34px); Habitat group summaries44px (was42); secondary row-action buttons36px (was32). Compact340/260 keep intentional dense controls; not claimed40px.
- Short windows max-height460 hide both preset note and inline selected-quality sentence, leaving status strip, all primary controls and the on-demand What changes with quality? disclosure. Section/status/tab gaps tightened modestly. At640×600 deeper selected-quality prose (90% sharpness…) and preset explanation return, asserted in evidence.
- Normal shell/dock geometry shifts dock top to376px height40 bottom416 inside viewport430; sheet bottom370 leaves6px clearance. Adaptive On/Off bottom367.7 inside sheet370 and viewport430.

## Verification actually run

- npm run build exit0. node tools/evidence/r07b-experience.mjs exit0 **29/29 checks,25 captures,0 console/page errors**. Updated assertions: measured all four preset buttons40px, all three tabs40px, all five dock buttons40px, both Adaptive buttons40px and inside sheet bottom;640×600 check now requires deeper prose restored. Earlier High Contrast/keyboard/responsive checks remain green.
- npm run check exit0 **77 files/920 tests**. No content/save/gacha/economy/approval changes. Evidence reports/production/r07b-experience refreshed; manifest refreshed: **7,112 excluded files/4.08GiB**, generated-evidence5,039, SHA-256 `37a615f6aee8281182c7bba15e3a2cda6c3894d30c63e8d218357f18baa179fa`; `npm run assets:verify` exit0 required1764/1764 optional5348/5348 present.
- Previous packaged artifact ca9a87ea…d29acf predates continuation06-08 dist and is not exact current; no new package/public push.

## Honest remaining gaps

40px applies to primary controls on normal desktop widths, not literal44px universal touch guidance and not compact340/260. No automated axe/contrast recomputation, full screen-reader/blind playtest, forced-colors coverage of reveal/hatch overlays or human V4/art acceptance. Gacha P1 Player draw/exchange/catalogs/grants/UI still unwired; engine+persisted state only. Overall NOT release-ready.