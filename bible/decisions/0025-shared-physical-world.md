# ADR 0025: Navigation and contact share the physical world

Status: accepted (technical)
Date: 2026-12-11

## Context

An A* route is not proof of physical clearance. The old terrain-height lookup and object footprints could disagree with the rendered pond, collider edges, or a slot moved between ticks. Animation timing alone also could not prove a foot touched a surface.

## Decision

Compile one metric physical layout from canonical tile, object and creature data. The existing grid plans routes against that layout. The Rapier capsule from the production fixture resolves each movement request against the live colliders at a fixed step. Only resolved motion and supported poses produce physical movement contacts. Studio and desktop use that same runtime; the overlays expose its collider, navigation and contact state rather than an editable second simulation.

## Consequences

Object and topology edits replace the physical layout. Position is preserved when a capsule still fits; otherwise the actor is moved to a valid location. Appearance-only variants keep the same physical definitions. Runtime-only bodies and contact state are reconstructed from canonical content, not serialized into existing saves. Future effects can subscribe to contacts without becoming a second source of movement truth.

Both hosts initialize the pinned controller before creating the world. The desktop CSP permits WebAssembly compilation with `wasm-unsafe-eval`, not general script evaluation.
