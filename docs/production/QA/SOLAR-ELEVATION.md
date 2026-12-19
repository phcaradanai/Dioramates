# Solar elevation and top-down sunlight: QA

Status: **candidate, pending human visual approval.** This is not an approval. The Product Owner rejected the
previous orbital sunlight because sunlight came from the sides all day. This pass corrects the cause and records
rendered evidence. Decision record: [ADR 0074](../../../bible/decisions/0074-three-dimensional-solar-arc.md).

Branch `feat/solar-elevation-arc` from local `main` `4036be77`. No push, no `approved/` change.

## Root cause (inspected, not assumed)

| Suspect from the brief | Finding |
|---|---|
| Horizontal-only orbit / constant elevation | **Partly.** The orbit already had a vertical component, but the artistic great circle at latitude 31° with noon 12:21 peaked at 58.6°, reached 33° at 09:00 and 15° at 07:30. |
| Atmospheric sampling volume clipping | **Yes, the main visual cause.** Volume top 1.75–2.3 m above the terrain, faded over its top 37 %; trees stand 3.1–4.0 m. Shafts existed only between the trunks. |
| Fixed march length | **Yes.** 3.1–4.5 m along the view ray reaches only about 2.2 m vertically at the 33° camera pitch. |
| Image-based key light | **Yes.** The studio key softbox (intensity 7) sits at 38° elevation and only followed the sun's azimuth, so the soft key stayed side-on at noon. |
| Wrong Y / coordinate conversion / reversed direction / wrong target / screen-space direction / fixed ray geometry / wrong uniform | **No.** One world-space direction (+X east, +Y up, −Z north) drives the light, its target, the shadow camera and, through the shadow matrix, the scattering shader. None of them flattens it. The readback below confirms it. |
| Shadow camera orientation | Fine for the artistic arc. `lookAt` degenerates only within about 0.8° of the zenith (geographic tropics, debug override). It is now guarded at |y| > 0.9999, which the arc never reaches, so the shadow-map axes never flip during a day. |

## Changes

- `environment.solar.artisticArc`: sunrise 06:00, sunset 18:00, noon elevation 85°, plus the brief's reference table with a ±1.5° tolerance. These are enforced by `npm run validate` and `tests/solarOrbit.test.ts`. The geographic (NOAA) option is unchanged.
- Scattering volume: it now reaches the tallest measured object plus `canopyClearance` 0.4 m (Sakura: top 3.41 m), with fades in metres (`groundFade` 0.45, `topFade` 0.9). The march length now covers the whole volume height.
- `solar.studioKeyFollow` 1, `studioKeyStep` 5°: when the sun is higher than the studio key softbox, the studio PMREM is re-baked with **only the key** moved to the sun's elevation, in 5° steps. Fill, rim and dome stay as authored. It is never lowered below its 38°. (A first version tilted the whole environment map, which pushed the fill and rim below the horizon; it was replaced before handoff.)
- Shadow camera up vector guarded only at |sun.y| > 0.9999.
- Developer-only `setSolarDebug({ sideView, marker })` and `solarDebugReport()` (`src/render/solarDebug.ts`).

## Evidence (native Electron 45.7.0 on `dist/`, AMD Radeon 860M ANGLE D3D11, 960×720, High, clear)

Run: `npm run build && node tools/evidence/solar-elevation-e2e.mjs --no-sandbox`. The `--no-sandbox` flag is the
QA-only workaround for this workspace's Low-integrity ACL ([startup diagnostics C19](../STARTUP_DIAGNOSTICS_C19.md)).
It runs an isolated temporary profile. **10/10 checks pass, 0 renderer errors**, including "shadow-map axes do not flip around noon" (up stays +Y at 11:54, 12:00 and 12:06).
Output: `reports/production/solar-elevation/`.

| Time | Azimuth | Elevation (target) | Sun direction XYZ | Shadow length per metre | Light / shadow camera / atmosphere vs sun |
|---|---:|---:|---|---:|---|
| 07:30 | 92.1° | 22.4° (22) | 0.924, 0.381, 0.033 | 2.43 | 0.000° / 0.000° / 0.000° |
| 09:00 | 95.0° | 44.8° (45) | 0.707, 0.704, 0.062 | 1.01 | 0.000° / 0.000° / 0.000° |
| 10:30 | 101.9° | 67.0° (68) | 0.383, 0.920, 0.081 | 0.42 | 0.000° / 0.000° / 0.000° |
| 12:00 | 180.0° | 85.0° (85) | 0.000, 0.996, 0.087 | 0.09 | 0.000° / 0.000° / 0.000° |
| 13:30 | 258.1° | 67.0° (68) | −0.383, 0.920, 0.081 | 0.42 | 0.000° / 0.000° / 0.000° |
| 15:00 | 265.0° | 44.8° (45) | −0.707, 0.704, 0.062 | 1.01 | 0.000° / 0.000° / 0.000° |
| 16:30 | 267.9° | 22.4° (22) | −0.924, 0.381, 0.033 | 2.43 | 0.000° / 0.000° / 0.000° |

The three consumer directions are read from the live objects. The light's world position minus its target, the
shadow camera's world forward, and the direction recovered from the shadow matrix the atmosphere pass last sampled
(the shader has no direction uniform of its own). None is recomputed from the solar state. At 12:00 the incoming
light is (0, −0.996, −0.087). The light sits at (2.0, 15.9, 3.4), 16 m from the habitat centre.

Boards: `side-board.jpg` (side view from the south, with the trajectory, the virtual sun marker, the incoming-light arrow and the volume box), `gameplay-board.jpg`, `rays-board.jpg` (scattering only), `shadow-board.jpg`, `before-after.jpg`, which replays the previous system at 09:00, 12:00 and 15:00: the latitude-31 orbit through the debug override, the fixed 38° IBL key, and the trunk-height volume, whose top is 2.15 m with matching fades. `review-board.jpg` shows the IBL key fixed against re-baked at 12:00, `middayStrength` 0.36 (content) against 1 (unforced, review only) at 10:30 and 12:00, and Medium scattering at 12:00 and 16:30. `solar-day-cycle.webp` is the accelerated full day from the side: 97 frames of the real `update()` loop, with hourly stills in `cycle/`. The peak is 85.0° at 12:00, and the arc rises from and sets to the horizon. The marker group is absent from the gameplay scene, and gameplay frames are byte-identical before and after debug use.

What the frames show: at 12:00 the roofs and crown tops take the light, and ground shadows sit under their casters. The key re-bake adds only a slight roof brightening; the top-down read comes from the sun direction itself. Shafts at the crown edges are vertical curtains. In the morning and afternoon they slant along the arc.

Regression (`tools/evidence/atmospheric-sunlight-e2e.mjs`, output `reports/production/solar-elevation/regression/`):
15/15 checks pass. They cover transparent coverage and clear pixels, pure chroma green, night and rain gating, local-clock boot, the 15/22/30/60 FPS caps, pollen, clouds, the connected overview and High casters. A first run had one connected-camera check fail while `npm run check` ran concurrently; the isolated rerun passed.

Performance, same-session A/B against `main` (60 fps in every sample; scattering cost = final − off GPU p50):
Medium about 1.6 ms against about 0.7 ms on `main` (+0.9 ms, longer march), High about 2.0 against about 2.2 ms (no measurable change). Connected High final is 10.6–10.8 ms against 10.5–10.8 ms. The off-mode baseline was 7–8.7 ms on both builds this session, against 3.5–3.9 ms in the 2026-12-19 morning session (machine state), so compare within a session only. Short samples only; no soak.

Image-based key re-bake: 23.2 ms measured for one bake, one frame. The default arc produces about 10 bakes per day, so in live local time that is one frame every 20–40 minutes around the middle of the day.

Medium (the default Balanced preset): the rays-only view shows step banding at 12:00 (14 steps over the longer march). No banding is visible in the final Medium frame.

Gates: `npm run check` exit 0 (122 files / 1,492 tests, validate 0 errors / 72 warnings, the same set as `main`), `npm run build` exit 0.

## Skills

`threejs-lighting` was loaded after the implementation, as a review. Its directional-light, target, shadow-frustum and environment-rotation guidance already matched; it changed nothing beyond the zenith guard. Recorded in `content/skills.json`.

## Open (human)

- Visual acceptance against the Dynamic Sun Ray reference (BL-0071). `middayStrength` 0.36 is an **artistic multiplier, not physics**. Its ramp (`smoothstep(0.24, 0.82, sun.y)`) now holds about 09:30–14:30 at 36 % scattering, because the new arc passes y = 0.82 at about 55°. Compare it with the unforced `middayStrength 1` frames in `review-board.jpg`. Whether to raise it is an owner art decision; it was not changed here.
- At 16:30 a soft milky veil sits over the lower crown on both Medium and High.
- At 07:30 and 16:30 the crown's own shadow boundary shows as a pale sheet in the air behind the tree. It is a real occlusion edge, emphasised by the gap-contrast heuristic.
- Near the zenith the azimuth swings quickly through the south (95° at 09:00, 180° at noon, 265° at 15:00), as any high arc does.
- Only Sakura Retreat was captured at all seven hours; the other habitats share the same code path. No second GPU, no soak.
