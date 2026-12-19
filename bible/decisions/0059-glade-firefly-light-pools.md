# ADR 0059: Forest Glade firefly light pools and visible fireflies (Art & Feeling First, slice 4)

Status: Proposed 2026-12-18 · Pending Human Art Approval

The Glade's night (after ADR 0056) kept its colours but had no warm focal point: one even moonlit wash. The 14 fireflies were in the scene but invisible. Their point size divided by view depth, correct for a perspective camera; the orthographic World Camera (ADR 0038) stands about 72 m away, so every firefly in every habitat has been drawn about 2 px wide since then.

Decision: the firefly sprite uses its metric size under an orthographic camera (all habitats; a bug fix that restores a feature the camera change silently lost). A habitat may add `scene.atmosphere.night.pool`: each firefly casts a soft warm pool on the ground beneath it, one instanced additive disc per firefly that breathes with its blink and grows and dims with its height. Colour adds but alpha is never written, because the desktop window is transparent. No pool is drawn where there is no ground. No lights or shadow passes are added. Forest Glade uses an amber pool; other habitats omit it.

Evidence: `reports/production/art-creature/night-*`. Technique: `firefly-light-pools` (trial).
