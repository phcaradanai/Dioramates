# Content, service-domain catalogs and structured player messages

Engineering reference for the content-engineer scope of the localization work (2026-12-18). The product rules, message
syntax, key naming policy and review process live in [LOCALIZATION_STANDARD.md](LOCALIZATION_STANDARD.md) and
[GLOSSARY.md](GLOSSARY.md); this page records the concrete implementation, how completeness is enforced, and the exact
structured shapes the UI consumes. Automated coverage is not human approval.

## 1. Catalogs owned here

Flat dotted-key JSON in `locales/en-US/` (mirrored key-for-key in `locales/th-TH/`). English values are copied verbatim
from the authored labels/descriptions/lines in `content/` and the trial profile, so the English catalogs are the single
translatable source and never drift from what Studio/Bible/tests see.

| Catalog | Keys | Source of the English text |
|---|---|---|
| `content-creatures.json` | 82 | 7 family names + descriptions; 60 native variant names keyed by stable `slug`; 8 legacy Curlet colour-story looks keyed by colour id (`peach`…) |
| `content-habitats.json` | 378 | 18 habitat names; 162 authored tiles × (name + description); `tile.<tileTypeId>.name` for every `tiles.types` entry (starter/placed tile labels) |
| `content-collection.json` | 78 | 60 skin names, 9 capsule tile-reward names (`tile_reward.<defId>`), 9 capsule decoration-reward names (`decor_reward.<defId>`) |
| `content-economy.json` | 12 | 5 rarity names, 2 egg names, 3 shop tile-unlock names, 2 capsule names |
| `content-world.json` | 31 | 11 player-addressable objects + all 20 of their variant names |
| `wish.json` | 28 | trial label/banner, 3 machine names + blurbs, 18 habitat pool names, pool-locked + incubator-blocked lines |
| `dialogue.json` | 135 | 7 personalities (talent, summary, traits, likes, quirks), 22 moment first lines + 3 repeat lines, 13 liking phrases, friendship first/again + 3 level labels |
| `events.json` | 39 | 6 garden visits × (name, line, toast); 7 celebrations × (name, blurb, line) |
| `achievements.json` | 51 | 17 achievements × (title, description, combined entry sentence) |
| `journal-content.json` | 24 | 4 bond-level labels, journal message sentences (`journal.message.*`), generated snapshot captions (`snapshot.caption.*`) |
| `shop.json` | 24 | shop offer labels/descriptions/locked reasons (`shop.*`) and capacity guidance (`capacity.full.*`) |

Total: **882 keys**. `npm run i18n:extract` regenerates the typed `TranslationKey` union; `locales/i18n.config.json`
lists the dynamic prefixes (`creature.`, `habitat.`, `tile.`, `tile_reward.`, `decor_reward.`, `skin.`, `object.`,
`rarity.`, `egg.`, `capsule.`, `tile_unlock.`, `wish.`, `trial.`, `dialogue.`, `event.`, `celebration.`, `achievement.`,
`journal.`, `snapshot.`, `shop.`, `capacity.`).

## 2. Content metadata: explicit keys on definitions

Every player-facing definition carries its stable key next to the authored English text (which stays as the Studio,
Bible and legacy fallback):

| Definition | Fields |
|---|---|
| `families.families.<species>` | `nameKey`, `descriptionKey`; each `variants.<id>` adds `nameKey` = `creature.<species>.variant.<slug>.name` |
| `creature.variants.<colourId>` (Curlet colour stories) | `nameKey` = `creature.curlet.variant.<colourId>.name` |
| `collection.bodies.<species>` | `nameKey`, `descriptionKey` |
| `collection.habitats.<id>` | `nameKey`; each `tiles[]` adds `nameKey`, `descriptionKey` |
| `collection.skins.<id>` / `tileRewards.<id>` / `objectRewards.<id>` | `nameKey` |
| `collection.capsules.<kind>` | `nameKey` |
| `economy.rarities.<id>` / `eggs.<id>` / `tileUnlocks[]` | `nameKey` |
| `tiles.types.<id>` | `nameKey` |
| `objects.objects.<id>` + `variants.<variant>` | `nameKey` on the object and variant (required in practice for player-addressable objects, see below) |

Nut: a native variant's save/roster value is its board id (`CUR-001`) or, for legacy Curlet looks, the colour id
(`peach`); the catalog is keyed by the stable **slug** (`original-curlet`). Views expose both (`variant` + `variantSlug`
+ `variantNameKey`); `creatureVariantSlug` / `creatureVariantKey` in `src/i18n/content-keys.ts` perform id → slug
resolution from the live `content.families` record. Legacy colour ids have no native slug and are used directly.

### How completeness is enforced

`src/core/schema.ts` defines `LocalizationKey` (lowercase dotted segments) and validates the shape of every key that is
present:

- **Required in zod**: `FamilyDef` (`nameKey`, `descriptionKey`), `NativeVariantDef` (`nameKey`), and the economy
  `rarities` / `eggs` / `tileUnlocks` entries. No historical review-queue candidate contains an unkeyed snapshot of these
  sections, so requiring them cannot break old candidates.
- **Optional in zod, required on the working content**: `collection.*` (`bodies`, `habitats`, `tiles`, `skins`,
  `tileRewards`, `objectRewards`, `capsules`), `tiles.types` and `creature.variants` (Curlet colour stories) stay
  optional because old candidate snapshots (`candidates/*/candidate.json`) predate them and
  `tests/creature.test.ts` requires every historical candidate to keep parsing. `objects.objects.*` name keys are also
  optional for scenery-only props.
- **Mandatory localization gate**: `validateContentLocalization({ root, locales, messages })` in
  `src/i18n/content-validation.ts` (node-safe; imported dynamically by `tools/i18n-check.ts`, which runs in
  `npm run check`) requires the explicit metadata field on every one of the definitions above and on every object that
  is player-addressable — any object with ≥2 variants (restylable built-in looks), any object reward target and any paid
  object-variant target — plus all of its variant names. It also requires the conventional key value
  (`metadata-mismatch`), every locale to carry the key (`content-key-missing`), English catalog values to equal the
  authored source verbatim (`content-source-drift`), and the trial/shop/journal/wish keys emitted from code.
  Errors: `content-metadata-missing`, `content-metadata-mismatch`, `content-invalid-key`, `content-key-missing`,
  `content-source-drift`, `catalog-value-conflict`, `content-data-missing`.

So adding a creature, native variant, habitat, authored tile, skin, reward, rarity, egg, capsule or player-addressable
decor is **data + catalogs only**: fill in the definitions, add the catalog entries, run `npm run i18n:extract` /
`i18n:check` — no schema/engine change and no core code edit. `tests/contentLocalization.test.ts` proves this by adding a
new native variant and a whole new 9-tile habitat to a clone of the content plus catalog strings and asserting the
validator passes; removing the metadata or catalog strings makes it fail.

`npm run validate`, `format:check`, `schemas:check` and `bible:check` stay green; the six content files were
re-formatted canonically with `toFileJSON` and `schemas/` regenerated (`npm run schemas`).

## 3. Trial / live-service domain keys

The isolated trial profile (`docs/production/candidates/r06-trial-profile-v1.json`) is still the source of truth for
rule text; its ids are the stable key segments. Rule numbers/ids/behaviour are unchanged.

| Domain | Keys | Notes |
|---|---|---|
| Trial honesty | `trial.label`, `trial.banner` | Used by `GachaView.trial.labelKey/bannerKey`, `JournalView.trialKey`, `ProgressionView.trialKey` |
| Wishes | `wish.machine.<id>.name`, `.blurb`; `wish.pool.<habitatId>.name`; `wish.pool.locked`; `wish.machine.creature.blocked.incubator_full` | `default` pools have no label → `poolNameKey` absent |
| Bond levels | `journal.bond_level.<new\|friend\|close\|best>.label`; `journal.message.bond_level.<id>` | One sentence per level (`{name}`), e.g. `{name} and you are now friends.` |
| Friendship | `dialogue.friendship.first` (`{a}`,`{b}`), `.again` (`{a}`,`{b}`,`{n}` plural), `dialogue.friendship.level.<new-friends\|good-friends\|inseparable>.label` | Level ids are slugified authored labels (trial levels carry no id field) |
| Moments | `dialogue.moment.<kind>.first` (`{name}`), `.again` where authored (poke/pet/tickle; `{name}`,`{n}` plural) | 22 kinds, 3 repeats |
| Liking phrases | `dialogue.liking.<slug>` (13) | `slugify(rule.liking)`; `BondView.loveIds` holds these slugs, `loves` the English phrases |
| Personality | `dialogue.personality.<species>.<talent\|summary>` and `.trait.N` / `.like.N` / `.quirk.N` (0-based) | `BondView.talentKey/aboutKey/quirkKey/quirkIndex` |
| Garden visits | `event.<id>.name`, `.line` (journal), `.toast` (event toast) | ids `soft_rain`, `snow_flurry`, `dew_shower`, `golden_hour`, `firefly_night`, `quiet_morning` |
| Celebrations | `celebration.<id>.name`, `.blurb`, `.line` (`{names}`) | 7 ids |
| Achievements | `achievement.<id>.title`, `.description`, `.entry` | `.entry` is the combined journal line (`Title — Description` in English) |
| Blueprints | `journal.message.blueprint.<habitatId>` (`{tiles}`) | One sentence per non-planned habitat with authored tiles (currently `forest`, `park`); a newly enabled theme needs its sentence |

Static keys that have no authored data source (shop copy, capacity guidance, pool-locked/blocked lines) are listed in
`STATIC_DOMAIN_KEYS` and required by the validator. `wish.pool.<habitatId>.name` is required for all 18 habitats so a
new theme pool works without engine edits.

## 4. Structured messages and English parity

`LocalizedMessage = { key: string; params?: Record<string, string | number | readonly string[]> }` (defined in
`src/core/journal.ts`, re-exported from `playerApi.ts`). Params are plain data only — names, counts, ids — never
pre-translated fragments; catalogs own grammar/plural/select. String-list params are **raw names** (e.g. celebration
`names: ['Pip', 'Fern', 'Bramble']`), never pre-joined with an English conjunction: the renderer
(`localizeMessageParams()` → `joinLocalizedNames()` in `src/i18n/content.ts`, used by `sayMessage()`, UI
`localizedMessage()`/`keyedMessage()` and the tests) joins them with the active locale's grammar — English keeps the
legacy `joinNames()` shape (`Pip, Fern and Bramble`), Thai joins a pair with `กับ` and three or more as `A, B และ C`,
other locales use `Intl.ListFormat`. Names are passed through verbatim, so Thai or mixed-script
pet names are never altered.

Every generated journal line keeps its existing `text` byte-for-byte and adds `message`:

| Generator (`src/core/journal.ts`) | `message.key` | `params` |
|---|---|---|
| `applyHatch` | `journal.message.hatch` | `{name}` |
| `applyMoment` first / repeat | `dialogue.moment.<kind>.first` / `.again` | `{name}` / `{name, n}` |
| `applyFriendMeeting` first / repeat | `dialogue.friendship.first` / `.again` | `{a, b}` / `{a, b, n}` |
| `addPoints` level-up | `journal.message.bond_level.<toId>` | `{name}` |
| `evaluateAchievements` | `achievement.<id>.entry` | — |
| `raiseCounter` plot line (caller-supplied) | `journal.message.plot` | `{plots}` |
| `applyGardenEvent` | `event.<id>.line` | — |
| `applyCelebration` | `celebration.<id>.line` | `{names: string[]}` raw guest names in roster order; joined per active locale at render time |
| `applyOffline` | `journal.message.offline` | `{days, hours, minutes, dew, friendCount, a, b, c}` |
| `addSnapshot` | `journal.message.snapshot.auto` / `.manual` | `{caption}` |
| `applyBlueprintDiscovery` | `journal.message.blueprint.<habitatId>` | `{tiles}` |

**English parity is tested, not assumed**: `tests/journalMessages.test.ts` renders every emitted message through the
English catalogs (`t(message.key, message.params)`) and asserts equality with `entry.text` across all first moments,
repeat lines, bond levels, friendship first/again, achievements, all six garden visits, all seven celebrations with
1–4 guests, plot lines, blueprint themes, snapshot modes, and 16 offline scenarios (0–5 names, minutes/hours/days
boundaries, 4-digit dew). `journal.message.offline` uses nested ICU plural branches (every source plural has `one` +
`other`, plus `=0` where the legacy `formatAway` omits units) and a `friendCount` select (`0/1/2/3/other`); `dew` is
passed as a string so digits stay verbatim (`1234`, never `1,234`). Repeat lines use ICU plural for
`time`/`pat`/`tickle`. English parity renders through `localizeMessageParams`, i.e. exactly the path the UI uses, so
celebration lines reproduce the legacy English `joinNames()` text (`Pip`, `Pip and Fern`, `Pip, Fern and Bramble`,
`Pip, Fern, Bramble and Moss`); Thai rendering is asserted for the same messages (`Pip กับ Fern …`, no English "and").

`text`/`label` fields remain the English fallback and the whole memory for legacy entries. Fake players
(`src/desktop/player/fakeApi.ts`) mirror the additive fields; `fakeTrialApi` already runs the real `GamePlayer`.

### Persistence and normalization

- `JournalEntry.message`, `SnapshotRecord.captionMessage` are additive optional fields, omitted when absent, so old
  saves stay valid and `nextSeq`/ids/ledger/receipts are untouched.
- `normalizeLocalizedMessage(raw)` keeps a message only when well formed and bounded: key matches the dotted-key shape
  (≤96 chars), params is a plain object with ≤8 entries, param keys `/^[a-z][A-Za-z0-9]*$/` (≤24) and not
  `__proto__`/`constructor`/`prototype`; values are finite numbers, strings ≤240 chars, or string lists of ≤8 items
  (each ≤240 chars; arrays of numbers/objects/booleans are rejected). Anything malformed drops the whole ref;
  `text`/`caption` stays as the memory. `normalizeJournalState` / `normalizeSnapshots` apply this on every
  load/parse, so a tampered save can neither inject payloads nor be rejected because of a bad ref.
- Tested in `tests/journalMessages.test.ts`: full save → `parseSave` → new `GamePlayer` round-trip keeps every key/params
  identical; corrupting params/key, deleting a message, or a legacy save with no messages at all still loads with its
  stored English text and captions.

## 5. View and event fields consumed by the UI

All additive; the legacy English fields are unchanged. Optional in the TypeScript types, always populated by the real
`GamePlayer` where the data exists.

| View / event | Fields |
|---|---|
| `JournalEntryView` | `message` |
| `SnapshotView` | `captionMessage` (generated captions only) |
| `BondView` | `species`, `levelKey`, `loveIds`, `talentKey`, `aboutKey`, `quirkIndex`, `quirkKey`; `companions[]`: `creatureId`, `levelId`, `levelKey`, `levelIndex` |
| `AchievementView` | `titleKey`, `descriptionKey` |
| `BlueprintView` | `nameKey` (`habitat.<id>.name`; UI composes its own title template) |
| `CelebrationView` | `nameKey`, `blurbKey` |
| `CollectionSlot` | `slug`, `nameKey` |
| `CreatureEntry` | `speciesNameKey`, `variantSlug`, `variantNameKey`; `bond?: {levelLabel, progress, levelId, levelKey}` (same stable level key as `BondView`, so any compact friend chip can localize it without the Journal view) |
| `EggView` | `nameKey` (`egg.<eggId>.name`; gacha machine eggs → `wish.machine.creature.name`) |
| `OwnedRewardView` | `nameKey` (tile starter → `tile.<type>.name`, shop tile → `tile_unlock.<id>.name`, reward → `tile_reward.<defId>.name`; object → `decor_reward.<defId>.name`; skin → `skin.<defId>.name`) |
| `PlayerView.placedTiles[]` / `unplacedTiles[]` | `nameKey` |
| `GachaMachineView` | `nameKey`, `blurbKey`, `blockedMessage` |
| `GachaPoolView` | `nameKey` (absent for `default` pools), `lockedMessage` |
| `GachaView.trial` | `labelKey`, `bannerKey` |
| `GachaHistoryView` | `rewardId`, `rewardKind` (`creature`/`tile`/`decor`/`skin`), `rewardDefId?`, `creature?: {species, variant, slug}`, `nameKey?` (non-creature), `poolId`, `machineNameKey`, `poolNameKey?` |
| `GachaChoiceView` | `rewardId`, `rewardKind`, `rewardDefId?`, `creature?`, `nameKey?` |
| `ShopItem` | `labelMessage`, `descriptionMessage`, `lockedReasonMessage` |
| `PlayerView.capacity` | `fullMessageRef` (`capacity.full.habitat` `{tiles}` / `.purchased` / `.ceiling`) |
| `JournalView` / `ProgressionView` | `trialKey` = `trial.label` |
| `PlayerEvent` `journal` | `message` (bond → `journal.message.bond_level.<to>`; achievement → `achievement.<id>.entry`; blueprint → entry message) |
| `PlayerEvent` `garden-event` | `message` = `{key:'event.<id>.toast'}` |
| `PlayerEvent` `celebration` | `message` = `{key:'celebration.<id>.line', params:{names: string[]}}` (raw guest names; the overlay joins them in the active locale) |

Reward naming for gacha: creature rows compose `t('creature.<species>.name') + ' — ' + t('creature.<species>.variant.<slug>.name')`
(name formatting, not a sentence); tile/decor/skin rows render `t(reward.nameKey)`. If a history row's catalog entry no
longer exists after a content edit, the stored `rewardId`/`rewardLabel` remain the fallback.

`src/i18n/content.ts` (UI-facing, re-exports all builders from `content-keys.ts`) adds `say(key, params?, fallback?)`,
`sayMessage(message, fallback?)`, `localizeMessageParams(params, locale?)`, `joinLocalizedNames(names, locale?)`,
`legacySnapshotCaptionMessage(caption)`, `creatureVariantName`, `habitatName`, `likingPhrase`, `momentLine`, etc.
`sayMessage`/UI `localizedMessage` join raw name lists before calling `t()`; `say*` returns the provided English fallback only when `t()` yields a safe-fallback
sentence (key absent from both the active locale and English), never the raw key. Node tools must import
`content-keys.ts` / `content-validation.ts`, never `content.ts` or `index.ts`.

## 6. Snapshot captions: the pragmatic rule

- Captions generated by the game carry a `captionMessage` on the snapshot **and** the entry's `{caption}` param keeps the
  stored English text (so the UI can substitute the localized caption when rendering a Thai snapshot entry):
  `snapshot.caption.default` ("A moment in the garden"), `snapshot.caption.bond` (`A bond grew: {name}`),
  `snapshot.caption.celebration.<id>` (`A celebration: <id>` in English, matching the legacy caption byte-for-byte).
- A caption the player typed is **never** translated: `takeSnapshot('My own words')` stores no `captionMessage`; the
  caption is shown exactly as written in every language.
- **Legacy saves** (created before this change) have no `captionMessage`. `legacySnapshotCaptionMessage(caption)` in
  `src/i18n/content.ts` recognizes only the three generated shapes (`A moment in the garden`, `A bond grew: <name>`,
  `A celebration: <known id>`), so the UI can localize old auto captions where safe; everything else — including every
  user caption — returns `undefined` and stays as written.
- The snapshot journal entry itself uses `journal.message.snapshot.auto|manual` with `{caption}`. Generic rendering
  (`t(message.key, message.params)`) reproduces the English line; for a fully localized caption the UI substitutes the
  localized caption for `params.caption` as described above.

## 7. Dialogue foundation and future climate reactions

`src/core/dialogue.ts` is a pure, language-independent **selection** foundation for future context-aware multi-variant
lines — no gameplay wiring, no text, no saves. Variants point at `dialogue.*` catalog keys and declare optional
conditions over seven dimensions (`weather`, `season`, `mood`, `personality`, `habitat`, `relationship`, `timeOfDay`),
each a single value or any-of list, plus a relative weight (default 1; explicit non-positive/invalid weights are never
selected; `validateDialogueVariants` fails closed on malformed authoring). `selectDialogue(variants, context, roll)`
takes a caller-supplied roll in [0,1), clamps it, and picks deterministically in authored order — so the same context
and roll choose the same variant id in every language; only the rendered `t(key, params)` text changes.

Today's real dialogue is the authored journal/personality copy already catalogued: the greeting is
`dialogue.moment.greet_camera.first` (`{name} waved at you.`), reveal greetings are UI-owned (`ui.reveal.greeting.*` —
not duplicated here), and all moments/personality lines are in `dialogue.json`. Climate/season reactions are designed as
catalog keys with the same param/plural rules, e.g. `dialogue.climate.rain.wonder`,
`dialogue.greeting.morning`, `dialogue.season.autumn.curlet`; a variant such as
`{ id: 'rain-cozy', key: 'dialogue.climate.rain.cozy', when: { weather: 'rain', personality: ['curlet', 'puddlim'] }, weight: 2 }`
can reuse existing authored lines (the tests map `dialogue.moment.shelter_from_rain.first` to rain + Curlet/Puddlim) or
new keys added to `dialogue.json` in both locales. Wiring the selector into `PocketWorld`/emotes is a separate product
step; the existing emote/greeting behaviour is unchanged.

## 8. Verification

| Gate / test | What it proves |
|---|---|
| `npm run validate`, `format:check`, `schemas:check`, `bible:check` | content still parses/canonical; generated schemas and Bible blocks in sync |
| `npm run i18n:check` | 100% en-US + th-TH coverage, ICU/params, no unused keys, no hardcoded UI English, content metadata + code-emitted keys present; 595 metadata references, 0 missing |
| `tests/contentLocalization.test.ts` (9) | all metadata/catalog counts, verbatim source drift, schema shape/required rules, validator negative cases, data+catalogs-only additions, helpers/fallback |
| `tests/journalMessages.test.ts` (18) | English parity of every generator, save normalization/tamper/round-trip, every structured view/event field incl. gacha identity, shop/capacity messages, objects/tiles/legacy looks, legacy captions, real Thai rendering of structured messages |
| `tests/dialogue.test.ts` (7) | conditions/weights/default-1/determinism/fail-closed authoring validation for the selector foundation |
| `tests/dialogueLocalization.test.ts` (lead) | selector ids independent of language; Thai/English catalog rendering |
| existing journal/player/gacha/trial/bible suites | unchanged behaviour and English fallbacks |

Notes / limits (not hidden): celebration `{names}` and offline `{a,b,c}`/`friendCount` are locale-aware (raw names joined
or selected at render time); a message persisted during development with a pre-joined string in `names` still renders
that string as stored (no released save format ever contained `message` refs). User-written captions and
pre-localization memories without refs are intentionally shown as stored; all Thai copy remains subject to the human
review tracked in [THAI_REVIEW.md](THAI_REVIEW.md).
