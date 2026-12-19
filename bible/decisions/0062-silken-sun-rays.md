# ADR 0062: Silken sun rays refinement

Status: Proposed 2026-12-18 · Pending human art approval. Trial only; extends and supersedes the rendering details of [ADR 0061](0061-forest-glade-sun-shafts.md). No approved standard changes.

## Context

The first Forest Glade trial proved directional sunlight shafts could reuse the shared renderer without touching save, gameplay or transparency. Its three thin ribbons were visibly hard-edged and white at the core on warm backgrounds, stayed static between lighting changes, and read as one sharp scratch. The NOSTRA study (V52) shows the qualities worth carrying further: soft overlapping shafts, living shimmer, and dust revealed only inside lit shafts.

## Decision

`SunShafts` keeps one depth-tested additive instanced ribbon batch but now paints each authored ribbon as a layered silk profile: broad warm mist, a soft inner veil, a diffuse heart and two slow, slender strands that breathe and drift in brightness. The root is warm amber (`glade_ray_gold`) and dissolves into pale champagne (`glade_ray_champagne`); optional small `shimmer` and `sway` values animate the idling air without per-frame CPU allocation. Cloud shade is sampled per fragment against the same field used on the ground.

Forest Glade authors five light lanes at two heights. Two light streams leave the upper crown and float into the air beside the tree. Three grounded lanes pour down through the lower canopy onto the bush, right meadow and foreground clearing, where warm pollen motes make the light visible on the transparent desktop. Up to 16 motes per beam are optional. Each is an emissive analytic point driven by the same ribbon profile and longitudinal fade, with its own slow cadence, lateral wobble and twinkle, so it stays inside the lit volume and disappears before wrapping. Motes are not lights and cast no shadows.

The authored offsets may pass one crown radius for the grounded clearing lanes; those are deliberate painted light spill rather than claims about leaf occlusion. Per-beam `height` lets each opening sit at the right level of the crown. The new fields are optional; omitting them leaves ribbons static, single-draw, single-tint and mote-free. The v3 layered shading still applies, so omission preserves schema compatibility rather than the old v2 look. The custom blend still adds colour only in proportion to existing destination alpha, so the transparent desktop outline stays intact. Only Forest Glade opts in, and only in a solo habitat.

## Consequences and evidence

- Ten new unit tests pin the authored mood, optional schema, deterministic geometry, additive alpha-preserving material contract and day/weather/night gate.
- Native Electron max-window evidence: two added draws (5 ribbon instances = 10 triangles, plus 40 mote points) when lit, zero at night or in heavy rain; zero changed alpha pixels in all eight sampled states.
- Golden-hour transparent desktop ray contribution covers 23,123 pixels (21,336 warm-dominant); ribbon-only per-frame change at 60 Hz is at most 6/255, and at most 25/255 with motes. A short High-tier sample held 60 fps with GPU P50 5.49–5.84 ms (run-to-run spread observed; sanity only). Full results: [sun-rays-polish result](../../reports/production/art-glade/sun-rays-polish/result.json) and [QA review](../../docs/production/QA/ART-GLADE-SUN-RAYS.md).
- Not a volumetric height-field march, not wind simulation and not an A/B performance claim. The upper airy streams rely on backdrop or scene coverage and are naturally absent over transparent desktop pixels. Art remains provisional and the previous review queue candidate remains the historical v2 snapshot.

Technique: `canopy-modulated-sun-shafts` v3 (still trial). Supersedes the visual tuning of [ADR 0061](0061-forest-glade-sun-shafts.md).
