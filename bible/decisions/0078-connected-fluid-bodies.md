# ADR 0078: Connected fluid bodies, waterfalls and lava pools

Date: 2026-12-19

Status: Proposed trial (implementation in the `main` working tree, not yet committed). Not approved: human visual and art review, and native Thai review of the lava copy, are pending. Nothing in `approved/` or `assets/golden/` changed. ADR 0077 belongs to the parallel visual-direction work and is not affected.

## Context

Water tiles were closed pools or open streams. Two adjacent ponds kept a dark bank between them, so a lake of several tiles read as separate pools with seams. A one-level step between two pools had no water spill, and lava did not exist. The Product Owner asked for connected lakes, rivers and waterfalls that update live as tiles are placed, replaced or removed, with the same connection principles for lava, while keeping modular tile ownership and the performance targets.

## Decision

### One join rule in the resolver (`src/core/fluidBodies.ts`)

- `connectFluidTiles` runs inside `resolveTiles` once per fluid code (`FLUID_CODES = ['w', 'l']`), so every consumer (terrain, physics, navigation, placement, validation, Studio, world) sees the same resolved tiles. Each tile carries its effective `cells` and `edges` and a `fluid` record per shared side: `joined`, `fall` (a one-level step) or `refused`, with a reason. Records from the water and lava passes are merged; a pass reads only its own code, so water and lava never join each other.
- Two tiles join only when both are the same code, neither is a frozen lake, the spans match along the shared side, and the bank strip has no occupied slot. A closed side opens by exactly one bank cell. A tile may open at most two sides (a straight channel or a corner), which allows 2×2 lakes.
- Water: a level difference of 1 is a waterfall; a difference larger than 1 is refused. Lava: any level step is refused (`lava pools join only on one level`), because lava has no spill sheet.
- `fluidBodies(tiles, code)` returns the bodies (union of joined sides) with cell counts, levels and waterfall counts. Removing or replacing a tile re-resolves the whole scene, so the bodies, banks and seams update live.
- `checkConnections` skips the land-step check only for a side recorded as `fall`.

### Render

- A corner-joined water tile uses the rectangle water plane. Its cap is four bank bands around the water hole, with no cap over open sides (`capBandGeos` in `src/render/terrain.ts`). Lava tiles use the same bands when joined.
- Waterfalls (`src/render/waterfall.ts`): one vertical plane over the shared seam, spanning the water along the seam, from the upper surface down 0.25 m into the lower pool. The material is the shared `waterfall_sheet` (materials.ts, the layered-waterfall-sheet technique), not a new shader. No model geometry is added.
- Lava (`src/render/lava.ts`): a closed or joined pool cuts a hole in the cap like a pond and sits on a dark basalt bed that stops at open borders. The surface is one emissive plane per tile, with noise in world coordinates, so a joined pool shows one continuous molten surface. Lava never counts as water: no ripples, debris, rain hits or fish.
- Fish lanes (`buildFishLanesForBodies`, `src/render/marine.ts`): each body's lanes try an orbit across the body's seams first, with every sampled point keeping a 0.16 m margin from the body's outer shore. When no orbit fits, the lane falls back to the rect-confined lane. A single rect produces the same school as before.

### Content

- `surfaces.l` (`lava`, not walkable, not ground, not water), `edgeCompat ['l','l']`, and `types.lava_pool` (a pool with the pond rule), with `tile.lava_pool.name` in `en-US` and `th-TH`. The Thai copy is provisional pending native review.
- Colours come from the master palette (`content/palette.json`, group `hazard`): `lava_core` #FFEB73, `lava_hot` #FF851F (accent), `lava_crust` #43241F, and the basalt bed `lava_bed` #4D332E in terrain. The crust was lifted from the first draft (L 0.22) to meet the palette floor (L 0.28 minimum; the accent flag allows the hot glow's chroma).

## Consequences

- Connected bodies update live in `applyPlayerScene` through the same resolver; no separate water or lava state is saved.
- Coral-lagoon's fish school changes: multi-tile bodies now use the body-spanning lanes. The school stays deterministic for a seed.
- The waterfall is subtle from the default camera (0.25 m drop). Its clear read is at close range; an art decision is needed.
- Lava waterfalls, lava flow between tiles, and lava fish or debris are not implemented.
- No A/B comparison has been run for the connected path, and the desktop frame budget is not claimed.
- The Technique Library records the work as `connected-fluid-bodies` (trial, v2). `layered-waterfall-sheet` moved to v3 for its tile-seam usage and `ambient-marine-silhouette-school` to v2 for the body-aware lanes.

## Evidence

- Unit tests: `tests/fluidBodies.test.ts` (24 tests: water joins, rotation, merges, splits, corners, waterfalls, the two-level refusal, frozen lakes, determinism, the waterfall sheet, fish across bodies, lava pool resolution, lava joins, lava level-step refusal, lava never joining water).
- Real Electron runs (`tools/evidence/water-network-e2e.mjs`, one water surface per water tile, one lava surface per lava pool, joined lava planes reaching their shared border, no renderer errors):
  - forest-glade: 21/21 checks over 9 arrangements (`reports/production/water-network/`).
  - coral-lagoon: 22/22 checks, including one check that at least one fish swims across two tiles of one body. In a six-second sample of the 2×2 lake, 6 of 6 fish did (`reports/production/water-network/coral-lagoon/`).
- Per-step frame rate, draw calls and triangles are in each `result.json`. They describe isolated test arrangements, not full habitats, and are not an A/B comparison.
