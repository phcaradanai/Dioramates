# Forest Glade • Human review package

18 December 2026 · Codex · codex/living-glade from 88006daf · **Pending Human Art Approval**

[Review at desktop size](../../../reports/production/living-glade/index.html) · [recordings](../../../reports/production/living-glade/reel) · [ADR 0055](../../../bible/decisions/0055-living-glade.md)

## Visual decision and implementation

- A01–A03. One companion crosses the meadow to find a friend past the log. Cooler jade grass, caramel soil and lower daytime fill separate pale bodies from the lawn. The day grade leaves the creature colours intact. The existing sun, shadow maps and contact shading remain tier-dependent.
- A04–A05. Reseated the owner tree, opened the approach beside the mushroom, increased initial companion spacing and lifted the fitted view above the dock. Wheel, pinch, pan, follow, reset, manual view and window presets remain available. The selected follow target can open the existing foliage cutaway.
- A is the original renderer. B leaves the pale blue companion hard to separate at Mini. C gives the clearest dark edge but makes rounded cheeks look heavier. D keeps some of that edge while lifting the upper plane. D is my proposed trial. The contour is subtle at full habitat fit. In Mini, the faces are still small and the front tip of the slab meets the dock. Review this before approving.
- A06–A07. Seven travel profiles vary stride, acceleration response, braking and bank. Native foot nodes follow the validated gait-foot-lock channels, including diagonally paired feet. Rapier still owns movement, hops and grounding. A grazing descent exposed a real lower-tile penetration during the grove seam test. The controller now checks rapid landings before committing. Direct-drive tests exercise the measured root collider for every family. The tree probe now starts outside the enlarged collider. The print test uses an open walk of known length so the tree relocation cannot end a random route before five contacts.
- A08–A10. Longer gusts use the shared wind field. Existing vegetation, leaf drift and reactive-surface-memory respond to the same conditions. Awake friends can glance on contact. Canopy rustle uses the existing voice cap, volume, user-gesture unlock and mute. Default mute retained. Audio was not auditioned.
- A11–A12. The contour modifies opaque shading without another render pass. Navigation caches one grid per family per layout. [Route audit](../../../reports/production/living-glade/routes.json) covers all seven authored habitats and all seven families. All 49 grids have one component. Forest Glade has no tight cells. Other habitats have narrow routes where a wide coat is costly to route through. Graph connectivity does not prove all physical crossings. Full body mesh and accessory clearance in every animation remains unverified.

## Evidence protocol

The local stylized-designer-toy-art skill guided silhouette and finish checks. Environment-composition guided the rear landmark, the open approach and negative space. These are local design guides. No third-party scripts or models were installed. The Technique Library records toy-inner-contour as a trial. Reused soft-day-grade-hero-exempt, shared-wind-field, reactive-surface-memory and gait-foot-lock. No technique promotion or human approval.

The A executable was built before source edits. Its isolated resources/content/scenes/forest-glade.json was then aligned to the trial layout for the matched comparison. The original opening shots preserve the earlier placement. tools/evidence/living-glade.mjs stages an isolated three-companion save, sets identical positions and yaw and advances 30 fixed updates. The D comparison replays A’s projection. Trial framing and performance use the actual new fit. B/C/D and the zero-effect control share one frozen scene. The video fixture holds autonomous decisions for the directed walk, then restores them for the poke. Movement, route planning, poses, UI and environment are live. Recordings use real wheel and drag input. Only Curlet, Pipkin and Puddlim appear. The clips are silent.

The results file records five seconds of rendered frames per combination at a requested 60 FPS with adaptive graphics off. CPU time sums simulation and render submission. CPU percentage and working set sum Electron process metrics. Shared pages can be counted more than once. GPU time uses the existing asynchronous query. These short observations do not establish power use, soak stability or a causal speedup. A separate run under concurrent validation reached 56.39 FPS and 24.3 ms frame P95 on Max/High. See concurrent/max.json.

## Qualification

npm run check passed 101 files and 1,161 tests, including content, Bible, schema, skill and approval checks. Validation reported 38 warnings. The runtime build passed. Production smoke passed all 16 physics gates. The shared packaged runtime chunk matches the local build by SHA-256. Windows x64 unpacked build, unsigned. Use Play Living Glade.cmd to start the isolated trial. Player profiles and approved snapshots were untouched. No public publication.

## Performance results

Each cell shows A → D. Three paired scenarios were measured. These are not a full cross-product or a soak.

| Window and tier | FPS | Frame P95 ms | CPU P50 ms | GPU P50 ms | GPU P95 ms | CPU % | Working set MiB |
|---|---|---|---|---|---|---|---|
| Mini Low | 59.96 → 60.00 | 18.0 → 17.9 | 2.1 → 2.1 | 2.83 → 2.72 | 3.59 → 3.89 | 4.31 → 4.30 | 2486 → 2439 |
| Standard Medium | 59.98 → 60.00 | 18.1 → 18.0 | 3.0 → 2.4 | 5.09 → 4.23 | 8.63 → 7.72 | 5.25 → 4.69 | 3281 → 2540 |
| Max High | 59.96 → 60.04 | 18.0 → 18.0 | 2.5 → 2.5 | 4.88 → 5.01 | 7.91 → 8.14 | 4.79 → 4.84 | 3501 → 2620 |

The repeat after validation restored the Max frame rate. Max GPU P50 rose 0.13 ms. Mini and Max GPU P95 rose 0.30 and 0.23 ms respectively. [Raw summary](../../../reports/production/living-glade/results.json). All 495 sampled lead-character static-intersection checks were clear. Each clip showed speed change, yaw, zoom, pan, gust and foot movement. Playback checks decoded every clip and all 21 review selections. No renderer errors were logged by the final captures.
