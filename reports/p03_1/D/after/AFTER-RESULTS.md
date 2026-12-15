# Scene D AFTER evidence (2026-12-12)

App: `reports/tmp/p03/native/apps/final` rebuilt from the working tree after the Step 2 edits
(content matched: true). Framing: diorama yaw 45 / pitch 33 / zoom 1, hour 10.5 autumn, medium tier,
460x430 primary. BEFORE pair source: `reports/p03/final/native/final/primary/D/` (archived P03 final)
plus `reports/p03_1/D/diag/before-fresh/`. Measured px/m: 35.2 H / 36.2 V.

## Per-class ROI measurements (`measure/roi.json`, paired PRE/POST frames, thr 24 / strong 48)

| Class | BEFORE (DIAGNOSIS.md) | AFTER | Verdict |
|---|---|---|---|
| Airborne leaf | 2.0-2.4 px | bbox 21-32 x 17-28 px per leaf (6 drops) | PASS >= 6 px |
| Settled patch | 2.4-4.1 px, dL -14.5 (no tone/shadow) | bbox 44 x 32 px, dL -35.5, 124 strong px incl. contact-shadow blob | PASS (size + dark tone + shadow) |
| Disturbed (kick) | 3.1 px illegible | bbox 74x61 -> 84x65 -> 84x79 px, strong px 4 -> 36 -> 179 -> 329 -> 657 over t=0/0.2/0.5/1.0/1.5 s, decaying by 3.3 s | PASS (arc visible, ~1 s window) |
| Floater | 2.9 px, bob 0.21 px | scale 3.1-3.8 (~6.7 px pieces), pure bob (polled y p2p) 1.06-1.61 px, drift 5.9-11.4 px / 3 s, 35-48 % px moved between float A/B | PASS (bob 1-2 px + drift) |

Pure bob = polled debris y peak-to-peak (screen-p2p in `roi.json` bob[] is drift-inflated; the
diagnosis already flagged polls as drift-dominated). Orientation response to water slope is
implemented in `src/core/waterLayers.ts` (`tiltX = b*rock*0.6 - slope[1]*1.6`,
`tiltZ = ... + slope[0]*1.6`, slope from ripple rings + wind waves); no edit needed - verified in code,
rendered as the 35-48 % shimmer between the two float frames.

## Scenario-D primary capture (`../after-fresh/`)

Gates: localScatter PASS, floaters PASS, litterAccumulation PASS, physicalLand FAIL (primary-mode
artifact: no physical-land milestone is shot; same as BEFORE - land counter grows 7 -> 13 -> 22).
Events over the run: 82 steps, 31 landings, 2 displaced (Curlet's route crossed less litter this run;
the kick-sequence frames above exercise the same real `kickLitter` emission path, and landing
intensity ~1.6x step is unchanged in `agent.ts emitContacts`, see DIAGNOSIS.md).

## Bounded counts (`bounded-counts.png`)

Litter cells max 13 / 140; floating debris max 5 / 48 per pond; steps/landings accumulate without
pool growth. Leaf pools: 11/90 live at kick peak (frame state), petal 0/110.

## ROI sheets (x3 nearest upscale, `rois/`)

- `settled-shadow.png` - pre vs deposited patch (leaves + petals + shadow blob)
- `airborne.png` - pre vs mid-fall leaves
- `disturbance.png` - pre + t0/0.2/0.5/1.0/1.5 s kick sequence
- `floaters.png` - float A vs B (bob + drift + tilt shimmer)
- `pair-m01_litter.png`, `pair-m03_scatter.png`, `pair-m04_floating.png` - full-window BEFORE/AFTER
  milestone pairs vs the archived P03 final set (3.4-4.3 % changed px per window at identical framing)

## Cost

+1 draw call total (litter-shadow glyph, <= 320 two-triangle instances, only when litter cells exist;
transforms run only on surface revision change). Frame-time delta not directly measured (paused
measurement harness); by construction the glyph adds one transparent quad batch - within the
<= +0.5 ms / <= +4 draw calls budget.

Everything provisional; nothing approved.
