# ADR 0006: A procedural creature without a skeleton

Status: accepted (technical); the creature's look is provisional (artistic)
Date: 2026-12-10

## Context

The Golden Creature must be adorable and expressive with "no unnecessary rig complexity", must stay recognisable in
any colour, and must be fully editable in the Studio.

## Decision

- The creature (`src/render/creature.ts`) is generated from `creatures/curlet.json`: an analytic rounded body, face
  features placed on the body surface, a belly patch, feet and a tail, and a **fiddlehead curl** whose centreline is
  integrated every frame from the pose, curling tighter toward the tip.
- Animation drives a small set of named channels (lift, squash, lean, curl, eye and mouth shapes, feet, tail, bud
  glow, …) through sparse keyframe clips, layered with procedural breathing, blinks, eye saccades, gaze and
  spring-driven secondary motion (the layering is described in chapter 06).
- Colours and finishes come from variants; there are no per-variant meshes.

## Consequences

- Very few moving parts and tiny clips: charm comes from timing, squash and springs rather than from bones.
- The silhouette is identical across variants by construction.
- Species with limbs would need an extension to the rig; the data model (channels and clips) would carry over.
