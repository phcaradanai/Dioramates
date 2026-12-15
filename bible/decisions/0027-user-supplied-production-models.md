# ADR 0027: Production 3D models are supplied and approved by the user

Status: accepted

Date: 2026-12-12

## Context

The M06 environment redesign (agent-authored tree, rock, bush and understory geometry) was rejected by the user for visual quality regression. The art was restored to its pre-M06 state; the rejected assets are kept only in the Git branch `rejected/m06-art`.

## Decision

- All production 3D models are supplied and artistically approved by the user.
- Agents do not generate, redesign or replace production model geometry without explicit user approval.
- Agents own integration, scale, pivots, collision, navigation, non-destructive optimization, rigging, animation, VFX and game systems.
- Original user-supplied assets are preserved unmodified; derived files (optimized, rigged) are written beside them, never over them.
- The existing procedural builders, the Blender pipeline and the specialist skills remain as tooling, not as authority over art.

## Consequences

The forest keeps its pre-M06 geometry until the user supplies models. Production is on hold for art. Nothing in this ADR approves any asset; approval stays a human action in the Studio.
