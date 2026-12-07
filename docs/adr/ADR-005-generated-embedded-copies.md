# ADR-005 — Embedded collectives are generated, not copied

**Status:** Accepted · **Date:** 2026-08-26

## Context
The audit found each collective in four places: the canonical file, and a
hand-adapted copy embedded in `src/codeData.js`. When D5 was repaired in the
canonical C++ source, the embedded copy still carried the unguarded read.

## Decision
`src/codeData.js` is generated from the canonical collectives by
`scripts/generate-codedata.mjs` and carries a `DO NOT EDIT` banner. The generated
file records a SHA-256 and line count per program, surfaced as
`collectiveManifest`, so the page can state which revision it runs rather than
assuming it is current.

## Rejected
*Keep hand-maintained copies.* Requires remembering to apply every fix twice,
which is exactly the failure mode observed.

## Consequences
A build step is now mandatory before deploy. Template-literal escaping must
handle backticks, backslashes and `${` — the Scamazon price strings contain
characters that would otherwise corrupt the bundle.

## Implements
`terminal-code-collective/scripts/generate-codedata.mjs`; `make generate`.
