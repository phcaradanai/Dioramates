# Creature runtime QA

## Results

- **Seven-family simulation (~20 s):** 7 distinct species; each agent moved; all sampled positions finite. No pairwise collider overlap (0/1,617 samples; minimum clearance 1.12 cm). Support delta ranged −0.042 cm to +8.04 cm, so the ≤5 cm support requirement **fails** (maximum observed floating exceeds tolerance). One console resource error: favicon 404; no pageerrors reported.
- **Stress (12 agents, ~30 s):** rAF deltas p50 16.7 ms / p95 16.9 ms; 479 draw calls; 3,538,990 triangles; JS heap 117,247,107 bytes. 9 overlaps in 7,590 sampled pairs (minimum clearance −20.09 cm).
- **Default roster (one saved Curlet, ~30 s):** p50 16.7 ms / p95 17.1 ms; 218 draw calls; 3,360,416 triangles; heap 112,297,496 bytes. Stress relative to this run: +119.7% draw calls, +5.3% triangles, +4.4% heap; p50 unchanged, p95 0.2 ms lower. These are observed rAF/render-info/heap snapshots, not GPU timing.
- **Save compatibility:** v1 Curlet fixture upgraded to v3 with the same single Curlet roster. Unknown species loaded as runtime Curlet fallback without errors.
- **Pointer interactions:** real mouse click produced reaction/poke for 6/7 species. Cinderpuff emitted `call` and no observed state change. One synthetic PointerEvent retry was invalid (`NotFoundError: setPointerCapture: No active pointer`) and is not counted as a pass.

## Acceptance criteria

| Criterion | Result |
|---|---|
| Seven distinct species, all moving, finite positions | PASS |
| No console errors/pageerrors | FAIL — favicon 404 console error in seven-family run; no pageerrors reported |
| Feet within 5 cm of support | FAIL — maximum +8.04 cm |
| No overlapping colliders in seven-family run | PASS — 0 / 1,617 sampled pairs |
| 12-agent stress and default roster metrics collected | PASS — metrics above; stress overlaps noted |
| Old-format Curlet save unchanged | PASS |
| Unknown species fallback without crash | PASS |
| Every species reacts via real pointer path | FAIL — 6/7; Cinderpuff did not react; retry invalid |

## Commands and artifacts

- `node tools/e2e-collection-library.mjs --url http://127.0.0.1:5191 --artifacts reports/creatures/qa/collection-e2e` — exit 0; 12 steps passed.
- `node --input-type=module [inline Playwright runtime QA]` — exit 0; captured the runs and data reported above.
- JSON evidence: `reports/creatures/qa/runtime-qa.json`.
- Opened screenshots: `families-seven.png` (seven-family scene visible), `stress-12.png` (crowded 12-agent scene), `default-roster.png` (Curlet scene), `pointer-interactions.png` and `cinderpuff-pointer-retry.png` (scene rendered; retry does not validate a pointer interaction).
- Other screenshots and E2E artifacts: `reports/creatures/qa/collection-e2e/`.
