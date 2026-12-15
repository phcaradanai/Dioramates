# Scene D AFTER-3 evidence (2026-12-12, Main's density re-review)

App: `reports/tmp/p03/native/apps/final` rebuilt from the working tree (content matched: true).
Framing: diorama yaw 45 / pitch 33 / zoom 1, hour 10.5 autumn, medium tier, 460x430 primary.

## Root cause of the low density (why the first AFTER showed 4-11 cells)

1. **This diorama has no leaf-kind emitter.** Its only particle tree (hybrid at 0.2, 1.7) carries authored
   `petal-fall` anchors (sakura-style, world.ts:178 "petal anchors use the sakura litter colours"), so
   `fallKind: 'petal'` overrides the def's `kind: 'leaf'` (vegetationSystem.ts:186). The other three emitters
   are flower patches (petal, rate 0.25). Everything airborne/settled/floating in scenario D is petal-kind.
2. **The petal trickle is spring-gated in read-only code**: `seasonScale('petal') = 0.1 + 2*spring`
   (vegetationSystem.ts:240) — 0.1 in autumn. Even with rateScale 2.5 the ambient trickle was ~0.02/s
   (probed directly: 45 s @ 300 ms -> 0 airborne). The first density edit (rateScale 1 -> 2.5) was therefore
   ineffective for this scenario and is **reverted to 1**; rateScale only scales leaf-kind scenes.
3. **The only autumn path is the gust-front burst** (`GustBurst`, litter.ts): one shot per front of
   `detachBurst x seasonScale x (0.6+0.8*jitter)`, drained at 6/s. At detachBurst 5 that was ~2-3 petals per
   front (native run: vegetation.detached = 10 over 80 s) — invisible at native scale.
4. The capture sample's `counts.leaf` is **leaf+petal combined** (native-capture.mjs:208), so the "4-11 leaf
   cells" Main saw were petal deposits from those rare bursts.

## Density retune (owned keys only, no new architecture)

| Key (content + schema default) | Before | After | Effect |
|---|---|---|---|
| vfx.leaves.detachBurst (envSchema) | 5 | 14 | gust front releases ~4-10 petals from the tree + ~2-5 per flower patch -> **10-25 airborne per front** |
| vfx.leaves.detachThreshold | 0.45 | 0.35 | fronts qualify more often; re-arm at 0.175 |
| vfx.leaves.rateScale | 2.5 (today) | 1 | reverted: season-gated trickle made it useless here |
| vfx.floating.initial (waterSchema) | 3 | 5 | pond starts with 5 pieces |
| vfx.floating.ambientMax | 8 | 10 | bank wind may add up to 10 |
| vfx.floating.shoreRate | 2.4 | 3.6 | more wind-blown pieces at full litter |
| vfx.floating.lifeOnWater | 45 | 90 | initial pieces no longer expire mid-run (probe showed 5 -> 3 decay at 45 s) |
| surfaceView litter-shadow opacity | 0.10+0.14*amt | 0.14+0.20*amt | contact shadow legible at native scale (cap 0.34) |

All within schema maxima (detachBurst max 24, initial max 16, ambientMax max 32, shoreRate max 30, cap 48,
petal pool cap 110, leaf pool cap 90, litter cells 140). Draw calls unchanged from step 2 (+1 glyph).

## Verification (commands and numbers)

- Gates: `npm run typecheck` (0 errors), `npm run schemas` (1 changed), `npm run validate`
  (0 errors, 31 warnings pre-existing), `npm run bible:sync` (1 block),
  `npx vitest run tests/litter tests/surfaces tests/water tests/creatureWeather tests/envEvents` -> 65/65.
- Density probe (tools/gustcount.mjs, 150 x 300 ms samples, autumn, same framing):
  **airborne gust-window mean 18.4 (max 46, cap 110), calm mean 11.3**; settled petal cells 0 -> 20 in 45 s;
  debris 5 -> 7. Files: `gust-counts.json`.
- Primary capture `after3-fresh/` (scenario D --primary): settled cells 7 (8 s) -> 7 (20 s) -> 18 (40 s) ->
  20 (60 s) of 140; creature displaced 21 by 60 s (real kicks through the carpet); debris 10-11 at 60-80 s.
  Gates: localScatter PASS, floaters PASS, litterAccumulation PASS, physicalLand FAIL (primary-mode
  artifact: the physical-land shot is event-gated and primary mode shoots fixed times only; same as BEFORE
  and AFTER-1).
- Class ROI measurements (`after3/measure/`, paired PRE/POST, thr 24/48): settled patch 44x32 px,
  dL -38.8, 128 strong px incl. contact shadow; airborne 21-32 x 17-28 px; kick arc strong px
  0 -> 34 -> 156 -> 361 -> 651 over t = 0/0.2/0.5/1.0/1.5 s, bbox to 84x79; floaters bob+drift p2p
  2.35-5.06 px, movedPct 34-55 % between frames (bob 0.045 m = 1.6 px, drift up to 13.5 px/3 s).
- **Native-scale contact sheet** `after3/contact-sheet.png`: four labeled full-frame 460x430 tiles
  (settled carpet / airborne gust / disturbed scatter / floaters) - a human can point at each class without
  zoom. ROI sheets x3 in `after3/rois/` (settled-shadow, airborne, disturbance sequence, floaters A/B).
- **Detail clip** `after3-detail/d-native-small.mp4`: 920x860, 75 s, 30 fps, crf 28, **4.1 MB < 5 MB**
  (full-quality original kept as `d-native.mp4`, 45.8 MB). Shows the airborne shower at gust fronts, the
  creature kicking through the carpet (displaced event at ~37 s), and the bobbing pond floaters.
- **Long-run bounded counts** `after3/bounded-counts-detail.png` (75 s detail run): leaf cells max 26/140,
  debris max 23/48, steps 73, landings 33, displaced 24. `after3/bounded-counts-primary.png` (primary run):
  leaf cells max 28/140, debris max 13/48, displaced 21. All bounded; pools never saturated (petal peak 46
  of 110).

## Design finding (not changed)

Petals are the airborne class in this diorama BY ANCHOR AUTHORING; leaf-kind emission exists in other
scenes (leaf-fall anchors, autumn tree_round variant rate 4.5) and is untouched. The petal trickle season
gate (0.1 + 2*spring) is in read-only `vegetationSystem.ts` — autumn ambient trickle stays near zero by
design; the gust-front burst is the sanctioned autumn density path.

Everything provisional; nothing approved.
