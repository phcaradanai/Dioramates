# ADR 0012: Original IP; references are mood only

Status: accepted
Date: 2026-12-10

## Context

The art direction is inspired by three third-party boards (creature concepts, colour skins, tile art). The brief is
explicit: develop an original identity and never copy existing characters or protected designs.

## Decision

- References live in `assets/references/` with a `REFERENCES.md` that states they are third-party mood material.
- From them we take **qualities** (soft bevels, matte vinyl, chunky proportions, warm light, harmonious pastels), never
  characters, logos, names or layouts.
- The creature, its curl-and-bud signature, the variant names, the object shapes and the tile layouts are original and
  built procedurally from our own parts; nothing is traced or sampled from a reference.
- Candidates are reviewed with the originality tests in chapter 02 (flat-ink silhouette, signature budget, colour
  test, side-by-side reference test).
- Reference images are never used as textures, backdrops or runtime assets.

## Consequences

- Reviewers can reject a candidate for resemblance alone.
- New creatures start from the creature standards, not from a reference.
- The references folder can be removed without breaking the build.
