# B contact telemetry interpretation (correction)

The milestone JSON contains `contactState.splashDelta: 4` and `windowSeconds: 0.5`. That pairing is withdrawn as an interpretation: it does **not** mean four splash particles were emitted in a 0.5 s window.

- The number 4 is `world surfaceEvents.splashes at the milestone snapshot (48.583 s)` minus the contact base `0` sampled at 2.194 s: a cumulative **world-counter** difference since ~2 s.
- Around the contact the 0.5 s sampler saw: 46.210 s = 0, 46.845 s = 1, 47.480 s = 2, 47.982 s = 3, 48.583 s = 4. The counter increments occurred across ~1.74 s, not four in 0.5 s.
- The counter is not a particle-emission count; it can rise before non-rest splash particles are emitted.
- The contact screenshot is at ~46.9 s, i.e. sampler-aligned, not aligned to a specific emitted splash frame. Future improved-build recording should trigger on the actual contacted splash event rather than 0.5 s sampling.

What remains true at contact (B milestone 6): puddled **grass** cell with local water **0.3278 > 0.23**, six mud marks, shake active; 24 shake-active 0.5 s samples over the run, maximum sampled roll **16.01°** at 63.155 s. The B clip, milestone PNGs, contact sheet and raw `events.json` are preserved; this file is the corrected interpretation.
