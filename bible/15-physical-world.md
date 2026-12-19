# 15 · Physical World

**Status: provisional.** This is a technical standard for the existing forest, not approval of any art candidate. The metric scale and creature size limit in [chapter 12](12-world-scale.md) still apply. Studio and Electron use the same `PocketWorld` and the same canonical content.

## Authoring rules

- Each solid prop gets a simplified box or cylinder. Set its dimensions and local center to the part that physically obstructs Curlet, not the complete render bounds. A tree trunk is solid; the canopy above Curlet is not a full-width wall. A horizontal log has a box, not a circular clearance halo. Grass and soft dressing remain traversable. A slot's scale and rotation apply to its body as they do to the visual prop. Color variants share the collider; they never resize it.
- A tile's level defines its cap elevation. A pond has a bank and a lowered, solid bed, not a flat floor at the water surface. Walkability is a policy distinct from physical support. Blocked water denies entry in both the planner and controller; wading allows the capsule to reach the bed. Neither mode swims. Empty space beyond a tile has no floor.
- Plan on the metric tile grid using the resolved colliders and walkability. Execute on the same layout with the fixed-step Rapier controller from the production fixture. The planner supplies routes, never actor height. Actual support, obstacle blocking, steps, and gravity determine the root transform. The renderer interpolates samples rather than moving the physics capsule.
- If a walk-to activity marker is blocked, use a nearby clear cell center as its approach point. Keep the action's focus on the authored object. Never approach a midpoint that puts the capsule back in the obstruction.
- Structural edits replace the shared layout, regenerate navigation, and invalidate stale paths. Retain an actor's position when it is still valid; move it to safe ground if an edit encloses it or denies its current location. Removing its support can make it fall. Only recover an out-of-world actor after it has dropped below the diorama; never add an invisible floor. The physical world is derived on load and does not change the player save format.

<!-- bible:begin physical-settings -->
> Generated from `content/standards.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

> Generated from `content/creatures/curlet.json` (candidate, v3). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value |
|---|---|
| Capsule height | 0.56 m |
| Capsule radius | 0.158 m |
| Gravity | 9.81 m/s² |
| Water traversal | blocked |
| Maximum tile step | 0.25 m |
| Water surface below cap | 0.075 m |
| Pond bed below cap | 0.16 m |
<!-- bible:end physical-settings -->

## Surface contact contract

Steps and resting impressions require an authored plant or settle and an actual supporting surface under the pose. A drop's landing comes from the grounded transition and impact speed. Wall contacts carry the solver's impact point. Events include world position, movement direction, intensity, surface, collider ID, and contact radius. The contact physics is shared; existing weather and VFX decide how to respond. Studio pose scrubbing and unresolved contacts do not create terrain traces. Do not add timers for footsteps or infer support from a nearby walkable cell.

## Studio and verification

Open **Scene & Tiles → Physical world (functional)**. Select a tile or object slot to inspect and edit its elevation, surface rules, or collider. The card also exposes movement and water rules and the rig's foot spacing and forward offset. The contacts overlay shows measured points from that rig and the controller; recorded world-space witnesses are not editable. Arm the movement trial and click the scene to drive a deterministic route. Edits use the normal Undo and Save flow. **Present** hides diagnostics. No diagnostic setting changes the desktop view.

- `npm run production:physics` runs the original synthetic wall, fall, seam and route gates against the shared character controller.
- `npx vitest run tests/physicalWorld.test.ts tests/contact.test.ts tests/nav.test.ts` checks the shipped forest and the contact and navigation contracts.
- `npm run production:physical-world` runs the rendered forest, live mutation and Studio save/reload tests against a disposable copy of the canonical content. See [M04 evidence](../reports/m04/PROGRESS.md).
- `npm run production:desktop` verifies the native Electron host can build, start, simulate and render the same world.

## Route clearance · Living Glade trial

Use the offset root collider for both the visible sakura and its impostor. For each family, distinguish body space at a prop from the supporting capsule on a bridge. The shared route grid favours wide lanes and keeps narrow passages available when the wider graph would fragment. A connected graph alone cannot certify physical traversal. Inspect tight cells and play the route in Rapier. See [ADR 0055](decisions/0055-living-glade.md).
