# Known issues: `0.1.0-mvp2`

Full tracked list with ids: `reports/mvp/BACKLOG.md`. Playtest evidence: `reports/mvp/PLAYTEST-RESULTS.md`.

- **Art is provisional.** Nothing is approved. The catalog defines 18 habitats, seven body families, and 60 styles; most still need user-supplied artwork. The build uses only the available bindings, and Curlet is the only playable body family.
- **Falling leaves** can be hard to see at native scale; sakura sway and snow are unrefined.
- **Performance:** on one workstation the max world held 29.9 FPS at Eco. Other hardware and higher tiers are unverified; lower quality in Settings if needed.
- **Unsigned portable exe** with the default Electron icon; first launch is slow and may trigger SmartScreen.
- **Click-through** was verified at the shell level only; clicking through to other apps is not fully tested.
- **Hatch card** shows no creature preview image; an "egg is ready" toast can appear while the hatch card is open; dock text can overlap the watermark.
- **Quality setting precedence:** the saved player setting beats the tray quality item until the next settings apply.
- Windows only, x64. No audio work was done in this MVP unless listed in Settings.
