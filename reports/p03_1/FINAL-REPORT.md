# P03.1 Environmental Visual Quality Recovery: final report (provisional, awaiting human review)

Nothing is approved. Acceptance is at the 460x430 desktop window; evidence is in `reports/p03_1/{A,B,C,D}/`.

| Scene | Status | Evidence |
|---|---|---|
| A grass | Improved. Length-preserving, root-pinned rotation (blade length change 0.0000%), angle clamp 65 deg, damped recovery. | A/fix/length-sweep.json, sheet-before-after-closeup.png, a-native.mp4 |
| B rain | Improved. Real raindrop ripples, splash, prints, puddle visible in heavy rain. | B/before-after-primary-milestones.png, ring-isolate-pond.png |
| C snow | Improved. Progressive cover on ground/props/Curlet, shake release, footprints, grass tip dusting. | C/native/before_after_native.png |
| D leaves | PARTIAL. Content retuned (size, density, settled tone, contact shadow, floaters); measured per class in ROI crops, but airborne petals remain hard to see in 460x430 stills. Needs human review of the d-native-small.mp4 clip. | D/after3/ |
| E | Not re-run natively after the final D retune. |

## Disclosures
- Sakura hero tree (1M-vertex GLB) has no sway data and is static.
- Creature-brush snow release from grass, powder emission position at the live mesh and the airborne no-print frame are unit/code verified, not shown natively.
- Snow on the tree crown is heavy by 30 s; wake behind Curlet is subtle at 460x430 (clearer at 920x860).
- D: all litter in this diorama is petal-kind (the petal trickle is spring-gated); gust bursts were raised. physicalLand gate fails in primary mode, as before.
- Floaters reach 23/48 by the end of a 75 s run (bounded).
- Perf not re-measured (A/B/E regression runs pending); D adds +1 draw call, C +1 (clump), within the +4 budget by construction only.
- `tests/hybridPhysics.test.ts` fails pre-change (see KNOWN-PREEXISTING-FAILURES.md).

## Late additions
- Clean-tree gates on master: typecheck, validate (0 err/31 warn), bible, schemas, format, skills pass. Vitest: only known hybridPhysics failure after the litter test fix (dc18492341).
- E re-run natively (`E/after-primary/`): rain then snow coherent in viewed frames m06 and m12. Perf not re-measured.
