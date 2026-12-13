# ADR-008 — ANALYZE is rules and counts, never a model

**Status:** Accepted · built · since 2026-12-13 it governs the Classic lane
(ADR-009) · **Date:** 2026-11-17

## Context
The site's founding rule is feedback without generative AI. The first version
described its language detector as "AI-powered" when it was keyword scoring,
which contradicted that rule in the README while the code kept it.

## Decision
ANALYZE runs, in a worker, with no network beyond this site's own files:
- **Ruff 0.17** (MIT, WebAssembly) on Python, rules E4 E7 E9 F B.
- **Lizard 1.26.1** (MIT) under Pyodide for cyclomatic complexity in Python,
  Java, C, C++ and JavaScript. Its wheels and their dependencies are fetched at
  build time against pinned SHA-256 hashes (`scripts/fetch-wheels.mjs`).

Every line of the report is a rule code or a count.

## Rejected
- *guesslang* (TensorFlow) and *magika* (deep learning) for language
  detection: both are models.
- *clang-tidy, cppcheck, PMD in the browser:* not available as WebAssembly at a
  reasonable size. They belong on tier 2 as subprocesses — `PLANNED`.

## Consequences
- The analyzers download on first use (~14 MB with Pyodide).
- Ruff found a lint in the stopwatch repair itself (B007, an unused loop
  variable); it was fixed in Original-School-Coding's patch.

## Verified by
`tests/unit/analysis.test.js`: Ruff reports defect D2's pattern as F811, the
repaired collective has no F811 or B007, and the report is deterministic.
`tests/e2e/live.e2e.mjs`: ANALYZE completes with no external requests.
