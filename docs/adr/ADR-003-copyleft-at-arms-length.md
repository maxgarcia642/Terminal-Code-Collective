# ADR-003 — Copyleft dependencies at arm's length

**Status:** Accepted · **Date:** 2026-08-26

## Context
This tree is MIT. Several of the best tools for the job are copyleft: Judge0 CE
(GPL-3.0), `isolate` (GPL-2.0), cppcheck (GPL-3.0), pylint (GPL-2.0). TruffleHog
is AGPL-3.0.

## Decision
Copyleft components may be **invoked** — as a subprocess or across a network
boundary — but never vendored into this tree, linked against, or redistributed
as part of this project.

Specifically:
- Judge0 runs as a separate deployed service, called over HTTP.
- `isolate` runs inside the Piston host, not in this repository.
- Linters are invoked as subprocesses; their output is parsed, their code is not
  incorporated.
- **TruffleHog is rejected.** AGPL network copyleft is hazardous for a hosted
  service. Use Gitleaks (MIT) for upload secret scanning. (`PLANNED`: nothing is
  uploaded today, a chosen file is read in the browser.)

## Rationale
Invocation across a process or network boundary does not create a derivative
work; bundling would. Since the architecture already treats execution engines as
network services, the safe path and the good path coincide.

## Consequences
Deployment has more moving parts. Every dependency's licence must be confirmed
against its upstream `LICENSE` file before release — several of these projects
have relicensed at least once, so the ledger is a checklist and not a memory.

## Implements
`supabase/functions/_shared/exec/judge0.ts` (header note), `backend/docker-compose.yml` (separate service, internal database network); acceptance gate G7.
