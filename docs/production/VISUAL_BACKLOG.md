# Visual Improvement Backlog (Living Collectible Diorama, Visual Direction v1)

Companion to [Bible 17](../../bible/17-visual-direction-living-diorama.md), [ADR 0077](../../bible/decisions/0077-living-collectible-visual-direction.md) and the board [reports/visual-direction/index.html](../../reports/visual-direction/index.html).
Status of every item: **open**. Nothing here is approved. Items marked *human* need a human decision in the Studio Review workspace; items marked *agent* may be done as candidates with before and after captures from the real runtime.

Priority: **P0** blocks large-scale implementation · **P1** first visual pass (Sakura benchmark and the tile/light base) · **P2** signature and detail pass across habitats · **P3** later polish.

Global rules for every item: owner-supplied trees are not restyled, shaded or animated (only composition around them); no approved snapshot changes; each new effect is measured with the GPU timer under the alternating method (ADR 0019) before it is called validated; any new player-facing text has complete English and Thai copy.

## P0

### VB-01 · Human approval of Visual Direction v1 (human)
- **Why:** Chapter 17 and ADR 0077 are proposals. Large-scale implementation must wait for the owner's decision.
- **Decision needed:** accept, edit or reject the six pillars, the Sakura benchmark gap list (§3), the light identity rules (§4), the signature table (§5) and the motion and cost rules (§6).
- **Acceptance:** a candidate with the board screenshots exists in the Studio Review workspace and a human has recorded a decision. Agents do not approve it.
- **Status:** open.

## P1 — Sakura benchmark and tile/light base

### VB-02 · Habitat ground, water and backdrop identity (agent, then human)
- **Evidence:** board §3 gaps 1–3. One green lawn across all nine tiles; saturated blue backdrop; cyan water.
- **Direction:** per-habitat ground tone and water palette through content (`content/palette.json`, scene palette keys); a habitat backdrop tint through `scene.atmosphere`. No per-tile hacks, no new system.
- **Acceptance:** before and after Studio captures (day, golden hour, night) of Sakura Retreat and one other habitat; neighbouring tiles still seam-match; no measured Medium-tier regression beyond noise; no new full-screen pass.

### VB-03 · Tile slab edge read (agent, then human)
- **Evidence:** board §3 gap 5. A single brown side band; the concept shows distinct clay slabs with a cream underside.
- **Direction:** the slab edge reads as a rounded slab through the shared tile material and its existing bevel. Applies to every habitat that uses the shared tile.
- **Acceptance:** front and three-quarter views at desktop size show distinct slab edges; seams unchanged; the world-validation gates stay at zero errors.

### VB-04 · Blossom and scatter repetition (agent)
- **Evidence:** board §3 gap 4. The same pink blossom cluster repeats around nearly every tile and sits in landmark sightlines.
- **Direction:** vary and thin repeated clusters through the existing scatter and placement rules; keep clusters out of the pavilion, bridge and bamboo sightlines. The owner tree is not restyled.
- **Acceptance:** count of identical cluster instances per tile reduced; the landmark stays visible at desktop size; navigation and colliders unchanged.

### VB-05 · Desktop legibility gate (agent)
- **Evidence:** board §3 gap 6. The koi, lily and lantern glow are too small at 460 × 430.
- **Direction:** a check that each habitat's landmark and its creature silhouette read at the desktop size on Medium. Adjust placement or contrast of the existing props first; do not enlarge creatures (ch. 12).
- **Acceptance:** a desktop capture per habitat with the landmark and creature legible; the check is recorded in the habitat's evidence.

### VB-06 · Sakura light identity profile (agent, then human)
- **Evidence:** Sakura has no atmosphere profile of its own (the Forest and Autumn profiles exist; ADR 0074 and 0075).
- **Direction:** add `scene.atmosphere` for Sakura with the proposed key, fill, sky tint and lantern accent in board §4.
- **Acceptance:** day, golden hour and night captures; the lantern reads at dusk; night keeps material colour (ADR 0075).

### VB-07 · Sakura signature pass (agent)
- **Direction:** one signature for Sakura built from existing techniques: petals lift from the grove on the wind field (leaf lifecycle), koi ripple on the pond (water ripples), lantern pools at dusk (firefly pools). Nothing else moves at the same beat.
- **Acceptance:** 10 s recording at Medium; GPU before and after with the alternating method; the creature's action wins focus when both occur; signature drops first at lower tiers.

## P2 — Signatures and detail across habitats

### VB-08 · Crystal glow and lava flow (agent)
- **Evidence:** Crystal Cavern and Ember Valley have no signature living effect yet.
- **Direction:** Crystal Cavern: bounded emissive pulse on the crystal material, pooled light (no per-crystal light). Ember Valley: dual-noise flow in the ground material for lava, reusing the layered waterfall sheet technique, plus the existing ember/hearth pool.
- **Acceptance:** before and after captures; GPU cost within the Medium budget; techniques recorded `studied` → `trial` with evidence.

### VB-09 · Three discoveries per habitat (agent, then human; localized)
- **Direction:** at least three discoverable small details per habitat, spread across tiles, as `behavior.living.discoveries` content with stable ids and complete English and Thai copy.
- **Acceptance:** i18n gate passes with no missing keys in either locale; each habitat has three discoveries on at least two different tiles.

### VB-10 · Hollow prop knothole and creature peek (agent)
- **Direction:** hollow props only (logs, stumps, the hollow log retreat): a knothole glow and a creature peek through the prop. Owner trees are excluded.
- **Acceptance:** a prop-only change; the creature gesture reads at desktop size; no tree surface change.

### VB-11 · Mechanical tick motion for the clockwork garden (agent)
- **Direction:** stepped, eased motion for dials and gears, reusing the rotor ornament pattern. Stepped motion is a motion rule, not a new system.
- **Acceptance:** a short recording shows discrete steps with an ease; cost within budget.

### VB-12 · Fresh capture set and capture hygiene (agent)
- **Evidence:** the board's captures span several dates and builds. The Sakura desktop capture shows the first-run welcome card over the scene.
- **Direction:** one fresh capture set (Studio and built desktop, Medium, desktop size) for every habitat, with an evidence mode that hides the welcome card. Replace stale captures in the board.
- **Acceptance:** one dated capture set per habitat; the board cites only the fresh set; evidence README states the build and the date.

### VB-13 · Negative-space and clutter check (agent)
- **Direction:** a scene diagnostic that reports the share of each tile's visible surface that is clean ground or water, and the count of props per tile, so clutter can be compared between habitats. Diagnostic only; no gameplay effect.
- **Acceptance:** the diagnostic runs in the Studio Performance workspace and in the evidence script; the board shows the numbers for every habitat.

### VB-14 · Base seven habitats identity pass (agent, then human)
- **Scope:** Forest Glade (benchmark trial, keep as the reference for the light arc), Moonbell Springs, Coral Lagoon, Sunbloom Desert, Frostveil Village, Autumn Hollow. Apply VB-02 and VB-05 first, then their signature from the table in chapter 17 §5.
- **Acceptance:** candidates with before and after captures per habitat; Forest Glade is the reference for the light arc and must not regress.

## P3 — Later polish

### VB-15 · Creature expression at desktop scale (agent)
- **Direction:** extend body-form signatures (ch. 05) so the family gesture reads in the portrait and at desktop size. Depends on VB-05.
- **Acceptance:** desktop-size captures per family; the silhouette test passes in flat ink.

### VB-16 · Caustic network promotion for Coral Lagoon (agent)
- **Direction:** move the studied procedural caustic network to `trial` only if VB-14 shows the lagoon needs it; record evidence first.
- **Acceptance:** A/B capture and GPU cost recorded; if it does not help, record it as `rejected` with the reason.

## Not in this backlog (explicitly excluded)

- Restyling, re-shading or animating owner-supplied trees (owner policy).
- Replacing approved snapshots or Golden References.
- Third-party references as a copy source (qualities only).
- New gameplay, economy or save changes.
