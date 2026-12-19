# QA — Continuation 07 (2026-12-17)

Verdict: **Windows High Contrast/forced-colors states and arrow-key selection for segmented settings controls implemented and verified in real Electron. V4 accessibility breadth improved; automated full-page axe/contrast audit, complete screen-reader playtest and human visual acceptance remain open. Gacha Player draw/exchange wiring was not advanced this round.**

## Changes

- src/desktop/player/ui.css: forced-colors layer gives Canvas/CanvasText surfaces explicit system borders, selected/pressed/tab/switch states Highlight with HighlightText, idle choices ButtonFace/ButtonText with visible outlines, disabled controls GrayText, and Highlight focus rings. No state relies only on soft shadow, tint or color. Existing normal-mode appearance untouched outside media query.
- src/desktop/player/index.ts options builder: segmented settings choice groups now support ArrowRight/ArrowLeft wrapping across enabled choices plus Home/End, moving focus and activating selection via normal handler; disabled choices skipped. Existing roving tabs/click focus preservation untouched.
- tools/evidence/r07b-experience.mjs adds forced-colors activation, computed style assertions, keyboard change Balanced→Beautiful with visible focus outline, Window tab capture and Shop disabled-state capture.

## Actually verified in real Electron

- `node tools/evidence/r07b-experience.mjs` on rebuilt runtime: **exit0, 29/29 checks,25 captures,0 console/page errors** (prior check set27 still green; +2 accessibility checks).
- Forced-colors media matched true. Measured selected preset and active tab: background rgb(55,0,110)/color rgb(255,255,255)/solid matching border/no shadow; unselected preset/idle tab: white/black/solid border; sheet/dock explicit solid borders; Window switch On same Highlight/HighlightText/no shadow. See screenshots23 Settings and25 Shop; Shop shows Locked states and disabled incubator button distinguishable with visible outlines.
- Keyboard probe focused Balanced preset, pressed ArrowRight: focus landed on Beautiful (`data-value=beautiful`, `data-control=performancePreset`) with computed outline-style solid. This is actual keyboard activation; it is not a full blind screen-reader playtest.
- `npm run check` exit0 **77 files / 920 tests passed**; typecheck etc green. `npm run build` exit0 updated desktop-BVhPqBh-/desktop CSS. Tests unchanged count because this slice is CSS/DOM behavior covered by real Electron evidence rather than new pure unit.
- Refreshed publishing/asset-manifest.json: **7,112 excluded files/4.08GiB**, generated-evidence5,039, SHA-256 `c97b9018110c8c4b314bf2315e0de315b9ec1d1d4108e2ed88b7e2b8935eaf3d`; `npm run assets:verify` exit0: required1764/1764 valid, optional5348/5348 present.
- No live gacha, save schema, price, odds, reward approval, art/economy values or real saves changed. Previous local packaged exe ca9a87ea…d29acf predates continuation06/07 builds; not repackaged this round, no exact-current-package claim.

## Remaining V4/accessibility debt

Still no installed/authorized automated axe scan, contrast recomputation across every translucent real-wallpaper composite, forced-colors coverage of reveal/hatch overlays, screen-reader announcement live playtest, or human visual approval. Normal-window primary targets measured34–42px still below aspirational40–44px everywhere; compact260/340 intentionally dense. Reward sparkles for locked capsules remain inert. BL-0018 stays In progress/not V4-certified.
