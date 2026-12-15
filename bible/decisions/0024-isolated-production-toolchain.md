# ADR 0024: Verify production tools without changing the game runtime

Status: accepted
Date: 2026-12-11

## Context

Dioramates needs repeatable authoring, export and physical-contact proof before redesigning any assets. A successful install, a planned path or an automated composition score does not establish that capability.

## Decision

- Use native Windows Blender headless with bundled Python, pinned npm tooling and the existing Ego browser. No always-on MCP listener or third-party hosted authoring service is required.
- Use a development-only workspace in the existing Studio for disposable composition, GLB and particle fixtures. The particle fixture uses the shared bounded emitter; it does not add a new runtime particle library. Evaluate original and optimized assets under identical camera, light and animation.
- Verify Rapier support and collision in a fixture with the existing grid route planner. Keep movement authority, water eligibility and pathfinding separate. The fixture does not migrate the game's creature movement.
- Keep composition inventory, cameras and scale controlled. Spacing, clearance and focal visibility are diagnostics, not artistic rankings or automatic approvals.

## Consequences

The game keeps its renderer, world, saves and content. Native tools and generated proof can be reproduced using [chapter 14](../14-production-toolchain.md). Candidate and approval policy remains unchanged. Runtime collision, authored hero assets and a final composed scene require separate work.
