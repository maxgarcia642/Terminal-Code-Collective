# ADR-009 — Two lanes: Classic stays AI-free, Assist is opt-in

**Status:** Accepted · Max signed it off on 2026-12-13 · the M0 checks are
built, Assist is not · **Date:** 2026-12-08

## Context
The site's founding rule is no generative AI, and ADR-008 applies it to
ANALYZE. In December 2026 Max asked for TCC to come as close to Cursor as
possible, with cloud models and local models working together. The research
paper that goes with the project argues for learning the fundamentals first,
so the default experience should stay the one the paper defends.

## Decision
Split the product into two lanes.
- **Classic** is the default. It is everything that exists today, with no
  model, inference runtime, provider SDK or completion call. ADR-008 still
  governs ANALYZE.
- **Assist** is opt-in. It is a Cursor-class assistant under `src/assist/`,
  loaded by a single dynamic import after the user turns it on in Settings. It
  uses the user's own keys, a local model server, or a model running in the
  tab. TCC pays for no tokens.

Enforcement (`docs/PROJECT-PLAN.md` milestone M0; built on 8 December 2026
unless marked `PLANNED`):
- `npm run build:classic` (`VITE_ASSIST=off`, from `.env.classic`) emits no
  Assist chunk. The build fails if a chunk of the page or of a worker holds a
  module under `src/assist/` or a denylisted package (`lanePlugin` in
  `scripts/ai-free.mjs`).
- `scripts/check-ai-free.mjs` (`npm run check:ai-free`) fails the Classic
  build on any denylisted package, string or Python package in its output.
  Negative tests plant each kind and prove the gate catches it
  (`tests/unit/rails.test.js`).
- An import rule forbids loading `src/assist/` from anywhere else, except one
  dynamic `import()` in `src/main.js` (`scanSources` in `scripts/ai-free.mjs`,
  run by `check:ai-free`). The plan names an ESLint rule; TCC has no ESLint,
  so the rule is kept in the check and needs no new dependency.
- `PLANNED` (M2): an end-to-end network trace shows that no Assist code loads
  before opt-in.

## Rejected
- *Forking an open-source assistant.* Several well-known ones were archived
  (Roo Code, Void) or went quiet (Aider) in 2026 (REPO-INDEX.md v3, §16
  Status column). TCC builds on
  libraries and protocols instead: the Vercel AI SDK, MCP, the CodeMirror LSP
  client and merge view, and tree-sitter.
- *AI in the default experience.* That contradicts ADR-008 and the paper.
- *Model access paid for by TCC.* It brings cost and abuse. Bring-your-own-key
  and local models cost the project nothing.

## Consequences
- Classic can ship on its own with a provable AI-free claim.
- Assist adds risks: keys, prompt injection and the supply chain. Constraints
  C8–C10 in `docs/PROJECT-PLAN.md` handle them.
- ADR-008's scope narrows to the Classic lane; its status line says so.

## Verified by
- `tests/unit/rails.test.js`: each check is shown a planted breach and
  catches it, in real Vite builds too (a page that imports a planted `openai`
  package, and one that imports Assist code, both fail). The way Assist is to
  be loaded also holds: a dynamic `import()` taken only when
  `import.meta.env.VITE_ASSIST !== "off"` is dropped from the Classic build
  and kept in the full one.
- `.github/workflows/rails.yml` runs those tests, the Classic build,
  `check:ai-free` and the licence check on every pull request.
- `PLANNED`: the network trace of M2. The exit criteria for milestones M0 and
  M2 are in `docs/PROJECT-PLAN.md`.
