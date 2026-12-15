# Pocket Biomes: playtest build `0.1.0-mvp2`

A small living diorama in the corner of your desktop. Hatch creatures, earn dew, and build a connected habitat.
This build tests collection and expansion. Curlet and the available artwork are provisional; registered designs that still need artwork are not available in capsules.

## Launch

1. Copy `PocketBiomes-0.1.0-mvp2-x64.exe` anywhere (portable, no installer, no admin rights).
2. Double-click it. The first launch unpacks itself and can take 10 to 30 seconds. Windows SmartScreen may warn because the exe is unsigned: "More info" then "Run anyway".
3. A transparent always-on-top window appears in the corner. Follow the on-screen onboarding: you receive a free egg and hatch it.

No dev server, Blender or Studio is needed.

## Playing

- Dock buttons: **Eggs**, **Collection**, **Shop**, **Habitat**, **Settings**.
- Click a creature to interact. Creatures nap, play, drink and wander by themselves.
- Dew is earned passively, also while the game is closed (offline progress is capped).
- Spend dew in the Shop on Creature Eggs, Habitat Capsules, and Style Capsules. Check the odds before buying. No real-money purchases.
- Pick active creatures and equip compatible owned skins. Extra copies stay in inventory; only eligible duplicates can be exchanged for dew.
- In Habitat, pick up and replace tiles while keeping the world connected, and decorate compatible object slots.
- The starter world holds 9 tiles and 3 active creatures. Buy capacity separately from content: 18/6, 27/9, then 36/12.
- Day and night follow your local clock.

## Controls

| Action | How |
|---|---|
| Show or hide the collection panel | `Ctrl+Alt+P` or tray menu "Show collection" |
| Settings (quality, sound, etc.) | Settings in the dock or the tray menu |
| Quit | Tray icon, Quit |

## Saves

- Location: `%APPDATA%\Pocket Biomes\` (type that in Explorer's address bar). The file is `save.json`.
- Closing and reopening continues from the save. Format upgrades are automatic (older saves are migrated).
- A corrupt save is copied to `save.corrupt-<time>.json` and a fresh game starts; send that file with bug reports.
- Reset progress: quit the game, delete `save.json`.

## Version

Quote `0.1.0-mvp2` (shown in the exe file name) when reporting feedback.

See `KNOWN-ISSUES.md` and `FEEDBACK-GUIDE.md`.
