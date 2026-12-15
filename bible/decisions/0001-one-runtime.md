# ADR 0001: One runtime for the Studio and the desktop

Status: accepted
Date: 2026-12-10

## Context

The brief requires that the Studio and the playable desktop preview share one runtime, so that a change made in
the Studio is the real asset the player sees, with no equivalent system rebuilt for each host.

## Decision

`PocketWorld` (`src/world/world.ts`) is the only runtime. It builds terrain, props, the creature, water, sky,
lighting, effects and ambient life from a `Content` object and can re-apply changed sections live
(`setContent(content, changedSections)`). A host adds *policy* only:

- The Studio adds orbit camera, selection, gizmos, overlays, the compare pane and editing.
- The desktop page adds frame limiting, adaptive quality, smart click-through, gentle input and the points readout.

Pure logic (tiles, navigation, animation, brain, economy, validation) lives in `src/core/` with no rendering or DOM,
so the runtime, the Studio, the CLI tools and the tests all use the same code.

## Consequences

- A Studio edit *is* the runtime asset: there is no export or build step between them.
- A feature is implemented once, in the shared world; a host-specific fork of a system is a rule violation.
- The world must tolerate being rebuilt in parts, so every builder takes content in and returns disposable objects.
- Tests and tools can run the same logic headless.
