# ADR 0031: Keep creature motion, anatomy, and presentation separate

Status: provisional (C01 only)
Date: 2026-12-12

## Context

The original Curlet test asset contains three static parts and no armature, morphs, or clips. Rebuilding a skeleton or new anatomy for it would turn a technical fixture into an art decision. Idle and Walk use the existing procedural pose and gait; Jump adds a small visual envelope to a physically driven action.

## Decision

- The fixed-step capsule owns world position and landing. A cue may deform the rig before an impulse; it may not adjust world height or suppress collision. Ground probes and the capsule report contact independently of the displayed representation.
- The Creature Lab changes the stage, camera, and trial inputs, not the motion stack. Scrubbing replays the same fixed steps. Preview tuning is not a content save or a desktop setting.
- The full runtime mesh is the default. The static source view and layered view are comparators. A layered recipe needs its own matched-view fidelity and cost evidence before it can replace the mesh; changing presentation cannot change physics, reach, or attachment locations.

## Consequences

The Curlet rig and source-part fit remain species-specific. Reusing an action on another approved model requires compatible pose channels and attachment and contact conventions, not Curlet proportions or personality. See the [review recipe and evidence](../../reports/c01/README.md).
