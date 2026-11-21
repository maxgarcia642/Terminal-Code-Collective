# ADR-002 — Three execution tiers, browser first

**Status:** Accepted · tier 1 built 2026-11-17 (Python and the C++ collective) · tier 2 built · tier 3 PLANNED · **Date:** 2026-08-26

## Context
Three findings constrain the design. Several programs are not batch programs and
never were (51 `input()` calls, 12 `Scanner` reads, 8 `cin` reads). No single
provider may be load-bearing (ADR-001). Unguarded programs emit output at over
100 MB/s, so bounding must happen at the source.

## Decision
- **Tier 1 — browser (Pyodide, MPL-2.0).** Python only. Zero marginal cost, no
  provider, cannot be revoked, and offers genuinely interactive input. Covers 27
  of the 46 programs. **Built** — see ADR-006. The two C++ tools also run in
  this tier, precompiled to WebAssembly — see ADR-007.
- **Tier 2 — sandboxed batch.** Self-hosted Piston primary, Judge0 fallback.
  **Built.**
- **Tier 3 — interactive PTY.** `node-pty` over WebSocket for programs needing
  live keystrokes. Auth-gated and quota-capped. `PLANNED`.

## Rejected
*A single sandboxed backend.* Simpler, but reproduces the single-point-of-failure
that ended the first attempt, and cannot offer interactive input at all.

## Consequences
Three code paths to maintain and a routing decision per language. Tier 1 must be
built first — it is the tier that would have survived February 2026.

Batch input survives for tier 2: lines queued in the box under the terminal are
sent as stdin. The `next_input()` shim from the Bolt version is gone, along with
the rewritten programs it existed to serve (see ADR-005); the canonical
collectives read stdin directly and guard their own end-of-input.

## Implements
- Tier 1: `src/live/` (session, channel, python.worker, wasi.worker, turtle_shim)
- Tier 2: `supabase/functions/_shared/exec/` and `backend/`
- Tier 3: not built. Live input for Python and C++ already works in tier 1, so
  the PTY tier is now only needed for languages that cannot run in a browser.
