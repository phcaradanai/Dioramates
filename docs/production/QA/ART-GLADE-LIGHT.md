# Forest Glade light arc • Human Review Package

18 December 2026 · Art & Feeling First, slice 1 (light, colour, atmosphere) · **Pending Human Art Approval** · [ADR 0056](../../../bible/decisions/0056-glade-light-arc.md) · Technique `habitat-light-arc` (trial)

## What to look at

1. [Before / after, six hours of the day](../../../reports/production/art-glade/before-after-day-cycle.png): same build, same save, same camera, High, Standard window. Left is the original light, right is the new Forest Glade profile.
2. Recordings, afternoon to night (about 6 in-game hours in 18 s): [original](../../../reports/production/art-glade/reel-original/afternoon-to-night-original.webm) and [new](../../../reports/production/art-glade/reel-golden/afternoon-to-night-golden.webm).
3. [Cloud shadows over 15 s at noon](../../../reports/production/art-glade/cloud-shadows-sequence.png).

## What was wrong

In the running game, every hour from dawn to sunset looked like the same flat noon. Golden hour was barely warmer than noon, just darker, and night was a monochrome teal wash with daylit-looking creatures. A light probe (`tools/evidence/art-glade-probe.mjs`) found the cause. At 17:36 the neutral studio environment light supplied more than half of the scene's light and never changes colour. The sun supplied about a fifth, and its shadows almost nothing.

## What changed (Forest Glade only)

- **Colour temperature follows the sun.** Peach sunrise, soft warm morning, near-neutral noon, honey afternoon, amber golden hour and apricot sunset. Each warm key is set against a cooler sky fill, so lit faces warm while shade stays cool.
- **The sun leads the evening.** Environment light drops from 0.28 at noon to 0.14–0.15 at golden hour and sunset, and the sun is stronger. Tree, bushes, log and cattails now cast long evening shadows, and the slab faces catch amber light.
- **Night keeps its colours.** A gentler moonlight grade (0.30 instead of 0.42) keeps 55% of each colour's own hue, so greens, pinks and warm soil survive under moonlight.
- **Moving cloud shadows are visible.** Strength is 0.30 instead of 0.13, and they shift toward cool skylight rather than plain grey.
- **Brightness steps down through the day** (mean scene value): dawn 113, morning 135, noon 145, golden 112, sunset 95, night 74. Before it was 117, 143, 156, 134, 115 and 65, with a cliff into night.

Existing life was kept and verified in the captures: petals settling, wind sway, water, fireflies. No geometry, creature, collision, navigation, capacity or save behaviour changed. Other habitats keep the shared light exactly.

## Performance (High, Standard 640×600, 2 paired runs × noon / golden / night)

| | Original | Glade profile |
|---|---|---|
| Frame rate | 59.0–60.0 fps | 59.9–60.1 fps |
| Draw calls | 227–253 | 226–255 |
| Triangles | 1.90–1.91 M | 1.90–1.91 M |
| GPU P50 | 9.9–11.1 ms | 9.9–11.0 ms |
| GPU P95 at golden hour | 14.8 / 16.3 ms | 17.9 / 17.9 ms |

There is no extra pass and no extra geometry. The golden-hour GPU P95 is 1.6–3 ms higher in these short runs, while the median is unchanged; it should be re-measured in a longer soak. Raw data: `reports/production/art-glade/*/result.json`, `look-metrics.json`.

## Questions for the reviewer

1. Is golden hour warm enough, or should it go further toward amber?
2. Is the sunset brightness (about 35% under noon) cozy or too dim?
3. Is night readable enough for the creatures?
4. Are the cloud shadows too subtle or too strong?
5. Roll the light arc out to the other six habitats after approval?

## Limits

- Agent review only, which does not replace Human Art Approval.
- One GPU and one window size were measured.
- Dawn changed little.
- The water shader keeps its own neutral cloud shade.
- Not covered in this slice: creature expression and animation, environmental cause and effect, and the remaining Art & Feeling First items (see BACKLOG BL-0048).
