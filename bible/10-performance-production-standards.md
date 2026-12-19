# 10 · Performance and Asset Production Standards

A cozy idle game is judged by how little it costs to leave running. This chapter holds the budgets, the naming
conventions and the definition of done for each kind of asset. Budgets are **measured**, not hoped for.

## Budgets

The numbers below are the standard. They are checked live in the Studio's Performance workspace (frame cost,
draw calls, triangles) and by the desktop self-test, which writes `reports/perf-desktop.json` per quality tier.

<!-- bible:begin budgets -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `performance.budgets.sceneTriangles` | 220000 |  |
| `performance.budgets.creatureTriangles` | 14000 |  |
| `performance.budgets.drawCalls` | 260 |  |
| `performance.budgets.jsHeapMB` | 140 |  |
| `performance.budgets.idleCpuPercent` | 4 |  |
| `performance.budgets.memoryMB` | 450 |  |
<!-- bible:end budgets -->

How budgets are met:

- **Instance everything repeatable.** Grass, flowers, pebbles and leaves are instanced; props that repeat share
  geometry and materials.
- **Pay for shadows once.** One shadow-casting light, a bounded shadow region, a small map on lower tiers.
- **Cheap post.** Ambient occlusion only on the tiers that can afford it; no other post effects.
- **Adapt, do not stutter.** Frame rate and quality follow the window's phase and its own measured frame time
  (chapter 09).
- **Rendering stops when nobody can see it.** Hidden windows do not render.
- **Measure at the edge.** Test the worst case: the biggest scene, night with fireflies, the highest tier.

## Measuring

| What | How | Output |
|---|---|---|
| Frame cost, calls, triangles, heap | Studio → Performance, live | on screen, sparkline |
| Behaviour and world health over simulated time | Studio → Performance → *Soak*, or `src/world/soak.ts` | `reports/soak-*.json` |
| Real desktop window per tier (CPU, memory, frame time, **GPU time**) | `npm run perf:desktop` | `reports/perf-desktop.json` |
| One tier or phase, for an A/B (`--tiers=medium,high --phases=active --out=run.json`) | `electron . --selftest=30 …` | the file named by `--out` |
| Two builds side by side, from the median of alternating runs | `node tools/perf-compare.ts --a a1.json,a2.json,a3.json --b b1.json,b2.json,b3.json` | a markdown table (`reports/m02/perf-comparison.md`) |
| Where the triangles and draw calls go (counted from the buffers) | Studio → Performance → *Scene diagnostics* | on screen |
| Studio save reaching the running window | `npm run e2e:hotreload` | `reports/e2e-hotreload.json` |
| Click-through: empty desktop passes the mouse, the diorama takes it | `npm run e2e:clickthrough` | `reports/e2e-clickthrough.json` |
| Everything that does not need a window (content, tiles, nav, brain, economy, Bible sync, approval guard) | `npm run check` | terminal |

A soak report must show: no non-finite positions, no samples off the navigation grid, every behaviour firing, and
a believable day/night rhythm. Report files are versioned: they are the measured results a reviewer reads.

### How a comparison is made

A gain is only claimed with its metric, its tiers and its method (ADR 0019). The method:

1. **Wall-clock is not cost.** A window at 60 fps spends about 2.5 % of one core; the frame time the page measures is
   mostly waiting. The GPU side is read from the GPU timer (`gpuMs`), the process side from CPU % and memory.
2. **Never compare a run with a file from another day.** The same build moves by tens of percent with the machine's
   state (clocks, whatever else uses the GPU). Two builds are run alternately (A B A B A B) in the same minutes, with the
   Studio tabs parked, at least three rounds, and the table shows the median (`tools/perf-compare.ts`).
3. **Compare content and geometry variants inside one page**, alternating, simulation paused, warm-up discarded
   (`reports/m02/gpu-diet-ab.json`). Cross-process GPU time varies by about 25 % between runs on this iGPU, in-page
   alternation by a few percent.
4. **Count before optimising, look after.** Where the triangles go: Scene diagnostics. Whether the picture changed:
   pixel difference on one frozen frame plus close-ups, before and after.
5. **The idle cost is the product.** Active-phase numbers are the ceiling; the idle and background phases are what a
   player pays all day (budget `idleCpuPercent`).

## Naming

<!-- bible:begin naming -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Kind | Convention |
|---|---|
| `objects` | snake_case, category first (tree_round, rock_cluster) |
| `materials` | snake_case by role (leaf_a, mush_cap) |
| `palette` | group_role (grass_top, sky_day_top) |
| `variants` | single lower-case word (green, autumn, sakura) |
| `tiles` | snake_case (meadow, path_corner) |
| `clips` | camelCase verbs (happyHop, sitDown) |
<!-- bible:end naming -->

## Definition of done

**Any content change**

- [ ] `npm run check` passes: typecheck, validation, canonical formatting, generated schemas, Bible sync, tests.
- [ ] No literal colours, no unknown references, no validator errors; warnings explained.
- [ ] Numbers live in content; the Bible chapter's generated block shows them.
- [ ] **Localization:** every player-facing name, description, line and UI string added or changed has complete Thai
  (`th-TH`) and English (`en-US`) catalog copy, explicit stable localization keys in the definition (`nameKey`,
  `descriptionKey`, …), valid interpolation/ICU parameters and no hardcoded player-facing text. `npm run i18n:extract`,
  `npm run i18n:check` (inside `npm run check`) and `npm run i18n:report` pass/are refreshed. Neither translation
  existence nor automated parity is human linguistic or visual approval: record those human review steps separately.

**A tile type**

- [ ] Passes the tile standard in all four rotations; seams match with every intended neighbour.
- [ ] Rearranged, rotated and re-levelled in the Studio with **Seams** and **Nav** on: no broken edge, one island.
- [ ] Candidate with day, golden hour and night screenshots.

**An object**

- [ ] Rounded parts, library materials, footprint, anchors, default variant.
- [ ] Variant swap test passes for every variant (the validator enforces it).
- [ ] Reads in flat ink; matches the palette limits.

**A creature**

- [ ] Within the creature standards (size, face line, feature budget).
- [ ] Lineup and flat-ink silhouette shots show every colour is recognisable.
- [ ] Behaviours fire in a soak run; clips cover idle, walk, rest and sleep.

**An effect**

- [ ] Has a cause, bounded pooled state and numbers in content. A contact effect uses the animation contact, not a timer.
- [ ] Frame cost checked at the highest tier at night.
- [ ] For reactive surfaces, review dry, settled rain, autumn and settled snow with the same tier and framing.
  Record CPU frame/update time, GPU time, draws, triangles, memory and contact counts. A short smoke run is not an
  alternating benchmark or a desktop stability soak. Test state bounds, cleanup, steps across seams and save migration separately.

**A standard change**

- [ ] Proposed as a candidate with screenshots; approved by a human; never edited in place after approval.

**A player-facing feature or content item (localization Definition of Done)**

- [ ] Every player-visible surface is catalog-driven in both Thai and English: headings, buttons, tabs, tooltips,
  `title`/aria-label, toasts, dialogs, empty/loading/error/recovery copy, tray and native Electron dialogs, content
  names/descriptions, gacha/shop/reward text, dialogue, events, achievements and player-facing diagnostics. Only
  approved brand/canonical/acronym or developer-only literals are exempt.
- [ ] Copy uses semantic keys, named parameters and locale-aware plural/format helpers — whole sentences, never
  concatenated translated fragments. Translated display text is not used as an identifier, save field, branch or lookup;
  new dynamic data carries stable IDs or structured message refs, with legacy text still readable.
- [ ] Thai copy follows [the Localization Standard](../docs/localization/LOCALIZATION_STANDARD.md) and
  [GLOSSARY.md](../docs/localization/GLOSSARY.md): warm original Thai voice, consistent terminology, natural word order,
  classifiers/plurals, preserved canonical identities and emotional nuance. Thai fits Mini/Standard/Max, tooltips,
  buttons/chips and error states without clipping vowels/tone marks, overlap, unreadable size or truncation.
- [ ] Language switching is immediate and reactive without world rebuild, restart or save mutation; preference persists
  in shell settings; first-launch system detection and English fallback work; native endonyms are shown.
- [ ] Typography uses the locally bundled Thai face (or an explicitly evaluated/licensed addition) with Thai-only
  overrides; offline rendering, mixed Thai/English and Thai name input are verified. New Canvas/Three.js/texture text
  needs an equivalent Thai-capable path and evidence.
- [ ] Automated gates pass: `npm run check` including `i18n:check`, relevant locale/content/shell tests, and real
  Electron English regression checks. Real rendered Thai + English screenshots cover affected sizes/modes (normal,
  minimum, compact idle/Companion, expanded world, relevant scaling) and the surfaces in
  [VISUAL_VERIFICATION.md](../docs/localization/VISUAL_VERIFICATION.md).
- [ ] Human review status is explicit: Thai linguistic review and visual acceptance remain pending/recorded separately
  from automated results; do not mark content or translations approved because coverage is 100%.

**Persistent player data, updates and release candidates (PLAYER PROGRESSION IS SACRED)**

- [ ] Read and follow the [Save and Release Standard](../docs/persistence/SAVE_AND_RELEASE_STANDARD.md) and
  [ADR 0070](decisions/0070-persistence-release-architecture.md). Player-owned state is persisted from the actual
  implemented save contract; no transient renderer/world objects are serialized and no gameplay is invented.
- [ ] Any new persisted field is added to the versioned envelope/payload contract with additive defaults, runtime
  normalization, round-trip and migration tests. Stable IDs — never translated names, labels, positions or indices — are
  the identity; renames/removals keep ownership or use an explicit human-approved mapping/migration with no silent
  deletion or rarity change.
- [ ] Any save-shape change bumps the save schema version independently of the app SemVer and automatically-generated
  content digest; all older supported versions have a deterministic, validated, grant-free sequential migration with
  pre-migration backup, failure preservation and idempotent retry tests. A newer-schema save is protected by a localized
  retry/update screen and is never quarantined or overwritten; a fresh profile is offered only after verified quarantine
  of an unreadable primary and explicit player confirmation.
- [ ] Value commands/offline grants keep commit-before-acknowledgement; other changes are debounced/periodic, never
  serialized per frame. Writes are atomic, backups rotating and bounded (last-good, checkpoints, daily, pre-migration,
  pre-update, pre-import), corrupt bytes are preserved, recovery picks the newest valid compatible copy and tells the
  player in Thai and English, and no recovery path silently resets.
- [ ] Offline progression, receipts, currency, creatures, habitat/ownership, memories and settings survive legacy
  migration, export/import, restart, upgrade, uninstall/reinstall and interrupted saves. Compensation/conversions (if
  ever approved) are explicit, versioned, audited and non-duplicating; install/migration time is never creation time.
- [ ] Portable exports contain only strict backup metadata + save data + embedded verified snapshot pictures (no logs,
  secrets, shell settings or machine paths); imports validate size/schema/integrity, require explicit confirmation,
  keep a pre-import/quarantine copy, preserve the existing save on failure and continue the imported identity/revision.
  Never describe local saves as tamper-proof or as cloud sync.
- [ ] App version is `package.json` SemVer only and agrees across Electron, PE metadata, installer artifact, tray
  tooltip/menu/dialog, About & Updates, release manifest and release notes. Tray and About show only real capabilities;
  new Thai/English copy passes `i18n:check` and has recorded human-review status (not claimed approved).
- [ ] `npm run check` and the persistence/performance microbenchmark are green. The real production pipeline produces
  the NSIS installer; `npm run release:check` records manifest/notes/artifact facts truthfully (including `NotSigned`
  and unconfigured online feed status). Real installed verification covers clean install/relaunch, in-place upgrade,
  legacy-save migration, corrupt-primary recovery, uninstall-preserve + reinstall-recover and interrupted save using
  isolated test profiles — never a real player/developer production save. If real install testing is unavailable it is
  a release blocker, not a pass.
- [ ] Full FPS/soak evidence for the candidate is either recorded or explicitly listed as an open release-readiness item;
  persistence microbenchmarks/backup bounds are not presented as an FPS claim. Signing credentials, hosted update feed
  and any online self-service update are tracked as separate blockers/setup, never fabricated.

## Files and formats

- Content is canonical JSON in the repo's compact format (`npm run format` rewrites, `format:check` verifies).
  Short arrays stay on one line so diffs are readable.
- Every content file declares `$schema`; the JSON Schemas in `schemas/` are **generated** (`npm run schemas`)
  from the zod source and never edited by hand.
- Generated Bible blocks are rewritten by `npm run bible:sync`; never edited by hand.
- TypeScript uses erasable syntax only (it runs directly under Node's type stripping): no enums, namespaces or
  constructor parameter properties; type-only imports use `import type`.
- Reports and screenshots are written by tools into `reports/`, candidates into `candidates/`; none are hand-edited.

## Hybrid 2.5D technical art (ADR 0028)

### Representations and selection rules

| Rep | What it is | Use when |
|---|---|---|
| `mesh` | original geometry and material textures | default for the four supplied trees, including rotating cameras |
| `billboard` | one camera-facing frame | distant, fixed views only |
| `multiview` | nearest of N baked azimuths | evaluate for distant assets; switches can pop |
| `blend` | cross-fade between two adjacent atlas views | diagnostic; unrelated branches can overlap |
| `layered` | blended atlas views with optional wind | diagnostic, not the production tree default |
| `auto` | nearest-view sprite or source-faithful mesh | opt in only after a matched visual review |

Use the simplest representation that reads correctly at the real window size; measure before promoting (Studio → Hybrid 2.5D).
Switching representation touches only the display children of a prop: position, collider, navigation, anchors and saves are unchanged.

### Bake recipe (`tools/trees/bake.mjs`, presets in `tools/trees/impostor-presets.json`)

- Orthographic Eevee capture in Blender, 16 tree azimuths, 33 degrees elevation, ground-aligned metric pivot.
  Choose pixels **per view** in Studio. With the 4×4 tree layout a 512 px view yields a 2048×2048 atlas.
- Colour stores linear-premultiplied base colour encoded as sRGB. Normal/depth stores camera-space normals in RGB
  and linear depth in alpha; it is data, not sRGB colour or coverage. Use lossless PNG for fidelity comparisons.
- Transparent frame gutters and bounded colour footprints keep adjacent views isolated. Data samples are nearest without
  mipmaps; colour can use guarded trilinear filtering. Normals are re-lit; no lighting or shadow is baked into base colour.
- `look`, `motion` and `anchors` in `impostor.json` survive re-bakes. Atlas PBR uses representative scalar values, not the
  source per-texel roughness and metallic maps; keep the mesh when those differences matter.

### Camera, projection and depth

- `auto` uses projected device pixels per usable view texel and pitch error, with hysteresis. The mesh is available
  before switching. Only one representation and its shadow caster are visible at a time; no Bayer handoff.
- Compare with wind, cutaway and depth reconstruction off first. Re-enable these independently to separate their effects.
- `environment.haze.density` (default 0) blends distant surfaces toward the horizon colour for layered depth; parallax is real perspective.
- The quad faces the camera, is rebuilt from the pivot each frame, and compensates vertical foreshortening for the live pitch so
  the tree keeps its metric height and its feet stay on the ground.
- Depth writing and depth reprojection are separate preview choices. Reprojection cannot recover foliage hidden in the source view.
- GTAO excludes sprites because its override pass does not reconstruct their masked, camera-facing geometry.
- Shadows: crown/trunk proxy for sprites, source geometry for meshes. Pivot, position and collision are representation-independent.

### Motion and attachment

- `layered`: crown sheared by a height-weighted wind term, roots held (`rootHold`), per-asset phase. Gentle by default.
- `mesh` has no wind yet (a skinned lab runtime exists, paused). Do not force one technique on every asset.
- Attachment anchors (rest, perch, leaf emission) are asset-local metres on the object, independent of the visible sprite, so
  rain, leaf and creature systems stay causally tied to world state.

### Historical budgets (old bake and decimated mesh; not current fidelity targets)

| | mesh (A) | impostor (B–E) |
|---|---|---|
| scene triangles (4 trees, hero) | 2.50M | 0.58M |
| draw calls | 523 | 531 |
| per-tree atlases (GPU) | 16 MB texture + geometry | 8 MB |
| per-tree file | 10.4–12.6 MB | 0.34–0.42 MB |
| CPU frame, median / p90 (software GL) | 9.5 / 19.7 ms | 4.7–5.5 / 6.1–8.7 ms |

These historical numbers are not evidence of visual parity. Re-measure runtime cost after a representation passes matched desktop,
Studio, zoom and orbit comparison against the source.

### Human approval

Every baked asset, preset and camera range stays `provisional`. A human approves in the Studio Review panel; agents never do.
