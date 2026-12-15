# ADR 0013: Research is study material; techniques live in a validated library

Status: accepted
Date: 2026-12-10

## Context

Milestone 02 asked for research-driven development: study proven Three.js implementations before building new
rendering or animation systems, and keep what works as a reusable standard. The candidate sources were two
agent-skill collections, a small-world simulation, three.js documentation, two showcase sites, one
dataset and one portfolio repository. Several of them ship installers, scripts that call network services or
instructions that an agent loads automatically, and the licences differ.

## Decision

1. **Study, do not install.** No third-party skill, script or bundled tool is installed or executed. Ideas are
   re-implemented from scratch against our code and credited in the Technique Library. The project's own skill
   (`.claude/skills/pocket-biomes-techniques/`) points agents at the library and nothing else.
2. **Licences gate use.** `adapted` (code or API used under its licence) needs a real licence; `educational-only` and
   `unknown` sources are `study-only` or `idea-only` (the validator rejects the opposite).
3. **Second-hand is labelled.** Findings that came through a reading assistant instead of the primary source carry
   that note in their record.
4. **Engine stays.** We keep WebGL with `WebGLRenderer`. WebGPU/TSL showed up in several references, but nothing
   measured here needs it, so no migration.
5. **Techniques are promoted by evidence.** `studied → trial → validated` (or `rejected`). `validated` requires reusable
   code, an example image, a measurement where one applies, limits and a source. See chapter 11.

## What was studied and what came of it

This table is the record at the time of the decision; the living version, with the review depth of each source, is the
research log in chapter 11 (generated from `content/techniques.json`).

| Source | Licence | Use | Outcome |
|---|---|---|---|
| scottstts/Threejs-Awesome-Graphics-Agent-Skills | MIT (one example reported GPL) | idea-only | WebGPU/TSL-first, installs to user scope: not installed. Ideas recorded as `studied` |
| emiliodominguez/threejs-skills | MIT | idea-only | Bundled scripts use network APIs and tokens: not run. Performance and material checklists recorded |
| paulrobello/small-world | MIT (music unlicensed) | idea-only | Personality presets, sleep hysteresis, instanced grass, per-tier pixel-ratio caps |
| three.js docs and manual | MIT | idea-only / adapted | InstancedMesh, BatchedMesh, transparency sorting, colour management, GTAOPass internals |
| gltf-transform | MIT | not used | Our geometry is procedural; no glTF pipeline to optimise |
| moments.epic.net | educational-only source | study-only | Page text unreadable and techniques unverifiable: no technique extracted |
| huggingface.co/datasets/liumindmind/Fable-Kawaii-3D-ThreeJS | MIT | study-only | Card read, rows not read |
| brunosimon/folio-2025 and bruno-simon.com | unknown | **not-reviewed** | The request to read them was declined by the permission system and was not retried. No claim is made about them |

## Consequences

- Future agents consult one library, with provenance and licence per idea.
- A technique cannot be quietly promoted: the validator and the evidence requirement stand in the way.
- If the owner wants folio-2025 reviewed, that is a separate, explicitly allowed step; its findings would enter as
  `studied` records.
