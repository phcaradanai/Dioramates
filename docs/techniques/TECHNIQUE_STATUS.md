# Technique R&D status board

> **Final single-main status (2026-12-16 cleanup — authoritative for this workstream):** `research/technique-rnd` is archived and retired; its useful learning knowledge is integrated into `main`. The active main Technique Library has **51 records (35 trial, 9 studied, 5 validated unchanged, 2 rejected)**. Of the five IDs from this R&D run, four were integrated with their original `studied`/`rejected` status; `procedural-caustic-light-network` is `studied` **archived-research metadata only** on main — its prototype code is NOT in the main runtime and was never validated. The sections below are preserved as the historical R&D run record; phrases such as “branch not merged”, “40 techniques”, “trial” for the caustic prototype and “skill-use appended” describe that archived branch/worktree, not the final main baseline. Archive bundle: `C:\Users\phcar\Dioramates-recovery\20261216-1828-final-single-main\git\research-technique-rnd.bundle`, recovery ref `refs/recovery/20261216-final/research-technique-rnd`; restoration in that checkpoint's `archive/RESTORATION.md`.

Historical run header (branch retired): Updated: 2026-12-16 (Asia/Bangkok). Owner: lead orchestrator. Branch `research/technique-rnd` @ `C:\Users\phcar\Dioramates-worktrees\technique-rnd`, base local `main` `2fa1f298`. **Historical run status: research only on the original branch; see final archival/integration status above.** Art approval: none; `approved/`, `assets/golden/`, live content and player saves untouched. Register row: [INTEGRATION-STATUS](../consolidation/INTEGRATION-STATUS.md). Original branch decision record (numbered ADR 0041 on that branch; preserved only inside the archived bundle, not an active main ADR — current main ADR 0041 is Coral Lagoon).

## State vocabulary

| Mission word | What it means here | Machine representation |
|---|---|---|
| Discovered | In hash index, not inspected | `learning.status = "new-not-studied"` |
| Analyzed | Contact sheet and key/source frames actually opened with timestamps; confirmed/inferred/not-verified separated | `learning.status = "analyzed"`; plus `analyzed-archive` / `analyzed-archive-noise` for archive/noise decisions |
| Blocked | Audio transcription unavailable (no authorised local ASR/cloud); 0 embedded subtitles. Never a claim of narration. | Every item's `learning.transcription`; visible-frame analysis still proceeds |
| Candidate / backlog | Useful but not implemented, or deliberately deferred as out of scope | `studied` registry record and/or RND-Bxx backlog ID |
| Implemented / trial | Smallest opt-in implementation exists with raw evidence; still being judged | `trial`: only `procedural-caustic-light-network` new, **research branch only** |
| Runtime-checked | Exercised in real shared world / tests with measured result; not the same as validated or approved | `trial.measured` rows + experiment report |
| Validated | Measured improvement over control on this project with reusable code, evidence images, limitations | `validated`; **none added this run**; still not human approval |
| Human-approved | Human art/feature approval outside agent authority | **None claimed** |

## This run at a glance

- Inventory: **74 MP4s / 681,075,783 bytes**. vs prior: **48 unchanged/reused + 26 new extracted**, 0 modified, 0 duplicates. **74/74 now have verified learning annotations** (31 analyzed, 34 analyzed-archive, 9 analyzed-archive-noise, 0 new-not-studied). New: 398 keyframes, 26 sheets, 26 local audio tracks; cumulative 1,090 keyframes / 74 sheets. Transcription blocked throughout.
- Records on the archived R&D branch after run 2: **1 experimental trial + 2 studied + 2 rejected = 5 new**; 1 existing trial's sources extended. That branch's library was **40 techniques / 20 research sources / 5 validated (unchanged)**. **Final main registry:** **51 techniques / 20 research sources / 5 validated (unchanged)** — 35 trial (none added by R&D), 9 studied (3 from R&D metadata), 2 rejected; see [TECHNIQUE_INDEX](TECHNIQUE_INDEX.md) and `content/techniques.json`.
- Prototype experiments: **1** (procedural caustic network, isolated opt-in). Measured at **one habitat and four connected habitats**. No new production integration.
- Skills/tools actually used: first-party `continuous-technique-learning` loaded through skill tool and followed (read, incremental index, frame inspection standard, registry rules, handoff); first-party `.claude/skills/pocket-biomes-techniques/SKILL.md` read and followed (look-first mapping, honest statuses); registered third-party `threejs-visual-validation` loaded through skill tool and applied for fixed-input, isolation and quantitative ROI discipline on the prototype (a 5th real use appended to `content/skills.json`; not a full visual sign-off). Harness `ego-browser` skill guide read and the real CLI used for all Studio probing/captures; it is not a project-registered specialist skill and was not added to that registry. `tools/learning/technic-index.mjs` (read first, patched for stable IDs, actually executed), `node`, `sharp`, `npm run check/build`, Vite dev server, real Chromium via ego-browser. No third-party skill installed; no paid API; no video code executed; no external texture/repo downloaded.

## P0/P1 rendering and habitat techniques

| ID | Technique / idea | Priority | Source(s) | Mission state | Library status | Owner / next gate | Evidence |
|---|---|---|---|---|---|---|---|
| RND-01 | Procedural caustic light network in existing shallow water | P1 water/rendering | V58 | **Archived research prototype (original branch trial only; not in main runtime)** — measured in Studio Chromium; provisional art, never validated | main `procedural-caustic-light-network` **studied** (archived-research metadata only; no implementation in main) | Retired R&D archive. If ever restored for further work: art owner review, daylight/weather/palette coupling, real Electron Desktop + temporal checks; only then possible promotion. | [record](records/procedural-caustic-light-network.md) · [experiment + raw data](experiments/2026-12-16-procedural-caustic-light-network.md) |
| RND-02 | Shadow-proxy silhouette bodies for flat sprites | P0 shadow proxies / hybrid | V54 | **Analyzed → studied backlog**; no prototype | `shadow-proxy-silhouette-bodies` **studied** | Rendering/asset owner only if future billboards/impostors need cast shadows. Current 3D props real depth; overview no prop shadows. | [record](records/shadow-proxy-silhouette-bodies.md) · [analysis](analyses/2026-12-16-p0-p1-rendering-water.md) |
| RND-03 | Grass horizon occlusion culling | P0 grass optimization | V61 | **Analyzed → rejected for current Dioramates** with live measurements | `grass-horizon-occlusion-culling` **rejected** | Revisit only if scatter share becomes material or elevated terrain added. No runtime hook built. | [record](records/grass-horizon-occlusion-culling.md) · probes in `experiments/data/` |
| RND-04 | Canopy and cloud-modulated sun shafts | P1 lighting | V52 | **Forest Glade trial, refined v3** | `canopy-modulated-sun-shafts` **trial** | Layered amber→champagne silk ribbons with slow shimmer/sway, per-fragment cloud shade and 40 analytic motes inside lit envelopes; depth-tested, alpha-preserving. Two added draws, zero at night/rain, 60 Hz local sanity. Provisional pending human art review. | [record](records/canopy-modulated-sun-shafts.md) · [ADR 0062](../../bible/decisions/0062-silken-sun-rays.md) |
| RND-05 | Responsive grass spring/flatten/cut/regrow rules | P0/P1 grass interaction | V70 | **Analyzed → already implemented in substance**; optional cut/clippings only backlog | existing `shared-wind-field` (trial, sources extended); `reactive-surface-memory` | Existing `BendField` handles shared damped spring/trample. No new per-blade cut or clipping system; RND-B07 only if owner requests an interaction. | [P0/P1 analysis](analyses/2026-12-16-p0-p1-rendering-water.md#v70--this-grass-knows-where-you-are-and-it-only-takes-five-tiny-rulesblades-are-drawn-in-order-of-tmp4) |
| — | Crown-lobe procedural foliage clouds | P1 vegetation (policy) | V62 | **Analyzed → rejected for production trees** | `crown-lobe-foliage-cloud` **rejected** | Owner-tree reuse policy blocks generated replacements; no tree/bush geometry made. | [record](records/crown-lobe-foliage-cloud.md) |

## P1–P4 analysis-only dispositions (no production code)

| Video | Actual content | Priority | Decision | Persistent link / backlog |
|---|---|---|---|---|
| V50 | Stylized 3D meadow day–night; Sky Cloud Controller inspector cloud lit/shade/moon-rim colours + coverage | P1 lighting/sky | Backlog conditional; already mostly covered; desktop transparent hides clouds | [P1 analysis](analyses/2026-12-16-p1-art-color-lighting.md) · RND-B01 |
| V51 | Eight palette names; sampled photos greyscale, no recoverable colour recipes | P1 art | Archive vocabulary only | P1 analysis |
| V55 | Blender 2.5D promotional montage / Gumroad CTA; values illegible | P1 art (auto) | Archive/noise; misnamed "texture splash" | P1 analysis |
| V57 | Jellyfish diptychs + unlabelled blue-grey chips "Collecting Colors in Everyday Life" | P1 art | Archive mood reference; no hex | P1 analysis |
| V64 | Four composition guide cards: diagonal, golden ratio, symmetry, one point | P1 art | Already implemented for golden ratio/symmetry etc.; archive diagonal/one-point | P1 analysis |
| V65 | Four five-swatch warm/dusty hex palettes; analyst OKLCH check | P1 art | Backlog palette research reference only; no content/palette change | P1 analysis · RND-B04 |
| V67 | Painted before/after lighting stills warm local light/rim vs cool ambient; no UI | P1 lighting | Archive; principle already supported by materials/time keys | P1 analysis |
| V72 | Five graded looks Daytime/Golden hour/Neo Noir/Night/Window Light; two-light claim filename-only | P1 lighting | Already implemented time-key mood grading; archive setup claim | P1 analysis |
| V49 | AE crescent emblem glow/ray/grade cumulative breakdown | P2 VFX archive | Archive motion-design reference; no game VFX recipe | [P2 analysis](analyses/2026-12-16-p2-vfx-weather.md) |
| V53 | Film composition essay (leading lines…spiral), not tea-ritual VFX | P2 composition | Archive/misrouted; reference for composition owner only; no camera change | P2 analysis |
| V56 | Blender 3.6.4 magic beam sphere, emission/displace values | P2 VFX archive | Archive magic-only | P2 analysis |
| V59 | Real fireworks footage with social overlay | P2 archive | Noise; no technique shown | P2 analysis |
| V63 | AE "meteor cell fx — no plugin" caption/result cards | P2 VFX archive | Archive impact/magic-only; mask idea noted | P2 analysis |
| V66 | Painterly brush strokes + Grease Pencil Noise values + Kuwahara/vignette/CA compositor values | P2 VFX | Narrow backlog candidate: pooled world-space painterly accents only; full post stack rejected | P2 analysis · RND-B05 |
| V69 | Blender viewport "SCINTILLA" magic orb showreel | P2 archive | Archive; firefly orbit + opal/satin already exist | P2 analysis |
| V71 | Third-person action spell lightning/flash/haze | P2 weather auto-route | Archive combat-only, not weather code; no lightning added | P2 analysis |
| V60 | Third-person lock-on camera showcase with diagnostic overlays, no code | P4 camera archive | Archive only; fixed orthographic World Camera unchanged | [P3/P4 analysis](analyses/2026-12-16-p3-p4-collection-camera.md) |
| V68 | "Rare Pull" six-card poster with prescribed timing/count copy; only some tiles visibly animate | P3 collection game feel | Backlog RND-B06 capsule reward reveal only, reuse existing DOM/CSS hatch grammar; no gacha/odds change | P3/P4 analysis · RND-B06 |
| V73 | Motion-graphics legendary loot-card showcase; fictional odds/weapons | P3 archive | Core beat grammar already in egg hatch; archive heavy 3D/prismatic/RGB treatment | P3/P4 analysis |
| V74 | Buy-button A/B poster JELLY PRESS vs FLIP & SHATTER, escalating spend/coin fountains/JACKPOT/SOLD OUT | P3 UI archive | Reject as production pattern (ethics); no paid store/dark pattern added | P3/P4 analysis |

## Prototype evidence summary — archived caustic experiment only (not present in main runtime)

| Scope | OFF (uRndCaustic 0) | ON (uRndCaustic 0.50) | Verdict |
|---|---|---|---|
| Autumn Hollow solo High, habitat view 976×1032, 114/113 samples | FPS mean 59.979; CPU mean 4.733 ms; GPU mean 3.991 ms (p50 3.776, p95 6.545); calls mean 831.8; tris mean 1,048,650; JS heap 103.20 MB | FPS mean 59.991; CPU mean 4.666 ms; GPU mean 3.874 ms (p50 3.576, p95 6.511); calls mean 834.1; tris mean 1,056,135; JS heap 103.39 MB | No measurable overhead; no speedup claim; both at display cadence. 0.25–0.50 visually interesting, 1.0 over-bright risk. |
| Four connected habitats/36 tiles High world overview 736×1032 DPR0.9, 117/118 samples after warmup | FPS mean 60.465(min58.70); CPU mean 9.124 ms; GPU mean 8.613 ms (p50 8.007, p95 13.394); calls mean1,273.0; tris3,400,424; heap183.39 MB; GPU resource estimate459.20–459.23 MB | FPS mean60.613(min59.45); CPU mean8.560 ms; GPU mean8.443 ms (p50 7.926, p95 11.646); calls mean1,268.4; tris3,411,502; heap183.89 MB; estimate459.20–459.23 MB | No measurable regression; no speedup claim; no added call/texture/pass. JS heap and estimate are proxies, not process working set/VRAM. |
| Visual ROI, 22×15 open-water pixels, fixed single frames | Luminance mean167.5, SD6.94, gradient mean5.78, p9521.16 | At0.50: luminance177.8 (+6.1%), SD16.28 (+135%), gradient14.44 (+150%), p9534.47; at0.25:167.7/9.59/7.29/24.40 | Descriptive single-frame measurements; not perceptual score; provisional agent review only. |

**Why not validated:** no measured superiority over a control for player value, no human art review, no Electron Desktop/transparent-window test, no full temporal/flicker sweep or leak soak, and the experimental uniform branch is always compiled. See [experiment limitations](experiments/2026-12-16-procedural-caustic-light-network.md#6-what-this-does-and-does-not-establish).

## Game Bible and integration boundary

- No validated production standard emerged, so **no approved/pastel/art-direction/performance target or Game Bible normative chapter text was changed**. At final integration `npm run bible:sync` regenerated only the machine mirror of `content/techniques.json` in Bible chapter 11, now showing 51 records including the curated R&D metadata. The archived branch ADR 0041 was not applied to main (current main ADR 0041 is Coral Lagoon); no experimental status is a production rule.
- During the original R&D run `main` and the production Habitat workstream were not edited by that branch. Final cleanup then integrated the safe research knowledge into main: stable-ID indexer, 74-video index and learning analyses, four knowledge/rejected technique records, archived-caustic metadata as `studied` only, and the V70 wind-source note. The caustic shader hook, the branch's skill-use registry delta and branch ADR remain only in the verified external bundle; no validated or trial implementation from R&D is present in main.
- No new human approval exists or was simulated. Approved counts/art snapshots/asset golden untouched.
