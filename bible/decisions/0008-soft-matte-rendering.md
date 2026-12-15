# ADR 0008: Soft matte rendering with one world shader

Status: provisional (artistic direction awaiting human review); the technical choices are accepted
Date: 2026-12-10

## Context

The look is soft rounded polygons, matte vinyl, warm light and natural shadows, avoiding sharp low-poly, noisy
textures and harsh lighting, and it must run cheaply in a corner window.

## Decision

- Standard (and, for finishes, physical) three.js materials built from `materials.json` and `palette.json`, cached
  by key and updated in place on edits.
- Every material is patched with **one shared world shader chunk**: GPU wind and gusts, creature push on grass,
  impulse shakes on touched props, cloud shadows and the night grade. No bespoke shader per asset.
- No textures. Detail is form, colour and vertex ambient occlusion baked at build time.
- Soft shadow maps from a single sun, a small contact shadow under the creature, a neutral tone-mapping curve, and
  ambient occlusion only on the highest quality tier.
- Repeated things (grass, flowers, pebbles, leaves) are instanced and pooled.
- The night is a grade toward moonlight applied in the shader; emissive light is excluded so lanterns stay warm.

## Consequences

- One place to tune wind, push and night for the whole world; materials stay trivially small.
- Looks are authored by numbers in content, so the Studio can edit them live.
- Any look-dev choice here (grade strength, rim light, saturation) stays provisional until a human approves the
  Golden Scene candidates.
