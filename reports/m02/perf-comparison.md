# Desktop performance: Milestone 01 vs Milestone 02

**What this file is.** Every number here comes from the raw runs next to it (`reports/m02/ab/`), measured on the real
desktop window. The conclusion in one line: **this branch costs the GPU 29 to 59 % less than Milestone 01 in the active
phase, the CPU 8 to 19 % less (level in one cell), draws 62 to 64 % fewer triangles, and uses the same memory.** The rest
of the file says how that was measured, what did not hold up, and what is still over budget.

## How it was measured (ADR 0019)

The desktop self-test of the Milestone 01 head (`14431e2`, with the same measurement instrumentation added: GPU timer and
p95/worst frame) and of this branch, run **alternately** on one machine in the same minutes, the Studio tabs parked on a
static page, window 460 x 430, GPU timer on, 15 s sets (2.5 s settle + 5 s sampled). Each cell is the **median of three
runs** of that side. Two sets were taken:

- **Set 1** (`fin-m01-r*.json`, `fin-m02-r*.json`): Milestone 01 and this branch, M01 M02 M01 M02 M01 M02, the full
  protocol (4 tiers x 3 phases).
- **Set 2** (`tri-m01-r*.json`, `tri-nodiet-r*.json`, `tri-final-r*.json`): three builds, the order rotated each round,
  active phase only: Milestone 01, this branch with the geometry diet switched off (a content-only change: tessellation
  off and the Milestone 01 scatter detail), and this branch as shipped. It separates the diet from everything else.

Machine: AMD Ryzen AI 7 350 with Radeon 860M (integrated GPU, `powerPreference: low-power`), 16 logical CPUs, 31 GB,
Windows 11, Electron 45.7 (Chrome 156).

How to read the columns: `GPU ms` is the GPU's own time per frame (timer query); `frame ms` is the wall time of
update + render in the page, which for a GPU-bound frame is mostly waiting; `CPU %` is the sum over the Electron
processes in percent of one core (100 = one core); `triangles` and `draw calls` are `renderer.info` for one frame with
every pass (main, shadow) counted; `memory MB` is the whole process tree's working set.

## In short (active phase, change from Milestone 01 to this branch)

| tier | GPU ms, set 1 | GPU ms, set 2 | CPU %, set 1 | CPU %, set 2 | triangles | draw calls |
|---|---|---|---|---|---|---|
| eco | 1.18 -> 0.62 (-47 %) | 1.12 -> 0.65 (-43 %) | 1.91 -> 1.66 (-13 %) | 1.88 -> 1.68 (-11 %) | 539 k -> 205 k (-62 %) | 174 -> 154 |
| low | 1.98 -> 1.14 (-43 %) | 1.70 -> 1.15 (-33 %) | 2.13 -> 1.73 (-19 %) | 1.69 -> 1.72 (+2 %) | 979 k -> 359 k (-63 %) | 319 -> 304 |
| medium | 1.97 -> 1.24 (-37 %) | 1.84 -> 1.31 (-29 %) | 3.11 -> 2.71 (-13 %) | 3.08 -> 2.83 (-8 %) | 1018 k -> 377 k (-63 %) | 300 -> 284 |
| high | 3.15 -> 1.28 (-59 %) | 1.87 -> 1.25 (-33 %) | 3.30 -> 2.70 (-18 %) | 3.11 -> 2.79 (-10 %) | 1058 k -> 396 k (-63 %) | 301 -> 287 |

## What held up and what did not

- **Held up, in both sets:** lower GPU time at every tier (smaller of the two sets: -43 / -33 / -29 / -33 %), about 63 %
  fewer triangles, fewer draw calls, level memory (476 to 528 MB), JS heap 17 to 29 MB. Over all 12 tier x phase cells
  of set 1: GPU -23 % to -59 % (median -39 %), CPU -4 % to -22 % (median -12 %).
- **CPU is level to lower, not always lower.** The low tier of set 2 is +2 %, inside the 20 to 24 % run spread.
  Wall-clock frame time is level (-16 % to +8 % over set 1; it is limited by the frame-rate cap, not by the work).
- **The diet is not the whole gain.** In set 2, this branch *without* the geometry diet is already 6 to 10 % cheaper on
  the GPU than Milestone 01, although it draws 13 to 17 % more triangles (one baked ground texture instead of a blob mesh
  per prop and 5 to 11 % fewer draw calls are the likely reasons; not isolated). The diet then takes 39 / 28 / 21 / 29 %
  more off the GPU time at eco / low / medium / high.
- **A first finding did not reproduce.** An earlier alternating set (30 s active-only sets, before the diet,
  `reports/m02/ab/before-diet/`) put Milestone 02 at +14 % / +47 % / +60 % GPU time against Milestone 01. The later sets
  measure it at -6 % to -10 % without the diet. In that earlier set both builds ran at about twice the frame time and CPU
  load of the later ones (Milestone 01 at the medium tier: 4.2 to 5.4 ms against 2.2 ms), so it was recorded on a loaded
  machine; that protocol was not repeated, so the cause is a likely one, not a proven one. Nothing in the project rests on it.
- **The worst-frame improvement is real but conditional.** In set 1, Milestone 01 shows a worst GPU sample of 82 to 84 ms
  at the high tier and 10 to 11 ms at the medium tier in all three runs, this branch 2.6 to 3.3 ms. Set 2 (the tier changes
  alone between sets) shows no stall in either build. Entering a tier from a throttled phase is therefore what triggers
  it; it is consistent with a first-use shader compile, which this branch does ahead of time (`prewarm()`, ADR 0018), but it
  was not isolated.
- **Absolute numbers do not transfer between sessions.** The same Milestone 01 build measured 3.6 ms GPU at the medium
  tier in the first set and 1.8 to 2.0 ms in the later two. Compare only alternating runs of one set.

## Budgets (`standards.performance.budgets`, written in Milestone 01 before anything was measured; not moved)

| budget | limit | this branch | verdict |
|---|---|---|---|
| idle CPU | 4 % of one core | 0.98 to 1.88 % (set 1, idle phase) | met |
| JS heap | 140 MB | 17 to 29 MB | met |
| creature triangles | 14 000 | about 7 000 | met |
| scene triangles (all passes) | 220 000 | 205 k at eco, 359 to 396 k at low to high | **met only at eco** |
| draw calls | 260 | 154 at eco, 284 to 304 elsewhere | **met only at eco** |
| memory (process tree) | 450 MB | 476 to 528 MB (Milestone 01: 477 to 524 MB) | **not met** |

ADR 0020, "Not decided here": a human should decide whether to re-baseline per pass or to budget GPU milliseconds.

## Set 1: all metrics, per phase and tier (`tools/perf-compare.ts`)

**Milestone 01** (3 runs) → **Milestone 02** (3 runs); the median of the runs on each side; Δ = change from Milestone 01 to Milestone 02.

#### active

| tier | fps | frame ms | p95 ms | worst ms | GPU ms | GPU worst ms | render ms | sim ms | draw calls | triangles (k) | CPU % (1 core) | memory MB | JS heap MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| eco | 30.0 → 30.0 (+0%) | 2.19 → 2.06 (−6%) | 2.62 → 2.58 (−2%) | 3.7 → 3.8 (+3%) | 1.18 → 0.62 (−47%) | 2.0 → 1.0 (−52%) | 1.67 → 1.61 (−4%) | 0.52 → 0.45 (−13%) | 174 → 154 (−12%) | 539 → 205 (−62%) | 1.91 → 1.66 (−13%) | 509 → 506 (−1%) | 31.4 → 27.7 (−12%) |
| low | 30.0 → 30.0 (+0%) | 2.57 → 2.45 (−5%) | 3.08 → 3.16 (+3%) | 4.8 → 3.7 (−23%) | 1.98 → 1.14 (−43%) | 3.0 → 1.6 (−46%) | 2.14 → 2.01 (−6%) | 0.43 → 0.44 (+2%) | 319 → 304 (−5%) | 979 → 359 (−63%) | 2.13 → 1.73 (−19%) | 489 → 486 (−1%) | 31.7 → 27.8 (−12%) |
| medium | 60.0 → 60.0 (+0%) | 2.10 → 2.17 (+3%) | 3.10 → 2.86 (−8%) | 10.2 → 4.3 (−58%) | 1.97 → 1.24 (−37%) | 9.8 → 2.6 (−73%) | 1.77 → 1.78 (+1%) | 0.34 → 0.38 (+12%) | 300 → 284 (−5%) | 1018 → 377 (−63%) | 3.11 → 2.71 (−13%) | 524 → 528 (+1%) | 19.6 → 16.7 (−15%) |
| high | 59.2 → 60.0 (+1%) | 2.54 → 2.14 (−16%) | 3.32 → 2.90 (−13%) | 84.3 → 3.6 (−96%) | 3.15 → 1.28 (−59%) | 83.9 → 2.6 (−97%) | 2.16 → 1.78 (−18%) | 0.36 → 0.36 (+0%) | 301 → 287 (−5%) | 1058 → 396 (−63%) | 3.30 → 2.70 (−18%) | 520 → 508 (−2%) | 21.6 → 18.9 (−12%) |

#### idle

| tier | fps | frame ms | p95 ms | worst ms | GPU ms | GPU worst ms | render ms | sim ms | draw calls | triangles (k) | CPU % (1 core) | memory MB | JS heap MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| eco | 15.0 → 15.0 (+0%) | 2.14 → 2.20 (+3%) | 2.56 → 2.78 (+9%) | 2.7 → 3.8 (+41%) | 1.17 → 0.72 (−38%) | 1.8 → 1.0 (−43%) | 1.69 → 1.65 (−2%) | 0.47 → 0.53 (+13%) | 175 → 157 (−10%) | 538 → 206 (−62%) | 1.08 → 0.98 (−9%) | 503 → 500 (−1%) | 31.1 → 27.4 (−12%) |
| low | 20.0 → 20.0 (+0%) | 2.43 → 2.47 (+2%) | 3.04 → 3.14 (+3%) | 3.3 → 3.6 (+9%) | 1.97 → 1.16 (−41%) | 2.7 → 1.5 (−45%) | 2.05 → 2.03 (−1%) | 0.38 → 0.43 (+13%) | 318 → 303 (−5%) | 978 → 358 (−63%) | 1.43 → 1.26 (−12%) | 491 → 487 (−1%) | 31.5 → 29.0 (−8%) |
| medium | 30.0 → 30.0 (+0%) | 2.43 → 2.48 (+2%) | 2.98 → 3.00 (+1%) | 4.4 → 3.3 (−25%) | 2.77 → 1.94 (−30%) | 4.6 → 2.8 (−39%) | 2.07 → 2.04 (−1%) | 0.36 → 0.42 (+17%) | 300 → 284 (−5%) | 1018 → 377 (−63%) | 2.11 → 1.88 (−11%) | 514 → 514 (−0%) | 20.1 → 17.2 (−14%) |
| high | 30.0 → 30.0 (+0%) | 2.23 → 2.28 (+2%) | 2.80 → 2.74 (−2%) | 3.2 → 3.2 (+0%) | 2.70 → 2.07 (−23%) | 3.6 → 2.7 (−26%) | 1.89 → 1.95 (+3%) | 0.34 → 0.34 (+0%) | 301 → 285 (−5%) | 1059 → 395 (−63%) | 1.87 → 1.65 (−12%) | 518 → 509 (−2%) | 19.2 → 19.3 (+1%) |

#### background

| tier | fps | frame ms | p95 ms | worst ms | GPU ms | GPU worst ms | render ms | sim ms | draw calls | triangles (k) | CPU % (1 core) | memory MB | JS heap MB |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| eco | 7.5 → 7.5 (+0%) | 2.27 → 2.12 (−7%) | 2.92 → 2.58 (−12%) | 3.3 → 2.9 (−12%) | 1.22 → 0.70 (−43%) | 1.4 → 0.9 (−36%) | 1.72 → 1.61 (−6%) | 0.54 → 0.50 (−7%) | 187 → 166 (−11%) | 542 → 208 (−62%) | 0.72 → 0.69 (−4%) | 500 → 497 (−1%) | 31.8 → 29.3 (−8%) |
| low | 10.0 → 10.0 (+0%) | 2.34 → 2.53 (+8%) | 2.92 → 3.26 (+12%) | 3.3 → 3.4 (+3%) | 2.08 → 1.26 (−39%) | 2.5 → 1.5 (−39%) | 1.91 → 2.06 (+8%) | 0.44 → 0.47 (+7%) | 306 → 289 (−5%) | 977 → 357 (−63%) | 0.93 → 0.87 (−6%) | 477 → 476 (−0%) | 32.2 → 27.9 (−13%) |
| medium | 15.0 → 15.0 (+0%) | 2.40 → 2.28 (−5%) | 3.10 → 3.06 (−1%) | 4.1 → 3.3 (−20%) | 2.82 → 1.70 (−40%) | 4.1 → 2.8 (−32%) | 2.04 → 1.88 (−8%) | 0.37 → 0.40 (+8%) | 301 → 285 (−5%) | 1019 → 377 (−63%) | 1.24 → 0.97 (−22%) | 503 → 505 (+0%) | 20.7 → 18.7 (−10%) |
| high | 20.0 → 20.0 (+0%) | 2.29 → 2.39 (+4%) | 3.24 → 3.14 (−3%) | 3.8 → 3.7 (−3%) | 2.75 → 1.94 (−29%) | 3.7 → 2.7 (−27%) | 1.91 → 1.99 (+4%) | 0.38 → 0.37 (−3%) | 300 → 284 (−5%) | 1058 → 395 (−63%) | 1.51 → 1.31 (−13%) | 522 → 512 (−2%) | 20.7 → 19.7 (−5%) |

## Set 2: three builds, active phase

Runs per side: m01 3, nodiet 3, final 3. Each cell: Milestone 01 → this branch without the diet (change from M01) → this branch (change from M01).

| active phase | GPU ms | CPU % (1 core) | frame ms | triangles (k) | draw calls |
|---|---|---|---|---|---|
| eco | 1.12 → 1.05 (−6 %) → 0.65 (−43 %) | 1.88 → 1.75 (−7 %) → 1.68 (−11 %) | 2.11 → 2.13 (+1 %) → 2.08 (−1 %) | 539 → 630 (+17 %) → 205 (−62 %) | 174 → 155 (−11 %) → 154 (−12 %) |
| low | 1.70 → 1.60 (−6 %) → 1.15 (−33 %) | 1.69 → 1.73 (+2 %) → 1.72 (+2 %) | 2.37 → 2.44 (+3 %) → 2.50 (+5 %) | 975 → 1106 (+13 %) → 355 (−64 %) | 300 → 285 (−5 %) → 285 (−5 %) |
| medium | 1.84 → 1.66 (−10 %) → 1.31 (−29 %) | 3.08 → 2.76 (−10 %) → 2.83 (−8 %) | 2.18 → 2.20 (+1 %) → 2.21 (+1 %) | 1024 → 1184 (+16 %) → 382 (−63 %) | 322 → 306 (−5 %) → 306 (−5 %) |
| high | 1.87 → 1.75 (−7 %) → 1.25 (−33 %) | 3.11 → 2.81 (−10 %) → 2.79 (−10 %) | 2.14 → 2.16 (+1 %) → 2.17 (+1 %) | 1062 → 1245 (+17 %) → 400 (−62 %) | 319 → 304 (−5 %) → 304 (−5 %) |

**What the diet alone is worth on the desktop window (GPU time, no diet → final):** eco −39 %, low −28 %, medium −21 %, high −29 %.

## The shipped build, one 30 s run per cell (`reports/perf-desktop.json`, `npm run perf:desktop`)

One run per cell, so read it as a single sample, not a comparison:

| tier | phase | fps | frame ms | p95 ms | worst ms | GPU ms | GPU worst ms | CPU % (1 core) | memory MB | JS heap MB | draw calls | triangles (k) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| eco | active | 30.0 | 2.15 | 2.64 | 3.8 | 0.72 | 1.1 | 1.76 | 496 | 27.8 | 155 | 205 |
| eco | idle | 15.0 | 1.95 | 2.69 | 3.6 | 0.58 | 0.9 | 0.91 | 494 | 28.4 | 166 | 208 |
| eco | background | 7.5 | 2.17 | 2.49 | 2.8 | 0.76 | 3.2 | 0.81 | 476 | 16.7 | 165 | 208 |
| low | active | 30.0 | 2.50 | 3.19 | 8.8 | 1.23 | 2.0 | 1.78 | 471 | 16.5 | 289 | 357 |
| low | idle | 20.0 | 2.39 | 3.27 | 4.0 | 1.26 | 2.1 | 1.38 | 468 | 17.2 | 284 | 355 |
| low | background | 10.0 | 2.32 | 2.85 | 3.3 | 1.24 | 1.4 | 0.85 | 462 | 17.4 | 284 | 355 |
| medium | active | 60.0 | 2.09 | 2.76 | 4.5 | 1.37 | 3.3 | 2.75 | 498 | 17.9 | 287 | 377 |
| medium | idle | 30.0 | 2.44 | 3.03 | 4.0 | 2.17 | 2.7 | 1.80 | 502 | 16.1 | 285 | 377 |
| medium | background | 15.0 | 2.25 | 2.79 | 3.4 | 2.20 | 2.7 | 1.09 | 501 | 17.9 | 284 | 376 |
| high | active | 60.0 | 2.15 | 2.78 | 4.7 | 1.50 | 2.7 | 2.86 | 500 | 18.0 | 286 | 396 |
| high | idle | 30.0 | 2.30 | 2.73 | 4.5 | 2.19 | 3.1 | 1.73 | 502 | 18.7 | 285 | 395 |
| high | background | 20.0 | 2.38 | 3.02 | 3.7 | 2.27 | 2.8 | 1.39 | 505 | 18.5 | 304 | 399 |

## Inside one page: the geometry diet (`reports/m02/gpu-diet-ab.json`)

The Studio page, one GPU state, simulation paused, alternating four variants A B C D D C B A, six cycles, 1.5 s warm-up
discarded and 3.5 s sampled per window, medians (the spread of one variant's six samples: 4 % at medium, 9 % at high):

| variant | medium GPU ms | high GPU ms | medium triangles (k) | high triangles (k) |
|---|---|---|---|---|
| Milestone 02 before the diet | 4.56 | 5.94 | 1182 | 2034 |
| tessellation off only | 4.18 | 5.69 | 913 | 1722 |
| scatter detail of Milestone 01 only | 3.71 | 5.20 | 649 | 967 |
| **shipped (both on)** | 3.37 | 4.85 | 379 | 656 |

## Reproduce

```
npm run perf:desktop                       # the shipped build, 30 s per tier and phase, GPU timer on
electron . --selftest=15 --out=run.json    # one set for the comparison; alternate the two builds, three rounds
node tools/perf-compare.ts --a a1.json,a2.json,a3.json --b b1.json,b2.json,b3.json --label-a "Milestone 01" --label-b "Milestone 02"
```

The Milestone 01 build is `git archive 14431e2` with the GPU timer and the p95/worst-frame reporting added; the builds,
the order and the runner scripts are described in ADR 0019.

