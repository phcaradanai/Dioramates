# QA — Continuation 11 (2026-12-17)

Verdict: **fresh unsigned local portable rebuilt from current verified main and actually launched successfully; repository dist and packaged embedded dist are bit-for-bit aggregate-identical. Local candidate only — not signed, not release-qualified, no public push.**

## Source and artifact

- Source local main `9c4f2d7203b641561e3db5ff784faac7fff22643` (continuation10) clean single worktree. `npm run dist` background job completed; builder skipped code signing because no certificate configured.
- Artifact `release/Dioramates-0.1.0-mvp2-x64.exe`: **500,377,442 bytes**, SHA-256 `4bd57903a2e2b38f808c9054776196430a0dc1c5e21cefea76d42747f72dc770`, unsigned, PE.ProductName Dioramates. Supersedes ca9a87ea…d29acf (continuation04), which predated continuations05–10.
- Unpacked exe release/win-unpacked/Dioramates.exe 250,777,088 bytes, ProductName/FileDescription Dioramates, embedded content files23. Legacy CompanyName GitHub, Inc., npm name pocket-biomes, appId and version0.1.0-mvp2 remain BL-0019/BL-0025 open.
- SHA-256 aggregate over sorted relative paths+null+bytes: repo dist and `release/win-unpacked/resources/app/dist` each **253 files, 573,946,210 bytes, digest `2b53796c635112e7a0052fd4f39d356cbd7ec57d16230031e214f39fba950801`**. Recorded `reports/production/release/continuation11-repackage-match.json`.

## Actual launch and verification

- `node tools/release/verify-portable.mjs --seconds=3 --timeout-ms=150000 --evidence=reports/production/release/continuation11-portable-verification.json --raw-copy=reports/production/release/continuation11-selftest-portable-raw.json --log-dir=reports/tmp/release-cont11` exit0, **pass=true**, all recorded assertions true.
- Real NSIS-extracted portable launch through stub in fresh isolated temp profile, **exit0, elapsed51.1s, timedOut=false**; launch log captured empty stdout and stderr. Raw report contains machine/GPU/display/window/results; screenshot138081 bytes. Packaged Electron45.7.0, packaged=true runtime='packaged Electron', requested medium/active/clear row returned, real frames+screenshot (138081 bytes capture). Result: **59.97fps, frameP95 3.6ms, GPU5.408ms, calls180, tris3,295,444**, heap106MB, isolated profile. This 3-second bounded selftest is runtime proof of packaged boot/render, not a performance budget waiver or soak.
- `distUnchangedDuringVerification=true`; artifact metadata/signature/embedded version checks true. Raw logs under reports/tmp/release-cont11 (ignored scratch); tracked generated evidence under reports/production/release.
- This round changed no gameplay source, content, prices, approvals, real saves, UI or tests beyond prior continuation10. Prior full gate remains npm run check exit0 **78files/930tests**, build exit0. No public push.

## Refreshed manifest

`npm run assets:manifest` exit0: **7,115 excluded files /4.08GiB**, generated-evidence5,042, SHA-256 `0c2c609a1a7071519545310f68907ab97b5d1d0f0176db18a14afe3bb906520a`. `npm run assets:verify` exit0: required **1764/1764** valid, optional **5351/5351** present. Reports/tmp launch scratch ignored; only release evidence/manifest/docs changed this round.
