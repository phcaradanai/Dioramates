# Technique discovery & applicability matrix — `game-learning/technic` (48/48)

Run: 2026-12-15. Evidence: [video-index.json](video-index.json) (hashes, metadata, timestamped frames), [ANALYSIS.md](ANALYSIS.md) (observed details), [BACKLOG.md](BACKLOG.md). Local per-video contact sheets + 692 frames + audio: `C:\Users\phcar\Dioramates-recovery\20261215-1600-video-learning\`; detailed P2/P3 notes: local `research/video-analysis-p2-p3.md`.

## Lifecycle vocabulary and honest status mapping

The mission asks for distinct **Discovered / Analyzed / Blocked / Candidate / Implemented / Runtime-validated / Human-approved** states. The shipped Technique Library schema (ADR 0013) deliberately supports only `studied / trial / validated / rejected` plus measured evidence, so we keep that schema unchanged and map as follows:

| Mission state | Meaning in this run | Technique Library / register representation |
|---|---|---|
| **Discovered** | In the hash index; nothing inspected yet | `learning.status = "new-not-studied"` |
| **Analyzed** | Contact sheet/frames actually inspected with timestamps and confirmed/inferred/not-verified notes | index `learning.status = "analyzed"`, `"analyzed-archive"`, `"analyzed-archive-noise"`; detailed reports |
| **Blocked** | Audio narration not transcribed (no authorised local ASR; 0 embedded subtitle streams) — visible evidence still analyzed | every index item `learning.transcription = "blocked: ..."`; no narration claims made |
| **Candidate** | Useful, applicable, but not implemented (or deliberately deferred to avoid unrelated features/renderer changes) | `techniques.<id>.status = "studied"` (backlog); or P1/P3 backlog `P2P3-Bxx` |
| **Implemented** | Smallest practical change is in the task branch with code/content/assets and evidence | `techniques.<id>.status = "trial"` with implementation files/parameters/evidence |
| **Runtime-validated** | Actually exercised in Studio/Desktop/tests/perf with measured result at this revision | trial record measured rows + `reports/sakura-retreat/`; **never auto-promoted to `validated` without with/without benchmark** |
| **Human-approved** | Owner has explicitly approved the art/feature | **None claimed.** `approved/` and art status untouched; all Sakura/tech work remains provisional |

## P0 — Current habitat production (8)

| ID | Source (duration) | Observed (timestamps in ANALYSIS.md) | Existing Dioramates capability | Decision / lifecycle |
|---|---|---|---|---|
| V03 | `6 waters, 1 shader` (13.7 s) | Six named water presets on one diorama; same geometry/light; colour/clarity/foam/reflection change (1.7–13.1 s); showcase, no code. | `src/render/water.ts` shared water material; palette shallow/deep/foam, depth colour, shoreline foam, `PB_WATERFLOW` streaks, rings, wind, floating petals; tile `waterShape`/`waterFlow`. | **Already implemented** — verified in Sakura's linked spring→stream→pond; no second shader. Analyzed. |
| V34 | `make easy texture ground` (60.2 s) | Pixel-art pack showcase: low-frequency green ground patches, dirt/path blending, borders, tree overlay, weather/time overlays (2.5–57.7 s); no code. | Terrain caps + `ground-shade-bake`, turf/contact shading, surface codes/scatter, shared weather. | **Already implemented** — idea only; no habitat-specific ground repaint. Analyzed. |
| V36 | `moving water lake` (19.2 s) | Scrolling river flow with bright foam streaks/rapids around rocks, day→dusk, no captions/code (0.8–13.6 s). | Shared water + `waterfall_sheet` flow foam; existing water tests. | **Already implemented**; study-only. Analyzed. |
| V37 | `Shrine procedural generative model in Niwa` (67.5 s) | Japanese modular kit (torii/shrine/teahouse/fence/trees/pink sakura/pond) composed on a grid; Build/Spawn/Processing panel; Time/Weather/Season controls on same map (2.8–64.7 s). | Modular 3×3 scenes, 9 tile blueprints, prop kit, owner trees, shared environment, palette. | **Implemented (trial)** → `modular-kit-diorama-composition`; Sakura scene/tests/Studio evidence. Not a runtime procedural generator. Analyzed. |
| V39 | `waterfall VFX breakdown` (28.2 s) | Layers isolated: bent plane, stretched UVs, noise2, blend noise1, add, opacity noise, displacement, deformed disk, foam2, rainbow (1.2–29.0 s). | `waterfall_sheet` flow shader, `basin_water`/foam materials; `bamboo_spring` GLB. | **Implemented (trial)** → `layered-waterfall-sheet`; asset + Studio evidence. No new shader. Analyzed. |
| V40 | `Instanced rendering Part 3` (110.3 s) | 1M flowers/1 draw call; per-instance mesh/shader/textures/values; wind flag, palette/outline variants, flower-type table, one shader (4.6–106.3 s). | `instanced-vegetation-clusters` + scatter InstancedMesh, shared wind, palette/ground bake. | **Already implemented**; one-off hero props stay authored GLBs. Analyzed. |
| V41 | `water mirrors the trees and characters` (50.9 s) | Pixel-art mirror reflection in pond: extra picture of tree, weaker with depth, moves/ripples, small rings (14.8–48.8 s); no code. | Current shared water has depth colour, foam, rings, petals; no planar reflection pass. | **Candidate → backlog** `stylized-planar-reflection` (studied). Not implemented; would be renderer/water change + perf risk. Analyzed. |
| V43 | `Winter uses same map/objects as summer` (74.2 s) | Renderer-driven snow depth on roof planes/chimneys/gables/paving; shielded parts excluded; blizzard; dimmer/warmer lantern glow at night (3.1–67.5 s). | `reactive-surface-memory`, snow accumulation, `snowCatch`, `nightEmissive`, weather cycle. | **Implemented (trial) → Runtime-checked (Studio)** → `owner-material-snow-catch` on 14 new Sakura materials; winter/snow capture verified. Analyzed. |

## P1 — Creature, weather, collection experience (8)

| ID | Source (duration) | Observed | Existing Dioramates capability / decision | Decision / lifecycle |
|---|---|---|---|---|
| V13 | Level up satisfying (45.0 s) | Slow fill → flash → light pillar + rings → chime → stats tick/slam (9.4–35.6 s). | Existing progression/collection feedback; not modified in H02. | **Candidate → backlog** `progression-feedback-stack`; studied as `telegraphed-anticipation-hold-feedback`. |
| V14 | Dialogue alive (39.2 s) | Typewriter, timed pauses, blips, angry text effects/shake, speaker bob (8.2–34.3 s). | Existing dialogue/UI code; no change in H02. | **Candidate → backlog** `dialogue-beat-timing`. |
| V15 | In-App purchases feel worth it (34.1 s) | Preview/try-on → purchase check → rarity card reveal → equip → before/after payoff (4.3–32.7 s). | No paid store; dark patterns rejected. | **Candidate → backlog** `store-reveal-payoff` (ethics: no real-money prompts added). |
| V16 | Mining satisfying (41.2 s) | Cracks telegraph → chips/dust → crunch → pick bounce/shake → break chunks + drops → ore glint (8.6–36.1 s). | No mining system; unrelated. | **Candidate → backlog** `telegraphed-impact-loot`; studied record covers timing grammar. |
| V26 | Hatching egg (51.0 s) | Six directed lines: Wobble/Crack/Hold/Pop/Look/Payoff with stated frame spacing; full-speed replay (14.9–44.6 s). | Dioramates already has egg-hatch collection flow/evidence; untouched in H02. | **Candidate → backlog** `egg-hatch-directed-beats`; studied record. |
| V29 | Level ups juicy (40.5 s) | XP orbs fill bar → glow/converge → burst → big text → reward deltas (11.8–35.4 s). | Existing progression feedback; not modified. | **Candidate → backlog** `progression-feedback-stack`; studied record. |
| V31 | Spin wheels juicy (45.6 s) | Wind-up → ease-out → ticks decelerating → suspense → jackpot burst (13.3–36.1 s). | Existing gacha/capsule UI not modified in H02. | **Candidate → backlog** `reward-anticipation-easing`; studied record. |
| V48 | 7 weather effects (90.7 s) | Rain splashes/ripples, thunderstorm flash, hail, snow accumulation, layered fog, wind bend/leaf blow, heatwave, rainbow (18.9–86.9 s). | M03 implements rain/snow accumulation/wetness/puddles/wind/leaf drift/overcast; Studio previews. | **Partially implemented**; snowCatch trial applied from V43/V48; hail/fog/heat/rainbow **Candidate → backlog** `multi-channel-weather-feedback`. |

## P2 — Depth & presentation (2)

| ID | Source | Observed (analyst; local report) | Applicability / decision |
|---|---|---|---|
| V18 | `how to 2d game get dept..` Coggly Town devlog (27.8 s) | Five labelled depth planes (sky/clouds → distant houses → near trees → village → foreground) at 3.47 s; relative parallax at 5.78/19.66 s; foreground grass counter-moves (15.04 s); hard warm/cool light masks at 10.41 s blended into planes at 12.72 s; proven in game camera 17.35–21.98 s. No DOF/blur. | **Candidate → backlog `P2P3-B01`** (study-first). Dioramates' real 3D diorama already has true parallax; no renderer change or blur added. |
| V19 | `How to make 2d to 3d with layer face` @DADDUDEV (31.9 s) | Card-layer foliage in a real-time 3D scene: overlapping lit leaf cards (3.99–11.97 s), inner blob cards (14.63 s), dark underside strata (17.29–19.95 s), trunk/mushrooms/flowers/grass base (22.61 s), reskin (25.27 s). Misrouted as depth conversion. | **Study-only → backlog `P2P3-B02`**. Guardrail: production trees are owner-supplied GLBs (ADR 0035); never replace them with card trees. Non-production R&D only. |

## P3 — Archive / future reference (30; no combat added to Dioramates)

| ID | Source (short) | Observed reusable idea / noise note | Backlog | Status |
|---|---|---|---|---|
| V01 | Six enemies, six ways to shoot | Ranged-enemy pattern taxonomy: kiting, lead, burst, fan/spread, charged lock-on, spiral turret; AI prompt promo framing but labelled behaviours shown. | B21 | Analyzed archive |
| V02 | AI disclosure filename (misrouted) | **Content is idle economy maths**, not disclosure: GDScript `cost = base*pow(RATE,level)`, RATE 1.12, income 1.0+level; price ×1.12 vs power ×1.15; payback chart; milestone sawtooth; prestige loop timing. Tiny digits read-risk flagged. | B12 | Analyzed; routed to economy owner as backlog only |
| V04 | Bow upgrade feedback ladder | Each upgrade tier adds a new visible channel (glow, runes, recharge/echo details) → escalation recipe. | B17 | Analyzed archive |
| V05 | arcane shield | Shield/aura decomposition: Fresnel rim + surface lattice + internal ribbons + impact displacement; Blender breakdown. | B16 | Analyzed archive |
| V06 | Area Attack Part 1 | Parameter poster comparing six area attacks: radius, damage, delay, knockback, cooldown etc. | B20 | Analyzed archive (poster) |
| V07 | Boss Intro Combos | Stacked boss-intro beats: slam + boss bar + camera/delay variants; comparison poster. | B20, B11 | Analyzed archive (poster) |
| V08 | Comment BUILD … 10 GitHub repos | Repo listicle / comment-BUILD marketing; no production technique. | — | Flagged noise |
| V09 | Comment MOVE … photo to retro character | Static AI camera-move / prompt-pack poster; no depth technique. | — | Flagged noise |
| V10 | Comment prompt … AI workflow | AI art tiers / prompt-pack promo; little reusable mechanics. | — | Flagged noise |
| V11 | Getting hit = 7 tricks stacked | Hitboxes, freeze/flash, 2-frame B/W impact, pushback, directional particles, health bar lag, mercy frames, low-health cue, final-hit cinematic. | B09 | Analyzed archive |
| V12 | Health bar is lying to you | Smooth drain, lagging orange chunk, colour states, pop/float/fade numbers, stacking, size, colour-by-type, crits, heal juice; some steps not captured by uniform frames (flagged). | B08, B09 | Analyzed archive (sampling gaps flagged) |
| V17 | Make you feel FAST | FOV 50°→75°, speed lines, camera lag, roadside props, wind/whoosh audio cue. | B05 | Analyzed archive |
| V20 | Gatling-style punch | Rapid multi-hit: limb smear streaks, ghost afterimages, one ring + impact per hit, escalating feedback. | B19 | Analyzed archive |
| V21 | Suiton water dragon | Chaining/charge → burst trail → impact sheet → lingering water residue; VFX lifecycle. | B10 | Analyzed archive (crossover VFX ideas) |
| V22 | Boomerangs feel good | Wind-up → spin blur → curved trail → ~0.1 s hit-freeze + big number → catch pop. | B22 | Analyzed archive |
| V23 | How to make chart immersive | Flat trading-bot dashboard product showcase (GROKBOT + JEV); no depth/parallax; UI mood only. | B14 | Flagged noise (not P2) |
| V24 | Damage numbers | Pop-in → arc → size encodes magnitude → crits → fade; stacking rules. | B08 | Analyzed archive |
| V25 | Enemy spawns | Warn telegraph → portal/ground swirl with sparkles → drop-in → ground shake → wake-up; arrival choreography. | B07 | Analyzed archive |
| V27 | Headshots | DING → SNAP → bigger number → hit-stop → helmet detaches/bounces (payoff object: buckler/bow feedback). | B18 | Analyzed archive |
| V28 | hit basic | Pixel animation ladder: linear → ease/secondary → exaggeration/anticipation comparison. | B04 | Analyzed archive |
| V30 | Shield breaks | Ripple on each hit → cracks accumulate → warning tint → shatter → stagger. Transferable to staged break/hatch feedback. | B06 | Analyzed archive (cross-check P1 hatch) |
| V32 | how to move sword slash | Five-step trail ribbon: trace tip path → arc → ribbon mesh → alpha-fade tail → tiled slash texture + pan gradient mask. | B03 | Analyzed archive (partial P2-adjacent trail) |
| V33 | Master Earth Elementalist | 8-step punchy attack: wind-up → cracks → raise → twist → impact → glow/embers → sound → shake/freeze → knockback. | B10, B11 | Analyzed archive |
| V35 | Fireballs satisfying | Cumulative layers: plain → +charge/rune → +sound → +recoil/trail → +scorch/smoke → +impact burst. | B10 | Analyzed archive (poster-style) |
| V38 | simple game pixel survival (misnamed) | *Fawndell* painterly game trailer; cozy lighting/camera mood only; not a pixel-survival tutorial. | B15 | Flagged noise/trailer |
| V42 | What players see vs what's happening | Promo devlog: grass streaming/coverage debug view vs final; Steam wishlist CTA. | B23 | Flagged noise (debug-view idea only) |
| V44 | Your AI game is boring | Prompt/workflow promo; only generic juice checklist retained. | B13 | Flagged noise/workflow |
| V45 | Boss fight entrance | 8-beat entrance staging (signal → camera → lighting → reveal → title). Transferable only to seasonal/legendary moment staging, no bosses. | B11 | Analyzed archive |
| V46 | Boss finally dies | 11-beat closure: slow-mo final hit, lingering glow, reward release, slow exit; some beats not captured (flagged). | B11 | Analyzed archive (sampling gaps flagged) |
| V47 | Dash looks like sliding | Wind-up → squash/stretch → sound → afterimages → speed lines → camera lead; final step not captured (flagged). | B05 | Analyzed archive |

## Summary

- **48/48** videos inspected by contact sheet and annotated; **692** keyframes extracted; **48** audio tracks extracted locally, **0** embedded subtitles, **transcription blocked** (no authorised local ASR) — no narration claims.
- **7** mostly marketing/workflow/trailer videos flagged; **V02** was misrouted by filename and is actually the most directly Dioramates-relevant economy-maths clip; **V19/V23** misrouted by title.
- **Already implemented / verified existing capability:** V03, V34, V36, V40 (and existing parts of V43/V48).
- **Implemented as trial:** V37 (`modular-kit-diorama-composition`), V39 (`layered-waterfall-sheet`), V43/V48 (`owner-material-snow-catch`) — all with code/content + evidence; none called `validated` without a controlled benchmark and none human-approved.
- **Candidates/backlog:** V41 planar reflection, six P1 feedback recipes, P2 depth/card-foliage, and 23 P3 archive items (including V02 idle-economy tuning routed to the economy owner). No combat, gacha, store, mining or dialogue systems were added.


---

## Run 2 matrix — 2026-12-16 (26 new, V49–V74; prior 48 rows above remain valid)

Vocabulary mapping is unchanged (analyzed/archive → studied or explicit reject; trial only with prototype+evidence; validated needs measured improvement over control; human-approved none). Full decisions/timestamps: [TECHNIQUE_INDEX](../../../docs/techniques/TECHNIQUE_INDEX.md) and the four new analysis reports.

| ID | Content actually observed | P | Existing capability / decision | Lifecycle |
|---|---|---|---|---|
| V49 | AE glowing crescent emblem additive layers/stroke/rays/glow/grade | P2 archive | Fireflies/stars/emissive pools exist; bloom post not allowed ortho; motion-design only | analyzed-archive |
| V50 | Stylized meadow day–night; cloud lit/shade/moon-rim colours by time in inspector | P1 | Time keys/sky already exist; constant cloud colour, coverage gap, desktop transparent hides clouds → RND-B01 conditional backlog | analyzed |
| V51 | Eight palette names; examples greyscale with unusable bars | P1 archive | Vocabulary only; no values recoverable | analyzed-archive |
| V52 | NOSTRA directional sun shafts, cloud openings, dust-in-light; 32-step atmosphere excerpt | P1 | No volumetric shafts; ortho AO-only/transparent overdraw risk → studied canopy-modulated-sun-shafts + RND-B02, no prototype | analyzed |
| V53 | Film composition essay nine guides | P2 archive | Misrouted from VFX; reference only; no camera change | analyzed-archive |
| V54 | NOSTRA shadow proxies: invisible silhouette/depth bodies, 2,335 bodies, bodyZ | P0 | Real3D props already depth-correct; overview shadows off → studied shadow-proxy-silhouette-bodies + RND-B03, no prototype | analyzed |
| V55 | Blender2.5D promo montage Gumroad CTA | P1 archive | Noise/promo; values illegible | analyzed-archive-noise |
| V56 | Blender magic beam flatten/ColorRamp/Emission/Displace | P2 archive | Magic-only; no beam system | analyzed-archive |
| V57 | Jellyfish diptychs + unlabelled blue-grey chips | P1 archive | Mood reference only; no hex | analyzed-archive |
| V58 | Blender fake caustics via scrolled caustic image texture on spot light gobo | P1 | Unknown texture licence not reused; procedural in-shader idea → original branch trial procedural-caustic-light-network (opt-in default0, measured Studio only); final main = `studied` archived-research metadata only, code not in main runtime | analyzed → trial on archived branch; studied metadata on main |
| V59 | Real fireworks footage social overlay | P2 archive | Noise; no technique | analyzed-archive-noise |
| V60 | Third-person lock-on camera showcase + diagnostics | P4 archive | Contradicts fixed ortho World Camera; no change | analyzed-archive |
| V61 | Hillside grass horizon occlusion culling compute HUD ON skips | P0 | Live probes scatter≤0.94% triangles/1.07% calls, flat tiles no horizon → rejected current scope grass-horizon-occlusion-culling | analyzed → rejected |
| V62 | Fluffy tree crown lobes→dense leaf cloud→growth trailer | P1 | Owner-tree reuse policy forbids generated replacement trees → rejected crown-lobe-foliage-cloud; study-only | analyzed → rejected |
| V63 | AE meteor cell fx caption/result cards, lobe+circles invert mask | P2 archive | Impact/magic-only; no meteor system | analyzed-archive |
| V64 | Composition guide cards diagonal/golden ratio/symmetry/one point | P1 | Golden ratio/symmetry guides already exist; ortho no vanishing point → already covered/archive | analyzed |
| V65 | Four five-swatch warm/dusty hex palettes | P1 | Analyst OKLCH check chroma pass, one dark anchor under lit min; reference only → RND-B04 no content edit | analyzed |
| V66 | Painterly strokes/Grease Pencil Noise values + Kuwahara/vignette/CA | P2 | Full post rejected ortho AO-only; narrow pooled world-space accent candidate only → RND-B05 backlog | analyzed |
| V67 | Painted before/after lighting warm local/cool ambient stills | P1 | Principle already in emissive/materials; archive | analyzed |
| V68 | Rare Pull six-card poster, prescribed reveal timing/count copy, some tiles animate | P3 | Egg hatch already has grammar; capsule pulls only toast → RND-B06 backlog reuse DOM/CSS, no gacha/odds change | analyzed |
| V69 | Blender SCINTILLA magic orb showreel | P2 archive | Firefly orbit/iridescent materials exist; archive | analyzed-archive |
| V70 | Reactive pixel grass five rules: Y-sort, spring equation, flatten, swipe clippings/regrow, memory | P0 | Shared BendField already spring/trample; Y-sort redundant3D; cut/clippings optional RND-B07 only, existing shared-wind-field sources extended | analyzed → already implemented in substance |
| V71 | Third-person spell lightning/flash/haze previs | P2 archive | Combat/magic-only, not weather code; archive | analyzed-archive |
| V72 | Five graded looks Daytime/Golden hour/Neo Noir/Night/Window Light | P1 | Time-key mood grading already implemented; two-light claim filename-only | analyzed |
| V73 | Motion-graphics legendary loot-card reveal steps | P3 archive | Egg hatch already core grammar; archive 3D/prismatic/RGB heavy treatment | analyzed-archive |
| V74 | Buy-button A/B poster escalating spend JACKPOT/SOLD OUT | P3 archive | Reject dark-pattern spending loop; no paid store, no change | analyzed-archive |

**Run 2 counts on the original R&D branch:** analyzed/archived/noise dispositions above; registry +1 experimental trial,+2 studied,+2 rejected, +0 validated, +0 research sources. New priority counts all74: P0 11,P1 19,P2 10,P3 33,P4 1.

**Final single-main cleanup status (2026-12-16, authoritative):** the research branch/worktree is retired and archived in an external verified bundle. The active main Technique Library integrates the useful knowledge: **51 records / 20 research sources / 5 validated unchanged** — 35 trial (none from R&D), 9 studied (two new studied records + `procedural-caustic-light-network` as archived-research metadata only), 2 rejected. The experimental caustic implementation is not present in main, is not marked trial/implemented/validated there, and requires restoration from the archive plus fresh review before any further use. No human approval was recorded.
