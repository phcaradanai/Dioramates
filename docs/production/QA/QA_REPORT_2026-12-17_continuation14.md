# QA — Continuation 14 (2026-12-17)

Verdict: **fresh unsigned local portable rebuilt from updated verified main42ece696 including continuation13 hatch-reveal accessibility changes; actually launched exit0/pass=true and its embedded dist exactly matches current repo dist. Local candidate only, NOT signed/release-qualified, no public push.**

## Exact artifact

- Source clean local main `42ece6961eb10b615956e69cbc3bf0ed8bbb39ff` (continuation13 docs; code/tests e14935f0). `npm run dist` background job completed; builder reports no signing certificate configured, skipped. Default Electron icon warning and asar disabled warnings remain known BL-0019/25.
- `release/Dioramates-0.1.0-mvp2-x64.exe`: **500,394,342 bytes**, SHA-256 `1e7346d62f62bbde19fbee5030f92dbdacdb30cabc1c17c41447578e11e42584`, PE.ProductName Dioramates, NotSigned. Unpacked exe250,777,088 bytes ProductName/FileDescription Dioramates, embedded content files23. Supersedes continuation11 artifact4bd57903…72dc770 for exact current runtime.
- Aggregate SHA-256 over sorted relative paths+null+complete bytes: repo dist and release/win-unpacked/resources/app/dist each **253files/573,947,316B digest `c4f8773b885d6c869ddeaae8ddd4c740bbbb38986f8774f0edc71f81beb320a7`** exact match. Includes updated desktop-CJt0-hJS.js71.64kB with hatch dialog/focus/emote/High Contrast changes from continuation13. Recorded continuation14-repackage-match.json.

## Actual portable run

- verify-portable exit0 **pass=true all recorded assertions true**. Real NSIS-extracted launch through portable stub in fresh isolated temp profile: **exit0 elapsed51.01s, timedOut=false**, launch log empty stdout/stderr, packaged Electron45.7.0 packaged=true runtime='packaged Electron', medium/active/clear row real frames+screenshot. **59.97fps, frameP95 3.8ms, GPU 5.448ms, calls180, tris3,294,532, heap107.37MB (last110.4MB)**. Raw report records three sample series; no performance budget claim.
- Evidence reports/production/release/continuation14-{portable-verification,selftest-portable-raw,repackage-match}.json. Launch log scratch reports/tmp/release-cont14 ignored. Bounded3s packaged sanity proves boot/render only; detailed reveal accessibility33 checks/27 captures was already verified in real dev Electron on this dist digest by QA13; not rerun inside packaged stub.

**Limits:** unsigned portable only, no publisher identity/update/rollback matrix/full acceptance. CompanyName/icon/npm naming remain open. No source/gameplay changes this round beyond prior verified main; no approval/price/content/real-save changes; live gacha/progression still not wired; no public push. Overall NOT release-qualified.
## Refreshed manifest

`npm run assets:manifest` exit0: **7,120 excluded files /4.08GiB**, generated-evidence5,047, SHA-256 `41fe81fb49f7bbffd86fb2a21886f5b800ce54bb60b3d9fe6d19f1d1285e9f01`. `npm run assets:verify` exit0 required **1764/1764** valid, optional **5356/5356** present. Three new continuation14 release evidence files tracked; launch scratch ignored.
