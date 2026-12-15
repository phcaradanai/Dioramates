# P03 native performance A/B (medium, active, 30s per run)

Window: [460,430] | canvas [460,430] | tier medium | GPU ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)

Baseline app: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\archived-comparison` (genuine archived P02 app+content; full app/content digests under apps.baseline)
Integrated app: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\final`
Started 2026-12-12T11:45:41.632Z → 2026-12-12T12:00:49.090Z

> Three alternating pairs per weather; the starting build flips on successive pairs; summary is the median of the three. **Predecessor vs candidate**: baseline is the genuine archived P02 app+content; integrated is the current P03 app+content. Distinct app/content digests and versions under `apps`; matched layout, 460x430 viewport, medium/active runtime and alternating procedure. P02 content is launched only inside its archived app, never against current code, and no standards are synthesized. This is not a code-only A/B and not a same-commit pair.

## Median of pairs

| Weather | Build | fps | frame ms | p95 ms | GPU ms | CPU % | draw calls | triangles | heap MB | process MB |
|---|---|---|---|---|---|---|---|---|---|---|
| clear | baseline | 58.4 | 4.30 | 6.27 | 9.95 | 4.45 | 200.9 | 3,289,656 | 79.2 | 1738 |
| clear | integrated | 57.9 | 5.06 | 7.99 | 10.06 | 4.93 | 202.8 | 3,282,027 | 80.4 | 1762 |
| rain | baseline | 57.7 | 4.84 | 7.18 | 10.02 | 4.59 | 193.9 | 3,295,455 | 79.7 | 1743 |
| rain | integrated | 58.0 | 5.25 | 7.90 | 10.04 | 5.04 | 196.8 | 3,287,912 | 80.8 | 1765 |
| snow | baseline | 57.7 | 4.87 | 7.29 | 10.04 | 4.61 | 192.2 | 3,320,626 | 79.9 | 1740 |
| snow | integrated | 57.7 | 5.30 | 7.87 | 10.03 | 4.96 | 194.7 | 3,305,199 | 81.0 | 1765 |
| autumn | baseline | 57.0 | 5.28 | 7.32 | 10.05 | 4.82 | 202.4 | 3,290,647 | 79.2 | 1743 |
| autumn | integrated | 57.9 | 5.15 | 7.70 | 10.06 | 4.99 | 203.2 | 3,282,094 | 79.7 | 1760 |

## Integrated − baseline (median)

| Weather | Δ frame ms | Δ GPU ms | Δ CPU pp | Δ draw calls | Δ triangles | Δ heap MB | Δ process MB | Δ fps |
|---|---|---|---|---|---|---|---|---|
| clear | 0.76 | 0.10 | 0.48 | 1.9 | -7,630 | 1.2 | 24 | -0.46 |
| rain | 0.41 | 0.03 | 0.45 | 3.0 | -7,542 | 1.1 | 22 | 0.21 |
| snow | 0.43 | -0.01 | 0.35 | 2.5 | -15,428 | 1.1 | 25 | 0.03 |
| autumn | -0.13 | 0.01 | 0.17 | 0.7 | -8,553 | 0.6 | 17 | 0.91 |

## Per-pair retention

Every pair is kept; the alternating start order is recorded per pair.

| Weather | Pair | Order | baseline frame ms | integrated frame ms | Δ frame ms | baseline GPU ms | integrated GPU ms | Δ GPU ms |
|---|---|---|---|---|---|---|---|---|
| clear | 1 | baseline → integrated | 4.30 | 5.16 | 0.86 | 9.95 | 10.09 | 0.14 |
| clear | 2 | integrated → baseline | 4.65 | 5.06 | 0.41 | 10.06 | 10.06 | -0.00 |
| clear | 3 | baseline → integrated | 4.15 | 4.86 | 0.71 | 9.95 | 10.04 | 0.09 |
| rain | 1 | baseline → integrated | 4.97 | 5.25 | 0.28 | 10.08 | 10.06 | -0.02 |
| rain | 2 | integrated → baseline | 4.84 | 5.32 | 0.48 | 10.02 | 10.04 | 0.03 |
| rain | 3 | baseline → integrated | 4.63 | 5.13 | 0.50 | 9.95 | 10.00 | 0.06 |
| snow | 1 | baseline → integrated | 4.18 | 5.30 | 1.12 | 9.86 | 10.03 | 0.17 |
| snow | 2 | integrated → baseline | 4.87 | 5.30 | 0.43 | 10.04 | 10.02 | -0.03 |
| snow | 3 | baseline → integrated | 4.95 | 5.46 | 0.51 | 10.09 | 10.17 | 0.08 |
| autumn | 1 | baseline → integrated | 5.36 | 5.17 | -0.19 | 10.12 | 10.00 | -0.12 |
| autumn | 2 | integrated → baseline | 5.28 | 4.96 | -0.32 | 10.02 | 10.08 | 0.06 |
| autumn | 3 | baseline → integrated | 5.18 | 5.15 | -0.03 | 10.05 | 10.06 | 0.01 |

## Run manifest

| Run | Pair | Build | Weather | Exit | frame ms | GPU ms | draw calls | log |
|---|---|---|---|---|---|---|---|---|
| 00-p0-baseline-clear | 1 | baseline | clear | 0 | 4.30 | 9.95 | 201.1 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\00-p0-baseline-clear.log` |
| 01-p0-integrated-clear | 1 | integrated | clear | 0 | 5.16 | 10.09 | 204.0 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\01-p0-integrated-clear.log` |
| 02-p1-integrated-clear | 2 | integrated | clear | 0 | 5.06 | 10.06 | 202.6 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\02-p1-integrated-clear.log` |
| 03-p1-baseline-clear | 2 | baseline | clear | 0 | 4.65 | 10.06 | 200.9 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\03-p1-baseline-clear.log` |
| 04-p2-baseline-clear | 3 | baseline | clear | 0 | 4.15 | 9.95 | 200.8 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\04-p2-baseline-clear.log` |
| 05-p2-integrated-clear | 3 | integrated | clear | 0 | 4.86 | 10.04 | 202.8 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\05-p2-integrated-clear.log` |
| 06-p0-baseline-rain | 1 | baseline | rain | 0 | 4.97 | 10.08 | 193.9 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\06-p0-baseline-rain.log` |
| 07-p0-integrated-rain | 1 | integrated | rain | 0 | 5.25 | 10.06 | 197.4 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\07-p0-integrated-rain.log` |
| 08-p1-integrated-rain | 2 | integrated | rain | 0 | 5.32 | 10.04 | 196.8 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\08-p1-integrated-rain.log` |
| 09-p1-baseline-rain | 2 | baseline | rain | 0 | 4.84 | 10.02 | 193.6 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\09-p1-baseline-rain.log` |
| 10-p2-baseline-rain | 3 | baseline | rain | 0 | 4.63 | 9.95 | 194.3 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\10-p2-baseline-rain.log` |
| 11-p2-integrated-rain | 3 | integrated | rain | 0 | 5.13 | 10.00 | 196.8 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\11-p2-integrated-rain.log` |
| 12-p0-baseline-snow | 1 | baseline | snow | 0 | 4.18 | 9.86 | 192.2 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\12-p0-baseline-snow.log` |
| 13-p0-integrated-snow | 1 | integrated | snow | 0 | 5.30 | 10.03 | 195.3 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\13-p0-integrated-snow.log` |
| 14-p1-integrated-snow | 2 | integrated | snow | 0 | 5.30 | 10.02 | 194.7 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\14-p1-integrated-snow.log` |
| 15-p1-baseline-snow | 2 | baseline | snow | 0 | 4.87 | 10.04 | 192.0 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\15-p1-baseline-snow.log` |
| 16-p2-baseline-snow | 3 | baseline | snow | 0 | 4.95 | 10.09 | 192.2 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\16-p2-baseline-snow.log` |
| 17-p2-integrated-snow | 3 | integrated | snow | 0 | 5.46 | 10.17 | 194.3 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\17-p2-integrated-snow.log` |
| 18-p0-baseline-autumn | 1 | baseline | autumn | 0 | 5.36 | 10.12 | 202.4 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\18-p0-baseline-autumn.log` |
| 19-p0-integrated-autumn | 1 | integrated | autumn | 0 | 5.17 | 10.00 | 203.8 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\19-p0-integrated-autumn.log` |
| 20-p1-integrated-autumn | 2 | integrated | autumn | 0 | 4.96 | 10.08 | 203.2 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\20-p1-integrated-autumn.log` |
| 21-p1-baseline-autumn | 2 | baseline | autumn | 0 | 5.28 | 10.02 | 202.4 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\21-p1-baseline-autumn.log` |
| 22-p2-baseline-autumn | 3 | baseline | autumn | 0 | 5.18 | 10.05 | 202.6 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\22-p2-baseline-autumn.log` |
| 23-p2-integrated-autumn | 3 | integrated | autumn | 0 | 5.15 | 10.06 | 203.0 | `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\p03\final\perf\logs\23-p2-integrated-autumn.log` |

## Viewport verification

```json
{
 "baseline": {
  "canvas": [
   460,
   430
  ],
  "css": [
   460,
   430
  ],
  "outer": [
   460,
   430
  ],
  "inner": [
   460,
   430
  ],
  "screen": [
   1920,
   1152
  ],
  "devicePixelRatio": 1,
  "tier": "medium",
  "gpu": "ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "content": {
   "width": 460,
   "height": 430,
   "minSize": [
    260,
    240
   ],
   "maxSize": [
    1400,
    1200
   ],
   "corner": "bottom-right",
   "margin": 18,
   "alwaysOnTop": true,
   "clickThrough": "smart",
   "showInTaskbar": false
  },
  "desktopConfig": {
   "width": 460,
   "height": 430
  }
 },
 "integrated": {
  "canvas": [
   460,
   430
  ],
  "css": [
   460,
   430
  ],
  "outer": [
   460,
   430
  ],
  "inner": [
   460,
   430
  ],
  "screen": [
   1920,
   1152
  ],
  "devicePixelRatio": 1,
  "tier": "medium",
  "gpu": "ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "content": {
   "width": 460,
   "height": 430,
   "minSize": [
    260,
    240
   ],
   "maxSize": [
    1400,
    1200
   ],
   "corner": "bottom-right",
   "margin": 18,
   "alwaysOnTop": true,
   "clickThrough": "smart",
   "showInTaskbar": false
  },
  "desktopConfig": {
   "width": 460,
   "height": 430
  }
 }
}
```

## Errors

none
