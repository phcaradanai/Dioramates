# ADR 0058: Forest Glade trodden meadow (Art & Feeling First, slice 3)

Status: Proposed 2026-12-18 · Pending Human Art Approval

A directed walk across the Glade produced 35 footsteps and no visible answer from the world. The surface field did record grass pressure, but it recovered at 1.4/s, so the meadow forgot each step in under a second. The blades it flattens are ankle-high since BL-0042, too small to read.

Decision: a habitat may carry `scene.atmosphere.trail` (recovery, strength, tint). In Forest Glade pressed grass now stands back up over about 17 s, and the ground shader lifts the pressed cells toward a pale sage (flattened blades catch the sky). A walk leaves a soft lighter swath that fades. It reuses the surface texture's grass-pressure channel: no new texture, pass or save field. Other habitats omit it and are unchanged.

Evidence: `reports/production/art-creature/` (trodden-path-*). Technique: `trodden-meadow-memory` (trial).
