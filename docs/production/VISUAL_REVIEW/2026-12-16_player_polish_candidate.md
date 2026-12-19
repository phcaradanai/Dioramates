# Visual Review — R00 Baseline and R07 Player Polish Candidate

Date: 2026-12-16 · Prepared by: lead orchestrator with independent read-only UX review · Status: **candidate pending Human visual/art approval** (agents do not approve).

## 1. What to review

- Baseline actual game (before edits): [reports/production/r00-baseline/visual/](../../reports/production/r00-baseline/visual/), run details [visual-run.json](../../reports/production/r00-baseline/visual-run.json).
- Current candidate after first polish slice: [reports/production/r07-player-polish/visual/](../../reports/production/r07-player-polish/visual/), metrics/checks [ui-evidence.json](../../reports/production/r07-player-polish/ui-evidence.json).
- Save recovery states: [reports/production/r01-save-guardian/visual/](../../reports/production/r01-save-guardian/visual/).

All screenshots are real Electron 45.7.0 runtime captures of built dist/ at 460×430 unless named 340×320, 260×240 or 640×600; isolated temp profile, no real player data. PNGs are transparent RGBA; black regions in previews are transparency, not black game background. On a real Windows desktop the cream surfaces sit over wallpaper/windows and have high contrast.

## 2. Baseline issues found (actual captures)

1. P1 dock text had no backing surface; internal “candidate preview · not yet approved” badge overlapped Habitat/Settings controls at bottom-right.
2. P1 white-on-pastel CTA/select chips and rarity chips failed readability contrast; muted details and disabled prices were faint.
3. P1 corrupt save showed ordinary fresh onboarding with no visible warning (also data-loss bug, fixed under R01).
4. P2 Settings sheet covered the dew pill at 460, clipped at smaller sizes, and was a dense wall of technical copy; default sheets content-box overflowed at 340/260.
5. P2 hatch reveal showed internal code CIN-006 under the creature's name and decorative shine washed the card.
6. P2 hidden toast remained pointer-interactive; dialogs/focus/pill semantics weak.
7. P2 fresh forest scene is dominated by a large pink flowering owner tree, with the small creature low in the composition. This is existing registered provisional art, not a defect in CSS, and was not changed by agents; owner visual/art review is requested (BL-0021).

## 3. Changes visible in the candidate

- Dock now rests on a solid cream rounded surface with shadow; all five labels readable at 460/340/260. Internal preview badge removed from player HUD; content-channel state remains in tray/Studio. Error badge moved top-right.
- Dark teal primary CTA/selected chips with white text; dark ink rarity chips on tinted cream with border; darker coral badges, muted text, tan shortage hints, success/disabled/focus colors. Screen-wide focus outline dark navy.
- Notification count badge moved to top rim of its dock tab, not covering label; text-range overlap measured false.
- Hatch card now uses friendly native family label (e.g. “Blue Lagoon · first of its look” instead of “CIN-006…”), lower-opacity shine; reveal still says “Say hello”, next naming card now titled “Name your new friend” to avoid double greeting.
- Settings sheet titled “Settings”, starts below dew pill at 460/340/260, uses more height at 640×600, thin scrollbar without native arrows; primary controls readable.
- Panel feedback (purchase/restore/etc.) renders as inline sticky full-width bar at top of open sheet instead of floating over sheet/pill/dock; proven at 340×320 via Restore Defaults capture 16b.
- Onboarding card at 260×240 sits between pill and dock; text wraps with balance; compact dock uses slightly smaller padding/font but stays legible.
- Rebrand: window/tray/HTML titles, Studio brand, dock aria-label and version line now Dioramates. Packaging executable/productName still legacy Pocket Biomes (open BL-0019).

## 4. Reviewer verdict and remaining visual debt

Final independent UX reviewer verdict after all fixes: **18/18 checks pass, 0 console/page errors; no blockers remain from the UX/UI audit; earlier compact/rim-badge issues resolved in every affected state; no remaining P1 visual blocker.** It characterized Settings density and minor native-scrollbar corner wedges as non-blocking product debt; it did not grant Human art/visual approval. Settings at 260 still shows only title/intro above fold; at 460 deeper controls need scroll. Still open:
- Settings at 460 shows preset/quality first; deeper background/unfocused/Adaptive/status/Restore/Window & sound controls require scrolling; at 260 only title+intro visible before scroll. Needs progressive disclosure/tabs/tooltips (BL-0018).
- Shop repeats long odds line per row and shows “N more” beside a disabled price; Habitat repeats generic Meadow rows and exposes slot ids; reveal/onboarding copy and some secondary hierarchy remain legacy—tracked BL-0018.
- Touch targets improved to ~28–32 px but below 44 px comfortable goal; full WCAG/axe/blind review not yet done (BL-0018).
- Art/framing, creature prominence, materials, tree/habitat composition and UI look remain **provisional pending owner visual approval** (BL-0021). No new art, body forms, themes, outfits, or altered approved snapshots were produced.

## 5. Human review checklist

- [ ] Accept R00 baseline as accurate? (or note factual corrections)
- [ ] Review current candidate captures in normal desktop window at 460×430 and compact sizes.
- [ ] Decide whether UI polish direction is acceptable; identify any visual changes needed before next polish pass.
- [ ] Art decision remains separate: all seven habitat scenes/framing provisional; 8 Grubbin variants await explicit approval; do not treat technical integration as art approval.
- [ ] Balance/R04/R05 product decisions remain separate (BL-0014..0017, BL-0021).
