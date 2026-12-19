# QA — Forest Glade silken sun rays (Art & Feeling First refinement)

Date: 2026-12-18 (Asia/Bangkok). Branch: `feat/glade-sun-rays-polish` (from local `main` `1c82a4eb`). Owner: lead orchestrator. Status: **technical candidate / trial — NOT human-approved art**.

## Request and interpretation

The owner supplied the local NOSTRA sun-ray study and asked to *refine the sun ray, make it smooth and fancy*. The existing trial (ADR 0061) rendered three thin, hard-edged, static ribbons with a white core. The refinement keeps the shared renderer and the truthful cloud/sun/weather binding, but changes the craft: layered soft amber-to-champagne light, a gentle living shimmer and sway, and warm suspended motes visible only inside the lit shafts. Forest Glade stays a cozy diorama: no combat VFX, no screen-space post bloom, no new gameplay, save fields, lights or shadows.

## What actually changed

- [`src/render/sunShafts.ts`](../../../src/render/sunShafts.ts) — one instanced ribbon material with a shared analytic shape function: broad warm mist, softer veil, diffuse heart and two slowly drifting fine strands; longitudinal rise/dissolve, widening toward the tip, slow breathing and tip sway. Per-fragment shared cloud shade replaces the old midpoint-only uniform, so cloud shade travels continuously along each ribbon. A second optional one-draw batch of 40 emissive points follows the same ribbon envelope at deterministic per-beam positions, sizes, cadences, wobble and twinkle; every mote fades to zero at both ends before wrapping. Both materials preserve the custom additive/alpha contract. All per-instance data are built once; update only writes shared uniforms.
- [`src/world/world.ts`](../../../src/world/world.ts) — passes shared world time and actual drawing-buffer viewport height to the existing `SunShafts.update` call. No new render pass or per-frame CPU particle.
- [`src/core/schema.ts`](../../../src/core/schema.ts) / [generated scene schema](../../../schemas/scene.schema.json) — optional `tipColor`, `shimmer`, `sway`, `motes` and per-beam `reach`/`height`, offset range −1.8..±1.8 and half-width up to 0.65. Schema/runtime compatibility for older profiles is intact, but omission does not restore the earlier v2 look: the v3 layered profile still applies. Omitting the new fields only leaves the ribbons static, single-draw, single-tint and mote-free.
- [`content/scenes/forest-glade.json`](../../../content/scenes/forest-glade.json) — provisional authored values only in Forest Glade: five lanes at two heights. Two upper streams (`height .64/.62`, offsets +.30/+.02) give airy silky rays beside the right crown. Three grounded lanes (`-.90/-1.10/-1.48`, `height .35/.35/.34`) carry warm light and motes over the right bush, lawn and clearing. Values: strength .12, maxLength 4.8, shimmer .60, sway .085 m, 8 motes/beam, max mote diameter .125 m, brightness 1.45.
- [`content/palette.json`](../../../content/palette.json) — registered `glade_ray_gold` #FF9648, `glade_ray_champagne` #FFD48A and `glade_ray_mote` #FFE08F (vfx); generated palette table updated. Validator: 267 colours, 0 out of limits.
- [`content/techniques.json`](../../../content/techniques.json) v3, [technique record](../../techniques/records/canopy-modulated-sun-shafts.md), [ADR 0062](../../../bible/decisions/0062-silken-sun-rays.md), [lighting Bible](../../../bible/07-lighting-camera-environment.md) and [technique status board](../../techniques/TECHNIQUE_STATUS.md) updated. Status remains **trial**; no validated promotion.

## Visual checks (real Electron, native shared renderer)

All evidence is in [`reports/production/art-glade/sun-rays-polish`](../../../reports/production/art-glade/sun-rays-polish/). Captures: Electron 45.7.0, High graphics, Max 960×720, DPR 1, isolated Low-integrity temp profile, adaptive graphics off, fixed clock/time, clear sky unless noted, ambient fauna held still for clean stills and restored before timing. Raw desktop PNGs carry real alpha; opaque Studio-style frames use the real `sky` backdrop.

| View | Before on prior main | Refined |
| --- | --- | --- |
| Golden hour, opaque sky | Thin white scratch-like core from crown/bush, mostly one visible band | Layered soft warm stream(s) floating from the right crown, with champagne dissolve and ground glow |
| Afternoon | Tiny hard glint near trunk | Two luminous mist rays plus several soft golden pools on foliage/lawn |
| Morning | Almost invisible (1,430 changed pixels at Standard) | Soft pearly rays from crown; grounded warm highlights and motes on scene geometry |
| Transparent desktop golden | One hot streak on/near tree/bush | Grounded warm light patches and sunlit pollen sparkles; alpha outline unchanged |
| Night / heavy rain | Hidden | Hidden (0 draws, 0 changed pixels) |
| Moving cloud shade at golden hour | Midpoint dim only | Continuous per-fragment/fragment-position dim; peak lift 171→69, rays still present |

The transparent desktop deliberately shows only light within existing coverage; airy upper ribbons over clear transparent pixels contribute nothing because destination alpha is zero. Those streams are visible in opaque sky-backdrop use (Studio and captured opaque frames), while the grounded lanes and motes carry the desktop.

## Measured evidence (`result.json`)

- **Batches:** 2 added draws while lit — ribbons: 1 call, 5 instances, 10 triangles; motes: 1 call, 40 points. Night and rain: 0 added draws. **Alpha changed: 0 pixels** across morning, noon, afternoon, golden, sunset, cloud, night and rain.
- **Golden-hour desktop contribution vs same-frame shafts-off:** changed pixels 23,123 (lift >2), warm-dominant 21,336 (R lift exceeds B by >2), mean lift RGB 35.5/25.4/15.0, maximum channel lift 171/255; 111 pixels newly cross ≥253 on any channel. Morning 6,930 changed / max lift 124 / 668 newly bright-channel crossings; noon 8,651 /161 /89; afternoon 13,468 /136 /121; sunset 20,306 /100 /1; cloud 20,412 /69 /0. The counts include soft motes and ribbons, not all pixels are equally strong. Prior main v2 at Standard: 8,395 changed, max lift 101, read white at the core; different window sizes mean pixel counts are not a direct speed comparison, only evidence of a broader soft footprint. New captures are emitted at Max 960×720.
- **Temporal smoothness:** 30 consecutive 1/60 s frames with background frozen. Ribbons only: max per-frame channel delta ≤6/255, mean abs delta ~1/255 across affected pixels. Ribbons + motes: max ≤25/255, mean ~1.08/255. Across the four-second set of stills, 23,884 pixels differ, so animation is measurable. Motes fade to zero before cycle wrap; no full-swing per-frame pop measured. This is a shader/particle stability check, not a claim about frame-rate upscaler or temporal AA.
- **Short steady-state sample:** 180 frames each high-tier after warm-up. Noon 60.02 fps, GPU P50/P95 5.486/6.040 ms. Golden hour 60.03 fps, GPU P50/P95 5.838/7.151 ms. Renderer 158–160 calls, ~1.834–1.835M triangles, 300 points including ambient life. Single machine/short sanity only; GPU P50 moved between evidence reruns (about 4.7–5.8 ms across runs) so no tight budget or A/B cost claim over v2 is made; no low-tier/other DPR or long soak coverage.

## Automated checks

- `tests/sunShafts.test.ts`: **10/10 passed** — authored two-height composition/palette warmth, optional-field omission/static compatibility, portable GLSL helpers, bounds rejection, deterministic 5 instances +40 points, additive alpha-preserving material flags, safe disposal/no-op, sun/time/viewport/intensity tracking, deterministic reconstruction, night/rain hiding.
- Existing `tests/sunbloom.test.ts` palette-count assertion intentionally updated 264→267 because three registered ray colours were added; no palette entry removed or changed.
- Full repository gate: **`npm run check` exit 0 — 104 test files / 1,202 tests passed**, including typecheck, validate (0 errors, 38 output warnings, palette 267/0 out of limits), format check, schema check, Bible sync (56 blocks/18 chapters) and skills verification (65 pinned skills). Initial full check found only the expected stale palette count and the not-yet-written QA path; both were corrected, then the gate re-run green on the final implementation.
- **`npm run build` exit 0** (Vite 8.4.2, 401 modules); **`npm run production:smoke` exit 0**, physics **16/16**, health and asset checks pass. `npx vitest run tests/repoPublishing.test.ts` **10/10** after refreshing the asset manifest for the new evidence and palette entries. Native evidence script exited 0 with 8 states, 30 dense motion steps, 0 renderer/page errors.
- Publishing manifest refreshed from the staged deliverables: 7,957 excluded files / 4.28 GiB; new evidence entries recorded. Nothing was pushed or published.
- **Independent read-only review** (subagent `ray-reviewer`, no edits): no blocker reproduced on the Windows/Electron runtime. It identified two should-fix items — GLSL `pow()` on negative bases in the silk lobes and a reversed-edge `smoothstep` in the mote sprite — plus inaccurate legacy-look wording and the old baseline count (8,395, not 8,393). Both shader issues are fixed (explicit squares; `1.0 - smoothstep(0.0, 0.26, r)`), covered by regression assertions, and the evidence was regenerated on the rebuilt bundle; docs now say omission yields static/single-draw/single-tint/mote-free ribbons with the v3 shader, not the old v2 look. Reviewer-noted gaps (cloud/DPR unit checks are structural, one GPU/DPR tested, reduced-motion not wired) remain disclosed above.

## Skills / workflow actually used

- `continuous-technique-learning`: reused already indexed V52 frames and prior analysis; source folder remained read-only; no new video was claimed analysed/transcribed. Observed soft shafts, cloud modulation and dust-in-light informed the visual qualities, not copied code or assets.
- First-party `.claude/skills/pocket-biomes-techniques/SKILL.md`: extended the existing shared `canopy-modulated-sun-shafts` trial rather than adding a parallel system; bumped record version; did not self-promote to validated.
- `threejs-visual-validation`: built a visual contract around feathered edges, alpha-preserving isolation, same-frame shafts-off controls, day/weather extremes, deterministic fixed-time frames and per-frame temporal deltas; retained compact regression evidence rather than a single hero still.
- `threejs-materials`: confirmed ShaderMaterial custom blending, shared uniforms, runtime disposal and point sprite sizing. No third-party installer or package was run.

## Remaining limits and human gate

- Authored approximations only. The grounded lanes intentionally place offsets beyond one crown radius as painted spill; roots can appear below the main canopy. No per-leaf occlusion, height-field ray march or physically volume-integrated dust.
- Upper air ribbons rely on opaque backdrop/scene coverage; no colored RGB is written to zero-alpha desktop pixels by design.
- Shimmer/sway is not yet coupled to reduced-motion UI. Not tested across multiple GPU vendors, low tier, DPR >1, ultrawide or long soak.
- Human art approval is pending. The existing candidate in `candidates/` is the historical v2 snapshot, not silently rewritten. No approval record, approved asset, real player save or remote repository was touched.

## How to reproduce

```
npm run build
node tools/evidence/sun-shafts-e2e.mjs --no-sandbox --perf
npx vitest run tests/sunShafts.test.ts
npm run check
```

`--no-sandbox` is only the local evidence-launch workaround for this harness's Electron profile ACL; it is not a product or packaging change. Without `--perf`, the evidence run skips timing and completes faster. The script writes all PNGs and `result.json` under the evidence path above and restores/removes its temporary profile.
