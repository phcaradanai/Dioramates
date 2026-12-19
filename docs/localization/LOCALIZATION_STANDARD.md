# DIORAMATES Localization Standard

Status: **engineering standard, active** (2026-12-18). Applies to every player-facing surface and every future content
addition. Thai copy and rendered typography remain subject to human linguistic and visual review; automated coverage is
not approval. Architecture decision: [ADR 0069](../../bible/decisions/0069-localization-architecture.md).

Engineers, artists, writers and agents must follow this document together with
[AGENTS.md](../../AGENTS.md). Where this document and an approved Game Bible standard disagree about content meaning,
the Bible wins; propose a candidate rather than silently reinterpreting it.

## 1. Supported languages and the product rule

The game ships with:

| Locale id | Endonym | Role |
|---|---|---|
| `th-TH` | ภาษาไทย | Required full translation |
| `en-US` | English | Source catalog, default fallback, English player experience |

**Mandatory rule for every feature and content item:** every new player-facing feature and content item must include
complete Thai and English localization before it is considered finished. Hardcoded player-facing text is prohibited
unless explicitly approved and documented. This applies equally to UI copy, aria-labels/tooltips, content names and
descriptions, gacha/shop text, dialogue and emotional lines, event notifications, achievements, tray menus, native
dialogs, error/recovery messages and diagnostics shown to players.

Developer-only logs, telemetry, selftest reports, test fixtures and internal error strings may remain English; they
must never be presented as player copy.

## 2. Architecture at a glance

```
locales/locales.json              canonical supported locales (native name, Intl tag, direction)
locales/i18n.config.json          validation policy only: required locales, dynamic prefixes, allowlists
locales/en-US/*.json              English catalogs, split by feature/domain
locales/th-TH/*.json              Thai catalogs, identical file + key structure

src/i18n/core.ts                  pure LocalizationService: fallback, ICU, formatting, cache, diagnostics
src/i18n/catalogs.ts              Vite eager glob → bundled message tables per locale (no async/network)
src/i18n/locales.ts               typed helpers over locales/locales.json + first-launch detection
src/i18n/index.ts                 app singleton + typed t()/setLocale()/subscribeLocale()/format* exports
src/i18n/keys.generated.ts        generated TranslationKey union (npm run i18n:extract)
src/i18n/content-keys.ts          pure key builders from stable IDs (families, habitats, rewards, trial rules)
src/i18n/content-validation.ts    node-safe content/trial localization validator
src/i18n/content.ts               UI helpers say()/creatureName()/…, re-exports pure key builders
electron/i18n.cjs                 CJS shell loader for tray/native dialog `shell.*` messages
src/desktop/main.ts               first-launch locale, persistence, <html lang>, recovery-gate reactivity
src/desktop/player/index.ts       player overlay subscription + reactive copy refresh
src/desktop/player/viewModel.ts   pure copy/formatting helpers localized at call time
src/desktop/player/localization.css  bundled Thai font + Thai-only typography overrides
public/fonts/NotoSansThai-Variable.ttf  locally bundled OFL font (offline)
```

The engine is independent from rendering, physics and simulation. It has no DOM, Three.js, Electron or game imports;
`src/i18n/core.ts` can be exercised in plain Node. Shell and renderer share the same locale configuration and JSON
catalogs. The renderer bundles all catalogs synchronously at build time; the shell reads `shell.json` from disk (packaged
as an `extraResources` locale folder). No translation API, remote font, network request or runtime download exists.

### Runtime flow

1. Electron main resolves its shell locale from saved `settings.language` → system languages → `en-US`, builds the
   localized tray and dialogs, and reports shell settings to the renderer.
2. `src/desktop/main.ts` resolves the initial locale with `resolveInitialLocale(settings.language, navigator.languages)`
   before any copy is painted: Thai systems get `th-TH`; everything else falls back to `en-US`. It calls `setLocale`
   once before constructing/mounting the player overlay.
3. The player overlay reads copy through `t()`/`viewModel` helpers on each render; it never caches translated labels
   into gameplay objects. Content labels resolve from stable IDs/keys, with English view labels only as fallback for
   legacy data.
4. Changing the language in **Settings → Language** calls `setLocale(id)` only. `subscribeLocale` listeners run
   synchronously: `main.ts` updates `<html lang/dir>`, persists `language` in shell settings (`api.saveSettings` or the
   browser localStorage fallback), and re-renders the recovery gate if visible; the overlay rebuilds static chrome,
   open sheet, current card/reveal, tooltips/aria-labels and notifications from the new catalog. Electron main receives
   `pb:settings`, updates its own catalog and rebuilds the tray; the tray also offers the two native names.
5. Nothing in the world, renderer, physics, camera, save state or simulation is rebuilt on a language change. The
   language preference is not stored in the save; switching and relaunching preserve all progress.

The Language selector is a dedicated fourth Settings tab (`data-tab="language"`): native names **ภาษาไทย** and
**English** are always displayed as endonyms. It is not placed above the tabs because the verified Mini/Standard
Graphics fold keeps Adaptive Graphics On/Off visible; a new tab preserves that approved comfort property.

## 3. Catalogs, namespaces and keys

- One JSON object per file: **flat** dotted keys → message strings. No nested objects, arrays, comments or trailing
  commas. UTF-8 with real Thai text, NFC-normalised, no BOM, two-space indentation, LF.
- File = feature/domain namespace. Current namespaces (26):
  - UI: `ui-common`, `ui-navigation`, `ui-hud`, `ui-onboarding`, `ui-incubator`, `ui-collection`, `ui-journal`,
    `ui-shop`, `ui-wishes`, `ui-habitat`, `ui-reveal`, `ui-settings` (`ui.*` keys)
  - Content: `content-creatures`, `content-habitats`, `content-collection`, `content-economy`, `content-world`,
    `shop`, `wish`, `dialogue`, `events`, `achievements`, `journal-content`
  - Cross-cutting: `format`, `resource`, `shell`
- Do not create one enormous catalog. Put new copy in the matching feature/domain catalog; add a new small catalog only
  for a genuinely new domain (and tell the localization tooling owner; en-US file set drives required parity).
- Key shape: lowercase dot-separated semantic segments, e.g. `ui.settings.language`, `ui.inventory.title`,
  `creature.curlet.name`, `creature.curlet.description`, `habitat.forest.tile.forest_clearing.name`,
  `event.soft_rain.toast`, `achievement.first_hello.title`, `dialogue.personality.curlet.talent`. ID-derived segments may
  contain lowercase letters, digits, `_` or `-` (e.g. `shell.habitat.forest-glade.name`).
- **Never** use translated display text as a gameplay identifier, database key, save field, routing/branch condition,
  lookup key, CSS class or content ID. IDs, species/variant/slug/reward IDs, rarity keys, rule IDs and enums stay
  language-independent. UI branches on IDs and enums only.
- Preserve English wording that approved tests, scripts and review evidence assert. English is a real shipping
  experience, not a debug language.
- Brand/canonical identities (Dioramates, Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus, Noctule, Grubbin) are not
  renamed or translated as identifiers. In Thai sentences they may appear in Latin or established Thai forms per
  [GLOSSARY.md](GLOSSARY.md); the canonical ids never change. User-entered pet names, generated hatch names and
  snapshot captions are player/memory content: interpolate them; never translate or overwrite them.
- Static text that is only a technical/developer diagnostic stays out of catalogs and is allowlisted for the scanner
  only with a comment/reason in `locales/i18n.config.json`.

### Content key families (content definitions + code helpers)

Exact builders live in `src/i18n/content-keys.ts`; catalogs are generated/curated from authored content. Do not invent
alternative spellings in UI code.

| Domain | Keys |
|---|---|
| Body forms | `creature.<species>.name`, `creature.<species>.description` |
| Native looks / Curlet colour stories | `creature.<species>.variant.<slug>.name` (e.g. `.variant.original-curlet.name`, legacy `.variant.peach.name`) |
| Habitats | `habitat.<habitatId>.name` |
| Authored habitat tiles | `habitat.<habitatId>.tile.<tileId>.name`, `.description` |
| Tile types (starter/placed) | `tile.<tileTypeId>.name` |
| Skins / Style Capsule looks | `skin.<skinId>.name` |
| Capsule rewards | `tile_reward.<defId>.name`, `decor_reward.<defId>.name` |
| Objects / decorations | `object.<objectId>.name`, `object.<objectId>.variant.<variantId>.name` |
| Economy | `rarity.<id>.name`, `egg.<eggId>.name`, `capsule.<kind>.name`, `tile_unlock.<id>.name`, `resource.dew|stardust|ticket|wish.*` |
| Shop/trial copy | `shop.*`, `capacity.full.<habitat|purchased|ceiling>`, `trial.label`, `trial.banner` |
| Wishing | `wish.machine.<id>.name|.blurb`, `wish.pool.<id>.name`, `wish.pool.locked`, `wish.machine.creature.blocked.incubator_full`… |
| Personality/dialogue | `dialogue.personality.<species>.<field>[.<index>]` (`talent`, `summary`, `trait`, `like`, `quirk`), `dialogue.moment.<kind>.first|again`, `dialogue.liking.<slug>`, `dialogue.friendship.first|again|level.<id>.label` |
| Journal/memory | `journal.bond_level.<id>.label`, `journal.message.*` (hatch, bond_level, plot, offline, snapshot, blueprint), `snapshot.caption.*` |
| Achievements | `achievement.<id>.title|.description|.entry` |
| Events/celebrations | `event.<id>.name|.line|.toast`, `celebration.<id>.name|.blurb|.line` |
| Formatting | `format.duration.*`, `format.rate.per_minute`, `format.relative.today|yesterday` |
| Shell | `shell.tray.*`, `shell.window.*`, `shell.habitat.<sceneId>.name`, `shell.backdrop.<id>`, `shell.view|quality.*`, `shell.dialog.*`, `shell.startup.*`, `shell.host.*`, `shell.recovery.*` |

Content definitions in `content/*.json` carry additive `nameKey`/`descriptionKey` fields. Families and the economy
(rarities, eggs, tile unlocks) require them in the zod schema; collection/tile/Curlet-colour fields stay optional in the
schema so historical candidate snapshots still parse, while the mandatory `i18n:check` validator
(`src/i18n/content-validation.ts`) requires them on all working content, every player-addressable object and every
variant. Authored `label`/`description`/rule text stays the English source-of-truth for Studio, Bible and validators (and
compatibility fallbacks); `src/i18n/content-validation.ts` requires English catalog values to equal the authored source
verbatim. Scenery-only objects that no player can address or inspect do not need keys until they become player-facing.
See [CONTENT_CATALOGS.md](CONTENT_CATALOGS.md) §2 for the exact split.

The isolated trial profile (`docs/production/candidates/r06-trial-profile-v1.json`) is not shipping content, but every
player-visible name/line it emits through the real overlay is localized by stable rule id: machines, pools, trial
disclosure, events, celebrations, bond/friendship levels, moments, liking phrases, personalities and achievements. The
same validator checks those IDs. When such rules migrate to canonical content they must keep their keys.

### Structured view references (no translated text as state)

`src/core/playerApi.ts` keeps existing English `label`/`text` fields and adds optional stable references consumed by the
overlay:

- Content-derived views carry keys/slugs/ids (`nameKey`, `variantSlug`, `variantNameKey`, `speciesNameKey`, `levelKey`,
  `talentKey`, `quirkKey`, `aboutKey`, `titleKey`, `descriptionKey`, `rewardId`, `rewardKind`, `rewardDefId`,
  `machineNameKey`, `poolNameKey`, `poolId`, `machineId`, `captionMessage`, …).
- Shop offers, locked reasons, capacity full messages, gacha blocked/locked reasons and trial disclosure use a
  structured `LocalizedMessage { key, params? }` so whole sentences (including plural/count selection) stay natural.
- Structured message params are plain data (`string | number | readonly string[]`). Raw display-name lists (e.g.
  celebration `{names}`) are joined at render time by `localizeMessageParams()` → `joinLocalizedNames()`: English keeps
  the legacy `Pip, Fern and Moss` form; Thai uses `Pip กับ Fern` for a pair and `Pip, Fern และ Moss` for larger groups.
  Never persist a pre-joined English conjunction inside a message ref. Persisted lists are bounded (≤8 strings, each
  ≤240 chars); non-string arrays are rejected fail-closed, falling back to the stored legacy text.
- Journal entries store an additive optional `message: { key, params? }` alongside the legacy English `text`; new
  entries round-trip the reference in save data. The UI renders `message` when present and falls back to the saved
  `text` for pre-localization entries. `normalizeJournalState` safely drops malformed/bounded-oversized refs and never
  rejects an otherwise valid save.
- Gacha draw history carries the stable entry `rewardId`/`rewardKind`/`rewardDefId`/creature species+variant+slug and
  pool/machine IDs so names, portraits and reveal art resolve from IDs rather than matching English labels. Receipts,
  operation ids, ledger fingerprints and save fields are unchanged.
- Durations/timestamps in messages use numeric params or UI formatter helpers; auto-generated captions store a
  `captionMessage` while user captions stay exactly as typed. Legacy auto captions are recognised by their stable
  English source and localized on display where safe.

New gameplay features must follow this pattern: add fields to the view/event types; never ask UI code to translate an
English label emitted by core or to match copy. Adding fields is additive and keeps old saves and tests readable.

## 4. Message syntax (ICU-lite)

```
Hello {name}!                                   named parameter
{count, plural, one {# egg} other {# eggs}}    English plural (one + other required in source)
{count, plural, other {# ฟอง}}                  Thai uses only the category it needs
{count, plural, offset:1 =0 {No one} =1 {{name} came alone} one {# guest} other {# guests}}
{who, select, thai {ถึงภาษาไทยแล้ว} other {ถึงภาษาอื่นแล้ว}}
```

- Supported: `{name}`, `{count, plural, ...}` (exact `=N`, categories `zero|one|two|few|many|other`, `offset:N`,
  `#` count formatting), `{value, select, ...}`, nesting, repeated params, named parameters in any order.
- Not supported: apostrophe quoting, `number`/`date`/`time` formatters, rich-text tags, HTML, literal unescaped braces.
  Use UI formatter helpers for numbers/durations/dates. Messages are plain text and are rendered via DOM text nodes/
  `textContent`; never inject translations as raw HTML.
- English source messages with plural must include `other` and `one`; every plural in every locale must include `other`;
  every select in every locale must include `other`. Thai may drop plural branching when one natural sentence works,
  but must keep every parameter name used by the source (e.g. `{count}`).
- Parameter names must match exactly across locales. Missing parameters are a quality-gate failure; in an emergency
  the runtime records a diagnostic and omits that value instead of crashing or exposing raw placeholders.
- Write complete sentences in each catalog. Do not build a sentence by concatenating separately translated fragments
  (`t('a') + t('b')`), by string-replacing English grammar, or by concatenating a unit from one key onto a number from
  another. Whole-sentence messages with parameters handle Thai word order, classifiers and particles naturally.

## 5. Fallback, reliability and diagnostics

Runtime resolution order:

1. Requested locale catalog (exact supported match).
2. Same-language locale catalog (e.g. another regional variant if one is added).
3. Default/fallback English (`en-US`).
4. Safe, warm, player-facing sentence from a constant table (English or Thai); **never** a raw key, stack trace or
   placeholder identifier.

Unknown/invalid active locale tags resolve to English instead of throwing. Missing parameters/interpolation issues omit
only that value and record a diagnostic. Malformed ICU falls through to the next catalog and never breaks a render.
Unknown keys are diagnosed and safe-fallback text is shown. The engine never mutates save data or throws into game
logic; translation failures cannot interrupt simulation. Runtime diagnostics are recorded bounded in memory and logged
once per unique problem only in development (`import.meta.env.DEV`); release copy is validated before ship.

Shell (`electron/i18n.cjs`) has its own equivalent fallback: current catalog → fallback catalog → English → safe
sentence; missing shell keys are logged once for developers. Dialog/tray formatting is plain `{name}` interpolation.

`src/desktop/player/index.ts` must never write English copy back into gameplay/state. Persisted names, captions and
journal text are data, not translation caches.

## 6. Language selection, first launch and persistence

- **First launch:** `resolveInitialLocale(settings.language, navigator.languages)` in the renderer, and
  `createShellI18n({ savedLanguage, systemLanguage })` in Electron main. The first supported preferred system language
  wins; Thai systems get `th-TH`, anything else defaults to `en-US`.
- **Persistence:** `language` lives in shell settings (`settings.json`, written by Electron main) or the browser
  preview's `pb.desktop.settings` localStorage fallback. It is never part of `SaveState` and is preserved by
  "start fresh"/progress reset. Once resolved, the initial locale is written back to shell settings; the tray and
  renderer echo changes through `pb:settings`.
- **Selection:** Settings → Language tab shows native endonyms `ภาษาไทย` / `English`; tray menu offers the same radio
  choices. Endonyms are never translated.
- **Reactive switch:** `setLocale` updates the singleton and synchronously notifies subscribers. Visible chrome,
  tooltips, current sheet, inline/floating toasts, reveal copy, aria-labels and the recovery gate refresh from
  catalogs. The world is not rebuilt; renderer/physics/camera/save are untouched; progress is preserved. Relaunch
  restores the selected language.
- **Input/IME:** player rename `<input>` is a plain native text input under the document's language (`lang="th-TH"` on
  `<html>` in Thai), so Chromium/Electron's platform input stack (including Windows Thai keyboard/IME selection) applies;
  no custom key handling intercepts composition. The automated real-Electron pass injects Unicode text into that real
  input (`page.keyboard.insertText('เจ้าตัวน้อย')`), commits it and verifies exact storage, dialogue interpolation,
  language switching and relaunch; a physical Thai IME/keyboard composition session is a human/hardware verification
  item, not claimed as automated evidence. Names are stored as entered (bounded/normalized as existing rename rules
  require). Renaming is not a translated string.

## 7. Thai writing guidelines

Read [GLOSSARY.md](GLOSSARY.md) before writing or editing Thai copy. It is the centralized bilingual terminology
glossary (required terms, habitat/scene/skin/creature names, pronoun and particle policy, settings terminology,
provisional decisions) reconciled with the Game Bible, actual rarity hierarchy (`common` → `uncommon` → `rare` → `epic`
→ `legendary`) and content.

Voice:

- An original Thai cozy game, not a translated application. Warm, gentle, friendly, close and quietly playful; polite
  without corporate stiffness. Prefer natural Thai sentence structures and common particles (`นะ`, `เลย`, `จ้ะ` sparingly);
  avoid repetitive `ครับ/ค่ะ` and avoid literal English word order. The shipped catalogs contain no `ครับ`, `ค่ะ` or
  `นะคะ`; particles and softeners are used naturally instead of mechanically.
- Concise enough for Mini 480×460 controls/cards, but never telegraphic or cold. Let longer descriptions, personality
  lines, moments and festival copy breathe; preserve emotional nuance, sensory warmth and humour.
- Address the player softly as `คุณ` where needed or omit pronouns naturally; refer to creatures as `เจ้าตัวน้อย`,
  `เพื่อนตัวน้อย`, `เจ้า…` in warm contexts and by given name when interpolated. Keep one voice within a surface.
- Use Thai punctuation conventions: a space **before** `ๆ` and none after it (`ดี ๆ`, `ค่อย ๆ` — following the Product
  Owner's anchors and the catalogs), `ฯ`, `—` with spaces for a beat, ellipsis `…` as
  `…`; spaces around Latin words/numbers where Thai typography needs breathing room. No exclamation-mark spam.
- Keep established loanwords where they are natural game vocabulary (`คอลเลกชัน`, `แคปซูล`, `อัลบั้ม`, `ทริล`-free
  where better Thai exists). Avoid unnecessary English transliteration when a cozy Thai word is clearer. Technical
  acronyms/settings (`FPS`, GPU) and explicitly approved terms are exceptions.
- Do not rename canonical creatures/brand (`Dioramates`, `Curlet`, `Pipkin`, `Puddlim`, `Cinderpuff`, `Nimbus`,
  `Noctule`, `Grubbin`) or change ids. Approved names/terms in the glossary override personal style.
- Translate meaning, not morphology. Do not preserve English plurals where Thai has no plural marker; use classifiers
  and natural quantifiers (`ไข่ 2 ฟอง`, `เพื่อน 3 คน`, `กลีบ`). Ensure parameters/categories still satisfy the ICU
  contract; Thai usually needs only `{count}` + classifier.
- Review against context, not the key name alone: open the rendered surface/English copy around the key when a string
  is ambiguous. Flag unclear source copy to the feature owner rather than guessing silently.
- Glyph coverage: all Thai text must use standard Thai characters, correct spelling, no Latin lookalikes, no combining
  order mistakes. Catalogs must be NFC-normalised UTF-8; `i18n:check` flags unpaired surrogates, whitespace issues and
  identical English.

Required provisional terms (see glossary for the full approved-in-catalog tables): Collection = คอลเลกชัน, Habitat =
ถิ่นอาศัย, Creature Egg = ไข่สิ่งมีชีวิต, Style Capsule = แคปซูลแฟชั่น, Habitat Capsule = แคปซูลถิ่นอาศัย, Memory Album =
อัลบั้มความทรงจำ, Common = ทั่วไป, Uncommon = ไม่ธรรมดา, Rare = หายาก, Epic = มหากาพย์, Legendary = ระดับตำนาน. Currency
and wishing vocabulary chosen in the glossary (e.g. Dewdrops = หยาดน้ำค้าง, Stardust = ฝุ่นดาว, wish ticket = ตั๋วขอพร,
Wishes = ขอพร) is authoritative for copy consistency. These provisional emotional anchors were used while editing:
`A little surprise!` → `มีอะไรมาเซอร์ไพรส์ด้วยล่ะ!`; `Your creature looks happy.` → `เจ้าตัวน้อยดูมีความสุขจัง`;
`Something wonderful is happening.` → `เหมือนกำลังจะมีเรื่องดี ๆ เกิดขึ้นนะ`.

**Human review boundary:** automated parity/ICU checks do not prove linguistic quality. `docs/localization/THAI_REVIEW.md`
records the Thai editor's scope, decisions and self-review; Product Owner/human linguistic review remains required and
must be tracked separately from green tests. Neither translations existing nor automated reports may be described as
human approval.

## 8. Typography and visual standards (Thai + English)

Bundled face: **Noto Sans Thai** variable (weights 100–900), locally stored at `public/fonts/NotoSansThai-Variable.ttf`
with its SIL Open Font License in `public/fonts/OFL-NotoSansThai.txt`. IBM Plex Sans Thai (static Regular/SemiBold/Bold,
OFL) was rendered side by side with Noto in a real Electron specimen using the same shipped Thai copy, sizes and
surfaces; its more geometric, squared, corporate construction reads less soft beside the illustrated toybox chrome and
it needs three static files (349,040 B) for the same weight range versus Noto's one 218,652 B variable file. Noto Sans
Thai remains the single bundled Thai face; IBM Plex is evaluation-only under ignored scratch and is not imported or
shipped. The specimen and decision are recorded in [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md).
No external font/CDN/network is used at runtime; the game renders Thai offline on a clean Windows machine without a
Thai system font installed. Fonts load once via `@font-face` (`font-display: swap`) and are not reloaded/reflowed per
frame or language toggle.

Rules (implemented in `src/desktop/player/localization.css`, scoped to `html[lang^='th']`):

- **Font stack:** Segoe UI Variable/Text for Latin (unchanged art direction) with `Dioramates Thai` (Noto) immediately
  after for Thai glyphs; the HUD and save-recovery gate get the same stack. English CSS is not modified.
- **Line height:** Thai stacked vowels/tone marks need vertical room. Headings ≥ ~1.38 line-height; body/supporting
  copy ≥ 1.5–1.6; chips/buttons/tags ≥ 1.45. Tight English line-heights (1.1–1.35) are overridden in Thai only.
- **Tracking/case:** no negative or positive Latin tracking on Thai; letter-spacing normalised, uppercase transforms
  disabled where they affect labels. Mixed Thai/English remains on one baseline.
- **Size floor:** supporting/caption/chip text that is 9–11 px in English renders at ≥11.5 px in Thai so vowels/tone
  marks remain readable; headings/primary copy keep their visual hierarchy. Thai is never unreadably small.
- **Wrapping/segmentation:** Chromium/Blink uses ICU dictionary word breaking for Thai; keep normal word-break and
  `line-break: auto`; long mixed names/URLs may break with `overflow-wrap: anywhere`/`break-word` only when they cannot
  fit a line. Toasts/hints use normal white-space with a bounded width and wrap instead of clipping. Compact labels that
  English renders with a single-line ellipsis (friend-card family/status subtitle, Mini status) must wrap in Thai; the
  friend subtitle is split into two unbreakable halves at the translated separator so a break lands between family and
  status, never inside `+5.0/นาที` or `พักผ่อนอยู่`. No mid-word hard truncation; any grapheme-aware truncation helper
  must iterate code points/graphemes so combining marks are never separated from their base.
- **Containers:** labels, chips, pills, status/tooltips are allowed to grow/wrap; buttons and cards size from content
  rather than clipping with fixed heights. Do not hide essential Thai text with ellipsis. Verify no overlap with
  icons, dock, camera rail, dew pill, sheet edges or viewport at Mini 480×460, Standard 640×600, Max 960×720, compact
  idle/Companion presentation and display scaling.
- **Canvas/Three.js/sprites:** all current player-facing text is DOM (overlay, HUD, recovery gate, Electron tray/native
  dialogs). No texture/bitmap text contains game copy; if a future feature bakes player-facing text into Canvas/Three.js/
  sprites/textures, it must use the same locale catalogs and a Thai-capable shaped text path plus locale-specific
  layout checks before shipping. Procedural glyph-like shapes/icon SVGs are not text.
- **Offline/initial load:** verify Thai rendering with no network and `font-display` swap settling; block visual review
  until `document.fonts.ready` and fonts check report the face loaded. Do not claim verification without evidence from
  the actual running Electron app.

Expected evidence (see [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md)): both locales at Standard, Mini, Max/expanded
world, compact idle/Companion and DPI scaling; screenshots for main interface, Settings (incl. Language), Collection,
Habitat, Wishes/gacha, creature profile/dialogue, tooltips and notifications; plus programmatic overflow/clipping/
overlap checks, font-loaded check, no replacement/tofu glyphs, no console/page errors and Thai/English input tests.

## 9. Adding a language

No gameplay, UI or engine code changes. Steps:

1. Add `locales/<locale-id>/` containing one JSON file for every file in `locales/en-US/` with identical keys and valid
   parameter/ICU structure (translate naturally; keep source ICU categories needed by the language, include `other`).
2. Add one entry to `locales/locales.json`: `{ id, nativeName: endonym, englishName, intlLocale, direction }`. The
   Settings language list and Electron tray read this configuration; locale detection prefers the first supported
   system language and falls back to English.
3. Run `npm run i18n:check`, `npm run i18n:extract`, `npm run i18n:report`.
4. Add typography only if the script needs it: bundle a licensed local font under `public/fonts/` with its licence,
   add `@font-face` and `html[lang^='<lang>']` overrides; do not alter English CSS. RTL requires direction-aware layout
   work and a `direction:"rtl"` entry plus CSS review.
5. Add/resolve locale-specific plural categories and formatting tests; capture real rendered screenshots and human
   linguistic/visual review for the new locale. Update the glossary/review records.

`src/i18n/keys.generated.ts` only depends on `en-US`; adding a translation locale does not change the key union.
`electron/i18n.cjs` and the renderer automatically discover configured locale folders.

## 10. Adding localized content or a new player-facing feature

Content pipeline (creatures, native variants, habitats, tiles, trees/decorations, costumes/skins, rewards, trials):

1. Author the canonical definition with a stable id and authored English source text (Studio/JSON). Follow the existing
   schema and Bible workflow; never rename an existing id/canonical identity.
2. Add the required explicit localization keys in the definition (`nameKey`, `descriptionKey`, etc.). Keys are
   ID-derived by convention where builders exist; they are part of the content contract and must not be reused for a
   different meaning.
3. Add English source strings to the matching domain catalog (English must equal authored source text) and complete
   Thai copy in the same keys with natural, glossary-consistent translation. New creatures' names/descriptions and
   native looks follow the same pipeline; adding one requires no localization-engine change.
4. Objects that become restylable, rewarded, purchasable or otherwise player-addressable need keys on the object and
   variants; new rewards/offers need the relevant names/shop/capacity messages. New trial/profile rule kinds need
   stable ids plus catalog entries; if the schema of rules changes, extend `content-validation.ts` and add a test.
5. Run `npm run format` if content formatting changed, `npm run schemas` when zod changes, `npm run bible:sync` for
   generated Bible blocks, `npm run i18n:extract`, `npm run i18n:check`, `npm run i18n:report`, and `npm run check`.
6. Human review: translations existing is necessary but not sufficient. Record human Thai linguistic review and
   rendered visual review separately from automated parity. No agent may mark content approved, edit `approved/`, or
   call approval endpoints.

New UI/player-facing feature:

1. Add stable semantic keys to a feature catalog (not ad-hoc strings). English + Thai both complete before "done".
2. Render via `t()`/helpers. Use whole-sentence ICU messages for counts; use formatters for numbers/durations/dates/
   resources. Ensure tooltip/title/aria-label/empty/error/loading/success copy and any tray/native dialog copy are
   included — not just visible headings.
3. Branch only on IDs/enums; if gameplay/player core emits a label or sentence, add structured IDs/message refs rather
   than matching English. Persist message refs safely if the line can be stored (journal pattern); keep legacy
   text readable.
4. Make the surface react to locale changes: static DOM initialized once must refresh via the overlay subscription;
   open sheets/cards are re-rendered; toasts currently shown update or are regenerated from structured data.
5. Add/extend tests for Thai and English resolution, switching, params/plurals, fallback and persistence; update
   `locales/i18n.config.json` only for legitimate dynamic prefixes/allowlists with a reason. Capture Thai + English at
   affected sizes/modes and record any new exceptions in the backlog/report.

**Definition of finished for any player-facing item:** implementation complete, complete Thai + English catalog copy,
all relevant keys/params validated, automated checks green, real-render visual verification at relevant sizes, and a
clear record of human linguistic/visual review status. Automated green is not human approval. See the Definition of
Done checklist in [Bible 10](../../bible/10-performance-production-standards.md#definition-of-done) and the permanent
rule in [AGENTS.md](../../AGENTS.md).

## 11. Validation commands and tests

```bash
npm run i18n:extract   # regenerate TranslationKey union from en-US; write extracted-keys.json
npm run i18n:check     # full localization quality gate (also runs in `npm run check`)
npm run i18n:report    # write coverage.json + COVERAGE.md (does not approve anything)
npm run check          # typecheck + validate + format:check + schemas:check + bible:check + skills:verify + i18n:check + tests
```

`i18n:check` fails (exit 1) on: locale config/required catalogs missing; invalid JSON/shape/keys; raw duplicate keys or
duplicates across catalogs; empty/whitespace/non-UTF-8/NUL values; missing catalog files, missing translations, extra
keys/catalogs; unexplained identical-to-English values; malformed ICU, invalid plural selectors, missing `other`,
missing English `one`; parameter names missing/extra versus English; unused static keys; `t()`/`tr()` literal
references absent from catalogs; content metadata/trial references missing in any required locale; suspected
hardcoded English player-facing literals in the listed UI files. Warnings (e.g. NFC) are reported separately.

Legitimate identical exceptions: brand/canonical names and acronyms are allowed automatically only when nothing
translatable remains after removing placeholders/brand words/acronyms (so `Curlet`, `Dioramates`, `FPS`, `{name} ·
{rarity}` pass); anything else needs an explicit reviewed entry in `locales/i18n.config.json`
(`allowIdenticalKeys`/`allowIdenticalPatterns`). Hardcoded scanner allowlists/developer line patterns live there too
and must carry a review reason.

Automated tests (see `tests/localization*.test.ts`, `tests/contentLocalization.test.ts`, `tests/dialogueLocalization.test.ts`,
`tests/shellLocalization.test.ts`, plus real Electron evidence): engine resolution/caching/fallback/diagnostics, Thai and
English real catalogs, parameter interpolation, ICU plural/select, formatting, Unicode/mixed text, locale switch and
preference resolution, save independence and round-trip, content namespace/schema validation, future registration,
missing/untranslated detection, dynamic dialogue key selection, shell/tray parity and fallback. `npm run check` must be
green before handoff. Re-run the affected real Electron e2e scripts in English on the final build (no English
regression) and run the localization evidence script in Thai and English on the final build.

## 12. Performance requirements

- No per-frame translation lookups in render/simulation/animation loops. Copy is resolved only when UI state renders
  or language/values change. Language switching re-renders copy, not the `PocketWorld`.
- Catalogs are bundled once; no async catalog fetch, disk parse at runtime in the renderer, network call or remote
  translation. Templates are parsed once per locale+key and cached (bounded); rendered strings are cached by locale,
  key and parameter signature (bounded), so repeated repaint/lookup work is a Map hit.
- Missing diagnostics are bounded and deduplicated; development logging is once per unique issue.
- Fonts load once from a local file (one variable Thai face ~219 KB); no repeated FontFace loads, no per-frame
  `document.fonts.load`, no remote fallback request. Language switching toggles CSS and text only.
- Existing graphics presets, FPS limits, background FPS, adaptive behaviour, click-through and power-saving policies
  are untouched. Performance evidence is recorded in [PERFORMANCE.md](PERFORMANCE.md); a repeatable material regression
  is a blocker, not a footnote. Sub-millisecond frame-time differences inside A/B run-to-run noise are reported as
  raw rounds and neither claimed as an improvement nor hidden as a regression.

## 13. Common implementation mistakes (do not repeat)

- Hardcoding English in a new component/tooltip/aria-label/empty state/error toast, or keeping "temporary" English
  both in code and catalog. The scanner and review must catch it before merge; if a literal is truly developer-only,
  place it in a developer path/comment and allowlist narrowly.
- Using translated text as a key/condition/save field/lookup (`if (label === 'Habitat Capsule')`, matching `rewardArt`
  on display names, storing localized labels in gameplay state). Use stable IDs and structured message refs.
- Building sentences by concatenation (`t('a') + ' ' + t('b')`, unit appended outside an ICU message), or translating
  fragments separately so Thai word order/classifiers break. Translate whole sentences with named parameters/plurals.
- Adding a noun/verb to English without Thai (or vice versa), forgetting a locale catalog file, extra/misspelt keys,
  renaming a key in one locale only, or copying English into Thai for short labels/tooltips. `other` branch missing;
  English plural missing `one`; parameter renamed/removed in translation.
- Using English string equality to justify "translation" (e.g. Thai same as English for "Save"); only brand/canonical/
  acronym/placeholder-only values may match.
- Placing a new Settings section above the tabs and pushing verified primary controls below the fold; language belongs
  in its own Settings tab and tray submenu while keeping the Graphics default intact.
- Switching language by reloading the page, rebuilding `PocketWorld`, resetting `PlayerApi`/save, persisting language in
  game save, or only updating visible headings while leaving aria-labels/tooltips/toasts/reveal/sheet stale. Refresh
  every copy-bearing surface via subscription, without reconstructing the world.
- Relying on a system Thai font or downloading fonts/CDN at runtime; using a Thai font only in one panel; leaving Latin
  tracking/uppercase/line-height overrides in Thai; tiny 9–10 px Thai captions; fixed-height buttons/chips that clip
  vowels/tone marks; ellipsis that cuts combining marks; `word-break: break-all` that breaks Thai mid-word.
- Treating a green `i18n:check`/100% coverage as human approval, editing `approved/`, or marking content approved.
  Likewise, declaring visual verification from a DOM-only/DOMContentLoaded check without real rendered screenshots.
- Adding a font/catalog parsing in a `requestAnimationFrame`/tick loop, re-fetching catalogs or fonts on each language
  change, or adding network translation APIs.
- Changing approved English copy/tests/e2e expectations to make a new translation fit; preserve English and solve Thai
  layout properly. Update a test only when the behavior genuinely changed and record why.

## 14. Review and evidence map

| Record | Purpose |
|---|---|
| [GLOSSARY.md](GLOSSARY.md) | Central bilingual terminology and Thai voice/typography decisions |
| [THAI_REVIEW.md](THAI_REVIEW.md) | Thai editor scope, key counts, self-review, human-review boundary |
| [VISUAL_VERIFICATION.md](VISUAL_VERIFICATION.md) | Real Electron Thai/English captures, sizes, checks, limits |
| [PERFORMANCE.md](PERFORMANCE.md) | Localization performance method, baseline comparison, bundle/memory notes |
| [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md) | Final status, counts, tests, changed files, remaining issues |
| [COVERAGE.md](../../reports/production/localization/COVERAGE.md) | Generated coverage/locale/content counts and gate results |
| [ADR 0069](../../bible/decisions/0069-localization-architecture.md) | Architectural decision and consequences |
| [Bible 09](../../bible/09-ux-ui-desktop.md) | Player-facing UX standard updated for language & Thai typography |

Automated parity does not replace human linguistic review or human visual acceptance. Record both separately.


## Authoritative world terminology correction (2026-12-19)

Earlier rows/examples in this document that speak of an "awake spot", purchased creature-capacity tiers, "completed plot" gates, `capacity.full.<habitat|purchased|ceiling>`, `shop.slot.*` or plot/awake-spot summaries describe superseded mechanics and are retained only as historical review provenance. Current English/Thai catalogs use the authoritative terms in [Bible 08](../../bible/08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity): unlocked / occupied / empty land slots, available inventory tiles, active monsters vs maximum active monsters, next monster capacity, Expand Land, Replace Tile, and tile-derived recall warnings. New copy is catalog-driven in `locales/en-US/ui-habitat.json` + `locales/th-TH/ui-habitat.json` (`ui.habitat.world.*`) and `capacity.guidance`; Thai copy supplied here is provisional pending native human linguistic and visual review (BL-0075).
