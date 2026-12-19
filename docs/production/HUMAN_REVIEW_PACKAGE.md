# Human review package — Dioramates local playable candidate (continuation 17)

Everything here is a **candidate for the Product Owner**: nothing is approved, nothing is published, no real-money commerce exists.
Approval is yours in the Studio Review panel / `approved/approvals.jsonl`; this package only tells you what to look at and what to decide.

## 1. Play it (about 15 minutes)

```powershell
npm run desktop:trial -- --fresh      # a brand-new player in an isolated profile (.trial-profile/, never your real save)
npm run desktop:trial -- --rich       # start with 5,000 dew (labelled test top-up) to try every machine quickly
```

(or the packaged `release/Dioramates-0.1.0-mvp2-x64.exe` — 500,385,944 B, SHA-256 `3cbd9ded173507a86dea7bc3d70906815cf01043f48ac1fcf4c5eb0c7f2b733e`, unsigned, verify-portable pass — launched as `Dioramates-0.1.0-mvp2-x64.exe --trial=gacha` with the environment variable `PB_USER_DATA` set to an empty folder).
Without `--trial=gacha` the game is the shipping runtime: legacy capacity tiers, no Wishes, no Journal, no visits.

Suggested path: welcome → free egg → hatch and name your friend → **Wishes** (a free ticket is waiting) → **Habitat** (plots, awake spots) →
**Collection → Journal** (friends, talents, who keeps whom company, memory album, milestones) → **Shop → Celebrations** (host a picnic for your awake friends) → leave it running ~3 minutes for the first **garden visit** → **Settings → Graphics**.

## 2. What is playable and where the proof is

| Area | Reach it | Evidence |
|---|---|---|
| Wishes (Creature Egg / Habitat / Style, odds, pity, tickets, keep-duplicate + Stardust, history) | dock → Wishes | `reports/production/r06-gacha/`, `tests/trialGacha.test.ts` |
| Plots and awake spots (3×3 plots → 3 awake spots each, separate purchases, pick-up lock, reversible legacy migration) | dock → Habitat | `reports/production/r06-progression/` |
| Journal: friends (levels, "Loves …", talent, quirk, companions), memory album with keepsakes, 15 milestones | Collection → Journal | `reports/production/r06-journal/`, `r06-events/` |
| Garden visits: rain, snowflakes, dew shower, golden hour, firefly night, quiet morning | wait, or visit rules in trial profile | `reports/production/r06-events/` |
| Personalities for all seven body forms, individual taste, friendships between friends | Collection → Journal | `reports/production/r10-living/`, `tests/personality.test.ts`, `tests/journal.test.ts` |
| Player-hosted celebrations (optional Experience Economy, 7 trial prices) | Shop → Celebrations | `reports/production/r10-living/`, `tests/celebrations.test.ts` |
| Corrected Bible rules (starter slot 1, shared Styles, no creature recycling, first-new) | Habitat / Collection / Wishes | `docs/production/BIBLE_RECONCILIATION.md`, `tests/bibleReconciliation.test.ts` |
| Generous Economy rerun with corrected rules | — | `docs/production/SIMULATION/R03_V2_CORRECTED_RULES.md` |
| Whole new-player journey incl. close/reopen | — | `reports/production/r06-fresh-journey/` (18 checks) |
| Performance: shadow-only caster −41% triangles (ADR 0047); optional lighter tree display −70% more, default off (ADR 0048) | — | `reports/production/r09-perf/`, `reports/production/r11-tree-display/` |

## 3. Decisions only you can make (each is also in `docs/production/BACKLOG.md`)

1. **Economy values** (BL-0014/0016/0026): 5 dew/min common, rarity multipliers 1/1.05/1.1/1.2/1.3, offline 12.5% (7-day cap in trial), machine prices 600/420/600, pity 20/60 and 10/20/60, duplicate → Stardust ladder, Style machine duplicate = *keep* (an assumption).
2. **Progression rules** (BL-0017): plot = any 3×3 block of placed tiles (greedy, no theme/adjacency rule), 3 awake spots per plot, starter 1 spot (a completed plot supports 3, bought one at a time), spot prices 60…710, Demo vs Early Access ceilings (18 tiles/4 awake vs 36/12), legacy tier → spots conversion (trial keeps the larger of the two; over-capacity friends stay awake).
3. **Reward art** in the trial pools is labelled `TRIAL-FIXTURE` — approve or replace it before any machine is enabled in the shipping runtime (BL-0015/0021).
4. **Journal/visit wording, thresholds, cooldowns** (BL-0023) and whether first-new-variant protection / more ticket sources should exist.
5. **Personality, friendship, celebration and visit wording** (BL-0032): agent-written candidates for all seven body forms, built on the established identities; plus celebration prices (BL-0030) and whether over-capacity friends should keep earning (BL-0029).
6. **Display mesh of the heavy forest trees** (1.48M triangles, ADR 0030): a reversible 120k display candidate exists, default off, with A/B evidence (ADR 0048). Whether to enable it is an art-fidelity call.
7. **Release**: signing certificate, package naming (BL-0019/0025), accessibility acceptance, full hardware matrix. The local exe is unsigned.

## 4. Honest limits

- Verified on one machine (iGPU, 1080p, DPR 1); no multi-hour soak; no screen-reader/axe sweep of the new panels.
- Independent read-only review of the Continuation 17 diff found no blocker; its should-fix items (celebration effect after commit, no extra Stardust on kept looks, owned-look exchange refused) are fixed and regression-tested. Earlier slices were reviewed in continuation 10 (gacha) and by self-review.
- Accessibility this round was a partial pass (aria labels, contrast of the new text); no axe/screen-reader sweep. Soak is 4 minutes with 12 friends (59.98 fps mean, heap flat), not multi-hour; the full benchmark matrix was not rerun.
- Trial values are candidates. The shipping runtime is deliberately unchanged.
