# P03 native performance A/B (medium, active, 3s per run)

Window: [460,430] | canvas [460,430] | tier medium | GPU ANGLE (AMD, AMD Radeon(TM) 860M Graphics (0x00001114) Direct3D11 vs_5_0 ps_5_0, D3D11)

Baseline app: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\archived-p02-code` (archived P02 dist; code digest under apps.baseline)
Integrated app: `C:\Users\phcar\Projects\performance-idle\Dioramates\reports\tmp\p03\native\apps\archived-p02-code`
Started 2026-12-12T09:29:54.878Z → 2026-12-12T09:30:39.472Z

> One sustained run per weather per build, alternating order. Baseline code reads the same shared current content snapshot; the committed P02 content cannot boot (missing scale export), so this is a paired code A/B on shared content.

| Weather | Build | fps | frame ms | p95 ms | GPU ms | CPU % | draw calls | triangles | heap MB | process MB |
|---|---|---|---|---|---|---|---|---|---|---|
| clear | baseline | 59.8 | 2.59 | 3.03 | 5.40 | 2.93 | 199.7 | 3,289,287 | 78.8 | 1829 |
| clear | integrated | 59.8 | 2.62 | 3.07 | 5.42 | 2.97 | 201.0 | 3,289,433 | 79.5 | 1831 |
| snow | baseline | 59.8 | 2.86 | 3.33 | 5.49 | 3.01 | 195.0 | 3,322,162 | 79.0 | 1835 |
| snow | integrated | 59.8 | 2.76 | 3.17 | 5.49 | 2.91 | 193.0 | 3,320,426 | 79.1 | 1834 |

## Integrated − baseline

| Weather | Δ frame ms | Δ GPU ms | Δ CPU pp | Δ draw calls | Δ triangles | Δ heap MB | Δ process MB | Δ fps |
|---|---|---|---|---|---|---|---|---|
| clear | 0.03 | 0.02 | 0.04 | 1.3 | 145 | 0.7 | 2 | -0.03 |
| snow | -0.10 | 0.00 | -0.10 | -2.0 | -1,736 | 0.2 | -0 | 0.00 |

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
