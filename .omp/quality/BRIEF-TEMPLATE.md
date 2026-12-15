# Specialist brief template (Quality-first profile)

Every production assignment to a specialist carries these five sections. A specialist that receives a brief
with a missing or vague section returns the gap instead of implementing.

```
TASK-ID: <short-kebab-id>          EVIDENCE PATH: reports/screenshots/<task-id>/
BRANCH: <task-branch>              WORKTREE: <path>            INTEGRATION STATUS: pending | integrated | preserved

## References
- Bible: bible/<chapter>.md §<section>
- Approved/Golden: assets/golden/<file> (or "none approved yet")
- Study clips: <technic-reference-dir>/<file>.mp4  (title-only index; see TECHNIC-REFERENCE-INDEX.md)
- Code that already does part of it: src/<path>:<line>

## Validated techniques
- <technique-id> (status: validated|trial|studied) from content/techniques.json — reuse <file/function>
- New technique? Say so; it starts as `studied`, and the specialist records evidence to move it to `trial`.

## Mandatory tools
- Skills to read: skill://<name>, skill://<name>          (only names in the agent's allowlist)
- Commands: npm run check | npm run production:smoke | npm run perf:desktop | ...
- Browser: eval `browser` → http://localhost:5173 (Studio) or a fixture page; screenshot at <camera/framing>
- Blender (if any): headless via blender-core run_in_blender.py; scripts read in full first

## Execution steps
1. ...
2. ...
(Each step names its output file.)

## Acceptance criteria
- [ ] <measurable criterion> — evidence: <file>
- [ ] Before/after screenshots at the same camera — evidence: <before.png>, <after.png>
- [ ] npm run check passes — evidence: command output
- [ ] Not approved by the agent; status stays provisional
```

Automated tests passing, or a skill having been loaded, never satisfies an acceptance criterion on its own.
