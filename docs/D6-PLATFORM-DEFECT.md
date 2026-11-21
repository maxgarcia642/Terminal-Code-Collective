# Defect D6 — the platform

> **Status (v3.0.0, 2026-11-17): repaired.** The router this audit found missing
> now exists and is tested (`supabase/functions/_shared/exec/`, 27 tests).
> Python and the C++ collective no longer depend on any backend: they run live
> in the browser. The audit below describes the Bolt version as it was found and
> is kept unchanged as the record.

The audit of `Terminal-Code-Collective` found one defect, and it was documentary
before it was technical.

**Environment.** Reproduced by reading the deployed `code-executor/index.ts`
against the repository README, August 2026.

The five defects in the coursework itself are documented in
`Original-School-Coding/docs/DEFECT-REGISTER.md`.

---

## D6 · Platform · severity 9 · FIXED IN THIS BUNDLE

`supabase/functions/code-executor/index.ts` contained exactly one `fetch`, to
`https://emkc.org/api/v2/piston`, with nineteen hard-coded runtime versions and
`run_timeout: 30000` — a value the public host never honoured.

The README claimed automatic fallback routing across Piston, Judge0 and Glot.io.
**No Judge0 or Glot code existed anywhere in the repository.**

The public Piston endpoint became token-gated on **15 February 2026**. The
platform's only dependency was one operated by someone else as a courtesy, and
the courtesy ended.

**Fix.** `supabase/functions/_shared/exec/` (moved from `src/providers/` in v3) — normalized result contract, Piston with live runtime
discovery, Judge0 at arm's length, and a router with a per-provider circuit
breaker. Edge function rewritten with restricted CORS, payload limits, and typed
error handling.

---

---

## The documentation gap

The README described a system that did not exist. Audited claim by claim:

| Documented claim | Shipped implementation | Status |
|---|---|---|
| Automatic fallback between Piston, Judge0 and Glot.io | Single `fetch` to `emkc.org/api/v2/piston`; no other provider referenced | Not implemented |
| Retry path if the edge function fails | No retry, no timeout, no circuit breaker | Not implemented |
| AI-powered language detection | Deterministic extension, shebang and keyword scoring | Misdescribed — the implementation is better than the claim |
| 100+ languages | Nineteen runtime versions hard-coded; unknown languages fell through to a Python default | Overstated |
| `run_timeout: 30000` | Public provider enforced a far lower ceiling | Ineffective |
| 47 educational projects | 46 verified (Python 27, Java 17, C++ 2) | Minor overcount |
| Batch input model with `next_input()` | Present and working as described | Accurate |
| Matrix rain, CodeMirror editor, hexagonal output | Present and working | Accurate |

The uncomfortable row is language detection. `languageDetector.js` scores file
extensions, shebang lines, syntactic markers and keyword frequency, and returns a
confidence value. It contains no model and calls no inference API — which is
precisely the design intent of the whole project. Calling it "AI-powered" in the
README undersold the platform's own founding principle to sound current.

**Mechanism.** The README was written from the plan, not from the code. That is
the entire failure. Every claim in this repository's documentation now names the
file that implements it, and anything planned is marked `PLANNED` rather than
written in the present tense.

---

## Non-defects — what survived the audit

- The `next_input()` batch shim works exactly as documented. It was never the
  problem; it is a correct solution to the batch constraint.
- `languageDetector.js` is deterministic extension, shebang, syntax and keyword
  scoring with a confidence value. No model, no inference call. The README
  described it as "AI-powered", which undersold it and contradicted the
  platform's own premise.
- The Matrix canvas renderer has no defects found.
- CodeMirror 6 is correctly integrated with its four declared language modes.
- The edge function handled CORS preflight correctly and distinguished compile
  errors from runtime errors.
- All three collectives are correct programs given well-formed input. The
  defects above are errors of assumption about the environment, not errors of
  logic — a category coursework rarely tests and production always does.
