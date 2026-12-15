# ADR 0011: A schema-driven Studio with a validating, undoable store

Status: accepted
Date: 2026-12-10

## Context

The Studio must let a person inspect, select, move, rotate, adjust, preview, save and reload real assets and
configuration across geometry, materials, tiles, creature, animation, behaviour, lighting and economy, and stay
useful as the schema grows. A bespoke form per section would rot.

## Decision

- **One inspector** generates forms from the zod schemas: objects, records, arrays, tuples, enums, numbers (slider
  plus box using the schema's min and max), strings (with material, object, clip, tile type and palette-colour
  pickers) and a raw-JSON field for unions. Descriptions become help text.
- A **store** holds the working content. Every edit is validated *before* it applies; invalid values are refused with
  the schema's message. Edits coalesce into undo steps, sections track their dirty state, and saving writes only
  changed sections through the Studio API.
- Structural edits re-apply live to the shared world (debounced); value edits apply immediately.
- **Selection refers to content ids** (tile, slot, creature), never to runtime objects, so it survives rebuilds.
- If a file changes on disk (an agent or another editor) the store reconciles: clean sections reload, dirty sections
  raise a conflict the user resolves.
- Scene operations (move, swap, rotate, re-level, add, fill a slot, nudge) are validated, undoable store edits shared
  by buttons, keys and the 3D gizmo.

## Consequences

- A new schema field is editable the day it exists.
- Every Studio change is a content change, so it is saved, diffed, validated and reloaded by the desktop like any other.
- Union-typed fields fall back to JSON editing until they get a dedicated control.
