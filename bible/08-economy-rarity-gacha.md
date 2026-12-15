# 08 · Economy, Rarity and Gacha

The economy rewards time in the desktop world with Dewdrops. Spend earned Dewdrops on eggs, capsules, and
expansion. No real-money purchases. Both eggs include Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus and Grubbin. Noctule is excluded pending human approval. Existing Nimbus saves remain valid. Prices and rarity weights are unchanged.

## Principles

- **Calm and fair.** No fail states, no expiring timers, no pressure to be present. Being away is never punished
  (offline time counts at an efficiency, up to a cap) and never exploited.
- **Odds are visible.** The desktop Shop shows rarity chances before purchase; the tables below come from the same content.
- **Rarity is presentation.** Silhouettes, patterns and finishes can distinguish designs. Creature rarity affects income;
  equipping a cosmetic never changes it.
- **Everything is data.** `economy.json` defines Dewdrops and eggs; `collection.json` defines capsules, capacity, and exchange values.
- **Ownership is separate from use.** Extra copies remain owned. Compatible copies can be used separately or explicitly exchanged.

## What is live and what is prepared

| Piece | State |
|---|---|
| Passive generation (rarity-scaled, mood-boosted, sleep-adjusted, offline-aware) | Active desktop creatures |
| Creature Eggs | Purchase, incubate, hatch and select active creatures |
| Habitat and Style Capsules | Collect tile, decoration or coat copies; use or exchange duplicates |
| World capacity | 9 / 3, 18 / 6, 27 / 9, 36 / 12 tiles and creatures |

## Rarity and passive points

<!-- bible:begin rarity-table -->
> Generated from `content/economy.json` (provisional, v2) and `content/creatures/curlet.json` (candidate, v3) and `content/objects.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Rarity | Label | Colour | Base weight | Points multiplier | Dewdrops per minute (awake, base) | Creature variants | Object variants |
|---|---|---|---|---|---|---|---|
| `common` | Common | rarity_common | 55 | × 1 | 10 / min | 2 | 28 |
| `uncommon` | Uncommon | rarity_uncommon | 28 | × 1.25 | 12.5 / min | 2 | 4 |
| `rare` | Rare | rarity_rare | 12 | × 1.6 | 16 / min | 2 | 2 |
| `epic` | Epic | rarity_epic | 4 | × 2.2 | 22 / min | 1 | 0 |
| `legendary` | Legendary | rarity_legendary | 1 | × 3 | 30 / min | 1 | 0 |
<!-- bible:end rarity-table -->

### Passive rules

<!-- bible:begin passive-rules -->
> Generated from `content/economy.json` (provisional, v2) and `content/creatures/curlet.json` (candidate, v3). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Currency: **Dewdrop** (`dew`, plural Dewdrops). Base generation is 10 per minute per creature, scaled by rarity.

| Setting | Value | Meaning |
|---|---|---|
| `passive.moodBonus` | 0.25 | Extra multiplier at full joy |
| `passive.sleepMultiplier` | 0.6 |  |
| `passive.offlineEfficiency` | 0.5 |  |
| `passive.offlineCapHours` | 8 |  |
| `passive.popupEvery` | [35, 70] |  |
<!-- bible:end passive-rules -->

## Eggs and odds

<!-- bible:begin egg-odds -->
> Generated from `content/economy.json` (provisional, v2). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

Odds are the egg's rarity weights normalised to percentages.

| Egg | Label | Cost | Hatch | Species pool | Rarity odds | Status |
|---|---|---|---|---|---|---|
| `meadow_egg` | Meadow Egg | 40 | 2.5 min | curlet ×1, pipkin ×1, puddlim ×1, cinderpuff ×1, nimbus ×1, noctule ×1 | common 55%, uncommon 28%, rare 12%, epic 4%, legendary 1% | provisional |
| `gilded_egg` | Gilded Egg | 120 | 3 min | curlet ×1, pipkin ×1, puddlim ×1, cinderpuff ×1, nimbus ×1, noctule ×1 | common 55%, uncommon 28%, rare 12%, epic 4%, legendary 1% | provisional |
<!-- bible:end egg-odds -->

## Colour gacha and unlocks

<!-- bible:begin unlocks-table -->
> Generated from `content/economy.json` (provisional, v2). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

**Colour gacha**

| Setting | Value | Meaning |
|---|---|---|
| `colorGacha.cost` | 80 |  |
| `colorGacha.rerollCost` | 40 |  |
| `colorGacha.status` | provisional |  |
| `colorGacha.note` | Rolls a creature colour variant using rarity weights; same silhouette guaranteed by construction. |  |

**Object variant unlocks**

| Object / variant | Cost | Status |
|---|---|---|
| `tree_round/autumn` | 240 | provisional |
| `tree_round/sakura` | 400 | provisional |
| `mushroom_cluster/glowcap` | 160 | provisional |
| `bush_round/berry` | 80 | provisional |

**Tile unlocks**

| Id | Label | Tile type | Cost | Status |
|---|---|---|---|---|
| `expand_meadow` | Extra meadow slab | meadow | 260 | provisional |
| `expand_pond` | Second pond | pond | 480 | provisional |
| `expand_path` | Path extension | path_straight | 120 | provisional |
<!-- bible:end unlocks-table -->

## Collection catalog

`collection.json` (Content & Collection V1.0) is the catalog: eighteen habitat themes, seven body families with
attachment-socket contracts, sixty skin concepts, and the capsule rolls that hand rewards out. Statuses are
honest — `playable` is live in the runtime, `provisional` can be used with existing assets but is not final art,
and `planned` has no binding and cannot be acquired. Each habitat's nine entries describe its 3×3 design in
row-major order, independent of where a player places owned tiles. Capsules roll a rarity tier by exact weights
and then uniformly among that tier's acquirable
entries, so no weighted tier can land on nothing. Skins are identities, not recolors: every acquirable skin
carries a coat pattern painted surface-only over its bound variant, and a bound skin's presentation must match
the variant it unlocks (the validator errors on drift). Quality references for the catalog live in
`assets/references/` — take qualities only, never copies.

<!-- bible:begin collection-capsules -->
> Generated from `content/collection.json` (provisional, v1) and `content/economy.json` (provisional, v2). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

**Capsules** (roll a rarity tier by weights, then uniformly among that tier's acquirable entries)

| Capsule | Label | Cost | Rarity odds | Note |
|---|---|---|---|---|
| `habitat` | Habitat Capsule | 240 | common 55%, uncommon 28%, rare 12%, epic 4%, legendary 1% | Rolls a rarity, then a tile or decoration in that tier. Forest and provisional Park tiles can drop. |
| `style` | Style Capsule | 150 | common 55%, uncommon 28%, rare 12%, epic 4%, legendary 1% | Rolls a skin: rarity tier by the global curve, then uniformly among that tier's acquirable skins. |

**Capacity tiers**

| Tier | Tiles | Creatures | Cost |
|---|---|---|---|
| 0 | 9 | 3 | 0 |
| 1 | 18 | 6 | 350 |
| 2 | 27 | 9 | 800 |
| 3 | 36 | 12 | 1600 |

**Duplicate exchange (dew)**

| Rarity | Dew |
|---|---|
| `common` | 10 |
| `uncommon` | 20 |
| `rare` | 45 |
| `epic` | 100 |
| `legendary` | 250 |
<!-- bible:end collection-capsules -->

### Habitat themes

<!-- bible:begin collection-themes -->
> Generated from `content/collection.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Habitat | Label | Status | Capsule rarity | Tiles bound | Theme |
|---|---|---|---|---|---|
| `forest` | Forest | playable | common | 9/9 | The quiet golden-scene forest floor the starter diorama already lives on. |
| `park` | Park | provisional | uncommon | 9/9 | A pocket city park: cut lawn, a model-boat pond and one long avenue of trees. |
| `tropical-island` | Tropical Island | planned | rare | 0/9 | A pocket of warm sand, leaning palms and tide pools small enough for a diorama. |
| `desert` | Desert | planned | uncommon | 0/9 | Rolling dunes and one green secret: an oasis pool under two palms. |
| `beach` | Beach | planned | common | 0/9 | A quiet pebble beach where the forest meets the tide line. |
| `graveyard` | Graveyard | planned | uncommon | 0/9 | A friendly moonlit churchyard: moss, headstones and candle stubs, nothing spooky. |
| `laboratory` | Laboratory | planned | uncommon | 0/9 | A cozy field-research lab: mossy flagstones under glass domes of growing things. |
| `dungeon` | Dungeon | planned | rare | 0/9 | A mossy retired dungeon kept as a garden: torchlight, glowcaps, no dangers. |
| `jungle` | Jungle | planned | uncommon | 0/9 | Deep green interior: fern floors, vine arches and one bright creek. |
| `golf` | Golf | planned | common | 0/9 | A pocket putting green: cut lawn, one flag, sand kept soft on purpose. |
| `lava` | Lava | planned | epic | 0/9 | A gentle ember field: warm stone, soft glow, safe paths kept by lantern keepers. |
| `volcano` | Volcano | planned | legendary | 0/9 | The sleeping caldera: a garden grown inside a volcano, kept warm by its breath. |
| `pirate-ship` | Pirate Ship | planned | rare | 0/9 | A beached pirate ship turned playground: decks, ropes and a crow's nest view. |
| `cave` | Cave | planned | uncommon | 0/9 | A crystal cave kept half-lit by a collapsed ceiling of moonlight. |
| `winter` | Winter | planned | uncommon | 0/9 | A hushed snowfield clearing where the pines hold their branches like umbrellas. |
| `wild-west` | Wild West | planned | uncommon | 0/9 | A one-street frontier town at golden hour: dust, porches and one heroic cactus. |
| `factory` | Factory | planned | rare | 0/9 | A retired toy factory gone green: conveyor planters, brass pipes, moss on everything. |
| `moon` | Moon | planned | legendary | 0/9 | A quiet crater garden on the moon: dust terraces, one glass dome, earth-shine. |
<!-- bible:end collection-themes -->

### Body families

<!-- bible:begin collection-families -->
> Generated from `content/collection.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Family | Label | Status | Sockets | Skins | Concept |
|---|---|---|---|---|---|
| `curlet` | Curlet | provisional | head-top, crown-side, tail-root | 57 | Plump pear-dumpling forest sprite with a fern fiddlehead and lantern bud; the one body live in the runtime today. |
| `pipkin` | Pipkin | provisional | head-top, chest, ear-root, tail-root | 8 | Long-eared meadow burrower; tall velvet ears, a bob tail and a sprout stem on the crown. |
| `puddlim` | Puddlim | provisional | head-top, snout, ear-root, tail-root | 6 | Round pond paddler; waterproof coat, flat paddle tail and a reed crest between the ears. |
| `grubbin` | Grubbin | provisional | head-top, snout, tail-root | 9 | Subterranean snuffler; star-tipped nose, dusty velvet coat and a seed lantern for dark places. |
| `cinderpuff` | Cinderpuff | provisional | head-top, crown-side, tail-root | 9 | Small hearth imp; candle-flame horns, ash fuzz and an ember bud that never goes out. |
| `noctule` | Noctule | provisional | ear-root, brow, arm-root | 10 | Night glider; velvet dusk coat, leaf-wing arms and moon-round eyes. |
| `nimbus` | Nimbus | provisional | head-top, crown-side, tail-root | 12 | Cloud dweller; fleece body, wisp tail and a weather bud that glows sun or rain. |
<!-- bible:end collection-families -->

### Skins

<!-- bible:begin collection-skins -->
> Generated from `content/collection.json` (provisional, v1) and `content/creatures/curlet.json` (candidate, v3). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Skin | Label | Group | Rarity | Status | Bodies | Pattern | Acquired as |
|---|---|---|---|---|---|---|---|
| `morning-peach` | Morning Peach | everyday | common | playable | curlet | sunrise | curlet/peach |
| `raincoat-stroll` | Raincoat Stroll | everyday | common | planned | curlet, pipkin, puddlim |  |  |
| `hearth-cocoa` | Hearth Cocoa | everyday | common | planned | curlet, cinderpuff |  |  |
| `picnic-blanket` | Picnic Blanket | everyday | uncommon | planned | curlet, pipkin, nimbus |  |  |
| `night-lantern` | Night Lantern | everyday | rare | planned | curlet, noctule |  |  |
| `mint-grove` | Mint Grove | nature | uncommon | playable | curlet | sprig | curlet/mint |
| `petal-drift` | Petal Drift | nature | rare | playable | curlet | petal | curlet/sakura |
| `fern-shadow` | Fern Shadow | nature | common | planned | curlet, grubbin |  |  |
| `birch-whisper` | Birch Whisper | nature | uncommon | planned | curlet, pipkin |  |  |
| `moss-stone` | Moss Stone | nature | rare | planned | curlet, grubbin |  |  |
| `buttermilk-bun` | Buttermilk Bun | food | common | playable | curlet | seed | curlet/butter |
| `berry-jam` | Berry Jam | food | common | planned | curlet, pipkin |  |  |
| `honey-drip` | Honey Drip | food | uncommon | planned | curlet, cinderpuff |  |  |
| `matcha-swirl` | Matcha Swirl | food | rare | planned | curlet, pipkin |  |  |
| `sunset-sorbet` | Sunset Sorbet | food | epic | planned | curlet, nimbus |  |  |
| `hedge-nap` | Hedge Nap | animals | common | planned | curlet, grubbin |  |  |
| `robins-egg` | Robin's Egg | animals | uncommon | planned | curlet, noctule |  |  |
| `fawn-dapple` | Fawn Dapple | animals | rare | planned | curlet, pipkin |  |  |
| `owl-watch` | Owl Watch | animals | epic | planned | curlet, noctule |  |  |
| `stag-king` | Stag King | animals | legendary | planned | curlet, pipkin |  |  |
| `gardener-apron` | Gardener's Apron | occupations | common | planned | curlet, grubbin |  |  |
| `baker-flour` | Baker's Flour | occupations | uncommon | planned | curlet, cinderpuff |  |  |
| `librarian-ink` | Librarian Ink | occupations | rare | planned | curlet, noctule |  |  |
| `astronomer-coat` | Astronomer's Coat | occupations | epic | planned | curlet, noctule |  |  |
| `harbor-keeper` | Harbor Keeper | occupations | legendary | planned | curlet, cinderpuff |  |  |
| `trailblazer` | Trailblazer | adventure | common | planned | curlet, pipkin |  |  |
| `compass-rose` | Compass Rose | adventure | uncommon | planned | curlet, noctule |  |  |
| `maple-wanderer` | Maple Wanderer | adventure | rare | playable | curlet | ribbon | curlet/maple |
| `summit-frost` | Summit Frost | adventure | epic | planned | curlet, nimbus |  |  |
| `expedition-crest` | Expedition Crest | adventure | legendary | planned | curlet, nimbus |  |  |
| `lilac-lantern` | Lilac Lantern | fantasy | uncommon | playable | curlet | lantern | curlet/lilac |
| `mushroom-folk` | Mushroom Folk | fantasy | common | planned | grubbin |  |  |
| `gilded-spellbook` | Gilded Spellbook | fantasy | rare | planned | curlet, grubbin |  |  |
| `pocket-dragon` | Pocket Dragon | fantasy | epic | planned | curlet, cinderpuff |  |  |
| `dream-forge` | Dream Forge | fantasy | legendary | planned | curlet, cinderpuff |  |  |
| `tidepool` | Tidepool | ocean | common | planned | curlet, puddlim |  |  |
| `pearl-diver` | Pearl Diver | ocean | uncommon | planned | curlet, puddlim |  |  |
| `coral-bloom` | Coral Bloom | ocean | rare | planned | curlet, puddlim |  |  |
| `abyss-glow` | Abyss Glow | ocean | epic | planned | curlet, puddlim |  |  |
| `leviathan-crest` | Leviathan Crest | ocean | legendary | planned | curlet, puddlim |  |  |
| `copper-wiring` | Copper Wiring | technology | common | planned | curlet, grubbin |  |  |
| `circuit-bloom` | Circuit Bloom | technology | uncommon | planned | curlet, grubbin |  |  |
| `retro-robot` | Retro Robot | technology | rare | planned | curlet, cinderpuff |  |  |
| `hologram-shift` | Hologram Shift | technology | epic | planned | curlet, nimbus |  |  |
| `first-light-ai` | First Light AI | technology | legendary | planned | curlet, nimbus |  |  |
| `confetti-pop` | Confetti Pop | festival | common | planned | curlet, nimbus |  |  |
| `paper-lantern` | Paper Lantern | festival | uncommon | planned | curlet, noctule |  |  |
| `fireworks-fall` | Fireworks Fall | festival | rare | planned | curlet, noctule |  |  |
| `masquerade-vale` | Masquerade Vale | festival | epic | planned | curlet, noctule |  |  |
| `millennium-parade` | Millennium Parade | festival | legendary | planned | curlet, nimbus |  |  |
| `dawn-mist` | Dawn Mist | celestial | common | planned | curlet, nimbus |  |  |
| `dusk-ember` | Dusk Ember | celestial | uncommon | planned | curlet, noctule |  |  |
| `comet-trail` | Comet Trail | celestial | rare | planned | curlet, nimbus |  |  |
| `starlit-night` | Starlit Night | celestial | epic | playable | curlet | star | curlet/midnight |
| `aurora-veil` | Aurora Veil | celestial | legendary | provisional | curlet | arc | curlet/aurora |
| `ember-sprite` | Ember Sprite | mythical | common | planned | cinderpuff |  |  |
| `frost-troll-lad` | Frost Troll Lad | mythical | uncommon | planned | curlet, grubbin |  |  |
| `thunder-drum` | Thunder Drum | mythical | rare | planned | nimbus |  |  |
| `dragons-hoard` | Dragon's Hoard | mythical | epic | planned | curlet, cinderpuff |  |  |
| `star-weaver` | Star Weaver | mythical | legendary | planned | curlet, nimbus |  |  |
<!-- bible:end collection-skins -->

### Capsule rewards

<!-- bible:begin collection-rewards -->
> Generated from `content/collection.json` (provisional, v1) and `content/tiles.json` (provisional, v1) and `content/objects.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

**Tile rewards** (habitat capsule)

| Id | Label | Rarity | Status | Habitat / tile | Material remap |
|---|---|---|---|---|---|
| `forest_clearing` | Forest Clearing | common | provisional | forest/meadow |  |
| `forest_trail` | Forest Trail | common | provisional | forest/path_straight |  |
| `forest_trail_end` | Trail End Nook | common | provisional | forest/path_end |  |
| `forest_trail_corner` | Trail Corner | common | provisional | forest/path_corner |  |
| `park_lawn` | Open Park Lawn | common | provisional | park/meadow | grass_cap→moss |
| `forest_pool` | Forest Pool | uncommon | provisional | forest/pond |  |
| `park_pond` | Model-Boat Pond | uncommon | provisional | park/pond |  |
| `forest_trail_junction` | Trail Junction | rare | provisional | forest/path_tee |  |
| `park_junction` | Avenue Junction | rare | provisional | park/path_tee |  |

**Object rewards** (bound object variants)

| Id | Label | Rarity | Status | Object / variant |
|---|---|---|---|---|
| `flower_white` | White Flower Patch | common | provisional | flower_patch/white |
| `flower_yellow` | Yellow Flower Patch | common | provisional | flower_patch/yellow |
| `bush_blossom` | Blossoming Bush | uncommon | provisional | bush_round/blossom |
| `reed_bank` | Reed Bank | uncommon | provisional | reeds/green |
| `lily_pink` | Pink Lily Pads | rare | provisional | lily_pads/pink |
| `mossy_oak_log` | Mossy Oak Log | rare | provisional | log_mossy/oak |
| `sentinel_tree` | Sentinel Hybrid Tree | epic | provisional | hybrid_tree_v2/green |
| `canopy_tree` | High-Canopy Hybrid Tree | epic | provisional | hybrid_tree_v4/green |
| `landmark_tree` | Landmark Hybrid Tree | legendary | provisional | hybrid_tree_v3/green |
<!-- bible:end collection-rewards -->

## Extending it

- **A new rarity:** add it to `economy.rarities` with a colour key, weight, multiplier and order; give creature or
  object variants that rarity. Nothing in code changes.
- **A new egg:** add it to `economy.eggs` with a pool and rarity weights; `rollEgg` handles it.
- **A new unlock:** add it to `economy.objectVariants` or `economy.tileUnlocks`; it must reference an object
  variant or tile type that exists (the validator errors on a dangling reference).
- **Reward eligibility:** every weighted tier must have an eligible bound reward; validation rejects empty tiers.
- **A new species:** a species is a creature definition (chapter 05); an egg pool just names it.
- Keep the first-hour experience gentle: the first unlock should arrive while the player is still enjoying the
  novelty, and nothing should ask for a decision under time pressure.
