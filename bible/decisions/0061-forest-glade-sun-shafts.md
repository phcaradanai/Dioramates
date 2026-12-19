# ADR 0061: Forest Glade sun shafts

Status: Proposed 2026-12-18 · Pending human art approval.

The supplied NOSTRA study shows warm shafts shifting direction through the forest as the sun moves. Forest Glade uses the same visual cue at its own scale. Three authored apertures near the lower sakura canopy send broad and narrow bands toward the clearing. The existing placement resolver supplies the canopy bounds, so the effect follows the tree when it is moved or resized.

The shared sky group draws the apertures in one depth-tested instanced batch. The sun sets their direction and brightness. The same cloud shadow field that shades the ground dims the rays, and heavy precipitation and night hide the batch. Additive color is proportional to existing pixel coverage, and the blend preserves framebuffer alpha on desktop. No post-processing pass or extra light is required.

The aperture positions approximate gaps in the canopy and work without requiring a specific tree LOD or shadow-map quality. Forest Glade is the initial trial. Connected worlds omit it until per-habitat atmosphere settings are available.

Technique: `canopy-modulated-sun-shafts`. Evidence: [matched Electron captures](../../reports/production/art-glade/sun-shafts/).

2026-12-18: the trial's thin static ribbons were refined into layered shimmering silk with optional motes in [ADR 0062](0062-silken-sun-rays.md). This earlier record is kept as the original trial history; nothing here was human-approved.
