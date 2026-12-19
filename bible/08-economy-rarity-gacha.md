# 08 · Economy, Rarity and Gacha

The economy rewards time in the desktop world with Dewdrops. Spend earned Dewdrops on eggs, capsules, and
expansion. No real-money purchases. Both eggs include Curlet, Pipkin, Puddlim, Cinderpuff, Nimbus and Grubbin. Noctule is excluded pending human approval. Existing Nimbus saves remain valid. Prices and rarity weights are unchanged.

## Principles

- **Calm and fair.** No fail states, no expiring timers, no pressure to be present. Being away is never punished
  (offline time counts at an efficiency, up to a cap) and never exploited.
- **Odds are visible.** The desktop Shop shows rarity chances before purchase; the tables below come from the same content.
- **Rarity is presentation.** Silhouettes, patterns and finishes can distinguish designs. Creature rarity affects income;
  equipping a cosmetic never changes it.
- **Everything is data.** `economy.json` defines Dewdrops, eggs and tile offers; `collection.json` defines capsules, habitat capacity groups, land expansion tiers and exchange values. `src/core/land.ts` derives the purchasable land-slot catalog from that content, so future larger worlds extend by data rather than hardcoded habitat or tile counts.
- **Ownership is separate from use.** Extra copies remain owned. Compatible copies can be used separately or explicitly exchanged.

## Localized terms

Player-facing economy copy is catalog-driven in ไทย and English while every id, price, weight, odds table and reward
grant stays language-independent. The Thai display names are glossary-authoritative:

| Concept | English display | Thai display | Canonical id / key family |
|---|---|---|---|
| Currency | Dewdrops / dew | หยาดน้ำค้าง | `resource.dew.*`, `economy.currency.id=dew` |
| Spare-duplicate currency (trial wishes) | Stardust | ฝุ่นดาว | `resource.stardust.*` |
| Rarity tiers, in order | Common · Uncommon · Rare · Epic · Legendary | ทั่วไป · ไม่ธรรมดา · หายาก · มหากาพย์ · ระดับตำนาน | `rarity.common|uncommon|rare|epic|legendary.name` (order 0–4 from `economy.rarities`) |
| Creature Egg | Creature Egg | ไข่สิ่งมีชีวิต | `wish.machine.creature.*`, `egg.meadow_egg.name` etc. |
| Habitat Capsule | Habitat Capsule | แคปซูลถิ่นอาศัย | `capsule.habitat.name` |
| Style Capsule | Style Capsule | แคปซูลแฟชั่น | `capsule.style.name` |
| Wishing / wish ticket (trial) | Wishes / wish ticket | ขอพร / ตั๋วขอพร | `resource.wish.*`, `resource.ticket.*` |
| Memory Album | Memory Album | อัลบั้มความทรงจำ | `ui.journal.*` |

The full bilingual terminology, voice and scene/creature-name tables live in
[docs/localization/GLOSSARY.md](../docs/localization/GLOSSARY.md); the engineering pipeline and Definition of Done
are in [the Localization Standard](../docs/localization/LOCALIZATION_STANDARD.md) and
[Bible 10](10-performance-production-standards.md#definition-of-done).

## What is live and what is prepared

| Piece | State |
|---|---|
| Passive generation (rarity-scaled, mood-boosted, sleep-adjusted, offline-aware) | Active desktop creatures |
| Creature Eggs | Purchase, incubate, hatch and select active creatures |
| Habitat and Style Capsules | Collect tile, decoration or coat copies into inventory; use or exchange duplicates |
| Land expansion | Purchase additional empty land slots in ordered approved tiers; land ownership persists independently of tiles and monsters |
| Tile placement and replacement | Any owned inventory tile may fill an empty unlocked land slot; mixed habitats and rarities count equally; an existing placed tile can be atomically replaced, returning the old tile to inventory |
| Monster capacity | Derived only from currently placed valid tiles: every full capacity group of placed tiles supports its full group of active monsters; capacity is reversible, and excess active monsters are recalled into the collection when it drops |

## Authoritative world expansion, tile ownership and monster capacity

**Status: binding Product Owner correction, 2026-12-19.** This section supersedes every conflicting earlier interpretation in the Game Bible, the ecosystem design notes, the R05 trial notes and the implementation: purchased creature capacity, permanent awake-spot entitlements, edition active caps, complete-plot gating and "owned tiles count" are **not** part of the runtime rule.

These systems are logically independent:

- **Land expansion** purchases additional unlocked land slots using the approved `collection.capacities` tiers and prices. A new player starts with one full capacity group of unlocked land — the approved 3×3 starting area and its authored starter tiles. Buying a higher tier unlocks only additional empty slots: it never places tiles, never grants tiles, never grants monsters and never raises monster capacity by itself. Purchased land is persistent even when its tile is removed, and an unlocked land slot may be empty. Tiles are never automatically placed and land is never automatically purchased.
- **Tile ownership** (from the Habitat Gacha, events, achievements, rewards, tile offers or any other approved source) adds owned instances to tile inventory. Owning, obtaining or storing a tile never unlocks land, places it, raises monster capacity or adds active-world income. A player may own many more tiles than available land slots; Gacha stays meaningful when the world is full because new tiles can replace placed tiles or wait for future expansion.
- **Tile placement** accepts only an owned inventory instance and only an empty unlocked land slot that passes the existing world construction, seam, connectivity and navigation rules. One land slot holds at most one placed tile. Tiles from different habitat themes and every rarity count equally; no 3×3 structure, same-theme collection, fixed habitat arrangement, specific layout or rarity is required. If no empty unlocked slot exists, purchase more land or replace an existing tile.
- **Tile replacement** is one atomic transaction in the same unlocked slot: validate the slot, validate ownership of the replacement inventory tile, return the existing tile to inventory, place the replacement, keep the occupied count identical, recalculate affected world systems and persist. No expansion fee is charged; the replaced tile is never deleted; and because occupied count never dips, a valid replacement never momentarily lowers monster capacity or needlessly recalls a monster.
- **Tile removal** returns the tile to inventory, keeps ownership of the tile and land slot, leaves the land slot empty, lowers placed count and immediately recalculates capacity, passive generation, navigation and collision. Purchased land is never removed or relocked.

The one authoritative maximum active monster calculation (`src/core/capacity.ts`) uses only currently occupied valid land slots:

```ts
const maxActiveMonsters =
  Math.floor(placedTileCount / tilesPerCapacityGroup)
  * monstersPerCapacityGroup;
```

The content rule lives in `collection.habitatCapacity` (`tilesPerHabitat`, `creaturesPerHabitat`; defaults 9 and 3). No other input enters the formula: not purchased land, owned or inventory tiles, owned habitats, historical placements, previously unlocked or permanent monster slots, a highest prior capacity, edition entitlements or completed 3×3 blocks. Capacity grows only at complete groups and is fully reversible: removing the tile that drops a group below its threshold immediately lowers the ceiling. Whenever the placed count decreases and active monsters exceed the new maximum, the excess is recalled into the collection immediately in deterministic roster order; recalled monsters keep identity, rarity, progression, equipment, memories and all collection data, stop contributing to active-world simulation and passive income at once, and can be woken again when tile placement restores capacity. Restoring capacity is automatic and never repurchases land or a slot.

Every land inventory tile is one instance with one state: an instance is either placed in the world or available in inventory, never both. Mandatory invariants at the authoritative gameplay-state level are `placedTileCount <= unlockedLandSlotCount`, each placed tile occupies one valid unlocked land slot, each land slot contains at most one tile, and `activeMonsterCount <= floor(placedTileCount / tilesPerCapacityGroup) * monstersPerCapacityGroup`.

The approved economy loop is preserved: obtain tiles → purchase land → place tiles → every full capacity group of placed tiles increases active monster capacity → deploy monsters → valid active monsters generate passive resources → spend on further progression and expansion. Land remains a real Dew sink; tile ownership never bypasses it, and previously unlocked monster capacity never bypasses current placement. Existing currency types and expansion prices are unchanged.

Save compatibility: `collection.tier` is the purchased land expansion tier and is preserved (clamped only to the content table). Land ownership, empty slots, placed instances, inventory, collection progression, monsters, active deployment, monster progression and currency balances persist. On load, monster capacity is derived from validated placed tiles; obsolete permanently unlocked awake-slot values (`collection.slots`) are ignored and never trusted. Invalid legacy placements (outside owned land or colliding with an already occupied slot, with approved starter tiles at their authored origins taking priority) are safely returned to tile inventory without deleting any owned asset, and excess awake monsters are recalled without deleting progression. Existing save backup/recovery mechanisms are used; player saves are never reset.

The player-facing Habitat screen distinguishes unlocked land slots, occupied land slots, empty land slots, available inventory tiles, active monsters, maximum active monsters and tiles required for the next capacity increase, plus the next monster capacity value. It offers Expand Land / Replace Tile / Cancel when all unlocked slots are occupied and shows a clear warning before confirming any removal that will reduce capacity and recall monsters. All copy is catalog-driven in English and Thai through the existing localization architecture.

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

**Land expansion tiers** (purchased land ownership only; every tier unlocks empty land slots and never grants monsters, places tiles or adds monster capacity by itself)

| Tier | Unlocked land slots | Slots added | Cost |
|---|---|---|---|
| 0 | 9 | 9 | 0 |
| 1 | 18 | 9 | 350 |
| 2 | 27 | 9 | 800 |
| 3 | 36 | 9 | 1600 |

**Duplicate exchange (dew)**

| Rarity | Dew |
|---|---|
| `common` | 10 |
| `uncommon` | 20 |
| `rare` | 45 |
| `epic` | 100 |
| `legendary` | 250 |

**Capsule reveal**

| Setting | Value | Meaning |
|---|---|---|
| `capsuleReveal.egg` | 530 | Neutral Creature Egg buildup in milliseconds |
| `capsuleReveal.standard` | 590 | Common and Uncommon capsule buildup in milliseconds |
| `capsuleReveal.rare` | 710 | Rare capsule buildup in milliseconds |
| `capsuleReveal.epic` | 840 | Epic capsule buildup in milliseconds |
| `capsuleReveal.legendary` | 960 | Legendary capsule buildup in milliseconds |
| `capsuleReveal.holdMs` | 190 |  |
| `capsuleReveal.openMs` | 120 |  |
| `capsuleReveal.settleMs` | 620 |  |
| `capsuleReveal.shards.standard` | 4 |  |
| `capsuleReveal.shards.rare` | 8 |  |
| `capsuleReveal.shards.epic` | 10 |  |
| `capsuleReveal.shards.legendary` | 12 |  |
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

## Player progression, persistence and economy updates (permanent)

**PLAYER PROGRESSION IS SACRED.** The economy's numbers live in content and its authoritative runtime state lives in the
versioned save envelope (schema v5, payload v4) described by the [Save and Release Standard](../docs/persistence/SAVE_AND_RELEASE_STANDARD.md)
and [ADR 0070](decisions/0070-persistence-release-architecture.md). Persistence, installer, release and future content
work must not alter economy semantics:

- **Persist actual owned state, never re-derive or re-grant it.** Dew, lifetime, unlocks, creatures, owned tile/object/skin
  instances, gacha wallet/pity/history, transaction receipts and journal memories are saved from the real runtime
  contract. Instances use stable IDs or explicit authored anchors, never translated names or array positions. Restoring a
  backup or migrating a schema reproduces recorded ownership; it does not roll gacha, refund, compensate or re-award.
- **Migrations are structural and grant-free.** The sequential registry v1→v2→v3→v4→v5 only adds required shape/defaults
  and wraps the validated payload. It never changes points/lifetime, rarity, creature/variant/skin ownership, receipts,
  gacha counters/wallet/history or unlock lists by rule. A failed or interrupted migration leaves the original bytes
  untouched and is retried idempotently from them; duplicate migration rewards would be a P0 defect.
- **Offline progression keeps the existing rules.** The honest 15% efficient closed-form welcome-back grant, 168 h cap,
  passive-rate/eligible-earner rules, monotonic watermark, clock-rollback pause and no-double-grant receipts remain as
  specified in this chapter and implemented/tested in the runtime. Installation, update, migration, backup restore,
  export/import or content digest changes never become offline time and never create back-pay. Invalid/backwards
  timestamps never re-open offline grants.
- **Economy or progression rebalances are explicit.** Changing prices, odds, caps or ownership interpretation must not
  silently rewrite existing saves. If a conversion or compensation is ever approved by a human owner, it is modeled as
  an explicit, versioned, deterministic, audited and non-duplicating migration/rule with before/after evidence — never
  an implicit side effect of app update, content refresh, import or migration.
- **Future content is additive and ownership survives.** Birds, habitats, eggs, rewards, events and journals are
  definitions; saves hold stable IDs plus player-owned state. Renaming a definition updates labels/catalog keys only.
  Removing/retiring one uses an explicit mapping/placeholder policy or a new schema migration; it never silently deletes
  owned instances or changes rarity. Unknown/missing definitions degrade to a localized safe placeholder and keep the
  player's record intact. Content IDs/localization are validated; the content digest is independent of the app/save
  version and never triggers mutation by itself.
- **Evidence is mandatory.** Economy/save tests cover round-trip, legacy v1–v4 chains, newer-schema refusal, no duplicate
  grants on retry, receipts/offline commits, export/import and recovery; real installed verification is recorded in the
  release QA evidence. See the [Save and Release Standard](../docs/persistence/SAVE_AND_RELEASE_STANDARD.md) §1–§11.
