# Visual review — Graphics & Performance (agent-only; provisional)

**Reviewer:** lead agent, 2026-12-15. **No human art approval was obtained; all art/framing remains provisional.** This is a reduced-scope application of the loaded `threejs-visual-validation` skill: fixed camera/time/seed manifest screenshots across the matrix, an agent visual inspection of the quality presets and the new player/Studio UI, and explicit invariants. The full skill protocol (single-sided clay, albedo/sun/sky isolation, orbit/close/far envelope, 0.3 px sub-pixel flicker sweeps, `measure.py` region/contrast/horizon metrics, temporal stability sweeps) was **not** executed for this addendum.

## Fixed capture manifest

| Item | Value |
|---|---|
| Runtime | Real Electron 45.7.0 dev runtime on built `dist/`, `--no-sandbox`, 460×430 desktop window, DPR 1 (backing pixels 345×323 Low / 414×387 Medium / 460×430 High) |
| Scene / camera | Four connected habitats / 36 tiles, autumn season, 16.2 h, camera tour at end of 6 s window; orthographic yaw 45°, pitch 33°, world profile, 36 chunks visible |
| Matrix shots | `visual/matrix-m-{low,medium,high}-{15,22,30,60}.png` — one real captured frame per combination, written by Electron `capturePage()` after the measured window. The 12 files differ mainly by tour position/phase and backing resolution. |
| Player UI | `visual/settings-ui.png` — real Electron Graphics & Performance sheet open after the 11-click scripted UI acceptance (Balanced restored; toast visible). |
| Studio | `studio/lab-perf-01…07-*.png` — 1440×1080 DPR1 real Studio, four-habitat world; `lab-perf-02-4hab-balanced.png` shows the shared-runtime card, controls and live diagnostics readout; `lab-perf-05-custom-constant-adaptive-off.png` shows custom/constant state; `lab-perf-06-policy-preview-hidden.png` shows hidden policy preview while Studio remains visible. |

## Findings

### 1. Player Graphics & Performance sheet (`visual/settings-ui.png`)
- Title **Graphics & Performance** is readable with a top margin; the sheet scrolls (352 px max height) and shows section labels in the existing uppercase small-caps style, plain-language hints, pill chips matching the existing selected colour (`#6fb7d6`), and the primary Restore Defaults button.
- Visible first screen: Performance preset (Eco / Balanced selected / Beautiful / Performance), preset summary line, Graphics quality (Low / Medium selected / High) with Medium's 90 % render sharpness / 1024 px shadow / 80 % foliage / 75 % effects explanation, Focused frame limit chips 15/22/30/60 with hint. Lower sections (background behaviour, unfocused limit, Adaptive Graphics, live status, Restore Defaults, Window & sound, Reset progress) are reached by scrolling; on 430 px height they cannot all be visible simultaneously. The scripted run asserts all controls exist and work (11 steps) but the screenshot only shows the top of the sheet.
- Under Constant, the unfocused buttons are visibly dimmed/disabled (verified by DOM `disabled` in the UI run; not visible in the default Balanced screenshot). Hints (11 `.pb-perf-hint` paragraphs) are present; text is compact but legible at 460 px. No overlap of the toast with controls was observed after Restore Defaults (toast sits at the top-right of the sheet); the onboarding card is behind the sheet.

### 2. Studio World Lab card (`studio/lab-perf-02-4hab-balanced.png` …)
- The new **Graphics & Performance — shared runtime (ADR 0040)** card sits directly below World & view profiles, before Overlays & stress and Live metrics. The 4-habitat world is fully visible with chunk/LOD/AI overlays, 36 tiles, 4 habitats and 189 props; camera state/world overview readable. The card's controls use the same pill button style with a trailing ✓ on active choices; the live diagnostics `<pre>` is small monospace, wrapping long lines (readable at 1440×1080). The screenshot shows Balanced active, effective budget lines (`renderScale 0.9× DPR 1 → pixelRatio 0.9`, shadows 1024 px / 160 casters, vegetation/particles/effects/water, LOD thresholds), adaptive status, GPU timer mean ~10.9 ms, calls/tris, JS heap and the clearly labelled GPU-resource estimate — not VRAM. Scroll is required to see the full card plus overlays/live metrics.
- No visual regression of the existing Studio rail, World Lab layout, camera controls, chunk outlines, LOD markers or live readout was observed in the new screenshots or the scripted run (0 browser console errors).

### 3. Low / Medium / High desktop world overview
Reviewed `visual/matrix-m-low-60.png`, `visual/matrix-m-medium-60.png`, `visual/matrix-m-high-60.png` (and the Low row set by name/size). All three show the same connected four-habitat diorama: green forest/wildflower edges, pink sakura area, orange/red maple hero trees and autumn hollow, blue pond/water ribbons, gazebo/torii/small buildings, creature positions and falling petals/leaves around the island. The desktop onboarding card (“A tiny world in your corner / Start with a free egg”) covers the upper-centre of the diorama in every desktop capture, as in the prior milestone; the world remains visible around and below it (including the autumn maple hero, forest, sakura, water and several creatures), but the card prevents a clean full-frame art judgement.
- **Low** is visibly softer (345×323 backing pixels, no dynamic shadow pass, lighter foliage/particles): edges are less crisp and the ground is flatter/washed compared with Medium/High. The habitat identity, palette families, major landmarks (maple cluster, gazebo, torii/vermillion crossing, ponds, lantern/stone features), creature placements and readable designer-toy forms are all retained; no missing habitat, no removed creature, no broken silhouette or dark artifacts were observed around the card. Low is **not** unacceptable in this agent's reduced review, but that is a provisional art judgement, not human approval.
- **Medium** (414×387, soft 1024 px shadows enabled outside the overview guard) and **High** (460×430, 2048 px map, highest foliage/particle/effect density) look very close in the overview because the effective-overview guard disables directional shadows and the overview fractions keep the scene readable at 36 tiles. High shows slightly crisper edges and a little more scatter; Medium is the proposed default and looks balanced. Beyond resolution/shadow-map/density, no new rendering features (bloom, AO, post) were added; orthographic AO remains unavailable, which is visible as relatively flat contact shading in all presets.
- Changing quality while in overview produced no tearing, black frames or missing-chunk frames in the captured stills; the transition hitch observation in AC-13 is temporal and cannot be judged from stills.

### 4. Invariants checked (visual)
- All creatures/habitats/major landmarks/world capacity present in every preset; no gameplay object hidden by quality.
- Fixed perspective: yaw 45°, pitch 33° in every matrix row; camera tour changes ground target only.
- Frame-rate changes do not alter camera/scene composition; tour moved 0.717–0.718 m in every row.
- UI labels and hints tell the player what is decorative vs gameplay (quality text states every creature/habitat/landmark/gameplay is kept; frame cap text states targets not guarantees; Adaptive text states ceiling/cooldown/recovery).

### 5. Not reviewed / gaps
- No human review of Low/Medium/High desktop stills, player sheet, Studio card, or motion; no video capture of animation at 15/22 FPS; no pixel-diff or 0.3 px flicker sweep; no orbit/clay/isolation captures; no independent display/DPI review; dark/night and rain/snow screenshots were captured only for weather scenarios (not visually reviewed here beyond raw state); onboarding card remains over desktop stills. Final art direction acceptance stays with the owner.

Art/framing status: **provisional — human approval pending; `approved/` and `assets/golden/` untouched.**
