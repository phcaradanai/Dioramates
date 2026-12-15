# ADR 0018: Nothing may cost its first frame at the hour it first appears

Status: accepted
Date: 2026-12-11

## Context

Profiling the desktop page (460 x 430, medium tier) across a simulated dusk showed a frame-time spike at the first dusk
of every session: **527 ms** in one frame, with the renderer's program count going from 19 to 36. Two causes:

1. The creature's bud light was switched on and off with `visible`. three counts visible lights when it builds a shader
   key, so the light appearing at dusk changed the key of every lit material and recompiled the scene.
2. Things that only exist at some hour (the night halo, the fireflies) compiled and uploaded at their first draw: after
   fix 1 the dusk frame was still **121 ms** (two programs), then **85 ms + 25 ms** for the first draws of the halo and the
   fireflies (the driver links the program and the buffers upload at the first draw, not at `compile()`).

## Decision

- The bud light stays in the scene at intensity 0 by day. It costs a few ALU ops per fragment instead of a recompile.
- `PocketWorld.prewarm()` shows everything hidden for one `compile()` and one draw, hides it again and clears the canvas.
  The desktop page calls it once after its first layout. It is idempotent (a second call costs 3 ms and adds nothing).
- Rule for new effects: anything that appears only at some hour or state must be reachable by `prewarm()` (a hidden object
  in the scene graph is enough), and must not change the number of lights.

## Consequences

- Measured over two full simulated days (one frame per 0.2 h): geometries 142, programs 21 and textures 5 at the start and
  at the end, worst frame 6.8 ms, p95 4.4 ms, mean 2.55 ms. Before: 527 ms at the first dusk.
- Re-measured on the final Milestone 02 build (`reports/m02/dusk-hitch-m02.json`), with a different method: the desktop
  page at 460 x 430, medium tier, device pixel ratio 2, running real frames with the clock at x60 for 48 simulated hours
  (two dusks and two dawns; 2 160 frames in 36 s at 60 fps). Every requestAnimationFrame interval was recorded: p50
  16.7 ms, p99 18.1 ms, worst 20.6 ms, none over 33 ms; the renderer's program count stayed at 22 and the texture count at 5
  from the first frame to the last (geometries 149: Milestone 02 added parts). This is frame pacing in the Studio's browser
  pane, not GPU time, and the two sets of numbers are not comparable with each other; both show no first-use hitch.
- Start-up pays a one-off compile and draw; `prewarm()` reports how long it took.
- A tier change that alters shadow settings can still compile new programs; it is rare and user-driven.
