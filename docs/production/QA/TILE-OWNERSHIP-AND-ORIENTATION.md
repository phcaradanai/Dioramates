# Tile ownership and orientation review

The [comparison gallery](../../../reports/production/tile-ownership/index.html) contains matched gameplay views of all 20 active habitats, individual tile views, and the gacha lifecycle. The [audit](../../../reports/production/tile-ownership/audit.json) records the historical transforms, contact measurements and navigation checks.

The task baseline was local main at `726a3b2f`. The earlier camera and spatial revisions `4c93b0c8` and `0a78a4c2` were also compared where the asset existed. The baseline screenshot scene hashes match the task baseline. The gallery uses those recorded desktop captures as its before references.

## Targeted changes

| Habitat | Asset | Reason |
|---|---|---|
| Moonbell Springs | `cozy_nest` | Reveals the opening and preserves the stepping-stone approach. |
| Sakura Retreat | `cozy_tea_hut` | Reveals the entrance and keeps the floor on the owning tile. |
| Autumn Hollow | `hollow_log_retreat` | Reveals the opening while preserving the creature’s route to its rest anchor. |
| Coral Lagoon | `lagoon_seashell_retreat` | Reveals more of the opening while preserving its accessible approach and ground contact. |
| Frostveil Village | `frost_igloo_retreat` | Grounds the entrance rim and keeps its approach walkable. |
| Clockwork Botanical Garden | `sakura_pavilion` | Grounds the deck and reconnects its approach. The facade angle is unchanged. |

The other 14 habitats retain their placements, including Forgotten Hollow and Ember Valley. No asset scale, model, camera configuration or approved snapshot changed. The modelled foundations and terrain remain part of the same tile placement.

## Validation

- Shared placement and navigation checks found no new spatial issues, unreachable points or navigation islands across the 20 habitats.
- All nine authored waterfall fronts meet water in the shared physical layout. Bridge and pathway checks remain part of the placement audit.
- An isolated Electron run exercised gacha acquisition, placement, movement, replacement, restoration, tile removal and explicit decoration detachment. The saved tile association survived parking. A unit test verifies that a tile carrying an owned decoration cannot be exchanged until the decoration is detached.
- English and Thai decoration controls were inspected at 640 × 600 and 460 × 430. Native Thai and final art acceptance remain human review.
- Lab Studio uses the shared runtime and exposes the matched gameplay comparisons.

## Human review

The shrub at `pastel-french-garden / rose_lily_basin / se` overlaps the tile seam. Its ground contact is visually ambiguous. The original placement remains in place for human review, with an [individual view](../../../reports/production/tile-ownership/tiles/pastel-french-garden-review.png). The footprint estimate is diagnostic and does not constrain natural overhangs. The paired views document the visible ground contact of the three corrected shelters whose estimated footprints also cross a seam.
