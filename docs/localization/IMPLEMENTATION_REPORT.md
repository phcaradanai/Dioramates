# DIORAMATES Localization — Implementation & Handoff Report

Date: 2026-12-18 (+07, Asia/Bangkok) · Branch: `feat/localization` · Base: local `main`
`e978a72babb22448b1d1c2feae5b7a8935bcc29c` · Primary worktree: `Dioramates/` (no separate worktree for the task).

Status: **implementation, catalogs, automated gates and real-render evidence are green for this pass; human Thai
linguistic review and human visual acceptance remain pending. Nothing is approved, merged to `main`, published or
repackaged.**

## 1. Outcome

DIORAMATES now ships as a bilingual desktop game: ภาษาไทย (`th-TH`) and English (`en-US`) are both first-class,
selectable at runtime and restored across relaunches, with future languages added by catalogs + locale configuration
rather than gameplay code.

- **Catalogs:** 26 English + 26 Thai JSON catalogs under [`locales/`](../../locales/), **1,527 keys per locale**,
  **100.00% coverage in both** (`en-US 1527/1527`, `th-TH 1527/1527`), identical key names and key order, real UTF-8
  Thai. 21 English plural / 10 select messages; Thai carries its required plural categories (3 plural / 10 select).
- **Coverage:** every player-facing surface found in the desktop runtime: HUD/resource pills, dock and panels, buttons,
  chips, tabs, empty/loading/error states, `title`/`aria-label` tooltips and names, toasts and inline feedback,
  onboarding, recovery gate, Wishes/gacha/reveal/history/exchange, collection/profile/dialogue/personality/quirk/bond,
  Habitat/tile/decoration/looks, Journal/achievements/memories/snapshots generated captions, Shop, Eggs/incubator,
  Settings (Graphics/Frame rate/Window/Language), Companion chrome, trial labels, Electron tray menu items and native
  startup/fatal dialogs, HUD rate formatting.
- **Content metadata:** 882 English content/domain strings across 11 domain catalogs, driven by explicit stable
  `nameKey`/`descriptionKey`/`titleKey` fields on content/rules; 595 content metadata references (581 unique) are
  validated. No translated display text is used as an identifier, save field, lookup key or branch condition.
- **Runtime switch:** English ⇄ Thai applies immediately — chrome, open sheet, in-flight toast thunks, reveal replay,
  onboarding, title/aria attributes and Companion copy refresh in place. It does **not** rebuild the world, reset
  progress, change camera state or write the gameplay save. The preference lives in shell settings (`language`).
- **Thai typography:** OFL **Noto Sans Thai variable** bundled locally (`public/fonts/`, one 218,652 B TTF + OFL; also
  in `dist/fonts/`); Thai-only overrides in `src/desktop/player/localization.css`; evaluated against IBM Plex Sans Thai
  in a real Electron specimen and chose Noto (IBM Plex not bundled). No network/CDN font or translation call.
- **Evidence:** real Electron lead E2E **136/136 checks, 58 screenshots, 0 renderer errors**; existing English r07b
  experience regression **32/32 checks, 26 screenshots, 0 errors** after the legitimate 3→4 Settings-tab expectation
  update; full `npm run check` green (115 test files / 1,342 tests at the final all-green run); bounded A/B shows same
  60 FPS and flat GPU/calls/triangles (see [PERFORMANCE.md](PERFORMANCE.md)).

## 2. Architecture

| Layer | Files | Responsibility |
|---|---|---|
| Engine | `src/i18n/core.ts`, `index.ts`, `locales.ts`, `catalogs.ts`, `keys.generated.ts` | Pure `LocalizationService`: fallback chain requested → same-language → `en-US` → locale-specific safe sentence; named `{param}` interpolation; ICU-lite plural/select (`one`/`other`, `=N`, `offset`, `#`, nesting); `Intl` number/percent/currency/date/time/list formatting; duration + resource formatters; bounded parsed-render caches; bounded/deduplicated diagnostics; never throws or returns raw keys. Locale config read from canonical `locales/locales.json`; Vite eager `import.meta.glob('../../locales/*/*.json')` bundles all catalogs offline synchronously; strict generated `TranslationKey` union. |
| Catalogs / policy | `locales/locales.json`, `locales/i18n.config.json`, `locales/en-US/**`, `locales/th-TH/**` | Canonical 26-file split (`ui-*`, `content-*`, domain `wish/dialogue/events/achievements/journal-content/shop`, `format/resource/shell`). Config declares required locales, dynamic key prefixes, identical-English policy and reviewed UI-scanner allowances. |
| Content pipeline | `src/i18n/content-keys.ts`, `content-validation.ts`, `content.ts`, `content/*.json`, `src/core/schema.ts`, `schemas/*.schema.json` | Stable key builders (node-safe); `validateContentLocalization` checks references/key shape/authored English parity and is wired into `i18n:check`; zod requires keys on families + economy and tolerates historical snapshots elsewhere while the mandatory validator enforces working content and every player-addressable object/variant; UI-facing `say`/`sayMessage`/`legacySnapshotCaptionMessage`. |
| Structured player data | `src/core/journal.ts`, `src/core/playerApi.ts`, `src/world/player.ts`, `src/desktop/player/fakeApi.ts` | Additive `LocalizedMessage { key, params? }` and stable view fields across journal entries, achievements, events/celebrations, offline memories, snapshots, bonds/companions, gacha history/choices/pools/machines, shop offers/locked reasons, capacity guidance, rewards/creatures/eggs/slots/inventory. Legacy English `text`/`label` remains byte-identical as fallback. Persisted refs are normalized fail-closed and bounded (key/params lengths; `string \| number \| readonly string[]`, lists ≤8 strings each ≤240 chars). Raw name lists (`{names}`) are joined at render time in the active language. |
| Dynamic dialogue foundation | `src/core/dialogue.ts` | Pure, language-independent `eligibleDialogue`/`selectDialogue`/`validateDialogueVariants` with weighted deterministic roll (default weight 1, explicit non-positive/non-finite fail-closed), seven condition dimensions (weather/season/mood/personality/habitat/relationship/timeOfDay), multi-value matching. No English sentences in core, no new gameplay wiring; existing moment/personality/friendship lines render from catalogs. |
| Desktop overlay | `src/desktop/player/index.ts`, `viewModel.ts`, `ui.css`, `localization.css` (plus existing `toybox.css`/`wishReveal.css`) | All copy through `t()`/formatters/structured refs; content labels from keys/IDs with legacy English fallback only. Language is its own fourth Settings tab `data-tab="language"` (text-only tabs so four fit Mini/340 while Graphics default/Adaptive visibility remains); native endonyms; roving focus; `setLocale` → `subscribeLocale` re-renders open surfaces, title/aria, dock, toast thunks and active reveal; persists through `desktop.saveSettings({language})`. |
| Electron host | `electron/i18n.cjs`, `electron/main.cjs`, `package.json`, `src/desktop/main.ts` | Shared-locale loader (`createShellI18n`) reading canonical `locales/locales.json` + `locales/<locale>/shell.json` from disk/dev or packaged extraResource; safe fallback. Tray menu/tooltips, language radio, window-size labels, habitat names, native dialogs, recovery gate and host toasts localized; `pb:settings` normalizes/persists `language`; first-launch locale resolved before paint; `<html lang/dir>` updates and preference is saved without touching gameplay save. `build.extraResources` ships `locales`. |
| Tooling | `tools/i18n-extract.ts`, `i18n-check.ts`, `i18n-report.ts`, `tools/evidence/localization-*.mjs` | Typed key extraction + unused-key check; comprehensive gate (locale config, duplicates, parity, identical-English policy, ICU/params, content refs, unused, missing, hardcoded UI heuristic, schema/dynamic imports); coverage/quality report; real Electron E2E, font evaluation, microbenchmark and A/B performance harness. |

## 3. Deliverables by area

### English + Thai catalogs and glossary/review

- `locales/en-US/**` and `locales/th-TH/**` — 26 catalogs each; UI copy 524 keys across 12 `ui-*` catalogs; shell page
  copy (`format`, `resource`, `shell`); content `/domain` keys (creatures, habitats, collection, economy, world, wish,
  dialogue, events, achievements, journal-content, shop). Thai mirrors keys/order file-for-file, UTF-8, NFC.
- `locales/locales.json` + `locales/i18n.config.json` — canonical locale registry and validation policy.
- [GLOSSARY.md](GLOSSARY.md) (v1.4) — bilingual terminology authority: rarity hierarchy, 18 habitats, 7 scenes, 60
  native looks + 8 Curlet colour looks, 60 skins, eggs/capsules/rewards, voice/typography/ICU rules, settings/companion/
  legend/emote terms, change log. [THAI_REVIEW.md](THAI_REVIEW.md) — scope, per-file counts, ICU/parameter handling,
  self-review defects fixed (e.g. stray Arabic-script and katakana characters caught by codepoint scans; reduced
  identical templates to 12 legitimate ones), review items and explicit sign-off boundary.
- Content key distribution: 595 metadata refs (581 unique), 1003 ID/content-driven keys, 524 literal keys. Key families
  and examples are in [LOCALIZATION_STANDARD.md](LOCALIZATION_STANDARD.md) §3 and [CONTENT_CATALOGS.md](CONTENT_CATALOGS.md).

### Desktop application (UI) — by ui-engineer, integrated by lead

- 12 `ui-*.json` catalogs (524 keys) + `viewModel.ts` localized pure helpers/formatting, content label resolution and
  stable-ID reward art; `index.ts` all panels, toasts, onboarding, reveal, Companion, recovery/legacy toasts; no
  hardcoded English player text remains in the scanner scope (0 hits).
- Language tab with native names, arrow/Home/End roving radio behavior, selection focus restoration and note
  “Changes apply right away — nothing in your garden is reset.”; text-only tabs preserved touch height (≥40px) and
  Mini/340 fit; Graphics remains the default and Adaptive On/Off remains in the Mini/Standard first view.
- Lead integration fixes on top of delivered UI: celebration list contract; toast-on-Home CSS; Thai hint layout;
  Thai friend-card subtitle wrapping; Thai card/bond/rarity probes. See §5.

### Content, trial data and dialogue foundation — by content-engineer

- Additive localization keys + zod schema (`LocalizationKey`, key fields; `schemas/` regenerated, 6 changed); old
  candidate snapshots still parse; mandatory validator catches missing keys on working content/addressable objects.
- English content/domain catalogs and structured view/event/message fields in `playerApi.ts`, `player.ts`, `journal.ts`,
  `fakeApi.ts`; `src/core/dialogue.ts` foundation; `src/i18n/content.ts` + `content-keys.ts` + `content-validation.ts`.
- New tests: `tests/contentLocalization.test.ts` (9), `tests/journalMessages.test.ts` (20, including lead's guest-list
  and UI-path assertions), `tests/dialogue.test.ts` (7); lead added `tests/dialogueLocalization.test.ts` (7).
- `docs/localization/CONTENT_CATALOGS.md` — catalog/key counts, metadata + enforcement, references, structured fields,
  captions, dialogue foundation/climate design, tests, known limits (legacy pre-localization entries render stored
  text; dev-only pre-change pre-joined string would render as stored; no released save format contained message refs).

### Thai localization — by thai-editor

- All 26 Thai catalogs (1,527 keys), glossary + Thai review records, terminology decisions (Wishes=ขอพร, wish
  ticket=ตั๋วขอพร, resource wish=คำขอพร, Dew=หยาดน้ำค้าง, Stardust=ฝุ่นดาว, Memory Album=อัลบั้มความทรงจำ, Collection=
  คอลเลกชัน, Habitat=ถิ่นอาศัย, dock=บ้าน ไข่ ขอพร คอลเลกชัน ถิ่นอาศัย บันทึก ร้านค้า ตั้งค่า, etc.).
- Self-review scans/fixes; shell preset template fixed to `{label} ({width} × {height})` matching the shell test
  without test relaxation; glossary/review updated for resolved `{names}` composition.
- No source/en-US/content/config/approved edits by the Thai editor.

### Lead work

- Core i18n engine/API/catalogs/keys tooling; locale config; `electron/i18n.cjs` + Electron host localization;
  `src/desktop/main.ts` + `localization.css`; `public/fonts/` Noto asset/license; ADR 0069; standard/visual/performance/
  implementation docs; AGENTS/Bible/backlog/status updates; content/render integration review; tests
  `localization` (27), `localizationTools` (13), `shellLocalization` (6), `dialogueLocalization` (7); all real-Electron
  evidence and performance/font evaluation.
- Read project technique workflow `.claude/skills/pocket-biomes-techniques/SKILL.md`: this pass adds no rendering,
  material, lighting, vegetation, animation, VFX or behaviour technique, so no Technique Library record is warranted;
  the typography/evaluation decision is recorded in ADR 0069 + [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md). No
  third-party specialist skill was invoked; the only added third-party files are OFL fonts (Noto bundled; IBM Plex
  evaluation-only under ignored scratch). No CUA/desktop input was needed; Electron was driven with the project's
  existing Playwright `_electron` harness.

## 4. Verification matrix

| Check | Result | Evidence |
|---|---|---|
| `npm run check` (typecheck, validate, format:check, schemas:check, bible:check, skills:verify, i18n:check, full vitest) | **exit 0** — 115 files / 1,342 tests; see final run below. `validate` 0 errors; format/schemas/Bible/skills up to date; `i18n:check` PASS 1,527/1,527 both, 0 unused, 0 hardcoded, 595 metadata refs. | Lead final run log / [coverage](../../reports/production/localization/COVERAGE.md); content-engineer independently ran twice green. |
| `npm run i18n:extract` / `npm run i18n:report` | 1,527 keys across 26 catalogs; generated union fresh; coverage JSON/MD written; exit 0. | [`coverage.json`](../../reports/production/localization/coverage.json), [COVERAGE.md](../../reports/production/localization/COVERAGE.md) |
| `npm run build` | `✓ built`; `dist/desktop-…js` 492,793 B raw / ~127.9 kB gzip; `dist/fonts/` contains Noto TTF + OFL; pre-existing large-chunk warning for `performanceRuntime` remains, no build error. | `dist/`, [PERFORMANCE.md](PERFORMANCE.md) |
| Real Electron localization E2E (`tools/evidence/localization-e2e.mjs`) | **136/136 checks, 58 screenshots, 0 renderer console/page errors** on final built runtime: English first launch, real UI switch to Thai, world/ledger/weather/player identity + equal points (18,023), persisted shell `language`, relaunch restore, Thai rename `เจ้าตัวน้อย`, back to English, 125% DPI both locales, fresh `--lang=th-TH` first launch. | [`result.json`](../../reports/production/localization/result.json), [screenshots/](../../reports/production/localization/screenshots/), [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md) |
| Existing English experience regression (`tools/evidence/r07b-experience.mjs`) | **exit 0, 32/32 checks, 26 captures, no errors/console errors.** Only script change: Settings tabs expectation 3→4 for the new dedicated Language tab (text-only, 85×40 each at Mini; English geometry/presets/Adaptive/why/focus/forced-colors/reveal/onboarding unchanged). | `reports/production/r07b-experience/experience-evidence.json` (refreshed), [r07b-run.log](../../reports/production/localization/r07b-run.log) |
| Engine tests | `localization` 27/27, `localizationTools` 13/13, `shellLocalization` 6/6, `dialogueLocalization` 7/7, `contentLocalization` 9/9, `dialogue` 7/7, `journalMessages` 20/20; full suite 1,342 pass. | `tests/` |
| Performance microbench + A/B | Engine cached hits sub-µs (static 229–303 ns; parameterized 388–411 ns; English plural 1.89 µs); language fan-out 0.2 µs; real Electron baseline vs localized **59.96 vs 59.95 FPS** median, GPU 3.96 vs 4.00 ms, calls/triangles flat; sub-ms frame-time rounds mixed, heap noisy (not a memory claim). Bundle +552,155 B `dist/` (+0.103%; +322,070 B JS +223,032 B font/license). | [PERFORMANCE.md](PERFORMANCE.md), [`performance.json`](../../reports/production/localization/performance.json), [`microbench.json`](../../reports/production/localization/microbench.json) |
| Thai face evaluation | Real Electron side-by-side Noto variable vs IBM Plex static on shipped copy/sizes/surfaces; all faces loaded; same line wraps; choose Noto; IBM Plex not bundled. | [specimen](../../reports/production/localization/font-evaluation/specimen-noto-vs-ibm-plex.png), [`eval.json`](../../reports/production/localization/font-evaluation/eval.json), [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md) |
| Docs/Bible/ADR | ADR 0069 (Accepted engineering; human Thai/visual pending); AGENTS permanent Localization section + status; Bible README/economy/UX/performance updates; ADR index synced; backlog/status/next-action records. | `bible/decisions/0069-localization-architecture.md`, `AGENTS.md`, `docs/production/*` |

## 5. Integration review: defects found and fixed during this pass

Bugs were found by active verification rather than assumed away; each was fixed and re-verified:

1. **`selectDialogue` ignored undocumented default weight** — missing `weight` mapped to `0`, so unconditional
   variants were never selected beside weighted ones. Reported by lead from a failing test; content-engineer fixed to
   default 1 while explicit 0/negative/non-finite stay disabled and fail closed; `tests/dialogue.test.ts` +
   `tests/dialogueLocalization.test.ts` cover it.
2. **`GachaHistoryView.nameKey` missing** — content-engineer added additive `nameKey?` and emitted it; names/reveals
   resolve from reward identity where present.
3. **Thai friend-card bond chip still English `Just met`** — UI engineer wired `BondView.levelKey`/journal bond and
   content-engineer added additive `CreatureEntry.bond.levelId/levelKey`; final Thai cards show `เพิ่งรู้จัก`/`เพื่อน`.
4. **Rarity chip in Wishes history/Habitat rows still English** — `itemRow` read legacy `rarities[rarity].label`;
   fixed to `rarityLabel(rarity)`; re-probed Thai history/exchange/habitat rows show Thai rarity names.
5. **Floating toast invisible on Home** — old `ui.css :has(.pb-dock [aria-pressed='true'])` hide rule now matched the
   new pressed Home button. Lead fixed selector to exclude `[data-dock='home']`; E2E confirms visible localized toast
   on Home in English and Thai.
6. **Thai dock labels wrapped** (`คอลเลกชัน`, `ถิ่นอาศัย`) — nowrap/sizing override; all eight trial labels stay on one
   line at Standard and Mini.
7. **Thai Mini Graphics Adaptive row clipped at sheet edge** — reclaimed 8px from Thai+Mini header/tabs margins only;
   measured bottom 380.7 < sheet 384 (English 380.8 < 384 unchanged).
8. **Thai Window tab horizontal scrollbar / protruding toggle knob** — reset checked knob left in Thai + clip toggle
   overflow + shrinkable row text; `scrollWidth === clientWidth` at Standard and Mini; toggles inside sheet.
9. **Thai placement hint overlapped resource HUD and stacked actions vertically** — explicit centred width below HUD,
   clear of camera rail/dock, nowrap one-line actions; automated overlap/height checks + screenshot.
10. **Thai friend-card subtitles ellipsized or split mid-word/unit** — two unbreakable halves at the translated
    separator + Thai wrap CSS; `Curlet —` / `+5.0/นาที`, `Pipkin —` / `พักผ่อนอยู่`; zero overflow/clip on visible Thai
    subtitles; English path untouched.
11. **Celebration `{names}` pre-joined with English “and” inside Thai** — raw string-list params + locale-aware
    `joinLocalizedNames`; English parity byte-for-byte; Thai `Pip กับ Fern` / `Pip, Fern และ Bramble`; normalization
    bounded/fail-closed; docs updated across CONTENT_CATALOGS/GLOSSARY/THAI_REVIEW.
12. **Legacy auto snapshot captions** — UI uses `captionMessage ?? legacySnapshotCaptionMessage(caption)`, so
    generated captions localize in Thai while user-typed captions stay untouched; structured refs normalized on save.

No tests were weakened. The only existing-test expectation updates are genuine feature contracts: `SETTINGS_TABS`
includes the new `language` tab; `tests/hybrid.test.ts` fixture stayed untouched after the schema was made tolerant;
`tests/journalMessages.test.ts` expects raw `names` arrays rather than a pre-joined string and routes rendering through
`localizeMessageParams`; `tests/shellLocalization.test.ts` needed no relaxation (Thai editor aligned the shell copy);
`tools/evidence/r07b-experience.mjs` expects 4 tabs instead of 3. Existing English copy, save fields, runtime ID format
and art direction were preserved; additive fields are optional and old/tampered refs degrade to stored English text.

## 6. Human-review boundary and residual items

Tracked as BL-0052–BL-0054 in [BACKLOG.md](../production/BACKLOG.md) and summarized here:

- **BL-0052 (P1, pending human action):** native Thai linguistic review of all 1,527 keys and human visual/art
  acceptance of the Thai screenshots/typography. `THAI_REVIEW.md` §7 lists reviewer focus items (taste choices such as
  `ขอพร`, `การันตี…ขึ้นไป`, `เพื่อนซี้/เพื่อนรู้ใจ`, poetic skin/tile names, vocative `เอ๊ย`, short form `แลกของซ้ำ`, etc.).
  No translations, fonts or screenshots are claimed as approved; `approved/` was not touched.
- **BL-0053 (P2, verification coverage):** physical Windows Thai keyboard/IME composition (Unicode insertion into the
  real input is verified, not OS candidate-window key sequences); screenshots of OS-drawn native tray menus, native
  title tooltip popups and fatal/startup dialogs in Thai (labels/parity covered by `electron/i18n.cjs` tests, loader
  support and the runtime tray checks, but these are OS chrome outside page screenshots); broader live Thai journeys for
  multi-guest celebrations and snapshot create/remove in the lead E2E (covered by message/UI unit tests + UI engineer's
  trial panels); DPI values beyond 100%/125%, second monitor and OS text scaling; full perf matrix/soak and packaged
  exe/portable verification (bounded medium/active A/B only; artifact not rebuilt).
- **BL-0054 (P3, visual consistency):** the English base placement hint keeps its pre-existing top-centre overlap with
  the resource pills at Standard because localization CSS is Thai-scoped; the Thai hint was fixed. Decide in a future UI
  pass whether to adopt the below-HUD layout for English too and re-capture.
- **Known technical limits documented, not hidden:** pre-localization journal entries without `message` refs render
  their stored English `text`; legacy generated snapshot captions are localized only for the three recognized shapes,
  user captions never; a dev-only pre-change structured message with an already-joined `names` string would render as
  stored (no released save format contained message refs); celebration guest names beyond 8 are not persisted as a
  structured list (bounded normalization drops the ref and falls back to English text; normal celebration guest counts
  are far below this); Thai text is DOM only today — any future baked Canvas/Three.js text needs the same face/shaping
  and locale layout evidence.

## 7. Repository hygiene / handoff

- Task branch: `feat/localization`, developed in the primary checkout from local `main` `e978a72b`; no push, no merge
  into `main`, no publication; `feat/localization` is the single task branch and `main` is untouched.
- Pre-existing untracked asset files were never modified or committed: four `assets/models_mesh/trees/tree_*_v1.glb`
  files and `assets/references/trees/Golden Ginkgo Tree in Miniature.png`.
- Temporary measurement worktree `../Dioramates-l10n-baseline` was created detached from `e978a72b` only for the A/B,
  is not part of the deliverable, and is removed with `git worktree remove` after measurement. Ignored scratch under
  `reports/tmp/` (including IBM Plex evaluation fonts, UI probe dumps) is not committed and not required at runtime.
- `docs/production/INTEGRATION-STATUS.md` records the task row and commit ids; `docs/production/NEXT_ACTION.md` states
  the next human/integration steps; `docs/production/BACKLOG.md` holds BL-0052–BL-0054.
- Evidence lives under `reports/production/localization/` (JSON, MD coverage, 58 PNGs, font-evaluation specimen,
  refreshed English r07b run log/evidence). Reports state automated checks, not approval.

## 8. Handoff commit record

Source, docs and evidence are committed on `feat/localization` in **`3801802fda4dba568a01ef50ee8fb6bd202464e1`**
(`feat(localization): add Thai and English localization across the game`), with a handoff-record follow-up commit
containing the updated [INTEGRATION-STATUS.md](../consolidation/INTEGRATION-STATUS.md) row as branch `HEAD`
(`git log --oneline main..feat/localization` shows both). The task branch is intentionally **not integrated into
`main`** at handoff: human Thai/visual review and owner acceptance of the feature remain the next gate. No push, no
publication, no release repackaging.
