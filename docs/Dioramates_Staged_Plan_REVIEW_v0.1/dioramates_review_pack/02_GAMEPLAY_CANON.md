# 02 — Gameplay Canon (review summary)

> **Superseded capacity/land rules (binding Product Owner correction, 2026-12-19).** The plot / purchased-awake-slot / edition-cap model and the tables/paragraphs below are retained only as historical review provenance. The authoritative runtime and documentation rule is [Bible 08](../../../../bible/08-economy-rarity-gacha.md#authoritative-world-expansion-tile-ownership-and-monster-capacity): every new player starts with nine unlocked land slots (the approved 3×3 starting area and starter tiles); land expansion uses the approved `collection.capacities` tiers and prices to unlock empty land slots only; tile ownership enters inventory only; placement may use any empty unlocked valid slot and mixed themes/rarities count equally; replacement is an atomic same-slot swap; removal recalls excess active monsters safely; and `maxActiveMonsters = floor(placedTileCount / 9) * 3` from currently placed valid tiles only. No completed 3×3 plot, purchased/permanent awake spot or edition active cap gates capacity.

## Scope & editions

Reported inventory: 7 body forms, 60 designs (52 approved / 8 provisional), 7 habitats including Forest Glade. Audit before release. Full-base balance target: 60 variants, 18 themes × 9 tiles = 162 unique tiles; not a requirement to create 18 themes before initial release. Freeze new art/content before launch except approved corrections to existing content.

| Edition | Plots | Placed tiles | Active creatures |
|---|---:|---:|---:|
| Demo | 2 | 18 | 4 |
| Early Access | 4 | 36 | 12 |

Same codebase and versioned save schema; Demo progress migrates to EA. Starter Forest Glade 9 tiles, Common Curlet, one active slot. New creature ticket and first-new-variant guarantee per E10; final initial resource amounts remain balance candidates.

## Creature identity and capacity

Curlet (Gardener), Pipkin (Explorer), Puddlim (Water Lover), Cinderpuff (Comforter), Nimbus (Dreamer), Noctule (Night Wanderer), Grubbin (Treasure Finder): names/talents from E12 summary, reconcile original E03 definitions before locking.

Permanent instance ID, name, native variant, personality, quirk, talent, rarity, bond, friendship, personal history. Inactive creatures keep identity and history but do not produce active income. No death, hunger penalty, forced care, sacrifice, mandatory prestige, or deterioration for absence.

**Superseded paragraph (historical only — do not implement):** *Each complete 9-tile plot supports 3 slots, subject to purchased slots and edition cap. Mixed-theme and duplicate tiles count equally; inventory or empty slots do not count. At 9/18/27/36 tiles the ceiling is 3/6/9/12. Placing/removing tiles must respect capacity and navigation; warn before reducing capacity and let player choose inactive members without losing purchased slots. Exact expansion and next-plot unlock rules reconcile E04 originals. No layout edit fees. Free movement across valid connected paths; water/solid obstacle/navigation restrictions from existing systems.*

**Authoritative rule:** every nine *currently placed valid tiles* support three active monsters regardless of arrangement, theme, rarity, finished 3×3 shapes or purchased permanent slots; monster capacity is dynamic and reversible, never depends on purchased land or owned/inventory tiles, and excess active monsters are recalled automatically (with full progression retained) when capacity falls. Removing or replacing tiles must still respect existing world construction, seam/connectivity/navigation and collision rules; any removal that lowers capacity warns the player before confirmation. Replacing a tile in an already unlocked slot is one atomic transaction and never temporarily lowers capacity or charges an expansion fee. Land tiers, prices and progression are approved content data (`content/collection.json`) and unlocking land never grants capacity by itself. Free movement across valid connected paths; water/solid obstacle/navigation restrictions from existing systems.

## Gacha and collection

Three machines: Creature Egg (native variants), Style Capsule (costumes/accessories), Habitat Capsule (selected theme, individual tiles). Discovery is not ownership. Completing a theme unlocks its blueprint, not a second tile set. Wardrobe ownership shared across compatible creatures. Tile copies placeable; unused duplicate eggs may be exchanged before hatch; protect first discovery; no destruction of hatched creatures. Persistent pity and versioned catalogs; see 03.

## Living world and journal

One logical world time and one WorldState across modes. Accelerated 90-minute cycle is a trial; real-world clock and fixed visual lighting options; fixed lighting does not change economy. Weather profiles/local tags; bounded puddles, footprints, leaves, snow effects; no chores. Contextual activities, friendships, event eligibility, cooldown and novelty. Four event categories (ambient, creature, world, special); trial intervals in E07, not production locked. Important events recur, no forced attention, no focus stealing, no LLM dependency.

Offline summary only reports simulated facts; never fake screenshots. Journal distinguishes discovery from instances, creature biographies and world chronicle. Auto snapshot only when actually rendered and opted in, manual snapshot, offline text. Game scene only; no desktop capture. Protect favorite/manual images, bounded auto image storage, lazy thumbnails, preserve text if image removed. Suggested 100 MB auto budget and 3–5 everyday records/day are trial values. Achievements one-time and permanent; versioned collection milestones; no streaks or expiring anniversaries. Small rewards optional, no global multiplier.

## Long-term & onboarding

Economic progression may be accelerated; life progression is earned through shared experience. Collection may complete early, no reset. Creative goals, collection mastery, companion presentation preset, legacy profiles, free interactions, festivals and later content support long-term play. No forced goals, FOMO or artificial scarcity.

First launch: meet Curlet, optional name/interaction, contextual tips, then optional gacha and expansion. Targets first creature ~1 minute, first upgrade ~15–30 min are trials; tutorial skippable, no required account, no store prompt. First offline return emphasizes stories rather than only currency. No expiration of Demo world; maintain save migration.
