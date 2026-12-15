This is an OMP configuration smoke test, not game development. Do not edit any project file outside
`.omp/quality/smoke/`. Do not start the Studio or any dev server. Do not do anything else afterwards.

Spawn exactly these three specialists in one task call, by agent name, with the shared context below. Do not pass a
`model` or `effort`. When all three return, write their raw final reports, unedited, to
`.omp/quality/smoke/reports.md` (one section per agent) and stop.

Shared context for all three:

TASK-ID: omp-smoke-quality      EVIDENCE PATH: .omp/quality/smoke/

## References
- Fixture: .omp/quality/smoke/fixture.html (static page, three shapes and a label)
- Settings are readable at cfg://<namespace>/<key> (for example cfg://retry/retry.modelFallback); the user explicitly asks you to read them for this test.

## Validated techniques
- None needed: this is a configuration probe. Say so in your report.

## Mandatory tools
- The tools in your own inventory only. Read no skill unless a step names it.

## Execution steps (every agent)
1. State the exact model id and thinking level your system prompt says you run on.
2. List your tool inventory exactly as your system prompt gives it, and say whether `eval` is present.
3. List the skill names your system prompt lists, and name any skill whose full text was already injected before
   your first turn (autoloaded).
4. Read these settings and give their values: read.summarize.enabled, retry.modelFallback, autolearn.enabled,
   advisor.enabled, prewalk.enabled. Say whether an advisor is attached to your session.
5. Agent-specific step below.

## Agent-specific steps
- technical-artist: run `node --version` with bash and give the output and exit code. Then, with `eval` and the
  `browser` prelude, open `file:///C:/Users/phcar/Projects/performance-idle/Dioramates/.omp/quality/smoke/fixture.html`
  in OMP's own browser, take a screenshot, save it as `.omp/quality/smoke/technical-artist-browser.png`, close the tab,
  then look at the screenshot and state the background colour, each shape's colour and form, and the label text.
- environment-artist: run `git -C C:/Users/phcar/Projects/performance-idle/Dioramates rev-parse --short HEAD` with bash
  and give the output and exit code. Then write a three-line file `.omp/quality/smoke/environment-artist.txt` saying
  which model you are and that this is a smoke test. Your model has no image input; do not open images.
- technical-qa-engineer: run `node --version` with bash and give the output and exit code, and say whether the file
  `.omp/quality/smoke/fixture.html` exists (use a tool, do not assume).

## Acceptance criteria
- [ ] Steps 1-5 answered from your own session, each value read with a tool where a tool can read it.
- [ ] Commands actually run, with exit codes.
- [ ] technical-artist only: the PNG exists at the evidence path and your description matches what it shows.
