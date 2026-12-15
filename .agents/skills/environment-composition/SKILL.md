---
name: environment-composition
description: Use when arranging, reviewing or generating the placement of trees, props, paths and creatures inside a Pocket Biomes diorama tile or multi-tile scene - focal point, visual weight, balance, negative space, layers, rhythm, sightlines, camera occlusion and semantic placement. Gives a comparison workflow and a deterministic placement helper; it never picks or approves a winner.
---

# Environment composition (Pocket Biomes)

Written for this project. No text, code or images were copied from the sources listed at the end;
they were read for ideas only.

## Ground rules

- **Metric world first.** Read tile dimensions, navigation clearance and the creature's capsule from
  the shared content (Bible chapters 12 and 15). Fix a weak composition by moving props or adjusting
  framing, never by resizing the creature or breaking the metric ranges.
- **Numbers live in content.** Camera defaults come from `content/environment.json` (hero preset), the
  window size from `content/desktop.json`, scale and tile values from `content/standards.json`. Do not
  retype them into code or into this skill.
- **Composition is for the runtime camera.** The game shows a 3/4 view at a fixed angle, usually in a
  460 x 430 desktop window. Judge candidates at that size and at both runtime angles (`yaw` and `yaw + 180`).
  A layout that works from one side and hides the focal prop from the other has failed one of the two.
- **Guides are diagnostics.** They describe the frame. They do not rank candidates, and no rule here
  chooses one. Art review decides; automation never approves (AGENTS.md, ADR 0024, bible ch. 14).

## Workflow

1. State the story in one sentence ("a lantern at the pond waits for the visitor"). Name the **focal prop**,
   the **creature activity space** (where it stands and walks) and the **approach lane**.
2. Build four candidates from the same inventory, seed, light and lens: random baseline, symmetric,
   golden-section, natural asymmetric. Open the Studio Production workspace, **Composition lab**
   (`mountComposition`, `#composition-*` controls). Switch layout (single / connected tiles),
   camera (runtime / opposite angle) and size (desktop pixels / Studio), toggle guides.
3. Read the diagnostics, then look at the picture. Note what each candidate does well; write the choice
   and reasons yourself.
4. Put real-forest alternatives in the existing **Scene & Tiles → Forest compositions** card. Use
   `npm run production:massing` for the editable Blender blockout and `npm run production:compositions`
   for real scene captures and route witnesses. Compare them with the original at matched views before
   handing them to Review. Keep the original selected until a human chooses a proposal.

## Principles

**Thirds.** Divide the frame in thirds and put the focal prop near an intersection rather than at the
centre. It is a cheap check on where attention lands, not a law. In the 3/4 camera the ground plane
compresses, so thirds apply to the projected image, not to the tile plan.

**Golden ratio and spiral.** The 0.382 / 0.618 divisions and a spiral that tightens toward the focal
prop give a gradual falloff of interest. Use it to place secondary masses along the spiral so the eye
travels towards the focal prop; the helper's `spiral()` and `GOLDEN` provide the geometry. It
is one candidate among several, not the answer.

**Symmetry and asymmetry.** Symmetry (mirrored pairs about an axis) reads formal, calm, tidy. Natural
asymmetry balances unequal masses: a heavy bank on one side, a lighter drift on the other, like a
seesaw whose heavier side sits closer to the pivot. Both are valid; pick by the story. Pure symmetry
in a diagonal camera hides the axis, so check it from both angles.

**Visual weight and hierarchy.** Weight comes from size, height, contrast, saturation, density and
isolation. Make one thing dominate, give a second tier support, keep the rest quiet. Hierarchy comes
from contrast of height, density, orientation and shape (a tall conifer against low round shrubs).
Beware equal-weight clutter: when everything competes nothing is focal.

**Negative space.** Empty ground is part of the design. Sightlines are empty space; the creature needs
room to walk and be seen; a quiet area beside the focal prop lets it read. Compare the open-ground
fraction between candidates. Fill gaps with sparse low cover rather than random props.

**Rhythm, repetition and unity.** Repeat a few shapes and colours (alternation, gradation in size) so
the scene reads as one place, then break the repetition once for interest. Stagger repeated plants
along a path instead of lining them up. Limit species so the scene stays coherent.

**Leading lines and framing.** Paths, stream edges, tree lines and stone rows direct the eye to
the focal prop; two trees or a bank can frame it. Treat these as a tool for the viewer's first glance
only. Players move and read from many places, so spatial readability (can I find the
way and the creature?) outranks screenshot polish.

**Massing and silhouette.** Group props into a few masses of different sizes that overlap rather than
scattering evenly spaced singles. Each mass should have a legible outline against sky or ground. Use
groups of three, five, seven; avoid a ring or a grid.

**Layers.** Build a foreground (low flowers, stones that frame the bottom edge), a middle ground (where
the creature and focal prop live) and a background (the tallest trees, behind the focal prop). In a
3/4 view, depth runs diagonally across the tile, so check the front / middle / back counts.

**Storytelling and semantic placement.** Place by meaning, not noise: a lantern near the approach,
flowers drift where the pond bank softens, stones sit at the water's edge, trees cluster as a stand.
Props should say why they are there. Keep a creature-sized pocket where the story happens.

**Physical space.** Respect collision footprints, nav cells, clearance and step height. A prop that
looks right but blocks the lane is wrong. Keep exclusion zones (water, focal area, approach lane) honest.

**Camera occlusion.** A tall prop in front of the creature or focal prop hides it from the runtime
angle. Test sight lines through the actual camera from both angles; move the occluder, change the
lens framing, or open the layout. Do not shrink the creature.

## Placement helper

`src/production/compositionPlacement.ts` is pure and deterministic:
`compositionSite()` defines the board (single or connected tiles), exclusion zones and approach lane;
`placeComposition()` returns props for a candidate (random, symmetric, golden, asymmetric) from a seed,
using `jitteredSpots`, `keepChance` and `meadowField` from `src/core/meadow.ts`; `allowsPlacement()` holds
the hard rules (board bounds, minimum spacing between footprints, exclusion zones, lane clearance);
`routeClearance()` reports lane margin. Soft rules (arrangement) score candidates; hard rules always
win. Camera-space occlusion is measured in the fixture with raycasts, since it needs the real camera.
Tests: `tests/composition.test.ts` (determinism, bounds, spacing, exclusions, lane, mirror symmetry).

## Reading the diagnostics

`#composition-metrics` prints: prop count and unplaced count; front/middle/back band counts; a
left/right **mass proxy** (projected height x width, divided by squared distance; a geometric proxy,
not salience or pixel coverage); focal-prop and creature sightline results (`clear`, `occluded`,
`cropped`); open-ground fraction; lane margin; draw calls and triangles. Numbers inform; they never
decide. With guides on, the overlay shows thirds, the golden grid and spiral (golden candidate), the
symmetry axis (symmetric candidate), prop weight dots and sightline rings.

## Sources (read for ideas only; nothing copied)

- Level Design Book, "Composition" (book.leveldesignbook.com/process/blockout/massing/composition):
  spatial vs screenshot composition, hierarchy by contrast of height, density, orientation and shape,
  sightlines as empty space, and the caution that the player never plays the screenshot. License not
  stated on the page.
- GDC Vault 1025736, Bellard, "Environment Design as Spatial Cinematography", and GDC Vault 1020426,
  Brown, "The Importance of Nothing": only the public abstracts were readable, not the talks. Cited as
  abstract-only.
- UF/IFAS Extension MG086, "Basic Principles of Landscape Design" (line, form, texture, colour, visual
  weight; symmetrical, asymmetrical and perspective balance; repetition, unity, dominance; proportion
  and human scale) and EP449, "Arranging Plants in the Landscape" (layers, clustering and overlap,
  repetition, staggered zigzag, triangle of focal plants). Copyright University of Florida; used for
  ideas only. License terms not verified; MG086 was read up to about line 300 of 414.
- Blender 5.3 Manual, "Cameras" (lens, focal length and field of view, shift, clip range, depth of field).
  Only the Lens and Depth of Field sections were read. License not verified.
- kchapelier/poisson-disk-sampling README (MIT per the GitHub API): variable-density and
  minimum-distance sampling ideas. Not installed; the in-house helper is a bounded, seeded variant.
