# Dioramates — Creative Production A01 v2: Minimalist Geometric Art-Direction Correction

> **STATUS: REVISED CONCEPT PROPOSAL (A01 v2) — AWAITING HUMAN REVIEW & EXTERNAL GENERATION.**
> **NOT APPROVED. NOT PRODUCTION-READY.**
>
> Saved separately from the rejected A01 v1 concepts (`assets/concepts/creatures/a01-body-families/`). No image-generation quota was consumed, no 3D geometry was created, and no `content/*.json`, `approved/`, runtime code, gameplay, economy, or Curlet source files (`assets/creature/curlet-hero.blend` / `.glb`) were modified.

---

## 1. Authoritative Visual References

In strict priority order:

1. **`assets/references/mon-concepts.webp`** — **Primary** reference for creature geometry, proportions, simplicity, facial design, soft matte vinyl finish, and silhouette readability.
2. **`assets/references/mon-skins.webp`** — **Primary** reference for modular skin, outfit, pattern, accessory, and rarity variation on simple recurring silhouettes (*variation principles only; zero copied characters/designs*).
3. **Existing Curlet runtime model** (`assets/creature/curlet-hero.blend` / `.glb`, `m03-runtime-curlet-turntable.png`) — Established original Dioramates visual anchor (**preserved untouched**).

---

## 2. Visual Mismatch Post-Mortem (Rejected A01 v1 Concepts)

The previous six A01 v1 concepts were **rejected for art-direction mismatch**, not rendering quality. They drifted toward **anatomically detailed chibi fantasy animals** instead of the minimalist modular collectible monsters established by `mon-concepts.webp` and `Curlet`.

### Root Causes of Drift
- Over-indexing on prose anatomy phrases inside `content/collection.json` (e.g., *burrower, snuffler, otter, candle-flame horns, leaf-wings, seed lantern*) instead of prioritizing the **primary visual references**.
- Splitting creatures into separate **head + neck + torso + limbs + paws/claws**, breaking the single-volume vinyl-toy language.
- Adding oversized multi-layered anime eyes, expressive animal muzzles, fur ruffs, dripping wax, floating/glowing particle effects, and intricate veins.

### Per-Family Breakdown

| Family ID | Rejected A01 v1 Drift | Why It Fails Primary References & Modularity | Corrected v2 Direction |
|---|---|---|---|
| `pipkin` | Upright anthropomorphic rabbit with separate head/torso, haunches, tucked arms, whiskers, buck teeth, and oversized spoon ears | Reads as a detailed plush bunny mascot; separate neck/arms block outfits, bibs, and modular silhouettes | Single **spherical body** + small compact rabbit-like ears + tiny nub feet |
| `puddlim` | Chibi otter/platypus with sculpted muzzle, cheeks, neck, 4 limbs with webbed toes, spotted coat, and tall cattail | Too animalistic and multi-parted; poor compact silhouette at small desktop sizes | Clean **horizontal rounded capsule** + compact flat rounded paddle tail |
| `cinderpuff` | Bipedal fantasy imp with neck pinch, fur ruff, arms, legs, dripping melted wax candles, and live glowing flame VFX | Separate humanoid proportions + delicate dripping flames break clean vinyl geometry and image-to-3D reconstruction | Single **rounded triangular / gumdrop-cone body** + two small smooth horns |
| `nimbus` | Lamb-in-cloud-hoodie costume with separate inset head, multi-layer fleece collar, and glowing orb prop | Looks like a hooded chibi character wearing a cloud suit rather than a geometric cloud monster | One unified **compact scalloped cloud body** + tiny nub feet |
| `noctule` | Detailed owl-bat hybrid with separate head/body, chest feathers, brow tufts, veined bat-leaf wings, and huge layered anime eyes | Highest surface noise and fragility; fights clean surface patterns and reads as a fantasy pet | Clean **rounded cube body** + small corner ears + two compact flush wing flaps |
| `grubbin` | Quadruped star-nosed mole with oversized 3-clawed shovel hands, fleshy 6-lobe star nose, and dangling angler acorn-lantern | Creepy/fleshy anatomical detail + floating/hanging thin lantern stem breaks image-to-3D robustness | Clean **low rounded dome body** (earless bun) + simple compact rounded snout bump |

### Impact on the 60-Skin Modularity Goal & Image-to-3D
- **Skin collisions:** Complex base anatomy fights modular hats, collars, decals, and color blocks.
- **Desktop readability (`34–85 px`):** Fine whiskers, claws, veins, and multi-layered eyes collapse into visual mud when scaled down.
- **Image-to-3D risk:** Thin stems, hanging lanterns, flames, and protruding limbs produce broken, non-watertight meshes during image-to-3D conversion.

---

## 3. Revised Minimalist Geometric Design Rules

Every creature family in Dioramates MUST follow these rules:

1. **One dominant rounded geometric volume.** No separate head and torso, no neck pinch, no arms, no articulated hands/claws/fingers, no long limbs.
2. **Soft, generous bevels.** Every edge, cube corner, ear, horn, wing flap, and tail paddle is thickly rounded (`minBevelRatio >= 0.12`). Zero sharp low-poly facets or thin fragile parts.
3. **Minimal low-set facial grammar.** Small, simple glossy dark dot, capsule, or tiny oval eyes (`#3B2C40`), tiny optional pinpoint catch-light, soft oval cheek blushes (`#FF8FA1`), and a tiny curved line mouth or minimal dot nose. **No oversized multi-layered anime eyes.**
4. **Compact stubby appendages attached flush.** Tiny oval nub feet resting flat on the ground, compact stubby ears/horns/wing flaps/paddle tail seated cleanly into the main geometric volume.
5. **Smooth matte / soft vinyl materials.** Painted designer-toy matte vinyl or soft suede-matte finish (roughness `~0.55–0.80`). Zero realistic fur, hair strands, feathers, pores, scales, or photo noise.
6. **Harmonious pastel palette.** Soft, low-to-medium chroma OKLCH-safe colors from `content/palette.json` (no neon oversaturation, no crushed blacks, no blown whites).
7. **Metric scale enforced.** `1 u = 1 m`. Standing height MUST remain **`≤ 100 cm`** including permanent ears/horns/crests. Rarity never changes creature size.
8. **Original IP only.** Capture the *qualities* of `mon-concepts.webp` and `mon-skins.webp` — never copy any specific character, bear silhouette, cyclops, or skin from those references.

---

## 4. Seven Geometric Body-Form Specifications

*Note: All seven stable content IDs (`curlet`, `pipkin`, `puddlim`, `cinderpuff`, `nimbus`, `noctule`, `grubbin`) are preserved.*

| Stable ID | Name | Status | Primary Geometric Volume | Compact Signature Appendages | Target Body W × H × D (cm) | Est. Standing H (cm) | Base Finish & Suggested Pastel |
|---|---|---|---|---|---|---:|---|
| `curlet` | **Curlet** | **Existing Runtime Anchor** *(Untouched)* | Pear-shaped body | Fern fiddlehead curl + lantern bud + side leaf + puff tail | 61 × 52 × 68 | **85** *(90.2 walk)* | Soft vinyl · Peach Cream (`#FFC6A2`) |
| `pipkin` | **Pipkin** | Provisional v2 Concept | **Spherical body** | Two small compact rounded upright ears + tiny bob tail + tiny nub feet | 54 × 54 × 54 | **~74** | Matte vinyl · Soft Oat Cream (`#F1DFC9`) |
| `puddlim` | **Puddlim** | Provisional v2 Concept | **Horizontal rounded capsule** | Compact flat rounded paddle tail + tiny rounded side ear nubs + tiny tucked nub feet | 48 × 44 × 76 *(incl. tail)* | **~48** | Satin-matte vinyl · Pond-Mist Aqua (`#A8D8E0`) |
| `cinderpuff` | **Cinderpuff** | Provisional v2 Concept | **Rounded triangular / gumdrop-cone body** | Two small smooth rounded horns + tiny rounded tail nub + tiny nub feet | 56 × 54 × 54 | **~66** | Soft matte vinyl · Warm Ash-Lavender (`#8E849B`) |
| `nimbus` | **Nimbus** | Provisional v2 Concept | **Compact scalloped cloud body** | Unified chunky multi-lobe cloud puff outline + tiny compact swirl tail nub + tiny nub feet | 62 × 52 × 56 | **~56** | Soft velvet-matte vinyl · Cloud Milk-Blue (`#E6ECF9`) |
| `noctule` | **Noctule** | Provisional v2 Concept | **Rounded cube body** | Two small rounded corner ears + two small flush rounded wing flaps + tiny nub feet | 66 × 50 × 50 *(incl. flaps)* | **~62** | Soft matte vinyl · Soft Dusk Periwinkle (`#A49FD1`) |
| `grubbin` | **Grubbin** | Provisional v2 Concept | **Low rounded dome body** (earless flat-bottomed bun) | Simple compact rounded front snout bump + tiny stub tail nub + tiny tucked nub feet | 60 × 42 × 64 | **~44** | Matte vinyl · Warm Clay-Taupe (`#C9B19A`) |

### Registry Alignment Notes (`content/collection.json` — **Not Modified Yet**)

Because existing descriptions in `content/collection.json` influenced the v1 animal drift, the following text/anatomy entries should be reviewed and updated **only after** you approve the v2 silhouettes:

| Body ID | Conflicting Existing Entry in `collection.json` | Recommended v2 Revision |
|---|---|---|
| `pipkin` | `long-eared meadow burrower`, `whiskers: cheek_pair`, `mouth: buck_smile`, `tall_pair` | Simplify to compact rounded ears, clean spherical canvas, optional modular whiskers/sprout as skin accessories |
| `puddlim` | `waterproof_short`, `snout_pair`, `pebble_spots`, `reed_crest` | Keep `flat_paddle` tail as permanent signature; move `reed_crest` and `pebble_spots` to optional modular skin layers |
| `cinderpuff` | `candle-flame horns`, `ash_fuzz`, `ember_pair`, `soot`, `crackle_glow` | Replace delicate dripping wax flames with **two small smooth solid horns** on the base body; make glowing flame/ember accents optional rare skin finishes |
| `nimbus` | `fleece body`, `weather_bud`, `raindrop_tip` | Make the unified scalloped cloud volume the permanent base; keep `weather_bud` and `raindrop_tip` as optional modular crown accessories |
| `noctule` | `velvet_dusk`, `brow_pair`, `fruit_peek`, `leaf_wings` | Base body is a clean **rounded cube** with compact rounded ears and compact flush wing flaps; move leaf-vein styling and brow tufts to skin layers |
| `grubbin` | `star-tipped nose`, `snout_bristles`, `seed_lantern`, `soil_fin` | Base body is a **low rounded dome** with a simple smooth rounded snout bump; move star-nose shapes, bristles, and seed-lantern to optional modular accessories/skins |

---

## 5. Modular 60-Skin Production Philosophy

Inspired by `assets/references/mon-skins.webp` (principles only — never copying its bear character), the seven clean geometric bases act as **reusable collectible toy blanks** that cleanly support **60 distinctive skins and outfits** without redesigning body anatomy:

1. **Color & Surface Graphic Layer:** Two-tone dips, belly ovals, stripes, speckles, star fields, checker bands, gradients, geometric icons.
2. **Head-Top / Crown Accessories:** Simple chunky hats, sprouts, tiny leaves, mini crowns, party cones, rounded caps, bows, buds.
3. **Ear / Horn / Side-Flap Variations:** Swapping compact stubby modules on shared root sockets (e.g., stubby nubs, rounded ears, tiny cones, small rounded wing flaps).
4. **Minimal Face Plates:** Swapping tiny graphic dot/line/arc/star/sleepy eye & mouth decals (no complex sculpted facial anatomy).
5. **Compact Wrap Outfits:** Simple flush collars, bibs, bandanas, aprons, tiny cape wraps, or glasses bands wrapped cleanly around the geometric body.
6. **Material Finishes (Rarity Elevation):** `vinyl` (Common/Uncommon) → `velvet` (Uncommon/Rare) → `pearl` (Rare/Legendary) → `starlit` (Epic/Legendary). Rare creatures feel special through **finish, graphic story, and modular silhouette accent** — never by adding messy anatomy or making them larger.

---

## 6. Consistent Image-to-3D Reference Standard

Apply this exact standard to **every** external concept generation (ChatGPT / user) so approved images convert cleanly into editable 3D geometry:

| Requirement | Standard |
|---|---|
| **Count** | Exactly **one creature per image** (no turnaround grids, no lineups, no companion props) |
| **Framing** | **Full body completely visible** from bottom of feet to top of ears/horns, centered, with **15–20% empty margin** on all sides |
| **Camera Angle** | **Three-quarter view** (`~30–35°` off front, `~15°` gentle elevated angle, low-distortion telephoto feel matching `fov ~24–35°`) |
| **Aspect Ratio** | **1:1 square** (`1024×1024` or higher) recommended for clean image-to-3D input |
| **Background** | Plain, uniform **neutral light gray (`#EDEDED`)**, completely seamless, no gradient bands, no horizon line, no scenery |
| **Base / Ground** | **No base, no pedestal, no platform, no turntable disc.** Only a very faint, tight ambient contact shadow beneath the feet |
| **Geometry Cleanliness** | **No props, no held items, no floating/detached parts, no flames/smoke/sparkles/halos, no translucent parts.** All appendages fused cleanly and seated flush against the main body |
| **Lighting** | Soft, even, diffuse neutral-warm studio lighting — clear readable form, no harsh shadows, no blown highlights, no dark silhouettes |
| **Surface** | Smooth solid matte vinyl designer-toy surface (minimalist clean color blocking) |

---

## 7. Shared Negative Prompt

Use alongside every individual prompt (in ChatGPT: append under *"Do not include:"*):

```text
separate head and torso, distinct neck, humanoid body, anthropomorphic animal, realistic animal anatomy, furry animal, fluffy fur texture, hair strands, feathers, scales, realistic skin, pores, whiskers, claws, paw pads, articulated fingers, hands, long arms, long legs, bent knees, oversized anime eyes, sparkly multi-layered eyes, detailed iris, realistic snout, teeth, fangs, open yelling mouth, detailed bat membranes, realistic leaf veins, dripping candle wax, fire, flames, smoke, sparks, glowing particles, floating objects, detached parts, hanging lantern, props, held items, clothing wrinkles, fabric noise, sharp low-poly facets, harsh creases, dark moody lighting, strong rim light, cast shadow across background, pedestal, display base, platform, turntable, floor grid, room background, scenery, plants, multiple creatures, character turnaround sheet, multiple views, text, labels, watermarks, logo, copyrighted character, bear cube character, bunny mascot
```

---

## 8. Six Concise Individual English Image-Generation Prompts

### 1. `pipkin` — Spherical Body with Small Rabbit-Like Ears
```text
Original minimalist 3D designer-toy monster called Pipkin, inspired by soft matte vinyl collectibles. One single compact spherical body volume with a slightly flattened bottom resting on two tiny stubby oval nub feet, two small short rounded upright rabbit-like ears attached flush on top of the sphere, and one tiny round cotton bob tail nub at the back. Minimalist low-set face: two tiny dark glossy dot eyes, a small soft pink oval blush on each cheek, and a tiny simple curved smile line. Smooth matte soft-vinyl surface in pastel warm oat cream with pale blush-pink inner ear hollows. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no props, no detached parts, no text.
```

### 2. `puddlim` — Horizontal Rounded Capsule with Compact Paddle Tail
```text
Original minimalist 3D designer-toy monster called Puddlim, inspired by soft matte vinyl collectibles. One single horizontal rounded capsule body resting low on four tiny stubby tucked nub feet, two tiny rounded nub ears set smoothly on the upper front sides, and one compact thick flat rounded oval paddle tail extending cleanly straight back from the rear of the capsule. Minimalist low-set face on the front end: two tiny dark glossy vertical capsule eyes, a small soft pink oval blush on each cheek, a tiny rounded snout dot, and a minimal gentle line smile. Smooth matte soft-vinyl surface in pastel pond-mist aqua blue with a soft cream rounded belly patch on the underside and muted slate-blue paddle tail. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no props, no detached parts, no text.
```

### 3. `cinderpuff` — Rounded Triangular Body with Small Horns
```text
Original minimalist 3D designer-toy monster called Cinderpuff, inspired by soft matte vinyl collectibles. One single chunky rounded triangular gumdrop-cone body with generous soft bevels and a flat bottom resting on two tiny stubby oval nub feet, two small short smooth rounded conical horns seated symmetrically on the upper crown, and one tiny rounded stub tail nub at the back. Minimalist low-set face: two tiny dark glossy vertical pill eyes, a small warm coral-pink oval blush on each cheek, and a tiny simple curved smile line. Smooth matte soft-vinyl surface in pastel warm ash-lavender with a soft pale apricot rounded belly oval and warm muted peach-coral solid horns. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no flames, no smoke, no glow effects, no props, no detached parts, no text.
```

### 4. `nimbus` — Compact Scalloped Cloud Body
```text
Original minimalist 3D designer-toy monster called Nimbus, inspired by soft matte vinyl collectibles. One single compact unified scalloped cloud body formed from chunky generously rounded overlapping puff lobes into a cohesive cloud silhouette resting on two tiny stubby oval nub feet, with one tiny compact curled cloud-wisp tail nub fused to the back. Minimalist low-set face on the front surface: two tiny dark glossy oval dot eyes, a small soft sunrise-pink oval blush on each cheek, and a tiny simple curved smile line. Smooth soft matte-vinyl surface in warm cloud milk-white gently grading to pale pastel periwinkle-sky blue along the lower edge and tiny feet. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no floating puffs, no sparkles, no props, no detached parts, no text.
```

### 5. `noctule` — Rounded Cube with Small Ears and Wings
```text
Original minimalist 3D designer-toy monster called Noctule, inspired by soft matte vinyl collectibles. One single chunky rounded cube body with very generous soft rounded corners resting on two tiny stubby oval nub feet, two small short softly rounded triangular ears attached flush to the top corners, and two small compact thick softly scalloped wing flaps attached smoothly to the left and right sides of the cube. Minimalist low-set face on the front face: two tiny dark glossy vertical capsule eyes, a small soft lilac-pink oval blush on each cheek, and a tiny simple curved smile line. Smooth matte soft-vinyl surface in pastel twilight periwinkle with pale moon-lavender inner ear hollows and muted pastel sage-teal wing flaps. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no feathers, no veins, no props, no detached parts, no text.
```

### 6. `grubbin` — Low Rounded Dome with Simple Snout
```text
Original minimalist 3D designer-toy monster called Grubbin, inspired by soft matte vinyl collectibles. One single low squat rounded dome body with a flat bottom and no external ears resting on four tiny stubby tucked nub feet, one simple small compact smooth rounded snout bump protruding softly from the lower front face, and one tiny rounded stub tail nub at the back. Minimalist low-set face: two tiny dark glossy dot eyes flanking the snout bump, a tiny soft muted-rose button nose dot centered on the snout, and soft warm pink oval cheek blushes. Smooth matte soft-vinyl surface in pastel warm clay-taupe with a soft cream-sand lower muzzle patch and slightly deeper taupe feet. Exact image-to-3D reference format: single creature only, centered full body with generous margin, three-quarter view at a gentle 15-degree elevated angle, uniform plain light gray (#EDEDED) seamless background, no base or pedestal, very faint tight contact shadow under feet, soft even diffuse studio lighting, no claws, no whiskers, no star nose, no lantern, no props, no detached parts, no text.
```
