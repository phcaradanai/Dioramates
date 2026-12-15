# ADR 0026: Compare forest compositions without forking the scene

Status: accepted (technical); all three art proposals remain provisional

Date: 2026-12-11

## Context

The forest needs competing spatial designs, not new biomes or divergent copies of the same asset and physics standards. The Scene & Tiles editor, desktop hot reload, player saves and review snapshots already work with one canonical scene.

## Decision

Store named alternatives alongside the original in the scene. The selected layout is the normal tile array; the other layouts retain their tile edits in the same document. Switch and edit via the existing undoable scene draft. Save publishes that working selection to both hosts. Seed, creature spawn identity, ambient settings, assets, collision, navigation policy and progression remain shared.

## Consequences

An old scene without alternatives loads as before. `npm run validate` checks parked layouts as well as the working one. The desktop does not grow a second layout switcher or a new save format. The original remains selected on delivery. Studio Compare and Save do not constitute human art approval.
