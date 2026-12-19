# ADR 0056: Forest Glade light arc (Art & Feeling First)

Status: Proposed 2026-12-18 · Pending Human Art Approval

The Product Owner's "Art & Feeling First" directive makes Forest Glade the golden benchmark scene. In the running game every hour from dawn to sunset looked like the same flat noon, and night was a monochrome teal wash. A light probe showed why: the neutral studio environment light supplied more than half of the evening light and never changes colour, while the sun contributed about a fifth and its shadows almost nothing.

Decision: a habitat may carry its own light profile in `scene.atmosphere.light` (day-cycle keys, day/night grade, `gradeChroma`, cloud shadow opacity and tint, `heroNight`). Forest Glade uses it; every other habitat omits it and keeps the shared light exactly (default uniforms reproduce the previous shader output). The Glade profile follows a warm-key / cool-fill colour scheme, lowers the environment light in the evening so the sun casts long shadows, keeps part of each colour's hue at night, and lets cloud shadows cool toward the remaining skylight.

Rolling the arc out to other habitats waits for Human Art Approval of the Glade. Evidence: `reports/production/art-glade/`. Technique: `habitat-light-arc` (trial).
