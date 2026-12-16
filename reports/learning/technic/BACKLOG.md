# Backlog — useful observed techniques not implemented in this run

These are **preserved ideas**, not shipped features. None was implemented unless marked; none is approved. P0/P1 entries
come from the lead’s inspection (`ANALYSIS.md`), P2/P3 entries from the dedicated analyst’s per-video notes
(`research/video-analysis-p2-p3.md`, local recovery). No combat/boss/gacha/mining systems are proposed for cozy
Dioramates; combat references are archived only for possible future non-combat transfers.

## P0/P1 — habitat/feedback candidates

| Backlog ID | Idea | Source evidence | Why not now / owner / guardrail |
|---|---|---|---|
| H02-B01 | **Stylized planar reflection** for water: mirrored trees/characters, depth fade, ripple distortion, small rings. | V41 (14.8–48.8 s captions) | Would add a render pass to the shared water/WebGL pipeline; perf/A-B review needed; current shallow/deep colour + foam + rings + floating petals already deliver cozy look. Technique record `stylized-planar-reflection` (studied). Do not migrate renderer/blur hybrid 2.5D. |
| H02-B02 | **Hail splashes, layered fog banks, heat-haze/sun bloom, post-rain rainbow fade** on the shared weather field. | V48 (34.0 s hail; 56.7 s fog; 79.3 s heatwave; 83.0 s rainbow) | Existing M03 weather covers rain/snow/wetness/puddles/wind/overcast; new layers need shader/perf review. `multi-channel-weather-feedback` not added as separate schema; `owner-material-snow-catch` is the applied subset. |
| H02-B03 | **Snow exclusion masks** for gables/roof planes + “dimmer & warmer” night lantern boost. | V43 (34–40 s roof/gable exclusion; 58.7–67.5 s night warmth) | Existing `snowCatch` + normals approximate this; explicit masks would need per-mesh metadata. Snow verified only in Studio, not Desktop. |
| P1-B01 | **Progression feedback stack**: slow fill/anticipation → flash/burst → big contextual text → stat tick-in. | V13, V29 | Unrelated to H02 production; needs owner/UI design. Existing progression/asset tests must stay green. |
| P1-B02 | **Egg-hatch directed beats**: wobble growing/closer → crack + light leak → hold → pop/shell arcs → eyes/head look → cap payoff. | V26 | Existing hatch flow already present with separate evidence; review against these beats before editing. |
| P1-B03 | **Reward/spin anticipation**: reverse wind-up, eased deceleration, decelerating ticks, near-pointer hold, jackpot burst. | V31 | No gacha UI change in H02. |
| P1-B04 | **Dialogue beat timing**: typewriter, timed pauses, blips, angry typography/shake, speaker bob. | V14 | Requires dialogue UI/content design; untouched. |
| P1-B05 | **Store reveal/payoff** (preview→acquire→inspect/equip) | V15 | Dioramates has no paid store; keep it that way unless owner requests. |
| P1-B06 | **Mining/impact telegraph**: cracks→chips/dust→crunch→bounce/shake→break+loot→ore glint. | V16 | No mining system; unrelated. |

Technique record `telegraphed-anticipation-hold-feedback` (studied) holds the shared timing grammar.

## P2 — depth & presentation (`P2P3-B01…B03` + adjacent)

| ID | Idea | Source | Transfer / guardrail |
|---|---|---|---|
| P2P3-B01 | **Hybrid depth budget**: explicit depth roles (sky/clouds → distant → near → village → foreground), relative motion, counter-moving foreground, per-layer warm/cool light masks blended into palette; validate in playable camera. No DOF/blur. | V18 Coggly Town (3.47–21.98 s) | Candidate for future hybrid-2.5D composition (owner: composition/visual QA). Dioramates already has true 3D parallax; apply only if a layered 2D backdrop is introduced. |
| P2P3-B02 | **Card-layer foliage**: lit outer leaf cards + large inner blob cards + dark underside strata + trunk/base accent; reskin. | V19 @DADDUDEV (3.99–25.27 s) | **Study-only.** Never replace owner-supplied approved tree GLBs (ADR 0035). At most non-production R&D fixture. |
| P2P3-B03 | **Gesture-trail mesh**: trace tip path → arc → ribbon mesh → alpha-fade tail → tiled slash texture + pan gradient mask. | V32 sword-slash (partial P2-adjacent) | Non-combat trail VFX candidate (e.g., petal/wind ribbon) only after a real use case; not added. |

## P3 — archive (23 backlog entries from analyst)

| ID | Backlog idea | Source(s) | Non-combat transfer / guardrail |
|---|---|---|---|
| P2P3-B04 | Animation polish ladder: linear → ease/secondary details → exaggeration/anticipation. | V28 | General motion polish; existing gait/feedback tests must remain green. |
| P2P3-B05 | Fast-motion readability kit: wind-up, squash/stretch, sound cue, fading afterimages, speed lines, camera lead. | V17, V47 | Candidate for creature dash/play sprint if ever added; not H02. |
| P2P3-B06 | Staged break/hatch feedback: ripple per hit → accumulating cracks → warning tint → shatter → stagger. | V30 | Cross-reference P1 egg/hatch; no combat. |
| P2P3-B07 | Arrival/spawn choreography: telegraph → portal/swirl + sparkles → drop-in → ground shake → wake-up. | V25 | Candidate for creature entry/quest arrivals; not added. |
| P2P3-B08 | Floating gain numbers: pop-in scaled to amount → arc → size encodes magnitude → crits/colour → fade. | V12, V24 | Candidate for +N rewards/collection; not added. |
| P2P3-B09 | Feedback/HUD catalogue: lagging bar chunk, colour states, smooth fill, pop/float numbers, stacking rules. | V11, V12 | Selective future HUD reference; no HUD changes in H02. |
| P2P3-B10 | Cumulative VFX layering & lifecycle: charge → trail → impact → lingering residue/embers/pools; water residue that dries. | V21, V33, V35 | Conceptually adjacent to existing `reactive-surface-memory`; no new VFX authored. |
| P2P3-B11 | Event staging: entrance signals + slow-mo closure; reward + exit beat. | V07, V33, V45, V46 | Only for seasonal/legendary moments if owner requests; **no bosses/combat**. |
| P2P3-B12 | **Idle economy curve tuning**: price growth `base*RATE^level`, income growth, payback-time chart, milestones sawtooth, prestige loop, bonus pacing. | V02 (filename misleads; content is GDScript economy maths) | Routed to economy owner as a backlog/analysis item only; digits are tiny and read-risk flagged; **no economy values changed** in H02. |
| P2P3-B13 | Juice checklist nugget: name each cue; particles on pickups, sound for every action, etc. | V44 | Generic checklist; no implementation. |
| P2P3-B14 | Inhabited dashboard layout: mascot + mini room per entity, live hero metric, sparkline. | V23 | UI mood reference only; not H02. |
| P2P3-B15 | Cozy showcase cues: warm firelight pools vs cool ambient, day/dusk/night readability, warm/cool contrast. | V38 (Fawndell trailer) | Mood reference only; existing lighting stays. |
| P2P3-B16 | Shield/aura layer decomposition: Fresnel rim + surface lattice + internal ribbons + impact displacement. | V05 | Archive only; no shield system. |
| P2P3-B17 | Upgrade-tier escalation: each tier adds a new visible channel. | V04 | Archive; could inform future collection tier presentation. |
| P2P3-B18 | Payoff object detaches/confetti-bursts/bounces. | V27 | Archive; possible future reward moment polish. |
| P2P3-B19 | Rapid multi-hit: smear limbs into streaks, ghost afterimages, one ring/sound per hit. | V20 | Archive combat; no transfer planned. |
| P2P3-B20 | Parameterised VFX cheat sheet (printed magnitudes/timings for area attacks/boss intros). | V06, V07 | Archive combat poster; numeric values shown but not reproduced/verified. |
| P2P3-B21 | Ranged-enemy pattern taxonomy (kiting, predictive lead, burst/fan, charged lock, spiral turret). | V01 | Archive combat; no enemies planned. |
| P2P3-B22 | Throw-and-return feel: wind-up → spin blur → curved trail → hit-freeze → catch pop. | V22 | Archive; non-combat throwing toy would be new scope. |
| P2P3-B23 | Grass streaming/coverage debug visualisation (“what players see vs what’s happening”). | V42 | Candidate debug view for vegetation/perf owner; no debug UI added in H02. |

## Already-covered / rejected (not backlog)

- **Already implemented and verified:** V03 shared water presets; V34 patchy ground shading; V36 flow/foam; V40 instanced
  vegetation/type-table concepts. Do not recreate (`instanced-vegetation-clusters`, `ground-shade-bake`,
  `reactive-surface-memory`, shared water/weather already exist).
- **Not techniques (noise/marketing):** V08 repo listicle; V09 prompt poster; V10 prompt-pack promo; V23 product
  showcase; V38 trailer; V42 promo devlog; V44 prompt promo — no production technique adopted.
- **Rejected as tools/skills:** see `docs/learning/ADMISSION-GATE-2026-12-15.md` (img2threejs, concept-target-visual-gate,
  blender-iterative-refinement, threejs-aaa-vfx-builder, threejs-qa-release, etc.).


---

## Run 2 backlog additions — 2026-12-16 (RND-Bxx)

Full details/risks: [docs/techniques/BACKLOG.md](../../../docs/techniques/BACKLOG.md). These are provisional candidates only; nothing below was implemented in production.

| ID | Idea | Source | Guardrail |
|---|---|---|---|
| RND-B01 | Opaque-sky cloud tint from time-of-day light state; optional coverage later | V50 | Studio sky only today; desktop transparent hides clouds; schema/OKLCH review, no post stack. |
| RND-B02 | Canopy/cloud-modulated sun shafts from directional visibility | V52 | Needs renderer/overdraw architecture review; ortho AO-only/transparent desktop; no prototype. |
| RND-B03 | Shadow proxies only for future flat billboards/impostors | V54 | True3D props already shadow; art-approved proxies, no owner GLB auto-derivatives. |
| RND-B04 | Warm/dusk palette research reference (hex list in P1 analysis) | V65 | No content/palette edit; darker than pastel; human approval for any palette candidate. |
| RND-B05 | Pooled world-space painterly brush accents | V66 | Narrow candidate only; full post stack rejected; never repaint owner trees; needs event cause. |
| RND-B06 | Capsule reward reveal escalation reusing hatch DOM/CSS grammar | V68,V73 | Bounded user-triggered, reduced motion, no gacha odds/economy/paid store/new pipeline. |
| RND-B07 | Optional per-blade grass cut/clippings regrow | V70 | Only if owner requests mowing-like interaction; current BendField already covers spring/trample. |

Explicitly **not** backlog: V61 horizon culling rejected current scope; V62 generated tree foliage policy-blocked; V60 lock-on, V71 combat lightning, magic beams/orbs, fireworks, loot-card heavy treatment, V74 dark-pattern store are archive/reject.
