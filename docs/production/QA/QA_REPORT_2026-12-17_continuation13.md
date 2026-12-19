# QA — Continuation 13 (2026-12-17)

Verdict: **player-visible V4 accessibility polish landed for the real hatch reveal: named modal disclosure semantics, explicit keyboard focus destination on close, readable natural-language garnish instead of punctuation-only text, and forced-colors styling for the reward card/chip. Real Electron run exit0,33/33 checks,27 captures,0 console/page errors. Not V4-certified; axe/reader/blind playtest/human acceptance open.**

## Changes

- src/desktop/player/index.ts `showReveal`: sets role=dialog, aria-modal=true, aria-busy=true, aria-label='An egg is hatching' while the egg animates. On real reveal finish removes busy/label and associates aria-labelledby with visible creature h4 (`pb-hatch-name`) and aria-describedby with variant/first-look line (`pb-hatch-detail`). Focus moves to the real Say hello button. No decorative egg/shards are exposed as dialog text.
- closeReveal promoted to outer handler so Escape and button click share one close path: hides/clears reveal, removes all dialog ARIA attributes, refreshes onboarding card, then restores focus to captured opener only if it is a still-visible actionable element excluding body/documentElement; otherwise next visible enabled onboarding action, otherwise first enabled dock button. Avoids focus stranded on removed reveal button. Button click listener still works with assigned handler.
- viewModel.ts EMOTE_LINES punctuation-only `'!!'` replaced with `'oh! hello, hello!'` after real capture showed bare punctuation under variant. Existing cycle semantics preserved; playerUiState test asserts every friendly line contains a letter.
- ui.css forced-colors active: `.pb-hatchcard` and `.pb-chip` explicit Canvas/CanvasText,1px solid CanvasText border,no shadow,forced-color-adjust none; small/em CanvasText; decorative `.pb-hatchcard .pb-sparkles`, `.flourish::after`, `.pb-shards` display none. Enabled Say hello already follows general ButtonFace/ButtonText button rule. No normal-theme layout/color redesign beyond wording.
- tools/evidence/r07b-experience.mjs extends existing real seeded Electron flow: after buying Meadow Egg in Shop, polls real Player view until configured2.5min incubation completes, invokes actual Player hatch command, waits real reveal animation, inspects ARIA/focus, emulates Windows High Contrast and inspects computed hatch styles, sends Escape and asserts focus on dock, then existing fresh-profile onboarding checks.

## Actually observed final run (rebuilt dist desktop-CJt0-hJS.js)

- `node tools/evidence/r07b-experience.mjs` exit0 **passed=true,33/33 checks,27 real captures,errors[]/console[] empty**. First extended run failed because wait20s was shorter than real150s incubation; raised to180s max and reran on rebuilt final source. No timeout was bypassed and no save/time was mocked for hatch.
- Hatch result ready=true slot0 ok=true; real roster became4 creatures. Normal reveal: shown=true,role=dialog,modal=true,busy=false,labelledby='Pip',describedby e.g 'Toastie · first of its look' (rolled variant varied across runs), button='Say hello',focusInside=true,focusIsButton=true,visible heading equals label non-internal code.
- Forced-colors hatch: active=true; card/chip/button computed bg white rgb(255,255,255), color black rgb(0,0,0), border solid rgb(0,0,0), shadow none, forced-color-adjust none; dialog label remained linked. Sparkle element was absent on observed common hatch, so the CSS hiding rule for rare flourish sparkles was not exercised by a live rare pull; decorative shine/shard rules remain code-inspected, not claimed captured.
- Escape: reveal hidden and empty, role/labelledby removed, active element BUTTON inside dock with label Shop. Focus correctly left removed reveal action.
- Existing29 checks remained green: Shop sections/odds/real buy, Habitat grouping/actions, Collection friendly copy, Settings4 presets/Adaptive visible460,340/260 layouts,640 prose restoration, forced-colors settings/keyboard.
- Visual inspection of captures26/27: normal cream rounded reveal card with rarity chip, Pip, variant, friendly italic line, Say hello; High Contrast white card/black outlined chip+button and readable dark text. Agent inspection only, not human art acceptance.

## Gates / state

- Full `npm run check` exit0 **79files/939tests** (existing copy regression strengthened, no new test file/count). Typecheck+build exit0; bundled JS changed to desktop-CJt0-hJS.js71.64kB, performanceRuntime unchanged.
- Manifest after staging new captures: **7,117 excluded/generated5044**, SHA256 `3d90fda29a41d57c1abb08e98a3ff943b2648dbac527f796bf338db38107328e`; assets verify exit0 required1764/1764 optional5353/5353. All27 tracked r07b captures refreshed (existing25+new26,27).
- **Continuation11 portable artifact is now stale for exact embedded dist**: built desktop bundle changed; it remains prior verified artifact from9c4f2d72, not current. No new package/public push. Overall NOT release-ready. Still open BL0018: automated axe scan, real screen-reader/blind playtest, rare-flourish forced-colors capture, compact40–44 universal, human V4/art approval. BL0016/17 live wiring unchanged.
