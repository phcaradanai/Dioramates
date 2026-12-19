# ADR 0069: Localization architecture — catalogs, typed engine, content keys and Thai typography

Status: Accepted (engineering implementation) 2026-12-18. Thai linguistic polish and rendered visual quality
remain subject to human review; this ADR does not approve wording, art or release.

## Context

DIORAMATES shipped with English copy embedded in the desktop player overlay, the Electron tray/native dialogs and
content labels. The product now needs Thai and English as first-class selectable languages, immediate switching
without resetting the garden, locally bundled Thai typography and a permanent pipeline so future creatures, habitats,
decorations, events, achievements, dialogue and gameplay features cannot ship English-only.

Localization must stay independent of rendering, physics and simulation. Translated text must never be used as an
identifier or persisted as simulation state. The idle game must not pay per-frame lookup, catalog parsing, network or
font-loading costs.

## Decision

1. **Pure engine, bundled flat catalogs.** `src/i18n/core.ts` is a dependency-free, renderer-agnostic
   `LocalizationService`: deterministic fallback chain (requested locale → same-language locale → English → safe
   friendly sentence), named `{parameter}` interpolation, ICU-style `plural`/`select` with `Intl.PluralRules`,
   `Intl` number/percent/currency/date/time formatting, duration/resource helpers, bounded parsed/rendered caches and
   bounded missing-translation diagnostics. Raw keys are never returned to players.
2. **Feature/domain catalogs, not one file.** `locales/en-US/*.json` and `locales/th-TH/*.json` contain flat dotted
   keys grouped by feature: `ui-*.json` (player overlay), `content-creatures/habitats/collection/economy/world.json`,
   `shop.json`, `wish.json`, `dialogue.json`, `events.json`, `achievements.json`, `journal-content.json`, plus
   `format.json`, `resource.json`, `shell.json`. `locales/locales.json` is the one canonical locale list read by both
   the TypeScript renderer and the CJS Electron shell. `locales/i18n.config.json` controls validation-only policy
   (required locales, dynamic key prefixes, allowlists).
3. **Compile-time key safety.** `npm run i18n:extract` generates `TranslationKey` from the English catalogs;
   `t(key, params)` only accepts that union. Dynamic ID-derived keys are built only by reviewed helpers in
   `src/i18n/content-keys.ts`, validated against content and by the runtime safe fallback. The same tool reports static
   references and unused keys.
4. **Content definitions own stable keys.** `src/core/schema.ts` requires additive `nameKey`/`descriptionKey` fields
   on player-aware content (families, native variants, colour-story variants, habitats, authored tiles, skins, tile and
   decoration rewards, rarities, eggs, tile unlocks, capsules, tile types; object/variant keys where an object is shown
   or selectable). Existing `label`/`description` strings remain authored source and Studio/Bible fallback; the player
   overlay resolves the keys. Adding a creature, habitat, reward, event, achievement or dialogue line needs content
   data + catalogs only; `src/i18n/content-validation.ts` fails the gate when a definition, trial rule ID or catalog
   entry is missing or English catalog text drifts from the authored source.
5. **Structured view data, never translated identifiers.** Player views keep their English fields for compatibility
   and tests, and add optional stable references: catalog keys on content entries, structured `LocalizedMessage`
   objects on shop offers, gacha results, journal entries and auto-generated captions, plus immutable IDs for rewards,
   bond/friendship levels and trial rules. UI logic branches only on those IDs/enums. New journal entries persist the
   message reference alongside the English legacy `text`; older saves keep rendering their saved memory text.
   Language preference lives in shell settings (`language`), never in the gameplay save.
6. **Reactive UI without world work.** `src/desktop/main.ts` resolves first-launch locale (saved preference → system
   languages → English), calls `setLocale` once before mounting, mirrors `<html lang/dir>`, persists changes through
   the shell/local fallback and re-renders the save-recovery gate if present. The player overlay subscribes and
   refreshes only copy-bearing DOM/tooltips/sheets/inline state on `setLocale`; the `PocketWorld`, renderer, physics,
   camera, save and simulation are not reconstructed. The Language selector is a fourth Settings tab so the default
   Graphics tab keeps its verified Mini/Standard fold. The Electron shell (`electron/i18n.cjs`) localizes its tray
   menu and native dialogs from the same `shell.json`, offers native-name language choices, and rebuilds the menu
   when either side changes the preference.
7. **Local typography.** The UI bundles Noto Sans Thai (variable, OFL) under `public/fonts/` and applies it only for
   Thai via `html[lang^='th']` in `src/desktop/player/localization.css`. Thai never depends on a system or network
   font. Overrides remove Latin tracking/uppercase transforms, raise effective line-height for stacked vowels and tone
   marks, give tiny supporting copy a readable floor (≥11.5 px), and let controls wrap/grow instead of clipping.
   English CSS is untouched. Chromium supplies Thai dictionary word segmentation/wrapping; text containers use
   wrapping-safe CSS and grapheme-safe JavaScript helpers where truncation/length matters. Joint Thai/English uses
   Segoe for Latin and bundled Noto for Thai in one baseline.
8. **Quality gates.** `npm run i18n:check` (part of `npm run check`) validates locale files, raw duplicate keys,
   key/file parity, non-empty translations, unexplained identical English, ICU syntax/selectors/branches, parameter
   parity, unused keys, literal `t()`/`tr()` references, content metadata/trial key claims and suspected hardcoded
   player-facing English. `npm run i18n:extract` refreshes the typed key union; `npm run i18n:report` writes
   `reports/production/localization/coverage.json` + `COVERAGE.md`. Automated parity is never represented as human
   approval.

## Consequences

- The player overlay, tray, dialogs and authored content can be fully Thai or English; language switches in place
  without restart or loss of state.
- Future content is localized by construction; forgetting a key or translation fails the build gate.
- A new language needs only `locales/<id>/*.json` and one `locales/locales.json` entry (the settings list and shell
  pick it up automatically). A new RTL language would additionally require direction-aware CSS work.
- Some tests and builder scripts that assert exact English copy remain valid because English catalogs preserve the
  approved wording; new Thai rendering has its own visual evidence and human-review requirement.
- Legacy journal entries/saved names/captions written before the localization change keep their original text; they
  are player-authored or historical memory text, not re-translated silently.

## Verification

Automated engine, syntax, tooling, content and shell tests; real Electron Thai/English captures across window presets,
companion and DPI scaling; coverage and performance reports. See `docs/localization/` and
`reports/production/localization/`.
