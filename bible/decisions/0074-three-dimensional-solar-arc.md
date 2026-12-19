# ADR 0074: The artistic sun travels a three-dimensional arc over the habitat

Status: Proposed 2026-12-19. Candidate pending human visual approval; supersedes the artistic-orbit part of ADR 0073.

## Context

The Product Owner rejected the orbital sunlight of ADR 0073. Sunlight seemed to come from the sides all day instead of falling through the canopy. The investigation found four causes in the shared runtime.

1. **Low arc.** The artistic orbit was an equinox great circle at latitude 31° with solar noon at 12:21. It peaked at 58.6°, reached 33° at 09:00 and 15° at 07:30. The vertical component was present but small most of the day.
2. **Atmosphere volume clipped at trunk height.** Each habitat's scattering volume ended 1.75–2.3 m above the terrain and faded over its top 37 %, while the trees stand 3.1–4.0 m. Shafts could only exist between the trunks, so they read as side beams.
3. **March length.** The view-ray march was capped at 3.1–4.5 m. At the 33° camera pitch that reaches only about 2.2 m vertically, so a taller volume would never have been sampled down to the ground.
4. **Side-on image-based key.** The studio IBL key softbox (intensity 7) is authored at 38° and was only rotated around Y to follow the sun's azimuth. At noon the dominant soft key still came from 38° to the side.

The directional light, its target, the shadow camera and the shader direction were already consistent: every consumer used one world-space direction (the atmosphere through the shadow matrix). None of them flattened or reversed it.

## Decision

- `environment.solar.artisticArc` replaces `artisticLatitude`/`noonHour`. It sets sunrise, sunset and noon elevation, plus the Product Owner's reference table of `[hour, elevation]` points and a tolerance. Daylight hours map linearly onto hour angles −90°…90° of a great circle tilted (90° − peak) toward the south. Night continues the same circle below the horizon, so the path stays continuous with no seams. With 06:00 / 18:00 / 85° the arc meets every reference point within 1.0° (10:30 and 13:30 are 67.0° against 68°). The validator and the tests reject content that misses a point by more than the tolerance. The opt-in geographic (NOAA) path is unchanged.
- The scattering volume extends to the tallest measured object in the habitat plus `canopyClearance`, and never stops below the authored profile height. It fades in metres (`groundFade` at the terrain, `topFade` below the top) instead of by fraction, so shafts that start above the canopy reach the ground. The march length is at least the volume height divided by the camera's vertical view component.
- `solar.studioKeyFollow` (1) and `studioKeyStep` (5°): when the sun is higher than the studio key softbox, the studio PMREM is re-baked with only the key at the sun's elevation, quantised to 5°. Fill, rim and dome keep their authored positions, and the key is never lower than authored. Rotating the whole map was rejected because a 47° tilt put the fill and rim below the horizon.
- The shadow camera switches its up vector to north only when |sun.y| > 0.9999, so `lookAt` stays defined at the zenith (geographic tropics, debug override). The artistic arc never reaches that, so the shadow-map axes, and with them the scattering kernel, never flip during the day.
- Developer-only verification: `PocketWorld.setSolarDebug({ sideView, marker })` and `solarDebugReport()`. The side camera looks north from the south of the habitat and shows the trajectory, the virtual sun marker, the incoming-light arrow and the atmosphere volumes. The report reads each direction back from its live object: the light transform, the shadow camera, and the shadow matrix the atmosphere pass last sampled. Neither is ever built by the game.

## Trade-offs

- A taller volume and a longer march spread the same step budget over a longer ray (Medium 14 steps). Measured cost is in the QA report.
- Each key re-bake costs about 23 ms (one frame), about 10 times per day.
- `middayStrength` (0.36) is an artistic multiplier and still dims shafts at high sun. With the new arc it now covers about 09:30–14:30. The midday shafts are therefore faint, vertical curtains, as physics suggests for a sun overhead; they are not forced. Changing it is an artistic decision for the owner.
- With the volume above the crown, the crown's own shadow boundary can appear as a pale sheet in the air behind the tree at low sun (07:30, 16:30). It is a real occlusion edge emphasised by the existing gap-contrast heuristic, not a fixed beam.

Evidence and reproduction: [Solar elevation QA](../../docs/production/QA/SOLAR-ELEVATION.md).
