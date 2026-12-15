# Packaged-app playtest results

## MVP 2 — Content & Collection

`npm run e2e:playtest` drove the packaged `0.1.0-mvp2` Electron payload at its native 460×430 size. It used disposable saves, no dev server, and real player controls. For the paid incubation and offline income, the driver changed only timestamps while the app was closed. The separate full-capacity fixture pre-seeded ownership; all roster, decoration and travel interactions in it used player input.

| Acceptance | Observed |
|---|---|
| Fresh save | Nine Forest tiles, three active slots, free egg hatched, and a named creature began earning Dewdrops. Paid egg bought and hatched. |
| Shop and progression | Exact five-tier odds visible before purchase. Earned Dewdrops bought 18/6, 27/9 and 36/12 without placing tiles, plus Habitat and Style Capsules. |
| Independent copies | Two copies of one skin equipped on separate Curlets; one was unequipped and exchanged. Two identical decorations occupied different compatible slots. |
| Layout and persistence | The same owned tile was placed, picked up and moved. The v3 save restored its instance ID/location, currency, equipped skin, roster, capacity and settings. A corrupt save was kept as a backup. |
| Maximum fixture | 36 resolved tiles, 12 live creatures, 37th tile and 13th creature blocked; the available roster slot could be reassigned. A native click sent Curlet from Forest `corner` into Park `park_2_3` on a five-cell route. World, selected roster and both decorations survived relaunch. |
| Native active Eco performance | Six samples: 29.9 median FPS against a 22.5 FPS floor (75% of the 30 FPS target); frame P95 readings 7.1–12.4 ms. GPU timing was unavailable. One workstation, one tier, not a hardware compatibility claim. |

17/17 packaged checks passed, with no renderer crashes, page exceptions or console errors. Typecheck, data/schema/Bible/skill verification, and 112 focused Vitest cases passed. The previously reported `hybridPhysics` failure from absent source assets remains out of scope (BL-009).

`npm run dist -- --publish never` produced `release/PocketBiomes-0.1.0-mvp2-x64.exe` (360,695,717 bytes, unsigned). The standalone portable executable also opened fresh packaged onboarding in a separate profile ([launch screenshot](collection-playtest/portable-launch.png)). SHA-256: `dc7f273a0dc3778443f78cafe444c968ef2cc37da884e4cb826944ae30ed2fd1`.

Evidence: [machine record](collection-playtest/summary.json), [duplicate reward](collection-playtest/16-style-duplicate-reward.png), [equipment](collection-playtest/17-owned-style-and-active-roster.png), [Forest to Park](collection-playtest/24-forest-to-park.png), [36 tile world](collection-playtest/25-max-world.png). Native images were opened to check that the inventory controls fit and that the full world rendered at desktop size. The native dock/watermark and simultaneous offline toast can still overlap; no control was blocked.

Art inputs: the local `tile-art.webp`, `mon-skins.webp` and `mon-concepts.webp` copies informed tile composition, readable faces and distinct motifs. Existing extracts of local videos 9/12 informed the capacity/number update, 13 informed reward hierarchy (not purchases), and 18/28 informed the anticipation/reveal sequence. No reference artwork was imported into the game. Forest uses the existing provisional art; Park and eight Curlet coats are usable provisional looks. Sixteen habitats, six bodies and 52 styles remain planned. No production meshes were created or modified; no Blender or skill scripts were needed for this pass.

## MVP 1 — original packaged playtest

**Build under test (real packaged desktop app, no dev server, no debug menus):**

- `release/win-unpacked/Pocket Biomes.exe` — 250,777,088 bytes (239.1 MiB)
- Portable installer `release/PocketBiomes-0.1.0-mvp1-x64.exe` — 360,645,726 bytes (343.9 MiB)
- Version `0.1.0-mvp1`, `app.isPackaged = true`, content loaded from `process.resourcesPath/content`, page served on the `pb://app/` protocol, window 460×430.
- This build includes two rounds of `ui.css` changes: the lead's onboarding-card centering + `:empty` fixes, and the flourish click-interception fix found during this playtest (see Defects).

**Driver:** `npm run e2e:playtest` (script `tools/e2e-playtest.mjs`, Playwright `_electron` with `executablePath` pointed at the packaged exe). Every save is a fresh temp dir (`PB_USER_DATA` env override; the app redirects `userData` there before first read). All interactions are real DOM clicks/waits; live-state assertions use the page's own `window.pb` handle; only two `app.evaluate` calls touch non-DOM APIs (save path + perf metrics). No debug menus were used anywhere.

## Commands and exit codes

| Command | Exit | Notes |
|---|---|---|
| `npm install -D playwright-core` | 0 | playwright-core 1.66.0, devDependency only; no browser download |
| `npm run dist` | 0 | ~256 s. Benign builder output: no code signing; asar disabled by this repo's build config; one EPERM rename retry fell back to copy+delete |
| `npm run e2e:playtest` (run 1) | 1 | 8/15 — every failure was a bug in the test script, not the product (details below); no game code changed because of them |
| `npm run e2e:playtest` (run 2) | 0 | **15/15 PASS**, ~232 s, fresh save, packaged exe |
| `npm run e2e:playtest` (lead's rerun, after their CSS fixes + rebuild) | 1 | 10/15 — step 07 click timeout, cascading 08–11. **Root cause was NOT the lead's CSS**; it exposed a real pre-existing product defect (rare-hatch flourish overlay intercepts clicks), fixed during this playtest (see Defects) |
| `npm run dist` (after flourish fix) | 0 | ~219 s, same benign builder notes |
| `npm run e2e:playtest` (final run, post-fix) | 0 | **15/15 PASS**, ~231 s — numbers below |

Run-1 failures, all script-side, all fixed in `tools/e2e-playtest.mjs` only:

1. `const shot = await shot(...)` name shadowing (TDZ) in step 01.
2. closePanel asserted the sheet's `h3` was gone — the sheet keeps its content after close and only sets `display:none`; assert computed style + dock `aria-pressed` instead.
3. Shop toast copy is "Meadow Egg — yours." (renderShop), not the Eggs panel's "…is incubating"; filter on the right text.
4. Offline-grant expectation assumed the joyless pill rate; the grant honestly uses the live mood multiplier (see notes below). Range relaxed to mood/sleep bounds.
5. Electron 45 metrics use `percentCPUUsage`, kilobyte `MemoryInfo` fields, and reports the renderer as process type `Tab` (not `Renderer`/`GB` byte names).

## Lead's rerun failure — diagnosis

Step 07 failed on `hello.click()` ("Say hello", ~30 s timeout), then 08–11 cascaded: the full-screen reveal overlay (`inset:0`) stayed open and intercepted every later dock/sheet click. The Playwright call log (reproduced on the packaged exe):

```
locator.click: Timeout …
  - element is visible, enabled and stable
  - <div class="pb-hatchcard pb-card-surface flourish">…</div> intercepts pointer events
```

`document.elementFromPoint()` at the button's center returned the `.pb-hatchcard.flourish` div, not the button. Cause: the rare+ flourish shine (`#pb-ui .pb-hatchcard.flourish::after`, `position:absolute; inset:0`, painted above the card's children) had no `pointer-events:none`, so it ate every click aimed at "Say hello". The rule predates the lead's diff — their run simply rolled a rare+ (flourish) creature #2, which earlier runs did not. The lead's two CSS fixes are verified good in the packaged build: the onboarding card is fully inside the viewport and horizontally centered (DOM-measured), and the fresh-boot empty sheet is now `display:none`.

## Step results (final post-fix run — all PASS)

| # | Step | Result | Evidence |
|---|---|---|---|
| 01 | Launch packaged app on fresh temp userData | **PASS** — v0.1.0-mvp1, `isPackaged`, content from resources, window 460×430 | `01-launch.png` |
| 02 | Onboarding: welcome → free egg → incubator | **PASS** — cards "A tiny world in your corner" → "Your first egg" → "Shh… incubating"; incubator 1/1 | `02-onboarding-welcome.png`, `03-onboarding-first-egg.png`, `04-incubator-hatching.png` |
| 03 | Hatch the free egg (~20 s) → reveal → name | **PASS** — hatched at 24.0 s, reveal shown, named "Mossy", onboarding advances to "spend" | `05-egg-ready.png`, `06-hatch-reveal.png`, `07-creature-named.png` |
| 04 | Collection panel shows the discovery, closes cleanly | **PASS** — header "1/7 found"; dock button unpressed, sheet hidden after close | `08-collection.png` |
| 05 | Dew accrues live; offline progression via `lastSeen` | **PASS** — pill 0→1 dew at +10/min live; quit, `lastSeen` set 4 h back, relaunch grants **+1410 dew** (HUD toast says +1410; 8 h cap not hit) | `09-dew-accruing.png`, `10-offline-return.png` |
| 06 | Shop: buy second egg, no double-spend, incubator-full guard | **PASS** — cost 40, pill 1410→1370 (exact delta, no double charge); egg locked while incubator full | `11-shop.png`, `12-egg-bought.png` |
| 07 | Second egg hatches after its real 2.5 min incubation | **PASS** — hatched at 152.9 s, reveal → "Pip", 2 creatures, onboarding done, no repeat card | `13-egg2-ready.png`, `14-egg2-reveal.png` |
| 08 | Habitat: buy tile expansion, place via marker | **PASS** — "Path extension" bought (120 dew), placement marker 1/12 clicked, live world holds 1 player tile (`path_straight` at col 0, row −1) | `15-tile-bought.png`, `16-placement-markers.png`, `17-tile-placed.png` |
| 09 | Settings: sound toggle persists | **PASS** — Sound off in UI and in `save.json` (points 1281 dew at this point) | `18-settings.png`, `19-sound-toggled.png` |
| 10 | Quit → save.json is valid v2 | **PASS** — save v2 with 2 creatures, 1 placed tile, 1281 dew, sound false | `summary.json` |
| 11 | Relaunch same userData: full restore, no onboarding repeat | **PASS** — [Mossy, Pip], 1 tile, sound off, 1281 dew ≥ saved; no welcome card | `20-relaunch-restored.png` |
| 12 | Corrupt save.json: boots fresh, keeps backup, no crash | **PASS** — backup `save.corrupt-*.json` written; fresh welcome card; no error dialog | `21-corrupt-fresh-boot.png` |
| 13 | Perf smoke: 20 s idle sampling (main + per-process) | **PASS** — numbers below | `22-perf-idle.png` |
| — | Renderer crash check (`[pb] renderer gone` in main log) | **PASS** — none | |
| — | Renderer exceptions / console errors during entire flow | **PASS** — 0 page errors, 0 console errors | `summary.json` |

## Defects

Fixed during this playtest:

| Priority | Defect | Evidence | Fix |
|---|---|---|---|
| **P0** (fixed) | **Rare+ hatch reveal soft-locks mouse users.** `.pb-hatchcard.flourish::after` (the rare+ shine sweep, `position:absolute; inset:0`, painted above the card's children) intercepted all pointer events, so "Say hello" — and anything else on the hatchcard — was unclickable whenever the hatch earned a flourish (rarity ≥ rare, or first-of-kind ≥ uncommon). Keyboard Enter still worked (button is autofocused), but the full-screen reveal blocked the rest of the UI until dismissed. This is what failed the lead's rerun at step 07 and cascaded 08–11; it also makes the e2e flaky against random rarity rolls. | Playwright call log "…intercepts pointer events"; `elementFromPoint` probe on the packaged exe (before fix: hatchcard div, after forced-flourish fix: the button; forced-flourish click closes the reveal) | `src/desktop/player/ui.css`: `pointer-events: none` on `.pb-hatchcard.flourish::before` and `::after`. Minimal, decorative-only change; verified on the rebuilt packaged exe and by the green 15/15 rerun |

Resolved by the lead's `ui.css` changes (verified in the packaged build during this playtest):

| Priority | Defect | Status |
|---|---|---|
| P2 | Empty `.pb-sheet` visible at fresh boot (354×22 translucent box above the dock until the first panel open/close) | **Resolved** — lead's `:empty` rules; fresh-boot sheet now `display:none` (DOM-verified on the packaged exe) |
| P2 | Onboarding card clipped off the right edge | **Resolved** — lead's `transform: translate(-50%, -50%)` on `.pb-card`; card DOM-measured fully inside the 460×430 viewport and horizontally centered |

Negative probes (no defects): panels all close and reopen cleanly; no double-spend (single slot fill + exact-delta check); points never went negative; hatch button reachable and worked twice; onboarding never repeated after reload; corrupt save recovered with backup instead of crashing.

Notes (not defects):

- **Offline grant exceeds joyless math, honestly.** +1410 dew for 4 h at +10/min (joyless 1200): `catchUp()` uses `rateNow()` with the creature's live mood (joy ≈ 0.6–0.7 at boot → ×~1.17 multiplier), and the HUD toast agrees exactly. Correct behavior, documented here because the number looks surprising.
- **Idle memory is heavy at the default tier.** Renderer "Tab" ~574–615 MiB working set, GPU process ~1016 MiB, main ~131 MiB (after warmup). This corroborates the existing backlog item **BL-006 (P1, renderer/GPU memory above budget)** — not re-filed.
- The perf samples come from the corrupt-save recovery instance (empty fresh world), so they are a floor, not a worst case.

## Perf smoke (final run: 10 samples, 2 s apart, 20 s idle)

Electron 45 reports `MemoryInfo` in kilobytes and the renderer as process type `Tab`; converted to MiB.

- **Main process:** CPU 0.000–0.0x % per 2 s sample (avg ≈ 0.0 %, max 0.0 %); RSS ~131 MiB.
- **Renderer ("Tab"):** working set ~574 MiB (avg across samples 615 MiB), cumulative `percentCPUUsage` ≈ 1.44 % — Electron's cumulative average since process start (includes boot + the whole playtest before this step), not a pure idle sample.
- **GPU:** working set ~1016 MiB, cumulative cpu ≈ 1.55 % (same caveat).
- **Browser/Utility:** ~127 MiB / ~46 MiB WS, negligible CPU.

## Artifacts

- Screenshots `01`–`22`: `reports/mvp/playtest/01-launch.png` … `22-perf-idle.png` (460×430, taken by the final post-fix run).
- Machine-readable run record: `reports/mvp/playtest/summary.json` (per-step results, raw perf samples in KB under `rssKB`/`wsKB`/`privKB`, console/page error logs, save snapshots, userData path).
- Screenshots were **not visually inspected by the agent** (no image input); the lead should review them. All PASS judgments above come from DOM/state assertions, not from looking at images.

## Code touched (for the lead's review; all uncommitted)

- `src/desktop/player/ui.css`: `pointer-events: none` on the flourish `::before`/`::after` (the P0 fix above). The lead's two fixes in the same file are theirs, not listed here.
- `electron/main.cjs` (lines 21–25): `PB_USER_DATA` env override — if set, creates the dir and calls `app.setPath('userData', …)` before any userData access; unset in normal use, no behavior change in production. Sanctioned by the task context; it is how the test isolates saves. The tested exe contains this change.
- `tools/e2e-playtest.mjs` (new): the playtest driver described above.
- `package.json` / `package-lock.json`: `"e2e:playtest"` script and the `playwright-core` devDependency.
- `reports/mvp/playtest/*` and this file: run outputs.
