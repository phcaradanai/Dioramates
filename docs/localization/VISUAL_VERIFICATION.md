# Thai + English Visual Verification (Real Electron)

Status: **rendered evidence complete for this pass; human visual/linguistic acceptance pending — nothing is approved.**
The screenshots and machine-readable checks below come from the actual built Electron runtime, not from DOM-only mocks or
static HTML previews of the app. They prove layout, font loading, reactive copy and preservation of state; they do not
replace Product Owner/human visual review or the native Thai linguistic review tracked in
[THAI_REVIEW.md](THAI_REVIEW.md).

## How to reproduce

```powershell
npm run build
node tools/evidence/localization-e2e.mjs
```

The script (`tools/evidence/localization-e2e.mjs`) launches the shipped `dist/` through Playwright's `_electron` driver
with an isolated Low-integrity temporary profile and the harness-only `--no-sandbox` switch. The shipped app keeps its
normal sandbox; a Low-integrity profile is required for Electron on this restricted workspace. Nothing touches the real
player profile, `approved/` or the working content.

Evidence written by the final run:

- [result.json](../../reports/production/localization/result.json) — **136/136 checks passed, 58 screenshots,
  0 renderer console/page errors**. It contains the full check list, per-screen geometry/font/tooltip/text captures,
  observations (first launch, switch, relaunch, input, DPI) and the explicit limits.
- [screenshots/](../../reports/production/localization/screenshots/) — 58 PNGs at native pixels.
- [font-evaluation/](../../reports/production/localization/font-evaluation/) — Noto Sans Thai vs IBM Plex Sans Thai
  specimen and `eval.json`.

The fixture is a seeded isolated **trial** profile (`--trial=gacha`): five friends across five families (Sprig/Clover/
Pebble/Ember/Mist), 18,000 dew, three incubator slots and one owned unplaced “Forest Clearing” tile so the placement
hint can be exercised. It is demo data, not balance/approval evidence. No network is used for fonts, catalogs or the
app; the bundled Noto face is loaded from `dist/fonts/`.

## What was rendered

Each locale captures the same journey; `restored-th-*` are re-captured after quitting and relaunching the app with the
saved Thai preference. `en-dpi125-*` / `th-dpi125-*` come from a separate launch with
`--force-device-scale-factor=1.25`.

| Surface / requirement | English evidence | Thai evidence |
|---|---|---|
| Standard 640×600 home, live resource HUD, dock, camera rail | `en-standard-home.png` | `th-standard-home.png` |
| Settings default Graphics tab (status strip, presets, quality, Adaptive On/Off) | `en-settings-graphics.png` | `th-settings-graphics.png` |
| Settings Window tab (sizes, Sound/Click-through/Always-on-top/Automatic snapshots toggles) | `en-settings-window.png` | `th-settings-window.png` |
| Settings Language tab (native endonyms ภาษาไทย / English, note) | `en-settings-language.png` | `th-settings-language.png` |
| Collection critters, progress, filters, friends grid top | `en-collection-critters.png` | `th-collection-critters.png` |
| Collection friends grid scrolled into view (cards, names, wrapped subtitles, localized bond chip) | `en-collection-friends.png` | `th-collection-friends.png` |
| Creature profile hero (name, family/variant, rarity, state, actions) | `en-creature-profile.png` | `th-creature-profile.png`, `th-creature-profile-thai-name.png` |
| Creature profile scrolled: bond progress, personality/quirk/talent, shared memories/dialogue lines | `en-creature-profile-details.png` | `th-creature-profile-details.png` |
| Habitat collection (plots, awake spots, owned tiles, tabs) | `en-habitat-collection.png` | `th-habitat-collection.png` |
| Placement hint / contextual tooltip over the world (markers remain interactive) | `en-tooltip-placement-hint.png` | `th-tooltip-placement-hint.png` |
| Wishes / wishing interface (machine tabs, blurb, collection preview, odds disclosure, CTAs) | `en-wishes.png` | `th-wishes.png` |
| Garden-visit notification toast while on Home | `en-notification-toast.png` | `th-notification-toast.png` |
| Mini 480×460 idle home with the 8-button trial dock | `en-mini-idle.png` | `th-mini-idle.png` |
| Mini 480×460 Settings (default Graphics; Adaptive On/Off must be fully visible; trial dock) | `en-mini-settings.png` | `th-mini-settings.png` |
| Max 960×720 expanded world (side-panel layout, wider backdrop) | `en-max-home.png` | `th-max-home.png` |
| Max 960×720 Collection side panel with cards | `en-max-collection.png` | `th-max-collection.png` |
| Companion compact presentation (calm chrome, follow card, dew line, seed button) | `en-companion-idle.png` | `th-companion-idle.png` |
| 125% device scale: Standard home and Settings → Language | `en-dpi125-standard-home.png` | `th-dpi125-standard-home.png`, `th-dpi125-settings-language.png` |
| Thai text entry in the real rename input (before commit) | — | `th-thai-name-input.png` |
| First launch on a Thai system, fresh profile (`--lang=th-TH`): Thai onboarding card + dock | — | `th-first-launch-onboarding.png` |
| Relaunch restoring saved Thai preference and the Thai pet name | — | `restored-th-*.png` (15 recaptures) |

The `restored-th-*` set repeats the journey above from the persisted Thai profile; it is deliberately kept as separate
evidence that the restored session renders every surface identically, not merged into the `th-*` first-pass shots.

## Checks proven on the final run

### First launch, native names, reactive switch and persistence

- Fresh profile, no saved language, English system: `html lang="en-US"`; dock is English (`Home/Eggs/Collection/Habitat/
  Shop/Settings`; trial adds `Wishes/Journal`). English remains the source and was not restyled.
- Fresh profile with `--lang=th-TH` (simulating a Thai system locale on first launch): `html lang="th-TH"`, Noto Thai
  font reports loaded, Thai onboarding card (`โลกใบน้อยตรงมุมจอของคุณ`, `เริ่มต้นด้วยไข่ฟรีหนึ่งฟอง`) and Thai dock;
  see `th-first-launch-onboarding.png`.
- Settings → Language exposes exactly two `role="radio"` options with native endonyms: `ภาษาไทย` (`th-TH`, checked while
  Thai) and `English` (`en-US`). Roving keyboard focus lands on the selected chip after a switch (verified by the UI
  engineer's probe on the same final UI code; the lead E2E clicks the real controls).
- Clicking ภาษาไทย updates immediately, with the Settings Language tab still open: `html lang="th-TH"`, Thai dock
  (`บ้าน / ไข่ / ขอพร / คอลเลกชัน / ถิ่นอาศัย / บันทึก / ร้านค้า / ตั้งค่า`), Thai sheet title/subtitle/tabs/note, and
  the bundled Thai face loaded. The observation was captured during the open-session switch.
- **Same world, no reset:** before/after the switch the `world`, `ledger`, `weather` and `player` references are
  identical (`Object.is`), dew is exactly equal (`18023 → 18023`), and the five creature names are unchanged. No save
  rewrite or progress reset occurs on a language change.
- Preference lives in shell settings: `settings.json` had `language: "th-TH"` after the switch; the gameplay save
  remains a normal v4 save. After quitting and relaunching the same profile, the app restores Thai, keeps all five
  friends and the progress, and shows `เจ้าตัวน้อย` as the renamed friend's name. Switching back to English in the
  restored session is immediate and the Thai pet name stays verbatim.

### Thai text entry

- Opened Collection → Sprig → rename (pencil) in the real `<input>`, selected existing text, injected `เจ้าตัวน้อย`
  through `page.keyboard.insertText` (Unicode input path), observed the typed value, pressed Enter. The profile heading,
  roster entry, toast path and saved `save.json` all hold `เจ้าตัวน้อย`; after switching language and relaunching the
  name is preserved, not translated or decomposed. See `th-thai-name-input.png`, `th-creature-profile-thai-name.png`.
- Boundary: this exercises the real Chromium text-input + commit + persistence path with Unicode injection. A physical
  Thai keyboard/IME composition session (candidate window, key sequences across the OS IME) was **not** driven in this
  environment; the input is a plain native text field under `lang="th-TH"`, so no custom composition handling is
  needed, but hardware/OS-IME confirmation remains a human check.

### Language-aware copy and attributes

- Thai run: no raw catalog keys or `{param}` placeholders in visible UI text; no `U+FFFD`/`□` replacement boxes in
  measured surfaces. Every measured Thai surface reports `document.fonts.check('600 14px "Dioramates Thai"') === true`
  and the loaded `Dioramates Thai` face. English does not require the Thai face (it is only used by the Thai-scoped
  overrides).
- Tooltips / accessible names: the Thai run collects all visible `[title]`/`[aria-label]` values on Home, Settings
  Graphics, Collection, Wishes and Mini idle. Every such attribute is Thai-localized or a canonical/brand name; the
  check requires **zero English-only Latin attribute strings** outside `Dioramates`. The English run keeps its original
  English titles/aria. Native OS `title` popups are drawn by the platform and are not part of the page screenshot; the
  visible in-app contextual guidance is captured as the placement hint (`*-tooltip-placement-hint.png`), and native
  title/aria text is verified from the running DOM.
- Toast: triggering the real `dew_shower` garden visit on Home produces a visible localized floating toast in both
  locales (English: `Dew shower — Dewdrops sparkle all around. +20 dew`; Thai: `สายหยาดน้ำค้าง: หยาดน้ำค้างวิบวับ… +20
  หยาดน้ำค้าง`). See `*-notification-toast.png`. The English and Thai screenshots both show the floating toast after
  the CSS regression fix below.
- Thai naming and dialogue lines come from the real catalogs: profile details show Thai bond state/progress, personality
  traits, quirks, talent and shared memory lines with the interpolated name (`Sprig … — วันนี้ 17:39`), wrapped without
  clipping; see `th-creature-profile-details.png`.
- Multi-guest celebration lines: the UI path used here renders single-guest toasts; two-/three-/four-guest structured
  journal lines and event payloads are covered by `tests/journalMessages.test.ts` (English parity + Thai `Pip กับ Fern`,
  `Pip, Fern และ Bramble`, mixed/Thai pet names preserved) and `tests/dialogue.test.ts`/`tests/localization.test.ts`
  engine tests. A live multi-guest celebration screenshot is not claimed.
- Rarity chips in Wishes history and Habitat rows were caught during the UI engineer's integration probe (they still
  read content labels instead of `rarityLabel(rarity)`), fixed in `itemRow` and re-probed in Thai with Thai rarity
  names. The lead's screenshots cover the Wishes main screen; the final runtime includes that fix.

### Layout, fonts and wrapping (both locales, programmatic)

The measurements below are from `result.json`; the screenshots were reviewed against them at full resolution.

- **No document scrollbars/overflow** at Standard, Mini, Max, Companion or 125% DPI for any measured state; sheets fit
  inside the viewport and clear the resource pill and the dock.
- **No unexpected clipped visible text** in either locale. The checker walks every visible text node, excludes
  off-viewport/below-scroll/closed-`<details>`/screen-reader-only layers, and records single-line ellipsis labels
  separately instead of treating them as failures. English and Thai both pass with zero unexpected clips.
- **Bundled font only:** `Dioramates Thai` is a locally bundled `@font-face` (data is served from `dist/fonts/`,
  `url('/fonts/NotoSansThai-Variable.ttf')`); no network/CDN is used. Thai run reports font loaded in every measured
  surface; English run has `thaiFontLoaded: false` on the idle home, as expected for its unchanged Latin stack.
- **Standard 640×600:** both locales show four text-only Settings tabs in one row, status strip above tabs, defaults
  visible, sheet with vertical scroll only (`scrollWidth === clientWidth === 504`), no horizontal scrollbar. Thai
  Graphics has Adaptive On/Off visible (`bottom 500.3 < sheet bottom 520`); English matches its previous geometry.
- **Mini 480×460:** English unchanged: 4 tabs × 85×40, 4 presets × 44 high, Adaptive On/Off bottom 380.8 < sheet bottom
  384. Thai Graphics: Adaptive On/Off **bottom 380.7 < sheet bottom 384**, fully inside the sheet after reclaiming 8px
  of header/tab margins for Thai Mini only. Window tab Thai: sheet `scrollWidth === clientWidth === 384` at Mini and
  `504 === 504` at Standard, zero horizontal overflow; all four toggles inside the sheet. The English layout/geometry
  above is unchanged by localization CSS.
- **Dock:** all 8 trial labels stay on one line at Standard and Mini (`บ้าน ไข่ ขอพร คอลเลกชัน ถิ่นอาศัย บันทึก ร้านค้า
  ตั้งค่า`); no dock button or label exceeds the dock or viewport; buttons remain ≥40px high. At last measurement all
  label heights are within the single-line bound (the checker fails `label height > 24px`). Production shipping
  profiles show 6 buttons.
- **Placement hint (Thai):** explicit width `min(512px, 100% - 128px)`, top `52px`, box at `(64, 52)` size `512×81`;
  overlaps with resource pills, camera rail, camera separator and dock are `[]`. Both actions (`แสดงช่องทั้งหมด`,
  `ยกเลิก`) are single-line 30px-high buttons; the sentence wraps at the natural spaces, no clipping. Screenshot:
  `th-tooltip-placement-hint.png`. English hint keeps its original base CSS; its screenshot is preserved for comparison
  (the pre-existing English hint geometry was not restyled in this localization pass).
- **Collection friends (Standard):** `en-collection-friends.png` keeps its original compact ellipsis; Thai
  `th-collection-friends.png` no longer clips: `Curlet —` / `+5.0/นาที`, `Pipkin —` / `พักผ่อนอยู่`, `Puddlim —` /
  `พักผ่อนอยู่`, `Cinderpuff —` / `พักผ่อนอยู่` wrap at the template separator, each half unbroken, cards equal height.
  The check requires every visible Thai friend subtitle to use `overflow: visible`, `text-overflow: clip`, and no
  overflow beyond its box (`scrollWidth <= clientWidth`, `scrollHeight <= clientHeight`). At Max all friend subtitles
  fit on one line. Native-look card labels (`Original Cinderpuff` → `Cinderpuff ต้นตำรับ`) wrap naturally; see
  `th-collection-critters.png` / the Max card grid.
- **125% display scaling:** launching with `--force-device-scale-factor=1.25` gives `devicePixelRatio = 1.25`, CSS
  viewport `640×604` at the Standard preset. Both Thai and English render crisply with no overflow; screenshot pixels
  are `800×755`. Thai font is loaded and the Settings Language tab fits (`scrollWidth === clientWidth === 514`).
  Only 100% and this 125% launch were exercised; other DPI values and multi-monitor/OS text scaling were not.
- **No renderer errors:** zero console `error` entries and zero `pageerror`s across the entire English → Thai → quit →
  relaunch → English → quit → 125% DPI → fresh Thai first-launch journey.

## Issues found by this real-render pass and resolved before handoff

| Finding (seen on real Electron) | Root cause | Fix / final evidence |
|---|---|---|
| Thai dock `คอลเลกชัน` / `ถิ่นอาศัย` wrapped onto two lines at Standard | Thai override allowed label wrapping inside narrow dock buttons | `localization.css`: Thai dock labels `nowrap`, 11.5px, no word-breaking; final shots show all 8 labels one line at Standard/Mini |
| Floating notification toast was invisible on Home | Old `ui.css` rule `:has(.pb-dock [aria-pressed='true']) > .pb-toast { display:none }` matched the new Home button's pressed state (Home is pressed when no panel is open) | `ui.css`: exclude `[data-dock='home']` from that selector; verified floating `dew_shower` toast on Home in both locales (`*-notification-toast.png`) |
| Thai Mini Graphics: Adaptive On/Off row sat ~4.7px below the sheet edge (388.7 vs 384) | Taller Thai headings/line boxes added ~8px above | `localization.css`: only for Thai + Mini Settings, reclaim 8px from header and tab margins; measured bottom 380.7 < sheet 384, English unchanged 380.8 < 384 |
| Thai Window tab had a horizontal scrollbar and the checked toggle knob protruded | Legacy `left:19px` combined with toybox `translateX(18px)` drew the knob outside the 46px track and inflated row scroll width; long Thai labels had to fit a non-shrinking row | `localization.css`: reset checked knob to `left:3px`, `overflow:hidden` on the Thai toggle only, shrinkable `.pb-grow`; final sheet `scrollWidth === clientWidth` at Standard and Mini, all toggles inside the sheet; `th-settings-window.png` |
| Thai placement hint overlapped the resource HUD and action buttons stacked vertically | Base hint is anchored at `left:50%` with auto width (half-window shrink-to-fit), and its action row could wrap inside that narrow pill | `localization.css`: explicit centred width below HUD, clear of rail/dock; nowrap actions with 30px height; E2E asserts geometry/overlaps/buttons; `th-tooltip-placement-hint.png` |
| Thai friend-card subtitles were ellipsized on every resting friend (`Pipkin — พักผ่…`, `Cinderpuff · Resti…` in English was pre-existing) and broke mid-word/unit when simply wrapped | `nowrap + ellipsis` English card rule inherited; plain wrapping packed partial Thai words or split `+5.0/` from `นาที` | `index.ts` (Thai only): render the translated subtitle as `pb-card-sub-lead` + `pb-card-sub-state` halves around the template's own space; `localization.css`: Thai cards wrap (`overflow-wrap: break-word`), names may wrap, each half `nowrap`; E2E requires zero overflow/clip on all visible Thai subtitles; English DOM/CSS path unchanged; `th-collection-friends.png` |
| Thai multi-guest celebration lines showed `Pip and Fern` (English “and”) inside Thai sentences | `{names}` was pre-joined by English `joinNames()` before being persisted/emitted | `src/core/journal.ts` + `src/world/player.ts` emit raw `names: string[]`; `src/i18n/content.ts` `localizeMessageParams`/`joinLocalizedNames`; `viewModel.ts`/`content.sayMessage` use it; English parity and Thai `กับ`/`และ` tests in `tests/journalMessages.test.ts`; updated `CONTENT_CATALOGS.md`/glossary/review |
| Thai friend cards could show English `Just met` bond chip | Legacy `CreatureEntry.bond` label only; roster lacked localized key resolved from journal/BondView | `index.ts` resolves bond chip/aria/Companion line from `BondView.levelKey` or `CreatureEntry.bond.levelKey`; content-engineer added additive `bond.levelId`/`levelKey`; final Thai cards show `เพิ่งรู้จัก` and `เพื่อน` (`th-collection-friends.png`, `th-max-collection.png`) |
| Rarity chip in Wishes history / Habitat rows showed English `Common`/`Rare` in Thai | `itemRow()` still read legacy `rarities[rarity].label` | `index.ts itemRow`: `rarityLabel(rarity)`; UI engineer's final probe shows Thai history/exchange rows with `หายาก`/`ทั่วไป`; fixed before the final build |

## Font evaluation (Noto Sans Thai vs IBM Plex Sans Thai)

The comparison was rendered in real Electron/Chromium from offline data-URL fonts with identical catalog copy, sizes and
cozy surfaces; both faces loaded (`document.fonts.status === "loaded"`; Noto variable 100–900; IBM Plex 400/600/700)
and both columns render all Thai text, stacked vowels/tone marks, Latin mixed runs, digits and symbols without tofu or
clipping. See [specimen-noto-vs-ibm-plex.png](../../reports/production/localization/font-evaluation/specimen-noto-vs-ibm-plex.png)
and [eval.json](../../reports/production/localization/font-evaluation/eval.json) for input SHA-256s, sizes and measured
line counts.

- **Noto Sans Thai** (humanist, softly rounded terminals, even rhythm) sits naturally with the ivory/peach toybox
  chrome and covers chip/body/semi-bold/heavy heading weights in one 218,652 B variable file.
- **IBM Plex Sans Thai** (static 400/600/700, 349,040 B total; OFL) is crisp and professional but its more geometric,
  squared, technical construction reads more corporate/utilitarian beside the illustrated surfaces; matching the app's
  weight range costs ≈+130 KB across three files.
- **Decision:** bundle Noto Sans Thai only (`public/fonts/NotoSansThai-Variable.ttf` + `OFL-NotoSansThai.txt`); IBM Plex
  was evaluation-only under ignored `reports/tmp/font-eval/`, is not imported, not in `dist/`, and adds no runtime
  dependency. Both are SIL OFL. This is a typography/engineering decision pending human visual acceptance, not art
  approval.

## Not verified by this pass / honest limits

- **Human Thai linguistic quality and human visual acceptance are pending.** Automated parity, font loading and
  screenshots are not approval; see [THAI_REVIEW.md](THAI_REVIEW.md) §7.
- **Physical Thai IME/keyboard composition** was not driven; only Unicode insertion into the real input is automated
  (above). No Thai text is baked into Canvas/Three.js textures — all current player-facing text is DOM/OS native.
- **Native OS tooltip popups** (`title`) cannot be captured by a page screenshot; their localized text and aria labels
  are verified from the DOM. The in-app placement hint is the visible contextual-guidance screenshot. The English base
  hint's pre-existing geometry (top-centre over the HUD at Standard) was deliberately not restyled in this pass; only
  Thai got the new hint layout. If a future pass restyles the English hint too, re-capture both sets.
- **Only 100% and 125% device scaling**, one machine/GPU and one display were exercised. Other DPI values, multi-monitor
  mixes and OS text-size settings are not claimed.
- **No live multi-guest celebration screenshot**, **no Thai snapshot create/remove journey**, and **no full Thai
  reveal/gacha draw-to-history journey in the lead E2E**. Those paths are covered by automated tests plus the UI
  engineer's broader Thai trial sweep (all 14 panel dumps, reveal/hatch copy, history/exchange rows). The lead E2E
  does cover the Wishes main screen, creature profile/dialogue metadata, gameplay event toast, language switch,
  rename/relaunch and all listed sizes.
- **Packaged installer/exe not rebuilt in this pass.** Evidence is the development Electron runtime against the built
  `dist/` with the production content and catalogs. No public push or release/approval claim is made.
- `--no-sandbox` is used only by the Playwright harness because of the restricted workspace's Low-integrity staging;
  the normal runtime sandbox is unchanged.
