# Pocket Biomes: Master Bible

The Master Bible is the single source of truth for what Pocket Biomes looks like, how it moves, how it is
built and how it is allowed to change. Humans read it here. The same standards exist as machine config in
`content/*.json`, validated by `src/core/schema.ts`, and that is what the Studio and the desktop window run.

> **Status:** The generated section tables show the current content status. Native creature variants also
> carry their own approval metadata. Human approval is established through the Studio review record.
> The [current registry](../docs/production/CONTENT_REGISTRY.md) distinguishes runtime placement from art status.

## The five rules

1. **The Bible and `content/` are the single source of truth.** Do not invent values in code. If a number
   matters to the look, feel or behaviour, it belongs in content, with a schema, and appears in a chapter.
2. **Never approve anything yourself.** Approval is a human action in the Studio Review panel, recorded in
   `approved/approvals.jsonl`. Agents may create candidates, never approve them, never edit `approved/`, and
   never set `meta.status` to `approved`. The server refuses such a write.
3. **Do not reinterpret approved standards.** Once a section is approved, the approved snapshot is the
   standard. Propose changes as candidates with screenshots, not silent edits. Unapproved artistic decisions
   stay provisional.
4. **One runtime.** The Studio viewport and the desktop window run the same `PocketWorld`, built from the same
   content. Never fork a system for one host; extend the shared one.
5. **Original IP only.** References give qualities (soft bevels, matte vinyl, chunky tiles, warm light), never
   characters, logos or designs. See [02](02-art-direction-visual-identity.md).

## How this Bible is built

Chapters hold **prose**: intent, rules and process. Everything numeric, every id and every list is a
**generated block** between `<!-- bible:begin ID -->` and `<!-- bible:end ID -->` markers, rewritten from the
content and the schema by `npm run bible:sync`. Each block names the file it came from, its status and its
version.

- **Never type a number into prose** if it exists in content; put it in content and let the block show it.
- **Never edit a generated block by hand.** The next sync overwrites it, and `npm run bible:check` (part of
  `npm run check`) fails while any block is stale.
- The Studio saves and approvals regenerate the blocks automatically, so the docs follow the config.
- Prose may change freely in a pull request; changing a *standard* follows the process below.

## Chapters

| # | Chapter | Governs |
|---|---|---|
| 01 | [Game Design](01-game-design.md) | Vision, pillars, loop, scope |
| 02 | [Art Direction and Visual Identity](02-art-direction-visual-identity.md) | Identity, references, Golden References |
| 03 | [Geometry, Material and Color](03-geometry-material-color.md) | Palette, materials, finishes, geometry rules |
| 04 | [Modular Tile and Object](04-tiles-objects.md) | Tile standard, objects, variants, the Golden Scene |
| 05 | [Creature Identity and Behavior](05-creature-identity-behavior.md) | The Golden Creature, variants, brain |
| 06 | [Motion, Animation and VFX](06-motion-animation-vfx.md) | Clips, procedural motion, particles, ambient life |
| 07 | [Lighting, Camera and Environment](07-lighting-camera-environment.md) | Time of day, camera, wind, backdrops |
| 08 | [Economy, Rarity and Gacha](08-economy-rarity-gacha.md) | Passive points, rarity, eggs, unlocks |
| 09 | [UX/UI and Desktop](09-ux-ui-desktop.md) | Corner window, quality, Studio workflow |
| 10 | [Performance and Asset Production Standards](10-performance-production-standards.md) | Budgets, naming, checklists |
| 11 | [Technique Library](11-technique-library.md) | Reusable techniques with evidence, the research log |
| 12 | [World Scale and Creature Size](12-world-scale.md) | The metric standard, the creature size limit, object ranges, framing, how to check |
| 13 | [Hybrid Asset Pipeline and Specialist Skills](13-hybrid-pipeline-and-skills.md) | Authored versus procedural assets, the skill registry and what each skill proved |
| 14 | [Production Toolchain](14-production-toolchain.md) | Local setup, disposable fixtures, diagnostics, composition and specialist routing |
| 15 | [Physical World](15-physical-world.md) | Shared collision, route planning, support surfaces, movement and contact |
| 16 | [World Architecture, Camera & Performance Philosophy](16-world-architecture-camera-performance.md) | One persistent living world, modular world capacity and chunks, fixed orthographic camera and free navigation, adaptive runtime, desktop power, provisional targets |
| 17 | [Visual Direction: The Living Collectible Diorama](17-visual-direction-living-diorama.md) | Proposed visual quality standard (pending human approval): six pillars, Sakura Retreat as benchmark, light identities, signature living effects per habitat, motion and cost rules |

Decisions that shaped the foundation are recorded as short ADRs in [decisions/](decisions/README.md).

## Status of every content section

A section's `meta.status` moves **provisional** (where everything starts) → **candidate** (proposed in the review
queue, or an approved section that was edited again) → **approved** (only a human can set this, in the Studio).
The approved snapshot stays the standard until a newer version is approved.

<!-- bible:begin status-table -->
| Section | File | Governing chapter | Status | Version |
|---|---|---|---|---|
| `standards` | `content/standards.json` | [10-performance-production-standards.md](10-performance-production-standards.md) | provisional | 1 |
| `palette` | `content/palette.json` | [03-geometry-material-color.md](03-geometry-material-color.md) | provisional | 1 |
| `materials` | `content/materials.json` | [03-geometry-material-color.md](03-geometry-material-color.md) | provisional | 1 |
| `tiles` | `content/tiles.json` | [04-tiles-objects.md](04-tiles-objects.md) | provisional | 1 |
| `objects` | `content/objects.json` | [04-tiles-objects.md](04-tiles-objects.md) | provisional | 1 |
| `scene` | `content/scenes/forest-glade.json` | [04-tiles-objects.md](04-tiles-objects.md) | provisional | 5 |
| `creature` | `content/creatures/curlet.json` | [05-creature-identity-behavior.md](05-creature-identity-behavior.md) | candidate | 3 |
| `animation` | `content/creatures/curlet.anim.json` | [06-motion-animation-vfx.md](06-motion-animation-vfx.md) | candidate | 1 |
| `behavior` | `content/creatures/curlet.behavior.json` | [05-creature-identity-behavior.md](05-creature-identity-behavior.md) | candidate | 1 |
| `environment` | `content/environment.json` | [07-lighting-camera-environment.md](07-lighting-camera-environment.md) | provisional | 1 |
| `economy` | `content/economy.json` | [08-economy-rarity-gacha.md](08-economy-rarity-gacha.md) | provisional | 2 |
| `collection` | `content/collection.json` | [08-economy-rarity-gacha.md](08-economy-rarity-gacha.md) | provisional | 1 |
| `families` | `content/creatures/families.json` | [05-creature-identity-behavior.md](05-creature-identity-behavior.md) | provisional | 2 |
| `desktop` | `content/desktop.json` | [09-ux-ui-desktop.md](09-ux-ui-desktop.md) | provisional | 1 |
| `techniques` | `content/techniques.json` | [11-technique-library.md](11-technique-library.md) | provisional | 4 |
| `skills` | `content/skills.json` | [13-hybrid-pipeline-and-skills.md](13-hybrid-pipeline-and-skills.md) | provisional | 3 |
<!-- bible:end status-table -->

## How a standard changes

1. **Edit** in the Studio (or the JSON). The working channel (`content/`) is the sandbox: it saves to disk and
   the running desktop window hot-reloads it.
2. **Check.** `npm run check` runs typecheck, schema and cross-reference validation, canonical formatting,
   generated schemas, Bible sync and the tests.
3. **Propose.** Create a *candidate* (Studio, Review & Approval, or `POST /api/candidates`) with screenshots:
   the scene at day, golden hour and night; creatures as a variant lineup, a flat-ink silhouette and a portrait.
4. **Decide.** A human compares the candidate with the references and any approved Golden References, then
   approves or rejects it. Approval snapshots the sections into `approved/`, logs the decision, and copies the
   screenshots into `assets/golden/`. Rejection moves the candidate, with its reason, to `rejected/`.
5. **Stand by it.** From then on the approved snapshot is the standard. A change is a new candidate.

## Repository map

| Path | What |
|---|---|
| `content/` | Working channel: canonical JSON for every section |
| `approved/` | Human-approved snapshots, `approvals.jsonl`, and approved candidates |
| `candidates/`, `rejected/` | Review queue, and rejected candidates with their screenshots |
| `assets/references/` | Third-party mood references (qualities only) |
| `assets/golden/` | Screenshots of approved Golden References |
| `bible/` | These chapters and `decisions/` (ADRs) |
| `.claude/skills/` | Project skills: ours (`pocket-biomes-techniques`) and the registered third-party specialist skills (text only, pinned, licences in `_third_party/`) |
| `schemas/` | JSON Schemas generated from the zod schemas |
| `src/core/` | Pure logic shared by everything (schema, tiles, navigation, animation, brain, economy, validation) |
| `src/render/` | Three.js builders (materials, terrain, props, creature, water, sky, lighting, effects, ambient) |
| `src/world/` | `PocketWorld` and `CreatureAgent`, the one runtime |
| `src/studio/`, `src/desktop/`, `electron/` | The Studio, the desktop page and the desktop shell |
| `locales/`, `src/i18n/`, `electron/i18n.cjs` | Thai (ไทย) + English localization: feature/domain catalogs, canonical locale config, pure typed engine, content key helpers/validation, shell loader |
| `docs/localization/` | [Localization Standard](../docs/localization/LOCALIZATION_STANDARD.md), [Thai glossary](../docs/localization/GLOSSARY.md), review, rendered visual + performance evidence |
| `tools/` | CLIs: validate, format, schema and Bible generation, content I/O, skill registry (`skills.ts`) |
| `reports/` | Measured results: soak tests, desktop performance, hot-reload end-to-end |

## Glossary

- **u (unit):** the world unit; sizes are relative to the creature, see chapter 03.
- **Tile, cell, level:** a tile is a rounded square slab; its surface is a grid of cells; level is its elevation step.
- **Slot, anchor:** a named spot on a tile where an object can be placed; an anchor is a named point on an object (a perch, a rest spot).
- **POI:** a point of interest the creature can walk to, derived from object anchors and tile surfaces.
- **Variant:** a cosmetic version of an object or creature (colour, finish, petals). Variants never change footprint or navigation.
- **Finish:** the creature surface treatment that presents rarity (matte, pearly, starlit).
- **Channel:** `working` (editable, `content/`) or `approved` (human-approved snapshot, `approved/`).
- **Candidate:** a proposed change with screenshots waiting for a human decision.
- **Golden Reference:** an approved screenshot that defines the target look; new content is judged against it.
- **Dewdrop:** the passive currency (chapter 08).
- **Locale, catalog, key, fallback:** a locale is a supported language tag (`th-TH`, `en-US`); catalogs are flat
  key→message JSON files grouped by feature/domain under `locales/<locale>/`; keys are stable semantic identifiers
  (`creature.curlet.name`), never translated text; fallback goes requested locale → English → a safe friendly
  sentence, never a raw key (ADR 0069, [Localization Standard](../docs/localization/LOCALIZATION_STANDARD.md)).
- **Player progression is sacred:** everything a player earned, chose, collected, arranged or wrote lives only in the
  versioned player-data envelope under `%APPDATA%\Dioramates` (never in the application/install/repository directory),
  with stable IDs, atomic writes, bounded rotating backups, ordered grant-free schema migrations, explicit recovery and
  player-controlled export/import. Installer, update and future-content work must preserve it. See the permanent
  [Save and Release Standard](../docs/persistence/SAVE_AND_RELEASE_STANDARD.md), [architecture](../docs/persistence/ARCHITECTURE.md),
  [ADR 0070](decisions/0070-persistence-release-architecture.md), ch. 08 progression rules, ch. 09 About/tray/update UX and
  ch. 10 Definition of Done. A **save schema version** (currently 5), **application SemVer** (currently 0.2.0) and
  **content catalog digest** are independent. The digest is computed from the current content tree by
  `electron/app-info.cjs`; only package.json owns app version.
  Portable backups are strict save-only containers, not cloud sync or tamper-proof storage; online update checking is
  implemented but unconfigured until a real hosted/signed release feed exists; manual NSIS installer updates are the
  supported update path.

