# V02 — Premium Cozy Toybox UI + V02.1 layout correction (candidate)

Branch `feat/v02-toybox` from `main` `fe2b73f2` (recovery ref `refs/recovery/20261217/pre-v02`). Backlog BL-0040 (toybox
design system) and BL-0041 (flat layered layout, fixed window presets). **Candidate only: Product Owner visual approval
pending. No approvals recorded, no balance or content activated, no commerce, no public push.**

## What changed for the player

- One design language over the existing UI: warm ivory surfaces, per-screen accents, illustrated icon sprite (no emoji),
  HUD with one visible dew/Stardust/ticket balance, dock with Home, Eggs, Wishes, Collection, Habitat, Journal, Shop and
  Settings, illustrated camera rail.
- Fixed window sizes: Mini 480×460, Standard 640×600 (default), Max 960×720. Switch from the HUD window control, Settings →
  Window, the tray menu or Ctrl + mouse wheel. The choice is saved, the window stays inside the monitor work area, and a
  size that does not fit steps down with a message. Free resizing is gone (superseded by the Product Owner).
- Three layouts: Mini and Standard show the screen as a tray above the dock and left of the camera rail; Max shows a side
  panel and slides the world into the free space. The camera keeps its zoom, pan and follow across size changes.
- Flat screens on a 4/8/12/16/24/32 spacing scale: one surface per screen, cards only for collectible things, headings and
  dividers instead of boxes, compact "Trial" tag instead of a banner, Journal as one scrapbook page.

## Evidence (real Electron 45.7.0 on Windows, built `dist/`)

| Set | Result |
|---|---|
| `reports/production/v02-layout/after/` | 39 screenshots, 48/48 checks, 0 renderer errors (`tools/evidence/v02-layout-capture.mjs`) |
| `reports/production/v01-visual/{v02-before,v02-after}/` | 28 + 28 screenshots of the first V02 pass, 0 errors |
| `npm run check` | see the integration record for the final numbers |

Before/after: `v01-visual/v02-before/*` is the V01 look; `v02-layout/after/*` is the corrected layout at each preset.

## Known limits

- Only one display (1920×1152 work area, 100 % scale) was available: other DPI scales and a physical second monitor were
  not exercised in the real runtime (placement logic is unit-tested).
- `ui.css` (V01) still sits under `toybox.css`; a cleanup can fold them.
- No webfont (downloading one needs the owner's permission); multi-draw not added (no approved API or pricing).
- Icons are agent-drawn provisional art.
