# 17 · Visual Direction: The Living Collectible Diorama

> **Status: PROPOSED, pending human art direction approval (ADR 0077).** Nothing in this chapter is approved.
> `approved/` and `assets/golden/` are unchanged. Large-scale implementation waits for the approval decision
> recorded in [VISUAL_BACKLOG.md](../docs/production/VISUAL_BACKLOG.md) (VB-01). The companion board is
> [reports/visual-direction/index.html](../reports/visual-direction/index.html).
> The board contains historical captures. Current desktop scene captures and their input fingerprint are
> recorded in the [synchronized catalog](../docs/production/HABITAT_CATALOG.md).

This chapter sets the next visual quality standard for Pocket Biomes. It does not replace chapters 02 to 07. It
adds the layer they were missing: what each habitat is *for* visually, what moves, what rewards a second look, and
how that is kept calm and affordable. Sakura Retreat is the first benchmark because it is the most complete
habitat in the project (nine modular tiles, owner-supplied hero tree, the full weather and seasonal stack).

## What is preserved, unchanged

- **Designer-toy direction** (ch. 02): rounded polygons, soft bevels, matte vinyl, warm light, one identity language.
- **Modular tile freedom** (ch. 04): any tile still composes with any other on its shared seams; a habitat is a set of
  nine reusable tiles, never a one-off map.
- **Creature silhouettes** (ch. 05): silhouette first, signature budget unchanged, Curlet's identity untouched.
- **Performance requirements** (ch. 10 and 16): every effect below has a bounded cost and a quality-tier fallback.
- **Owner-supplied trees** (AGENTS.md, Mandatory Tree Asset Reuse Policy): the owner tree library is not restyled,
  re-shaded, recoloured or animated by agents. Habitats are composed *around* the trees; the tree's own surface stays
  as the owner made it.
- **Original IP** (AGENTS.md rule 5): references are used for qualities only. The Sakura concept is an owner-supplied
  target, used as a composition target, never as a literal copy.

## 1. The target, in one paragraph

A collectible miniature world you want to look at for a minute. Each habitat is one readable scene with a single
landmark, one light story, one or two living effects and a few small things to notice. It is calm: most of the
surface is clean ground or water, and only one colour in each tile is turned up. Nothing shouts, nothing flickers, and
nothing needs a second glance to be understood.

## 2. Six visual pillars

1. **One focal point per tile group.** Read order is landmark, then creature, then ground detail. The landmark is the
   tallest or most saturated object in its group; the creature is the one thing that moves toward the viewer's eye.
2. **Light tells the time and the place.** Each habitat owns a light identity: a key colour, a fill colour, a sky or
   backdrop tint and one accent glow. The day arc, golden hour and night keep the same identity. The runtime already has
   the mechanism (`scene.atmosphere`, ADR 0074 and 0075); this chapter names what each habitat must use it for.
3. **Motion in three layers.** *Ambient* (wind on grass, water, petals, leaves) is shared, always cheap and always on at
   the highest tier. *Reactive* (creature responses to stimuli, ch. 05 and 06). *Signature* (exactly one per habitat,
   named in its record, cost-bounded). A tile group never runs more than one signature at once, except during a
   celebration.
4. **Calm palette, one accent.** Each tile carries at most one saturated accent; neutrals (sage, cream, stone, slate,
   soft sand) carry the rest. The chroma and lightness limits in `content/standards.json` still apply.
5. **Detail that rewards looking.** Every habitat has at least three small discoverable things (a koi under a lily pad,
   a snail on a stone, a lantern lit at dusk, a bird on a fence). They are spread across tiles so no tile carries all
   of them. Each one is content (`behavior.living.discoveries`) with complete English and Thai copy where any text
   is shown.
6. **Negative space.** At least a third of a tile's visible surface reads as clean ground or water, so a creature and a
   landmark can breathe. This is a design rule now; a measured coverage check is backlog item VB-13.

## 3. Benchmark: Sakura Retreat

Evidence: the owner concept against the live Studio capture
([concept-vs-studio-day.jpg](../reports/sakura-retreat/visual/concept-vs-studio-day.jpg)) and the day capture
([studio-sakura-day.png](../reports/sakura-retreat/studio-shots/studio-sakura-day.png)).

**Keep (what already works and must not regress):**

- The 3×3 composition with a readable diagonal: grove top-left, pavilion right, pond and tea hut at the front.
- Vermilion and coral as the only strong warm accents, against sage and cream neutrals.
- Raked zen sand as a quiet neutral counterweight; it reads at desktop size.
- The cool water note of the pond as the single cool accent in the scene.
- Pastel, soft, matte materials on every prop, with no glossy shine.

**Improve (gaps between the concept and the runtime capture):**

| # | Gap in the runtime capture | Why it matters | Direction |
|---|---|---|---|
| 1 | All nine tile tops use the same bright, saturated meadow green. The 3×3 reads as one lawn, not nine distinct tiles. | Tile identity and the calm sage of the concept are lost. | Per-habitat ground tone through the content palette and the tile's surface finish (VB-02). |
| 2 | The sky is a saturated blue gradient; the concept's backdrop is a warm cream. | The blue competes with the pink landmark and cools the whole scene. | A habitat backdrop tint from `scene.atmosphere`, not a per-tile hack (VB-02, VB-06). |
| 3 | The pond and stream are cyan to blue; the concept is emerald and turquoise with a clean foam ring. | The water is the cool accent, and its colour sets the mood. | Habitat water palette; a foam or ring read at the edge (VB-02). |
| 4 | The owner blossom tree is much larger than the concept, and blossom clusters repeat around nearly every tile. | Pink mass overwhelms the composition; repetition looks like stamping. | Composition only: vary and thin repeated clusters, keep clusters out of landmark sightlines. The tree itself is not restyled (owner policy) (VB-04). |
| 5 | Tile sides are a single brown band; the concept shows distinct clay slabs with a cream underside. | The "designer-toy tile" read depends on the slab edge. | Slab edge read through the shared tile material, applied to every habitat that uses it (VB-03). |
| 6 | The koi, lily and lantern glow are present but too small to read at the desktop size (460 × 430). | Rewarding detail that disappears at the real size is wasted. | Desktop legibility gate: each tile's signature and landmark are readable at desktop scale (VB-05). |
| 7 | The benchmark's signature effects are not yet on the Sakura scene: no petal lift, no dusk lantern pools, no koi ripple tied to the water. | The scene looks finished but does not yet move with intent. | One signature for Sakura built on existing trial techniques (VB-07). |

The desktop capture ([desktop-medium-clear.png](../reports/sakura-retreat/desktop/desktop-medium-clear.png)) is not a
scene critique: its first-run welcome card covers the diorama. Evidence captures must use a mode without the card
(VB-12).

## 4. Light identities

A habitat's light identity is a short record with five values: key colour (warm or cool), fill colour, sky or backdrop
tint, one accent glow and the accent's time of day. It lives in the habitat's atmosphere profile. Proposed starting
identities are in the board. The rules:

- The key is always warm enough to read a creature's face in daylight; cool habitats keep a warm key and move the cool
  into the fill.
- Night is moonlit and keeps material colour (ADR 0075). A habitat may add its own accent glow; it may not replace the
  moon with a flat wash.
- An accent glow is one light pool per cluster of sources, never one light per object (see the firefly pools
  technique).

## 5. Signature living effects

Each habitat has exactly one **signature**: the effect a viewer will remember. Each one is built from an existing
validated or trial technique where possible. The full table is in the board and in
[VISUAL_BACKLOG.md](../docs/production/VISUAL_BACKLOG.md); the summary is:

| Habitat (`content/scenes`) | Signature living effect | Built on (technique library) |
|---|---|---|
| Forest Glade (`forest-glade`) | Wind through grass and bushes, fireflies with ground pools, dawn mist | shared wind field, firefly pools, dawn mist (trial) |
| Sakura Retreat (`sakura-retreat`) | Petals lift from the grove on the wind field; koi ripple; lantern glow at dusk | leaf lifecycle, water ripples, firefly pools (trial) |
| Autumn Hollow (`autumn-hollow`) | Leaves fall, settle and are lifted again; warm water sheen | autumn leaf lifecycle, Fresnel canopy sheen (trial) |
| Moonbell Springs (`moonbell-springs`) | Moonlit spring water and glowing blooms | dual celestial orbit (trial), water ripples (trial) |
| Coral Lagoon (`coral-lagoon`) | Caustic light network on the shallow floor; ambient fish | procedural caustic network (studied), pooled fish (trial) |
| Sunbloom Desert (`sunbloom-desert`) | Wind-driven sand; footprints that fade | pooled wind sand, scoured footprints (trial) |
| Frostveil Village (`frostveil-village`) | Snowfall that catches on roofs; hearth flames | snow catch, bounded hearth (trial) |
| Forgotten Hollow (`forgotten-hollow`) | Lantern pools and drifting motes | firefly pools (trial) |
| Oasis Ruins Sanctuary (`oasis-ruins-sanctuary`) | Sand drift on warm stone; water reflection on the pool | wind sand (trial), planar reflection (studied) |
| Countryside Waterfall Village (`countryside-waterfall-village`) | Layered waterfall sheet; a turning windmill | layered waterfall sheet, rotor ornaments (trial) |
| Fantasy Tea Garden (`fantasy-tea-garden`) | Small steam from the tea set; lantern glow | bounded hearth (trial), new steam puff (proposed) |
| Frostland Kingdom (`frostland-kingdom`) | Frost glints on the ice; snow catch | snow catch, matte ceramic lake (trial) |
| Pastel French Garden (`pastel-french-garden`) | Fountain spray; blossom petals on the fountain edge | petal drift (proposed from the Sakura pass) |
| Golden Oasis (`golden-oasis`) | Golden-hour warmth that holds into dusk; drifting sand | light arc (trial), wind sand (trial) |
| Enchanted Twilight Forest (`enchanted-twilight-forest`) | Glow motes over twilight ground | firefly pools (trial), twilight arc (trial) |
| Mossy Sanctuary (`mossy-sanctuary`) | Moss sway; drip ripples on the stone | rain ripples (trial), vegetation clusters (trial) |
| Ember Valley (`ember-valley`) | Flowing lava in the ground material; rising embers | layered waterfall sheet's dual-noise flow (trial), hearth embers (trial) |
| Alien Lunar Garden (`alien-lunar-garden`) | Bioluminescent spots that answer the moon | dual celestial orbit (trial), firefly pools (trial) |
| Clockwork Botanical Garden (`clockwork-botanical-garden`) | Stepped gear and dial ticks; rotor ornaments | rotor ornaments (trial), stepped motion (proposed) |
| Crystal Cavern (`crystal-cavern`) | Crystals that breathe with a slow emissive pulse; drifting motes | firefly pools (trial), emissive pulse (proposed) |

**Special assets**

- **Glowing crystals:** a bounded emissive pulse on the shared material. No extra light per crystal; the glow is pooled.
- **Flowing lava:** the dual-noise flow from the layered waterfall sheet technique, applied in the ground material. No
  per-frame geometry.
- **Animated hollow trees:** only hollow *props* (logs, stumps, the hollow log retreat). A knothole glow and a creature
  peek are added to the prop. **Owner trees are not animated by this direction.**
- **Vegetation:** instanced clusters placed by the shared rules; the trodden-grass memory and wind field stay the only
  motion source.
- **Mechanical elements:** stepped motion with a short ease, so a gear reads as a gear. Rotor ornaments already exist.
- **Water:** the shared water shader carries ripples, sheen and (where studied) caustics. No habitat gets its own water
  system.

## 6. Motion and cost rules

- At most one signature per tile group in active attention.
- Every signature has a cost budget at the Medium tier, measured with the GPU timer under the alternating method
  (ADR 0019). A signature is not validated until its before and after are measured from the real runtime.
- No new full-screen pass without a human decision. The existing moon-shaft and god-ray passes count against the
  budget.
- A lower quality tier drops the signature first and never the ambient wind (ch. 16).

## 7. Material and finish rules

- Matte by default. One sheen per habitat, chosen from water, crystal or lacquer; the other two stay matte.
- Warm glows (lantern amber, hearth) are the default accent. A habitat may declare a cool accent in content (crystal,
  alien, moonlit spring).
- Snow, wetness and dust are cosmetic load, never physics. They reuse the shared surface field.

## 8. Creatures at desktop scale

- Silhouette first. The desktop test is a 460 × 430 frame: the creature's face or silhouette must read before the effect
  does.
- Each family's body-form signature (ch. 05) is the gesture a viewer learns. Habitat signatures never compete with a
  creature gesture on the same beat: a creature's action wins the focus when both happen.

## 9. Detail that rewards looking

- At least three discoverable details per habitat, spread across tiles; no tile carries all of them.
- A detail is content with a stable id and complete English and Thai copy whenever it shows text. It is never a
  translated name used as a key.

## 10. Process

1. **Human decision (VB-01).** The owner accepts, edits or rejects this direction through a Studio candidate with
   screenshots (ADR 0077). Agents do not approve it.
2. **Execute in priority order.** Each backlog item is a candidate, with before and after captures from the real
   runtime at the Medium tier and at desktop size.
3. **Record techniques.** A technique used for the first time is recorded with evidence (`studied` → `trial` →
   `validated`) before it is reused elsewhere.
4. **Approved snapshots stay the standard** until a new candidate is approved.

## Evidence used for this chapter

- Sakura Retreat concept against the runtime capture:
  [concept-vs-studio-day.jpg](../reports/sakura-retreat/visual/concept-vs-studio-day.jpg).
- Sakura Retreat Studio captures: [day](../reports/sakura-retreat/studio-shots/studio-sakura-day.png),
  [front](../reports/sakura-retreat/studio-shots/studio-sakura-front.png),
  [snow](../reports/sakura-retreat/studio-shots/studio-sakura-snow.png),
  [rain](../reports/sakura-retreat/studio-shots/studio-sakura-rain.png).
- Sakura desktop runtime, medium: [desktop-medium-clear.png](../reports/sakura-retreat/desktop/desktop-medium-clear.png)
  (welcome card present; not a scene critique).
- The thirteen gardens: [gardens-after.jpg](../reports/production/habitat-art-correction/gardens-after.jpg) and
  [comparison.jpg](../reports/production/habitat-art-correction/comparison.jpg).
- Light and moon: [gameplay-board.jpg](../reports/production/celestial-orbit/gameplay-board.jpg),
  [hollow-moon-shafts.jpg](../reports/production/celestial-orbit/hollow-moon-shafts.jpg).
- Water reflection A/B: [reflection-on.png](../reports/autumn-hollow/ab/reflection-on.png).

Limits: the captures come from different dates and builds; some predate the celestial, world-capacity and
habitat-correction work. VB-12 replaces them with one fresh capture set. Nothing here is a frame-rate claim.
