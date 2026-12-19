# 01 · Game Design

## Vision

Pocket Biomes is a cozy idle game that lives in the corner of your desktop: a small, beautiful diorama where
original creatures wander, nap, play and are collected. The central experience is **a beautiful little world
living quietly in the corner of the desktop**. It should feel like a tiny window onto somewhere calm, not like
a program that wants something from you.

## Pillars

1. **Calm first.** The game never demands attention. Nothing flashes, nags or expires. A glance should be
   pleasant and an hour away should cost nothing.
2. **Alive when idle.** The world must be interesting with nobody touching it: creatures decide for themselves,
   the weather and light drift, small things happen. Nothing loops in lock-step; timing is varied so it never
   looks mechanical (chapter 06).
3. **Collect and customise.** Hatch eggs, find rare colours, unlock tile and object variants and rearrange the
   diorama. Rarity is about presentation and delight, not power or pressure.
4. **Light on the machine.** It runs in the corner all day. Frame rate, quality and simulation rate adapt to
   whether the window is being used, so CPU, GPU and memory stay low (chapter 09, chapter 10).
5. **One world, one source of truth.** What you tune in the Studio is the world that runs on the desktop. There
   is no export step and no second implementation.

## The loop

**Watch → collect → unlock → customise → return.**

- *Watch:* the creature goes about its day; you may poke, pet or call it, gently.
- *Collect:* creatures generate **Dewdrops** passively, more when happy and more again when they are rarer.
- *Unlock:* Dewdrops are meant to buy eggs, colour rolls, object variants and new tiles.
- *Customise:* arrange tiles and objects into your own little biome.
- *Return:* offline time still counts, with an efficiency and a cap so absence is never punished and never exploited.

## What is real today and what is prepared

| Area | State |
|---|---|
| The world, the Golden Scene and the Golden Creature | Built and running in the Studio and on the desktop |
| Behaviour, animation, lighting, VFX, ambient life | Built; tuned by content, inspectable in the Studio |
| Passive Dewdrop generation | Working prototype |
| Eggs, colour gacha, object variant unlocks, tile unlocks | **Architecture only**: data in `economy.json`, pure roll functions and tests, no player-facing flow |
| Tile expansion in play (placing new tiles as the player) | Supported by the tile standard and the Studio; no in-game flow yet |

The generated inventory below is the honest picture of how much content exists.

<!-- bible:begin content-inventory -->
> Generated from `content/tiles.json` (provisional, v1) and `content/objects.json` (provisional, v1) and `content/scenes/forest-glade.json` (provisional, v5) and `content/creatures/curlet.json` (candidate, v3) and `content/creatures/curlet.behavior.json` (candidate, v1) and `content/creatures/curlet.anim.json` (candidate, v1) and `content/environment.json` (provisional, v1) and `content/desktop.json` (provisional, v1) and `content/economy.json` (provisional, v2). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| What | Count | Note |
|---|---|---|
| Tile types | 37 | Modular, rotatable ground tiles |
| Placed tiles (Golden Scene) | 9 | Curlet's Secret Garden |
| Objects | 115 | Trees, bushes, rocks, flowers, mushrooms, log, water, decor |
| Object variants | 124 | Cosmetic only (colour, finish, petals); never change footprint |
| Creature species | 1 | Curlet, the Fiddlehead Dumpling |
| Creature colour variants | 8 | common 2, uncommon 2, rare 2, epic 1, legendary 1 |
| Behaviours | 15 | Needs-driven utility AI |
| Player reactions | 20 | Gentle responses to the player |
| Animation clips | 30 | Sparse keyframes over named pose channels |
| Time-of-day keys | 11 | 18 minute accelerated day |
| Camera presets | 5 | Shared by Studio and desktop |
| Quality tiers | 4 | Plus adaptive "auto" |
| Eggs (architecture only) | 2 | Not live; data and pure roll functions |
<!-- bible:end content-inventory -->

### Registered habitat scenes beyond the Golden Scene

The generated inventory above describes the Golden Scene and the default content sections. The runtime also registers the standalone habitat scene files in `src/core/content.ts` → `HABITAT_SCENES`: the original companion habitats plus the thirteen **Living gardens** (Forgotten Hollow, Oasis Ruins Sanctuary, Countryside Waterfall Village, Fantasy Tea Garden, Frostland Kingdom, Pastel French Garden, Golden Oasis, Enchanted Twilight Forest, Mossy Sanctuary, Ember Valley, Alien Lunar Garden, Clockwork Botanical Garden and Crystal Cavern). The Living gardens are **provisional candidates for human art and native Thai review**; they are not approved standards and are not silently promoted into the production connected-world roster. Their readable inventory, local palettes, nine-tile themes, landmarks and Thai/English catalogue copy is [docs/production/HABITAT_CATALOG.md](../docs/production/HABITAT_CATALOG.md); the machine sources remain `content/scenes/*.json`, `content/materials.json`, `content/objects.json` and the locale catalogs. Local companion play/rest follow-through and per-garden discovery gestures are described in [ADR 0071](decisions/0071-living-gardens.md) (Proposed). Since the 2026-12-18 habitat art correction ([ADR 0072](decisions/0072-habitat-art-correction.md), Proposed), each garden is built around the owner tree its concept calls for (hollow, palm and acacia, birch and pine, golden ginkgo, frozen willow, cubic topiary, joshua, saguaro and acacia, dungeon crystal, banyan, molten crystal, alien mushroom, steampunk gear, glowing crystal), with its own nine-tile layout and water topology rather than a shared template; recolouring is only a light tint (dye 0.04–0.12) and never replaces the correct species. Tree inventory, usage, palette and composition matrices: [habitat art correction](../docs/production/habitat-art-correction/README.md).

## Idle-first design rules

- No fail states, no punishment for being away, no timers that expire while you are gone.
- On-screen UI is minimal: a small points readout that fades away on its own, and nothing that needs a click
  (chapter 09).
- Reactions to the player are gentle: a creature may notice, look, wiggle or come over; it never snaps.
- A new behaviour must make the world more charming when watched, not just busier. If it does not read in a
  glance at the corner of the screen, it is too subtle or too fussy.
- Rarity must never make a creature look *better* in a way the common ones cannot match for charm; rare ones are
  *different* (finish, colour story, a little extra glow), and every colour stays recognisably the same creature.

## Scope of the foundation

The brief is to build the foundation first, then bring one beautiful little world to life. That means one polished
scene, one original creature, the Studio, the desktop preview and the standards that let the next hundred
creatures and tiles be added without anyone re-deciding the look. Quality over quantity: more content waits until
the Golden Scene and Golden Creature are approved (chapter 02).

## Open questions for human taste

These are deliberately left provisional:

- Is the creature's personality (quiet, curious, a little sleepy) the right first impression?
- Is the daily rhythm (how long a day lasts, how much of it is night) calm enough to leave running?
- How soon should the first egg and the first unlock appear in a play session?
- Which of the three tree variants should be the default in a fresh scene?
