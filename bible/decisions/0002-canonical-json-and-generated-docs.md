# ADR 0002: Canonical JSON, validated by zod, with generated schemas and Bible tables

Status: accepted
Date: 2026-12-10

## Context

Humans and AI agents both need the standards, and docs that are typed by hand drift from the config they describe.
The brief asks for human-readable documentation and machine config synchronised from one canonical source.

## Decision

- Every standard is a section of canonical JSON in `content/`, typed once by a zod schema in `src/core/schema.ts`.
- The canonical file format is `toFileJSON` (two-space indent; any object or array that fits in 120 columns stays on
  one line). `npm run format` writes it, `format:check` verifies it.
- JSON Schemas in `schemas/` are **generated** from the zod schemas (`npm run schemas`) and referenced by each file's
  `$schema`, so editors validate as you type.
- The Bible's numbers, ids and lists are **generated blocks** between markers (`npm run bible:sync`), with a
  "Meaning" column taken from the schema descriptions. Prose never states a number that exists in content.
- `npm run check` runs typecheck, content validation, format check, schema check, Bible check and the tests.

## Consequences

- Adding a field means: schema, JSON, and (if it is a standard) nothing else: generic tables pick it up.
- A stale Bible fails the check; the Studio's save and approval paths regenerate the blocks automatically.
- Content cannot be saved if it does not parse; validation errors stop `npm run check`.
- The Studio inspector can be generated from the same schemas (ADR 0011).
