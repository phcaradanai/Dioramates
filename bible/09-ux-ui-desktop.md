# 09 · UX/UI and Desktop

Two surfaces share one world: the **desktop corner window** that players live with, and the **Studio** that
builders use. They run the same `PocketWorld` from the same content (ADR 0001).

## The desktop window

A small, transparent, frameless window that sits in a corner of the screen and keeps the diorama alive.

**Principles**

- **Present, not pushy.** Always on top by default but never focus-stealing; hidden from the taskbar; a tray icon
  holds the menu. It should be easy to forget it is there and nice to notice it.
- **Click-through where it should be.** In *smart* mode the window ignores the mouse except where something is
  under the cursor (the creature, a prop, a tile, or a non-transparent backdrop), so the desktop behind the empty
  corners stays usable. *Always* and *never* are available for the extremes.
- **Minimal UI.** A small points readout that appears when you interact and fades away on its own. No panels, no
  buttons in the window; settings live in the tray / right-click menu.
- **Gentle input.** Hover shows what you can touch; click pokes the creature or shakes a tree and calls the
  creature over; drag moves the window; wheel zooms within a range; Ctrl + wheel resizes the window; double-click
  cycles the camera framing; right-click opens the menu. Size, position, framing and zoom persist between runs.
- **Keeps living.** When unfocused, idle or minimised the world keeps simulating, at a lower rate; it never pauses
  into a frozen scene and never stutters on return.

<!-- bible:begin desktop-window -->
> Generated from `content/desktop.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `window.width` | 460 |  |
| `window.height` | 430 |  |
| `window.minSize` | [260, 240] |  |
| `window.maxSize` | [1400, 1200] |  |
| `window.corner` | bottom-right |  |
| `window.margin` | 18 |  |
| `window.alwaysOnTop` | true |  |
| `window.clickThrough` | smart |  |
| `window.showInTaskbar` | false |  |
| `camera.framing` | diorama |  |
| `camera.zoom` | 1 |  |
| `camera.zoomRange` | [0.6, 6] |  |
| `camera.revision` | 4 | Raise it when the default camera changes materially (a new scale, say): a framing or zoom the user saved under an older revision is dropped once, so everyone sees the new default |
| `channel` | working |  |
<!-- bible:end desktop-window -->

### Quality and adaptive frame rate

> **Superseded in part by [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md) (owner
> directive, 2026-12-15).** The player-facing **Settings** sheet is now **Graphics & Performance**: players
> choose Eco / Balanced / Beautiful / Performance presets (plus a Custom indicator), independent **Graphics
> quality** (Low / Medium / High), **Focused** and **Unfocused frame limits** (15 / 22 / 30 / 60 FPS),
> **Constant or Adaptive background behaviour**, **Adaptive Graphics** On/Off and **Restore Defaults**, with
> sound, click-through and always-on-top retained below. The player runtime follows real window focus/blur and
> uses the user's `PerformanceSettings`; a visible unfocused window renders at the selected background limit,
> while a hidden/minimized window suspends rendering and continues logical progression on the bounded 2 Hz
> hidden path. See [Graphics & Performance settings](#graphics--performance-settings-owner-directive-2026-12-15)
> below, [chapter 16 → USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](16-world-architecture-camera-performance.md#user-controlled-quality--resource-management)
> and [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md).

**Historical description (legacy adaptive tiers — authoring/selftest only; not the player runtime).** The window
is meant to run all day. Frame rate follows what the player is doing:

- **Active** (recent interaction): the tier's top frame rate.
- **Idle** (a while since interaction): a lower rate.
- **Background** (a long time since interaction): a much lower rate.
- **Hidden** (tray-hidden, minimised, locked screen): no rendering at all; the simulation keeps ticking at a low
  rate so the world is where you left it.

Quality tiers trade pixel ratio, shadows, ambient occlusion, antialiasing and the amount of grass and particles.
In **auto** mode the window measures its own frame time, steps down a tier when it is struggling and back up when
it has headroom. The player can pin a tier from the menu.

<!-- bible:begin quality-tiers -->
> Generated from `content/desktop.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Tier | Label | Pixel ratio | Shadows | AO | Antialias | FPS active / idle / background | Particles / grass scale |
|---|---|---|---|---|---|---|---|
| `eco` | Eco | 1 | no | no | yes | 30 / 15 / 8 | 0.5 / 0.6 |
| `low` | Low | 1 | yes 1024px | no | yes | 30 / 20 / 10 | 0.75 / 0.8 |
| `medium` | Medium | 1.5 | yes 2048px | no | yes | 60 / 30 / 15 | 1 / 1 |
| `high` | High | 2 | yes 2048px | yes | yes | 60 / 40 / 20 | 1 / 1.15 |
<!-- bible:end quality-tiers -->

<!-- bible:begin adaptive-hud -->
> Generated from `content/desktop.json` (provisional, v1). Edit the content (Studio or JSON), never this block; `npm run bible:sync` rewrites it.

| Setting | Value | Meaning |
|---|---|---|
| `adaptive.enabled` | true |  |
| `adaptive.sampleSeconds` | 4 |  |
| `adaptive.downshiftFrameMs` | 14 |  |
| `adaptive.upshiftFrameMs` | 5 |  |
| `adaptive.hiddenSimHz` | 2 |  |
| `adaptive.idleAfterSeconds` | 20 |  |
| `hud.showPoints` | true |  |
| `hud.fadeAfterSeconds` | 6 |  |
<!-- bible:end adaptive-hud -->

### Graphics & Performance settings (owner directive, 2026-12-15)

The desktop **Settings** sheet becomes a **Graphics & Performance** page for normal players. It offers Eco /
Balanced / Beautiful / Performance presets (plus a **Custom** indicator), with independent **Graphics
quality** (Low/Medium/High), **Focused frame limit** (Focused FPS: 15/22/30/60), **Background behaviour**
(Constant/Adaptive), **Unfocused frame limit** (Unfocused FPS: 15/22/30/60) and **Adaptive Graphics**
(On/Off), plus **Restore Defaults** and plain-language impact hints; sound, click-through and always-on-top
remain below. The binding rules, policy tables and architecture are in
[chapter 16 → USER-CONTROLLED QUALITY & RESOURCE MANAGEMENT](16-world-architecture-camera-performance.md#user-controlled-quality--resource-management)
and [ADR 0040](decisions/0040-user-controlled-quality-frame-rate-and-desktop-power.md). Implementation and
real-Electron evidence are recorded (2026-12-15) in
[reports/user-graphics](../reports/user-graphics/USER-GRAPHICS-REPORT.md); art, framing and numerical tuning
remain provisional.

The generated tier table above is the retained legacy `desktop.quality.tiers` authoring list, not the new
player-facing Low/Medium/High budgets in `desktop.graphics`; the supersession note at the top of this section
explains the legacy Auto/60/30/15 **Frame limit** and automatic-tier behaviour it belonged to.

### Live content

The desktop window reads `content/` (or `approved/`, per the `channel` setting) directly from the repository and
**hot-reloads on change**, so a Studio save appears in the running window without a restart. A bad edit never
crashes it: invalid content is reported and the previous world keeps running.

## The Studio

The Studio is a production tool, not a dashboard. Editing workspaces keep the real runtime viewport beside their tools.

**Workspaces:** Bible & References · Scene & Tiles · Collection Library · Objects · Creature · Animation · Behavior · Light &
Environment · Weather & Surfaces · Palette & Materials · Performance · Desktop & Economy · Techniques · Review & Approval · All Data.

**Collection Library** is a read-only Studio workspace, separate from the player's collection. Browse or group
the project inventory, inspect available 3D artwork, and compare assets at normalized or actual scale. Coverage
distinguishes content targets from authored artwork. Use **Copy Asset Brief** for production handoff or export
the filtered inventory and missing-content list; neither action changes game content.

In **Weather & Surfaces**, choose an independent season and weather preview, accelerate the surface clock,
or inspect a surface map. Choose a deposit or walk action and click ground in the viewport. Preview edits
only affect the running session. **Edit starting deposits** writes tile-local placements for new surface
saves; **Save** also persists tuned weather, surface and sound parameters. **Present** hides editor chrome
and guides; Escape returns to editing.

**Principles**

- **Edit the real thing.** A change in the Studio changes the content in memory *and* the running world at once;
  *Save* writes the content files, which is what the desktop window and `npm run check` see.
- **One inspector for everything.** Forms are generated from the zod schemas (ADR 0011), so a new field is editable
  the day it exists, with its range and description, and invalid values are refused before they apply.
- **Never lose work.** Every edit is undoable and redoable; dirty sections are marked; if a file changes on disk
  while you have unsaved edits the Studio shows a conflict and lets you choose.
- **Select the content, not the object.** Selection refers to tiles, slots and creatures by id, so it survives
  rebuilds and undo.
- **Compare, always.** The side-by-side and overlay compare put references, golden references and candidate
  screenshots next to the live viewport.
- **Humans decide.** Approve and Reject buttons exist only in the Review workspace and ask for a note; the
  server refuses any attempt to write `approved` status through the normal save path (rule 2).

**Keyboard**

| Key | Action |
|---|---|
| Ctrl + S | Save changed sections |
| Ctrl + Z / Ctrl + Shift + Z / Ctrl + Y | Undo / redo |
| Arrow keys | Move the selected tile one cell, or nudge the selected slot object |
| R / Shift + R | Rotate the selected tile clockwise / counter-clockwise |
| Page Up / Page Down | Raise / lower the selected tile one level |
| W / E | Gizmo: move / rotate |
| F | Frame the selection |
| Delete | Remove the selected slot object or tile |
| Space | Pause / resume the simulation |
| Esc | Cancel the path test, or deselect |

## Reviewing as a human

1. Open **Review & Approval**. Candidates are listed with their screenshots and notes.
2. Click a screenshot to compare it with the live viewport and the references.
3. *Load into Studio* to inspect a candidate's content, or *Approve* / *Reject* with a note.
4. After approval the sections are snapshotted into `approved/`, the decision is logged and the screenshots become
   Golden References; the Bible regenerates to show the new status.
