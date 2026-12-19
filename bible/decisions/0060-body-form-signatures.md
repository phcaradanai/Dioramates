# ADR 0060: Body-form signatures (Art & Feeling First, slice 5)

Status: Proposed 2026-12-18 · Pending Human Art Approval

Each body form already had its own gait. The trial profile also gave it behaviour weights (Pipkin explores more, Nimbus stargazes more), but a player cannot read a frequency. Every family greeted a friend, was petted and idled with the same gestures at the same speed. Filmed in the Glade, Curlet and Pipkin met and both played the identical `greet`.

Decision: `behavior.signatures[family]` = { label (the talent), tempo, steps }. A new brain step `{ "do": "signature", "else": [...] }` plays this body form's steps, or `else` when it has none. The agent plays every one-shot gesture at the body form's tempo. The steps sit in the friend greeting, petting, greeting the camera, and a 25% chance at the end of quiet idling. They use only existing clips and emotes: no new motion, rigs or art. Validation rejects unknown families, unknown clips and a signature that plays itself.

Evidence: `reports/production/art-creature/sig-*`, `personality-before-after.png`. Technique: `body-form-signature` (trial).
