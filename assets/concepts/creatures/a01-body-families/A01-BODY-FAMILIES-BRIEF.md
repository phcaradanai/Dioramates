# Dioramates — Creative Production A01: Seven Body Families Concept & Design Brief

> **Status:** `CONCEPT / DESIGN REVIEW — NOT APPROVED, NOT PRODUCTION-READY`
>
> Per `AGENTS.md` and ADR 0027, only a human reviewer approves visual designs. No `.blend` / `.glb` geometry, `content/*.json`, `approved/`, save files, economy rules, or runtime code have been modified in this stage. The remaining 52 skins are intentionally **not** started until these seven body-family designs are visually approved.

---

## 1. Visual Audit & Existing Inventory

Inspected directly before designing any new family:

- **Mood References (`assets/references/`):** `mon-concepts.webp` (soft matte designer-toy finish, chunky readable silhouettes, low-set tiny faces, pastel-not-neon palette), `mon-skins.webp` (concept of preserving silhouette recognition across colorways/finishes — *no bear IP copied*), `tile-art.webp` (warm upper-left key light, chunky beveled modular slabs).
- **Tile & Tree References (`assets/references/tiles/`, `assets/references/trees/`):** `Dioramates Tree Asset Concept Board.png` (scale guide showing creature ≤ 1.0 m beside 2.4–3.0 m trees; consistent warm studio presentation), `Whimsical Broadleaf Tree Diorama-4.png`, `Stylized Sakura Blossom Tree Asset-2.png`, `Alien Mushroom Tree Sculptures.png`, `Isometric park pond — People keep asking what I do.jpg`.
- **User-Supplied 3D Tree Source Assets (`assets/models_mesh/trees/`):** 10 source tree GLBs (preserved untouched; runtime derivatives live separately in `public/assets/environment/tree-lab/` and `visuals/`).
- **Existing Creature Runtime Anchor:** `curlet` (`assets/creature/curlet-hero.blend` & `.glb`, `content/creatures/curlet.json`, `candidates/20261211-115959-m03-curlet-and-forest-art/m03-runtime-curlet-turntable.png`, `reports/screenshots/c01-creature-lab/02-idle-front-framed.png`, `02-idle-side-framed.png`). **Preserved completely unmodified.**
- **Collection Library Actuals vs Targets** (`reports/screenshots/collection-library/collection-qa.json`, `content/collection.json`):
  - **Habitats:** `2 / 18` (1 playable: `forest`, 1 provisional: `park`, 16 planned)
  - **Body Families:** `1 / 7` (1 bound/provisional: `curlet`, 6 planned: `pipkin`, `puddlim`, `cinderpuff`, `nimbus`, `noctule`, `grubbin`)
  - **Skins:** `8 / 60` (7 ready, 1 provisional: `aurora-veil`, 52 planned)
  - **Production-Ready Approved Art:** `0` (all content awaits human review in Studio)

---

## 2. Seven-Family Metric & Silhouette Comparison

World scale standard (`bible/12-world-scale.md`): **`1 u = 1 m`**, maximum standing/resting height **`≤ 100 cm`** (permanent features included), peak action height `≤ 175 cm`. Rarity never changes size.

| Stable ID | Name | Status | Body W × H × D (cm) | Total Standing H (cm) | Silhouette Archetype | Base Finish | Signature Feature |
|---|---|---|---:|---:|---|---|---|
| `grubbin` | **Grubbin** | Concept (Review) | 62 × 48 × 66 | **66** | Lowest squat earless burrower mound | Dusty velvet | 6-lobe star nose + dangling seed-lantern + shovel paws |
| `puddlim` | **Puddlim** | Concept (Review) | 58 × 46 × 86 | **68** | Low horizontal river-pebble loaf | Waterproof satin-matte vinyl | Broad flat oval paddle tail + reed crest |
| `noctule` | **Noctule** | Concept (Review) | 74 × 56 × 48 | **76** | Widest lateral perched glider | Dusk velvet | Broad scalloped dappled leaf-wings + splayed wing-lobe ears |
| `nimbus` | **Nimbus** | Concept (Review) | 64 × 56 × 60 | **78** | Billowing scalloped cumulus puff | Cloud-fleece velvet | Multi-lobe fleece ring + S-wisp tail + golden weather bud |
| `cinderpuff` | **Cinderpuff** | Concept (Review) | 50 × 58 × 50 | **82** | Compact bipedal potbelly imp | Ash-fuzz velvet + emissive | Twin melted-wax candle-flame horns + ember-tuft tail |
| `curlet` | **Curlet** | **Existing Runtime Ref** | 61 × 52 × 68 | **85** *(90.2 walk)* | Plump pear-dumpling sprite | Soft vinyl | Fern fiddlehead curl + lantern bud + side leaf |
| `pipkin` | **Pipkin** | Concept (Review) | 46 × 56 × 52 | **92** | Tallest slim upright haunched burrower | Flocked velvet | Oversized tall spoon ears (one tipped) + twin-leaf sprout |

Visual lineup: [`lineup-7-families.png`](./lineup-7-families.png)

---

## 3. Individual Family Design & Asset Handoff Cards

*Coordinate convention for future 3D source assets (after user approval):* `Y-up`, front `+Z`, ground contact `y = 0`, `1 u = 1 m`. Source `.blend` files will live at `assets/creature/<id>-hero.blend`, separate from derived runtime GLBs.

### 3.1 `curlet` — Curlet *(Existing Visual Reference — Do Not Redesign)*
- **Source:** `assets/creature/curlet-hero.blend` & `.glb` (preserved untouched).
- **Dimensions:** `61 × 52 × 68 cm` body; `85 cm` rest height to curl tip (`90.2 cm` walk peak measured).
- **Sockets (`content/collection.json`):** `head-top` (`fern_curl`), `crown-side` (`side_leaf`), `tail-root` (`puff`).

### 3.2 `pipkin` — Pipkin *(Long-Eared Meadow Burrower)*
- **Concept Sheet:** [`pipkin-concept.png`](./pipkin-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `46 cm W × 56 cm body H (92 cm total to ear tips) × 52 cm D`.
- **Anatomy:** Upright oval-bean torso with rounded seated haunch, chunky cocoa hind paws, two stubby forepaws tucked on chest, fluffy cotton bob tail, oversized tall velvet spoon-ears (one upright, one gently tipped), twin-leaf green sprout stem. Low-set glossy dark plum-ink eyes, dusty-rose button nose, tiny buck-tooth smile, pink cheek blushes, short cheek whisker lines.
- **Base Palette & Finish:** Flocked matte velvet — oat-fawn cream (`#EEDAC5`), ivory chest (`#FFF5EA`), dusty rose inner ears (`#F2B5B0`), warm cocoa ear tips/hind paws (`#C9A68E`), meadow-green sprout (`#86D29A`). *(Final runtime colors will map to OKLCH-audited keys in `content/palette.json`.)*
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `head-top` `[0.00, 0.56, 0.02]` → `sprout_stem`
  - `ear-root` `[±0.11, 0.53, 0.00]` → `tall_pair`, `lopsided_pair`
  - `chest` `[0.00, 0.28, 0.17]` → `clover_pin`
  - `tail-root` `[0.00, 0.14, -0.22]` → `bob`, `fluff`

### 3.3 `puddlim` — Puddlim *(Round Aquatic Paddler)*
- **Concept Sheet:** [`puddlim-concept.png`](./puddlim-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `58 cm W × 46 cm body H (68 cm total with reed crest) × 86 cm total D (with paddle tail)`.
- **Anatomy:** Low horizontal river-pebble / mochi otter-platypus loaf, four chunky webbed flipper-paws, broad cream muzzle with short whiskers, small rounded ears high on head sides, upright green pond-reed crest with caramel cattail tip, subtle rounded back spots, prominent broad flat beveled oval paddle tail.
- **Base Palette & Finish:** Smooth satin-matte waterproof vinyl — pond-mist teal (`#A5D6DE`), foam-cream belly/muzzle (`#EBF7F8`), river-slate flippers/tail/spots (`#7AB3C4`), pond-reed green (`#8DBE6B`) & cattail tip (`#B5805A`).
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `head-top` `[0.00, 0.46, 0.14]` → `reed_crest`
  - `snout` `[0.00, 0.24, 0.36]` → `snout_pair`
  - `ear-root` `[±0.18, 0.42, 0.10]` → `rounded_pair`
  - `tail-root` `[0.00, 0.12, -0.28]` → `flat_paddle`

### 3.4 `cinderpuff` — Cinderpuff *(Charming Hearth Imp)*
- **Concept Sheet:** [`cinderpuff-concept.png`](./cinderpuff-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `50 cm W × 58 cm body+head H (82 cm total to candle-flame tips) × 50 cm D`.
- **Anatomy:** Compact bipedal pot-bellied imp with gentle neck pinch & ash-fuzz collar ruff, slightly oversized round head, stubby side arms, sturdy rounded feet, low rounded imp ears, twin asymmetrical cream melted-wax candle horns topped with glowing teardrop flames, side crown ember bud, curved tail ending in a glowing coral ember puff. Amber-glow lower catch-lights in glossy plum-ink eyes, warm rosy soot cheeks.
- **Base Palette & Finish:** Matte ash-fuzz velvet + warm emissive tips — charcoal-plum ash (`#766E82`), cream-apricot belly (`#F7D9BC`), deeper hearth-slate feet (`#5B5368`, *note: slightly darkened in final 3D material pass*), beeswax cream (`#F5E6CC`), apricot-gold flames (`#FFBE6B`–`#FFE48C`), coral ember tuft (`#F08B6D`).
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `head-top` `[±0.11, 0.56, 0.02]` → `single_candle`, `short_pair`
  - `crown-side` `[-0.17, 0.51, 0.01]` → `ember_bud`
  - `tail-root` `[0.00, 0.18, -0.18]` → `ember_tuft`
- **3D Modeling Note:** Rightmost 3/4 view in concept sheet is angled ~15–20° rather than full 45°; verify side silhouette and foot value contrast during `.blend` sculpt pass.

### 3.5 `nimbus` — Nimbus *(Soft Cloud Creature)*
- **Concept Sheet:** [`nimbus-concept.png`](./nimbus-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `64 cm W × 56 cm body H (78 cm total to crown swirl peak) × 60 cm D`.
- **Anatomy:** Multi-lobe scalloped cumulus cloud-fleece puff ring framing a smooth pale face-oval, gentle raindrop swirl crown peak, glowing golden-sun weather bud cradled in a mini-cloud tuft on crown side, swirling S-shaped cloud-wisp tail behind, two tiny rounded powder-blue droplet feet cleanly grounded beneath the billows.
- **Base Palette & Finish:** Flocked cloud-fleece matte velvet + soft pearlescent weather bud — cloud-milk white (`#F7F5FA`) shading to periwinkle-sky (`#D9E2F8`), powder-blue feet (`#B9D4F2`), sunrise-pink cheeks (`#FFA5B6`), sunlit-gold weather bud (`#FFE48C`).
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `head-top` `[0.00, 0.58, 0.00]` → `raindrop_tip`
  - `crown-side` `[0.18, 0.52, 0.02]` → `weather_bud`
  - `tail-root` `[0.00, 0.22, -0.24]` → `wisp`

### 3.6 `noctule` — Noctule *(Nocturnal Glider with Leaf-Wings)*
- **Concept Sheet:** [`noctule-concept.png`](./noctule-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `74 cm W (wing-to-wing at rest) × 56 cm body H (76 cm total to ear tips) × 48 cm D`.
- **Anatomy:** Upright perched teardrop torso on two rounded perched feet, broad softly scalloped botanical leaf-wings with pale cream dapple spots, wide splayed leaf-lobe ears, pale moonlight-cream curved brow-tuft whiskers, luminous moon-round glossy dark eyes, tiny velvet tuft tail behind.
- **Base Palette & Finish:** Matte dusk velvet — twilight periwinkle (`#8E88B8`), moon-lavender belly (`#DFDCF2`), dusk-plum feet/ear tips (`#6B6496`), sage-teal leaf-wings (`#7FB8A6` outer / `#A7D8C5` veins), cream brow tufts (`#F2E6B8`).
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `ear-root` `[±0.16, 0.50, 0.01]` → `wing_lobes`, `tuft_pair`
  - `brow` `[±0.09, 0.44, 0.16]` → `brow_pair`
  - `arm-root` `[±0.18, 0.34, 0.00]` → `leaf_wings`
- **3D Modeling Note:** Front and three-quarter concept views show radiating leaf ribs while the side view shows a single central leaf midrib. Recommend standardizing on a **clean single central botanical midrib with soft secondary veins** during `.blend` sculpting so the wings read unambiguously as leaves rather than bat membranes.

### 3.7 `grubbin` — Grubbin *(Underground Snuffler with Star-Shaped Nose)*
- **Concept Sheet:** [`grubbin-concept.png`](./grubbin-concept.png) (Front · Side · Three-Quarter)
- **Dimensions:** `62 cm W × 48 cm body H (66 cm total to arched seed-lantern) × 66 cm D`.
- **Anatomy:** Lowest squat earless rounded mole/wombat mound (smooth dome head, zero external ears), prominent sculpted **6-lobe pastel rose star-shaped nose** on protruding rounded snout with short stubby snout bristles, small glossy dark bead eyes, cozy tucked snuffle mouth, two oversized broad 3-clawed shovel digging forepaws with generously beveled cream claws, sturdy hind feet, tiny stub tail, and an arched sage-bronze forehead stem dangling a glowing acorn-cap seed-lantern above the snout.
- **Base Palette & Finish:** Dusty matte velvet + warm emissive lantern bulb — taupe-clay cocoa (`#B89A82`), dusty warm-sand belly/muzzle (`#DFCBB8`), loam-umber back/hind paws (`#927764`), cream shovel-claw tips (`#F2E6D6`), pastel rose star nose (`#F49DA6`), sage-bronze stem (`#8CA87A`), honey-amber seed-lantern (`#FFE48C` bulb, `#AE8160` cap).
- **Recommended Attachment Sockets (matches `content/collection.json`):**
  - `head-top` `[0.00, 0.45, 0.12]` → `soil_fin`, `seed_lantern`
  - `snout` `[0.00, 0.22, 0.31]` → `snout_bristles`, `star_tip`, `button`
  - `tail-root` `[0.00, 0.14, -0.29]` → `stub`

---

## 4. Tools & Capabilities Actually Used

- **Repository inspection:** PowerShell directory listings, `read_file` for JSON/Markdown/images (actual visual inspection of mood references, tree references, Collection Library QA screenshots, and Curlet runtime turntables).
- **Concept generation:** Built-in `image-generator` subagents (`generate_image`) anchored to Curlet's real turntable render and the Dioramates tree concept board. *Note:* Hit `RESOURCE_EXHAUSTED` (HTTP 429) during optional 3rd-pass refinements on Noctule/Cinderpuff and when attempting a 7-reference lineup call (which also enforces `maxItems: 3` per call).
- **Lineup composition:** Deterministic Python 3 + Pillow (`PIL`) script (`compose_lineup.py`) extracting the actual unmodified Curlet runtime render and the 3/4 hero views of all six new concept sheets onto a single true-to-metric-scale `3200 × 1200` lineup canvas (`5.0 px/cm`, zero width clamping).
- **Verification:** `npm run check` (typecheck, schema validation, format, Bible sync, skill registry hashes, Vitest suite).

---

## 5. Next Gate (Awaiting Human Decision)

1. Review the 7-family lineup and 6 individual turnaround sheets.
2. Approve each family as-is, or provide per-family silhouette/proportion/palette adjustment notes (including whether to standardize Noctule's wings on the single central midrib leaf blade and darken Cinderpuff's feet slightly).
3. Once approved, Antigravity will produce the individual editable `.blend` source assets (`assets/creature/<id>-hero.blend`) keeping source files separate from runtime derivatives, and hand off clean asset packages to OMP for rigging, collision, runtime integration, and performance verification.
