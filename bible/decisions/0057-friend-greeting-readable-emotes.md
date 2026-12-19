# ADR 0057: Friend greeting and readable emotes (Art & Feeling First, slice 2)

Status: Proposed 2026-12-18 · Pending Human Art Approval

Filmed up close, the creatures' rig is already rich (breath, blinks, saccades, springs, gait, anticipation), but two friends meeting simply stood side by side, and every emote was unreadable: the shared emote scale of 0.2 drew a 15 cm heart as a 3 cm speck, and the mint note disappeared against the grass.

Decision: a new `friend` stimulus in the shared stimulus system. When two awake friends that have not greeted for 40 s come within 1.5 m, one notices (the normal notice rules: never asleep, never mid-reaction, only interrupting idle behaviours), faces the friend, pops a note and plays a greet, a happy bounce or a greet with a giggle; the friend answers 0.45 s later on the world clock. It is content-driven (`reactions.greet_friend`); removing the reaction switches it off. Emotes are drawn at 0.6 instead of 0.2 and the note is warm yellow.

Creature behaviour is shared, so this applies in every habitat; the emote scale is global. Evidence: `reports/production/art-creature/`. Technique: `friend-greeting-exchange` (trial).
