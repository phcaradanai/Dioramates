# Visual review — Continuation 04 comfort & V4 polish addendum

Date: 2026-12-17 · Candidate pending human visual approval · Technical evidence only

## Changes evaluated in actual Electron

- Settings Graphics at460×430 now keeps **Adaptive Graphics On/Off fully visible** in the default viewport (measured bottom365.8 inside sheet bottom370; previously only the heading was visible). Deeper preset prose is hidden only on short windows and remains available at640×600; Frame rate/Window/Why folds keep all controls/explanations.
- Settings at260×240 compresses status/tab/preset spacing only at the minimum window: all four preset choices Eco/Balanced/Beautiful/Performance now fit one visible row (rightmost220.4 inside sheet right252; bottom≤180 viewport), alongside status and tabs. At340×320 all four fit comfortably.
- Roomier pointer targets on normal desktop widths≥380px: measured tabs34px high, all four presets34px, dock buttons34px, Shop/primary pill buttons34px CSS minimum, Habitat group summaries42px minimum. This is a real improvement over30–32px prior controls, but **still below the aspirational44px target**; below380px compact targets intentionally stay25–32px. Full touch ergonomics/forced-colors/axe audit remain open BL-0018.
- Window tab now shows a friendly product signature `Dioramates · cozy desktop garden` instead of the technical save-schema number `Dioramates 4`; no version identity removed from package/build metadata.
- Tactile reward feel from continuation03 remains: dew-pill gain/spend cue verified on real Shop purchase; soft CSS sparkle hooks exist for reward banners/discoveries/flourish hatches with reduced-motion hiding. Current reward-banner sparkles remain inert while paid capsules are approval-locked; not claimed as runtime-visible.

## Evidence

`node tools/evidence/r07b-experience.mjs` on final built continuation04 runtime: **exit0, 27/27 checks, 22 screenshots, 0 console/page errors**. Latest captures: [460 Graphics with Adaptive controls visible](../../reports/production/r07b-experience/visual/11-settings-graphics-progressive-disclosure-460.png), [460 Window friendly label](../../reports/production/r07b-experience/visual/14-settings-window-and-fresh-start-460.png), [340 Graphics](../../reports/production/r07b-experience/visual/15-settings-graphics-340x320.png), [260×240 all presets visible](../../reports/production/r07b-experience/visual/18-settings-graphics-260x240.png), [640×600](../../reports/production/r07b-experience/visual/19-settings-graphics-640x600.png), [Shop approved-only/locked copies](../../reports/production/r07b-experience/visual/02-shop-calm-sections-and-shortage-copy-460.png), [live purchase feedback](../../reports/production/r07b-experience/visual/04-shop-live-purchase-inline-feedback-460.png). Data: [experience-evidence.json](../../reports/production/r07b-experience/experience-evidence.json).

## Honest maturity

This is a stronger V3→V4 comfort step, **not a V4/Signature certification**. Visual identity still rests on the existing cozy diorama and typography; no new production art, branded app icon or bespoke illustration system was generated (owner art approval/gap remains). Remaining actionable polish: ≥40–44px targets on normal desktop without reducing first-view content, forced-colors/axe/screen-reader playtest, richer visible reward celebration when approved capsule rewards become saleable, and final human acceptance of framing/creature prominence.
