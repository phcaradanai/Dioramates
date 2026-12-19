# 02 · Art Direction and Visual Identity

## Identity in one paragraph

**Soft, rounded, matte, warm.** Pocket Biomes looks like a shelf of designer-toy vinyl: rounded-polygon 3D with
generous bevels and readable silhouettes, chunky modular tiles like little cake slices of landscape, and
creatures that are simple, cute and memorable. Colours are harmonious and gently saturated, materials are soft
matte, light is warm and kind, with soft ambient occlusion and natural shadows. Everything is built from the same
few rounded primitives so that a tree, a tile and a creature obviously belong in the same world.

## What we took from the references, and what we did not

`assets/references/` holds three third-party mood boards (creature concepts, colour skins and tile art; see
`REFERENCES.md` there). They are **mood only**.

**Taken (qualities):** soft bevels, matte vinyl surfaces, chunky tile proportions, warm light, harmonious pastel
colour families, silhouettes that read at a glance, the feeling of a tiny collectible world.

**Never taken:** characters, creature designs, logos, names, tile artwork, colour sheets copied as-is, or any
protected design. Nothing in the repository may reproduce a reference. The creature, its curl-and-bud signature,
the variant names, the object shapes and the tile layouts are original to this project.

Generated listing of what is in the reference folder:

<!-- bible:begin reference-images -->
> Generated listing of `assets/references/` (third-party mood references; see `REFERENCES.md` there).

- `mon-concepts.webp`
- `mon-skins.webp`
- `mons`
- `tile-art.webp`
- `tiles`
- `trees`
<!-- bible:end reference-images -->

## Do and do not

| Do | Do not |
|---|---|
| Round every edge; bevel is part of the form | Sharp low-poly facets or hard creases |
| Stylised, simplified, readable shapes | Realism, photo textures, noisy surface detail |
| Soft matte materials; a sheen only where it earns its place | Glossy plastic everywhere, mirror metals |
| Warm key light, soft shadows, gentle AO | Harsh lighting, hard black shadows, blown highlights |
| Harmonious palette from named keys | Neon oversaturation, literal hex colours in content |
| One consistent proportion language | A new "style" per object |
| Silhouette first: it must read in flat ink | Details that only work in close-up |

## The look in numbers

The rules above are enforced by numbers that live in content. They are generated here so the numbers and the
words cannot disagree.

<!-- bible:begin look-in-numbers -->
> Generated from `content/standards.json` (provisional, v1) and `content/environment.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Rule | Value | Why |
|---|---|---|
| Camera pitch / yaw / field of view | 33° / 45° / 24° | The 3/4 diorama view every asset is designed to read in |
| Minimum bevel ratio | 0.12 | Rounded parts: bevel radius ≥ ratio × the smallest dimension (no sharp low-poly) |
| Crease angle | 48° | Smooth-shading threshold |
| Palette chroma ceiling | 0.165 (accent 0.2) | OKLCH: no neon oversaturation |
| Palette lightness window | 0.28 to 0.985 | OKLCH: no crushed blacks or blown whites |
| Creature signature features (max) | 1 | Silhouette shapes a viewer should remember |
| Creature detail features (max) | 4 | Small features that must not change the silhouette |
| Night grade strength | 0.3 | Moonlit tint; emissive light stays warm |
<!-- bible:end look-in-numbers -->

## Originality tests

Before a creature, object or tile is proposed as a candidate:

1. **Silhouette test.** Render it in flat ink (the Studio's Ink toggle, or the silhouette shot in the creature
   candidate). If it is not recognisable as itself, or looks like something that already exists, redesign it.
2. **Signature budget.** A creature has a small number of signature features that define the silhouette and a
   small number of details that must not change it. More than the budget means the design is not yet simple
   enough (chapter 05).
3. **Colour test.** It must stay recognisable in every colour variant, including the darkest and the palest.
4. **Reference test.** Put it beside the references. It should share their *qualities* and none of their
   *designs*. If a reviewer says "that is that character", it fails.

## Golden References

Before the content expands, the look is anchored by approved **Golden References**: one exceptionally polished
modular forest scene and one original creature.

- A Golden Reference is an approved **screenshot** plus the approved content that produced it.
- They are established by a human: the Studio's Review & Approval workspace creates candidates with fixed
  screenshots (day, golden hour, night; variant lineup, silhouette and portraits for the creature), a human
  compares them with the references, and approving a candidate snapshots its content into `approved/` and copies
  its screenshots into `assets/golden/`.
- Agents may create candidates; they may not approve them.
- Once approved, new content is compared against the Golden References, and an agent must not "improve" the
  approved look on its own: it proposes a new candidate with screenshots.
- Until then, everything is provisional and this section says so:

<!-- bible:begin golden-references -->
> Generated listing of `assets/golden/`. Files appear here only when a human approves a candidate in the Studio.

_No Golden Reference is approved yet. Candidates are waiting for human review in the Studio (Review & Approval)._
<!-- bible:end golden-references -->

## Review checklist for a visual candidate

- [ ] Silhouette reads in flat ink; every colour variant stays recognisable.
- [ ] Day, golden hour and night shots all look intentional (night is moonlit, not just dark; warm lights stay warm).
- [ ] Soft bevels everywhere; no sharp edges or shading artefacts; no z-fighting at tile seams.
- [ ] Colours come from the palette and sit inside the limits; no neon.
- [ ] Materials are matte unless the finish is the point.
- [ ] Shadows are soft and grounded; contact shadow under the creature.
- [ ] Proportions match the tile and creature standards (chapters 03, 04 and 05).
- [ ] Nothing resembles a protected design.

## Hybrid 2.5D presentation (ADR 0028)

**Create in 3D. Present in 2.5D. Simulate in 3D.** The identity above is unchanged: rounded polygons, matte vinyl, warm light and
the same convincing depth. What changes is how large, user-supplied models are *presented*. A model may be shown as its original
mesh or as a baked impostor of that mesh; the impostor must be indistinguishable from the original at the desktop window size.

- *Study, never copy.* Presentation principles from 2.5D games (pre-rendered depth, camera-constrained dioramas, layered
  parallax) are techniques only. No character, asset or identity from any of them is used.
- *Source standard:* the user supplies the model; originals are never edited. The bake uses the unlit albedo of the model, so
  silhouette, proportions, textures and colours are preserved and no directional light or shadow is baked in (day/night, weather and
  seasons stay live).
- *Review:* every hybrid candidate is compared against the original mesh at the same camera, light and viewport (Studio →
  Hybrid 2.5D, "Compare at desktop scale"). Artistic acceptance is a human decision and stays `provisional` until then.

*Superseded (kept for history):* the rule "everything is built from the same few rounded primitives" described procedural builders;
it still holds for procedural props, and user-supplied models are exempt (ADR 0027).
## Living Designer Toy Diorama · Forest Glade trial

Pending Human Art Approval. On a quiet jade lawn, a companion rounds the fallen log to visit a friend. The pink tree anchors the rear corner. Leave the lane from the log to the pond open and separate the companions on arrival. Let the eye find a face first, then the action, then the moving foliage. Preserve the original silhouette and painted features.

The trial uses an inward plum contour and a soft change of tone across the upper and lower planes. Review at desktop scale against light and dark backgrounds. Compare the eye line, contact with the lawn, limb separation, and how the camera follows a friend behind the tree. A contour that turns the body into a flat sticker or obscures the cheeks is too strong. See [the review package](../reports/production/living-glade/index.html) and [ADR 0055](decisions/0055-living-glade.md).
