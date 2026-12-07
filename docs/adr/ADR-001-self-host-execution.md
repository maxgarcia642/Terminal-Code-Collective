# ADR-001 — Self-host the execution engine

**Status:** Accepted · **Date:** 2026-08-26

## Context
The shipped edge function made one outbound call, to `https://emkc.org/api/v2/piston`
— a free public endpoint operated as a courtesy. It became token-gated on
15 February 2026. The README claimed two fallback providers; neither existed in
the code. Execution stopped entirely.

## Decision
Self-host Piston (MIT, explicitly self-hostable). Treat any third-party execution
endpoint as unavailable by default.

## Rejected
*Continue on a public endpoint.* Zero recurring cost, but the cost was never zero
— it was an unpriced risk that came due. An unowned dependency in the critical
path is a design decision, and the original failure was never naming it as one.

## Consequences
A monthly hosting floor replaces a floor of zero with a ceiling of total loss.
Operational burden increases: patching, monitoring, capacity. Acceptance gate G8
sets a cost ceiling with a pre-committed retreat.

## Implements
`supabase/functions/_shared/exec/piston.ts` and `backend/docker-compose.yml`. The edge function has no default engine URL: with no `PISTON_URL` set, batch execution is off rather than pointed at someone else's server.
