# ADR 0077: Living Collectible Diorama visual direction (proposed standard, Sakura Retreat as benchmark)

Status: Proposed 2026-12-19. Candidate pending human art direction approval. Nothing is approved; `approved/` and `assets/golden/` are unchanged. Supersedes nothing; extends chapters 02, 04, 05, 06, 07 and 16 with a visual-direction layer.

## Context

The owner asked for the next visual quality standard for Pocket Biomes: beautiful, eye-catching compositions, distinct habitat identities, premium light and atmosphere, natural movement, charming creature expression, small rewarding details, and relaxed visuals without clutter. The request also required a visual board with actual in-game captures, annotated proposals, a Bible update, a prioritised backlog, and human approval before large-scale implementation.

The project already has most of the machinery (per-habitat atmosphere profiles, shared wind and water, firefly pools, snow catch, rotor ornaments, a technique library with validated performance methods). What it lacks is a written visual standard that says what each habitat is visually for, what moves and why, and how that stays calm and affordable. Without one, habitats drift toward a shared lawn-green look (the thirteen Living gardens and seven base habitats already share one tile material and one sky).

Sakura Retreat is the most complete habitat and the owner's concept target, so it is the benchmark. Its runtime capture was compared with the owner concept; the gaps are listed in chapter 17 §3.

Owner constraints that bind this decision: owner-supplied trees are not restyled, shaded, recoloured or animated by agents (AGENTS.md, Mandatory Tree Asset Reuse Policy; the owner has said to leave the trees as they are); production models are the owner's; original IP only; approved snapshots are not reinterpreted.

## Decision

1. Adopt **Visual Direction v1** as a *proposed* standard, recorded in [chapter 17](../17-visual-direction-living-diorama.md): six pillars, Sakura Retreat as the benchmark with a named gap list, per-habitat light identities, one signature living effect per habitat, special-asset rules (glowing crystals, flowing lava, hollow props, vegetation, mechanical elements, water), motion and cost rules, and a creature desktop-scale test.
2. The implementation of the direction is **gated** by the human decision in VB-01 ([VISUAL_BACKLOG.md](../../docs/production/VISUAL_BACKLOG.md)). Until approval, only documentation, evidence and the first candidate pass may proceed; no approved content changes.
3. The companion board is [reports/visual-direction/index.html](../../reports/visual-direction/index.html). It cites existing real captures and states their ages. Fresh captures are backlog item VB-12.
4. Signature effects are built only from techniques in the Technique Library. A technique used for the first time is recorded with evidence before reuse. No habitat gets its own rendering system; the shared `PocketWorld` and shared water, wind, surface and atmosphere code remain the only paths (AGENTS.md rule 4).
5. Owner trees are excluded from every restyle, shading and animation proposal. Composition may change around them (scatter, clusters, sightlines), never the trees' own surface.
6. Any player-facing text introduced by a signature or discovery is content with complete English and Thai copy (AGENTS.md localization rules).

## Consequences

- A reviewer has one place to approve or reject the direction, and the backlog can be executed item by item against it.
- Several proposals will need new candidates with screenshots (Sakura palette and sky, slab edges, crystal pulse, lava flow). Each is a candidate, never an approval.
- Some proposals add visual load. The cost rules (chapter 17 §6) make a signature drop at lower quality tiers before the ambient layer does.
- The direction does not change saves, economy, rarity, creature identity or the owner tree library.

## Evidence and limits

- Captures used are listed in chapter 17 "Evidence used"; they span several dates and builds.
- Nothing here is a frame-rate or human-approval claim. Performance of each future signature must be measured (ADR 0019 method).
- Thai review and the human art acceptance remain separate, pending records.
