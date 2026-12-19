# Localization coverage

Generated: 2026-12-18T11:05:08.943Z · source locale: `en-US` · required: `en-US`, `th-TH` · automated status: **automated-gates-pass**

> Automated parity is a quality gate, not human linguistic or visual approval. A language is not "fully approved" merely because every key exists. Human Thai review and rendered screenshots remain separate required steps (see [THAI_REVIEW.md](../../../docs/localization/THAI_REVIEW.md) and [VISUAL_VERIFICATION.md](../../../docs/localization/VISUAL_VERIFICATION.md)).

## Locale coverage

| Locale | Native name | Required | Keys translated | Coverage | Identical to English | Messages with Thai script |
|---|---|---:|---:|---:|---:|---:|
| `en-US` | English | yes | 1527 / 1527 | 100.00% | 1527 | 0 |
| `th-TH` | ภาษาไทย | yes | 1527 / 1527 | 100.00% | 12 | 1503 |

English is the source/catalog fallback locale: its 1527 keys are authored in `locales/en-US/`. Required translation coverage is measured against every key in every required locale (non-empty value); missing/extra/empty keys fail `npm run i18n:check`. Identical-to-English values are counted and must be justified brand/canonical/acronym literals or explicit allowlist entries.

## Coverage by feature / domain

| Domain | Keys | `en-US` | `th-TH` |
|---|---:|---:|---:|
| Player UI (dialogs, panels, controls, tooltips, notifications) | 524 | 524 (100.0%) | 524 (100.0%) |
| Creature family names, personality, descriptions and native looks | 82 | 82 (100.0%) | 82 (100.0%) |
| Habitat names and authored tile names/descriptions | 342 | 342 (100.0%) | 342 (100.0%) |
| Collection skins and tile/decoration rewards | 78 | 78 (100.0%) | 78 (100.0%) |
| Economy names: rarities, eggs, capsules, tile unlocks, shop copy | 36 | 36 (100.0%) | 36 (100.0%) |
| World trees, plants, decorations and tile types | 67 | 67 (100.0%) | 67 (100.0%) |
| Wishing machines, pools, trial disclosure | 28 | 28 (100.0%) | 28 (100.0%) |
| Creature/personality dialogue, moments, friendships | 135 | 135 (100.0%) | 135 (100.0%) |
| Bonds, memory-album messages, snapshots, milestones | 75 | 75 (100.0%) | 75 (100.0%) |
| Garden visits/events and hosted celebrations | 39 | 39 (100.0%) | 39 (100.0%) |
| Locale-aware formatting patterns (duration, rate, relative day) | 12 | 12 (100.0%) | 12 (100.0%) |
| Currency/resource counters and units | 10 | 10 (100.0%) | 10 (100.0%) |
| Electron tray menu, native dialogs, desktop-host recovery copy | 99 | 99 (100.0%) | 99 (100.0%) |

## Catalog files (feature namespaces)

| File | Keys | `en-US` translated | `th-TH` translated |
|---|---:|---:|---:|
| `achievements.json` | 51 | 51/51 (100.0%) | 51/51 (100.0%) |
| `content-collection.json` | 78 | 78/78 (100.0%) | 78/78 (100.0%) |
| `content-creatures.json` | 82 | 82/82 (100.0%) | 82/82 (100.0%) |
| `content-economy.json` | 12 | 12/12 (100.0%) | 12/12 (100.0%) |
| `content-habitats.json` | 378 | 378/378 (100.0%) | 378/378 (100.0%) |
| `content-world.json` | 31 | 31/31 (100.0%) | 31/31 (100.0%) |
| `dialogue.json` | 135 | 135/135 (100.0%) | 135/135 (100.0%) |
| `events.json` | 39 | 39/39 (100.0%) | 39/39 (100.0%) |
| `format.json` | 12 | 12/12 (100.0%) | 12/12 (100.0%) |
| `journal-content.json` | 24 | 24/24 (100.0%) | 24/24 (100.0%) |
| `resource.json` | 10 | 10/10 (100.0%) | 10/10 (100.0%) |
| `shell.json` | 99 | 99/99 (100.0%) | 99/99 (100.0%) |
| `shop.json` | 24 | 24/24 (100.0%) | 24/24 (100.0%) |
| `ui-collection.json` | 63 | 63/63 (100.0%) | 63/63 (100.0%) |
| `ui-common.json` | 51 | 51/51 (100.0%) | 51/51 (100.0%) |
| `ui-habitat.json` | 53 | 53/53 (100.0%) | 53/53 (100.0%) |
| `ui-hud.json` | 38 | 38/38 (100.0%) | 38/38 (100.0%) |
| `ui-incubator.json` | 15 | 15/15 (100.0%) | 15/15 (100.0%) |
| `ui-journal.json` | 34 | 34/34 (100.0%) | 34/34 (100.0%) |
| `ui-navigation.json` | 12 | 12/12 (100.0%) | 12/12 (100.0%) |
| `ui-onboarding.json` | 20 | 20/20 (100.0%) | 20/20 (100.0%) |
| `ui-reveal.json` | 16 | 16/16 (100.0%) | 16/16 (100.0%) |
| `ui-settings.json` | 125 | 125/125 (100.0%) | 125/125 (100.0%) |
| `ui-shop.json` | 36 | 36/36 (100.0%) | 36/36 (100.0%) |
| `ui-wishes.json` | 61 | 61/61 (100.0%) | 61/61 (100.0%) |
| `wish.json` | 28 | 28/28 (100.0%) | 28/28 (100.0%) |

## Authored content inventory localized by the catalogs

| Content | Authored definitions |
|---|---:|
| Body families (Curlet + six native families) | 7 |
| Native collectible variants | 60 |
| Legacy Curlet colour looks | 8 |
| Habitat themes | 18 |
| Authored habitat tiles (name + description each) | 162 |
| Costume skins / Style Capsule designs | 60 |
| Tile rewards | 9 |
| Decoration rewards | 9 |
| Rarity tiers | 5 |
| Egg kinds | 2 |
| Wishing machines (isolated trial profile) | 3 |
| Trial garden events / visitors | 6 |
| Trial hosted celebrations/festivals | 7 |
| Trial achievements | 17 |
| Trial moment lines | 22 |
| Trial personality profiles | 7 |
| Bond levels / friendship levels | 4 / 3 |

The catalogs also carry the player UI (12 feature namespaces), formatting patterns, resource counters, Electron shell/tray/recovery copy and the isolated trial profile’s wishing machines, events, celebrations, moments, personalities and achievements. Content definitions use stable IDs plus explicit localization keys (see `nameKey`/`descriptionKey` metadata); the UI never uses translated text as an identifier.

## Automated quality gates

| Gate | Result |
|---|---|
| `npm run i18n:check` audit | PASS — 0 error(s), 0 warning(s) |
| Missing translations / extra keys / missing catalog files | 0 findings |
| Untranslated identical-to-English messages | 0 unexplained |
| Duplicate keys (raw JSON or across files) | 0 |
| ICU parse / plural-selector / required "other" branches | 0 malformed |
| Interpolation parameter mismatches across locales | 0 |
| Unused catalog keys (non-ID-driven namespaces) | 0 |
| Literal t()/tr() references with no catalog key | 0 |
| Content metadata localization references missing in a required locale | 0 |
| Content metadata keys / content-validator key claims checked | 581 unique / 882 claims |
| Suspected hardcoded player-facing English strings | 0 |
| Runtime literal key references / ID-driven keys | 524 / 1003 |

Allowed legitimate identical-to-English exceptions: 0 explicit allowlist entries plus automatic brand/canonical/acronym rules (Dioramates, Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus, Noctule, Grubbin, FPS/GPU/CPU and similar).

## Required human review (not automated)

- **Thai linguistic review:** a Thai editor’s self-review record is kept in `docs/localization/THAI_REVIEW.md`; Product Owner/human linguistic acceptance is still required before release approval.
- **Visual verification:** actual Electron renders in Thai and English across window sizes, companion mode and scaling are recorded in `docs/localization/VISUAL_VERIFICATION.md` with screenshots under `reports/production/localization/screenshots/`. Automated glyph/layout checks support, but do not replace, human visual judgement.
- **Approval boundary:** nothing in this report approves art, content, economy or translations. Human approval remains a separate action recorded outside agent output.
