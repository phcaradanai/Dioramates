# ADR 0009: Electron desktop shell with live content and adaptive quality

Status: accepted
Date: 2026-12-10

## Context

The deliverable is a playable corner window: adjustable size and position, always on top, click-through where
appropriate, minimal UI, alive when unfocused, low CPU/GPU/memory.

## Decision

- **Electron** hosts a frameless, transparent, always-on-top window (`electron/main.cjs`) that loads the same page the
  browser can (`desktop.html`) running the same `PocketWorld`.
- **Smart click-through:** the window ignores mouse input with forwarding turned on; the page hit-tests the cursor
  against the creature, props, tiles and a non-transparent backdrop and tells the shell when to accept clicks.
- **Live content:** the shell serves the repository's content through a `pb://` protocol and the page hot-reloads when
  files change; invalid content is reported and the last good world keeps running.
- **Adaptive quality:** phases (active, idle, background, hidden) set the frame rate; in auto mode a measured frame
  time steps the quality tier down and up. Hidden windows do not render but keep simulating at a low rate.
- A tray icon and right-click menu hold the settings (size, quality, always on top, show or hide, reset position).
  Size, position, framing and zoom persist.
- `electron . --selftest=N` measures each tier in the real window and writes `reports/perf-desktop.json`.
- `electron . --e2e=hotreload` and `--e2e=clickthrough` drive the real window (a file write like a Studio save;
  synthetic pointer moves over empty desktop and over the diorama) and write `reports/e2e-*.json`. The click-through
  check proves the shell tells the OS the right thing at the right time; the pass-through itself is Electron's.

## Consequences

- A Studio save reaches the running window in well under a second without a restart.
- Windows is the primary target; other platforms need their own click-through and tray checks.
- The Electron dependency is isolated in `electron/`; the page also runs in an ordinary browser for development.
