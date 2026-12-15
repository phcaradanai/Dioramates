# Baseline vs final primary comparisons (non-paired)

These images put the genuine archived P02 build (left) beside the final P03 build (right) at the same fixed 460x430 camera anchors and primary milestone labels. They are **not a same-session paired A/B**: the two sides have different app/build and content digests, and the P02 app runs its own P02 content. Visual matching only; no approval.

B primary labels `dry-15s` / `dry-75s` are nominal fixed-anchor names, not measured offsets. Actual offsets (from `rain-stop`) are recorded below.

## Actual elapsed aliases measured from raw milestone t

- baseline-primary: rain-stop at 56.04s; dry-15s label at 90.02s = +33.98s actual; dry-75s label at 130.09s = +74.05s actual (label is nominal anchor name, not the elapsed offset).
- primary: rain-stop at 56.06s; dry-15s label at 90.08s = +34.02s actual; dry-75s label at 130.06s = +74.00s actual (label is nominal anchor name, not the elapsed offset).
- causal D: last captured milestone t=35.02s (accumulation); run sample window ends ~79.72s but the MP4 duration is 00:01:12.73; clip time is approximate, raw milestone t is authoritative (main note).
- causal A-fixed: walk-start milestone t=11.29s (agent speed 0.4538, grounded, activity wander); walkEnd t=14.136s; walkExitHold t=16.23s = +2.09s after clearance; clip 00:00:15.37 (last raw image at 16.2s; clip time approximate). The internal `report.walkStart.t` field (12.899) is a sample label, not the screenshot milestone; the milestone `t` is authoritative.
- causal B-adaptive: contact t=46.83s; stop t=50.86s (contact +4.03s); dry-15 t=65.94 = +15.08s after stop, water 0.1033; dry-45 t=95.97 = +45.11s, water 0.0224; dry-75 t=125.98 = +75.12s, water 0.0070; clip 00:01:56.60 approximate. Stop water 0.1546 -> dry-75 0.0070, monotonic.

Final adaptive causal B is the authoritative contact/drain run; it measured contact while heavy rain, then stop +4.03 s and drain 15/45/75 s with monotonic water decrease. Its raw generic gateSummary still fails because the legacy gate looks for the label `creature-water-contact` and fields `rainStopWater`/`dryWater`; the raw fields and the derived acceptance (`causal/B-adaptive/acceptance-derived.json`) show the actual order. The earlier fixed-timeline causal B (130 s total) did not dry because rain-stop left only ~35 s; it is retained, not deleted.

## Contact sheets

| Scenario | Left (archived P02) | Right (final P03) |
|---|---|---|
| A | `baseline-primary/A/contact-sheet.png` | `primary/A/contact-sheet.png` |
| B | `baseline-primary/B/contact-sheet.png` | `primary/B/contact-sheet.png` |
| C | `baseline-primary/C/contact-sheet.png` | `primary/C/contact-sheet.png` |
| D | `baseline-primary/D/contact-sheet.png` | `primary/D/contact-sheet.png` |
| E | `baseline-primary/E/contact-sheet.png` | `primary/E/contact-sheet.png` |

Side-by-side PNGs: `primary-A.png` ... `primary-E.png` in this directory. All images were opened or mechanically checked; visual judgement remains provisional.
