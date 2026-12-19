# Dual celestial orbit and dynamic moonlight: QA

Status: **candidate, pending human visual approval.** This is not an approval. Decision record:
[ADR 0075](../../../bible/decisions/0075-dual-celestial-orbit.md), extending
[ADR 0074](../../../bible/decisions/0074-three-dimensional-solar-arc.md).

Branch `feat/solar-elevation-arc`. No push, no merge, no `approved/` change. Native Electron 45.7.0 on the built
`dist/`, AMD Radeon 860M, isolated `PB_USER_DATA`, `--no-sandbox` (the QA workaround for this workspace's
Low-integrity ACL, ADR 0050; the shipped app keeps the sandbox).

## What changed (inspected, not assumed)

| Requirement | Before | After |
|---|---|---|
| Shared orbit | Separate lunar great circle (other inclination and transit) | `moon = −sun`, opposition error 0.000° every captured hour, dot −1 every minute (tests) |
| One source of truth | Light, shadow and scattering each tested "moon?" by intensity | `CelestialState.active` from geometry; all three read it |
| Moonlight | 0.43, one colour, IBL on the sun side | 0.55, silver overhead → lavender low, IBL turns to the moon side across twilight |
| Night look | Uniform blue-violet wash (grade 0.42, luminance-only) | Grade 0.30 keeping 60 % of each material's own colour; day unchanged |
| Moon rays | Warm day tint, Forgotten Hollow only | Same pass, cool `moonTint × moon colour`, 10–12 % of day; Sakura (`moon.rays` 1.4) and Forgotten Hollow draw them; skipped below `minStrength` 0.06 |
| Habitats | — | `scene.atmosphere.moon` for seven scenes; Crystal Cavern sheltered; no shader duplication |
| Debugger | Sun only | Full 24 h orbit, both markers, active-body arrow, opposition and active source in the report |

## Evidence (`node tools/evidence/celestial-orbit-e2e.mjs --no-sandbox`, output `reports/production/celestial-orbit/`)

**19/19 checks pass**, 0 renderer errors. Sakura Retreat, transparent backdrop, High.

| Hour | Sun az / el | Moon az / el | Active | Light | Shafts (drawn) |
|---|---|---|---|---|---|
| 00:00 | — / −85° | 180° / 85° | moon | 0.55 | 0.067 (yes) |
| 03:00 | — / −44.8° | 265° / 44.8° | moon | 0.55 | 0.079 (yes) |
| 06:00 | 90° / 0° | 270° / 0° | none | 0 | 0 |
| 09:00 | 95° / 44.8° | — / −44.8° | sun | 3.12 | 0.638 (yes) |
| 12:00 | 180° / 85° | — / −85° | sun | 3.30 | 0.570 (yes) |
| 15:00 | 265° / 44.8° | — / −44.8° | sun | 3.08 | 0.629 (yes) |
| 18:00 | 270° / 0° | 90° / 0° | none | 0 | 0 |
| 21:00 | — / −44.8° | 95° / 44.8° | moon | 0.55 | 0.079 (yes) |

- Light, shadow camera and atmosphere agree to 0.000° with the active body at every hour, day and night (the pass draws at 00/03/09/12/15/21; at 06 and 18 no body is up).
- Sakura moon shafts are drawn, cool and aligned with the moon, but very faint: they are hard to see even in the rays-only view (`rays-board.jpg`).
- Shadow length per metre: 0.0875 at 00:00 and 12:00, 1.008 at 03/09/15/21: shadows shorten as the moon climbs, as they do with the sun.
- Creature crop luma: day 144–160, night 64–73 with std ≈ 20: night is about 45 % of day and the creature keeps contrast.
- Transitions, 2-minute sweeps at 0.25 min steps: sunset frame delta median 0.18, max 0.52; sunrise median 0.30, max 0.64; light at the hand-over ≤ 0.013 on both sides; never two bodies up.
- Accelerated 24 h: `celestial-cycle-gameplay.webp` and `celestial-cycle-side.webp` (97 frames each, the real `update()` loop): the sun peaks at 85° at 12:00, the moon at 85° at 00:00.
- No celestial mesh, track or star in gameplay (stars stay in the optional `sky` backdrop); gameplay frames are identical before and after debug use; desktop corners alpha 0 day and night.
- Boards: `gameplay-board.jpg`, `side-board.jpg`, `rays-board.jpg`, `shadow-board.jpg`, `transition-board.jpg`, `before-after.jpg` (previous orbit replayed at 21/00/03: old moon 28°/62°/51°, now 44.8°/85°/44.8°; the old IBL night yaw could not be replayed), `hollow-moon-shafts.jpg`.
- Forgotten Hollow, whose profile sets moonlight 0.4: shafts draw by moonlight at 21/00/03 (strength 0.067–0.080), aligned with the moon to 0.000°. They are faint: +0.1–0.2 mean luma over the frame.
- Lanterns (`lantern/`): the shared `nightEmissive` ramp (1 − twilight) raises the pane's emissive 0.45 → 2.55 between 17:30 and 19:30, while the scene darkens. Pane ÷ surroundings: 1.42 at 12:00, 1.43 at 17:30, 1.54 at 18:30, 1.55 at 19:30, 1.53 at 21:00. They do stand out more, but only by about 9 %: the pane's own luma falls with the night exposure (190 → 135). The lantern art was not changed.

## Performance

Same-session A/B against the build before the moon work (`6d5b4720`, ADR 0074), built in a temporary worktree: `tools/evidence/celestial-gpu-ab.mjs`, `gpu-ab/result.json`. Sakura, Max window (960×720), isolated profiles, run order current / previous / previous / current. Scattering cost is final − off GPU median (ABBA within each run). Every sample is about 60 fps.

| Tier · hour | This branch (before Sakura moon rays) | Previous build |
|---|---|---|
| Medium 12:00 | +0.45 / +0.58 ms | +0.59 / +0.06 ms |
| Medium 17:36 | +0.26 / +0.26 ms | +0.13 / −0.21 ms |
| High 12:00 | +5.39 / +4.77 ms (final 10.2 / 10.9) | +5.77 / +5.66 ms (final 10.6 / 10.4) |
| High 17:36 | +1.95 / +2.78 ms | +2.52 / +2.71 ms |
| High 00:00 | −0.42 / +0.02 ms | −0.22 / +0.05 ms |

The moon commits did not change day cost. The High noon cost of about 5 ms is ADR 0074's full-height march at a sun near the zenith; the 17:36 regression samples never measured it. It is recorded under BL-0071.

With Sakura's moon rays on (final run of `celestial-orbit-e2e`), the night pass costs what the day pass costs: Medium +2.6 ms at 00:00 against +2.6 ms at 12:00, High +6.4 against +6.5 ms. Day and night add the same number of draw calls (one pass, one source, no second shadow-casting light). Medium costs differ between sessions (+0.5 ms in the A/B run, +2.6 ms here), so compare within one session only. Before the visibility floor, the same night pass also cost +4.0 / +5.9 ms on habitats whose shafts are too faint to see; the floor now skips those.

Regression on the same build: `atmospheric-sunlight-e2e` 15/15. Its night check now allows faint moon shafts within transparency instead of requiring none (measured 7.9 % of golden-hour lift). `solar-elevation-e2e` passes all checks. `npm run check`: 122 files, 1,497 tests passed; validate 0 errors / 72 warnings. One Glade test expected the Glade's night grade to be lighter than the shared one; the shared grade now equals it (0.30), so the assertion became ≤.

## Open (human)

- Visual acceptance of the moonlit night (BL-0072): the night look changed for every habitat without its own light profile (Sakura, Moonbell, Autumn, Coral, Frostveil, Sunbloom, the default forest).
- Moon shafts on Sakura and Forgotten Hollow are drawn but very faint, and drawing them costs the full pass (about 2.6 ms Medium, 6.4 ms High). Owner decision: keep them faint, make them stronger, or turn them off.
- Lanterns stand out about 9 % more at night than at noon through the existing emissive ramp; making them stronger would change lantern art.
- High noon scattering costs about 5 ms (ADR 0074 march, BL-0071).
- No lunar phase; the moon is always full and opposite the sun, also in geographic preview.
- Human review of the per-habitat moon colours.
