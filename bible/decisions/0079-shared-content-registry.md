# ADR 0079: Shared content registry and synchronized Studio

Date: 2026-12-19

Status: Implemented for technical synchronization. Art and language approval remain human decisions.

## Context

The desktop shell maintained its own habitat list, and the Lab collection view mixed collection themes with
playable scenes. The Lab could preview the original forest terrain while other scenes and compositions
had no equivalent live preview. Documentation and screenshots described earlier content.

## Decision

Use `content/registry.json` for section paths, the default scene and registered habitat IDs. The shared
content loader and Electron shell read the same registry. Lab scene previews instantiate the shared
`PocketWorld` and use the registered scene and selected composition. The collection taxonomy remains a
separate view of its own definitions.

Generate the habitat and asset catalogs from the validated runtime inventory. Check their freshness and
the desktop capture fingerprint during the project check. Changes to runtime inputs require regenerated
captures. Registry changes require a rebuilt desktop application and a restarted Electron shell.

Preserve stable IDs and existing player data. The content digest changes with the registry while the
save schema and migration history remain unchanged. Placement, availability and art approval have
separate meanings.

## Consequences

The inventory exposes active, parked and unplaced definitions and lists directly bound assets. Files
without a direct binding remain preserved until their owners establish their use. Automated checks
verify consistency and runtime rendering. Human art and Thai linguistic review remain separate.
